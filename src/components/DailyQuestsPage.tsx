import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Flame,
  Lightbulb,
  Loader2,
  RotateCcw,
  Star,
  Trophy,
} from 'lucide-react';
import { LEADERBOARD_COMPETITORS } from '../data/mockData';
import { DailyQuestItem, DailyQuestSet, KidProfile, RegisteredAccount } from '../types';
import { THEME_LABELS_VI } from '../utils/lichessPuzzles';
import { fireCelebrationConfetti, soundEngine } from '../utils/sound';

interface DailyQuestsPageProps {
  questSet: DailyQuestSet | null;
  loadingQuests: boolean;
  currentAccount: RegisteredAccount;
  allAccounts: RegisteredAccount[];
  profile: KidProfile;
  onCompleteDailyQuest: (quest: DailyQuestItem, questSet: DailyQuestSet) => void;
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

export const DailyQuestsPage: React.FC<DailyQuestsPageProps> = ({
  questSet,
  loadingQuests,
  currentAccount,
  allAccounts,
  profile,
  onCompleteDailyQuest,
}) => {
  const quests = questSet?.quests || [];
  const todayStr = questSet?.date || '';

  const completedTodayIds = useMemo(
    () => (todayStr ? profile.dailyCompletedByDate[todayStr] || [] : []),
    [profile.dailyCompletedByDate, todayStr]
  );

  const bonusClaimedToday = todayStr ? profile.dailyBonusDates.includes(todayStr) : false;

  const [activeQuestId, setActiveQuestId] = useState<string>(() => quests[0]?.questId || '');

  useEffect(() => {
    if (quests.length === 0) return;
    if (!quests.some((q) => q.questId === activeQuestId)) {
      const firstUnfinished = quests.find((q) => !completedTodayIds.includes(q.questId));
      setActiveQuestId((firstUnfinished || quests[0]).questId);
    }
  }, [quests, activeQuestId, completedTodayIds]);

  const activeQuest = useMemo(
    () => quests.find((q) => q.questId === activeQuestId) || quests[0],
    [quests, activeQuestId]
  );

  const activePuzzle = activeQuest?.puzzle;
  const isCurrentQuestAlreadyCompleted = activeQuest
    ? completedTodayIds.includes(activeQuest.questId)
    : false;

  const gameRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState<string>('start');
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [stepIdx, setStepIdx] = useState(0);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [lastMoveSquares, setLastMoveSquares] = useState<{ from: string; to: string } | null>(null);
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const [showHintText, setShowHintText] = useState(false);
  const [wrongShake, setWrongShake] = useState(false);
  const [waitingOpponent, setWaitingOpponent] = useState(false);
  const [statusState, setStatusState] = useState<'playing' | 'wrong' | 'good_step' | 'solved'>('playing');

  const initBoard = useCallback(() => {
    if (!activePuzzle) return;
    try {
      const c = new Chess(activePuzzle.fen);
      gameRef.current = c;
      setFen(c.fen());
      setOrientation(c.turn() === 'b' ? 'black' : 'white');
    } catch {
      const c = new Chess();
      gameRef.current = c;
      setFen(c.fen());
      setOrientation('white');
    }
    setStepIdx(0);
    setSelectedSq(null);
    setLastMoveSquares(activePuzzle.lastOpponentMove || null);
    setHintSquare(null);
    setShowHintText(false);
    setWrongShake(false);
    setWaitingOpponent(false);
    setStatusState('playing');
  }, [activePuzzle]);

  useEffect(() => {
    initBoard();
  }, [initBoard]);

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

  const tryMove = (from: Square, to: Square): boolean => {
    if (!activePuzzle || !activeQuest || !questSet || statusState === 'solved' || waitingOpponent) {
      return false;
    }
    const chess = gameRef.current;

    let played;
    try {
      played = chess.move({ from, to, promotion: 'q' });
    } catch {
      played = null;
    }
    if (!played) return false;

    const expected = activePuzzle.solutionMoves[stepIdx] || '';
    const isExactSan = normalizeMoveStr(played.san) === normalizeMoveStr(expected);
    const isExactUci = `${played.from}${played.to}` === expected.toLowerCase().trim().slice(0, 4);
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

    const nextIdx = stepIdx + 1;
    if (nextIdx >= activePuzzle.solutionMoves.length || chess.isCheckmate()) {
      setStatusState('solved');
      soundEngine.playSuccess(profile.soundEnabled);
      fireCelebrationConfetti();
      onCompleteDailyQuest(activeQuest, questSet);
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
          soundEngine.playMove(profile.soundEnabled);
        }

        const afterOppIdx = nextIdx + 1;
        setStepIdx(afterOppIdx);
        setWaitingOpponent(false);

        if (afterOppIdx >= activePuzzle.solutionMoves.length) {
          setStatusState('solved');
          soundEngine.playSuccess(profile.soundEnabled);
          fireCelebrationConfetti();
          onCompleteDailyQuest(activeQuest, questSet);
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
      styles[selectedSq] = { backgroundColor: 'rgba(92, 58, 33, 0.38)' };
      for (const mv of legalMovesForSelected) {
        styles[mv.to] = mv.captured
          ? { background: 'radial-gradient(circle, transparent 58%, rgba(28, 25, 23, 0.35) 61%)' }
          : { background: 'radial-gradient(circle, rgba(28, 25, 23, 0.28) 21%, transparent 24%)' };
      }
    }
    if (gameRef.current.inCheck()) {
      const turnColor = gameRef.current.turn();
      for (const row of gameRef.current.board()) {
        for (const p of row) {
          if (p && p.type === 'k' && p.color === turnColor) {
            styles[p.square] = {
              ...styles[p.square],
              boxShadow: 'inset 0 0 0 4px #1C1917',
            };
          }
        }
      }
    }
    return styles;
  }, [lastMoveSquares, hintSquare, selectedSq, legalMovesForSelected, fen]);

  const goToNextQuest = () => {
    if (quests.length === 0) return;
    const nextUnfinished = quests.find(
      (q) => q.questId !== activeQuest?.questId && !completedTodayIds.includes(q.questId)
    );
    if (nextUnfinished) {
      setActiveQuestId(nextUnfinished.questId);
      return;
    }
    const idx = quests.findIndex((q) => q.questId === activeQuest?.questId);
    setActiveQuestId(quests[(idx + 1) % quests.length].questId);
  };

  // Build Ranked Leaderboard combining all registered local accounts + club competitors
  const leaderboard = useMemo(() => {
    const realEntries = allAccounts.map((acc) => ({
      id: acc.id,
      name: acc.profile.name,
      handle: `${acc.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @${acc.platformUsername}`,
      stars: acc.profile.totalStars,
      isCurrent: acc.id === currentAccount.id,
    }));

    const merged = [...realEntries, ...LEADERBOARD_COMPETITORS.map((c) => ({ ...c, isCurrent: false }))];
    merged.sort((a, b) => b.stars - a.stars);
    return merged.slice(0, 8);
  }, [allAccounts, currentAccount.id]);

  const completedCount = quests.filter((q) => completedTodayIds.includes(q.questId)).length;
  const totalPossibleDailyStars =
    quests.reduce((sum, q) => sum + q.starsReward, 0) + (questSet?.allCompletedBonusStars || 4);
  const earnedTodayStars =
    quests
      .filter((q) => completedTodayIds.includes(q.questId))
      .reduce((sum, q) => sum + q.starsReward, 0) +
    (bonusClaimedToday ? questSet?.allCompletedBonusStars || 4 : 0);

  return (
    <div className="space-y-6 pb-10">
      {/* DAILY QUESTS HEADER */}
      <section className="rounded-2xl p-5 sm:p-6 bg-stone-900 text-white border border-stone-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded bg-wood-500/25 border border-wood-400/30 text-wood-300 text-xs font-semibold mb-1.5">
              Chế độ Xếp hạng • Ngày {todayStr || 'Hôm nay'}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold">
              Nhiệm Vụ Hàng Ngày — Đua Top Bảng Xếp Hạng
            </h1>
            <p className="text-xs sm:text-sm text-stone-300 mt-1">
              Hoàn thành 5 nhiệm vụ mỗi ngày từ Lichess.org để tích lũy Sao đua Top (hoàn thành đủ 5/5 nhiệm vụ nhận thêm +{questSet?.allCompletedBonusStars || 4} Sao thưởng).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs font-semibold">
              <span className="text-stone-400 block">Sao hôm nay</span>
              <span className="text-base font-bold text-wood-300">
                +{earnedTodayStars} / {totalPossibleDailyStars} Sao
              </span>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs font-semibold">
              <span className="text-stone-400 block">Tổng Sao tích lũy</span>
              <span className="text-base font-bold text-white flex items-center gap-1">
                <Star className="w-4 h-4 fill-wood-400 text-wood-400" />
                {profile.totalStars}
              </span>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs font-semibold">
              <span className="text-stone-400 block">Chuỗi chuyên cần</span>
              <span className="text-base font-bold text-white flex items-center gap-1">
                <Flame className="w-4 h-4 text-wood-400" />
                {profile.streakDays} ngày
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-stone-300">
            <span>Tiến độ nhiệm vụ trong ngày: {completedCount}/5</span>
            <span>
              {bonusClaimedToday
                ? 'Đã nhận thưởng hoàn thành trọn bộ nhiệm vụ ngày!'
                : `Còn ${Math.max(0, 5 - completedCount)} nhiệm vụ để nhận +${
                    questSet?.allCompletedBonusStars || 4
                  } Sao thưởng`}
            </span>
          </div>
          <div className="w-full h-2.5 bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-wood-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.round((completedCount / 5) * 100)}%` }}
            />
          </div>
        </div>
      </section>

      {loadingQuests || !questSet ? (
        <div className="card-clean p-12 text-center space-y-3">
          <Loader2 className="w-7 h-7 animate-spin text-wood-600 mx-auto" />
          <p className="text-sm font-semibold text-stone-600">
            Đang khởi tạo bộ 5 nhiệm vụ hàng ngày từ Lichess.org...
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: 5 DAILY QUESTS + LIVE LEADERBOARD */}
          <aside className="lg:col-span-4 space-y-6 order-2 lg:order-1">
            {/* 5 Quests Checklist */}
            <div className="card-clean p-5 space-y-3">
              <h2 className="text-base font-bold text-stone-900">
                Danh Sách 5 Nhiệm Vụ Hôm Nay
              </h2>
              <div className="space-y-2">
                {quests.map((q) => {
                  const done = completedTodayIds.includes(q.questId);
                  const active = q.questId === activeQuest?.questId;
                  return (
                    <button
                      key={q.questId}
                      onClick={() => setActiveQuestId(q.questId)}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'bg-stone-900 text-white border-stone-900'
                          : done
                          ? 'bg-wood-50/70 border-wood-300 text-stone-800'
                          : 'bg-white border-stone-200 hover:bg-stone-50 text-stone-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-bold ${
                              active ? 'text-wood-300' : 'text-wood-700'
                            }`}
                          >
                            {q.slotLabel}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              active
                                ? 'bg-wood-600 text-white'
                                : 'bg-wood-100 text-wood-800'
                            }`}
                          >
                            +{q.starsReward} Sao
                          </span>
                        </div>
                        <p className="text-sm font-semibold truncate mt-0.5">
                          {q.themeLabel}
                        </p>
                      </div>

                      {done ? (
                        <CheckCircle2
                          className={`w-5 h-5 shrink-0 ${
                            active ? 'text-wood-300' : 'text-wood-600'
                          }`}
                        />
                      ) : (
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            active ? 'text-stone-300' : 'text-stone-400'
                          }`}
                        >
                          Làm bài
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ranked Star Leaderboard */}
            <div className="card-clean p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-wood-600" />
                  <h2 className="text-base font-bold text-stone-900">
                    Bảng Xếp Hạng Đua Top
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-stone-500">Theo tổng Sao</span>
              </div>

              <div className="space-y-2">
                {leaderboard.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between p-2.5 rounded-xl border ${
                      entry.isCurrent
                        ? 'bg-wood-50 border-wood-500'
                        : 'bg-white border-stone-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                          idx === 0
                            ? 'bg-stone-900 text-white'
                            : idx === 1
                            ? 'bg-wood-600 text-white'
                            : idx === 2
                            ? 'bg-wood-400 text-white'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                          {entry.name} {entry.isCurrent ? '• Bạn' : ''}
                        </p>
                        <p className="text-[11px] text-stone-500 truncate">{entry.handle}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-wood-50 border border-wood-200 text-xs font-bold text-stone-900 shrink-0">
                      <Star className="w-3.5 h-3.5 fill-wood-500 text-wood-500" />
                      <span>{entry.stars}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* RIGHT: DAILY QUEST CHESSBOARD */}
          <main className="lg:col-span-8 card-clean p-5 sm:p-6 space-y-4 order-1 lg:order-2">
            {activePuzzle && activeQuest && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-wood-50 border border-stone-200 rounded-xl p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded text-xs font-bold bg-stone-900 text-white">
                        {activeQuest.slotLabel} • +{activeQuest.starsReward} Sao
                      </span>

                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-white border border-stone-300 text-stone-800">
                        {orientation === 'white' ? 'Trắng đi' : 'Đen đi'}
                      </span>

                      {activePuzzle.lichessId && (
                        <a
                          href={`https://lichess.org/training/${activePuzzle.lichessId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-wood-100 text-wood-800 hover:underline"
                        >
                          <span>Lichess #{activePuzzle.lichessId}</span>
                          {activePuzzle.lichessRating && (
                            <span>• Elo {activePuzzle.lichessRating}</span>
                          )}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {activePuzzle.lichessThemes
                        ?.filter((t) => THEME_LABELS_VI[t])
                        .slice(0, 2)
                        .map((th) => (
                          <span
                            key={th}
                            className="px-2 py-0.5 rounded text-[11px] font-medium bg-white border border-stone-200 text-stone-600"
                          >
                            {THEME_LABELS_VI[th]}
                          </span>
                        ))}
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
                      onClick={initBoard}
                      className="btn-white px-2.5 py-2 text-xs"
                      title="Làm lại"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isCurrentQuestAlreadyCompleted && statusState !== 'solved' && (
                  <div className="px-3.5 py-2 rounded-xl bg-wood-50 border border-wood-200 text-xs font-semibold text-wood-800">
                    Nhiệm vụ này đã được hoàn thành và cộng Sao trong hôm nay.
                  </div>
                )}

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
                      id="DailyQuestBoard"
                      position={fen}
                      boardOrientation={orientation}
                      arePiecesDraggable={statusState !== 'solved' && !waitingOpponent}
                      onPieceDrop={(sourceSq, targetSq) =>
                        tryMove(sourceSq as Square, targetSq as Square)
                      }
                      onSquareClick={(sq) => {
                        const square = sq as Square;
                        if (statusState === 'solved' || waitingOpponent) return;

                        if (selectedSq && selectedSq !== square) {
                          const legal = gameRef.current
                            .moves({ square: selectedSq, verbose: true })
                            .some((m) => m.to === square);
                          if (legal) {
                            tryMove(selectedSq, square);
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
                      <h3 className="text-base font-bold text-stone-900">
                        Hoàn thành {activeQuest.slotLabel}!
                      </h3>
                      <p className="text-xs text-stone-600">
                        Điểm Sao đã được ghi nhận trực tiếp lên Bảng Xếp Hạng.
                      </p>
                    </div>

                    <button
                      onClick={goToNextQuest}
                      className="btn-black px-5 py-2.5 text-sm flex items-center gap-2 shrink-0"
                    >
                      <span>Nhiệm vụ tiếp theo</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : statusState === 'wrong' ? (
                  <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 flex items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm font-medium text-stone-800">
                      Nước đi chưa chính xác. Hãy tính toán lại hoặc dùng Gợi ý.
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
            )}
          </main>
        </div>
      )}
    </div>
  );
};
