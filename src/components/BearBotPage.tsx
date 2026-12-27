import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  ArrowLeft,
  BarChart2,
  Clock,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Undo2,
} from 'lucide-react';
import { BearLevel, KidProfile } from '../types';
import {
  buildMatchCommentary,
  COACH_VIET_BANTER,
  COACH_VIET_IMAGES,
  COACH_VIET_LEVELS,
  CoachVietLevel,
  evaluatePositionWhiteCp,
  findTacticalPunishment,
  getBackupMinimaxMove,
  isHangingPieceBlunder,
  lookupCoachVietOpeningMove,
  TIME_CONTROLS,
  TimeControlId,
  useStockfishEngine,
} from '../utils/coachVietEngine';
import {
  extractPromotionChar,
  isLegalPawnPromotion,
  PendingPromotion,
  PromotionPieceChar,
} from '../utils/promotion';
import { fireCelebrationConfetti, soundEngine } from '../utils/sound';

interface BearBotPageProps {
  profile: KidProfile;
  onRecordBearGame: (level: BearLevel, won: boolean, bonusStars: number) => void;
}

type VietScreen = 'level-select' | 'time-select' | 'playing' | 'analysis';
type TimeoutResult = 'timeout-win' | 'timeout-loss' | null;

interface ChatMessage {
  id: string;
  sender: string;
  text: string;
}

function safeCloneChess(source: Chess): Chess {
  const clone = new Chess();
  try {
    clone.loadPgn(source.pgn());
  } catch {
    try {
      clone.load(source.fen());
    } catch {
      // Default start
    }
  }
  return clone;
}

function formatClockMs(ms: number | null): string {
  if (ms === null) return '∞';
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface ChessClockCardProps {
  name: string;
  elo?: string;
  avatarSrc?: string;
  initialLetter?: string;
  remainingMs: number | null;
  isActive: boolean;
}

const ChessClockCard: React.FC<ChessClockCardProps> = ({
  name,
  elo,
  avatarSrc,
  initialLetter = 'B',
  remainingMs,
  isActive,
}) => {
  const secLeft = remainingMs === null ? 9999 : Math.max(0, Math.ceil(remainingMs / 1000));
  const isCritical = secLeft <= 15;
  const isWarning = secLeft > 15 && secLeft <= 45;

  return (
    <div
      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-colors ${
        isActive
          ? 'bg-wood-100 border-stone-900 shadow-sm'
          : 'bg-white border-stone-200'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {avatarSrc ? (
          <img
            src={avatarSrc}
            alt={name}
            className="w-9 h-9 rounded-full object-cover border border-stone-300 shrink-0"
          />
        ) : (
          <span className="w-9 h-9 rounded-full bg-stone-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
            {initialLetter}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-bold text-stone-900 truncate">{name}</p>
          {elo && <p className="text-[11px] font-medium text-wood-700">{elo}</p>}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isCritical && (
          <span className="px-2 py-0.5 rounded bg-stone-900 text-white text-[10px] font-bold">
            SẮP HẾT GIỜ
          </span>
        )}
        {!isCritical && isWarning && (
          <span className="px-2 py-0.5 rounded bg-wood-200 text-stone-900 text-[10px] font-bold">
            CẢNH BÁO GIỜ
          </span>
        )}
        <div
          className={`font-mono text-xl font-extrabold px-2.5 py-1 rounded-lg ${
            isActive ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700'
          }`}
        >
          {formatClockMs(remainingMs)}
        </div>
      </div>
    </div>
  );
};

// ==================== POST-GAME ANALYSIS SCREEN ====================

interface AnalysisScreenProps {
  moveHistorySan: string[];
  level: CoachVietLevel;
  playerColor: 'w' | 'b';
  onNewGame: () => void;
  onBackToLevels: () => void;
}

const AnalysisScreen: React.FC<AnalysisScreenProps> = ({
  moveHistorySan,
  level,
  playerColor,
  onNewGame,
  onBackToLevels,
}) => {
  const [step, setStep] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(false);

  const analysisData = useMemo(() => {
    const c = new Chess();
    const positions: { fen: string; san: string; color: 'w' | 'b' }[] = [
      { fen: c.fen(), san: '', color: 'w' },
    ];
    for (const san of moveHistorySan) {
      const turn = c.turn();
      const mv = c.move(san);
      if (mv) {
        positions.push({ fen: c.fen(), san: mv.san, color: turn });
      }
    }

    const movesAnalysis = positions.slice(1).map((pos, idx) => {
      const ply = idx + 1;
      const moveNum = Math.ceil(ply / 2);
      const probe = new Chess(pos.fen);
      const isMate = probe.isCheckmate();
      const evalCp = isMate ? (pos.color === 'w' ? 10000 : -10000) : evaluatePositionWhiteCp(probe);

      let commentary = `Nước #${moveNum} (${pos.color === 'w' ? 'Trắng' : 'Đen'}): ${pos.san}`;
      if (isMate) commentary = `Chiếu hết (${pos.san})!`;
      else if (probe.inCheck()) commentary += ' — Chiếu Vua!';

      return { ply, moveNum, color: pos.color, san: pos.san, fen: pos.fen, evalCp, commentary };
    });

    const movePairs: {
      moveNum: number;
      whiteSan: string;
      whiteStep: number;
      blackSan?: string;
      blackStep?: number;
    }[] = [];

    for (let i = 0; i < movesAnalysis.length; i += 2) {
      const w = movesAnalysis[i];
      const b = movesAnalysis[i + 1];
      movePairs.push({
        moveNum: w.moveNum,
        whiteSan: w.san,
        whiteStep: w.ply,
        blackSan: b?.san,
        blackStep: b?.ply,
      });
    }

    return { positions, movesAnalysis, movePairs };
  }, [moveHistorySan]);

  useEffect(() => {
    if (!autoPlaying) return;
    const timer = setInterval(() => {
      setStep((prev) => {
        if (prev < analysisData.positions.length - 1) return prev + 1;
        setAutoPlaying(false);
        return prev;
      });
    }, 1100);
    return () => clearInterval(timer);
  }, [autoPlaying, analysisData.positions.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
      else if (e.key === 'ArrowRight')
        setStep((s) => Math.min(analysisData.positions.length - 1, s + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [analysisData.positions.length]);

  const currentFen = analysisData.positions[step]?.fen || 'start';
  const currentMoveInfo = step > 0 ? analysisData.movesAnalysis[step - 1] : null;
  const evalPawns = currentMoveInfo ? currentMoveInfo.evalCp / 100 : 0.2;
  const evalText = evalPawns > 0 ? `+${evalPawns.toFixed(2)}` : evalPawns.toFixed(2);
  const whiteBarPct = Math.min(96, Math.max(4, 50 + (currentMoveInfo?.evalCp ?? 20) / 20));

  return (
    <div className="space-y-6 pb-10">
      <div className="card-clean p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase text-wood-700">
            Trung Tâm Xem Lại & Phân Tích Ván Cờ
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-stone-900">
            Phân Tích Trận Đấu vs {level.name}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onNewGame} className="btn-black text-xs sm:text-sm flex items-center gap-1.5">
            <RotateCcw className="w-4 h-4" />
            <span>Đấu lại ván mới</span>
          </button>
          <button onClick={onBackToLevels} className="btn-white text-xs sm:text-sm">
            Chọn cấp độ khác
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Board + Vertical Eval Bar */}
        <div className="lg:col-span-7 card-clean p-5 space-y-4">
          <div className="flex gap-3 items-stretch max-w-[520px] mx-auto">
            {/* Eval Bar */}
            <div className="w-6 rounded-lg bg-stone-900 border border-stone-800 overflow-hidden flex flex-col justify-end relative shrink-0">
              <div
                className="w-full bg-wood-100 transition-all duration-300"
                style={{ height: `${whiteBarPct}%` }}
              />
              <span className="absolute top-1.5 inset-x-0 text-center text-[9px] font-bold text-wood-300">
                {evalText}
              </span>
            </div>

            {/* Chessboard */}
            <div className="flex-1 rounded-xl overflow-hidden border-4 border-stone-800 shadow-md">
              <Chessboard
                id="CoachVietAnalysisBoard"
                position={currentFen}
                boardOrientation={playerColor === 'w' ? 'white' : 'black'}
                arePiecesDraggable={false}
                customLightSquareStyle={{ backgroundColor: '#F0D9B5' }}
                customDarkSquareStyle={{ backgroundColor: '#B58863' }}
                animationDuration={180}
              />
            </div>
          </div>

          {/* Replay Navigation */}
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              onClick={() => setStep(0)}
              disabled={step === 0}
              className="btn-white px-3 py-2 text-xs"
              title="Về đầu ván"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="btn-white px-3 py-2 text-xs"
              title="Nước trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setAutoPlaying((p) => !p)}
              className="btn-brown px-4 py-2 text-xs flex items-center gap-1.5"
            >
              {autoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{autoPlaying ? 'Tạm dừng' : 'Tự động phát'}</span>
            </button>
            <button
              onClick={() => setStep((s) => Math.min(analysisData.positions.length - 1, s + 1))}
              disabled={step === analysisData.positions.length - 1}
              className="btn-white px-3 py-2 text-xs"
              title="Nước tiếp theo"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setStep(analysisData.positions.length - 1)}
              disabled={step === analysisData.positions.length - 1}
              className="btn-white px-3 py-2 text-xs"
              title="Đến cuối ván"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Move Details & Vertical Move Table */}
        <div className="lg:col-span-5 space-y-4">
          <div className="card-clean p-5 space-y-2">
            <h3 className="text-sm font-bold uppercase text-wood-700">
              {step > 0
                ? `Nước #${Math.ceil(step / 2)} — ${
                    currentMoveInfo?.color === 'w' ? 'Quân Trắng' : 'Quân Đen'
                  }`
                : 'Thế cờ xuất phát'}
            </h3>
            {currentMoveInfo ? (
              <>
                <div className="text-2xl font-extrabold text-stone-900">
                  {currentMoveInfo.san}
                </div>
                <p className="text-sm text-stone-600">{currentMoveInfo.commentary}</p>
                <p className="text-xs text-stone-500 pt-1">
                  Đánh giá thế trận: <strong className="text-stone-900">{evalText}</strong>
                </p>
              </>
            ) : (
              <p className="text-sm text-stone-500">
                Sử dụng nút điều hướng hoặc phím mũi tên Trái / Phải trên bàn phím để xem từng nước đi.
              </p>
            )}
          </div>

          <div className="card-clean p-5 space-y-3">
            <h4 className="text-sm font-bold text-stone-900">Biên Bản Nước Đi</h4>
            <div className="border border-stone-200 rounded-xl overflow-hidden">
              <div className="grid grid-cols-12 bg-wood-50 px-3 py-2 text-xs font-bold text-stone-600 border-b border-stone-200">
                <span className="col-span-2">#</span>
                <span className="col-span-5">Trắng</span>
                <span className="col-span-5">Đen</span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-stone-100 text-sm">
                {analysisData.movePairs.map((pair) => (
                  <div key={pair.moveNum} className="grid grid-cols-12 items-center px-2 py-1">
                    <span className="col-span-2 text-xs font-semibold text-stone-400 px-1">
                      {pair.moveNum}.
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep(pair.whiteStep)}
                      className={`col-span-5 text-left px-2 py-1 rounded-lg font-semibold text-xs ${
                        step === pair.whiteStep
                          ? 'bg-stone-900 text-white'
                          : 'text-stone-800 hover:bg-wood-50'
                      }`}
                    >
                      {pair.whiteSan}
                    </button>
                    <button
                      type="button"
                      disabled={!pair.blackStep}
                      onClick={() => pair.blackStep && setStep(pair.blackStep)}
                      className={`col-span-5 text-left px-2 py-1 rounded-lg font-semibold text-xs ${
                        pair.blackStep && step === pair.blackStep
                          ? 'bg-stone-900 text-white'
                          : 'text-stone-800 hover:bg-wood-50 disabled:text-stone-300'
                      }`}
                    >
                      {pair.blackSan || '—'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== MAIN PLAY VS COACH PHUNG DUC VIET COMPONENT ====================

export const BearBotPage: React.FC<BearBotPageProps> = ({ profile, onRecordBearGame }) => {
  const { getStockfishMove, stopSearch } = useStockfishEngine();

  const [screen, setScreen] = useState<VietScreen>('level-select');
  const [selectedLevel, setSelectedLevel] = useState<CoachVietLevel>(COACH_VIET_LEVELS[0]);
  const [timeControl, setTimeControl] = useState<TimeControlId>('rapid');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');

  const [game, setGame] = useState<Chess>(() => new Chess());
  const searchSessionRef = useRef(0);
  const recordedResultRef = useRef(false);

  // Clocks
  const [whiteTimeMs, setWhiteTimeMs] = useState<number | null>(TIME_CONTROLS.rapid.initialTimeMs);
  const [blackTimeMs, setBlackTimeMs] = useState<number | null>(TIME_CONTROLS.rapid.initialTimeMs);
  const lastTickRef = useRef<number | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [timeoutResult, setTimeoutResult] = useState<TimeoutResult>(null);

  // Board UI
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [lastMoveSquares, setLastMoveSquares] = useState<{ from: string; to: string } | null>(null);
  const [aiThinking, setAiThinking] = useState(false);

  // Live Commentary Chat
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const appendMessage = useCallback((text: string, sender: string) => {
    setMessages((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, sender, text },
    ]);
  }, []);

  const deductElapsedForTurn = useCallback((colorJustMoved: 'w' | 'b') => {
    const now = Date.now();
    if (lastTickRef.current !== null) {
      const elapsed = Math.max(0, now - lastTickRef.current);
      if (colorJustMoved === 'w') {
        setWhiteTimeMs((prev) => (prev === null ? null : Math.max(0, prev - elapsed)));
      } else {
        setBlackTimeMs((prev) => (prev === null ? null : Math.max(0, prev - elapsed)));
      }
    }
    lastTickRef.current = now;
  }, []);

  const startMatch = useCallback(
    (
      lvl: CoachVietLevel = selectedLevel,
      tc: TimeControlId = timeControl,
      side: 'w' | 'b' = playerColor
    ) => {
      searchSessionRef.current += 1;
      stopSearch();
      recordedResultRef.current = false;

      setSelectedLevel(lvl);
      setTimeControl(tc);
      setPlayerColor(side);
      setGame(new Chess());
      setTimeoutResult(null);
      setSelectedSq(null);
      setPendingPromotion(null);
      setLastMoveSquares(null);
      setAiThinking(false);

      const initMs = TIME_CONTROLS[tc].initialTimeMs;
      setWhiteTimeMs(initMs);
      setBlackTimeMs(initMs);
      lastTickRef.current = initMs !== null ? Date.now() : null;

      const intro: ChatMessage[] = [
        {
          id: 'intro-1',
          sender: 'BLV Trận Đấu',
          text: `Trận đấu ${TIME_CONTROLS[tc].name} (${TIME_CONTROLS[tc].badge}) giữa ${profile.name} và ${lvl.name} (${lvl.eloDisplay}) bắt đầu!`,
        },
        {
          id: 'intro-2',
          sender: lvl.name,
          text:
            lvl.id === 1
              ? 'Mình cùng chơi một ván cờ thật thoải mái nhé!'
              : lvl.id <= 3
              ? 'Lý thuyết khai cuộc thầy chuẩn bị kỹ rồi, cẩn thận từng nước nha!'
              : 'Bắt đầu thôi! Để thầy xem khả năng tính toán chiến thuật của bạn tới đâu nhé!',
        },
      ];
      setMessages(intro);
      setScreen('playing');
    },
    [playerColor, profile.name, selectedLevel, stopSearch, timeControl]
  );

  // Real-time countdown clock interval
  useEffect(() => {
    if (
      screen !== 'playing' ||
      game.isGameOver() ||
      timeoutResult !== null ||
      TIME_CONTROLS[timeControl].initialTimeMs === null
    ) {
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (lastTickRef.current !== null) {
        const elapsed = Math.max(0, now - lastTickRef.current);
        const turn = game.turn();
        if (turn === 'w' && whiteTimeMs !== null && whiteTimeMs - elapsed <= 0) {
          stopSearch();
          lastTickRef.current = null;
          const isPlayerFlagged = playerColor === 'w';
          setTimeoutResult(isPlayerFlagged ? 'timeout-loss' : 'timeout-win');
          appendMessage(
            isPlayerFlagged
              ? 'Hết giờ! Bạn đã hết thời gian thi đấu.'
              : `Hết giờ! ${selectedLevel.name} đã hết thời gian thi đấu.`,
            'BLV Trận Đấu'
          );
        } else if (turn === 'b' && blackTimeMs !== null && blackTimeMs - elapsed <= 0) {
          stopSearch();
          lastTickRef.current = null;
          const isPlayerFlagged = playerColor === 'b';
          setTimeoutResult(isPlayerFlagged ? 'timeout-loss' : 'timeout-win');
          appendMessage(
            isPlayerFlagged
              ? 'Hết giờ! Bạn đã hết thời gian thi đấu.'
              : `Hết giờ! ${selectedLevel.name} đã hết thời gian thi đấu.`,
            'BLV Trận Đấu'
          );
        }
      }
    }, 150);

    return () => clearInterval(interval);
  }, [
    appendMessage,
    blackTimeMs,
    game,
    playerColor,
    screen,
    selectedLevel.name,
    stopSearch,
    timeControl,
    timeoutResult,
    whiteTimeMs,
  ]);

  // Coach Viet AI Turn Effect (Exact multi-stage pipeline from co-vua-hlv-phung-duc-viet)
  useEffect(() => {
    if (
      screen !== 'playing' ||
      game.turn() === playerColor ||
      game.isGameOver() ||
      timeoutResult !== null
    ) {
      return;
    }

    let cancelled = false;
    const sessionId = ++searchSessionRef.current;
    const currentFen = game.fen();
    const aiColor: 'w' | 'b' = playerColor === 'w' ? 'b' : 'w';

    setAiThinking(true);

    const timer = setTimeout(async () => {
      const working = safeCloneChess(game);
      if (working.moves().length === 0) {
        setAiThinking(false);
        return;
      }

      let chosenMove: Move | null = null;

      // 1. Tactical punishment check for beginner levels
      if (
        !chosenMove &&
        selectedLevel.id <= 2 &&
        Math.random() >= selectedLevel.tacticalBlunderChance
      ) {
        const punish = findTacticalPunishment(working);
        if (punish) {
          try {
            chosenMove = working.move(punish);
          } catch {
            chosenMove = null;
          }
        }
      }

      // 2. Coach Viet's 150-Game PGN Opening Book & Repertoire
      if (!chosenMove) {
        const bookUci = await lookupCoachVietOpeningMove(
          selectedLevel,
          currentFen,
          working.history(),
          aiColor
        );
        if (bookUci && bookUci.length >= 4) {
          try {
            chosenMove = working.move({
              from: bookUci.slice(0, 2) as Square,
              to: bookUci.slice(2, 4) as Square,
              promotion: bookUci.length > 4 ? (bookUci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
            });
          } catch {
            chosenMove = null;
          }
        }
      }

      // 3. Opening principle: safe castling for Level >= 2
      if (!chosenMove && selectedLevel.id >= 2 && working.history().length <= 24) {
        const castleMove = working
          .moves({ verbose: true })
          .find((m) => m.san === 'O-O' || m.san === 'O-O-O');
        if (castleMove && !isHangingPieceBlunder(game, castleMove)) {
          try {
            chosenMove = working.move(castleMove);
          } catch {
            chosenMove = null;
          }
        }
      }

      // 4. Level 1 "Việt ipad kid" playful beginner random move
      if (!chosenMove && selectedLevel.id === 1 && Math.random() < selectedLevel.blunderChance) {
        const legal = working.moves({ verbose: true });
        if (legal.length > 0) {
          try {
            chosenMove = working.move(legal[Math.floor(Math.random() * legal.length)]);
          } catch {
            chosenMove = null;
          }
        }
      }

      // 5. Stockfish 16 WASM Engine + Anti-Blunder Guard
      if (!chosenMove) {
        try {
          const sfUci = await getStockfishMove({
            fen: currentFen,
            depth: selectedLevel.depth,
            movetime: selectedLevel.movetime,
            levelId: selectedLevel.id,
            hash: selectedLevel.hash,
          });

          if (cancelled || sessionId !== searchSessionRef.current) return;

          if (sfUci && sfUci.length >= 4) {
            const from = sfUci.slice(0, 2) as Square;
            const to = sfUci.slice(2, 4) as Square;
            const p = working.get(from);
            const isPromo =
              p?.type === 'p' &&
              ((p.color === 'w' && to[1] === '8') || (p.color === 'b' && to[1] === '1'));
            const promotion = isPromo
              ? ((sfUci[4] as 'q' | 'r' | 'b' | 'n') || 'q')
              : undefined;

            try {
              chosenMove = working.move({ from, to, promotion });
            } catch {
              chosenMove = null;
            }

            const guardActive = Math.random() >= selectedLevel.tacticalBlunderChance;
            if (
              selectedLevel.id >= 2 &&
              chosenMove &&
              guardActive &&
              isHangingPieceBlunder(game, chosenMove)
            ) {
              working.undo();
              chosenMove = null;
            }
          }
        } catch {
          // Fallback below
        }
      }

      // 6. Minimax Alpha-Beta JS Backup Engine
      if (!chosenMove) {
        const backupUci = getBackupMinimaxMove(
          currentFen,
          Math.min(selectedLevel.depth, 3),
          aiColor
        );
        if (backupUci && backupUci.length >= 4) {
          try {
            chosenMove = working.move({
              from: backupUci.slice(0, 2) as Square,
              to: backupUci.slice(2, 4) as Square,
              promotion:
                backupUci.length > 4 ? (backupUci[4] as 'q' | 'r' | 'b' | 'n') : 'q',
            });
          } catch {
            chosenMove = null;
          }
        }
      }

      // 7. Guaranteed safe legal fallback
      if (!chosenMove) {
        const legal = working.moves({ verbose: true });
        if (legal.length > 0) {
          chosenMove = working.move(legal[0]);
        }
      }

      if (cancelled || sessionId !== searchSessionRef.current) return;

      if (chosenMove) {
        deductElapsedForTurn(aiColor);
        setGame(working);
        setLastMoveSquares({ from: chosenMove.from, to: chosenMove.to });
        soundEngine.playMove(profile.soundEnabled);

        const comm = buildMatchCommentary(chosenMove, working, selectedLevel.name, false);
        appendMessage(comm.text, comm.sender);

        if (Math.random() < 0.22 && !working.isGameOver()) {
          const line =
            COACH_VIET_BANTER[Math.floor(Math.random() * COACH_VIET_BANTER.length)];
          appendMessage(line, selectedLevel.name);
        }
      }

      setAiThinking(false);
    }, 80);

    return () => {
      cancelled = true;
      stopSearch();
      clearTimeout(timer);
    };
  }, [
    appendMessage,
    deductElapsedForTurn,
    game,
    getStockfishMove,
    playerColor,
    profile.soundEnabled,
    screen,
    selectedLevel,
    stopSearch,
    timeoutResult,
  ]);

  // Evaluate game-over state and award stars once per match
  const isCheckmate = game.isCheckmate();
  const isDraw =
    game.isDraw() || game.isStalemate() || game.isThreefoldRepetition();
  const isPlayerTurn = game.turn() === playerColor;
  const playerWonByMate = !timeoutResult && isCheckmate && !isPlayerTurn;
  const botWonByMate = !timeoutResult && isCheckmate && isPlayerTurn;
  const playerWon = playerWonByMate || timeoutResult === 'timeout-win';
  const botWon = botWonByMate || timeoutResult === 'timeout-loss';
  const matchEnded = screen === 'playing' && (playerWon || botWon || isDraw);

  useEffect(() => {
    if (!matchEnded || recordedResultRef.current) return;
    recordedResultRef.current = true;

    if (playerWon) {
      soundEngine.playSuccess(profile.soundEnabled);
      fireCelebrationConfetti();
      onRecordBearGame(selectedLevel.statsKey, true, 0);
    } else if (botWon) {
      soundEngine.playWrong(profile.soundEnabled);
      onRecordBearGame(selectedLevel.statsKey, false, 0);
    } else if (isDraw) {
      soundEngine.playMove(profile.soundEnabled);
      onRecordBearGame(selectedLevel.statsKey, false, 0);
    }
  }, [
    botWon,
    isDraw,
    matchEnded,
    onRecordBearGame,
    playerWon,
    profile.soundEnabled,
    selectedLevel.statsKey,
  ]);

  const tryPlayerMove = (
    from: Square,
    to: Square,
    promotion: PromotionPieceChar = 'q'
  ): boolean => {
    if (game.turn() !== playerColor || game.isGameOver() || timeoutResult !== null) {
      return false;
    }
    const next = safeCloneChess(game);
    try {
      const mv = next.move({ from, to, promotion });
      if (!mv) return false;

      deductElapsedForTurn(playerColor);
      setGame(next);
      setSelectedSq(null);
      setPendingPromotion(null);
      setLastMoveSquares({ from: mv.from, to: mv.to });
      soundEngine.playMove(profile.soundEnabled);

      const comm = buildMatchCommentary(mv, next, selectedLevel.name, true);
      appendMessage(comm.text, comm.sender);
      return true;
    } catch {
      return false;
    }
  };

  const handleUndoMove = () => {
    if (aiThinking || matchEnded || game.history().length === 0) return;
    stopSearch();
    const next = safeCloneChess(game);
    next.undo();
    if (next.turn() !== playerColor && next.history().length > 0) {
      next.undo();
    }
    setGame(next);
    setSelectedSq(null);
    setPendingPromotion(null);
    setLastMoveSquares(null);
    appendMessage('Đã đi lại 1 lượt để bạn tính toán lại nước tốt hơn.', 'BLV Trận Đấu');
  };

  // Live displayed clock calculation
  const liveElapsed =
    lastTickRef.current !== null &&
    screen === 'playing' &&
    !game.isGameOver() &&
    timeoutResult === null
      ? Math.max(0, nowTick - lastTickRef.current)
      : 0;

  const liveWhiteMs =
    whiteTimeMs === null
      ? null
      : game.turn() === 'w'
      ? Math.max(0, whiteTimeMs - liveElapsed)
      : whiteTimeMs;

  const liveBlackMs =
    blackTimeMs === null
      ? null
      : game.turn() === 'b'
      ? Math.max(0, blackTimeMs - liveElapsed)
      : blackTimeMs;

  const playerClockMs = playerColor === 'w' ? liveWhiteMs : liveBlackMs;
  const coachClockMs = playerColor === 'w' ? liveBlackMs : liveWhiteMs;

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSq || matchEnded || aiThinking) return [];
    return game.moves({ square: selectedSq, verbose: true });
  }, [selectedSq, game, matchEnded, aiThinking]);

  const customSquareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (lastMoveSquares) {
      styles[lastMoveSquares.from] = { backgroundColor: 'rgba(139, 94, 60, 0.28)' };
      styles[lastMoveSquares.to] = { backgroundColor: 'rgba(139, 94, 60, 0.42)' };
    }
    if (selectedSq) {
      styles[selectedSq] = { backgroundColor: 'rgba(92, 58, 33, 0.4)' };
      for (const mv of legalMovesForSelected) {
        styles[mv.to] = mv.captured
          ? { background: 'radial-gradient(circle, transparent 58%, rgba(28, 25, 23, 0.36) 61%)' }
          : { background: 'radial-gradient(circle, rgba(28, 25, 23, 0.28) 21%, transparent 24%)' };
      }
    }
    if (game.inCheck()) {
      const turn = game.turn();
      for (const row of game.board()) {
        for (const p of row) {
          if (p && p.type === 'k' && p.color === turn) {
            styles[p.square] = {
              ...styles[p.square],
              boxShadow: 'inset 0 0 0 4px #1C1917',
            };
          }
        }
      }
    }
    return styles;
  }, [lastMoveSquares, selectedSq, legalMovesForSelected, game]);

  // ==================== SCREEN 1: LEVEL SELECT ====================
  if (screen === 'level-select') {
    return (
      <div className="space-y-6 pb-10">
        <section className="rounded-2xl p-6 sm:p-8 bg-stone-900 text-white border border-stone-800">
          <span className="inline-block px-3 py-1 rounded-md bg-wood-500/20 border border-wood-400/30 text-wood-300 text-xs font-semibold mb-2">
            Win Viet If You Can • Stockfish NNUE & Sách Khai Cuộc 150 Ván Thực Chiến
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold">
            Đấu Cờ Vua Cùng HLV Phùng Đức Việt
          </h1>
          <p className="text-stone-300 text-sm sm:text-base mt-1.5 max-w-2xl">
            Chọn 1 trong 5 cấp độ đối thủ — từ <strong>Việt ipad kid (Elo 400)</strong> tới{' '}
            <strong>HLV / AIM Phùng Đức Việt (Elo 3500+ Max)</strong>.
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {COACH_VIET_LEVELS.map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => {
                setSelectedLevel(lvl);
                setScreen('time-select');
              }}
              className="card-clean p-5 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <img
                    src={lvl.avatar}
                    alt={lvl.name}
                    className="w-14 h-14 rounded-full object-cover border-2 border-wood-400 shrink-0"
                  />
                  <div className="text-right">
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-stone-900 text-white text-xs font-bold">
                      Level {lvl.id}
                    </span>
                    <div className="text-xs font-bold text-wood-700 mt-1">
                      {lvl.eloDisplay}
                    </div>
                  </div>
                </div>

                <div>
                  <h2 className="text-lg font-bold text-stone-900">{lvl.name}</h2>
                  <p className="text-xs font-semibold text-wood-700">{lvl.subtitle}</p>
                </div>

                <p className="text-xs text-stone-600 leading-relaxed">
                  {lvl.description}
                </p>
              </div>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
                <span className="text-stone-500">Đấu tập thực chiến</span>
                <span className="text-stone-900 group-hover:translate-x-0.5 transition-transform">
                  Chọn đối thủ này →
                </span>
              </div>
            </button>
          ))}
        </section>
      </div>
    );
  }

  // ==================== SCREEN 2: TIME CONTROL & SIDE SELECT ====================
  if (screen === 'time-select') {
    return (
      <div className="max-w-3xl mx-auto space-y-6 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setScreen('level-select')}
            className="btn-white text-xs sm:text-sm flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại chọn Level</span>
          </button>

          <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-white border border-stone-300">
            <img
              src={selectedLevel.avatar}
              alt={selectedLevel.name}
              className="w-9 h-9 rounded-full object-cover border border-wood-400"
            />
            <div>
              <span className="text-[10px] font-bold uppercase text-stone-400 block">
                Đối thủ đã chọn
              </span>
              <span className="text-sm font-bold text-stone-900">
                {selectedLevel.name} ({selectedLevel.eloDisplay})
              </span>
            </div>
          </div>
        </div>

        <div className="card-clean p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-1">
            <span className="text-xs font-semibold uppercase text-wood-700">Bước 2 / 2</span>
            <h2 className="text-2xl font-bold text-stone-900">Chọn Thể Loại Cờ & Màu Quân</h2>
            <p className="text-sm text-stone-500">
              Chọn quy định thời gian thi đấu và màu quân bạn muốn cầm.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(Object.keys(TIME_CONTROLS) as TimeControlId[]).map((tcKey) => {
              const tc = TIME_CONTROLS[tcKey];
              const active = timeControl === tcKey;
              return (
                <button
                  key={tcKey}
                  type="button"
                  onClick={() => setTimeControl(tcKey)}
                  className={`p-4 rounded-xl border-2 text-left flex flex-col justify-between gap-3 transition-colors ${
                    active
                      ? 'bg-wood-50 border-stone-900'
                      : 'bg-white border-stone-200 hover:border-wood-400'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Clock className="w-5 h-5 text-wood-600" />
                      <span className="px-2.5 py-0.5 rounded-full bg-stone-900 text-white text-xs font-bold">
                        {tc.badge}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-stone-900">{tc.name}</h3>
                    <p className="text-xs text-wood-700 font-medium mb-2">{tc.displayTime}</p>
                    <p className="text-xs text-stone-500 leading-relaxed">{tc.description}</p>
                  </div>

                  {active && (
                    <span className="text-xs font-bold text-stone-900">✓ Đã chọn</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Choose Side */}
          <div className="space-y-2 pt-2 border-t border-stone-100">
            <label className="block text-xs font-semibold uppercase text-stone-500 text-center">
              Chọn màu quân của bạn
            </label>
            <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
              <button
                type="button"
                onClick={() => setPlayerColor('w')}
                className={`py-2.5 px-4 rounded-xl border font-semibold text-sm ${
                  playerColor === 'w'
                    ? 'bg-wood-100 border-stone-900 text-stone-900'
                    : 'bg-white border-stone-200 text-stone-600'
                }`}
              >
                ♔ Cầm Quân Trắng
              </button>
              <button
                type="button"
                onClick={() => setPlayerColor('b')}
                className={`py-2.5 px-4 rounded-xl border font-semibold text-sm ${
                  playerColor === 'b'
                    ? 'bg-stone-900 border-stone-900 text-white'
                    : 'bg-white border-stone-200 text-stone-600'
                }`}
              >
                ♚ Cầm Quân Đen
              </button>
            </div>
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => startMatch(selectedLevel, timeControl, playerColor)}
              className="btn-black px-8 py-3 text-base"
            >
              Bắt Đầu Trận Đấu
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== SCREEN 4: POST-GAME ANALYSIS ====================
  if (screen === 'analysis') {
    return (
      <AnalysisScreen
        moveHistorySan={game.history()}
        level={selectedLevel}
        playerColor={playerColor}
        onNewGame={() => startMatch(selectedLevel, timeControl, playerColor)}
        onBackToLevels={() => {
          stopSearch();
          setScreen('level-select');
        }}
      />
    );
  }

  // ==================== SCREEN 3: LIVE MATCH ARENA ====================
  return (
    <div className="space-y-5 pb-10">
      {/* END OF MATCH MODAL */}
      {matchEnded && (
        <div className="fixed inset-0 z-50 bg-stone-900/65 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 text-center shadow-2xl border border-stone-200 space-y-4 animate-pop">
            <h2 className="text-xl font-extrabold text-stone-900">
              {playerWon
                ? timeoutResult === 'timeout-win'
                  ? 'HẾT GIỜ — BẠN ĐÃ CHIẾN THẮNG!'
                  : 'CHIẾN THẮNG XUẤT SẮC!'
                : botWon
                ? timeoutResult === 'timeout-loss'
                  ? 'HẾT GIỜ THI ĐẤU!'
                  : 'BỊ CHIẾU HẾT!'
                : 'VÁN CỜ HÒA KỊCH TÍNH!'}
            </h2>

            <img
              src={
                playerWon
                  ? COACH_VIET_IMAGES.playerWin
                  : botWon
                  ? COACH_VIET_IMAGES.botWin
                  : COACH_VIET_IMAGES.draw
              }
              alt="Kết quả trận đấu"
              className="w-40 h-52 object-cover rounded-xl mx-auto border-2 border-wood-400"
            />

            <p className="text-sm text-stone-600 leading-relaxed">
              {playerWon ? (
                <>
                  Bạn đã xuất sắc vượt qua <strong>{selectedLevel.name}</strong> ({selectedLevel.eloDisplay})!
                </>
              ) : botWon ? (
                <>
                  <strong>{selectedLevel.name}</strong> đã giành chiến thắng ván này. Hãy mở Phân tích ván cờ để xem lại bước ngoặt nhé!
                </>
              ) : (
                <>Hai bên thi đấu ngang tài ngang sức!</>
              )}
            </p>

            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button
                onClick={() => {
                  stopSearch();
                  setScreen('analysis');
                }}
                className="btn-brown text-xs sm:text-sm flex items-center gap-1.5"
              >
                <BarChart2 className="w-4 h-4" />
                <span>Phân Tích Ván Cờ</span>
              </button>
              <button
                onClick={() => startMatch(selectedLevel, timeControl, playerColor)}
                className="btn-black text-xs sm:text-sm"
              >
                Chơi Lại Ván Mới
              </button>
              <button
                onClick={() => {
                  stopSearch();
                  setScreen('level-select');
                }}
                className="btn-white text-xs sm:text-sm"
              >
                Đổi Cấp Độ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP MATCH HEADER */}
      <div className="card-clean p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-stone-900">
            Win Viet If You Can — Đấu với {selectedLevel.name}
          </h1>
          <p className="text-xs text-stone-500">
            Cấp độ {selectedLevel.id} ({selectedLevel.eloDisplay}) • Chế độ:{' '}
            <strong>
              {TIME_CONTROLS[timeControl].name} ({TIME_CONTROLS[timeControl].badge})
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              stopSearch();
              setScreen('level-select');
            }}
            className="btn-white px-3 py-1.5 text-xs"
          >
            Đổi Cấp Độ
          </button>
          <button
            onClick={() => {
              stopSearch();
              setScreen('time-select');
            }}
            className="btn-white px-3 py-1.5 text-xs"
          >
            Thể Loại Cờ
          </button>
          {game.history().length > 0 && (
            <button
              onClick={() => {
                stopSearch();
                setScreen('analysis');
              }}
              className="btn-brown px-3 py-1.5 text-xs flex items-center gap-1"
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Phân Tích Ván Cờ</span>
            </button>
          )}
        </div>
      </div>

      {/* 3-COLUMN ARENA: FIDE PROFILE | CHESSBOARD & CLOCKS | LIVE COMMENTARY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: COACH VIET FIDE PROFILE & ELO STATS */}
        <aside className="lg:col-span-3 space-y-4 order-2 lg:order-1">
          <div className="card-clean p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-stone-800 text-center pb-1.5 border-b border-stone-200">
              Hồ sơ FIDE HLV Phùng Đức Việt
            </div>
            <img
              src={COACH_VIET_IMAGES.fideProfile}
              alt="Hồ sơ FIDE HLV Phùng Đức Việt"
              className="w-full rounded-lg border border-stone-200 object-contain"
            />
          </div>

          <div className="card-clean p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-stone-800 text-center pb-1.5 border-b border-stone-200">
              Thống kê ELO Chớp & Siêu Chớp
            </div>
            <img
              src={COACH_VIET_IMAGES.eloStats}
              alt="Thống kê ELO HLV Phùng Đức Việt"
              className="w-full rounded-lg border border-stone-200 object-contain"
            />
          </div>
        </aside>

        {/* CENTER COLUMN: CLOCKS & WOODEN CHESSBOARD */}
        <main className="lg:col-span-6 card-clean p-4 sm:p-5 space-y-3 order-1 lg:order-2">
          <ChessClockCard
            name={selectedLevel.name}
            elo={selectedLevel.eloDisplay}
            avatarSrc={selectedLevel.avatar}
            remainingMs={coachClockMs}
            isActive={game.turn() !== playerColor && !matchEnded}
          />

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => startMatch(selectedLevel, timeControl, playerColor)}
              className="btn-white py-1.5 px-2 text-xs flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ván mới</span>
            </button>

            <button
              onClick={() =>
                startMatch(selectedLevel, timeControl, playerColor === 'w' ? 'b' : 'w')
              }
              className="btn-white py-1.5 px-2 text-xs"
            >
              Đổi phe ({playerColor === 'w' ? 'Trắng' : 'Đen'})
            </button>

            <button
              onClick={handleUndoMove}
              disabled={aiThinking || matchEnded || game.history().length === 0}
              className="btn-white py-1.5 px-2 text-xs flex items-center justify-center gap-1"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Đi lại</span>
            </button>
          </div>

          <div className="max-w-[490px] mx-auto">
            <div className="chessboard-touch-guard rounded-xl overflow-hidden border-4 border-stone-800 shadow-md">
              <Chessboard
                id="CoachVietMatchBoard"
                position={game.fen()}
                boardOrientation={playerColor === 'w' ? 'white' : 'black'}
                arePiecesDraggable={!matchEnded && !aiThinking}
                promotionDialogVariant="modal"
                showPromotionDialog={Boolean(pendingPromotion)}
                promotionToSquare={pendingPromotion?.to ?? null}
                onPromotionCheck={(sourceSq, targetSq) =>
                  !matchEnded &&
                  !aiThinking &&
                  game.turn() === playerColor &&
                  isLegalPawnPromotion(game, sourceSq as Square, targetSq as Square)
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
                  if (matchEnded || aiThinking || game.turn() !== playerColor) return;

                  if (selectedSq && selectedSq !== square) {
                    const isLegal = game
                      .moves({ square: selectedSq, verbose: true })
                      .some((m) => m.to === square);
                    if (isLegal) {
                      if (isLegalPawnPromotion(game, selectedSq, square)) {
                        setPendingPromotion({ from: selectedSq, to: square });
                        setSelectedSq(null);
                        return;
                      }
                      tryPlayerMove(selectedSq, square);
                      return;
                    }
                  }

                  const piece = game.get(square);
                  if (piece && piece.color === playerColor) {
                    setSelectedSq(square);
                  } else {
                    setSelectedSq(null);
                  }
                }}
                customSquareStyles={customSquareStyles}
                customLightSquareStyle={{ backgroundColor: '#F0D9B5' }}
                customDarkSquareStyle={{ backgroundColor: '#B58863' }}
                animationDuration={190}
              />
            </div>
          </div>

          <ChessClockCard
            name={profile.name}
            elo={playerColor === 'w' ? 'Cầm quân Trắng' : 'Cầm quân Đen'}
            initialLetter={(profile.name.trim()[0] || 'B').toUpperCase()}
            remainingMs={playerClockMs}
            isActive={game.turn() === playerColor && !matchEnded}
          />
        </main>

        {/* RIGHT COLUMN: LIVE MATCH COMMENTARY & MOVE COUNT */}
        <aside className="lg:col-span-3 card-clean overflow-hidden flex flex-col order-3">
          <div className="px-4 py-3 bg-wood-50 border-b border-stone-200 flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-stone-800">
              Bình Luận Trận Đấu
            </span>
            <span className="text-[11px] font-semibold text-wood-700">
              {aiThinking ? 'Thầy Việt đang tính...' : `${Math.ceil(game.history().length / 2)} nước`}
            </span>
          </div>

          <div
            ref={chatScrollRef}
            className="p-3.5 h-[430px] overflow-y-auto space-y-2.5 bg-white"
          >
            {messages.map((msg) => {
              const isCoach = msg.sender === selectedLevel.name;
              return (
                <div
                  key={msg.id}
                  className={`p-2.5 rounded-xl border text-xs leading-relaxed ${
                    isCoach
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-wood-50/70 text-stone-800 border-stone-200'
                  }`}
                >
                  <div
                    className={`font-bold mb-0.5 ${
                      isCoach ? 'text-wood-300' : 'text-wood-700'
                    }`}
                  >
                    {msg.sender}
                  </div>
                  <div>{msg.text}</div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
};
