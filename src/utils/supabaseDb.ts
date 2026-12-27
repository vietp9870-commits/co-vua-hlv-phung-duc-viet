import {
  AdvancedPuzzle,
  ChatMessage,
  ChessPlatform,
  DailyQuestSet,
  HomeworkAssignment,
  OpeningStudy,
  PlatformRatings,
  RegisteredAccount,
  SolveHistoryEntry,
  SolveMode,
  TournamentInfo,
  TournamentStatus,
  UserRole,
} from '../types';
import { getSupabaseClient } from '../lib/supabase';
import { hashPassword } from './chessPlatformAuth';
import {
  COACH_ACCOUNT_ID,
  DEFAULT_PROFILE,
  getTodayStr,
  loadCoachPasswordHash,
  normalizeStoredProfile,
  saveCoachPassword,
} from './storage';

interface DbAccountRow {
  id: string;
  role: string;
  platform: string;
  platform_username: string;
  profile_url: string;
  platform_avatar_url: string | null;
  platform_title: string | null;
  ratings: PlatformRatings | null;
  password_hash: string;
  display_name: string;
  total_stars: number;
  streak_days: number;
  last_active_date: string;
  sound_enabled: boolean;
  solved_puzzle_ids: string[] | null;
  completed_homework_puzzle_ids: string[] | null;
  completed_homework_ids: string[] | null;
  daily_completed_by_date: Record<string, string[]> | null;
  daily_bonus_dates: string[] | null;
  bear_stats:
    | (RegisteredAccount['profile']['bearStats'] & {
        completedOpeningChapterIds?: string[];
        solvedAdvancedPuzzleIds?: string[];
      })
    | null;
  created_at: string;
  last_login_at: string;
}

function getYesterdayDateStr(fromDateStr = getTodayStr()): string {
  const [y, m, d] = fromDateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function computeUpdatedStreak(
  prevStreak: number,
  prevActiveDate: string,
  todayStr = getTodayStr()
): { streakDays: number; lastActiveDate: string } {
  if (!prevActiveDate) {
    return { streakDays: 1, lastActiveDate: todayStr };
  }
  if (prevActiveDate === todayStr) {
    return { streakDays: Math.max(1, prevStreak || 1), lastActiveDate: todayStr };
  }
  if (prevActiveDate === getYesterdayDateStr(todayStr)) {
    return { streakDays: Math.max(1, prevStreak || 1) + 1, lastActiveDate: todayStr };
  }
  // Missed 1+ days -> reset streak back to 1 on today's activity
  return { streakDays: 1, lastActiveDate: todayStr };
}

function rowToAccount(row: DbAccountRow): RegisteredAccount {
  const normalizedProfile = normalizeStoredProfile(
    {
      name: row.display_name,
      totalStars: row.total_stars ?? 0,
      streakDays: row.streak_days ?? 1,
      lastActiveDate: row.last_active_date || getTodayStr(),
      soundEnabled: row.sound_enabled ?? true,
      solvedPuzzleIds: Array.isArray(row.solved_puzzle_ids) ? row.solved_puzzle_ids : [],
      completedHomeworkPuzzleIds: Array.isArray(row.completed_homework_puzzle_ids)
        ? row.completed_homework_puzzle_ids
        : [],
      completedHomeworkIds: Array.isArray(row.completed_homework_ids)
        ? row.completed_homework_ids
        : [],
      completedOpeningChapterIds: Array.isArray(row.bear_stats?.completedOpeningChapterIds)
        ? row.bear_stats.completedOpeningChapterIds
        : [],
      solvedAdvancedPuzzleIds: Array.isArray(row.bear_stats?.solvedAdvancedPuzzleIds)
        ? row.bear_stats.solvedAdvancedPuzzleIds
        : [],
      dailyCompletedByDate:
        row.daily_completed_by_date && typeof row.daily_completed_by_date === 'object'
          ? row.daily_completed_by_date
          : {},
      dailyBonusDates: Array.isArray(row.daily_bonus_dates) ? row.daily_bonus_dates : [],
      bearStats: {
        cubWins: row.bear_stats?.cubWins ?? DEFAULT_PROFILE.bearStats.cubWins,
        cubGames: row.bear_stats?.cubGames ?? DEFAULT_PROFILE.bearStats.cubGames,
        pandaWins: row.bear_stats?.pandaWins ?? DEFAULT_PROFILE.bearStats.pandaWins,
        pandaGames: row.bear_stats?.pandaGames ?? DEFAULT_PROFILE.bearStats.pandaGames,
        grizzlyWins: row.bear_stats?.grizzlyWins ?? DEFAULT_PROFILE.bearStats.grizzlyWins,
        grizzlyGames: row.bear_stats?.grizzlyGames ?? DEFAULT_PROFILE.bearStats.grizzlyGames,
      },
    },
    row.platform_username
  );

  return {
    id: row.id,
    role: (row.role as UserRole) || 'student',
    platform: row.platform as ChessPlatform,
    platformUsername: row.platform_username,
    profileUrl: row.profile_url,
    platformAvatarUrl: row.platform_avatar_url || undefined,
    platformTitle: row.platform_title || undefined,
    ratings: row.ratings || {},
    passwordHash: row.password_hash,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    profile: normalizedProfile,
  };
}

function accountToRow(acc: RegisteredAccount): DbAccountRow {
  return {
    id: acc.id,
    role: acc.role || 'student',
    platform: acc.platform,
    platform_username: acc.platformUsername,
    profile_url: acc.profileUrl,
    platform_avatar_url: acc.platformAvatarUrl || null,
    platform_title: acc.platformTitle || null,
    ratings: acc.ratings || {},
    password_hash: acc.passwordHash,
    display_name: acc.profile.name,
    total_stars: acc.profile.totalStars,
    streak_days: acc.profile.streakDays,
    last_active_date: acc.profile.lastActiveDate || getTodayStr(),
    sound_enabled: acc.profile.soundEnabled,
    solved_puzzle_ids: acc.profile.solvedPuzzleIds,
    completed_homework_puzzle_ids: acc.profile.completedHomeworkPuzzleIds,
    completed_homework_ids: acc.profile.completedHomeworkIds,
    daily_completed_by_date: acc.profile.dailyCompletedByDate,
    daily_bonus_dates: acc.profile.dailyBonusDates,
    bear_stats: {
      ...acc.profile.bearStats,
      completedOpeningChapterIds: acc.profile.completedOpeningChapterIds,
      solvedAdvancedPuzzleIds: acc.profile.solvedAdvancedPuzzleIds,
    },
    created_at: acc.createdAt,
    last_login_at: acc.lastLoginAt,
  };
}

// ============================================================================
// 1. ACCOUNTS & AUTHENTICATION (REGISTER, LOGIN, SYNC, DELETE)
// ============================================================================

export async function fetchAllAccountsFromDb(): Promise<RegisteredAccount[] | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('accounts')
    .select('*')
    .order('total_stars', { ascending: false });

  if (error || !data) return null;
  return (data as DbAccountRow[]).map(rowToAccount);
}

export async function findAccountByIdFromDb(id: string): Promise<RegisteredAccount | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('accounts')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error || !data) return null;
  return rowToAccount(data as DbAccountRow);
}

export async function upsertAccountInDb(acc: RegisteredAccount): Promise<boolean> {
  if (acc.id === COACH_ACCOUNT_ID) return true;
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb
    .from('accounts')
    .upsert(accountToRow(acc), { onConflict: 'id' });

  return !error;
}

export async function updateAccountDisplayNameInDb(
  accountId: string,
  newDisplayName: string
): Promise<boolean> {
  if (!accountId || accountId === COACH_ACCOUNT_ID) return false;
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb
    .from('accounts')
    .update({ display_name: newDisplayName })
    .eq('id', accountId);

  return !error;
}

export async function deleteAccountFromDb(accountId: string): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb.from('accounts').delete().eq('id', accountId);
  return !error;
}

// ============================================================================
// 2. COACH PASSWORD IN SUPABASE (`public.coach_settings`)
// ============================================================================

const COACH_PASS_KEY = 'coach_password_hash_v2';

export async function verifyCoachPasswordOnline(plainPassword: string): Promise<boolean> {
  const candidateHash = hashPassword(plainPassword, COACH_ACCOUNT_ID);
  const sb = getSupabaseClient();
  if (!sb) {
    return candidateHash === loadCoachPasswordHash();
  }

  const { data, error } = await sb
    .from('coach_settings')
    .select('value')
    .eq('key', COACH_PASS_KEY)
    .maybeSingle();

  if (!error && data?.value) {
    return candidateHash === data.value;
  }

  // First time: seed default coach password hash into Supabase
  const defaultHash = loadCoachPasswordHash();
  await sb.from('coach_settings').upsert(
    {
      key: COACH_PASS_KEY,
      value: defaultHash,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  return candidateHash === defaultHash;
}

export async function updateCoachPasswordOnline(newPlainPassword: string): Promise<boolean> {
  saveCoachPassword(newPlainPassword);
  const nextHash = hashPassword(newPlainPassword, COACH_ACCOUNT_ID);
  const sb = getSupabaseClient();
  if (!sb) return true;

  const { error } = await sb.from('coach_settings').upsert(
    {
      key: COACH_PASS_KEY,
      value: nextHash,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  return !error;
}

// ============================================================================
// 3. SOLVE HISTORY (`public.solve_history`)
// ============================================================================

export async function recordSolveHistoryInDb(params: {
  accountId: string;
  puzzleId: string;
  puzzleTitle: string;
  mode: SolveMode;
  topic: string;
  starsEarned: number;
}): Promise<void> {
  if (!params.accountId || params.accountId === COACH_ACCOUNT_ID) return;
  const sb = getSupabaseClient();
  if (!sb) return;

  await sb.from('solve_history').insert({
    account_id: params.accountId,
    puzzle_id: params.puzzleId,
    puzzle_title: params.puzzleTitle,
    mode: params.mode,
    topic: params.topic,
    stars_earned: params.starsEarned,
  });
}

export async function fetchSolveHistoryForAccount(
  accountId: string,
  limit = 40
): Promise<SolveHistoryEntry[]> {
  const sb = getSupabaseClient();
  if (!sb || !accountId || accountId === COACH_ACCOUNT_ID) return [];

  const { data, error } = await sb
    .from('solve_history')
    .select('*')
    .eq('account_id', accountId)
    .order('solved_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return data.map((r: Record<string, unknown>) => ({
    id: Number(r.id),
    accountId: String(r.account_id),
    puzzleId: String(r.puzzle_id),
    puzzleTitle: String(r.puzzle_title),
    mode: (r.mode as SolveMode) || 'practice',
    topic: String(r.topic || ''),
    starsEarned: Number(r.stars_earned || 0),
    solvedAt: String(r.solved_at),
  }));
}

// ============================================================================
// 4. SHARED DAILY QUEST SETS (`public.daily_quest_sets`)
// ============================================================================

export async function fetchDailyQuestSetFromDb(dateStr: string): Promise<DailyQuestSet | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('daily_quest_sets')
    .select('*')
    .eq('date_str', dateStr)
    .maybeSingle();

  if (error || !data || !Array.isArray(data.quests) || data.quests.length !== 5) {
    return null;
  }

  return {
    date: String(data.date_str),
    quests: data.quests,
    allCompletedBonusStars: Number(data.all_completed_bonus_stars ?? 4),
  };
}

export async function fetchRecentDailyPuzzleIdsFromDb(limitDays = 40): Promise<string[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];

  const { data, error } = await sb
    .from('daily_quest_sets')
    .select('quests')
    .order('date_str', { ascending: false })
    .limit(limitDays);

  if (error || !data) return [];

  const ids: string[] = [];
  for (const row of data) {
    if (Array.isArray(row.quests)) {
      for (const q of row.quests) {
        if (q?.puzzle?.id) ids.push(String(q.puzzle.id));
      }
    }
  }
  return ids;
}

export async function saveDailyQuestSetToDb(set: DailyQuestSet): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;

  await sb.from('daily_quest_sets').upsert(
    {
      date_str: set.date,
      quests: set.quests,
      all_completed_bonus_stars: set.allCompletedBonusStars,
    },
    { onConflict: 'date_str' }
  );
}

// ============================================================================
// 5. TOURNAMENTS (`public.tournaments`)
// ============================================================================

export async function fetchTournamentsFromDb(): Promise<TournamentInfo[] | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('tournaments')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error || !data) return null;

  return data.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    title: String(r.title),
    dateText: String(r.date_text),
    location: String(r.location),
    format: String(r.format),
    status: (r.status as TournamentStatus) || 'upcoming',
    registrationUrl: r.registration_url ? String(r.registration_url) : undefined,
    description: String(r.description || ''),
    updatedAt: String(r.updated_at),
  }));
}

export async function upsertTournamentInDb(t: TournamentInfo): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb.from('tournaments').upsert(
    {
      id: t.id,
      title: t.title,
      date_text: t.dateText,
      location: t.location,
      format: t.format,
      status: t.status,
      registration_url: t.registrationUrl || null,
      description: t.description || '',
      updated_at: t.updatedAt,
    },
    { onConflict: 'id' }
  );
  return !error;
}

export async function deleteTournamentFromDb(id: string): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb.from('tournaments').delete().eq('id', id);
  return !error;
}

// ============================================================================
// 6. HOMEWORKS & SUPABASE STORAGE PDF UPLOAD (`public.homeworks` + `homework-files`)
// ============================================================================

export async function uploadHomeworkPdfToSupabase(file: File): Promise<{
  pdfUrl: string;
  pdfPath: string;
} | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `assignments/${Date.now()}-${safeName}`;

  const { error } = await sb.storage.from('homework-files').upload(storagePath, file, {
    contentType: 'application/pdf',
    upsert: false,
  });

  if (error) return null;

  const { data } = sb.storage.from('homework-files').getPublicUrl(storagePath);
  return {
    pdfUrl: data.publicUrl,
    pdfPath: storagePath,
  };
}

export async function fetchHomeworksFromDb(): Promise<HomeworkAssignment[] | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('homeworks')
    .select('*')
    .order('created_at', { ascending: false });

  if (error || !data) return null;

  return data.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    title: String(r.title),
    description: String(r.description || ''),
    dueDate: r.due_date ? String(r.due_date) : undefined,
    externalUrl: r.external_url ? String(r.external_url) : undefined,
    pdfAttachment:
      r.pdf_url || r.pdf_name
        ? {
            fileId: String(r.pdf_path || r.id),
            fileName: String(r.pdf_name || 'Bai-tap.pdf'),
            fileSize: Number(r.pdf_size || 0),
            pdfUrl: r.pdf_url ? String(r.pdf_url) : undefined,
            pdfPath: r.pdf_path ? String(r.pdf_path) : undefined,
          }
        : undefined,
    puzzles: Array.isArray(r.puzzles) ? r.puzzles : [],
    createdAt: String(r.created_at),
  }));
}

export async function insertHomeworkInDb(hw: HomeworkAssignment): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb.from('homeworks').upsert(
    {
      id: hw.id,
      title: hw.title,
      description: hw.description,
      due_date: hw.dueDate || null,
      external_url: hw.externalUrl || null,
      pdf_url: hw.pdfAttachment?.pdfUrl || null,
      pdf_path: hw.pdfAttachment?.pdfPath || null,
      pdf_name: hw.pdfAttachment?.fileName || null,
      pdf_size: hw.pdfAttachment?.fileSize || null,
      puzzles: hw.puzzles,
      created_at: hw.createdAt,
    },
    { onConflict: 'id' }
  );
  return !error;
}

export async function deleteHomeworkFromDb(hw: HomeworkAssignment): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  if (hw.pdfAttachment?.pdfPath) {
    await sb.storage.from('homework-files').remove([hw.pdfAttachment.pdfPath]);
  }
  const { error } = await sb.from('homeworks').delete().eq('id', hw.id);
  return !error;
}

// ============================================================================
// 7. REAL-TIME CLUB CHAT (`public.chat_messages`)
// ============================================================================

function rowToChatMessage(r: Record<string, unknown>): ChatMessage {
  return {
    id: Number(r.id),
    senderId: String(r.sender_id || ''),
    senderName: String(r.sender_name || 'Kỳ thủ'),
    senderRole: (r.sender_role as UserRole) === 'coach' ? 'coach' : 'student',
    senderPlatform: (r.sender_platform as ChessPlatform) === 'chesscom' ? 'chesscom' : 'lichess',
    senderUsername: String(r.sender_username || ''),
    content: String(r.content || ''),
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

export async function fetchChatMessagesFromDb(limit = 120): Promise<ChatMessage[] | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('chat_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error || !data) return null;
  return (data as Record<string, unknown>[]).map(rowToChatMessage).reverse();
}

export async function sendChatMessageInDb(params: {
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderPlatform: ChessPlatform;
  senderUsername: string;
  content: string;
}): Promise<ChatMessage | null> {
  const trimmed = params.content.trim().slice(0, 500);
  if (!trimmed) return null;
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('chat_messages')
    .insert({
      sender_id: params.senderId,
      sender_name: params.senderName,
      sender_role: params.senderRole,
      sender_platform: params.senderPlatform,
      sender_username: params.senderUsername,
      content: trimmed,
    })
    .select('*')
    .single();

  if (error || !data) return null;
  return rowToChatMessage(data as Record<string, unknown>);
}

export async function deleteChatMessageFromDb(messageId: number): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb.from('chat_messages').delete().eq('id', messageId);
  return !error;
}

export function subscribeToChatMessages(callbacks: {
  onInsert: (msg: ChatMessage) => void;
  onDelete: (id: number) => void;
}): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};

  const channel = sb
    .channel('club-chat-messages-live')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          callbacks.onInsert(rowToChatMessage(payload.new as Record<string, unknown>));
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'chat_messages' },
      (payload) => {
        const oldRow = payload.old as Record<string, unknown> | undefined;
        if (oldRow && oldRow.id !== undefined) {
          callbacks.onDelete(Number(oldRow.id));
        }
      }
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel);
  };
}

// ============================================================================
// 8. OPENING STUDIES (`public.coach_settings` key = 'opening_studies_v1')
// ============================================================================

const OPENING_STUDIES_KEY = 'opening_studies_v1';

export async function fetchOpeningStudiesFromDb(): Promise<OpeningStudy[] | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('coach_settings')
    .select('value')
    .eq('key', OPENING_STUDIES_KEY)
    .maybeSingle();

  if (error || !data?.value) return null;

  try {
    const parsed = JSON.parse(String(data.value));
    return Array.isArray(parsed) ? (parsed as OpeningStudy[]) : null;
  } catch {
    return null;
  }
}

export async function saveOpeningStudiesToDb(studies: OpeningStudy[]): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb.from('coach_settings').upsert(
    {
      key: OPENING_STUDIES_KEY,
      value: JSON.stringify(studies),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );

  return !error;
}

// ============================================================================
// 9. ADVANCED PUZZLES (+10 STARS, `public.coach_settings` key = 'advanced_puzzles_v1')
// ============================================================================

const ADVANCED_PUZZLES_KEY = 'advanced_puzzles_v1';

export async function fetchAdvancedPuzzlesFromDb(): Promise<AdvancedPuzzle[] | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const { data, error } = await sb
    .from('coach_settings')
    .select('value')
    .eq('key', ADVANCED_PUZZLES_KEY)
    .maybeSingle();

  if (error || !data?.value) return null;

  try {
    const parsed = JSON.parse(String(data.value));
    return Array.isArray(parsed) ? (parsed as AdvancedPuzzle[]) : null;
  } catch {
    return null;
  }
}

export async function saveAdvancedPuzzlesToDb(
  puzzles: AdvancedPuzzle[]
): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;

  const { error } = await sb.from('coach_settings').upsert(
    {
      key: ADVANCED_PUZZLES_KEY,
      value: JSON.stringify(puzzles),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );

  return !error;
}
