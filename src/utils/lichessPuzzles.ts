import { Chess, Square } from 'chess.js';
import { FALLBACK_PUZZLES } from '../data/mockData';
import { DailyQuestItem, DailyQuestSet, PracticeTopicId, Puzzle } from '../types';

export type LichessDifficulty = 'easiest' | 'easier' | 'normal' | 'harder';

export interface PracticeTopicConfig {
  id: PracticeTopicId;
  labelVi: string;
  englishLabel: string;
  description: string;
  glyph: string;
}

export const PRACTICE_TOPICS: PracticeTopicConfig[] = [
  {
    id: 'fork',
    labelVi: 'Tấn công đôi',
    englishLabel: 'Fork',
    description: 'Một quân tấn công cùng lúc từ 2 mục tiêu trở lên.',
    glyph: '♞',
  },
  {
    id: 'pin',
    labelVi: 'Ghim',
    englishLabel: 'Pin',
    description: 'Khóa chặt quân đối phương trên đường thẳng hoặc đường chéo.',
    glyph: '♝',
  },
  {
    id: 'capturingDefender',
    labelVi: 'Tiêu diệt quân phòng thủ',
    englishLabel: 'Removing Defender',
    description: 'Loại bỏ quân đang bảo vệ mục tiêu quan trọng của đối phương.',
    glyph: '♜',
  },
  {
    id: 'skewer',
    labelVi: 'Xiên',
    englishLabel: 'Skewer',
    description: 'Ép quân giá trị lớn di chuyển để bắt quân đứng phía sau.',
    glyph: '♛',
  },
  {
    id: 'mateIn1',
    labelVi: 'Chiếu hết 1 nước',
    englishLabel: 'Mate in 1',
    description: 'Tìm nước đi quyết định chiếu hết Vua đối phương trong 1 bước.',
    glyph: '♚',
  },
  {
    id: 'mateIn2',
    labelVi: 'Chiếu hết 2 nước',
    englishLabel: 'Mate in 2',
    description: 'Phối hợp tính toán chiếu hết Vua đối phương trong 2 bước.',
    glyph: '♔',
  },
];

const PRACTICE_TOPIC_SET = new Set<string>(PRACTICE_TOPICS.map((t) => t.id));

export const THEME_LABELS_VI: Record<string, string> = {
  mateIn1: 'Chiếu hết 1 nước',
  mateIn2: 'Chiếu hết 2 nước',
  mateIn3: 'Chiếu hết 3 nước',
  mate: 'Chiếu hết',
  backRankMate: 'Chiếu hết hàng cuối',
  smotheredMate: 'Chiếu hết thắt cổ',
  hangingPiece: 'Quân không bảo vệ',
  fork: 'Tấn công đôi',
  pin: 'Ghim',
  capturingDefender: 'Tiêu diệt quân phòng thủ',
  skewer: 'Xiên',
  discoveredAttack: 'Tấn công mở',
  defensiveMove: 'Phòng thủ',
  oneMove: '1 bước đi',
  short: 'Ngắn gọn',
  endgame: 'Cờ tàn',
  opening: 'Khai cuộc',
  middlegame: 'Trung cuộc',
  sacrifice: 'Thí quân',
  promotion: 'Phong cấp Tốt',
  trappedPiece: 'Bẫy bắt quân',
  crushing: 'Ưu thế thắng',
  advantage: 'Giành lợi thế',
};

const PIECE_NAME_VI: Record<string, string> = {
  p: 'quân Tốt',
  n: 'quân Mã',
  b: 'quân Tượng',
  r: 'quân Xe',
  q: 'quân Hậu',
  k: 'quân Vua',
};

interface LichessRawPuzzleResponse {
  game?: {
    id?: string;
    pgn?: string;
  };
  puzzle?: {
    id: string;
    rating: number;
    plays?: number;
    solution: string[];
    themes: string[];
    fen?: string;
    lastMove?: string;
    initialPly?: number;
  };
}

function parseUci(uci: string): { from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n' } | null {
  const clean = uci.trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(clean)) return null;
  return {
    from: clean.slice(0, 2) as Square,
    to: clean.slice(2, 4) as Square,
    promotion: (clean[4] as 'q' | 'r' | 'b' | 'n' | undefined) || undefined,
  };
}

function verifyAndConvertUciSolution(candidateFen: string, uciMoves: string[]) {
  try {
    const chess = new Chess(candidateFen);
    const inCheckAtStart = chess.inCheck();
    const turnAtStart = chess.turn();
    const sanMoves: string[] = [];
    let firstMoveMeta: {
      piece: string;
      from: string;
      to: string;
      captured?: string;
    } | null = null;

    for (let i = 0; i < uciMoves.length; i++) {
      const parsed = parseUci(uciMoves[i]);
      if (!parsed) return null;
      const played = chess.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion || 'q',
      });
      if (!played) return null;
      if (i === 0) {
        firstMoveMeta = {
          piece: played.piece,
          from: played.from,
          to: played.to,
          captured: played.captured,
        };
      }
      sanMoves.push(played.san);
    }

    if (sanMoves.length === 0 || !firstMoveMeta) return null;
    return {
      fen: candidateFen,
      sanMoves,
      firstMoveMeta,
      inCheckAtStart,
      turnAtStart,
      endsInCheckmate: chess.isCheckmate(),
    };
  } catch {
    return null;
  }
}

function reconstructVerifiedPuzzle(raw: LichessRawPuzzleResponse) {
  const pz = raw.puzzle;
  if (!pz || !Array.isArray(pz.solution) || pz.solution.length === 0) return null;

  if (pz.fen) {
    const direct = verifyAndConvertUciSolution(pz.fen, pz.solution);
    if (direct) return direct;
  }

  const pgn = raw.game?.pgn;
  if (!pgn) return null;

  const tokens = pgn
    .replace(/\{[^}]*\}/g, '')
    .split(/\s+/)
    .map((t) => t.replace(/^\d+\.(\.\.)?/, '').trim())
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));

  const basePly = typeof pz.initialPly === 'number' ? pz.initialPly : tokens.length;
  const candidatePlies = [basePly + 1, basePly, basePly - 1, basePly + 2];

  for (const plyCount of candidatePlies) {
    if (plyCount < 0 || plyCount > tokens.length) continue;
    try {
      const c = new Chess();
      let ok = true;
      for (let i = 0; i < plyCount; i++) {
        if (!c.move(tokens[i])) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const verified = verifyAndConvertUciSolution(c.fen(), pz.solution);
      if (verified) return verified;
    } catch {
      // Try next offset
    }
  }

  return null;
}

function buildVietnamesePrompts(
  themes: string[],
  turnAtStart: 'w' | 'b',
  inCheckAtStart: boolean,
  endsInCheckmate: boolean,
  sanMoves: string[],
  firstMoveMeta: { piece: string; from: string; to: string; captured?: string },
  lichessId: string,
  requestedAngle?: string
): { title: string; instruction: string; hint: string; stars: number } {
  const colorVi = turnAtStart === 'w' ? 'Trắng' : 'Đen';
  const pieceVi = PIECE_NAME_VI[firstMoveMeta.piece] || 'quân cờ';
  const playerMoveCount = Math.ceil(sanMoves.length / 2);

  let title = `Bài tập #${lichessId}`;
  let instruction = `Quân ${colorVi} đi: Tìm phương án tối ưu nhất.`;
  let stars = 2;

  if (
    requestedAngle === 'mateIn1' ||
    themes.includes('mateIn1') ||
    (endsInCheckmate && playerMoveCount === 1)
  ) {
    title = `Chiếu hết 1 nước • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Tìm nước chiếu hết trong 1 bước.`;
    stars = 2;
  } else if (
    requestedAngle === 'mateIn2' ||
    themes.includes('mateIn2') ||
    (endsInCheckmate && playerMoveCount === 2)
  ) {
    title = `Chiếu hết 2 nước • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Phối hợp chiếu hết trong 2 bước.`;
    stars = 3;
  } else if (requestedAngle === 'capturingDefender' || themes.includes('capturingDefender')) {
    title = `Tiêu diệt quân phòng thủ • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Loại bỏ quân bảo vệ của đối phương để giành ưu thế.`;
    stars = 2;
  } else if (requestedAngle === 'fork' || themes.includes('fork')) {
    title = `Tấn công đôi • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Thực hiện đòn tấn công đôi vào hai mục tiêu cùng lúc.`;
    stars = 2;
  } else if (requestedAngle === 'pin' || themes.includes('pin')) {
    title = `Ghim quân • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Sử dụng đòn ghim để khóa quân đối phương và giành lợi thế.`;
    stars = 2;
  } else if (requestedAngle === 'skewer' || themes.includes('skewer')) {
    title = `Xiên quân • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Thực hiện đòn xiên tấn công quân giá trị lớn để bắt quân phía sau.`;
    stars = 2;
  } else if (endsInCheckmate) {
    title = `Đòn chiếu hết • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Tính toán chuỗi ${playerMoveCount} nước chiếu hết.`;
    stars = 3;
  } else if (inCheckAtStart) {
    title = `Xử lý nước chiếu • #${lichessId}`;
    instruction = `Vua ${colorVi} đang bị chiếu: Tìm phương án hóa giải tối ưu.`;
    stars = 2;
  } else if (themes.includes('hangingPiece')) {
    title = `Bắt quân không bảo vệ • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Khai thác quân đối phương không được bảo vệ.`;
    stars = 2;
  } else if (themes.includes('defensiveMove')) {
    title = `Phòng thủ chính xác • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Tìm nước phòng thủ chính xác giữ vững thế trận.`;
    stars = 2;
  } else if (themes.includes('promotion')) {
    title = `Phong cấp Tốt • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Tận dụng quân Tốt thông để phong cấp.`;
    stars = 2;
  } else if (themes.includes('endgame')) {
    title = `Kỹ thuật cờ tàn • #${lichessId}`;
    instruction = `Quân ${colorVi} đi: Xử lý chính xác giai đoạn cờ tàn.`;
    stars = 2;
  }

  const actionHint = firstMoveMeta.captured
    ? `dùng ${pieceVi} tại ô ${firstMoveMeta.from} để bắt quân`
    : `di chuyển ${pieceVi} từ ô ${firstMoveMeta.from}`;

  const hint = `Quan sát ô ${firstMoveMeta.from}: hãy tính phương án ${actionHint}.`;

  return { title, instruction, hint, stars };
}

async function fetchLichessPuzzleJson(apiPathWithQuery: string): Promise<LichessRawPuzzleResponse | null> {
  const urls = [
    `/api/lichess/${apiPathWithQuery}`,
    `https://lichess.org/api/${apiPathWithQuery}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) continue;
      return (await res.json()) as LichessRawPuzzleResponse;
    } catch {
      // Fallback
    }
  }
  return null;
}

export function convertRawLichessToPuzzle(
  raw: LichessRawPuzzleResponse,
  requestedAngle?: string
): Puzzle | null {
  const pz = raw.puzzle;
  if (!pz) return null;

  const verified = reconstructVerifiedPuzzle(raw);
  if (!verified) return null;

  const prompts = buildVietnamesePrompts(
    pz.themes || [],
    verified.turnAtStart,
    verified.inCheckAtStart,
    verified.endsInCheckmate,
    verified.sanMoves,
    verified.firstMoveMeta,
    pz.id,
    requestedAngle
  );

  let lastOpponentMove: { from: string; to: string } | undefined;
  if (pz.lastMove && pz.lastMove.length >= 4) {
    lastOpponentMove = {
      from: pz.lastMove.slice(0, 2),
      to: pz.lastMove.slice(2, 4),
    };
  }

  const resolvedTopicAngle: PracticeTopicId | undefined =
    requestedAngle && PRACTICE_TOPIC_SET.has(requestedAngle)
      ? (requestedAngle as PracticeTopicId)
      : undefined;

  return {
    id: `lichess-${pz.id}`,
    lichessId: pz.id,
    lichessRating: pz.rating,
    lichessThemes: pz.themes || [],
    topicAngle: resolvedTopicAngle,
    source: 'lichess',
    title: prompts.title,
    fen: verified.fen,
    solutionMoves: verified.sanMoves,
    instruction: prompts.instruction,
    hint: prompts.hint,
    stars: prompts.stars,
    lastOpponentMove,
    createdAt: new Date().toISOString(),
  };
}

export async function fetchOneLichessPuzzle(options: {
  angle?: string;
  difficulty?: LichessDifficulty;
}): Promise<Puzzle | null> {
  const params = new URLSearchParams();
  if (options.angle && options.angle !== 'mix') {
    params.set('angle', options.angle);
  }
  params.set('difficulty', options.difficulty || 'easier');
  params.set('_t', `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

  const raw = await fetchLichessPuzzleJson(`puzzle/next?${params.toString()}`);
  if (!raw) return null;
  return convertRawLichessToPuzzle(raw, options.angle);
}

export async function fetchLichessDailyPuzzle(): Promise<Puzzle | null> {
  const raw = await fetchLichessPuzzleJson('puzzle/daily');
  if (!raw) return null;
  const converted = convertRawLichessToPuzzle(raw);
  if (converted) {
    converted.title = `Bài tập Lichess của ngày • #${converted.lichessId}`;
    converted.stars = 3;
  }
  return converted;
}

export async function fetchLichessPuzzleBatch(options: {
  count: number;
  angle?: string;
  difficulty?: LichessDifficulty;
  existingIds?: Set<string>;
}): Promise<Puzzle[]> {
  const results: Puzzle[] = [];
  const seen = new Set<string>(options.existingIds ? Array.from(options.existingIds) : []);
  const defaultAngles: PracticeTopicId[] = [
    'fork',
    'pin',
    'capturingDefender',
    'skewer',
    'mateIn1',
    'mateIn2',
  ];

  const maxAttempts = options.count * 2 + 2;
  let attempts = 0;

  while (results.length < options.count && attempts < maxAttempts) {
    const chosenAngle =
      options.angle && options.angle !== 'mix'
        ? options.angle
        : defaultAngles[attempts % defaultAngles.length];
    attempts++;

    const pz = await fetchOneLichessPuzzle({
      angle: chosenAngle,
      difficulty: options.difficulty || 'easier',
    });

    if (pz && !seen.has(pz.id)) {
      seen.add(pz.id);
      results.push(pz);
    }
  }

  return results;
}

function hashDateSeed(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const DAILY_ROTATION_THEMES: {
  themeLabel: string;
  angle: string;
  difficulty: LichessDifficulty;
}[] = [
  { themeLabel: 'Đòn Tấn công đôi', angle: 'fork', difficulty: 'easier' },
  { themeLabel: 'Đòn Ghim quân', angle: 'pin', difficulty: 'easier' },
  { themeLabel: 'Tiêu diệt quân phòng thủ', angle: 'capturingDefender', difficulty: 'easier' },
  { themeLabel: 'Đòn Xiên quân', angle: 'skewer', difficulty: 'easier' },
  { themeLabel: 'Chiếu hết trong 1 nước', angle: 'mateIn1', difficulty: 'easier' },
  { themeLabel: 'Chiếu hết trong 2 nước', angle: 'mateIn2', difficulty: 'easiest' },
  { themeLabel: 'Kỹ thuật Cờ tàn', angle: 'endgame', difficulty: 'easier' },
  { themeLabel: 'Đòn Tấn công mở', angle: 'discoveredAttack', difficulty: 'easier' },
];

/**
 * Generate the 5 structured Daily Quests for `dateStr` (`YYYY-MM-DD`).
 * Rotates themes by calendar date, avoids previously used daily puzzle IDs,
 * and limits strictly to 5 quests/day (+4 completion bonus = 15 stars/day max).
 */
export async function fetchDailyQuestsForDate(
  dateStr: string,
  excludedHistoryIds: string[] = [],
  stepsPool: Puzzle[] = []
): Promise<DailyQuestSet> {
  const seed = hashDateSeed(dateStr);
  const rotatedSlots: typeof DAILY_ROTATION_THEMES = [];
  for (let k = 0; k < 4; k++) {
    const pickIdx = (seed + k * 3) % DAILY_ROTATION_THEMES.length;
    rotatedSlots.push(DAILY_ROTATION_THEMES[pickIdx]);
  }

  const blueprint: {
    questId: string;
    slotLabel: string;
    themeLabel: string;
    angle: 'daily' | string;
    difficulty: LichessDifficulty;
    starsReward: number;
  }[] = [
    {
      questId: `dq-${dateStr}-1`,
      slotLabel: 'Nhiệm vụ 1',
      themeLabel: `Bài tập Lichess ngày ${dateStr}`,
      angle: 'daily',
      difficulty: 'normal',
      starsReward: 3,
    },
    {
      questId: `dq-${dateStr}-2`,
      slotLabel: 'Nhiệm vụ 2',
      themeLabel: rotatedSlots[0].themeLabel,
      angle: rotatedSlots[0].angle,
      difficulty: rotatedSlots[0].difficulty,
      starsReward: 2,
    },
    {
      questId: `dq-${dateStr}-3`,
      slotLabel: 'Nhiệm vụ 3',
      themeLabel: rotatedSlots[1].themeLabel,
      angle: rotatedSlots[1].angle,
      difficulty: rotatedSlots[1].difficulty,
      starsReward: 2,
    },
    {
      questId: `dq-${dateStr}-4`,
      slotLabel: 'Nhiệm vụ 4',
      themeLabel: rotatedSlots[2].themeLabel,
      angle: rotatedSlots[2].angle,
      difficulty: rotatedSlots[2].difficulty,
      starsReward: 2,
    },
    {
      questId: `dq-${dateStr}-5`,
      slotLabel: 'Nhiệm vụ 5',
      themeLabel: rotatedSlots[3].themeLabel,
      angle: rotatedSlots[3].angle,
      difficulty: rotatedSlots[3].difficulty,
      starsReward: 2,
    },
  ];

  const quests: DailyQuestItem[] = [];
  const usedPuzzleIds = new Set<string>(excludedHistoryIds);

  for (let i = 0; i < blueprint.length; i++) {
    const spec = blueprint[i];
    let puzzle: Puzzle | null = null;

    if (spec.angle === 'daily') {
      const daily = await fetchLichessDailyPuzzle();
      if (daily && !usedPuzzleIds.has(daily.id)) {
        puzzle = daily;
      } else {
        puzzle = await fetchOneLichessPuzzle({
          angle: 'mateIn2',
          difficulty: 'normal',
        });
      }
    } else {
      for (let attempt = 0; attempt < 4; attempt++) {
        const candidate = await fetchOneLichessPuzzle({
          angle: spec.angle,
          difficulty: attempt < 2 ? spec.difficulty : 'normal',
        });
        if (candidate && !usedPuzzleIds.has(candidate.id)) {
          puzzle = candidate;
          break;
        }
      }
    }

    // Deterministic date-seeded fallback from Steps 506-puzzle pool or FALLBACK_PUZZLES if offline
    if (!puzzle) {
      const pool = stepsPool.length > 0 ? stepsPool : FALLBACK_PUZZLES;
      for (let offset = 0; offset < pool.length; offset++) {
        const candidate = pool[(seed + i * 37 + offset) % pool.length];
        if (!usedPuzzleIds.has(candidate.id)) {
          puzzle = { ...candidate };
          break;
        }
      }
      if (!puzzle) {
        puzzle = { ...FALLBACK_PUZZLES[(seed + i) % FALLBACK_PUZZLES.length] };
      }
    }

    usedPuzzleIds.add(puzzle.id);
    puzzle.stars = spec.starsReward;

    quests.push({
      questId: spec.questId,
      slotLabel: spec.slotLabel,
      themeLabel: spec.themeLabel,
      starsReward: spec.starsReward,
      puzzle,
    });
  }

  return {
    date: dateStr,
    quests,
    allCompletedBonusStars: 4,
  };
}
