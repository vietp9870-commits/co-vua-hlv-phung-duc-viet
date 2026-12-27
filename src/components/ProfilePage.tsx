import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  ExternalLink,
  Flame,
  History,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { KidProfile, RegisteredAccount, SolveHistoryEntry } from '../types';
import { verifyChessPlatformAccount } from '../utils/chessPlatformAuth';
import { soundEngine } from '../utils/sound';
import { sanitizeDisplayName } from '../utils/storage';
import { fetchSolveHistoryForAccount } from '../utils/supabaseDb';

interface ProfilePageProps {
  account: RegisteredAccount;
  profile: KidProfile;
  todayStr: string;
  onUpdateProfile: (updated: KidProfile) => void;
  onSyncAccountInfo: (updatedAccount: RegisteredAccount) => void;
  onResetProgress: () => void;
  onLogout: () => void;
}

const MODE_LABELS: Record<string, string> = {
  daily: 'Nhiệm vụ ngày',
  practice: 'Luyện tập tự chọn',
  homework: 'Bài tập về nhà',
  opening: 'Học khai cuộc',
  advanced: 'Bài tập nâng cao',
};

function formatDateTimeVi(isoStr: string): string {
  try {
    const dt = new Date(isoStr);
    return dt.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoStr;
  }
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  account,
  profile,
  todayStr,
  onUpdateProfile,
  onSyncAccountInfo,
  onResetProgress,
  onLogout,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);
  const [savedToast, setSavedToast] = useState(false);
  const [syncingElo, setSyncingElo] = useState(false);
  const [syncToast, setSyncToast] = useState('');

  const [history, setHistory] = useState<SolveHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadingHistory(true);
    fetchSolveHistoryForAccount(account.id, 50)
      .then((rows) => {
        if (!cancelled) setHistory(rows);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [account.id, profile.totalStars, profile.solvedPuzzleIds.length]);

  const handleSaveBasicInfo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeDisplayName(nameInput, account.platformUsername);
    setNameInput(cleanName);
    onUpdateProfile({
      ...profile,
      name: cleanName,
    });
    soundEngine.playMove(profile.soundEnabled);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handleRefreshPlatformRatings = async () => {
    setSyncingElo(true);
    setSyncToast('');
    const res = await verifyChessPlatformAccount(account.platform, account.platformUsername);
    setSyncingElo(false);

    if (res.ok) {
      onSyncAccountInfo({
        ...account,
        ratings: res.info.ratings,
        platformAvatarUrl: res.info.avatarUrl || account.platformAvatarUrl,
        profileUrl: res.info.profileUrl,
      });
      soundEngine.playMove(profile.soundEnabled);
      setSyncToast('Đã đồng bộ hệ số Elo mới nhất lên CSDL.');
      setTimeout(() => setSyncToast(''), 2500);
    } else {
      setSyncToast('Chưa kết nối được máy chủ để đồng bộ Elo.');
    }
  };

  const totalAiWins =
    profile.bearStats.cubWins + profile.bearStats.pandaWins + profile.bearStats.grizzlyWins;
  const totalAiGames =
    profile.bearStats.cubGames + profile.bearStats.pandaGames + profile.bearStats.grizzlyGames;

  const totalDailyQuestsEver = Object.values(profile.dailyCompletedByDate).reduce(
    (sum, list) => sum + list.length,
    0
  );
  const completedTodayCount = Math.min(
    5,
    (profile.dailyCompletedByDate[todayStr] || []).length
  );

  return (
    <div className="space-y-6 pb-10">
      {/* LINKED ACCOUNT BAR */}
      <section className="rounded-2xl p-6 bg-stone-900 text-white border border-stone-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl bg-wood-600 text-white flex items-center justify-center text-2xl shrink-0">
              {account.platform === 'lichess' ? '♞' : '♟'}
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-wood-500/25 border border-wood-400/30 text-wood-200 text-xs font-medium mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  Liên kết {account.platform === 'lichess' ? 'Lichess.org' : 'Chess.com'} • Đã lưu trên Supabase
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-bold">@{account.platformUsername}</h2>
                <a
                  href={account.profileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-wood-300 hover:text-white underline inline-flex items-center gap-1"
                >
                  <span>Mở hồ sơ gốc</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="flex flex-wrap gap-4 mt-1.5 text-xs text-stone-300">
                <span>
                  Rapid: <strong className="text-white">{account.ratings.rapid ?? '—'}</strong>
                </span>
                <span>
                  Blitz: <strong className="text-white">{account.ratings.blitz ?? '—'}</strong>
                </span>
                <span>
                  Puzzle: <strong className="text-white">{account.ratings.puzzle ?? '—'}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
            <button
              type="button"
              disabled={syncingElo}
              onClick={() => {
                void handleRefreshPlatformRatings();
              }}
              className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingElo ? 'animate-spin' : ''}`} />
              <span>{syncingElo ? 'Đang đồng bộ...' : 'Đồng bộ Elo'}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-xl bg-wood-600 hover:bg-wood-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
        {syncToast && <p className="text-xs text-wood-300 mt-2">{syncToast}</p>}
      </section>

      {/* PLAYER PROFILE CARD */}
      <section className="card-clean p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-stone-900 text-white flex items-center justify-center text-2xl font-bold shrink-0">
              {(profile.name.trim()[0] || 'K').toUpperCase()}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-stone-900">{profile.name}</h1>
              <p className="text-xs text-stone-500 mt-0.5">
                {account.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @{account.platformUsername}
              </p>
              <div className="flex flex-wrap gap-2 mt-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-wood-50 border border-wood-200 text-stone-800 font-semibold text-xs">
                  <Star className="w-3.5 h-3.5 fill-wood-500 text-wood-500" />
                  {profile.totalStars} Sao xếp hạng
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-wood-50 border border-wood-200 text-wood-700 font-semibold text-xs">
                  <Flame className="w-3.5 h-3.5" />
                  {profile.streakDays} ngày liên tiếp
                </span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSaveBasicInfo}
            className="lg:col-span-7 flex flex-col sm:flex-row sm:items-end gap-3 bg-wood-50/50 p-5 rounded-xl border border-stone-200"
          >
            <div className="flex-1">
              <label className="block text-xs font-semibold text-stone-500 uppercase mb-1">
                Tên hiển thị trên Bảng xếp hạng
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={24}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none font-medium text-sm text-stone-900 bg-white"
              />
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {savedToast && (
                <span className="text-xs font-semibold text-wood-700">Đã lưu</span>
              )}
              <button type="submit" className="btn-brown text-xs flex items-center gap-1.5 py-2.5">
                <Check className="w-3.5 h-3.5" />
                <span>Cập nhật tên</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* STATS ACROSS SECTIONS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="card-clean p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900">
            Thống Kê Nhiệm Vụ & Luyện Tập
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-wood-50 border border-stone-200">
              <div className="text-xs text-stone-500">Nhiệm vụ hôm nay</div>
              <div className="text-xl font-bold text-stone-900 mt-1">
                {completedTodayCount}/5
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-wood-50 border border-stone-200">
              <div className="text-xs text-stone-500">Tổng nhiệm vụ</div>
              <div className="text-xl font-bold text-stone-900 mt-1">
                {totalDailyQuestsEver}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-wood-50 border border-stone-200">
              <div className="text-xs text-stone-500">Bài nâng cao (+10★)</div>
              <div className="text-xl font-bold text-wood-700 mt-1">
                {profile.solvedAdvancedPuzzleIds.length}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-wood-50 border border-stone-200">
              <div className="text-xs text-stone-500">Bài tập tự chọn</div>
              <div className="text-xl font-bold text-stone-900 mt-1">
                {profile.solvedPuzzleIds.length}
              </div>
            </div>
          </div>
        </section>

        <section className="card-clean p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Award className="w-5 h-5 text-wood-600" />
              <span>Thành Tích Đấu Với Thầy Việt</span>
            </h2>
            <span className="text-xs font-semibold text-wood-700">
              Thắng {totalAiWins}/{totalAiGames} ván
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="bg-wood-50 p-3 rounded-xl border border-stone-200">
              <div className="text-stone-500">Level 1–2</div>
              <div className="font-bold text-stone-900 mt-0.5 text-sm">
                {profile.bearStats.cubWins} thắng
              </div>
            </div>
            <div className="bg-wood-50 p-3 rounded-xl border border-stone-200">
              <div className="text-stone-500">Level 3–4</div>
              <div className="font-bold text-stone-900 mt-0.5 text-sm">
                {profile.bearStats.pandaWins} thắng
              </div>
            </div>
            <div className="bg-wood-50 p-3 rounded-xl border border-stone-200">
              <div className="text-stone-500">Level 5 (Max)</div>
              <div className="font-bold text-stone-900 mt-0.5 text-sm">
                {profile.bearStats.grizzlyWins} thắng
              </div>
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              onClick={() => {
                if (window.confirm('Bạn có chắc muốn đặt lại toàn bộ thống kê và điểm Sao?')) {
                  onResetProgress();
                }
              }}
              className="text-xs font-medium text-stone-400 hover:text-stone-800 flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Đặt lại tiến độ</span>
            </button>
          </div>
        </section>
      </div>

      {/* SOLVE HISTORY FROM SUPABASE (`public.solve_history`) */}
      <section className="card-clean p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-wood-700" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-stone-900">
                Lịch Sử Làm Bài ({history.length})
              </h2>
              <p className="text-xs text-stone-500">
                Lưu trực tuyến trên CSDL Supabase mỗi khi bạn giải đúng thế cờ
              </p>
            </div>
          </div>
        </div>

        {loadingHistory ? (
          <div className="py-10 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-wood-600" />
            <span>Đang tải lịch sử làm bài...</span>
          </div>
        ) : history.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-500">
            Chưa có lịch sử làm bài nào được ghi nhận. Hãy giải bài trong Nhiệm vụ hàng ngày hoặc Luyện tập tự chọn!
          </div>
        ) : (
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {history.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border border-stone-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        item.mode === 'daily'
                          ? 'bg-stone-900 text-white'
                          : item.mode === 'homework'
                          ? 'bg-wood-600 text-white'
                          : 'bg-wood-100 text-wood-800'
                      }`}
                    >
                      {MODE_LABELS[item.mode] || item.mode}
                    </span>
                    {item.topic && (
                      <span className="text-xs font-semibold text-wood-700">
                        {item.topic}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-stone-900 truncate">
                    {item.puzzleTitle}
                  </p>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                  {item.starsEarned > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-wood-50 border border-wood-200 text-xs font-bold text-stone-900">
                      <Star className="w-3.5 h-3.5 fill-wood-500 text-wood-500" />
                      <span>+{item.starsEarned} Sao</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{formatDateTimeVi(item.solvedAt)}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
