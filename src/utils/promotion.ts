import { Chess, Square } from 'chess.js';

export type PromotionPieceChar = 'q' | 'r' | 'b' | 'n';

export interface PendingPromotion {
  from: Square;
  to: Square;
}

/**
 * Extract chess.js promotion piece code ('q' | 'r' | 'b' | 'n') from react-chessboard's
 * piece identifier ('wQ', 'wR', 'wN', 'wB', 'bQ', 'bR', 'bN', 'bB').
 */
export function extractPromotionChar(piece?: string): PromotionPieceChar {
  if (!piece) return 'q';
  const ch = (piece.length >= 2 ? piece[1] : piece[0]).toLowerCase();
  if (ch === 'q' || ch === 'r' || ch === 'b' || ch === 'n') {
    return ch;
  }
  return 'q';
}

/**
 * Return true iff moving `from -> to` on `chess` is a legal pawn promotion move.
 */
export function isLegalPawnPromotion(
  chess: Chess,
  from: Square,
  to: Square
): boolean {
  try {
    const p = chess.get(from);
    if (!p || p.type !== 'p') return false;
    if ((p.color === 'w' && to[1] !== '8') || (p.color === 'b' && to[1] !== '1')) {
      return false;
    }
    return chess
      .moves({ square: from, verbose: true })
      .some((m) => m.to === to && Boolean(m.promotion));
  } catch {
    return false;
  }
}

/**
 * Return true iff moving `from -> to` on `fen` is a legal pawn promotion move.
 */
export function isLegalPawnPromotionFen(
  fen: string,
  from: Square,
  to: Square
): boolean {
  try {
    const c = new Chess(fen);
    return isLegalPawnPromotion(c, from, to);
  } catch {
    return false;
  }
}
