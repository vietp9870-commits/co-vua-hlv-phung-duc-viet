import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Compass,
  Cpu,
  Crown,
  ExternalLink,
  Flame,
  MessageSquare,
  Puzzle,
  ShieldCheck,
  Star,
  Trophy,
} from 'lucide-react';
import {
  AdvancedPuzzle,
  DailyQuestSet,
  HomeworkAssignment,
  KidProfile,
  OpeningStudy,
  RegisteredAccount,
  TabId,
  TournamentInfo,
} from '../types';

interface HomePageProps {
  currentAccount: RegisteredAccount;
  allAccounts: RegisteredAccount[];
  profile: KidProfile;
  dailyQuestSet: DailyQuestSet | null;
  tournaments: TournamentInfo[];
  homeworks: HomeworkAssignment[];
  openingStudies: OpeningStudy[];
  advancedPuzzles: AdvancedPuzzle[];
  onNavigate: (tab: TabId) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  currentAccount,
  allAccounts,
  profile,
  dailyQuestSet,
  tournaments,
  homeworks,
  openingStudies,
  advancedPuzzles,
  onNavigate,
}) => {
  const isCoach = currentAccount.role === 'coach';
  const todayStr = dailyQuestSet?.date || '';
  const completedTodayCount = todayStr
    ? Math.min(5, (profile.dailyCompletedByDate[todayStr] || []).length)
    : 0;
  const totalDailyQuests = 5;

  const leaderboard = useMemo(() => {
    const realEntries = allAccounts
      .filter((acc) => acc.role !== 'coach')
      .map((acc) => ({
        id: acc.id,
        name: acc.profile.name,
        handle: `${acc.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @${acc.platformUsername}`,
        stars: acc.profile.totalStars,
        isCurrent: acc.id === currentAccount.id,
      }));

    realEntries.sort((a, b) => b.stars - a.stars);
    return realEntries.slice(0, 10);
  }, [allAccounts, currentAccount.id]);

  return (
    <div className="space-y-8 pb-10">
      {/* HERO BANNER */}
      <section className="rounded-2xl bg-stone-900 text-white p-6 sm:p-10 border border-stone-800 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="inline-block px-3 py-1 rounded-md bg-wood-500/20 border border-wood-400/30 text-wood-300 text-xs font-semibold">
              Chess with Coach Viet • HLV Phùng Đức Việt
            </span>

            <h1 className="text-2xl sm:text-4xl font-bold leading-tight text-white">
              Xin chào <span className="text-wood-300">{profile.name}</span>,
              <br />
              Sẵn sàng cho buổi luyện tập hôm nay?
            </h1>

            <p className="text-stone-300 text-sm sm:text-base max-w-xl leading-relaxed">
              Hoàn thành đúng 5 Nhiệm vụ hàng ngày để tích Sao đua Top, cập nhật thông tin Giải đấu & Bài tập về nhà từ HLV Phùng Đức Việt.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isCoach ? (
                <button
                  onClick={() => onNavigate('coach')}
                  className="btn-brown px-6 py-3 text-sm sm:text-base flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Mở Bảng Quản Trị HLV</span>
                </button>
              ) : (
                <button
                  onClick={() => onNavigate('daily')}
                  className="btn-brown px-6 py-3 text-sm sm:text-base flex items-center gap-2"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>Làm Nhiệm Vụ Hàng Ngày ({completedTodayCount}/5)</span>
                </button>
              )}

              <button
                onClick={() => onNavigate('advanced')}
                className="bg-wood-600 hover:bg-wood-700 text-white font-semibold rounded-xl px-5 py-3 text-sm sm:text-base flex items-center gap-2 transition-colors"
              >
                <Crown className="w-4 h-4 text-wood-100" />
                <span>Bài tập nâng cao (+10★)</span>
              </button>

              <button
                onClick={() => onNavigate('openings')}
                className="bg-white hover:bg-wood-50 text-stone-900 font-semibold rounded-xl px-5 py-3 text-sm sm:text-base flex items-center gap-2 transition-colors"
              >
                <Compass className="w-4 h-4 text-wood-700" />
                <span>Học khai cuộc ({openingStudies.length})</span>
              </button>

              <button
                onClick={() => onNavigate('homework')}
                className="bg-stone-800 hover:bg-stone-700 text-white border border-stone-700 font-semibold rounded-xl px-5 py-3 text-sm sm:text-base flex items-center gap-2 transition-colors"
              >
                <BookOpen className="w-4 h-4 text-wood-300" />
                <span>Bài tập về nhà ({homeworks.length})</span>
              </button>

              <button
                onClick={() => onNavigate('chat')}
                className="bg-stone-800 hover:bg-stone-700 text-white border border-stone-700 font-semibold rounded-xl px-5 py-3 text-sm sm:text-base flex items-center gap-2 transition-colors"
              >
                <MessageSquare className="w-4 h-4 text-wood-300" />
                <span>Phòng Chat CLB</span>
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
                    <p className="text-xs font-medium text-stone-500">
                      {isCoach ? 'Tài khoản Quản trị' : 'Hồ sơ kỳ thủ'}
                    </p>
                    <h3 className="text-base font-bold text-stone-900">{profile.name}</h3>
                  </div>
                </div>
                {!isCoach && (
                  <div className="flex items-center gap-1 bg-wood-50 border border-wood-200 text-wood-700 px-2.5 py-1 rounded-lg font-semibold text-xs">
                    <Flame className="w-3.5 h-3.5" />
                    <span>{profile.streakDays} ngày</span>
                  </div>
                )}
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
                  <span>Giới hạn 5 bài nhiệm vụ / ngày</span>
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

      {/* THE CORE PILLARS */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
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
                5 bài / ngày
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              1. Nhiệm Vụ Hàng Ngày
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Đổi mới mỗi ngày, chỉ giải đúng 5 bài/ngày để cộng tối đa 15 Sao đua Top Bảng Xếp Hạng.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-wood-700">
              Hôm nay: {completedTodayCount}/5 bài
            </span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Vào làm</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 2. BÀI TẬP VỀ NHÀ */}
        <button
          type="button"
          onClick={() => onNavigate('homework')}
          className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-wood-600 text-white flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-wood-50 border border-wood-200 text-wood-800 text-xs font-semibold">
                HLV giao bài
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              2. Bài Tập Về Nhà
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Phiếu bài tập PDF và các thế cờ chuyên đề do HLV Phùng Đức Việt trực tiếp đăng tải cho lớp.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-stone-500">Hiện có: {homeworks.length} đợt bài</span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Xem bài tập</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 3. CHƠI VỚI THẦY VIỆT */}
        <button
          type="button"
          onClick={() => onNavigate('bear')}
          className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-stone-800 text-white flex items-center justify-center">
                <Cpu className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-stone-100 text-stone-600 text-xs font-semibold">
                5 cấp độ
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              3. Chơi Với Thầy Việt
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Đấu tập thực chiến 5 cấp độ từ Elo 400 tới HLV Phùng Đức Việt + Stockfish NNUE kèm phân tích ván cờ.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-stone-500">0 Sao • Thực chiến</span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Vào bàn đấu</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 4. LUYỆN TẬP CHỦ ĐỀ TỰ CHỌN */}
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
              <span className="px-2.5 py-0.5 rounded-md bg-wood-100 text-wood-800 text-xs font-bold">
                +1 Sao / bài
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              4. Luyện Tập Tự Chọn
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Tấn công đôi, Ghim, Tiêu diệt quân phòng thủ, Xiên, Chiếu hết 1 & 2 nước kèm biên bản nước đi.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-wood-700">
              Đã luyện: {profile.solvedPuzzleIds.length} bài (+{profile.solvedPuzzleIds.length} Sao)
            </span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Chọn chủ đề</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 5. HỌC KHAI CUỘC */}
        <button
          type="button"
          onClick={() => onNavigate('openings')}
          className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-wood-700 text-white flex items-center justify-center">
                <Compass className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-wood-50 border border-wood-200 text-wood-800 text-xs font-semibold">
                HLV biên soạn
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              5. Học Khai Cuộc
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Các hệ thống khai cuộc và phân tích từng chương do HLV Phùng Đức Việt biên soạn.
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-stone-500">
              Hiện có: {openingStudies.length} khai cuộc
            </span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Vào học</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 6. BÀI TẬP NÂNG CAO (+10 SAO) */}
        <button
          type="button"
          onClick={() => onNavigate('advanced')}
          className="card-clean p-6 text-left hover:border-wood-500 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-5 group"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-stone-900 text-wood-300 flex items-center justify-center">
                <Crown className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-wood-600 text-white text-xs font-bold">
                +10 Sao / bài
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-900">
              6. Bài Tập Nâng Cao
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Các thế cờ tính toán nâng cao từ Lichess do HLV tuyển chọn — giải đúng được cộng ngay +10 Sao!
            </p>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs font-bold">
            <span className="text-wood-700">
              Đã giải: {profile.solvedAdvancedPuzzleIds.length}/{advancedPuzzles.length} bài (+
              {profile.solvedAdvancedPuzzleIds.length * 10} Sao)
            </span>
            <span className="text-stone-900 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
              <span>Chinh phục</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      </section>

      {/* TOURNAMENT ANNOUNCEMENTS UPDATED BY COACH */}
      <section className="card-clean p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-wood-600" />
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Thông Tin Giải Đấu Cờ Vua
              </h2>
              <p className="text-xs text-stone-500">
                Lịch thi đấu và thông báo giải chính thức do HLV Phùng Đức Việt cập nhật
              </p>
            </div>
          </div>

          {isCoach && (
            <button
              type="button"
              onClick={() => onNavigate('coach')}
              className="btn-brown text-xs px-3.5 py-2"
            >
              Cập nhật Giải đấu (HLV)
            </button>
          )}
        </div>

        {tournaments.length === 0 ? (
          <p className="text-sm text-stone-500 py-4">
            Hiện chưa có thông báo giải đấu mới.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tournaments.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-xl border border-stone-200 bg-wood-50/40 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                        t.status === 'ongoing'
                          ? 'bg-wood-600 text-white'
                          : t.status === 'upcoming'
                          ? 'bg-stone-900 text-white'
                          : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {t.status === 'ongoing'
                        ? 'Đang diễn ra'
                        : t.status === 'upcoming'
                        ? 'Sắp diễn ra'
                        : 'Đã kết thúc'}
                    </span>
                    <span className="text-xs font-semibold text-wood-800">
                      {t.dateText}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-stone-900">{t.title}</h3>

                  <div className="text-xs text-stone-600 space-y-0.5">
                    <p>
                      <strong>Địa điểm:</strong> {t.location}
                    </p>
                    <p>
                      <strong>Thể thức:</strong> {t.format}
                    </p>
                  </div>

                  {t.description && (
                    <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-line pt-1">
                      {t.description}
                    </p>
                  )}
                </div>

                {t.registrationUrl && (
                  <div className="pt-2 border-t border-stone-200/70">
                    <a
                      href={t.registrationUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-wood-700 hover:underline"
                    >
                      <span>Đăng ký / Vào phòng thi đấu</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* RANKED STAR LEADERBOARD */}
      <section className="card-clean p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Star className="w-5 h-5 fill-wood-500 text-wood-600" />
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Bảng Xếp Hạng Đua Top Sao
              </h2>
              <p className="text-xs text-stone-500">
                Điểm Sao tích lũy từ Nhiệm vụ hàng ngày, Bài tập nâng cao (+10 Sao/bài) và Luyện tập tự chọn (+1 Sao/bài)
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('daily')}
            className="btn-black text-xs flex items-center gap-1.5"
          >
            <span>Làm Nhiệm vụ hôm nay</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {leaderboard.length === 0 ? (
          <div className="p-6 text-center rounded-xl bg-stone-50 border border-stone-200 text-xs sm:text-sm text-stone-500">
            Chưa có học viên nào trên Bảng Xếp Hạng.
          </div>
        ) : (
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
        )}
      </section>
    </div>
  );
};
