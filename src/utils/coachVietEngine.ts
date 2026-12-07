import { useCallback, useEffect, useRef } from 'react';
import { Chess, Move, Square } from 'chess.js';

export interface CoachVietLevel {
  id: 1 | 2 | 3 | 4 | 5;
  statsKey: 'cub' | 'panda' | 'grizzly';
  name: string;
  subtitle: string;
  elo: string;
  eloDisplay: string;
  eloNum: number;
  skillLevel: number;
  depth: number;
  movetime: number;
  hash: number;
  blunderChance: number;
  tacticalBlunderChance: number;
  useOpeningBook: boolean;
  maxOpeningPlies: number;
  avatar: string;
  description: string;
}

export const COACH_VIET_LEVELS: CoachVietLevel[] = [
  {
    id: 1,
    statsKey: 'cub',
    name: 'Việt ipad kid',
    subtitle: 'Người mới tập chơi',
    elo: 'Elo 400',
    eloDisplay: 'Elo 400',
    eloNum: 400,
    skillLevel: 0,
    depth: 2,
    movetime: 120,
    hash: 16,
    blunderChance: 0.6,
    tacticalBlunderChance: 0.98,
    useOpeningBook: true,
    maxOpeningPlies: 4,
    avatar: '/coach-viet/avatars/face_level1.jpg',
    description:
      'Người mới tập chơi giải trí vui vẻ, thường đi những nước đi ngô nghê và thoải mái.',
  },
  {
    id: 2,
    statsKey: 'cub',
    name: 'Việt Vụng Về',
    subtitle: 'Kỳ thủ tập chơi',
    elo: 'Elo 850',
    eloDisplay: 'Elo 850',
    eloNum: 850,
    skillLevel: 3,
    depth: 3,
    movetime: 220,
    hash: 32,
    blunderChance: 0,
    tacticalBlunderChance: 0.8,
    useOpeningBook: true,
    maxOpeningPlies: 4,
    avatar: '/coach-viet/avatars/face_level2.jpg',
    description:
      'Lối chơi ngây thơ dễ chịu, tuân thủ nguyên tắc khai cuộc & nhập thành, thỉnh thoảng sơ hở cờ.',
  },
  {
    id: 3,
    statsKey: 'panda',
    name: 'Việt Junior Prime',
    subtitle: 'Kỳ thủ phong trào',
    elo: 'Elo 1000',
    eloDisplay: 'Elo 1000',
    eloNum: 1000,
    skillLevel: 6,
    depth: 5,
    movetime: 320,
    hash: 32,
    blunderChance: 0,
    tacticalBlunderChance: 0.3,
    useOpeningBook: true,
    maxOpeningPlies: 8,
    avatar: '/coach-viet/avatars/face_level3.jpg',
    description:
      'Thi đấu nhẹ nhàng thư giãn, phát triển quân bài bản, nhập thành an toàn và chớp thời cơ cơ bản.',
  },
  {
    id: 4,
    statsKey: 'panda',
    name: 'Việt Trưởng Thành',
    subtitle: 'Kỳ thủ phong trào khá',
    elo: 'Elo 1200',
    eloDisplay: 'Elo 1200',
    eloNum: 1200,
    skillLevel: 9,
    depth: 7,
    movetime: 520,
    hash: 32,
    blunderChance: 0,
    tacticalBlunderChance: 0.1,
    useOpeningBook: true,
    maxOpeningPlies: 10,
    avatar: '/coach-viet/avatars/face_level4.jpg',
    description:
      'Thi đấu điềm tĩnh vừa sức, khai cuộc chuẩn xác, nhập thành vững chắc và chớp thời cơ tốt.',
  },
  {
    id: 5,
    statsKey: 'grizzly',
    name: 'HLV Phùng Đức Việt + Stockfish',
    subtitle: 'HLV / AIM Phùng Đức Việt',
    elo: 'Elo 3500+',
    eloDisplay: 'Elo 3500+ Max',
    eloNum: 3500,
    skillLevel: 20,
    depth: 20,
    movetime: 2200,
    hash: 32,
    blunderChance: 0,
    tacticalBlunderChance: 0,
    useOpeningBook: true,
    maxOpeningPlies: 30,
    avatar: '/coach-viet/avatars/face_level5.jpg',
    description:
      'Phong độ đỉnh cao HLV Phùng Đức Việt kết hợp sức mạnh Stockfish NNUE & sách khai cuộc 150 ván thực chiến — tấn công dũng mãnh và áp đảo toàn diện.',
  },
];

export type TimeControlId = 'blitz' | 'rapid' | 'casual';

export interface TimeControlConfig {
  id: TimeControlId;
  name: string;
  subTitle: string;
  badge: string;
  initialTimeMs: number | null;
  displayTime: string;
  description: string;
}

export const TIME_CONTROLS: Record<TimeControlId, TimeControlConfig> = {
  blitz: {
    id: 'blitz',
    name: 'CỜ CHỚP (BLITZ)',
    subTitle: 'Thi đấu tốc độ',
    badge: '5 + 0',
    initialTimeMs: 5 * 60 * 1000,
    displayTime: '5 phút mỗi bên',
    description: 'Nhanh nhạy, kịch tính. Yêu cầu phản xạ và khả năng chớp thời cơ tức thì.',
  },
  rapid: {
    id: 'rapid',
    name: 'CỜ NHANH (RAPID)',
    subTitle: 'Cân bằng tốc độ',
    badge: '10 + 0',
    initialTimeMs: 10 * 60 * 1000,
    displayTime: '10 phút mỗi bên',
    description: 'Thời gian vừa đủ để tính toán chiến thuật sâu sắc và kiểm soát thế trận.',
  },
  casual: {
    id: 'casual',
    name: 'TỰ DO (KHÔNG GIỜ)',
    subTitle: 'Luyện tập thoải mái',
    badge: '∞',
    initialTimeMs: null,
    displayTime: 'Không giới hạn thời gian',
    description: 'Thong thả suy nghĩ từng nước cờ mà không giới hạn thời gian đồng hồ.',
  },
};

export const COACH_VIET_IMAGES = {
  fideProfile: '/coach-viet/profile.png',
  eloStats: '/coach-viet/stats.png',
  playerWin: '/coach-viet/player_win.jpg',
  botWin: '/coach-viet/bot_win.jpg',
  draw: '/coach-viet/draw.jpg',
  blunder: '/coach-viet/blunder.jpg',
};

// ==================== BUILT-IN & 150-GAME PGN OPENING BOOK ====================

const LONDON_WHITE = [
  ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'c7c5', 'c2c3', 'b8c6', 'b1d2', 'f8d6', 'f4g3', 'e8g8', 'f1d3'],
  ['d2d4', 'g8f6', 'c1f4', 'e7e6', 'e2e3', 'c7c5', 'c2c3', 'b7b6', 'g1f3', 'c8b7', 'b1d2', 'f8e7', 'h2h3', 'e8g8'],
];
const LONDON_BLACK = [
  ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'c7c5', 'c2c3', 'b8c6', 'b1d2', 'f8d6'],
];
const ENGLISH_WHITE = [
  ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g2g3', 'd7d5', 'c4d5', 'f6d5', 'f1g2', 'd5b6', 'g1f3', 'b8c6', 'e1g1'],
  ['c2c4', 'c7c5', 'g1f3', 'g8f6', 'g2g3', 'b7b6', 'f1g2', 'c8b7', 'e1g1', 'e7e6', 'b1c3', 'f8e7'],
];
const ENGLISH_BLACK = [
  ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g2g3', 'f8c5', 'f1g2', 'c7c6', 'e2e3', 'd7d5'],
  ['c2c4', 'c7c5', 'g1f3', 'g8f6', 'b1c3', 'b8c6', 'g2g3', 'd7d5', 'c4d5', 'f6d5'],
];
const CARO_BLACK = [
  ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5', 'g1f3', 'e7e6', 'f1e2', 'c6c5', 'c2c3', 'b8c6'],
  ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'b1c3', 'd5e4', 'c3e4', 'c8f5', 'e4g3', 'f5g6', 'h2h4', 'h7h6'],
];
const CARO_WHITE = [
  ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5', 'g1f3', 'e7e6', 'f1e2', 'c6c5', 'c2c3'],
  ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4d5', 'c6d5', 'f1d3', 'b8c6', 'c2c3', 'g8f6', 'c1f4', 'c8g4'],
];
const QGD_WHITE = [
  ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3', 'e8g8', 'g1f3', 'h7h6'],
  ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'd5c4', 'a2a4', 'c8f5', 'e2e3', 'e7e6'],
];
const QGD_BLACK = [
  ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3', 'e8g8', 'g1f3', 'h7h6', 'g5h4', 'b7b6'],
  ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'g1f3', 'g8f6', 'b1c3', 'f8e7', 'c1f4', 'e8g8', 'e2e3', 'c7c5'],
];
const FRENCH_LINES = [
  ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4d5', 'e6d5', 'g1f3', 'g8f6', 'f1d3', 'f8d6', 'e1g1', 'e8g8'],
  ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4e5', 'c7c5', 'c2c3', 'b8c6', 'g1f3', 'd8b6'],
];
const ITALIAN_WHITE = [
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d3', 'd7d6', 'e1g1', 'a7a6'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6', 'c2c3', 'd7d6', 'e1g1', 'e8g8'],
];

interface VietJsonBookEntry {
  move: string;
  count: number;
  all?: [string, number][];
}

let cachedVietPgnBook: Record<string, VietJsonBookEntry> | null = null;
let loadingVietPgnBookPromise: Promise<Record<string, VietJsonBookEntry> | null> | null = null;

async function loadVietPgnBook(): Promise<Record<string, VietJsonBookEntry> | null> {
  if (cachedVietPgnBook) return cachedVietPgnBook;
  if (!loadingVietPgnBookPromise) {
    loadingVietPgnBookPromise = fetch('/coach-viet/viet_book.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          cachedVietPgnBook = data as Record<string, VietJsonBookEntry>;
        }
        return cachedVietPgnBook;
      })
      .catch(() => null);
  }
  return loadingVietPgnBookPromise;
}

function getLevelRepertoire(levelId: number) {
  if (levelId === 1) {
    return {
      aiWhite: [...ITALIAN_WHITE, ...FRENCH_LINES, ...CARO_WHITE],
      aiBlack: [...ITALIAN_WHITE, ...FRENCH_LINES, ...CARO_BLACK],
    };
  }
  if (levelId === 2) {
    return {
      aiWhite: [...ITALIAN_WHITE, ...FRENCH_LINES, ...CARO_WHITE, ...QGD_WHITE],
      aiBlack: [...ITALIAN_WHITE, ...FRENCH_LINES, ...CARO_BLACK, ...QGD_BLACK],
    };
  }
  return {
    aiWhite: [...LONDON_WHITE, ...ENGLISH_WHITE, ...QGD_WHITE, ...CARO_WHITE],
    aiBlack: [...CARO_BLACK, ...FRENCH_LINES, ...QGD_BLACK, ...LONDON_BLACK, ...ENGLISH_BLACK],
  };
}

function isUciLegal(fen: string, uci: string): boolean {
  try {
    const c = new Chess(fen);
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promotion = uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;
    return c.move({ from, to, promotion }) !== null;
  } catch {
    return false;
  }
}

export function historySanToUciList(historySan: string[]): string[] {
  const c = new Chess();
  const out: string[] = [];
  for (const san of historySan) {
    const mv = c.move(san);
    if (!mv) break;
    out.push(`${mv.from}${mv.to}${mv.promotion ?? ''}`);
  }
  return out;
}

/**
 * Look up Coach Viet's opening move from his 150-game PGN book first,
 * falling back to his built-in repertoire lines.
 */
export async function lookupCoachVietOpeningMove(
  level: CoachVietLevel,
  fen: string,
  historySan: string[],
  aiColor: 'w' | 'b'
): Promise<string | null> {
  if (!level.useOpeningBook || historySan.length >= level.maxOpeningPlies) {
    return null;
  }

  // 1. Check 150-game personal PGN book (scratch_viet_book.json)
  if (level.id >= 3) {
    const pgnBook = await loadVietPgnBook();
    if (pgnBook) {
      const key = historySan.join(' ');
      const entry = pgnBook[key];
      if (entry) {
        const candidates = entry.all && entry.all.length > 0 ? entry.all : [[entry.move, 1] as [string, number]];
        const validSanMoves: { uci: string; weight: number }[] = [];
        for (const [sanMove, count] of candidates) {
          try {
            const test = new Chess(fen);
            const mv = test.move(sanMove);
            if (mv) {
              validSanMoves.push({
                uci: `${mv.from}${mv.to}${mv.promotion ?? ''}`,
                weight: Math.max(1, count),
              });
            }
          } catch {
            // Ignore invalid entry
          }
        }
        if (validSanMoves.length > 0) {
          const totalW = validSanMoves.reduce((acc, x) => acc + x.weight, 0);
          let roll = Math.random() * totalW;
          for (const item of validSanMoves) {
            roll -= item.weight;
            if (roll <= 0) return item.uci;
          }
          return validSanMoves[0].uci;
        }
      }
    }
  }

  // 2. Fallback to built-in UCI repertoire lines
  const uciHistory = historySanToUciList(historySan);
  const rep = getLevelRepertoire(level.id);
  const lines = aiColor === 'w' ? rep.aiWhite : rep.aiBlack;
  const matching = lines.filter(
    (line) =>
      uciHistory.length < line.length &&
      uciHistory.every((mv, idx) => line[idx] === mv)
  );

  if (matching.length > 0) {
    const nextMoves = Array.from(
      new Set(
        matching
          .map((line) => line[uciHistory.length])
          .filter((mv) => Boolean(mv) && isUciLegal(fen, mv))
      )
    );
    if (nextMoves.length > 0) {
      return nextMoves[Math.floor(Math.random() * nextMoves.length)];
    }
  }

  return null;
}

// ==================== TACTICAL HELPERS & BACKUP MINIMAX ENGINE ====================

const SIMPLE_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 1000 };

/** Find immediate mate-in-1 or free profitable capture */
export function findTacticalPunishment(chess: Chess): Move | null {
  const legal = chess.moves({ verbose: true });

  // 1. Mate in 1
  for (const mv of legal) {
    const clone = new Chess(chess.fen());
    if (clone.move(mv) && clone.isCheckmate()) {
      return mv;
    }
  }

  // 2. Winning capture
  const captures = legal.filter((m) => m.captured);
  let best: Move | null = null;
  let bestGain = 0;

  for (const mv of captures) {
    const capVal = SIMPLE_VAL[mv.captured || 'p'] || 1;
    const pieceVal = SIMPLE_VAL[mv.piece || 'p'] || 1;
    const clone = new Chess(chess.fen());
    clone.move(mv);
    const recaptures = clone.moves({ verbose: true }).filter((r) => r.to === mv.to);
    const gain = recaptures.length > 0 ? (capVal > pieceVal ? capVal - pieceVal : 0) : capVal;
    if (gain >= 1 && gain > bestGain) {
      bestGain = gain;
      best = mv;
    }
  }
  return best;
}

/** Check whether a candidate move blunders a minor/major piece immediately */
export function isHangingPieceBlunder(chess: Chess, candidateMove: Move): boolean {
  const pieceVal = SIMPLE_VAL[candidateMove.piece || 'p'] || 1;
  if (pieceVal < 3) return false;

  try {
    const clone = new Chess(chess.fen());
    const played = clone.move(candidateMove);
    if (!played) return false;

    const attackers = clone.moves({ verbose: true }).filter((m) => m.to === played.to);
    if (attackers.length === 0) return false;

    for (const atk of attackers) {
      const atkVal = SIMPLE_VAL[atk.piece || 'p'] || 1;
      if (pieceVal > atkVal) return true;

      const afterAtk = new Chess(clone.fen());
      afterAtk.move(atk);
      const defenders = afterAtk.moves({ verbose: true }).filter((d) => d.to === atk.to);
      if (defenders.length === 0) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function isBasicMateEndgame(fen: string): boolean {
  const boardPart = fen.split(' ')[0] || '';
  const whites: string[] = [];
  const blacks: string[] = [];
  for (const ch of boardPart) {
    if (ch >= 'a' && ch <= 'z') blacks.push(ch);
    else if (ch >= 'A' && ch <= 'Z') whites.push(ch);
  }
  const hasMatingForce = (strong: string[], lone: string[]) => {
    if (lone.length !== 1 || lone[0].toLowerCase() !== 'k') return false;
    const nonKing = strong.filter((p) => p.toLowerCase() !== 'k');
    if (nonKing.length === 0) return false;
    const q = nonKing.filter((p) => p.toLowerCase() === 'q').length;
    const r = nonKing.filter((p) => p.toLowerCase() === 'r').length;
    const b = nonKing.filter((p) => p.toLowerCase() === 'b').length;
    const n = nonKing.filter((p) => p.toLowerCase() === 'n').length;
    return q >= 1 || r >= 1 || b >= 2 || (b >= 1 && n >= 1);
  };
  return hasMatingForce(whites, blacks) || hasMatingForce(blacks, whites);
}

const EVAL_WEIGHTS: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

/** Fast centipawn evaluation (White perspective) for Post-Game Analysis & Minimax fallback */
export function evaluatePositionWhiteCp(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -10000 : 10000;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const PAWN_BONUS: Record<string, number> = {
    d4: 40, e4: 40, d5: 40, e5: 40, c4: 25, f4: 25, c5: 25, f5: 25, d3: 20, e3: 20, d6: 20, e6: 20,
  };
  const KNIGHT_BONUS: Record<string, number> = {
    f3: 35, c3: 35, f6: 35, c6: 35, e4: 45, d4: 45, e5: 45, d5: 45, a3: -30, h3: -30, a6: -30, h6: -30,
  };
  const BISHOP_BONUS: Record<string, number> = {
    c4: 30, b5: 30, f4: 30, e3: 30, g2: 25, b2: 25, c5: 30, b4: 30, f5: 30, e6: 30, g7: 25, b7: 25,
  };

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const sq = `${String.fromCharCode(97 + c)}${8 - r}`;
      const base = EVAL_WEIGHTS[piece.type] || 0;
      let positional = 0;
      if (piece.type === 'p') positional = PAWN_BONUS[sq] || 0;
      else if (piece.type === 'n') positional = KNIGHT_BONUS[sq] || 0;
      else if (piece.type === 'b') positional = BISHOP_BONUS[sq] || 0;

      score += piece.color === 'w' ? base + positional : -(base + positional);
    }
  }

  if (chess.inCheck()) {
    score += chess.turn() === 'w' ? -35 : 35;
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const scoreOf = (m: Move) => {
      let sc = 0;
      if (m.captured) {
        sc += 10 * (EVAL_WEIGHTS[m.captured] || 100) - (EVAL_WEIGHTS[m.piece] || 100);
      }
      if (m.san.includes('+')) sc += 50;
      if (m.san === 'O-O' || m.san === 'O-O-O') sc += 40;
      return sc;
    };
    return scoreOf(b) - scoreOf(a);
  });
}

function minimaxAlphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  perspective: 'w' | 'b'
): number {
  if (depth === 0 || chess.isGameOver()) {
    const whiteCp = evaluatePositionWhiteCp(chess);
    return perspective === 'w' ? whiteCp : -whiteCp;
  }

  const ordered = orderMoves(chess.moves({ verbose: true }));
  if (maximizing) {
    let best = -Infinity;
    for (const mv of ordered) {
      chess.move(mv);
      const val = minimaxAlphaBeta(chess, depth - 1, alpha, beta, false, perspective);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const mv of ordered) {
    chess.move(mv);
    const val = minimaxAlphaBeta(chess, depth - 1, alpha, beta, true, perspective);
    chess.undo();
    if (val < best) best = val;
    if (val < beta) beta = val;
    if (beta <= alpha) break;
  }
  return best;
}

export function getBackupMinimaxMove(fen: string, depth = 3, aiColor: 'w' | 'b' = 'b'): string | null {
  try {
    const chess = new Chess(fen);
    const ordered = orderMoves(chess.moves({ verbose: true }));
    if (ordered.length === 0) return null;

    let bestMove = ordered[0];
    let bestScore = -Infinity;
    const clampedDepth = Math.max(1, Math.min(depth, 3));

    for (const mv of ordered) {
      chess.move(mv);
      const sc = minimaxAlphaBeta(chess, clampedDepth - 1, -Infinity, Infinity, false, aiColor);
      chess.undo();
      if (sc > bestScore) {
        bestScore = sc;
        bestMove = mv;
      }
    }
    return `${bestMove.from}${bestMove.to}${bestMove.promotion ?? ''}`;
  } catch {
    return null;
  }
}

// ==================== LIVE MATCH COMMENTATOR & COACH VIET QUOTES ====================

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function buildMatchCommentary(
  move: Move | null,
  chessAfter: Chess,
  opponentName: string,
  isPlayerMove: boolean
): { sender: string; text: string } {
  if (!move) {
    return { sender: 'BLV Trận Đấu', text: 'Trận đấu đang diễn ra rất hấp dẫn!' };
  }

  const actor = isPlayerMove ? 'Bạn' : opponentName;
  const san = move.san || '';
  const pieceNames: Record<string, string> = {
    p: 'Tốt',
    n: 'Mã',
    b: 'Tượng',
    r: 'Xe',
    q: 'Hậu',
    k: 'Vua',
  };

  if (chessAfter.isCheckmate()) {
    return isPlayerMove
      ? {
          sender: 'BLV Trận Đấu',
          text: pickRandom([
            `Nước đi ${san} quá sắc bén! Bạn đã chiếu hết ${opponentName}!`,
            `Chiếu hết! ${opponentName} đành nhận thất bại trước pha dứt điểm xuất sắc của bạn!`,
            `Xin chúc mừng! Nước đi ${san} chính thức khép lại ván cờ!`,
          ]),
        }
      : {
          sender: 'BLV Trận Đấu',
          text: pickRandom([
            `${opponentName} tung nước ${san} chiếu hết! Hãy xem lại phân tích để rút kinh nghiệm ván sau.`,
            `Chiếu hết (${san})! ${opponentName} đã khóa chặt mọi lối thoát của Vua.`,
          ]),
        };
  }

  if (chessAfter.isDraw() || chessAfter.isStalemate() || chessAfter.isThreefoldRepetition()) {
    return {
      sender: 'BLV Trận Đấu',
      text: 'Bàn cờ cân bằng! Hai bên thi đấu ngang tài ngang sức và chia điểm.',
    };
  }

  if (chessAfter.inCheck()) {
    if (move.captured === 'q') {
      return {
        sender: 'BLV Trận Đấu',
        text: `Báo động! ${actor} vừa bắt Hậu vừa chiếu Vua (${san})!`,
      };
    }
    return {
      sender: 'BLV Trận Đấu',
      text: pickRandom([
        `Chiếu tướng! Nước ${san} buộc Vua đối phương phải xử lý ngay.`,
        `${actor} tung đòn chiếu (${san})! Hãy áp dụng quy tắc Ăn - Chắn - Chạy.`,
      ]),
    };
  }

  if (move.captured === 'q') {
    return {
      sender: 'BLV Trận Đấu',
      text: `Cục diện xoay chuyển! ${actor} vừa bắt gọn quân Hậu đối phương với nước ${san}!`,
    };
  }

  if (move.captured && move.captured !== 'p') {
    const targetName = pieceNames[move.captured] || 'quân';
    const attackerName = pieceNames[move.piece] || 'quân';
    return {
      sender: 'BLV Trận Đấu',
      text: `${actor} dùng ${attackerName} bắt gọn ${targetName} đối phương (${san}).`,
    };
  }

  if (move.captured === 'p') {
    return {
      sender: 'BLV Trận Đấu',
      text: `${actor} thu thêm một quân Tốt (${san}).`,
    };
  }

  if (move.promotion) {
    return {
      sender: 'BLV Trận Đấu',
      text: `Phong cấp thành công! Quân Tốt của ${actor} đã chạm hàng cuối (${san})!`,
    };
  }

  if (move.flags && (move.flags.includes('k') || move.flags.includes('q'))) {
    return {
      sender: 'BLV Trận Đấu',
      text: `Nhập thành (${san})! ${actor} đưa Vua về vị trí an toàn.`,
    };
  }

  return {
    sender: 'BLV Trận Đấu',
    text: pickRandom([
      `${actor} đi nước ${san}, từng bước củng cố thế trận.`,
      `Nước đi ${san} từ ${actor}. Thế cờ đang rất đáng chú ý.`,
      `${actor} điều quân với ${san}.`,
    ]),
  };
}

export const COACH_VIET_BANTER = [
  'Đánh cờ là phải bình tĩnh quan sát toàn bàn nhé!',
  'Nước đi này thầy tính kỹ rồi đấy, cẩn thận nha!',
  'Nhớ kiểm tra quân treo và an toàn của Vua trước khi đi nhé!',
  'Cứ từ từ tính toán, kịch hay còn ở phía sau!',
  'Lý thuyết khai cuộc thầy nắm chắc lắm đấy!',
];

// ==================== STOCKFISH 16 WASM WEB WORKER HOOK ====================

function createStockfishWorker(): Worker {
  const workerUrl = new URL('/stockfish.js', window.location.origin).href;
  try {
    return new Worker(workerUrl);
  } catch {
    const blob = new Blob([`importScripts("${workerUrl}");`], {
      type: 'application/javascript',
    });
    return new Worker(URL.createObjectURL(blob));
  }
}

export function useStockfishEngine() {
  const workerRef = useRef<Worker | null>(null);
  const readyRef = useRef(false);
  const moveResolverRef = useRef<((uci: string | null) => void) | null>(null);
  const readyResolverRef = useRef<(() => void) | null>(null);

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      try {
        workerRef.current.terminate();
      } catch {
        // Ignore
      }
      workerRef.current = null;
    }
    readyRef.current = false;
    if (moveResolverRef.current) {
      const res = moveResolverRef.current;
      moveResolverRef.current = null;
      res(null);
    }
    readyResolverRef.current = null;
  }, []);

  const ensureWorker = useCallback(() => {
    if (workerRef.current) return;
    try {
      const w = createStockfishWorker();
      workerRef.current = w;

      w.onmessage = (evt) => {
        const lines = String(evt.data || '').split(/\r?\n/);
        for (const raw of lines) {
          const line = raw.trim();
          if (!line) continue;
          if (line === 'uciok') {
            w.postMessage('isready');
            continue;
          }
          if (line === 'readyok') {
            readyRef.current = true;
            if (readyResolverRef.current) {
              const r = readyResolverRef.current;
              readyResolverRef.current = null;
              r();
            }
            continue;
          }
          if (line.startsWith('bestmove')) {
            const token = line.split(/\s+/)[1];
            if (moveResolverRef.current) {
              const r = moveResolverRef.current;
              moveResolverRef.current = null;
              r(token && token !== '(none)' ? token : null);
            }
          }
        }
      };

      w.onerror = () => {
        readyRef.current = false;
        if (moveResolverRef.current) {
          const r = moveResolverRef.current;
          moveResolverRef.current = null;
          r(null);
        }
      };

      w.postMessage('uci');
    } catch {
      // Fallback handled by Minimax backup
    }
  }, []);

  useEffect(() => {
    ensureWorker();
    return () => {
      terminateWorker();
    };
  }, [ensureWorker, terminateWorker]);

  const stopSearch = useCallback(() => {
    if (workerRef.current) {
      try {
        workerRef.current.postMessage('stop');
      } catch {
        // Ignore
      }
    }
    if (moveResolverRef.current) {
      const r = moveResolverRef.current;
      moveResolverRef.current = null;
      r(null);
    }
  }, []);

  const waitReady = useCallback((timeoutMs = 2800): Promise<boolean> => {
    if (readyRef.current) return Promise.resolve(true);
    if (!workerRef.current) return Promise.resolve(false);

    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          readyResolverRef.current = null;
          resolve(readyRef.current);
        }
      }, timeoutMs);

      readyResolverRef.current = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(true);
        }
      };
    });
  }, []);

  const getStockfishMove = useCallback(
    async (params: {
      fen: string;
      depth: number;
      movetime: number;
      levelId: number;
      hash?: number;
    }): Promise<string | null> => {
      ensureWorker();
      let ready = await waitReady(2500);
      if (!ready || !workerRef.current) {
        terminateWorker();
        ensureWorker();
        ready = await waitReady(3000);
      }

      const w = workerRef.current;
      if (!w || !ready) return null;

      moveResolverRef.current = null;
      w.postMessage('stop');
      await new Promise((r) => setTimeout(r, 35));

      let targetDepth = params.depth;
      let targetMoveTime = Math.max(params.movetime || 600, 600);

      if (params.levelId >= 3 && isBasicMateEndgame(params.fen)) {
        targetDepth = Math.max(targetDepth, 16);
        targetMoveTime = Math.max(targetMoveTime, 1400);
      }

      const skill =
        params.levelId >= 5
          ? 20
          : params.levelId === 4
          ? 9
          : params.levelId === 3
          ? 6
          : params.levelId === 2
          ? 3
          : 0;

      w.postMessage('setoption name UCI_LimitStrength value false');
      w.postMessage(`setoption name Skill Level value ${skill}`);
      w.postMessage(`setoption name Hash value ${Math.min(params.hash || 16, 32)}`);
      w.postMessage('setoption name Threads value 1');
      w.postMessage(`position fen ${params.fen}`);

      return new Promise((resolve) => {
        let done = false;
        const finish = (uci: string | null) => {
          if (!done) {
            done = true;
            moveResolverRef.current = null;
            resolve(uci);
          }
        };

        moveResolverRef.current = finish;
        w.postMessage(`go movetime ${targetMoveTime} depth ${targetDepth}`);

        const softStop = setTimeout(() => {
          if (!done && workerRef.current) {
            try {
              workerRef.current.postMessage('stop');
            } catch {
              // Ignore
            }
          }
        }, targetMoveTime + 600);

        setTimeout(() => {
          clearTimeout(softStop);
          finish(null);
        }, targetMoveTime + 2000);
      });
    },
    [ensureWorker, terminateWorker, waitReady]
  );

  return { getStockfishMove, stopSearch };
}
