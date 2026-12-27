import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  ExternalLink,
  Eye,
  FileText,
  Lightbulb,
  Link2,
  ListChecks,
  Loader2,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdvancedPuzzle, KidProfile } from '../types';
import {
  ADVANCED_PUZZLE_STARS,
  convertLichessInputToAdvancedPuzzles,
  convertPgnToAdvancedPuzzles,
} from '../utils/advancedPuzzles';
import {
  extractPromotionChar,
  isLegalPawnPromotion,
  PendingPromotion,
  PromotionPieceChar,
} from '../utils/promotion';
import { fireCelebrationConfetti, soundEngine } from '../utils/sound';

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

interface AdvancedPracticePageProps {
  puzzles: AdvancedPuzzle[];
  profile: KidProfile;
  isCoach: boolean;
  onSolveAdvancedPuzzle: (puzzle: AdvancedPuzzle) => void;
  onAddAdvancedPuzzles: (incoming: AdvancedPuzzle[]) => Promise<void> | void;
  onDeleteAdvancedPuzzle: (puzzleId: string) => Promise<void> | void;
  onClearAllAdvancedPuzzles: () => Promise<void> | void;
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

export const AdvancedPracticePage: React.FC<AdvancedPracticePageProps> = ({
  puzzles,
  profile,
  isCoach,
  onSolveAdvancedPuzzle,
  onAddAdvancedPuzzles,
  onDeleteAdvancedPuzzle,
  onClearAllAdvancedPuzzles,
}) => {
  // Coach Lichess Link Converter State
  const [lichessInput, setLichessInput] = useState('');
  const [groupTitleInput, setGroupTitleInput] = useState('');
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');
  const [convertSuccess, setConvertSuccess] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [showCoachAnswer, setShowCoachAnswer] = useState(false);

  // Filter & Selection State
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [puzzleFilter, setPuzzleFilter] = useState<'all' | 'unsolved' | 'solved'>('all');
  const [activePuzzleId, setActivePuzzleId] = useState<string>('');
  const puzzleListRef = useRef<HTMLDivElement | null>(null);

  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    for (const p of puzzles) {
      if (p.groupTitle?.trim()) set.add(p.groupTitle.trim());
    }
    return Array.from(set);
  }, [puzzles]);

  useEffect(() => {
    if (selectedGroup !== 'ALL' && !availableGroups.includes(selectedGroup)) {
      setSelectedGroup('ALL');
    }
  }, [availableGroups, selectedGroup]);

  const groupScopedPuzzles = useMemo(() => {
    if (selectedGroup === 'ALL') return puzzles;
    return puzzles.filter((p) => (p.groupTitle?.trim() || '') === selectedGroup);
  }, [puzzles, selectedGroup]);

  useEffect(() => {
    if (groupScopedPuzzles.length === 0) {
      setActivePuzzleId('');
      return;
    }
    if (!groupScopedPuzzles.some((p) => p.id === activePuzzleId)) {
      const firstUnsolved = groupScopedPuzzles.find(
        (p) => !profile.solvedAdvancedPuzzleIds.includes(p.id)
      );
      setActivePuzzleId(firstUnsolved?.id || groupScopedPuzzles[0].id);
    }
  }, [groupScopedPuzzles, activePuzzleId, profile.solvedAdvancedPuzzleIds]);

  const activePuzzle = useMemo(
    () =>
      groupScopedPuzzles.find((p) => p.id === activePuzzleId) ||
      groupScopedPuzzles[0] ||
      null,
    [groupScopedPuzzles, activePuzzleId]
  );

  const activePuzzleIndex = useMemo(
    () =>
      activePuzzle
        ? groupScopedPuzzles.findIndex((p) => p.id === activePuzzle.id)
        : -1,
    [groupScopedPuzzles, activePuzzle]
  );

  // Interactive Board Solving State
  const gameRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState<string>('start');
  const [initialTurn, setInitialTurn] = useState<'w' | 'b'>('w');
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [stepIdx, setStepIdx] = useState(0);
  const [recordedMoves, setRecordedMoves] = useState<RecordedMove[]>([]);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [lastMoveSquares, setLastMoveSquares] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const [showHintText, setShowHintText] = useState(false);
  const [wrongShake, setWrongShake] = useState(false);
  const [waitingOpponent, setWaitingOpponent] = useState(false);
  const [statusState, setStatusState] = useState<
    'playing' | 'wrong' | 'good_step' | 'solved'
  >('playing');
  const [earnedStarsOnThisRun, setEarnedStarsOnThisRun] = useState(false);

  const initBoardForPuzzle = useCallback((puzzle: AdvancedPuzzle | null) => {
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
    setShowCoachAnswer(false);
    setWrongShake(false);
    setWaitingOpponent(false);
    setStatusState('playing');
    setEarnedStarsOnThisRun(false);
  }, []);

  useEffect(() => {
    initBoardForPuzzle(activePuzzle);
  }, [activePuzzle, initBoardForPuzzle]);

  // Coach Lichess Conversion Handlers
  const handleConvertLichessLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setConvertError('');
    setConvertSuccess('');

    if (!lichessInput.trim()) {
      setConvertError(
        'Vui lòng dán link Lichess Study (https://lichess.org/study/...) hoặc link bài tập Lichess (https://lichess.org/training/...).'
      );
      return;
    }

    setConverting(true);
    const res = await convertLichessInputToAdvancedPuzzles({
      rawInput: lichessInput,
      customGroupTitle: groupTitleInput.trim() || undefined,
    });
    setConverting(false);

    if (!res.ok) {
      setConvertError(res.error);
      return;
    }

    await onAddAdvancedPuzzles(res.puzzles);
    setLichessInput('');
    setGroupTitleInput('');
    setSelectedGroup('ALL');
    setPuzzleFilter('all');
    if (res.puzzles[0]) {
      setActivePuzzleId(res.puzzles[0].id);
    }
    setConvertSuccess(
      `Đã chuyển hóa thành công ${res.puzzles.length} bài tập nâng cao (+${ADVANCED_PUZZLE_STARS} Sao / bài) lên hệ thống!`
    );
    window.setTimeout(() => setConvertSuccess(''), 5000);
  };

  const handleUploadPgnFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setConvertError('');
    setConvertSuccess('');
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const converted = convertPgnToAdvancedPuzzles({
        pgnText: text,
        customGroupTitle:
          groupTitleInput.trim() || file.name.replace(/\.pgn$/i, ''),
      });
      if (converted.length === 0) {
        setConvertError('Không tìm thấy thế cờ hợp lệ nào trong file PGN này.');
      } else {
        await onAddAdvancedPuzzles(converted);
        setGroupTitleInput('');
        setSelectedGroup('ALL');
        setPuzzleFilter('all');
        setActivePuzzleId(converted[0].id);
        setConvertSuccess(
          `Đã nhập ${converted.length} bài tập nâng cao (+${ADVANCED_PUZZLE_STARS} Sao / bài) từ file PGN!`
        );
        window.setTimeout(() => setConvertSuccess(''), 5000);
      }
    } catch {
      setConvertError('Không thể đọc file PGN.');
    }
    e.target.value = '';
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
      window.setTimeout(() => setWrongShake(false), 400);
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
      const firstTime = !profile.solvedAdvancedPuzzleIds.includes(activePuzzle.id);
      setEarnedStarsOnThisRun(firstTime);
      setStatusState('solved');
      soundEngine.playSuccess(profile.soundEnabled);
      fireCelebrationConfetti();
      onSolveAdvancedPuzzle(activePuzzle);
    } else {
      setStatusState('good_step');
      setWaitingOpponent(true);
      soundEngine.playMove(profile.soundEnabled);

      window.setTimeout(() => {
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
          const firstTime = !profile.solvedAdvancedPuzzleIds.includes(activePuzzle.id);
          setEarnedStarsOnThisRun(firstTime);
          setStatusState('solved');
          soundEngine.playSuccess(profile.soundEnabled);
          fireCelebrationConfetti();
          onSolveAdvancedPuzzle(activePuzzle);
        }
      }, 480);
    }

    return true;
  };

  const goToNextPuzzle = () => {
    if (groupScopedPuzzles.length === 0) return;
    const nextUnsolvedAfterCurrent = groupScopedPuzzles
      .slice(activePuzzleIndex + 1)
      .find((p) => !profile.solvedAdvancedPuzzleIds.includes(p.id));
    if (nextUnsolvedAfterCurrent) {
      setActivePuzzleId(nextUnsolvedAfterCurrent.id);
      return;
    }
    const anyUnsolved = groupScopedPuzzles.find(
      (p) => !profile.solvedAdvancedPuzzleIds.includes(p.id) && p.id !== activePuzzle?.id
    );
    if (anyUnsolved) {
      setActivePuzzleId(anyUnsolved.id);
      return;
    }
    const nextIndex = (activePuzzleIndex + 1) % groupScopedPuzzles.length;
    setActivePuzzleId(groupScopedPuzzles[nextIndex].id);
  };

  const customSquareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (lastMoveSquares) {
      styles[lastMoveSquares.from] = { backgroundColor: 'rgba(245, 158, 11, 0.28)' };
      styles[lastMoveSquares.to] = { backgroundColor: 'rgba(245, 158, 11, 0.42)' };
    }
    if (hintSquare) {
      styles[hintSquare] = {
        backgroundColor: 'rgba(234, 179, 8, 0.65)',
        boxShadow: 'inset 0 0 0 3px #1C1917',
      };
    }
    if (selectedSq) {
      styles[selectedSq] = {
        backgroundColor: 'rgba(139, 94, 60, 0.55)',
      };
    }
    return styles;
  }, [lastMoveSquares, hintSquare, selectedSq]);

  const totalSolvedCount = useMemo(
    () =>
      puzzles.filter((p) => profile.solvedAdvancedPuzzleIds.includes(p.id)).length,
    [puzzles, profile.solvedAdvancedPuzzleIds]
  );

  const solvedInScope = useMemo(
    () =>
      groupScopedPuzzles.filter((p) =>
        profile.solvedAdvancedPuzzleIds.includes(p.id)
      ).length,
    [groupScopedPuzzles, profile.solvedAdvancedPuzzleIds]
  );
  const unsolvedInScope = Math.max(0, groupScopedPuzzles.length - solvedInScope);

  const filteredPuzzles = useMemo(
    () =>
      groupScopedPuzzles
        .map((pz, index) => ({
          pz,
          index,
          isSolved: profile.solvedAdvancedPuzzleIds.includes(pz.id),
        }))
        .filter((entry) => {
          if (puzzleFilter === 'solved') return entry.isSolved;
          if (puzzleFilter === 'unsolved') return !entry.isSolved;
          return true;
        }),
    [groupScopedPuzzles, profile.solvedAdvancedPuzzleIds, puzzleFilter]
  );

  const scoreRows = useMemo(
    () => buildScoreRows(recordedMoves, initialTurn),
    [recordedMoves, initialTurn]
  );

  const totalPlayerMovesRequired = activePuzzle
    ? Math.ceil(activePuzzle.solutionMoves.length / 2)
    : 0;
  const completedPlayerMoves = Math.ceil(recordedMoves.length / 2);

  return (
    <div className="space-y-5 pb-12">
      {/* HEADER */}
      <section className="rounded-2xl p-5 sm:p-6 bg-stone-900 text-white border border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-wood-500/25 border border-wood-400/40 text-wood-300 text-xs font-bold">
              <Crown className="w-3.5 h-3.5" />
              <span>+{ADVANCED_PUZZLE_STARS} Sao / bài giải đúng</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Bài tập nâng cao
          </h1>
        </div>

        {!isCoach ? (
          <div className="px-4 py-2.5 rounded-xl bg-stone-800 border border-stone-700 text-xs self-start sm:self-center shrink-0">
            <span className="text-stone-400 block">Thành tích nâng cao</span>
            <span className="text-base font-bold text-wood-300">
              Đã giải {totalSolvedCount}/{puzzles.length} bài (+
              {totalSolvedCount * ADVANCED_PUZZLE_STARS} Sao)
            </span>
          </div>
        ) : (
          <div className="px-4 py-2.5 rounded-xl bg-stone-800 border border-stone-700 text-xs self-start sm:self-center shrink-0">
            <span className="text-stone-400 block">Kho bài nâng cao hiện có</span>
            <span className="text-base font-bold text-wood-300">
              {puzzles.length} bài (+{ADVANCED_PUZZLE_STARS} Sao / bài)
            </span>
          </div>
        )}
      </section>

      {/* COACH LICHESS LINK CONVERTER BAR */}
      {isCoach && (
        <form
          onSubmit={(e) => {
            void handleConvertLichessLinks(e);
          }}
          className="card-clean p-5 border border-wood-300 bg-wood-50/70 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4 text-wood-300" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-stone-900">
                  Cập Nhật Bài Tập Nâng Cao Từ Link Lichess (+{ADVANCED_PUZZLE_STARS} Sao / bài)
                </h2>
                <p className="text-xs text-stone-600">
                  Dán link Lichess Study (tự tách tất cả các chương thành bài tập) hoặc link Lichess Training Puzzle (có thể dán nhiều link cùng lúc).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="cursor-pointer px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-wood-700" />
                <span>Tải file .PGN</span>
                <input
                  type="file"
                  accept=".pgn,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadPgnFile(e);
                  }}
                />
              </label>

              {puzzles.length > 0 &&
                (confirmClearAll ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        void onClearAllAdvancedPuzzles();
                        setConfirmClearAll(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold"
                    >
                      Xác nhận xóa tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-600 text-xs font-semibold"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa tất cả</span>
                  </button>
                ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={lichessInput}
              onChange={(e) => {
                setLichessInput(e.target.value);
                setConvertError('');
              }}
              placeholder="Dán link Lichess Study hoặc Lichess Training vào đây (VD: https://lichess.org/study/...)..."
              className="md:col-span-6 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
            />
            <input
              type="text"
              value={groupTitleInput}
              onChange={(e) => setGroupTitleInput(e.target.value)}
              placeholder="Tên chuyên đề / đợt bài tùy chọn (VD: Đòn phối hợp Tuần 1)"
              className="md:col-span-4 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={converting}
              className="md:col-span-2 btn-brown py-2.5 text-xs sm:text-sm flex items-center justify-center gap-1.5"
            >
              {converting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang chuyển...</span>
                </>
              ) : (
                <>
                  <span>Chuyển hóa</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {convertError && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {convertError}
            </p>
          )}

          {convertSuccess && (
            <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{convertSuccess}</span>
            </p>
          )}
        </form>
      )}

      {/* EMPTY STATE WHEN NO ADVANCED PUZZLES UPLOADED YET */}
      {puzzles.length === 0 ? (
        <div className="card-clean p-12 text-center space-y-2">
          <Crown className="w-10 h-10 text-wood-600 mx-auto" />
          <h2 className="text-lg font-bold text-stone-900">
            Chưa có bài tập nâng cao nào được đăng tải
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 max-w-md mx-auto">
            {isCoach
              ? 'Hãy dán link Lichess Study hoặc link Lichess Training ở khung phía trên để chuyển hóa thành bộ Bài tập nâng cao (+10 Sao / bài) cho học viên!'
              : 'HLV Phùng Đức Việt sẽ sớm cập nhật bộ Bài tập nâng cao (+10 Sao / bài) tại đây.'}
          </p>
        </div>
      ) : (
        /* 3-COLUMN SOLVING WORKSPACE */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT PANEL: ADVANCED PUZZLE LIST */}
          <aside className="order-2 lg:order-1 lg:col-span-3 card-clean p-4 space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-wood-700" />
                <h3 className="text-sm sm:text-base font-bold text-stone-900">
                  Danh sách bài
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-wood-50 border border-wood-200 text-wood-800 text-xs font-bold">
                {solvedInScope}/{groupScopedPuzzles.length}
              </span>
            </div>

            {availableGroups.length > 1 && (
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-800 focus:border-wood-600 focus:outline-none"
              >
                <option value="ALL">Tất cả đợt bài ({puzzles.length})</option>
                {availableGroups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}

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
                Tất cả ({groupScopedPuzzles.length})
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
                Chưa ({unsolvedInScope})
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
                Đã giải ({solvedInScope})
              </button>
            </div>

            {filteredPuzzles.length === 0 ? (
              <div className="py-10 px-3 text-center rounded-xl bg-stone-50 border border-stone-200/80 text-xs text-stone-500">
                {puzzleFilter === 'solved'
                  ? 'Chưa có bài nâng cao nào đã giải.'
                  : 'Tuyệt vời! Bạn đã hoàn thành hết các bài nâng cao hiện có.'}
              </div>
            ) : (
              <div
                ref={puzzleListRef}
                className="space-y-1.5 max-h-[480px] overflow-y-auto pr-1"
              >
                {filteredPuzzles.map(({ pz, index, isSolved }) => {
                  const isActive = activePuzzle?.id === pz.id;
                  const sideToMove =
                    pz.fen.split(' ')[1] === 'b' ? 'Đen đi' : 'Trắng đi';

                  return (
                    <div
                      key={pz.id}
                      className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-stone-900 text-white border-stone-900 shadow-sm'
                          : isSolved
                          ? 'bg-emerald-50/60 hover:bg-emerald-50 border-emerald-200 text-stone-900'
                          : 'bg-white hover:bg-wood-50 border-stone-200 text-stone-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActivePuzzleId(pz.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                      >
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
                            {pz.title}
                          </p>
                          <p
                            className={`text-[10px] truncate ${
                              isActive ? 'text-stone-300' : 'text-stone-500'
                            }`}
                          >
                            {pz.groupTitle ? `${pz.groupTitle} • ` : ''}
                            {sideToMove}
                          </p>
                        </div>
                      </button>

                      <div className="shrink-0 flex items-center gap-1">
                        {isSolved ? (
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isActive
                                ? 'bg-emerald-500/25 text-emerald-200'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>+{ADVANCED_PUZZLE_STARS}★</span>
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isActive
                                ? 'bg-stone-800 text-wood-300'
                                : 'bg-wood-50 text-wood-700 border border-wood-200'
                            }`}
                          >
                            <Star className="w-2.5 h-2.5 fill-current" />
                            <span>+{ADVANCED_PUZZLE_STARS}</span>
                          </span>
                        )}

                        {isCoach && (
                          <button
                            type="button"
                            title="Xóa bài tập này"
                            onClick={() => {
                              void onDeleteAdvancedPuzzle(pz.id);
                            }}
                            className={`px-1.5 py-0.5 rounded text-xs font-bold hover:text-red-500 ${
                              isActive ? 'text-stone-400' : 'text-stone-400'
                            }`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>

          {/* CENTER PANEL: CHESSBOARD */}
          <main className="order-1 lg:order-2 lg:col-span-6 card-clean p-4 sm:p-5 space-y-4">
            {activePuzzle && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-wood-50 border border-stone-200 rounded-xl p-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-stone-900 text-white">
                        {orientation === 'white' ? 'Trắng đi' : 'Đen đi'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-wood-600 text-white text-xs font-bold">
                        <Star className="w-3 h-3 fill-white text-white" />
                        <span>+{ADVANCED_PUZZLE_STARS} Sao</span>
                      </span>
                      {activePuzzle.lichessRating && (
                        <span className="px-2 py-0.5 rounded bg-white border border-stone-200 text-stone-700 text-xs font-semibold">
                          Elo {activePuzzle.lichessRating}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-stone-900 leading-snug">
                      {activePuzzle.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-700">
                      {activePuzzle.instruction}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    {isCoach && (
                      <button
                        type="button"
                        onClick={() => setShowCoachAnswer((v) => !v)}
                        title="Xem đáp án (chỉ HLV)"
                        className="btn-white px-2.5 py-2 text-xs flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Đáp án</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleTriggerHint}
                      disabled={statusState === 'solved'}
                      className="btn-brown px-3 py-2 text-xs flex items-center gap-1.5"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Gợi ý</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => initBoardForPuzzle(activePuzzle)}
                      className="btn-white px-2.5 py-2 text-xs"
                      title="Làm lại"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isCoach && showCoachAnswer && (
                  <div className="p-3 rounded-xl bg-stone-900 text-wood-200 text-xs font-mono">
                    <strong>Đáp án HLV:</strong>{' '}
                    {activePuzzle.solutionMoves.join(' → ')}
                  </div>
                )}

                {showHintText && (
                  <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 text-stone-800 text-xs sm:text-sm font-medium">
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
                      id="AdvancedPracticeChessboard"
                      position={fen}
                      boardOrientation={orientation}
                      arePiecesDraggable={
                        statusState !== 'solved' && !waitingOpponent
                      }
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
                            if (
                              isLegalPawnPromotion(
                                gameRef.current,
                                selectedSq,
                                square
                              )
                            ) {
                              setPendingPromotion({
                                from: selectedSq,
                                to: square,
                              });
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
                  <div className="space-y-3">
                    <div className="p-4 rounded-xl bg-wood-50 border border-wood-400 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                          <span>Xuất sắc! Đã giải đúng bài tập nâng cao.</span>
                          {earnedStarsOnThisRun && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-wood-600 text-white text-xs font-bold">
                              <Star className="w-3 h-3 fill-white text-white" />
                              <span>+{ADVANCED_PUZZLE_STARS} Sao</span>
                            </span>
                          )}
                        </h3>
                        <p className="text-xs text-stone-600">
                          {earnedStarsOnThisRun
                            ? `Đã cộng +${ADVANCED_PUZZLE_STARS} Sao vào Bảng Xếp Hạng CLB!`
                            : 'Bài này bạn đã nhận Sao trước đó. Bấm Bài tiếp theo để chinh phục câu mới!'}
                        </p>
                      </div>

                      {groupScopedPuzzles.length > 1 && (
                        <button
                          type="button"
                          onClick={goToNextPuzzle}
                          className="btn-black px-5 py-2.5 text-sm flex items-center gap-2 shrink-0"
                        >
                          <span>Bài tiếp theo</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {activePuzzle.explanation && (
                      <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-1">
                        <span className="text-xs font-bold text-wood-800 block">
                          Phân tích của HLV:
                        </span>
                        <p className="text-xs sm:text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                          {activePuzzle.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                ) : statusState === 'wrong' ? (
                  <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 flex items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm font-medium text-stone-800">
                      Nước đi chưa chính xác. Hãy tính toán sâu hơn hoặc bấm xem gợi ý!
                    </p>
                    <button
                      type="button"
                      onClick={handleTriggerHint}
                      className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-xs font-semibold text-stone-800 shrink-0"
                    >
                      Xem gợi ý
                    </button>
                  </div>
                ) : statusState === 'good_step' ? (
                  <div className="p-3 rounded-xl bg-wood-50 border border-wood-200 text-xs sm:text-sm font-semibold text-wood-800">
                    Nước đi rất chuẩn! Hãy tiếp tục tìm nước quyết định tiếp theo...
                  </div>
                ) : null}
              </>
            )}
          </main>

          {/* RIGHT PANEL: MOVE NOTATION */}
          <aside className="order-3 lg:col-span-3 card-clean p-4 sm:p-5 flex flex-col justify-between gap-4 min-h-[340px]">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-stone-200">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-wood-700" />
                  <h3 className="text-sm sm:text-base font-bold text-stone-900">
                    Biên bản nước đi
                  </h3>
                </div>
                <span className="text-xs font-semibold text-wood-700">
                  Bước {Math.min(completedPlayerMoves, totalPlayerMovesRequired)}/
                  {totalPlayerMovesRequired}
                </span>
              </div>

              {scoreRows.length === 0 ? (
                <div className="p-6 text-center rounded-xl bg-stone-50 border border-stone-200/80 text-xs text-stone-500">
                  Thực hiện nước đi đầu tiên trên bàn cờ để ghi biên bản.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-1">
                  {scoreRows.map((row) => (
                    <div
                      key={row.moveNumber}
                      className="grid grid-cols-12 items-center px-3 py-2 rounded-lg bg-stone-50 border border-stone-200/70 text-xs sm:text-sm font-mono"
                    >
                      <span className="col-span-2 font-bold text-stone-400">
                        {row.moveNumber}.
                      </span>
                      <span className="col-span-5 font-bold text-stone-900">
                        {row.white ? row.white.san : '...'}
                      </span>
                      <span className="col-span-5 font-bold text-wood-700">
                        {row.black ? row.black.san : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {activePuzzle?.lichessUrl && (isCoach || statusState === 'solved') && (
              <div className="pt-3 border-t border-stone-200">
                <a
                  href={activePuzzle.lichessUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-wood-700 hover:underline"
                >
                  <span>Xem nguồn trên Lichess</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
