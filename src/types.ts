export type TabId =
  | 'home'
  | 'daily'
  | 'openings'
  | 'advanced'
  | 'homework'
  | 'bear'
  | 'practice'
  | 'chat'
  | 'coach'
  | 'profile';

export type UserRole = 'student' | 'coach';

export type PracticeTopicId =
  | 'fork'
  | 'pin'
  | 'capturingDefender'
  | 'skewer'
  | 'mateIn1'
  | 'mateIn2';

export type ChessPlatform = 'lichess' | 'chesscom';

export interface PlatformRatings {
  rapid?: number;
  blitz?: number;
  puzzle?: number;
}

export interface VerifiedPlatformInfo {
  platform: ChessPlatform;
  username: string;
  normalizedId: string;
  profileUrl: string;
  avatarUrl?: string;
  title?: string;
  ratings: PlatformRatings;
  verifiedAt: string;
}

export interface RegisteredAccount {
  id: string;
  role?: UserRole;
  platform: ChessPlatform;
  platformUsername: string;
  profileUrl: string;
  platformAvatarUrl?: string;
  platformTitle?: string;
  ratings: PlatformRatings;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string;
  profile: KidProfile;
}

export interface Puzzle {
  id: string;
  title: string;
  fen: string;
  solutionMoves: string[];
  instruction: string;
  hint: string;
  stars: number;
  source?: 'lichess' | 'steps' | 'coach';
  lichessId?: string;
  lichessRating?: number;
  lichessThemes?: string[];
  topicAngle?: PracticeTopicId;
  stepsBook?: string;
  stepsChapter?: string;
  lastOpponentMove?: { from: string; to: string };
  createdAt?: string;
}

export interface DailyQuestItem {
  questId: string;
  slotLabel: string;
  themeLabel: string;
  starsReward: number;
  puzzle: Puzzle;
}

export interface DailyQuestSet {
  date: string; // YYYY-MM-DD
  quests: DailyQuestItem[];
  allCompletedBonusStars: number;
}

export type TournamentStatus = 'upcoming' | 'ongoing' | 'finished';

export interface TournamentInfo {
  id: string;
  title: string;
  dateText: string;
  location: string;
  format: string;
  status: TournamentStatus;
  registrationUrl?: string;
  description: string;
  updatedAt: string;
}

export interface HomeworkAttachmentMeta {
  fileId: string;
  fileName: string;
  fileSize: number;
  pdfUrl?: string;
  pdfPath?: string;
}

export type SolveMode = 'daily' | 'practice' | 'homework' | 'opening' | 'advanced';

export interface AdvancedPuzzle extends Puzzle {
  groupTitle?: string;
  lichessUrl?: string;
  explanation?: string;
}

export type AnnotationColorCode = 'G' | 'R' | 'Y' | 'B';

export interface OpeningArrow {
  from: string;
  to: string;
  color: AnnotationColorCode;
}

export interface OpeningHighlight {
  square: string;
  color: AnnotationColorCode;
}

export type MoveNag = '!' | '!!' | '!?' | '?!' | '?' | '??';

export interface OpeningMoveNode {
  id: string;
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  nag?: MoveNag;
  from: string;
  to: string;
  fen: string;
  comment: string;
  arrows: OpeningArrow[];
  highlights: OpeningHighlight[];
  /** children[0] is main line continuation; children[1..] are side variations */
  children: OpeningMoveNode[];
}

export interface OpeningChapter {
  id: string;
  title: string;
  subtitle?: string;
  /** Pinned chapter-wide summary / coach notes shown for the whole chapter */
  chapterNotes?: string;
  eco?: string;
  openingName?: string;
  chapterUrl?: string;
  orientation: 'white' | 'black';
  initialFen: string;
  /** Intro annotation shown at the starting position before move 1 */
  initialComment: string;
  initialArrows: OpeningArrow[];
  initialHighlights: OpeningHighlight[];
  rootMoves: OpeningMoveNode[];
  rawPgn: string;
}

export interface OpeningStudy {
  id: string;
  lichessStudyId?: string;
  lichessUrl?: string;
  title: string;
  description: string;
  side: 'white' | 'black' | 'both';
  chapters: OpeningChapter[];
  updatedAt: string;
}

export interface SolveHistoryEntry {
  id: number;
  accountId: string;
  puzzleId: string;
  puzzleTitle: string;
  mode: SolveMode;
  topic: string;
  starsEarned: number;
  solvedAt: string;
}

export interface ChatMessage {
  id: number;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  senderPlatform: ChessPlatform;
  senderUsername: string;
  content: string;
  createdAt: string;
}

export interface HomeworkAssignment {
  id: string;
  title: string;
  description: string;
  dueDate?: string;
  externalUrl?: string;
  pdfAttachment?: HomeworkAttachmentMeta;
  puzzles: Puzzle[];
  createdAt: string;
}

export type BearLevel = 'cub' | 'panda' | 'grizzly';

export interface KidProfile {
  name: string;
  totalStars: number;
  /** Solved puzzle IDs in Free Theme Practice */
  solvedPuzzleIds: string[];
  /** Solved puzzle IDs inside Coach Homework Assignments */
  completedHomeworkPuzzleIds: string[];
  /** Homework assignment IDs marked done (for PDF/link-only assignments or full sets) */
  completedHomeworkIds: string[];
  /** Completed Opening Chapter IDs (Drill mode) */
  completedOpeningChapterIds: string[];
  /** Solved Advanced Puzzle IDs (+10 Stars each) */
  solvedAdvancedPuzzleIds: string[];
  /** Map of date (YYYY-MM-DD) -> array of completed questIds (strictly max 5/day) */
  dailyCompletedByDate: Record<string, string[]>;
  /** Dates (YYYY-MM-DD) where the 5/5 full daily completion bonus was claimed */
  dailyBonusDates: string[];
  streakDays: number;
  lastActiveDate: string;
  soundEnabled: boolean;
  bearStats: {
    cubWins: number;
    cubGames: number;
    pandaWins: number;
    pandaGames: number;
    grizzlyWins: number;
    grizzlyGames: number;
  };
}
