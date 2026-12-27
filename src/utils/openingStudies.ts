import { Chess, Square } from 'chess.js';
import {
  AnnotationColorCode,
  MoveNag,
  OpeningArrow,
  OpeningChapter,
  OpeningHighlight,
  OpeningMoveNode,
  OpeningStudy,
} from '../types';

export const STANDARD_START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const DEFAULT_START_FEN = STANDARD_START_FEN;

const VALID_SQUARES = new Set<string>([
  'a1','b1','c1','d1','e1','f1','g1','h1',
  'a2','b2','c2','d2','e2','f2','g2','h2',
  'a3','b3','c3','d3','e3','f3','g3','h3',
  'a4','b4','c4','d4','e4','f4','g4','h4',
  'a5','b5','c5','d5','e5','f5','g5','h5',
  'a6','b6','c6','d6','e6','f6','g6','h6',
  'a7','b7','c7','d7','e7','f7','g7','h7',
  'a8','b8','c8','d8','e8','f8','g8','h8',
]);

function normalizeColorCode(c: string | undefined): AnnotationColorCode {
  const upper = (c || 'G').toUpperCase();
  if (upper === 'R' || upper === 'Y' || upper === 'B' || upper === 'G') {
    return upper;
  }
  return 'G';
}

export function arrowColorToCss(code: AnnotationColorCode): string {
  switch (code) {
    case 'R':
      return 'rgba(220, 38, 38, 0.82)';
    case 'Y':
      return 'rgba(217, 119, 6, 0.85)';
    case 'B':
      return 'rgba(37, 99, 235, 0.82)';
    case 'G':
    default:
      return 'rgba(21, 128, 61, 0.82)';
  }
}

export function highlightColorToCss(code: AnnotationColorCode): string {
  switch (code) {
    case 'R':
      return 'rgba(239, 68, 68, 0.42)';
    case 'Y':
      return 'rgba(245, 158, 11, 0.45)';
    case 'B':
      return 'rgba(59, 130, 246, 0.40)';
    case 'G':
    default:
      return 'rgba(34, 197, 94, 0.42)';
  }
}

/**
 * Extract visual annotations ([%cal ...], [%csl ...]) and clean human commentary from a PGN comment block.
 */
function parseCommentBlock(rawComment: string): {
  text: string;
  arrows: OpeningArrow[];
  highlights: OpeningHighlight[];
} {
  const arrows: OpeningArrow[] = [];
  const highlights: OpeningHighlight[] = [];

  const calRegex = /\[%cal\s+([^\]]+)\]/gi;
  let calMatch: RegExpExecArray | null;
  while ((calMatch = calRegex.exec(rawComment)) !== null) {
    const items = calMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    for (const item of items) {
      if (item.length >= 5) {
        const color = normalizeColorCode(item[0]);
        const from = item.slice(1, 3).toLowerCase();
        const to = item.slice(3, 5).toLowerCase();
        if (VALID_SQUARES.has(from) && VALID_SQUARES.has(to) && from !== to) {
          if (!arrows.some((a) => a.from === from && a.to === to)) {
            arrows.push({ from, to, color });
          }
        }
      }
    }
  }

  const cslRegex = /\[%csl\s+([^\]]+)\]/gi;
  let cslMatch: RegExpExecArray | null;
  while ((cslMatch = cslRegex.exec(rawComment)) !== null) {
    const items = cslMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    for (const item of items) {
      if (item.length >= 3) {
        const color = normalizeColorCode(item[0]);
        const sq = item.slice(1, 3).toLowerCase();
        if (VALID_SQUARES.has(sq)) {
          if (!highlights.some((h) => h.square === sq)) {
            highlights.push({ square: sq, color });
          }
        }
      }
    }
  }

  const cleanedText = rawComment
    .replace(/\[%[a-z]+\s+[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    text: cleanedText,
    arrows,
    highlights,
  };
}

/**
 * Translate common English Lichess/ECO opening names into friendly Vietnamese subtitles.
 */
export function translateOpeningNameVi(openingName?: string): string | undefined {
  if (!openingName) return undefined;
  const map: Array<[RegExp, string]> = [
    [/Caro-Kann Defense:\s*Exchange Variation/i, 'Phòng thủ Caro-Kann: Phương án Đổi tốt (3.exd5)'],
    [/Caro-Kann Defense:\s*Advance Variation,\s*Botvinnik-Carls/i, 'Phòng thủ Caro-Kann: Phương án Tiến tốt 3.e5 (Phản công 3...c5)'],
    [/Caro-Kann Defense:\s*Advance Variation/i, 'Phòng thủ Caro-Kann: Phương án Tiến tốt (3.e5)'],
    [/Caro-Kann Defense:\s*Karpov Variation/i, 'Phòng thủ Caro-Kann: Phương án Karpov (4...Nd7)'],
    [/Caro-Kann Defense:\s*Accelerated Panov/i, 'Phòng thủ Caro-Kann: Chống đòn Panov sớm (2.c4)'],
    [/Caro-Kann Defense:\s*Panov/i, 'Phòng thủ Caro-Kann: Tấn công Panov'],
    [/Caro-Kann Defense:\s*Two Knights/i, 'Phòng thủ Caro-Kann: Phương án Hai Mã'],
    [/Caro-Kann Defense:\s*Fantasy/i, 'Phòng thủ Caro-Kann: Phương án Fantasy (3.f3)'],
    [/Caro-Kann Defense/i, 'Phòng thủ Caro-Kann căn bản (1.e4 c6 2.d4 d5)'],
    [/Italian Game/i, 'Khai cuộc Ý (Italian Game)'],
    [/Ruy Lopez/i, 'Khai cuộc Tây Ban Nha (Ruy Lopez)'],
    [/Sicilian Defense/i, 'Phòng thủ Sicilian (1.e4 c5)'],
    [/French Defense/i, 'Phòng thủ Pháp (1.e4 e6)'],
    [/Scandinavian Defense/i, 'Phòng thủ Scandinavian (1.e4 d5)'],
    [/Queen's Gambit/i, 'Gambit Hậu (1.d4 d5 2.c4)'],
    [/London System/i, 'Hệ thống London (London System)'],
    [/King's Indian Defense/i, 'Phòng thủ Ấn Độ Vua (KID)'],
    [/Slav Defense/i, 'Phòng thủ Slav'],
    [/English Opening/i, 'Khai cuộc Anh (1.c4)'],
  ];

  for (const [pattern, labelVi] of map) {
    if (pattern.test(openingName)) {
      return labelVi;
    }
  }
  return openingName;
}

type PgnToken =
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comment'; raw: string }
  | { type: 'san'; value: string };

function tokenizeMovetext(movetext: string): PgnToken[] {
  const tokens: PgnToken[] = [];
  let i = 0;
  const n = movetext.length;

  while (i < n) {
    const ch = movetext[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '{') {
      const end = movetext.indexOf('}', i + 1);
      if (end === -1) {
        tokens.push({ type: 'comment', raw: movetext.slice(i + 1) });
        break;
      }
      tokens.push({ type: 'comment', raw: movetext.slice(i + 1, end) });
      i = end + 1;
      continue;
    }

    if (ch === ';') {
      const end = movetext.indexOf('\n', i + 1);
      if (end === -1) break;
      i = end + 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    let j = i;
    while (j < n && !/[\s{}();]/.test(movetext[j])) {
      j++;
    }
    const word = movetext.slice(i, j).trim();
    i = j;

    if (!word) continue;
    // Skip result markers and NAGs ($1, $2...)
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(word)) continue;
    if (/^\$\d+$/.test(word)) continue;

    // Strip leading move numbers like "1.", "1...", "12..."
    const stripped = word.replace(/^\d+\.+/, '').trim();
    if (!stripped) continue;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(stripped)) continue;

    tokens.push({ type: 'san', value: stripped });
  }

  return tokens;
}

function tryApplySan(chess: Chess, rawSan: string) {
  const normalizedCastle = rawSan
    .replace(/^0-0-0/, 'O-O-O')
    .replace(/^0-0/, 'O-O');

  try {
    const m = chess.move(normalizedCastle);
    if (m) return m;
  } catch {
    // Try stripped annotations (!, ?, +, #)
  }

  const clean = normalizedCastle.replace(/[!?+#]+$/g, '');
  try {
    const m = chess.move(clean);
    if (m) return m;
  } catch {
    // Fallback for coordinate UCI
  }

  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(clean)) {
    try {
      return chess.move({
        from: clean.slice(0, 2).toLowerCase() as Square,
        to: clean.slice(2, 4).toLowerCase() as Square,
        promotion: (clean[4]?.toLowerCase() as 'q' | 'r' | 'b' | 'n') || 'q',
      });
    } catch {
      return null;
    }
  }

  return null;
}

function parseFullmoveFromFen(fen: string): number {
  const parts = fen.split(' ');
  const num = Number(parts[5]);
  return Number.isFinite(num) && num >= 1 ? num : 1;
}

interface ParseFrame {
  currentFen: string;
  currentPly: number;
  currentChildrenTarget: OpeningMoveNode[];
  lastNode: OpeningMoveNode | null;
  parentFen: string | null;
  parentPly: number;
  parentChildrenTarget: OpeningMoveNode[] | null;
}

/**
 * Split a multi-game/multi-chapter PGN file into individual chapter PGN blocks.
 */
function splitPgnIntoChapters(pgnText: string): string[] {
  const normalized = pgnText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const chunks: string[] = [];
  let currentLines: string[] = [];
  let seenMovetext = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const isHeader = /^\[[A-Za-z0-9_]+\s+".*"\]$/.test(trimmed);

    if (isHeader && seenMovetext && currentLines.length > 0) {
      chunks.push(currentLines.join('\n').trim());
      currentLines = [line];
      seenMovetext = false;
    } else {
      currentLines.push(line);
      if (trimmed.length > 0 && !isHeader) {
        seenMovetext = true;
      }
    }
  }

  if (currentLines.length > 0) {
    chunks.push(currentLines.join('\n').trim());
  }

  return chunks.filter(Boolean);
}

function parseHeaders(chunk: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const headerRegex = /^\[([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm;
  let match: RegExpExecArray | null;
  while ((match = headerRegex.exec(chunk)) !== null) {
    headers[match[1]] = match[2].replace(/\\"/g, '"');
  }
  return headers;
}

export function parseSingleChapterPgn(
  chunk: string,
  chapterIndex: number,
  studyIdPrefix = 'study'
): OpeningChapter | null {
  const headers = parseHeaders(chunk);
  const initialFen = headers.FEN?.trim() || DEFAULT_START_FEN;

  // Validate initial FEN
  try {
    new Chess(initialFen);
  } catch {
    return null;
  }

  const movetext = chunk.replace(/^\[[^\]]*\]\s*$/gm, ' ').trim();
  const tokens = tokenizeMovetext(movetext);

  const rootMoves: OpeningMoveNode[] = [];
  let initialComment = '';
  const initialArrows: OpeningArrow[] = [];
  const initialHighlights: OpeningHighlight[] = [];

  let nodeCounter = 0;
  let frame: ParseFrame = {
    currentFen: initialFen,
    currentPly: 0,
    currentChildrenTarget: rootMoves,
    lastNode: null,
    parentFen: null,
    parentPly: 0,
    parentChildrenTarget: null,
  };
  const stack: ParseFrame[] = [];

  for (const token of tokens) {
    if (token.type === 'lparen') {
      stack.push({ ...frame });
      if (frame.parentFen && frame.parentChildrenTarget) {
        frame = {
          currentFen: frame.parentFen,
          currentPly: frame.parentPly,
          currentChildrenTarget: frame.parentChildrenTarget,
          lastNode: null,
          parentFen: null,
          parentPly: 0,
          parentChildrenTarget: null,
        };
      }
      continue;
    }

    if (token.type === 'rparen') {
      const restored = stack.pop();
      if (restored) {
        frame = restored;
      }
      continue;
    }

    if (token.type === 'comment') {
      const parsed = parseCommentBlock(token.raw);
      if (frame.lastNode) {
        if (parsed.text) {
          frame.lastNode.comment = frame.lastNode.comment
            ? `${frame.lastNode.comment}\n${parsed.text}`
            : parsed.text;
        }
        for (const a of parsed.arrows) {
          if (!frame.lastNode.arrows.some((x) => x.from === a.from && x.to === a.to)) {
            frame.lastNode.arrows.push(a);
          }
        }
        for (const h of parsed.highlights) {
          if (!frame.lastNode.highlights.some((x) => x.square === h.square)) {
            frame.lastNode.highlights.push(h);
          }
        }
      } else {
        if (parsed.text) {
          initialComment = initialComment ? `${initialComment}\n${parsed.text}` : parsed.text;
        }
        for (const a of parsed.arrows) {
          if (!initialArrows.some((x) => x.from === a.from && x.to === a.to)) {
            initialArrows.push(a);
          }
        }
        for (const h of parsed.highlights) {
          if (!initialHighlights.some((x) => x.square === h.square)) {
            initialHighlights.push(h);
          }
        }
      }
      continue;
    }

    if (token.type === 'san') {
      let chess: Chess;
      try {
        chess = new Chess(frame.currentFen);
      } catch {
        continue;
      }

      const moveNumberBefore = parseFullmoveFromFen(frame.currentFen);
      const played = tryApplySan(chess, token.value);
      if (!played) {
        continue;
      }

      let targetNode = frame.currentChildrenTarget.find((n) => n.san === played.san);
      if (!targetNode) {
        nodeCounter += 1;
        targetNode = {
          id: `n-${chapterIndex + 1}-${nodeCounter}`,
          ply: frame.currentPly + 1,
          moveNumber: moveNumberBefore,
          color: played.color,
          san: played.san,
          from: played.from,
          to: played.to,
          fen: chess.fen(),
          comment: '',
          arrows: [],
          highlights: [],
          children: [],
        };
        frame.currentChildrenTarget.push(targetNode);
      }

      frame = {
        parentFen: frame.currentFen,
        parentPly: frame.currentPly,
        parentChildrenTarget: frame.currentChildrenTarget,
        lastNode: targetNode,
        currentFen: targetNode.fen,
        currentPly: targetNode.ply,
        currentChildrenTarget: targetNode.children,
      };
    }
  }

  // Extract chapter ID from ChapterURL if present
  const chapterUrl = headers.ChapterURL?.trim();
  const urlParts = chapterUrl?.match(/lichess\.org\/study\/([A-Za-z0-9]{8})\/([A-Za-z0-9]{8})/);
  const chapterId = urlParts
    ? `lich-${urlParts[1]}-${urlParts[2]}`
    : `${studyIdPrefix}-ch-${chapterIndex + 1}`;

  const rawChapterName =
    headers.ChapterName?.trim() ||
    headers.Event?.split(':').slice(1).join(':').trim() ||
    headers.Event?.trim() ||
    `Chương ${chapterIndex + 1}`;

  const orientation: 'white' | 'black' =
    headers.Orientation?.toLowerCase() === 'black' ? 'black' : 'white';

  const openingName = headers.Opening?.trim() || undefined;
  const subtitle = translateOpeningNameVi(openingName);

  return {
    id: chapterId,
    title: rawChapterName,
    subtitle,
    eco: headers.ECO?.trim() || undefined,
    openingName,
    chapterUrl,
    orientation,
    initialFen,
    initialComment,
    initialArrows,
    initialHighlights,
    rootMoves,
    rawPgn: chunk,
  };
}

/**
 * Parse a complete Lichess Study PGN (multi-chapter) into an OpeningStudy object.
 */
export function parseOpeningStudyFromPgn(params: {
  pgnText: string;
  lichessStudyId?: string;
  lichessUrl?: string;
  customTitle?: string;
  customDescription?: string;
  existingStudyId?: string;
}): OpeningStudy | null {
  const chunks = splitPgnIntoChapters(params.pgnText);
  if (chunks.length === 0) return null;

  const studyId =
    params.existingStudyId ||
    (params.lichessStudyId ? `study-${params.lichessStudyId}` : `study-${Date.now()}`);

  const chapters: OpeningChapter[] = [];
  let detectedStudyName = '';

  for (let i = 0; i < chunks.length; i++) {
    const headers = parseHeaders(chunks[i]);
    if (!detectedStudyName && headers.StudyName?.trim()) {
      detectedStudyName = headers.StudyName.trim();
    } else if (!detectedStudyName && headers.Event?.includes(':')) {
      detectedStudyName = headers.Event.split(':')[0].trim();
    }

    const ch = parseSingleChapterPgn(chunks[i], i, studyId);
    if (ch && (ch.rootMoves.length > 0 || ch.initialComment.trim().length > 0)) {
      chapters.push(ch);
    }
  }

  if (chapters.length === 0) return null;

  const blackCount = chapters.filter((c) => c.orientation === 'black').length;
  const whiteCount = chapters.length - blackCount;
  const side: 'white' | 'black' | 'both' =
    blackCount === chapters.length
      ? 'black'
      : whiteCount === chapters.length
      ? 'white'
      : 'both';

  const title =
    params.customTitle?.trim() ||
    detectedStudyName ||
    chapters[0].title ||
    'Chuyên đề Khai cuộc';

  const defaultDesc =
    side === 'black'
      ? `Hệ thống khai cuộc dành cho Quân Đen (${chapters.length} chương).`
      : side === 'white'
      ? `Hệ thống khai cuộc dành cho Quân Trắng (${chapters.length} chương).`
      : `Hệ thống khai cuộc (${chapters.length} chương).`;

  return {
    id: studyId,
    lichessStudyId: params.lichessStudyId,
    lichessUrl:
      params.lichessUrl ||
      (params.lichessStudyId ? `https://lichess.org/study/${params.lichessStudyId}` : undefined),
    title,
    description: params.customDescription?.trim() || defaultDesc,
    side,
    chapters,
    updatedAt: new Date().toISOString(),
  };
}

export type LichessResourceRef =
  | { kind: 'study'; studyId: string; chapterId?: string }
  | { kind: 'broadcast'; roundId: string }
  | { kind: 'game'; gameId: string; orientation?: 'white' | 'black' };

const RESERVED_LICHESS_PATHS = new Set([
  'study',
  'broadcast',
  'training',
  'tournament',
  'swiss',
  'simul',
  'team',
  'forum',
  'coach',
  'streamer',
  'player',
  'video',
  'practice',
  'learn',
  'analysis',
  'editor',
  'inbox',
  'account',
  'api',
]);

/**
 * Extract Lichess Study, Study Chapter, Broadcast Round, or Game reference from any Lichess URL or raw ID.
 */
export function extractLichessResourceRef(input: string): LichessResourceRef | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const studyMatch = trimmed.match(
    /lichess\.org\/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?/i
  );
  if (studyMatch) {
    return {
      kind: 'study',
      studyId: studyMatch[1],
      chapterId: studyMatch[2] || undefined,
    };
  }

  const broadcastMatch = trimmed.match(
    /lichess\.org\/broadcast\/[^/\s]+\/[^/\s]+\/([A-Za-z0-9]{8})/i
  );
  if (broadcastMatch) {
    return {
      kind: 'broadcast',
      roundId: broadcastMatch[1],
    };
  }

  const gameMatch = trimmed.match(
    /lichess\.org\/([A-Za-z0-9]{8}|[A-Za-z0-9]{12})(?:\/(white|black))?(?:[/?#]|$)/i
  );
  if (gameMatch && !RESERVED_LICHESS_PATHS.has(gameMatch[1].toLowerCase())) {
    return {
      kind: 'game',
      gameId: gameMatch[1].slice(0, 8),
      orientation:
        gameMatch[2]?.toLowerCase() === 'black'
          ? 'black'
          : gameMatch[2]?.toLowerCase() === 'white'
          ? 'white'
          : undefined,
    };
  }

  if (/^[A-Za-z0-9]{8}$/.test(trimmed)) {
    return { kind: 'study', studyId: trimmed };
  }

  return null;
}

export function extractLichessStudyRef(input: string): {
  studyId: string;
  chapterId?: string;
} | null {
  const ref = extractLichessResourceRef(input);
  if (ref && ref.kind === 'study') {
    return { studyId: ref.studyId, chapterId: ref.chapterId };
  }
  return null;
}

/**
 * Fetch and convert any Lichess Study / Chapter / Broadcast / Game URL into an OpeningStudy.
 */
export async function fetchLichessStudyFromUrl(params: {
  urlOrId: string;
  customTitle?: string;
  customDescription?: string;
  apiToken?: string;
  existingStudyId?: string;
}): Promise<{ ok: true; study: OpeningStudy } | { ok: false; error: string }> {
  const ref = extractLichessResourceRef(params.urlOrId);
  if (!ref) {
    return {
      ok: false,
      error:
        'Link Lichess không hợp lệ. Hãy dán link Lichess Study (VD: https://lichess.org/study/mBnohmxm) hoặc link ván cờ Lichess.',
    };
  }

  let endpoint = '';
  let canonicalUrl = '';
  let lichessStudyId: string | undefined;

  if (ref.kind === 'study') {
    lichessStudyId = ref.studyId;
    canonicalUrl = ref.chapterId
      ? `https://lichess.org/study/${ref.studyId}/${ref.chapterId}`
      : `https://lichess.org/study/${ref.studyId}`;
    endpoint = ref.chapterId
      ? `https://lichess.org/api/study/${ref.studyId}/${ref.chapterId}.pgn?clocks=false&comments=true&variations=true`
      : `https://lichess.org/api/study/${ref.studyId}.pgn?clocks=false&comments=true&variations=true`;
  } else if (ref.kind === 'broadcast') {
    canonicalUrl = params.urlOrId.trim();
    endpoint = `https://lichess.org/api/broadcast/round/${ref.roundId}.pgn?clocks=false&comments=true&variations=true`;
  } else {
    canonicalUrl = `https://lichess.org/${ref.gameId}`;
    endpoint = `https://lichess.org/game/export/${ref.gameId}?clocks=false&evals=false&literate=true`;
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/x-chess-pgn, text/plain, */*',
    };
    if (params.apiToken?.trim()) {
      headers.Authorization = `Bearer ${params.apiToken.trim()}`;
    }

    const res = await fetch(endpoint, { headers });
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        error:
          'Nghiên cứu này đang để chế độ Riêng tư (Private) trên Lichess. Hãy đổi sang Công khai (Public) hoặc Không công khai (Unlisted) trên Lichess rồi thử lại.',
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        error: 'Không tìm thấy dữ liệu từ link Lichess này. Vui lòng kiểm tra lại đường link.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: `Lichess trả về lỗi HTTP ${res.status}. Vui lòng thử lại sau.`,
      };
    }

    const pgnText = await res.text();
    const parsed = parseOpeningStudyFromPgn({
      pgnText,
      lichessStudyId,
      lichessUrl: canonicalUrl,
      customTitle: params.customTitle,
      customDescription: params.customDescription,
      existingStudyId: params.existingStudyId,
    });

    if (!parsed) {
      return {
        ok: false,
        error: 'Link Lichess này chưa có chương hoặc nước đi nào hợp lệ để chuyển hóa.',
      };
    }

    if (ref.kind === 'game' && ref.orientation) {
      parsed.side = ref.orientation;
      parsed.chapters = parsed.chapters.map((ch) => ({
        ...ch,
        orientation: ref.orientation!,
      }));
    }

    return { ok: true, study: parsed };
  } catch {
    return {
      ok: false,
      error:
        'Không kết nối được tới máy chủ Lichess. Vui lòng kiểm tra mạng hoặc nhập bằng file .PGN.',
    };
  }
}

/**
 * Helper to extract the linear Main Line (children[0] at every depth) of a chapter.
 */
export function getChapterMainLine(chapter: OpeningChapter): OpeningMoveNode[] {
  const line: OpeningMoveNode[] = [];
  let curr = chapter.rootMoves[0];
  while (curr) {
    line.push(curr);
    curr = curr.children[0];
  }
  return line;
}

/**
 * Find the path of OpeningMoveNodes from rootMoves down to targetNodeId.
 */
export function findNodePathById(
  roots: OpeningMoveNode[],
  targetId: string
): OpeningMoveNode[] | null {
  for (const r of roots) {
    if (r.id === targetId) return [r];
    const sub = findNodePathById(r.children, targetId);
    if (sub) return [r, ...sub];
  }
  return null;
}

// ============================================================================
// LICHESS-STYLE STUDY & CHAPTER AUTHORING / TREE MANIPULATION HELPERS
// ============================================================================

export function isValidChessFen(fen: string): boolean {
  try {
    new Chess(fen.trim());
    return true;
  } catch {
    return false;
  }
}

export function createNewOpeningChapter(params: {
  title: string;
  subtitle?: string;
  chapterNotes?: string;
  initialComment?: string;
  orientation: 'white' | 'black';
  initialFen?: string;
  pgnText?: string;
  studyIdPrefix?: string;
  chapterIndex?: number;
}): { ok: true; chapter: OpeningChapter } | { ok: false; error: string } {
  const cleanTitle = params.title.trim() || 'Chương mới';
  const id = `${params.studyIdPrefix || 'study'}-ch-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  if (params.pgnText && params.pgnText.trim().length > 0) {
    const chunks = splitPgnIntoChapters(params.pgnText);
    const firstChunk = chunks[0] || params.pgnText;
    const parsed = parseSingleChapterPgn(
      firstChunk,
      params.chapterIndex ?? 0,
      params.studyIdPrefix || 'study'
    );
    if (!parsed) {
      return {
        ok: false,
        error: 'Biên bản PGN không hợp lệ. Vui lòng kiểm tra lại.',
      };
    }
    return {
      ok: true,
      chapter: {
        ...parsed,
        id,
        title: cleanTitle,
        subtitle: params.subtitle?.trim() || parsed.subtitle,
        chapterNotes: params.chapterNotes?.trim() || undefined,
        initialComment: params.initialComment?.trim() || parsed.initialComment,
        orientation: params.orientation,
      },
    };
  }

  const fen = params.initialFen?.trim() || STANDARD_START_FEN;
  if (!isValidChessFen(fen)) {
    return {
      ok: false,
      error: 'Mã FEN bàn cờ khởi tạo không hợp lệ.',
    };
  }

  return {
    ok: true,
    chapter: {
      id,
      title: cleanTitle,
      subtitle: params.subtitle?.trim() || undefined,
      chapterNotes: params.chapterNotes?.trim() || undefined,
      orientation: params.orientation,
      initialFen: fen,
      initialComment: params.initialComment?.trim() || '',
      initialArrows: [],
      initialHighlights: [],
      rootMoves: [],
      rawPgn: '',
    },
  };
}

export function createNewOpeningStudy(params: {
  title: string;
  description?: string;
  side: 'white' | 'black' | 'both';
  firstChapterTitle?: string;
  firstChapterNotes?: string;
}): OpeningStudy {
  const studyId = `study-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const defaultOrientation: 'white' | 'black' =
    params.side === 'black' ? 'black' : 'white';

  const chRes = createNewOpeningChapter({
    title: params.firstChapterTitle?.trim() || 'Chương 1: Ý tưởng cơ bản',
    chapterNotes: params.firstChapterNotes?.trim() || '',
    orientation: defaultOrientation,
    studyIdPrefix: studyId,
    chapterIndex: 0,
  });

  const firstChapter: OpeningChapter = chRes.ok
    ? chRes.chapter
    : {
        id: `${studyId}-ch-1`,
        title: 'Chương 1: Ý tưởng cơ bản',
        orientation: defaultOrientation,
        initialFen: STANDARD_START_FEN,
        initialComment: '',
        initialArrows: [],
        initialHighlights: [],
        rootMoves: [],
        rawPgn: '',
      };

  return {
    id: studyId,
    title: params.title.trim() || 'Nghiên cứu Khai cuộc mới',
    description:
      params.description?.trim() ||
      'Nghiên cứu khai cuộc và các chương chú thích chi tiết do HLV biên soạn.',
    side: params.side,
    chapters: [firstChapter],
    updatedAt: new Date().toISOString(),
  };
}

function cloneNodes(nodes: OpeningMoveNode[]): OpeningMoveNode[] {
  return nodes.map((n) => ({
    ...n,
    arrows: [...n.arrows],
    highlights: [...n.highlights],
    children: cloneNodes(n.children),
  }));
}

/**
 * Record a board move at the end of `activePathIds` inside `chapter` (just like Lichess Study REC).
 * - If the move already exists among the next children, steps into that existing node.
 * - If no move exists yet, extends the line.
 * - If another move already exists, automatically creates a side variation!
 */
export function recordMoveInChapter(
  chapter: OpeningChapter,
  activePathIds: string[],
  moveInput: { from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n' }
): { chapter: OpeningChapter; nextPathIds: string[] } | null {
  const nextRoots = cloneNodes(chapter.rootMoves);
  let targetChildren = nextRoots;
  let fenBefore = chapter.initialFen;
  let plyBefore = 0;

  for (const id of activePathIds) {
    const found = targetChildren.find((n) => n.id === id);
    if (!found) return null;
    fenBefore = found.fen;
    plyBefore = found.ply;
    targetChildren = found.children;
  }

  let chess: Chess;
  try {
    chess = new Chess(fenBefore);
  } catch {
    return null;
  }

  const moveNumberBefore = parseFullmoveFromFen(fenBefore);
  let played = null;
  try {
    played = chess.move({
      from: moveInput.from,
      to: moveInput.to,
      promotion: moveInput.promotion || 'q',
    });
  } catch {
    return null;
  }
  if (!played) return null;

  const existing = targetChildren.find((c) => c.san === played.san);
  if (existing) {
    return {
      chapter,
      nextPathIds: [...activePathIds, existing.id],
    };
  }

  const newNode: OpeningMoveNode = {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ply: plyBefore + 1,
    moveNumber: moveNumberBefore,
    color: played.color,
    san: played.san,
    from: played.from,
    to: played.to,
    fen: chess.fen(),
    comment: '',
    arrows: [],
    highlights: [],
    children: [],
  };

  targetChildren.push(newNode);

  return {
    chapter: {
      ...chapter,
      rootMoves: nextRoots,
    },
    nextPathIds: [...activePathIds, newNode.id],
  };
}

/**
 * Update a specific OpeningMoveNode (comment, NAG, arrows, highlights) immutably.
 */
export function updateMoveNodeInChapter(
  chapter: OpeningChapter,
  nodeId: string,
  updater: (node: OpeningMoveNode) => OpeningMoveNode
): OpeningChapter {
  const walk = (nodes: OpeningMoveNode[]): OpeningMoveNode[] =>
    nodes.map((n) => {
      if (n.id === nodeId) {
        return updater({
          ...n,
          arrows: [...n.arrows],
          highlights: [...n.highlights],
          children: n.children,
        });
      }
      return {
        ...n,
        children: walk(n.children),
      };
    });

  return {
    ...chapter,
    rootMoves: walk(chapter.rootMoves),
  };
}

/**
 * Delete `nodeId` and all moves following it, returning the updated chapter and parent path.
 */
export function deleteMoveSubtreeInChapter(
  chapter: OpeningChapter,
  nodeId: string
): { chapter: OpeningChapter; parentPathIds: string[] } {
  const currentPath = findNodePathById(chapter.rootMoves, nodeId) || [];
  const parentPathIds = currentPath.slice(0, -1).map((n) => n.id);

  const walkRemove = (nodes: OpeningMoveNode[]): OpeningMoveNode[] =>
    nodes
      .filter((n) => n.id !== nodeId)
      .map((n) => ({
        ...n,
        children: walkRemove(n.children),
      }));

  return {
    chapter: {
      ...chapter,
      rootMoves: walkRemove(chapter.rootMoves),
    },
    parentPathIds,
  };
}

/**
 * Check if `nodeId` is the start of a side variation (index >= 1 in its parent's children).
 */
export function isVariationBranchStart(
  chapter: OpeningChapter,
  nodeId: string
): boolean {
  const rootIdx = chapter.rootMoves.findIndex((n) => n.id === nodeId);
  if (rootIdx >= 1) return true;

  const checkIn = (nodes: OpeningMoveNode[]): boolean => {
    for (const n of nodes) {
      const idx = n.children.findIndex((c) => c.id === nodeId);
      if (idx >= 1) return true;
      if (checkIn(n.children)) return true;
    }
    return false;
  };

  return checkIn(chapter.rootMoves);
}

/**
 * Promote a variation branch starting at `nodeId` to become the main line (index 0) at its branch point.
 */
export function promoteVariationNodeInChapter(
  chapter: OpeningChapter,
  nodeId: string
): OpeningChapter {
  const promoteInArray = (arr: OpeningMoveNode[]): OpeningMoveNode[] => {
    const idx = arr.findIndex((n) => n.id === nodeId);
    if (idx > 0) {
      const target = arr[idx];
      const rest = arr.filter((_, i) => i !== idx);
      return [target, ...rest];
    }
    return arr.map((n) => ({
      ...n,
      children: promoteInArray(n.children),
    }));
  };

  return {
    ...chapter,
    rootMoves: promoteInArray(chapter.rootMoves),
  };
}

function serializeAnnotationsToPgnComment(
  comment: string,
  arrows: OpeningArrow[],
  highlights: OpeningHighlight[]
): string {
  const parts: string[] = [];
  if (highlights.length > 0) {
    parts.push(`[%csl ${highlights.map((h) => `${h.color}${h.square}`).join(',')}]`);
  }
  if (arrows.length > 0) {
    parts.push(`[%cal ${arrows.map((a) => `${a.color}${a.from}${a.to}`).join(',')}]`);
  }
  if (comment.trim()) {
    parts.push(comment.trim().replace(/\}/g, ')'));
  }
  return parts.length > 0 ? `{ ${parts.join(' ')} }` : '';
}

function serializeMoveTreeToPgn(
  nodes: OpeningMoveNode[],
  forceMoveNum = true
): string {
  if (nodes.length === 0) return '';
  const main = nodes[0];
  const alts = nodes.slice(1);
  const chunks: string[] = [];

  const needNum = forceMoveNum || main.color === 'w';
  const prefix = needNum
    ? `${main.moveNumber}${main.color === 'b' ? '... ' : '. '}`
    : '';
  chunks.push(`${prefix}${main.san}${main.nag || ''}`);

  const commentStr = serializeAnnotationsToPgnComment(
    main.comment,
    main.arrows,
    main.highlights
  );
  if (commentStr) chunks.push(commentStr);

  for (const alt of alts) {
    chunks.push(`(${serializeMoveTreeToPgn([alt], true)})`);
  }

  if (main.children.length > 0) {
    const forceNext = Boolean(commentStr) || alts.length > 0;
    chunks.push(serializeMoveTreeToPgn(main.children, forceNext));
  }

  return chunks.join(' ');
}

export function exportChapterToPgn(
  studyTitle: string,
  chapter: OpeningChapter
): string {
  const headerLines = [
    `[Event "${studyTitle}: ${chapter.title}"]`,
    `[StudyName "${studyTitle}"]`,
    `[ChapterName "${chapter.title}"]`,
    `[Orientation "${chapter.orientation}"]`,
    `[Result "*"]`,
  ];
  if (chapter.initialFen && chapter.initialFen !== STANDARD_START_FEN) {
    headerLines.push(`[SetUp "1"]`);
    headerLines.push(`[FEN "${chapter.initialFen}"]`);
  }

  const introBlock = serializeAnnotationsToPgnComment(
    [chapter.chapterNotes, chapter.initialComment].filter(Boolean).join('\n'),
    chapter.initialArrows,
    chapter.initialHighlights
  );
  const bodyMoves = serializeMoveTreeToPgn(chapter.rootMoves, true);
  const movetext = [introBlock, bodyMoves, '*'].filter(Boolean).join(' ');

  return `${headerLines.join('\n')}\n\n${movetext}\n`;
}

// ============================================================================
// PRE-LOADED DEFAULT STUDY: "Caro-Kann thầy Việt" (https://lichess.org/study/mBnohmxm)
// ============================================================================

const CARO_KANN_COACH_VIET_PGN = `[Event "Caro-Kann thầy Việt: Caro Kann"]
[Date "2026.10.09"]
[Result "*"]
[Variant "Standard"]
[ECO "B12"]
[Opening "Caro-Kann Defense"]
[StudyName "Khai cuộc Caro-Kann — Thầy Việt"]
[ChapterName "Chương 1: Ý tưởng gốc Caro-Kann"]
[ChapterURL "https://lichess.org/study/mBnohmxm/CqFSPdkS"]
[Annotator "https://lichess.org/@/PhungDucViet08"]
[Orientation "black"]

1. e4 { [%cal Ge2e4,Ge7e5] Trắng mở màn 1.e4 chiếm trung tâm. Ngoài 1...e5 quen thuộc, Đen có vũ khí rất chắc chắn là Caro-Kann! } 1... c6 { [%cal Gc7c6] Nước 1...c6 chuẩn bị dâng tốt d7-d5 tấn công thẳng vào tốt e4 của Trắng mà vẫn giữ cấu trúc vững chắc. (Bấm vào nhánh phụ 1...e5 bên dưới để xem bẫy tấn công ô f7 nếu Đen không cẩn thận!) } (1... e5 2. Nf3 (2. Qh5 Nc6 3. Bc4 { [%cal Gh5f7,Gc4f7] Trắng dọa chiếu hết ở f7 (Scholar's Mate). }) 2... Nc6 3. Bc4 Nf6 4. Ng5 { [%csl Gf7][%cal Gg5f7] Mã và Tượng cùng nhắm vào điểm yếu f7. } 4... Nxe4 5. Nxf7 { [%csl Gf6][%cal Gd8f6] } 5... Qh4 6. Qf3) 2. d4 d5 { [%cal Gb8d7,Gc8f5] Điểm mạnh nhất của Caro-Kann: Đen giành lại trung tâm bằng d5 và mở đường thông thoáng cho Tượng c8 phát triển ra f5 hoặc g4! } *

[Event "Caro-Kann thầy Việt: Chương 2"]
[Date "2026.10.09"]
[Result "*"]
[Variant "Standard"]
[ECO "B13"]
[Opening "Caro-Kann Defense: Exchange Variation"]
[StudyName "Khai cuộc Caro-Kann — Thầy Việt"]
[ChapterName "Chương 2: Phương án Đổi tốt (Tượng g4)"]
[ChapterURL "https://lichess.org/study/mBnohmxm/fIyXiCOY"]
[Annotator "https://lichess.org/@/PhungDucViet08"]
[Orientation "black"]

1. e4 { [%cal Ge2e4] } 1... c6 2. d4 d5 3. exd5 cxd5 { Khi Trắng đổi tốt exd5, Đen ăn lại cxd5 tạo thế trận đối xứng rõ ràng và mở cột c. } 4. c3 Nc6 5. Nf3 Nf6 { [%cal Gc8g4] Đen phát triển hai Mã tự nhiên và chuẩn bị đưa Tượng trắng ra g4 trước khi đóng tốt e6. } 6. Bd3 Bg4 7. Bf4 { [%csl Gc6,Gf6,Gg4] Ba quân nhẹ của Đen (Mc6, Mf6, Tg4) đều đã phát triển tích cực! } 7... e6 { [%csl Ge6][%cal Ge7e6] Sau khi Tượng đã ra khỏi dây xích tốt, Đen mới đi e6 mở đường cho Tượng f8. } 8. Nbd2 Be7 9. O-O O-O { Đen nhập thành an toàn, thế trận cân bằng và rất dễ chơi. } *

[Event "Caro-Kann thầy Việt: Chương 3"]
[Date "2026.10.09"]
[Result "*"]
[Variant "Standard"]
[ECO "B13"]
[Opening "Caro-Kann Defense: Exchange Variation"]
[StudyName "Khai cuộc Caro-Kann — Thầy Việt"]
[ChapterName "Chương 3: Phương án Đổi tốt (Hệ thống g6 & Bf5)"]
[ChapterURL "https://lichess.org/study/mBnohmxm/AkALqB7g"]
[Annotator "https://lichess.org/@/PhungDucViet08"]
[Orientation "black"]

1. e4 c6 2. d4 d5 3. exd5 cxd5 4. c3 g6 { Một kế hoạch hiện đại khác của Đen: lên g6 - Bg7 kiểm soát đường chéo lớn và đổi Tượng trắng ở f5. } 5. Nf3 Nc6 6. Bd3 Nf6 7. Bf4 Bg7 8. O-O O-O 9. Nbd2 Bf5 10. Bxf5 gxf5 { [%cal Gg8g1] Ăn tốt gxf5 giúp Đen kiểm soát ô e4 và mở cột nửa mở g cực kỳ nguy hiểm nhắm thẳng vào Vua Trắng! } 11. Qc2 e6 { [%cal Gg8g2] Củng cố dây tốt trung tâm d5-e6-f5 vững như bàn thạch. } 12. Ne5 Nxe5 13. Bxe5 Kh8 { Lùi Vua sang h8 nhường ô g8 cho Xe chuẩn bị tấn công dọc cột g! } 14. Bxf6 Bxf6 { [%csl Gf6,Gf5,Ge6,Gd5][%cal Gg8g2] Đen có khối tốt trung tâm khỏe và đường tấn công rõ ràng xuống g2. } *

[Event "Caro-Kann thầy Việt: Chương 4"]
[Date "2026.10.09"]
[Result "*"]
[Variant "Standard"]
[ECO "B17"]
[Opening "Caro-Kann Defense: Karpov Variation, Modern Variation, Kasparov Attack"]
[StudyName "Khai cuộc Caro-Kann — Thầy Việt"]
[ChapterName "Chương 4: Phương án Karpov (3.Nc3 & 4...Nd7)"]
[ChapterURL "https://lichess.org/study/mBnohmxm/3vGQbut8"]
[Annotator "https://lichess.org/@/PhungDucViet08"]
[Orientation "black"]

1. e4 c6 2. d4 d5 3. Nc3 { [%cal Gd5e4] Khi Trắng phát triển Mã c3 bảo vệ e4, Đen chủ động ăn dxe4! } 3... dxe4 4. Nxe4 Nd7 { Nước 4...Nd7 (Phương án Vua cờ Karpov) chuẩn bị đưa Mã g8 lên f6 mà không sợ bị chồng tốt f6 như biến 4...Nf6. } (4... Nf6 5. Nxf6+ exf6 6. Nf3 Bd6 7. Bd3 O-O 8. Bd2 Bg4 9. c3 Nd7 10. O-O { [%csl Gf6] Biến phụ 4...Nf6 làm Đen bị tốt chồng ở f6. }) 5. Nf3 Ngf6 6. Ng3 e6 7. Bd3 Be7 { [%csl Gc8][%cal Gb7b6,Gc8b7] Kế hoạch đưa Tượng c8 lên b7 kiểm soát đường chéo dài. } 8. O-O O-O { [%csl Gc8,Gb7][%cal Gb7b6,Gc8b7] } 9. c3 { [%csl Gc8][%cal Gb7b6,Gc8b7,Gc6c5] } 9... b6 10. Bd2 Bb7 11. Rc1 c5 { Đen phá trung tâm bằng c5 rất hài hòa, mọi quân đều có vị trí đẹp! } *

[Event "Caro-Kann thầy Việt: Chương 5"]
[Date "2026.10.09"]
[Result "*"]
[Variant "Standard"]
[ECO "B12"]
[Opening "Caro-Kann Defense: Advance Variation, Botvinnik-Carls Defense"]
[StudyName "Khai cuộc Caro-Kann — Thầy Việt"]
[ChapterName "Chương 5: Phương án Tiến tốt 3.e5 (Đòn 3...c5)"]
[ChapterURL "https://lichess.org/study/mBnohmxm/lH2TQ2RH"]
[Annotator "https://lichess.org/@/PhungDucViet08"]
[Orientation "black"]

1. e4 c6 2. d4 d5 3. e5 { Trắng dâng 3.e5 chiếm không gian. } (3. exd5 cxd5) 3... c5 { Đòn phản công sắc bén 3...c5 công kích ngay lập tức vào chân dây xích tốt d4 của Trắng! (Xem thêm nhánh phụ 3...Bf5 cổ điển). } (3... Bf5 4. h4 { [%cal Gg2g4] } (4. g4 Bg6 5. h4 h5) (4. Nf3 e6 5. Bf4 Nd7 6. Nbd2 Ne7 7. Be2 Ng6 8. Bg3 Be7 9. O-O O-O { [%cal Gc6c5] } 10. c3 c5 { [%cal Ga8c8,Ga7a6,Gb7b5] }) 4... e6 (4... h5) 5. g4 Bg6 6. h5) 4. dxc5 { [%cal Gc6c5] } (4. c3 Bf5 { [%cal Ge7e6,Gb8c6] } (4... cxd4 5. cxd4 Bf5 { [%cal Ge7e6,Gb8c6] } 6. g4 { [%cal Gf5b1] } 6... Bg6 7. h4 e6 8. h5 Bxb1 9. Rxb1 Bb4+ 10. Bd2 Bxd2+ 11. Qxd2 Nc6 { [%cal Gg8e7] })) 4... Nc6 { [%cal Gc6e5] Đen phát triển Mã c6 gây sức ép thẳng lên tốt e5! } 5. Nf3 (5. Bb5 { [%csl Gc6,Gb5][%cal Gc6e5] } 5... Qa5+ (5... e6 6. Be3 Ne7 7. c3 Bd7 8. Bxc6 Bxc6 9. Nf3 Nf5 10. Bd4 Be7 11. O-O Qc7 12. Nbd2 O-O 13. b4 b6 14. Nb3 Bb5 15. Re1) 6. Nc3 a6 { [%csl Gb5] } 7. Bxc6+ bxc6 { [%csl Gc5] } 8. Be3 e6 { [%cal Gf8c5] } 9. Qd4 (9. a3) 9... Ne7 10. g4 (10. b4 Qc7 { [%cal Ge7f5,Ga6a5] }) 10... h5 (10... Rb8) 11. f3 hxg4 12. fxg4 { [%cal Ge1g1] } 12... Rb8 { [%cal Gb8b1] } 13. O-O-O) 5... Bg4 { [%csl Ge5][%cal Ge7e6,Gf8c5,Gd8a5,Ga5c5] Đen ghim Mã f3 để tăng áp lực lên e5, tiếp theo đi e6 và bắt lại tốt c5 với thế trận cực kỳ năng động! } *

[Event "Caro-Kann thầy Việt: Chương 6"]
[Date "2026.10.09"]
[Result "*"]
[Variant "Standard"]
[ECO "B10"]
[Opening "Caro-Kann Defense: Accelerated Panov Attack, Modern Variation"]
[StudyName "Khai cuộc Caro-Kann — Thầy Việt"]
[ChapterName "Chương 6: Chống đòn Panov sớm (2.c4 d5)"]
[ChapterURL "https://lichess.org/study/mBnohmxm/UKPZ71nA"]
[Annotator "https://lichess.org/@/PhungDucViet08"]
[Orientation "black"]

1. e4 c6 2. c4 { Trắng đánh 2.c4 sớm (Panov tăng tốc) hòng kìm hãm d5. } 2... d5 { Đen vẫn dứt khoát đánh 2...d5 thách thức trung tâm! } 3. exd5 cxd5 4. cxd5 { [%cal Gd8d5] } 4... Nf6 { [%cal Gf6d5] Nước gambit tạm thời 4...Nf6 rất tinh tế: thay vì lên Hậu sớm bị Mã c3 đuổi, Đen phát triển Mã bắt lại tốt d5 ở nước sau! } (4... Qxd5 5. Nc3 Qd8 { Lên Hậu ăn d5 ngay sẽ bị Trắng đi 5.Nc3 giành lợi thế phát triển. }) 5. Nc3 Nxd5 6. Nxd5 Qxd5 7. Nf3 Nc6 8. d4 Bg4 9. Be2 O-O-O { Đen nhập thành dài, Xe d8 và Tượng g4 tạo sức ép cực mạnh thẳng vào tốt cô lập d4 của Trắng! } *`;

export const DEFAULT_OPENING_STUDIES: OpeningStudy[] = (() => {
  const caro = parseOpeningStudyFromPgn({
    pgnText: CARO_KANN_COACH_VIET_PGN,
    lichessStudyId: 'mBnohmxm',
    lichessUrl: 'https://lichess.org/study/mBnohmxm',
    customTitle: 'Phòng Thủ Caro-Kann — Thầy Việt',
    customDescription:
      'Hệ thống khai cuộc Caro-Kann (1.e4 c6) chắc chắn và phản công sắc bén dành cho Quân Đen do HLV Phùng Đức Việt biên soạn trên Lichess Study (đầy đủ 6 chương xử lý mọi biến chính của Trắng).',
    existingStudyId: 'study-mBnohmxm',
  });
  return caro ? [caro] : [];
})();
