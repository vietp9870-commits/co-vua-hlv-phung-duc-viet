import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  Lightbulb,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Star,
} from 'lucide-react';
import { KidProfile, PracticeTopicId, Puzzle } from '../types';
import {
  fetchOneLichessPuzzle,
  PRACTICE_TOPICS,
} from '../utils/lichessPuzzles';
import {
  extractPromotionChar,
  isLegalPawnPromotion,
  PendingPromotion,
  PromotionPieceChar,
} from '../utils/promotion';
import { soundEngine } from '../utils/sound';

interface RecordedMove {
  san: string;
  color: 'w' | 'b';
  from: string;
  to: string;
}

interface ScoreRow {
  moveNumber: number;
  white?: RecordedMove;
  black?: RecordedMove;
}

interface PracticePageProps {
  puzzles: Puzzle[];
  stepsPuzzles: Puzzle[];
  profile: KidProfile;
  loadingInitial?: boolean;
  onAddPuzzles: (newPuzzles: Puzzle[]) => void;
  onSolveFreePractice: (puzzle: Puzzle) => void;
}

function puzzleMatchesTopic(puzzle: Puzzle, topicId: PracticeTopicId): boolean {
  if (puzzle.topicAngle === topicId) return true;
  if (puzzle.lichessThemes?.includes(topicId)) return true;
  return false;
}

function normalizeMoveStr(s: string): string {
  return s.replace(/[+#!?]/g, '').trim();
}

function applyFlexibleMove(chess: Chess, moveStr: string) {
  const trimmed = moveStr.trim();
  try {
    const res = chess.move(trimmed);
    if (res) return res;
  } catch {
    // Fallback
  }
  try {
    const clean = normalizeMoveStr(trimmed);
    const res = chess.move(clean);
    if (res) return res;
  } catch {
    // Fallback
  }
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(trimmed)) {
    const from = trimmed.slice(0, 2).toLowerCase() as Square;
    const to = trimmed.slice(2, 4).toLowerCase() as Square;
    const promotion = (trimmed[4]?.toLowerCase() as 'q' | 'r' | 'b' | 'n') || 'q';
    try {
      return chess.move({ from, to, promotion });
    } catch {
      return null;
    }
  }
  return null;
}

function buildScoreRows(moves: RecordedMove[], initialTurn: 'w' | 'b'): ScoreRow[] {
  const rows: ScoreRow[] = [];
  if (moves.length === 0) return rows;

  let idx = 0;
  let moveNumber = 1;

  if (initialTurn === 'b') {
    rows.push({
      moveNumber,
      white: undefined,
      black: moves[0],
    });
    idx = 1;
    moveNumber = 2;
  }

  while (idx < moves.length) {
    const whiteMove = moves[idx];
    const blackMove = idx + 1 < moves.length ? moves[idx + 1] : undefined;
    rows.push({
      moveNumber,
      white: whiteMove,
      black: blackMove,
    });
    idx += 2;
    moveNumber += 1;
  }

  return rows;
}

export const PracticePage: React.FC<PracticePageProps> = ({
  puzzles,
  stepsPuzzles,
  profile,
  loadingInitial = false,
  onAddPuzzles,
  onSolveFreePractice,
}) => {
  // null = Topic Selection Page; non-null = Puzzle Solving Page
  const [selectedTopic, setSelectedTopic] = useState<PracticeTopicId | null>(null);
  const [fetchingNext, setFetchingNext] = useState(false);
  const [puzzleFilter, setPuzzleFilter] = useState<'all' | 'unsolved' | 'solved'>('all');
  const puzzleListRef = useRef<HTMLDivElement | null>(null);

  const currentTopicConfig = useMemo(
    () =>
      selectedTopic
        ? PRACTICE_TOPICS.find((t) => t.id === selectedTopic) || null
        : null,
    [selectedTopic]
  );

  const topicPuzzles = useMemo(() => {
    if (!selectedTopic) return [];
    const stepsForTopic = stepsPuzzles.filter((p) =>
      puzzleMatchesTopic(p, selectedTopic)
    );
    const lichessForTopic = puzzles.filter((p) =>
      puzzleMatchesTopic(p, selectedTopic)
    );
    return [...stepsForTopic, ...lichessForTopic];
  }, [selectedTopic, stepsPuzzles, puzzles]);

  const [activePuzzleId, setActivePuzzleId] = useState<string>('');

  useEffect(() => {
    if (!selectedTopic) return;
    if (!topicPuzzles.some((p) => p.id === activePuzzleId)) {
      const firstUnsolved = topicPuzzles.find(
        (p) => !profile.solvedPuzzleIds.includes(p.id)
      );
      setActivePuzzleId(firstUnsolved?.id || topicPuzzles[0]?.id || '');
    }
  }, [selectedTopic, topicPuzzles, activePuzzleId, profile.solvedPuzzleIds]);

  const activePuzzle = useMemo(
    () => topicPuzzles.find((p) => p.id === activePuzzleId) || topicPuzzles[0],
    [topicPuzzles, activePuzzleId]
  );

  const activePuzzleIndex = useMemo(
    () => topicPuzzles.findIndex((p) => p.id === activePuzzle?.id),
    [topicPuzzles, activePuzzle?.id]
  );

  const gameRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState<string>('start');
  const [initialTurn, setInitialTurn] = useState<'w' | 'b'>('w');
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [stepIdx, setStepIdx] = useState(0);
  const [recordedMoves, setRecordedMoves] = useState<RecordedMove[]>([]);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [lastMoveSquares, setLastMoveSquares] = useState<{ from: string; to: string } | null>(null);
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const [showHintText, setShowHintText] = useState(false);
  const [wrongShake, setWrongShake] = useState(false);
  const [waitingOpponent, setWaitingOpponent] = useState(false);
  const [statusState, setStatusState] = useState<'playing' | 'wrong' | 'good_step' | 'solved'>('playing');
  const [earnedStarOnThisRun, setEarnedStarOnThisRun] = useState(false);

  const initBoardForPuzzle = useCallback((puzzle: Puzzle | undefined) => {
    if (!puzzle) return;
    try {
      const c = new Chess(puzzle.fen);
      gameRef.current = c;
      setFen(c.fen());
      const turn = c.turn();
      setInitialTurn(turn);
      setOrientation(turn === 'b' ? 'black' : 'white');
    } catch {
      const c = new Chess();
      gameRef.current = c;
      setFen(c.fen());
      setInitialTurn('w');
      setOrientation('white');
    }
    setStepIdx(0);
    setRecordedMoves([]);
    setSelectedSq(null);
    setPendingPromotion(null);
    setLastMoveSquares(puzzle.lastOpponentMove || null);
    setHintSquare(null);
    setShowHintText(false);
    setWrongShake(false);
    setWaitingOpponent(false);
    setStatusState('playing');
    setEarnedStarOnThisRun(false);
  }, []);

  useEffect(() => {
    if (selectedTopic && activePuzzle) {
      initBoardForPuzzle(activePuzzle);
    }
  }, [selectedTopic, activePuzzle, initBoardForPuzzle]);

  useEffect(() => {
    if (!selectedTopic || !activePuzzle?.id || !puzzleListRef.current) return;
    const container = puzzleListRef.current;
    const activeBtn = container.querySelector<HTMLElement>(
      `[data-puzzle-id="${activePuzzle.id}"]`
    );
    if (activeBtn) {
      const targetTop =
        activeBtn.offsetTop - container.offsetTop - container.clientHeight / 2 + activeBtn.clientHeight / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [selectedTopic, activePuzzle?.id, puzzleFilter]);

  // If entering a topic with 0 preloaded puzzles, fetch 1 from Lichess automatically
  useEffect(() => {
    if (!selectedTopic || fetchingNext || loadingInitial) return;
    if (topicPuzzles.length > 0) return;

    let cancelled = false;
    setFetchingNext(true);
    fetchOneLichessPuzzle({ angle: selectedTopic, difficulty: 'easier' })
      .then((fresh) => {
        if (!cancelled && fresh) {
          onAddPuzzles([fresh]);
          setActivePuzzleId(fresh.id);
        }
      })
      .finally(() => {
        if (!cancelled) setFetchingNext(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTopic, topicPuzzles.length, fetchingNext, loadingInitial, onAddPuzzles]);

  const handleOpenTopic = (topicId: PracticeTopicId) => {
    setSelectedTopic(topicId);
    setActivePuzzleId('');
    setPuzzleFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToTopics = () => {
    setSelectedTopic(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTriggerHint = () => {
    if (!activePuzzle || statusState === 'solved') return;
    setShowHintText(true);

    const expected = activePuzzle.solutionMoves[stepIdx];
    if (expected) {
      try {
        const clone = new Chess(gameRef.current.fen());
        const mv = applyFlexibleMove(clone, expected);
        if (mv) {
          setHintSquare(mv.from);
          setSelectedSq(mv.from as Square);
        }
      } catch {
        // Ignore
      }
    }
  };

  const tryPlayerMove = (
    from: Square,
    to: Square,
    promotion: PromotionPieceChar = 'q'
  ): boolean => {
    if (!activePuzzle || statusState === 'solved' || waitingOpponent) return false;
    const chess = gameRef.current;

    let played;
    try {
      played = chess.move({ from, to, promotion });
    } catch {
      played = null;
    }

    if (!played) return false;

    const expected = activePuzzle.solutionMoves[stepIdx] || '';
    const isExactSan = normalizeMoveStr(played.san) === normalizeMoveStr(expected);
    const playedUci = `${played.from}${played.to}${played.promotion || ''}`;
    const isExactUci = playedUci === expected.toLowerCase().trim();
    const isFinalStepAlternateMate =
      stepIdx === activePuzzle.solutionMoves.length - 1 && chess.isCheckmate();

    if (!isExactSan && !isExactUci && !isFinalStepAlternateMate) {
      chess.undo();
      setSelectedSq(null);
      setStatusState('wrong');
      setWrongShake(true);
      soundEngine.playWrong(profile.soundEnabled);
      setTimeout(() => setWrongShake(false), 400);
      return false;
    }

    setFen(chess.fen());
    setSelectedSq(null);
    setHintSquare(null);
    setLastMoveSquares({ from: played.from, to: played.to });
    setRecordedMoves((prev) => [
      ...prev,
      {
        san: played.san,
        color: played.color,
        from: played.from,
        to: played.to,
      },
    ]);

    const nextIdx = stepIdx + 1;
    if (nextIdx >= activePuzzle.solutionMoves.length || chess.isCheckmate()) {
      const firstTime = !profile.solvedPuzzleIds.includes(activePuzzle.id);
      setEarnedStarOnThisRun(firstTime);
      setStatusState('solved');
      soundEngine.playSuccess(profile.soundEnabled);
      onSolveFreePractice(activePuzzle);
    } else {
      setStatusState('good_step');
      setWaitingOpponent(true);
      soundEngine.playMove(profile.soundEnabled);

      setTimeout(() => {
        const oppMoveStr = activePuzzle.solutionMoves[nextIdx];
        const oppRes = applyFlexibleMove(chess, oppMoveStr);
        setFen(chess.fen());
        if (oppRes) {
          setLastMoveSquares({ from: oppRes.from, to: oppRes.to });
          setRecordedMoves((prev) => [
            ...prev,
            {
              san: oppRes.san,
              color: oppRes.color,
              from: oppRes.from,
              to: oppRes.to,
            },
          ]);
          soundEngine.playMove(profile.soundEnabled);
        }

        const afterOppIdx = nextIdx + 1;
        setStepIdx(afterOppIdx);
        setWaitingOpponent(false);

        if (afterOppIdx >= activePuzzle.solutionMoves.length) {
          const firstTime = !profile.solvedPuzzleIds.includes(activePuzzle.id);
          setEarnedStarOnThisRun(firstTime);
          setStatusState('solved');
          soundEngine.playSuccess(profile.soundEnabled);
          onSolveFreePractice(activePuzzle);
        }
      }, 550);
    }

    return true;
  };

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSq || statusState === 'solved' || waitingOpponent) return [];
    return gameRef.current.moves({ square: selectedSq, verbose: true });
  }, [selectedSq, fen, statusState, waitingOpponent]);

  const customSquareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};

    if (lastMoveSquares) {
      styles[lastMoveSquares.from] = { backgroundColor: 'rgba(139, 94, 60, 0.28)' };
      styles[lastMoveSquares.to] = { backgroundColor: 'rgba(139, 94, 60, 0.42)' };
    }

    if (hintSquare) {
      styles[hintSquare] = {
        backgroundColor: 'rgba(92, 58, 33, 0.35)',
        boxShadow: 'inset 0 0 0 3px #1C1917',
      };
    }

    if (selectedSq) {
      styles[selectedSq] = {
        backgroundColor: 'rgba(92, 58, 33, 0.38)',
      };
      for (const mv of legalMovesForSelected) {
        styles[mv.to] = mv.captured
          ? {
              background:
                'radial-gradient(circle, transparent 58%, rgba(28, 25, 23, 0.35) 61%)',
            }
          : {
              background:
                'radial-gradient(circle, rgba(28, 25, 23, 0.28) 21%, transparent 24%)',
            };
      }
    }

    if (gameRef.current.inCheck()) {
      const turnColor = gameRef.current.turn();
      const board = gameRef.current.board();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = board[r][c];
          if (piece && piece.type === 'k' && piece.color === turnColor) {
            styles[piece.square] = {
              ...styles[piece.square],
              boxShadow: 'inset 0 0 0 4px #1C1917',
            };
          }
        }
      }
    }

    return styles;
  }, [lastMoveSquares, hintSquare, selectedSq, legalMovesForSelected, fen]);

  const scoreRows = useMemo(
    () => buildScoreRows(recordedMoves, initialTurn),
    [recordedMoves, initialTurn]
  );

  const goToNextPuzzle = async () => {
    if (!selectedTopic) return;
    const currentIndex = topicPuzzles.findIndex((p) => p.id === activePuzzle?.id);
    const nextUnsolved = topicPuzzles.find(
      (p, idx) => idx > currentIndex && !profile.solvedPuzzleIds.includes(p.id)
    );

    if (nextUnsolved) {
      setActivePuzzleId(nextUnsolved.id);
      return;
    }

    const anyOtherUnsolved = topicPuzzles.find(
      (p) => p.id !== activePuzzle?.id && !profile.solvedPuzzleIds.includes(p.id)
    );
    if (anyOtherUnsolved) {
      setActivePuzzleId(anyOtherUnsolved.id);
      return;
    }

    setFetchingNext(true);
    const fresh = await fetchOneLichessPuzzle({
      angle: selectedTopic,
      difficulty: 'easier',
    });
    setFetchingNext(false);

    if (fresh && !puzzles.some((p) => p.id === fresh.id)) {
      onAddPuzzles([fresh]);
      setActivePuzzleId(fresh.id);
      return;
    }

    if (currentIndex >= 0 && currentIndex < topicPuzzles.length - 1) {
      setActivePuzzleId(topicPuzzles[currentIndex + 1].id);
    } else if (topicPuzzles.length > 0) {
      setActivePuzzleId(topicPuzzles[0].id);
    }
  };

  // =========================================================================
  // PAGE 1: DEDICATED TOPIC SELECTION PAGE
  // =========================================================================
  if (!selectedTopic || !currentTopicConfig) {
    return (
      <div className="space-y-6 pb-10">
        <section className="rounded-2xl p-6 sm:p-8 bg-stone-900 text-white border border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-wood-500/20 border border-wood-400/30 text-wood-300 text-xs font-semibold">
              <Star className="w-3.5 h-3.5 fill-wood-400 text-wood-400" />
              <span>Luyện tập Chủ đề Tự chọn • +1 Sao mỗi bài giải đúng</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Chọn Chủ Đề Chiến Thuật
            </h1>
            <p className="text-sm text-stone-300 max-w-2xl leading-relaxed">
              Chọn 1 trong 6 dạng bài tập dưới đây để vào bàn cờ rèn luyện chiến thuật và tích lũy +1 Sao cho mỗi bài giải đúng.
            </p>
          </div>

          <div className="px-4 py-3 rounded-xl bg-stone-800 border border-stone-700 shrink-0 self-start md:self-center">
            <span className="text-xs text-stone-400 block">Tổng số bài tự chọn đã giải</span>
            <span className="text-xl font-bold text-wood-300">
              {profile.solvedPuzzleIds.length} bài (+{profile.solvedPuzzleIds.length} Sao)
            </span>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {PRACTICE_TOPICS.map((topic, idx) => {
            const topicSteps = stepsPuzzles.filter((p) => puzzleMatchesTopic(p, topic.id));
            const topicLichess = puzzles.filter((p) => puzzleMatchesTopic(p, topic.id));
            const combined = [...topicSteps, ...topicLichess];
            const solvedCount = combined.filter((p) =>
              profile.solvedPuzzleIds.includes(p.id)
            ).length;

            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => handleOpenTopic(topic.id)}
                className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-12 h-12 rounded-xl bg-stone-900 text-white flex items-center justify-center text-2xl">
                      {topic.glyph}
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-wood-50 border border-wood-200 text-wood-800 text-xs font-bold">
                      Chủ đề 0{idx + 1}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-lg font-bold text-stone-900 group-hover:text-wood-700 transition-colors">
                      {topic.labelVi}
                    </h2>
                    <p className="text-sm text-stone-600 mt-1 leading-relaxed">
                      {topic.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold w-full">
                  <span className="text-wood-700">Đã giải: {solvedCount} bài (+{solvedCount} Sao)</span>
                  <span className="inline-flex items-center gap-1 text-stone-900 group-hover:translate-x-0.5 transition-transform">
                    <span>Vào giải bài</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      </div>
    );
  }

  // =========================================================================
  // PAGE 2: PUZZLE SOLVING PAGE (PUZZLE LIST + CHESSBOARD + MOVE NOTATION)
  // =========================================================================
  const solvedInThisTopic = topicPuzzles.filter((p) =>
    profile.solvedPuzzleIds.includes(p.id)
  ).length;
  const unsolvedInThisTopic = Math.max(0, topicPuzzles.length - solvedInThisTopic);

  const filteredTopicPuzzles = topicPuzzles
    .map((pz, index) => ({
      pz,
      index,
      isSolved: profile.solvedPuzzleIds.includes(pz.id),
    }))
    .filter((entry) => {
      if (puzzleFilter === 'solved') return entry.isSolved;
      if (puzzleFilter === 'unsolved') return !entry.isSolved;
      return true;
    });

  const handleFetchExtraLichessPuzzle = async () => {
    if (!selectedTopic || fetchingNext) return;
    setFetchingNext(true);
    const fresh = await fetchOneLichessPuzzle({
      angle: selectedTopic,
      difficulty: 'easier',
    });
    setFetchingNext(false);
    if (fresh && !puzzles.some((p) => p.id === fresh.id)) {
      onAddPuzzles([fresh]);
      setPuzzleFilter('all');
      setActivePuzzleId(fresh.id);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* CLEAN TOPIC HEADER */}
      <section className="rounded-2xl p-5 bg-stone-900 text-white border border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleBackToTopics}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-wood-200 text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Chọn chủ đề khác</span>
          </button>

          <div className="flex items-center gap-2.5 pt-0.5">
            <span className="w-9 h-9 rounded-lg bg-wood-600 text-white flex items-center justify-center text-xl shrink-0">
              {currentTopicConfig.glyph}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-white">
                  {currentTopicConfig.labelVi}
                </h1>
                {(loadingInitial || fetchingNext) && (
                  <Loader2 className="w-4 h-4 animate-spin text-wood-300" />
                )}
              </div>
              <p className="text-xs sm:text-sm text-stone-400">
                {currentTopicConfig.description}
              </p>
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 rounded-xl bg-stone-800 border border-stone-700 text-xs self-start sm:self-center shrink-0">
          <span className="text-stone-400 block">Tiến độ chủ đề này</span>
          <span className="text-base font-bold text-wood-300">
            {solvedInThisTopic}/{topicPuzzles.length} bài (+{solvedInThisTopic} Sao)
          </span>
        </div>
      </section>

      {/* WORKSPACE: PUZZLE LIST + CHESSBOARD + MOVE NOTATION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANEL: PUZZLE LIST SIDEBAR */}
        <aside className="order-2 lg:order-1 lg:col-span-3 card-clean p-4 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-wood-700" />
                <h3 className="text-sm sm:text-base font-bold text-stone-900">
                  Danh sách bài
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-wood-50 border border-wood-200 text-wood-800 text-xs font-bold">
                {solvedInThisTopic}/{topicPuzzles.length}
              </span>
            </div>

            {/* Filter Pills */}
            <div className="grid grid-cols-3 gap-1 bg-stone-100 p-1 rounded-xl text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setPuzzleFilter('all')}
                className={`py-1.5 px-1.5 rounded-lg transition-colors ${
                  puzzleFilter === 'all'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Tất cả ({topicPuzzles.length})
              </button>
              <button
                type="button"
                onClick={() => setPuzzleFilter('unsolved')}
                className={`py-1.5 px-1.5 rounded-lg transition-colors ${
                  puzzleFilter === 'unsolved'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Chưa ({unsolvedInThisTopic})
              </button>
              <button
                type="button"
                onClick={() => setPuzzleFilter('solved')}
                className={`py-1.5 px-1.5 rounded-lg transition-colors ${
                  puzzleFilter === 'solved'
                    ? 'bg-wood-600 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Đã giải ({solvedInThisTopic})
              </button>
            </div>

            {/* Scrollable Puzzle Items */}
            {filteredTopicPuzzles.length === 0 ? (
              <div className="py-10 px-3 text-center rounded-xl bg-stone-50 border border-stone-200/80 text-xs text-stone-500">
                {puzzleFilter === 'solved'
                  ? 'Chưa có bài nào đã giải trong chủ đề này.'
                  : puzzleFilter === 'unsolved'
                  ? 'Tuyệt vời! Bạn đã giải hết các bài hiện có.'
                  : 'Đang tải danh sách bài tập...'}
              </div>
            ) : (
              <div
                ref={puzzleListRef}
                className="space-y-1.5 max-h-[450px] overflow-y-auto pr-1"
              >
                {filteredTopicPuzzles.map(({ pz, index, isSolved }) => {
                  const isActive = activePuzzle?.id === pz.id;
                  const sideToMove = pz.fen.split(' ')[1] === 'b' ? 'Đen đi' : 'Trắng đi';
                  const subLabel = pz.stepsBook
                    ? `${pz.stepsBook} • ${sideToMove}`
                    : pz.lichessRating
                    ? `Lichess Elo ${pz.lichessRating} • ${sideToMove}`
                    : sideToMove;

                  return (
                    <button
                      key={pz.id}
                      data-puzzle-id={pz.id}
                      type="button"
                      onClick={() => setActivePuzzleId(pz.id)}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-stone-900 text-white border-stone-900 shadow-sm'
                          : isSolved
                          ? 'bg-emerald-50/60 hover:bg-emerald-50 border-emerald-200 text-stone-900'
                          : 'bg-white hover:bg-wood-50 border-stone-200 text-stone-900'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 ${
                            isActive
                              ? 'bg-wood-600 text-white'
                              : isSolved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-bold truncate ${
                              isActive ? 'text-white' : 'text-stone-900'
                            }`}
                          >
                            Bài #{index + 1}
                          </p>
                          <p
                            className={`text-[10px] truncate ${
                              isActive ? 'text-stone-300' : 'text-stone-500'
                            }`}
                          >
                            {subLabel}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center">
                        {isSolved ? (
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isActive
                                ? 'bg-emerald-500/25 text-emerald-200'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>+1★</span>
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              isActive
                                ? 'bg-stone-800 text-wood-300'
                                : 'bg-wood-50 text-wood-700'
                            }`}
                          >
                            <Star className="w-2.5 h-2.5 fill-current" />
                            <span>1</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={fetchingNext}
            onClick={() => {
              void handleFetchExtraLichessPuzzle();
            }}
            className="w-full btn-white py-2 px-3 text-xs flex items-center justify-center gap-1.5"
          >
            {fetchingNext ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Đang tải bài mới...</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 text-wood-700" />
                <span>Tải thêm bài từ Lichess</span>
              </>
            )}
          </button>
        </aside>

        {/* CENTER PANEL: CHESSBOARD */}
        <main className="order-1 lg:order-2 lg:col-span-6 card-clean p-4 sm:p-5 space-y-4">
          {activePuzzle ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-wood-50 border border-stone-200 rounded-xl p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-stone-900 text-white">
                      {orientation === 'white' ? 'Trắng đi' : 'Đen đi'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-wood-100 text-wood-800 text-xs font-bold">
                      <Star className="w-3 h-3 fill-wood-600 text-wood-600" />
                      <span>+1 Sao</span>
                    </span>
                    {activePuzzleIndex >= 0 && (
                      <span className="text-xs font-semibold text-wood-700">
                        Bài #{activePuzzleIndex + 1}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-stone-900 leading-snug">
                    {activePuzzle.instruction}
                  </h2>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    onClick={handleTriggerHint}
                    disabled={statusState === 'solved'}
                    className="btn-brown px-3 py-2 text-xs flex items-center gap-1.5"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Gợi ý</span>
                  </button>

                  <button
                    onClick={() => initBoardForPuzzle(activePuzzle)}
                    className="btn-white px-2.5 py-2 text-xs"
                    title="Làm lại"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {showHintText && (
                <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 text-stone-800 text-xs sm:text-sm font-medium animate-pop">
                  <strong>Gợi ý:</strong> {activePuzzle.hint}
                </div>
              )}

              <div className="max-w-[510px] mx-auto">
                <div
                  className={`chessboard-touch-guard rounded-xl overflow-hidden border-4 border-stone-800 shadow-md ${
                    wrongShake ? 'animate-wiggle' : ''
                  }`}
                >
                  <Chessboard
                    id="FreePracticePuzzleBoard"
                    position={fen}
                    boardOrientation={orientation}
                    arePiecesDraggable={statusState !== 'solved' && !waitingOpponent}
                    promotionDialogVariant="modal"
                    showPromotionDialog={Boolean(pendingPromotion)}
                    promotionToSquare={pendingPromotion?.to ?? null}
                    onPromotionCheck={(sourceSq, targetSq) =>
                      statusState !== 'solved' &&
                      !waitingOpponent &&
                      isLegalPawnPromotion(
                        gameRef.current,
                        sourceSq as Square,
                        targetSq as Square
                      )
                    }
                    onPromotionPieceSelect={(piece) => {
                      if (!piece) {
                        setPendingPromotion(null);
                        return false;
                      }
                      if (pendingPromotion) {
                        const { from, to } = pendingPromotion;
                        setPendingPromotion(null);
                        tryPlayerMove(from, to, extractPromotionChar(piece));
                        return false;
                      }
                      return true;
                    }}
                    onPieceDrop={(sourceSq, targetSq, piece) =>
                      tryPlayerMove(
                        sourceSq as Square,
                        targetSq as Square,
                        extractPromotionChar(piece)
                      )
                    }
                    onSquareClick={(sq) => {
                      const square = sq as Square;
                      if (statusState === 'solved' || waitingOpponent) return;

                      if (selectedSq && selectedSq !== square) {
                        const legal = gameRef.current
                          .moves({ square: selectedSq, verbose: true })
                          .some((m) => m.to === square);
                        if (legal) {
                          if (isLegalPawnPromotion(gameRef.current, selectedSq, square)) {
                            setPendingPromotion({ from: selectedSq, to: square });
                            setSelectedSq(null);
                            return;
                          }
                          tryPlayerMove(selectedSq, square);
                          return;
                        }
                      }

                      const piece = gameRef.current.get(square);
                      if (piece && piece.color === gameRef.current.turn()) {
                        soundEngine.playMove(profile.soundEnabled);
                        setSelectedSq(square);
                      } else {
                        setSelectedSq(null);
                      }
                    }}
                    customSquareStyles={customSquareStyles}
                    customLightSquareStyle={{ backgroundColor: '#F0D9B5' }}
                    customDarkSquareStyle={{ backgroundColor: '#B58863' }}
                    animationDuration={200}
                  />
                </div>
              </div>

              {statusState === 'solved' ? (
                <div className="p-4 rounded-xl bg-wood-50 border border-wood-400 flex flex-col sm:flex-row items-center justify-between gap-3 animate-pop">
                  <div>
                    <h3 className="text-base font-bold text-stone-900 flex items-center gap-1.5">
                      <span>Chính xác! Đã giải xong thế cờ.</span>
                      {earnedStarOnThisRun && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-wood-600 text-white text-xs font-bold">
                          <Star className="w-3 h-3 fill-white text-white" />
                          <span>+1 Sao</span>
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-stone-600">
                      {earnedStarOnThisRun
                        ? 'Đã cộng +1 Sao vào Bảng Xếp Hạng. Bấm Bài tiếp theo để giải thế cờ mới!'
                        : 'Bài này bạn đã nhận Sao trước đó. Bấm Bài tiếp theo để chuyển sang thế cờ mới.'}
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      void goToNextPuzzle();
                    }}
                    disabled={fetchingNext}
                    className="btn-black px-5 py-2.5 text-sm flex items-center gap-2 shrink-0"
                  >
                    {fetchingNext ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang tải...</span>
                      </>
                    ) : (
                      <>
                        <span>Bài tiếp theo</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              ) : statusState === 'wrong' ? (
                <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 flex items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm font-medium text-stone-800">
                    Nước đi chưa chính xác. Hãy quan sát lại hoặc xem gợi ý.
                  </p>
                  <button
                    onClick={handleTriggerHint}
                    className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-xs font-semibold text-stone-800 shrink-0"
                  >
                    Gợi ý
                  </button>
                </div>
              ) : statusState === 'good_step' ? (
                <div className="p-3 rounded-xl bg-wood-50 border border-wood-200 text-xs sm:text-sm font-semibold text-stone-800 text-center">
                  Nước đi chính xác. Tiếp tục thực hiện nước tiếp theo.
                </div>
              ) : (
                <p className="text-center text-xs text-stone-500">
                  Chạm vào quân cờ để hiển thị các ô di chuyển hợp lệ.
                </p>
              )}
            </>
          ) : (
            <div className="p-10 text-center text-stone-500 text-sm flex flex-col items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-wood-600" />
              <span>Đang tải thế cờ...</span>
            </div>
          )}
        </main>

        {/* RIGHT PANEL: MOVE NOTATION (BIÊN BẢN NƯỚC ĐI) */}
        <aside className="order-3 lg:col-span-3 card-clean p-4 sm:p-5 flex flex-col justify-between gap-4 min-h-[360px]">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-wood-700" />
                <h3 className="text-base font-bold text-stone-900">
                  Biên bản nước đi
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-wood-50 border border-wood-200 text-wood-800 text-xs font-semibold">
                {recordedMoves.length} nước
              </span>
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-12 px-3 py-1.5 rounded-lg bg-stone-100 text-xs font-bold text-stone-600">
              <span className="col-span-2">#</span>
              <span className="col-span-5">Trắng</span>
              <span className="col-span-5">Đen</span>
            </div>

            {/* Recorded Move Rows */}
            {scoreRows.length === 0 ? (
              <div className="py-12 px-4 text-center rounded-xl bg-stone-50 border border-stone-200/80">
                <p className="text-xs text-stone-500 leading-relaxed">
                  Chưa có nước đi nào được ghi nhận.
                  <br />
                  Hãy đi quân trên bàn cờ để ghi biên bản.
                </p>
              </div>
            ) : (
              <div className="space-y-1 max-h-[380px] overflow-y-auto pr-1">
                {scoreRows.map((row, rIdx) => {
                  const isLastRow = rIdx === scoreRows.length - 1;
                  const highlightWhite = isLastRow && row.white && !row.black;
                  const highlightBlack = isLastRow && Boolean(row.black);

                  return (
                    <div
                      key={row.moveNumber}
                      className="grid grid-cols-12 items-center px-3 py-2 rounded-lg border border-stone-200/80 bg-white text-sm font-mono"
                    >
                      <span className="col-span-2 text-xs font-bold text-stone-400">
                        {row.moveNumber}.
                      </span>
                      <span
                        className={`col-span-5 px-2 py-0.5 rounded font-semibold ${
                          highlightWhite
                            ? 'bg-wood-100 text-stone-900'
                            : 'text-stone-800'
                        }`}
                      >
                        {row.white ? row.white.san : '...'}
                      </span>
                      <span
                        className={`col-span-5 px-2 py-0.5 rounded font-semibold ${
                          highlightBlack
                            ? 'bg-wood-100 text-stone-900'
                            : 'text-stone-800'
                        }`}
                      >
                        {row.black ? row.black.san : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Controls inside Move Notation Panel */}
          <div className="pt-3 border-t border-stone-200 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => initBoardForPuzzle(activePuzzle)}
              disabled={!activePuzzle}
              className="btn-white px-3.5 py-2 text-xs flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm lại bài</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void goToNextPuzzle();
              }}
              disabled={fetchingNext || !activePuzzle}
              className="btn-black px-4 py-2 text-xs flex items-center gap-1.5"
            >
              {fetchingNext ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <>
                  <span>Bài tiếp theo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
