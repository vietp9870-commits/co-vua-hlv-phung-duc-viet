import { DailyQuestSet, KidProfile, Puzzle, RegisteredAccount } from '../types';

const STORAGE_KEYS = {
  FREE_PUZZLES: 'chessclub_fungdvie_free_puzzles_v3',
  DAILY_QUESTS: 'chessclub_fungdvie_daily_quests_v3',
  ACCOUNTS: 'chesskid_fungdvie_accounts_v1',
  CURRENT_ACCOUNT_ID: 'chesskid_fungdvie_current_account_v1',
};

export function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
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

export function normalizeStoredProfile(raw: Partial<KidProfile> | undefined, fallbackName: string): KidProfile {
  const merged: KidProfile = {
    ...DEFAULT_PROFILE,
    ...(raw || {}),
    name: sanitizeDisplayName(raw?.name, fallbackName),
    dailyCompletedByDate:
      raw?.dailyCompletedByDate && typeof raw.dailyCompletedByDate === 'object'
        ? raw.dailyCompletedByDate
        : {},
    dailyBonusDates: Array.isArray(raw?.dailyBonusDates) ? raw.dailyBonusDates : [],
    solvedPuzzleIds: Array.isArray(raw?.solvedPuzzleIds) ? raw.solvedPuzzleIds : [],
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

export function loadAccounts(): RegisteredAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    let mutated = false;
    const normalized = parsed.map((acc: RegisteredAccount) => {
      const cleanProfile = normalizeStoredProfile(acc.profile, acc.platformUsername);
      if (cleanProfile.name !== acc.profile?.name || !acc.profile?.dailyCompletedByDate) {
        mutated = true;
      }
      return {
        ...acc,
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
  localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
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
    if (parsed && parsed.date === todayStr && Array.isArray(parsed.quests) && parsed.quests.length > 0) {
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
