-- ============================================================================
-- Cờ Vua HLV Phùng Đức Việt — Supabase PostgreSQL Schema
-- ============================================================================

-- 1. ACCOUNTS (Thông tin tài khoản, tích Sao, giữ chuỗi chuyên cần)
create table if not exists public.accounts (
  id text primary key,
  role text not null default 'student',
  platform text not null,
  platform_username text not null,
  profile_url text not null,
  platform_avatar_url text,
  platform_title text,
  ratings jsonb not null default '{}'::jsonb,
  password_hash text not null,
  display_name text not null,
  total_stars integer not null default 0,
  streak_days integer not null default 1,
  last_active_date text not null,
  sound_enabled boolean not null default true,
  solved_puzzle_ids jsonb not null default '[]'::jsonb,
  completed_homework_puzzle_ids jsonb not null default '[]'::jsonb,
  completed_homework_ids jsonb not null default '[]'::jsonb,
  daily_completed_by_date jsonb not null default '{}'::jsonb,
  daily_bonus_dates jsonb not null default '[]'::jsonb,
  bear_stats jsonb not null default '{"cubWins":0,"cubGames":0,"pandaWins":0,"pandaGames":0,"grizzlyWins":0,"grizzlyGames":0}'::jsonb,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

create index if not exists idx_accounts_total_stars
  on public.accounts (total_stars desc);

-- 2. SOLVE HISTORY (Lịch sử làm bài chi tiết của từng kỳ thủ)
create table if not exists public.solve_history (
  id bigint generated always as identity primary key,
  account_id text not null references public.accounts(id) on delete cascade,
  puzzle_id text not null,
  puzzle_title text not null,
  mode text not null, -- 'daily' | 'practice' | 'homework'
  topic text not null default '',
  stars_earned integer not null default 0,
  solved_at timestamptz not null default now()
);

create index if not exists idx_solve_history_account_solved
  on public.solve_history (account_id, solved_at desc);

-- 3. DAILY QUEST SETS (Bộ 5 bài Nhiệm vụ hàng ngày đồng bộ theo ngày YYYY-MM-DD)
create table if not exists public.daily_quest_sets (
  date_str text primary key,
  quests jsonb not null,
  all_completed_bonus_stars integer not null default 4,
  created_at timestamptz not null default now()
);

-- 4. TOURNAMENTS (Thông tin Giải đấu do HLV cập nhật)
create table if not exists public.tournaments (
  id text primary key,
  title text not null,
  date_text text not null,
  location text not null,
  format text not null,
  status text not null default 'upcoming',
  registration_url text,
  description text not null default '',
  updated_at timestamptz not null default now()
);

-- Seed default tournament if table is empty
insert into public.tournaments (id, title, date_text, location, format, status, description)
select
  'tour-default-1',
  'Giải Đấu Cờ Nhanh Cuối Tuần CLB HLV Phùng Đức Việt',
  'Chủ nhật hàng tuần • 20:00',
  'Trực tuyến trên Lichess.org',
  'Cờ nhanh 10+5 • Hệ Thụy Sĩ 5 ván',
  'upcoming',
  'Giải đấu rèn luyện tâm lý thi đấu và tích lũy kinh nghiệm thực chiến dành cho học viên lớp Cờ Vua HLV Phùng Đức Việt.'
where not exists (select 1 from public.tournaments limit 1);

-- 5. HOMEWORKS (Bài tập về nhà do HLV giao: PDF trên Supabase Storage + Thế cờ)
create table if not exists public.homeworks (
  id text primary key,
  title text not null,
  description text not null default '',
  due_date text,
  external_url text,
  pdf_url text,
  pdf_path text,
  pdf_name text,
  pdf_size integer,
  puzzles jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 6. COACH SETTINGS (Lưu mã băm mật khẩu HLV đồng bộ toàn hệ thống)
create table if not exists public.coach_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- 7. CHAT MESSAGES (Phòng chat giao lưu giữa các thành viên & HLV theo thời gian thực)
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  sender_id text not null,
  sender_name text not null,
  sender_role text not null default 'student',
  sender_platform text not null default 'lichess',
  sender_username text not null default '',
  content text not null check (char_length(btrim(content)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_created_at
  on public.chat_messages (created_at desc);

create index if not exists idx_chat_messages_sender_id
  on public.chat_messages (sender_id);

grant select, insert, delete on public.chat_messages to anon, authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY & POLICIES
-- ============================================================================
alter table public.accounts enable row level security;
alter table public.solve_history enable row level security;
alter table public.daily_quest_sets enable row level security;
alter table public.tournaments enable row level security;
alter table public.homeworks enable row level security;
alter table public.coach_settings enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "accounts_all_access" on public.accounts;
create policy "accounts_all_access" on public.accounts
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "solve_history_all_access" on public.solve_history;
create policy "solve_history_all_access" on public.solve_history
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "daily_quest_sets_all_access" on public.daily_quest_sets;
create policy "daily_quest_sets_all_access" on public.daily_quest_sets
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "tournaments_all_access" on public.tournaments;
create policy "tournaments_all_access" on public.tournaments
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "homeworks_all_access" on public.homeworks;
create policy "homeworks_all_access" on public.homeworks
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "coach_settings_all_access" on public.coach_settings;
create policy "coach_settings_all_access" on public.coach_settings
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "chat_messages_all_access" on public.chat_messages;
create policy "chat_messages_all_access" on public.chat_messages
  for all to anon, authenticated using (true) with check (true);

-- ============================================================================
-- SUPABASE STORAGE BUCKET FOR HOMEWORK PDFS
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('homework-files', 'homework-files', true)
on conflict (id) do update set public = true;

drop policy if exists "homework_files_public_read" on storage.objects;
create policy "homework_files_public_read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'homework-files');

drop policy if exists "homework_files_public_write" on storage.objects;
create policy "homework_files_public_write" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'homework-files');

drop policy if exists "homework_files_public_delete" on storage.objects;
create policy "homework_files_public_delete" on storage.objects
  for delete to anon, authenticated using (bucket_id = 'homework-files');
