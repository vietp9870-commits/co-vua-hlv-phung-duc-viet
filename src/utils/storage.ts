import {
  AdvancedPuzzle,
  ChatMessage,
  DailyQuestSet,
  HomeworkAssignment,
  KidProfile,
  OpeningStudy,
  Puzzle,
  RegisteredAccount,
  TournamentInfo,
} from '../types';
import { hashPassword } from './chessPlatformAuth';
import { DEFAULT_OPENING_STUDIES } from './openingStudies';

export const COACH_ACCOUNT_ID = 'coach:hlv-phung-duc-viet';
const DEFAULT_COACH_PASS = 'phungviet816';

const STORAGE_KEYS = {
  FREE_PUZZLES: 'chessclub_fungdvie_free_puzzles_v3',
  DAILY_QUESTS: 'chessclub_fungdvie_daily_quests_v4',
  DAILY_HISTORY: 'chessclub_fungdvie_daily_history_v1',
  ACCOUNTS: 'chesskid_fungdvie_accounts_v1',
  CURRENT_ACCOUNT_ID: 'chesskid_fungdvie_current_account_v1',
  COACH_PASS_HASH: 'chessclub_fungdvie_coach_pass_v2',
  TOURNAMENTS: 'chessclub_fungdvie_tournaments_v1',
  HOMEWORKS: 'chessclub_fungdvie_homeworks_v1',
  OPENING_STUDIES: 'chessclub_fungdvie_opening_studies_v1',
  ADVANCED_PUZZLES: 'chessclub_fungdvie_advanced_puzzles_v1',
  CHAT_MESSAGES: 'chessclub_fungdvie_chat_messages_v1',
  CHAT_LAST_READ: 'chessclub_fungdvie_chat_last_read_v1',
};

export function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function getSecondsUntilNextMidnight(): number {
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(0, Math.floor((nextMidnight.getTime() - now.getTime()) / 1000));
}

function getYesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/** Strip legacy "Bé " prefix from any previously saved display name */
export function sanitizeDisplayName(rawName: string | undefined, fallback = 'Kỳ thủ'): string {
  if (!rawName) return fallback;
  const cleaned = rawName.replace(/^bé\s+/i, '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'kỳ thủ nhí') return fallback;
  return cleaned;
}

export const DEFAULT_PROFILE: KidProfile = {
  name: 'Kỳ thủ',
  totalStars: 0,
  solvedPuzzleIds: [],
  completedHomeworkPuzzleIds: [],
  completedHomeworkIds: [],
  completedOpeningChapterIds: [],
  solvedAdvancedPuzzleIds: [],
  dailyCompletedByDate: {},
  dailyBonusDates: [],
  streakDays: 1,
  lastActiveDate: getTodayStr(),
  soundEnabled: true,
  bearStats: {
    cubWins: 0,
    cubGames: 0,
    pandaWins: 0,
    pandaGames: 0,
    grizzlyWins: 0,
    grizzlyGames: 0,
  },
};

export function createInitialPlayerProfile(name: string): KidProfile {
  return {
    ...DEFAULT_PROFILE,
    name: sanitizeDisplayName(name),
    totalStars: 0,
    streakDays: 1,
    lastActiveDate: getTodayStr(),
  };
}

export function normalizeStoredProfile(
  raw: Partial<KidProfile> | undefined,
  fallbackName: string
): KidProfile {
  const rawDaily =
    raw?.dailyCompletedByDate && typeof raw.dailyCompletedByDate === 'object'
      ? raw.dailyCompletedByDate
      : {};

  // Strictly cap any date's completed quests at 5
  const cappedDaily: Record<string, string[]> = {};
  for (const [dateKey, list] of Object.entries(rawDaily)) {
    if (Array.isArray(list)) {
      cappedDaily[dateKey] = Array.from(new Set(list)).slice(0, 5);
    }
  }

  const merged: KidProfile = {
    ...DEFAULT_PROFILE,
    ...(raw || {}),
    name: sanitizeDisplayName(raw?.name, fallbackName),
    dailyCompletedByDate: cappedDaily,
    dailyBonusDates: Array.isArray(raw?.dailyBonusDates) ? raw.dailyBonusDates : [],
    solvedPuzzleIds: Array.isArray(raw?.solvedPuzzleIds) ? raw.solvedPuzzleIds : [],
    completedHomeworkPuzzleIds: Array.isArray(raw?.completedHomeworkPuzzleIds)
      ? raw.completedHomeworkPuzzleIds
      : [],
    completedHomeworkIds: Array.isArray(raw?.completedHomeworkIds)
      ? raw.completedHomeworkIds
      : [],
    completedOpeningChapterIds: Array.isArray(raw?.completedOpeningChapterIds)
      ? raw.completedOpeningChapterIds
      : [],
    solvedAdvancedPuzzleIds: Array.isArray(raw?.solvedAdvancedPuzzleIds)
      ? raw.solvedAdvancedPuzzleIds
      : [],
    bearStats: {
      ...DEFAULT_PROFILE.bearStats,
      ...(raw?.bearStats || {}),
    },
  };

  const today = getTodayStr();
  if (merged.lastActiveDate !== today) {
    if (merged.lastActiveDate === getYesterdayStr()) {
      merged.streakDays = (merged.streakDays || 1) + 1;
    } else if (!merged.lastActiveDate) {
      merged.streakDays = 1;
    }
    merged.lastActiveDate = today;
  }
  return merged;
}

export function loadCoachPasswordHash(): string {
  const stored = localStorage.getItem(STORAGE_KEYS.COACH_PASS_HASH);
  if (stored) return stored;
  return hashPassword(DEFAULT_COACH_PASS, COACH_ACCOUNT_ID);
}

export function verifyCoachPassword(plainPassword: string): boolean {
  return hashPassword(plainPassword, COACH_ACCOUNT_ID) === loadCoachPasswordHash();
}

export function saveCoachPassword(newPlainPassword: string): void {
  const nextHash = hashPassword(newPlainPassword, COACH_ACCOUNT_ID);
  localStorage.setItem(STORAGE_KEYS.COACH_PASS_HASH, nextHash);
}

export function buildCoachSessionAccount(): RegisteredAccount {
  const nowIso = new Date().toISOString();
  return {
    id: COACH_ACCOUNT_ID,
    role: 'coach',
    platform: 'lichess',
    platformUsername: 'Fungdvie',
    profileUrl: 'https://lichess.org/@/Fungdvie',
    platformTitle: 'AIM / HLV',
    ratings: {},
    passwordHash: loadCoachPasswordHash(),
    createdAt: nowIso,
    lastLoginAt: nowIso,
    profile: {
      ...DEFAULT_PROFILE,
      name: 'HLV Phùng Đức Việt',
    },
  };
}

export function loadAccounts(): RegisteredAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    let mutated = false;
    const normalized = parsed
      .filter((acc: RegisteredAccount) => acc && acc.id !== COACH_ACCOUNT_ID)
      .map((acc: RegisteredAccount) => {
        const cleanProfile = normalizeStoredProfile(acc.profile, acc.platformUsername);
        if (cleanProfile.name !== acc.profile?.name || !acc.profile?.dailyCompletedByDate) {
          mutated = true;
        }
        return {
          ...acc,
          role: acc.role || 'student',
          profile: cleanProfile,
        };
      });

    if (mutated) {
      localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(normalized));
    }
    return normalized;
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: RegisteredAccount[]) {
  const studentAccounts = accounts.filter((a) => a.id !== COACH_ACCOUNT_ID);
  localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(studentAccounts));
}

export function loadCurrentAccountId(): string | null {
  return localStorage.getItem(STORAGE_KEYS.CURRENT_ACCOUNT_ID);
}

export function saveCurrentAccountId(accountId: string | null) {
  if (accountId) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_ACCOUNT_ID, accountId);
  } else {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_ACCOUNT_ID);
  }
}

export function loadFreePuzzles(fallback: Puzzle[]): Puzzle[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FREE_PUZZLES);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function saveFreePuzzles(puzzles: Puzzle[]) {
  localStorage.setItem(STORAGE_KEYS.FREE_PUZZLES, JSON.stringify(puzzles));
}

export function loadCachedDailyQuestSet(todayStr: string): DailyQuestSet | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DAILY_QUESTS);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyQuestSet;
    if (
      parsed &&
      parsed.date === todayStr &&
      Array.isArray(parsed.quests) &&
      parsed.quests.length === 5
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedDailyQuestSet(questSet: DailyQuestSet) {
  localStorage.setItem(STORAGE_KEYS.DAILY_QUESTS, JSON.stringify(questSet));
}

export function loadUsedDailyPuzzleHistory(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DAILY_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUsedDailyPuzzleHistory(ids: string[]) {
  // Keep latest 400 daily puzzle IDs so puzzles never repeat across months
  const trimmed = Array.from(new Set(ids)).slice(-400);
  localStorage.setItem(STORAGE_KEYS.DAILY_HISTORY, JSON.stringify(trimmed));
}

const DEFAULT_TOURNAMENTS: TournamentInfo[] = [
  {
    id: 'tour-default-1',
    title: 'Giải Đấu Cờ Nhanh Cuối Tuần CLB HLV Phùng Đức Việt',
    dateText: 'Chủ nhật hàng tuần • 20:00',
    location: 'Trực tuyến trên Lichess.org',
    format: 'Cờ nhanh 10+5 • Hệ Thụy Sĩ 5 ván',
    status: 'upcoming',
    description:
      'Giải đấu rèn luyện tâm lý thi đấu và tích lũy kinh nghiệm thực chiến dành cho học viên lớp Cờ Vua HLV Phùng Đức Việt.',
    updatedAt: new Date().toISOString(),
  },
];

export function loadTournaments(): TournamentInfo[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TOURNAMENTS);
    if (!raw) return DEFAULT_TOURNAMENTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_TOURNAMENTS;
  } catch {
    return DEFAULT_TOURNAMENTS;
  }
}

export function saveTournaments(list: TournamentInfo[]) {
  localStorage.setItem(STORAGE_KEYS.TOURNAMENTS, JSON.stringify(list));
}

export function loadHomeworks(): HomeworkAssignment[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HOMEWORKS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHomeworks(list: HomeworkAssignment[]) {
  localStorage.setItem(STORAGE_KEYS.HOMEWORKS, JSON.stringify(list));
}

export function loadOpeningStudies(): OpeningStudy[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.OPENING_STUDIES);
    if (!raw) return DEFAULT_OPENING_STUDIES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_OPENING_STUDIES;
  } catch {
    return DEFAULT_OPENING_STUDIES;
  }
}

export function saveOpeningStudies(list: OpeningStudy[]) {
  try {
    localStorage.setItem(STORAGE_KEYS.OPENING_STUDIES, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function loadAdvancedPuzzles(): AdvancedPuzzle[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ADVANCED_PUZZLES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAdvancedPuzzles(list: AdvancedPuzzle[]) {
  try {
    localStorage.setItem(STORAGE_KEYS.ADVANCED_PUZZLES, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function loadCachedChatMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CHAT_MESSAGES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedChatMessages(list: ChatMessage[]) {
  try {
    localStorage.setItem(STORAGE_KEYS.CHAT_MESSAGES, JSON.stringify(list.slice(-120)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLastReadChatId(accountId: string): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CHAT_LAST_READ);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return Number(map?.[accountId] || 0);
  } catch {
    return 0;
  }
}

export function saveLastReadChatId(accountId: string, lastId: number) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CHAT_LAST_READ);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    map[accountId] = Math.max(Number(map[accountId] || 0), lastId);
    localStorage.setItem(STORAGE_KEYS.CHAT_LAST_READ, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}
