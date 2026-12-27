import { Chess } from 'chess.js';
import { AdvancedPuzzle } from '../types';
import { convertRawLichessToPuzzle } from './lichessPuzzles';
import {
  getChapterMainLine,
  parseOpeningStudyFromPgn,
  STANDARD_START_FEN,
} from './openingStudies';

export const ADVANCED_PUZZLE_STARS = 10;

const PIECE_NAME_VI: Record<string, string> = {
  p: 'quân Tốt',
  n: 'quân Mã',
  b: 'quân Tượng',
  r: 'quân Xe',
  q: 'quân Hậu',
  k: 'quân Vua',
};

function buildPieceHintVi(fen: string, firstSan: string): string {
  try {
    const c = new Chess(fen);
    const mv = c.move(firstSan);
    if (!mv) return 'Quan sát kỹ các quân đang bị tấn công và các nước chiếu bắt buộc.';
    const pieceVi = PIECE_NAME_VI[mv.piece] || 'quân cờ';
    return mv.captured
      ? `Quan sát ô ${mv.from.toUpperCase()}: hãy tính phương án dùng ${pieceVi} ăn quân hoặc phá phòng thủ.`
      : `Quan sát ô ${mv.from.toUpperCase()}: hãy tính phương án điều động ${pieceVi}.`;
  } catch {
    return 'Quan sát kỹ các nước chiếu, bắt quân và đe dọa chiến thuật.';
  }
}

/**
 * Convert multi-chapter PGN text (from Lichess Study or uploaded .PGN) into +10 Star AdvancedPuzzles.
 */
export function convertPgnToAdvancedPuzzles(params: {
  pgnText: string;
  lichessStudyId?: string;
  lichessUrl?: string;
  customGroupTitle?: string;
}): AdvancedPuzzle[] {
  const study = parseOpeningStudyFromPgn({
    pgnText: params.pgnText,
    lichessStudyId: params.lichessStudyId,
    lichessUrl: params.lichessUrl,
    customTitle: params.customGroupTitle,
  });

  if (!study) return [];

  const groupTitle = params.customGroupTitle?.trim() || study.title;
  const results: AdvancedPuzzle[] = [];

  for (let idx = 0; idx < study.chapters.length; idx++) {
    const ch = study.chapters[idx];
    const mainLine = getChapterMainLine(ch);
    if (mainLine.length === 0) continue;

    let startChess: Chess;
    try {
      startChess = new Chess(ch.initialFen);
    } catch {
      continue;
    }

    // Check if explicit [Orientation "white"|"black"] header in rawPgn differs from initialFen turn
    // on a custom FEN setup (Lichess Study "Interactive Lesson" convention where move 1 is opponent's setup move)
    const explicitOrientMatch = ch.rawPgn.match(/\[Orientation\s+"(white|black)"\]/i);
    const explicitTurn = explicitOrientMatch
      ? explicitOrientMatch[1].toLowerCase() === 'black'
        ? 'b'
        : 'w'
      : null;

    let puzzleFen = ch.initialFen;
    let lastOpponentMove: { from: string; to: string } | undefined;
    let solutionNodes = mainLine;

    if (
      explicitTurn &&
      ch.initialFen !== STANDARD_START_FEN &&
      startChess.turn() !== explicitTurn &&
      mainLine.length >= 2
    ) {
      puzzleFen = mainLine[0].fen;
      lastOpponentMove = { from: mainLine[0].from, to: mainLine[0].to };
      solutionNodes = mainLine.slice(1);
    }

    if (solutionNodes.length === 0) continue;

    let turnColorVi = 'Trắng';
    try {
      turnColorVi = new Chess(puzzleFen).turn() === 'b' ? 'Đen' : 'Trắng';
    } catch {
      continue;
    }

    const solutionMoves = solutionNodes.map((n) => n.san);
    const hint = buildPieceHintVi(puzzleFen, solutionMoves[0]);

    const explanationLines = solutionNodes
      .filter((n) => n.comment.trim().length > 0)
      .map(
        (n) =>
          `${n.moveNumber}${n.color === 'b' ? '...' : '.'}${n.san}: ${n.comment.trim()}`
      );

    const chapterIdSlug = ch.chapterUrl
      ? ch.chapterUrl.split('/').slice(-2).join('-')
      : `${params.lichessStudyId || 'pgn'}-${idx + 1}-${Date.now()}`;

    const instruction =
      ch.initialComment.trim() ||
      `Quân ${turnColorVi} đi: Tính toán chuỗi nước chính xác để giành chiến thắng.`;

    results.push({
      id: `adv-${chapterIdSlug}`,
      title: ch.title || `Bài nâng cao #${idx + 1}`,
      groupTitle,
      lichessUrl: ch.chapterUrl || params.lichessUrl,
      fen: puzzleFen,
      solutionMoves,
      instruction,
      hint,
      explanation:
        explanationLines.length > 0
          ? explanationLines.join('\n')
          : ch.chapterNotes?.trim() || undefined,
      stars: ADVANCED_PUZZLE_STARS,
      source: 'coach',
      lastOpponentMove,
      createdAt: new Date().toISOString(),
    });
  }

  return results;
}

async function fetchSingleLichessTrainingPuzzle(
  puzzleId: string,
  customGroupTitle?: string
): Promise<AdvancedPuzzle | null> {
  const urls = [
    `/api/lichess/puzzle/${encodeURIComponent(puzzleId)}`,
    `https://lichess.org/api/puzzle/${encodeURIComponent(puzzleId)}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) continue;
      const raw = await res.json();
      const converted = convertRawLichessToPuzzle(raw);
      if (!converted) return null;
      return {
        ...converted,
        id: `adv-pz-${converted.lichessId || puzzleId}`,
        title: customGroupTitle?.trim()
          ? `${customGroupTitle.trim()} • #${converted.lichessId || puzzleId}`
          : `Bài nâng cao #${converted.lichessId || puzzleId}`,
        groupTitle: customGroupTitle?.trim() || 'Lichess Training Nâng Cao',
        lichessUrl: `https://lichess.org/training/${converted.lichessId || puzzleId}`,
        stars: ADVANCED_PUZZLE_STARS,
        source: 'coach',
      };
    } catch {
      // Try next URL
    }
  }
  return null;
}

async function fetchStudyOrBroadcastPgn(
  endpoint: string,
  lichessStudyId?: string,
  canonicalUrl?: string,
  customGroupTitle?: string
): Promise<
  { ok: true; puzzles: AdvancedPuzzle[] } | { ok: false; error: string }
> {
  try {
    const res = await fetch(endpoint, {
      headers: { Accept: 'application/x-chess-pgn, text/plain, */*' },
    });
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        error:
          'Study này đang ở chế độ Riêng tư (Private) trên Lichess. Hãy đổi sang Public hoặc Unlisted trên Lichess rồi thử lại.',
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        error: 'Không tìm thấy bài tập từ đường link Lichess đã nhập.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: `Lichess trả về lỗi HTTP ${res.status}.`,
      };
    }

    const pgnText = await res.text();
    const puzzles = convertPgnToAdvancedPuzzles({
      pgnText,
      lichessStudyId,
      lichessUrl: canonicalUrl,
      customGroupTitle,
    });

    if (puzzles.length === 0) {
      return {
        ok: false,
        error: 'Link Lichess này chưa có chương hoặc nước đi lời giải hợp lệ.',
      };
    }
    return { ok: true, puzzles };
  } catch {
    return {
      ok: false,
      error: 'Không kết nối được tới Lichess. Vui lòng kiểm tra kết nối mạng.',
    };
  }
}

/**
 * Convert one or multiple Lichess links (Lichess Study, Study Chapter, Lichess Training Puzzle,
 * or Broadcast Round) into +10 Star AdvancedPuzzles.
 */
export async function convertLichessInputToAdvancedPuzzles(params: {
  rawInput: string;
  customGroupTitle?: string;
}): Promise<
  { ok: true; puzzles: AdvancedPuzzle[] } | { ok: false; error: string }
> {
  const tokens = params.rawInput
    .split(/[\s,\n\r]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return {
      ok: false,
      error:
        'Vui lòng dán link Lichess Study (https://lichess.org/study/...) hoặc link bài tập Lichess (https://lichess.org/training/...).',
    };
  }

  const collected: AdvancedPuzzle[] = [];
  let lastError = '';

  for (const token of tokens) {
    // 1. Lichess Study or Study Chapter URL
    const studyMatch = token.match(
      /lichess\.org\/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?/i
    );
    if (studyMatch) {
      const studyId = studyMatch[1];
      const chapterId = studyMatch[2];
      const endpoint = chapterId
        ? `https://lichess.org/api/study/${studyId}/${chapterId}.pgn?clocks=false&comments=true&variations=true`
        : `https://lichess.org/api/study/${studyId}.pgn?clocks=false&comments=true&variations=true`;
      const canonical = chapterId
        ? `https://lichess.org/study/${studyId}/${chapterId}`
        : `https://lichess.org/study/${studyId}`;

      const res = await fetchStudyOrBroadcastPgn(
        endpoint,
        studyId,
        canonical,
        params.customGroupTitle
      );
      if (res.ok) {
        collected.push(...res.puzzles);
      } else {
        lastError = res.error;
      }
      continue;
    }

    // 2. Lichess Training Puzzle URL (https://lichess.org/training/xxxxx or /training/theme/xxxxx)
    const trainingMatch = token.match(
      /lichess\.org\/training\/(?:[A-Za-z0-9_-]+\/)?([A-Za-z0-9]{5})/i
    );
    if (trainingMatch) {
      const pz = await fetchSingleLichessTrainingPuzzle(
        trainingMatch[1],
        params.customGroupTitle
      );
      if (pz) {
        collected.push(pz);
      } else {
        lastError = `Không tải được bài tập Lichess Training #${trainingMatch[1]}.`;
      }
      continue;
    }

    // 3. Lichess Broadcast Round URL
    const broadcastMatch = token.match(
      /lichess\.org\/broadcast\/[^/\s]+\/[^/\s]+\/([A-Za-z0-9]{8})/i
    );
    if (broadcastMatch) {
      const roundId = broadcastMatch[1];
      const res = await fetchStudyOrBroadcastPgn(
        `https://lichess.org/api/broadcast/round/${roundId}.pgn?clocks=false&comments=true&variations=true`,
        roundId,
        token,
        params.customGroupTitle
      );
      if (res.ok) {
        collected.push(...res.puzzles);
      } else {
        lastError = res.error;
      }
      continue;
    }

    // 4. Raw 5-char Lichess Puzzle ID vs Raw 8-char Lichess Study ID
    if (/^[A-Za-z0-9]{5}$/.test(token)) {
      const pz = await fetchSingleLichessTrainingPuzzle(
        token,
        params.customGroupTitle
      );
      if (pz) {
        collected.push(pz);
      } else {
        lastError = `Không tìm thấy mã bài tập Lichess "${token}".`;
      }
      continue;
    }

    if (/^[A-Za-z0-9]{8}$/.test(token)) {
      const res = await fetchStudyOrBroadcastPgn(
        `https://lichess.org/api/study/${token}.pgn?clocks=false&comments=true&variations=true`,
        token,
        `https://lichess.org/study/${token}`,
        params.customGroupTitle
      );
      if (res.ok) {
        collected.push(...res.puzzles);
      } else {
        lastError = res.error;
      }
      continue;
    }

    lastError = `Đường link "${token}" không đúng định dạng Lichess Study hoặc Lichess Training.`;
  }

  if (collected.length === 0) {
    return {
      ok: false,
      error:
        lastError ||
        'Không chuyển hóa được bài tập nào từ đường link đã nhập. Vui lòng kiểm tra lại link Lichess.',
    };
  }

  return { ok: true, puzzles: collected };
}
