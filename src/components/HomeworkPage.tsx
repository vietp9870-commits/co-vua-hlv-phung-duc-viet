import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import { HomeworkAssignment, KidProfile, Puzzle } from '../types';
import { loadHomeworkPdfBlob } from '../utils/pdfStore';
import {
  extractPromotionChar,
  isLegalPawnPromotion,
  PendingPromotion,
  PromotionPieceChar,
} from '../utils/promotion';
import { soundEngine } from '../utils/sound';

interface HomeworkPageProps {
  homeworks: HomeworkAssignment[];
  profile: KidProfile;
  isCoach?: boolean;
  onSolveHomeworkPuzzle: (assignmentId: string, puzzle: Puzzle) => void;
  onMarkHomeworkDone: (assignmentId: string) => void;
  onOpenCoachUpload?: () => void;
}

interface RecordedMove {
  san: string;
  color: 'w' | 'b';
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

export const HomeworkPage: React.FC<HomeworkPageProps> = ({
  homeworks,
  profile,
  isCoach = false,
  onSolveHomeworkPuzzle,
  onMarkHomeworkDone,
  onOpenCoachUpload,
}) => {
  const [selectedHwId, setSelectedHwId] = useState<string | null>(null);
  const selectedHw = useMemo(
    () => homeworks.find((h) => h.id === selectedHwId) || null,
    [homeworks, selectedHwId]
  );

  // PDF URL loading (prefers cloud Supabase Storage public URL, falls back to local IndexedDB blob)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;

    if (!selectedHw?.pdfAttachment) {
      setPdfUrl(null);
      return;
    }

    if (selectedHw.pdfAttachment.pdfUrl) {
      setPdfUrl(selectedHw.pdfAttachment.pdfUrl);
      return;
    }

    if (!selectedHw.pdfAttachment.fileId) {
      setPdfUrl(null);
      return;
    }

    loadHomeworkPdfBlob(selectedHw.pdfAttachment.fileId)
      .then((blob) => {
        if (cancelled || !blob) return;
        activeUrl = URL.createObjectURL(blob);
        setPdfUrl(activeUrl);
      })
      .catch(() => {
        if (!cancelled) setPdfUrl(null);
      });

    return () => {
      cancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [selectedHw]);

  // Interactive Chessboard state for homework puzzles
  const puzzles = selectedHw?.puzzles || [];
  const [activePuzzleIdx, setActivePuzzleIdx] = useState(0);
  const activePuzzle = puzzles[activePuzzleIdx];

  useEffect(() => {
    setActivePuzzleIdx(0);
  }, [selectedHwId]);

  const gameRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState('start');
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

  const initBoard = useCallback((puzzle: Puzzle | undefined) => {
    if (!puzzle) return;
    try {
      const c = new Chess(puzzle.fen);
      gameRef.current = c;
      setFen(c.fen());
      const t = c.turn();
      setInitialTurn(t);
      setOrientation(t === 'b' ? 'black' : 'white');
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
    setLastMoveSquares(null);
    setHintSquare(null);
    setShowHintText(false);
    setWrongShake(false);
    setWaitingOpponent(false);
    setStatusState('playing');
  }, []);

  useEffect(() => {
    initBoard(activePuzzle);
  }, [activePuzzle, initBoard]);

  const tryPlayerMove = (
    from: Square,
    to: Square,
    promotion: PromotionPieceChar = 'q'
  ): boolean => {
    if (!activePuzzle || !selectedHw || statusState === 'solved' || waitingOpponent) {
      return false;
    }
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
    const isFinalMate =
      stepIdx === activePuzzle.solutionMoves.length - 1 && chess.isCheckmate();

    if (!isExactSan && !isExactUci && !isFinalMate) {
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
    setRecordedMoves((prev) => [...prev, { san: played.san, color: played.color }]);

    const nextIdx = stepIdx + 1;
    if (nextIdx >= activePuzzle.solutionMoves.length || chess.isCheckmate()) {
      setStatusState('solved');
      soundEngine.playSuccess(profile.soundEnabled);
      onSolveHomeworkPuzzle(selectedHw.id, activePuzzle);
    } else {
      setStatusState('good_step');
      setWaitingOpponent(true);
      soundEngine.playMove(profile.soundEnabled);

      setTimeout(() => {
        const oppStr = activePuzzle.solutionMoves[nextIdx];
        const oppRes = applyFlexibleMove(chess, oppStr);
        setFen(chess.fen());
        if (oppRes) {
          setLastMoveSquares({ from: oppRes.from, to: oppRes.to });
          setRecordedMoves((prev) => [...prev, { san: oppRes.san, color: oppRes.color }]);
          soundEngine.playMove(profile.soundEnabled);
        }
        const afterIdx = nextIdx + 1;
        setStepIdx(afterIdx);
        setWaitingOpponent(false);
        if (afterIdx >= activePuzzle.solutionMoves.length) {
          setStatusState('solved');
          soundEngine.playSuccess(profile.soundEnabled);
          onSolveHomeworkPuzzle(selectedHw.id, activePuzzle);
        }
      }, 550);
    }
    return true;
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

  const scoreRows = useMemo(() => {
    const rows: { moveNumber: number; white?: string; black?: string }[] = [];
    if (recordedMoves.length === 0) return rows;
    let idx = 0;
    let moveNo = 1;
    if (initialTurn === 'b') {
      rows.push({ moveNumber: moveNo, white: undefined, black: recordedMoves[0].san });
      idx = 1;
      moveNo = 2;
    }
    while (idx < recordedMoves.length) {
      rows.push({
        moveNumber: moveNo,
        white: recordedMoves[idx]?.san,
        black: recordedMoves[idx + 1]?.san,
      });
      idx += 2;
      moveNo += 1;
    }
    return rows;
  }, [recordedMoves, initialTurn]);

  // =========================================================================
  // LIST VIEW: ALL ASSIGNED HOMEWORKS
  // =========================================================================
  if (!selectedHw) {
    return (
      <div className="space-y-6 pb-10">
        <section className="rounded-2xl p-6 sm:p-8 bg-stone-900 text-white border border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-block px-2.5 py-0.5 rounded bg-stone-800 border border-stone-700 text-wood-300 text-xs font-semibold">
              Bài Tập Về Nhà • Giao bởi HLV Phùng Đức Việt
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">
              Bài Tập Về Nhà Của Lớp
            </h1>
            <p className="text-sm text-stone-300 max-w-2xl">
              Hoàn thành đầy đủ các phiếu bài tập PDF và thế cờ do HLV giao sau mỗi buổi học.
            </p>
          </div>

          {isCoach && onOpenCoachUpload && (
            <button
              type="button"
              onClick={onOpenCoachUpload}
              className="btn-brown px-5 py-2.5 text-sm shrink-0 self-start md:self-center"
            >
              + Giao bài tập mới (HLV)
            </button>
          )}
        </section>

        {homeworks.length === 0 ? (
          <div className="card-clean p-12 text-center space-y-2">
            <BookOpen className="w-8 h-8 text-wood-600 mx-auto" />
            <h2 className="text-base font-bold text-stone-900">
              Hiện chưa có Bài tập về nhà mới
            </h2>
            <p className="text-xs sm:text-sm text-stone-500">
              Khi HLV Phùng Đức Việt đăng bài tập mới, danh sách bài sẽ hiển thị tại đây.
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {homeworks.map((hw) => {
              const solvedPzCount = hw.puzzles.filter((p) =>
                profile.completedHomeworkPuzzleIds.includes(p.id)
              ).length;
              const isAllDone =
                profile.completedHomeworkIds.includes(hw.id) ||
                (hw.puzzles.length > 0 && solvedPzCount >= hw.puzzles.length);

              return (
                <button
                  key={hw.id}
                  type="button"
                  onClick={() => setSelectedHwId(hw.id)}
                  className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-4 group"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded bg-wood-100 text-wood-800 text-xs font-bold">
                        {hw.dueDate ? `Hạn nộp: ${hw.dueDate}` : 'Bài tập lớp'}
                      </span>
                      {isAllDone && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-wood-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Đã hoàn thành</span>
                        </span>
                      )}
                    </div>

                    <h2 className="text-lg font-bold text-stone-900 group-hover:text-wood-700 transition-colors">
                      {hw.title}
                    </h2>

                    {hw.description && (
                      <p className="text-sm text-stone-600 line-clamp-2 leading-relaxed">
                        {hw.description}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      {hw.puzzles.length > 0 && (
                        <span className="px-2 py-0.5 rounded bg-stone-900 text-white text-xs font-semibold">
                          Đã giải {solvedPzCount}/{hw.puzzles.length} thế cờ
                        </span>
                      )}
                      {hw.pdfAttachment && (
                        <span className="px-2 py-0.5 rounded bg-wood-50 border border-wood-200 text-wood-800 text-xs font-semibold">
                          Đính kèm PDF
                        </span>
                      )}
                      {hw.externalUrl && (
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 text-xs font-semibold">
                          Có link tài liệu
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold w-full">
                    <span className="text-wood-700">Mở bài tập về nhà</span>
                    <span className="inline-flex items-center gap-1 text-stone-900 group-hover:translate-x-0.5 transition-transform">
                      <span>Vào làm bài</span>
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // DETAIL VIEW: SOLVE HOMEWORK PUZZLES & VIEW PDF / LINK
  // =========================================================================
  const isMarkedDone = profile.completedHomeworkIds.includes(selectedHw.id);

  return (
    <div className="space-y-5 pb-10">
      <section className="rounded-2xl p-5 bg-stone-900 text-white border border-stone-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedHwId(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-wood-200 text-xs font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Danh sách Bài tập về nhà</span>
            </button>
            <h1 className="text-xl sm:text-2xl font-bold text-white pt-1">
              {selectedHw.title}
            </h1>
            {selectedHw.description && (
              <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                {selectedHw.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            {selectedHw.externalUrl && (
              <a
                href={selectedHw.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-wood-200 inline-flex items-center gap-1.5"
              >
                <span>Mở Link bài tập</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <button
              type="button"
              disabled={isMarkedDone}
              onClick={() => onMarkHomeworkDone(selectedHw.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                isMarkedDone
                  ? 'bg-wood-600/40 text-wood-200 border border-wood-500/40 cursor-default'
                  : 'btn-brown'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isMarkedDone ? 'Đã nộp hoàn thành' : 'Đánh dấu hoàn thành'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* PDF VIEWER IF ATTACHED */}
      {selectedHw.pdfAttachment && (
        <section className="card-clean p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-wood-700" />
              <h2 className="text-base font-bold text-stone-900">
                Phiếu bài tập PDF: {selectedHw.pdfAttachment.fileName}
              </h2>
            </div>

            {pdfUrl && (
              <a
                href={pdfUrl}
                download={selectedHw.pdfAttachment.fileName}
                className="btn-black px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải file PDF về máy</span>
              </a>
            )}
          </div>

          {pdfUrl ? (
            <iframe
              title={selectedHw.pdfAttachment.fileName}
              src={pdfUrl}
              className="w-full h-[560px] rounded-xl border border-stone-300 bg-stone-100"
            />
          ) : (
            <div className="p-6 text-center text-xs text-stone-500 rounded-xl bg-stone-50 border border-stone-200">
              Đang nạp tài liệu PDF...
            </div>
          )}
        </section>
      )}

      {/* INTERACTIVE CHESSBOARD IF PUZZLES EXIST */}
      {puzzles.length > 0 && activePuzzle && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <main className="lg:col-span-8 card-clean p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-wood-50 border border-stone-200 rounded-xl p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-stone-900 text-white">
                    {orientation === 'white' ? 'Trắng đi' : 'Đen đi'}
                  </span>
                  <span className="text-xs font-bold text-wood-700">
                    Bài {activePuzzleIdx + 1}/{puzzles.length} • {activePuzzle.title}
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-stone-900">
                  {activePuzzle.instruction}
                </h2>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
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
                  onClick={() => initBoard(activePuzzle)}
                  className="btn-white px-2.5 py-2 text-xs"
                  title="Làm lại"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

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
                  id="HomeworkPuzzleBoard"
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
                  onPieceDrop={(s, t, piece) =>
                    tryPlayerMove(s as Square, t as Square, extractPromotionChar(piece))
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
                      setSelectedSq(square);
                    } else {
                      setSelectedSq(null);
                    }
                  }}
                  customSquareStyles={{
                    ...(lastMoveSquares
                      ? {
                          [lastMoveSquares.from]: { backgroundColor: 'rgba(139, 94, 60, 0.28)' },
                          [lastMoveSquares.to]: { backgroundColor: 'rgba(139, 94, 60, 0.42)' },
                        }
                      : {}),
                    ...(hintSquare
                      ? {
                          [hintSquare]: {
                            backgroundColor: 'rgba(92, 58, 33, 0.35)',
                            boxShadow: 'inset 0 0 0 3px #1C1917',
                          },
                        }
                      : {}),
                  }}
                  customLightSquareStyle={{ backgroundColor: '#F0D9B5' }}
                  customDarkSquareStyle={{ backgroundColor: '#B58863' }}
                  animationDuration={200}
                />
              </div>
            </div>

            {statusState === 'solved' && (
              <div className="p-4 rounded-xl bg-wood-50 border border-wood-400 flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-stone-900">
                  Chính xác! Đã giải xong bài {activePuzzleIdx + 1}/{puzzles.length}.
                </span>
                {activePuzzleIdx < puzzles.length - 1 && (
                  <button
                    type="button"
                    onClick={() => setActivePuzzleIdx((i) => i + 1)}
                    className="btn-black px-4 py-2 text-xs flex items-center gap-1.5"
                  >
                    <span>Bài tiếp theo</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </main>

          {/* RIGHT: MOVE NOTATION */}
          <aside className="lg:col-span-4 card-clean p-5 flex flex-col justify-between gap-4 min-h-[340px]">
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="text-base font-bold text-stone-900">Biên bản nước đi</h3>
                <span className="text-xs font-semibold text-wood-700">
                  Bài {activePuzzleIdx + 1}/{puzzles.length}
                </span>
              </div>

              <div className="grid grid-cols-12 px-3 py-1.5 rounded-lg bg-stone-100 text-xs font-bold text-stone-600">
                <span className="col-span-2">#</span>
                <span className="col-span-5">Trắng</span>
                <span className="col-span-5">Đen</span>
              </div>

              {scoreRows.length === 0 ? (
                <div className="py-10 px-4 text-center rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-500">
                  Thực hiện nước đi trên bàn cờ để ghi biên bản.
                </div>
              ) : (
                <div className="space-y-1">
                  {scoreRows.map((r) => (
                    <div
                      key={r.moveNumber}
                      className="grid grid-cols-12 items-center px-3 py-2 rounded-lg border border-stone-200 bg-white text-sm font-mono"
                    >
                      <span className="col-span-2 text-xs font-bold text-stone-400">
                        {r.moveNumber}.
                      </span>
                      <span className="col-span-5 font-semibold text-stone-900">
                        {r.white || '...'}
                      </span>
                      <span className="col-span-5 font-semibold text-stone-900">
                        {r.black || ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {puzzles.length > 1 && (
              <div className="pt-3 border-t border-stone-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={activePuzzleIdx === 0}
                  onClick={() => setActivePuzzleIdx((i) => Math.max(0, i - 1))}
                  className="btn-white px-3 py-2 text-xs disabled:opacity-40"
                >
                  ← Bài trước
                </button>
                <button
                  type="button"
                  disabled={activePuzzleIdx >= puzzles.length - 1}
                  onClick={() =>
                    setActivePuzzleIdx((i) => Math.min(puzzles.length - 1, i + 1))
                  }
                  className="btn-black px-3 py-2 text-xs disabled:opacity-40"
                >
                  Bài sau →
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
