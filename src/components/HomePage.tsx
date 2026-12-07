import React, { useMemo } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Cpu,
  Flame,
  Puzzle,
  Star,
  Trophy,
} from 'lucide-react';
import { LEADERBOARD_COMPETITORS } from '../data/mockData';
import { DailyQuestSet, KidProfile, RegisteredAccount, TabId } from '../types';

interface HomePageProps {
  currentAccount: RegisteredAccount;
  allAccounts: RegisteredAccount[];
  profile: KidProfile;
  dailyQuestSet: DailyQuestSet | null;
  onNavigate: (tab: TabId) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  currentAccount,
  allAccounts,
  profile,
  dailyQuestSet,
  onNavigate,
}) => {
  const todayStr = dailyQuestSet?.date || '';
  const completedTodayCount = todayStr
    ? (profile.dailyCompletedByDate[todayStr] || []).length
    : 0;
  const totalDailyQuests = dailyQuestSet?.quests.length || 5;

  const leaderboard = useMemo(() => {
    const realEntries = allAccounts.map((acc) => ({
      id: acc.id,
      name: acc.profile.name,
      handle: `${acc.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @${acc.platformUsername}`,
      stars: acc.profile.totalStars,
      isCurrent: acc.id === currentAccount.id,
    }));

    const merged = [
      ...realEntries,
      ...LEADERBOARD_COMPETITORS.map((c) => ({ ...c, isCurrent: false })),
    ];
    merged.sort((a, b) => b.stars - a.stars);
    return merged.slice(0, 6);
  }, [allAccounts, currentAccount.id]);

  return (
    <div className="space-y-8 pb-10">
      {/* HERO BANNER */}
      <section className="rounded-2xl bg-stone-900 text-white p-6 sm:p-10 border border-stone-800 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-block px-3 py-1 rounded-md bg-wood-500/20 border border-wood-400/30 text-wood-300 text-xs font-semibold">
              Cờ Vua HLV Phùng Đức Việt • Coach Fungdvie
            </span>

            <h1 className="text-2xl sm:text-4xl font-bold leading-tight text-white">
              Xin chào <span className="text-wood-300">{profile.name}</span>,
              <br />
              Sẵn sàng cho buổi luyện tập hôm nay?
            </h1>

            <p className="text-stone-300 text-sm sm:text-base max-w-xl leading-relaxed">
              Hoàn thành Nhiệm vụ hàng ngày để tích Sao đua Top Bảng Xếp Hạng, thực chiến 5 cấp độ cùng HLV Phùng Đức Việt và rèn chiến thuật tự chọn từ Lichess.org.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => onNavigate('daily')}
                className="btn-brown px-6 py-3 text-sm sm:text-base flex items-center gap-2"
              >
                <CalendarCheck className="w-4 h-4" />
                <span>Làm Nhiệm Vụ Hàng Ngày</span>
              </button>

              <button
                onClick={() => onNavigate('bear')}
                className="bg-white hover:bg-wood-50 text-stone-900 font-semibold rounded-xl px-5 py-3 text-sm sm:text-base flex items-center gap-2 transition-colors"
              >
                <Cpu className="w-4 h-4 text-wood-700" />
                <span>Chơi với Thầy Việt</span>
              </button>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-5">
            <div className="bg-white text-stone-900 rounded-xl p-5 border border-stone-200 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-wood-600 text-white flex items-center justify-center text-lg font-bold">
                    {(profile.name.trim()[0] || 'K').toUpperCase()}
                  </div>
                  <div>
                    <p className="text-xs font-medium text-stone-500">Hồ sơ kỳ thủ</p>
                    <h3 className="text-base font-bold text-stone-900">{profile.name}</h3>
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-wood-50 border border-wood-200 text-wood-700 px-2.5 py-1 rounded-lg font-semibold text-xs">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{profile.streakDays} ngày</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-lg bg-wood-50 border border-stone-200">
                  <div className="text-xs text-stone-500">Sao đua Top</div>
                  <div className="text-xl font-bold text-stone-900 mt-0.5 flex items-center gap-1">
                    <Star className="w-4 h-4 fill-wood-500 text-wood-500" />
                    <span>{profile.totalStars}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-wood-50 border border-stone-200">
                  <div className="text-xs text-stone-500">Nhiệm vụ hôm nay</div>
                  <div className="text-xl font-bold text-stone-900 mt-0.5">
                    {completedTodayCount}/{totalDailyQuests}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-stone-600">
                  <span>Tiến độ nhiệm vụ ngày</span>
                  <span>{Math.round((completedTodayCount / totalDailyQuests) * 100)}%</span>
                </div>
                <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-wood-500 rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.round((completedTodayCount / totalDailyQuests) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* THE 3 CORE PILLARS */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* 1. NHIỆM VỤ HÀNG NGÀY */}
        <button
          type="button"
          onClick={() => onNavigate('daily')}
          className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-stone-900 text-white flex items-center justify-center">
                <CalendarCheck className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-wood-100 text-wood-800 text-xs font-bold">
                + Cộng Sao Đua Top
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              1. Nhiệm Vụ Hàng Ngày
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Hoàn thành 5 thế cờ nhiệm vụ mỗi ngày từ Lichess để nhận tối đa 15 Sao/ngày và cạnh tranh thứ hạng trên Bảng Xếp Hạng.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-wood-700">
              Hôm nay: {completedTodayCount}/{totalDailyQuests} nhiệm vụ
            </span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Vào làm ngay</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 2. CHƠI VỚI THẦY VIỆT */}
        <button
          type="button"
          onClick={() => onNavigate('bear')}
          className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-wood-600 text-white flex items-center justify-center">
                <Cpu className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-stone-100 text-stone-600 text-xs font-semibold">
                Đấu tập thực chiến
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              2. Chơi Với Thầy Việt
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Thi đấu qua 5 cấp độ từ Việt ipad kid (Elo 400) tới HLV Phùng Đức Việt + Stockfish NNUE, kèm sách khai cuộc 150 ván thực chiến và phân tích sau trận.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-stone-500">5 cấp độ • Có phân tích ván cờ</span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Vào bàn đấu</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 3. LUYỆN TẬP CHỦ ĐỀ TỰ CHỌN */}
        <button
          type="button"
          onClick={() => onNavigate('practice')}
          className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-wood-100 text-stone-900 border border-wood-200 flex items-center justify-center">
                <Puzzle className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-stone-100 text-stone-600 text-xs font-semibold">
                Luyện tập tự do
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              3. Luyện Tập Chủ Đề Tự Chọn
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Chia rõ 6 dạng chiến thuật: Tấn công đôi, Ghim, Tiêu diệt quân phòng thủ, Xiên, Chiếu hết 1 nước và 2 nước — kết hợp Giáo trình Steps và Lichess.org.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-stone-500">
              Đã luyện: {profile.solvedPuzzleIds.length} bài
            </span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Chọn chủ đề</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      </section>

      {/* RANKED STAR LEADERBOARD */}
      <section className="card-clean p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-wood-600" />
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Bảng Xếp Hạng Đua Top Sao
              </h2>
              <p className="text-xs text-stone-500">
                Điểm Sao được tích lũy duy nhất từ việc hoàn thành Nhiệm vụ hàng ngày
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('daily')}
            className="btn-black text-xs flex items-center gap-1.5"
          >
            <span>Kiếm thêm Sao hôm nay</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {leaderboard.map((entry, idx) => (
            <div
              key={entry.id}
              className={`flex items-center justify-between p-3.5 rounded-xl border ${
                entry.isCurrent
                  ? 'bg-wood-50 border-wood-500'
                  : 'bg-white border-stone-200'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                    idx === 0
                      ? 'bg-stone-900 text-white'
                      : idx === 1
                      ? 'bg-wood-600 text-white'
                      : idx === 2
                      ? 'bg-wood-400 text-white'
                      : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  #{idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="font-bold text-stone-900 text-sm truncate">
                    {entry.name} {entry.isCurrent ? '• Bạn' : ''}
                  </p>
                  <p className="text-xs text-stone-500 truncate">{entry.handle}</p>
                </div>
              </div>

              <div className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-wood-50 border border-wood-200 font-bold text-xs text-stone-900 shrink-0">
                <Star className="w-3.5 h-3.5 fill-wood-500 text-wood-500" />
                <span>{entry.stars} Sao</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
