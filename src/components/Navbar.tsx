import React from 'react';
import {
  BookOpen,
  CalendarCheck,
  Compass,
  Cpu,
  Crown,
  Flame,
  Home,
  LogOut,
  MessageSquare,
  Puzzle,
  ShieldCheck,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { KidProfile, RegisteredAccount, TabId } from '../types';

interface NavbarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  account: RegisteredAccount;
  profile: KidProfile;
  homeworkCount?: number;
  advancedCount?: number;
  chatUnreadCount?: number;
  onToggleSound: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  account,
  profile,
  homeworkCount = 0,
  advancedCount = 0,
  chatUnreadCount = 0,
  onToggleSound,
  onLogout,
}) => {
  const isCoach = account.role === 'coach';
  const initial = (profile.name.trim()[0] || 'K').toUpperCase();

  const navItems: {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Trang chủ', icon: Home },
    { id: 'daily', label: 'Nhiệm vụ ngày', icon: CalendarCheck },
    { id: 'openings', label: 'Học khai cuộc', icon: Compass },
    {
      id: 'advanced',
      label: 'Bài tập nâng cao',
      icon: Crown,
      badge: advancedCount > 0 ? advancedCount : undefined,
    },
    {
      id: 'homework',
      label: 'Bài tập về nhà',
      icon: BookOpen,
      badge: homeworkCount > 0 ? homeworkCount : undefined,
    },
    { id: 'bear', label: 'Chơi với Thầy Việt', icon: Cpu },
    { id: 'practice', label: 'Luyện tập tự chọn', icon: Puzzle },
    {
      id: 'chat',
      label: 'Phòng Chat',
      icon: MessageSquare,
      badge: chatUnreadCount > 0 ? chatUnreadCount : undefined,
    },
    ...(isCoach
      ? [{ id: 'coach' as TabId, label: 'Quản trị HLV', icon: ShieldCheck }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-stone-200/90 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand */}
        <button
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <img
            src="/knight-logo.png"
            alt="Chess with Coach Viet"
            className="w-10 h-10 rounded-xl object-cover border border-stone-800 bg-stone-900 shrink-0"
          />
          <div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-stone-900 block leading-tight">
              Chess with Coach Viet
            </span>
            <span className="text-xs font-medium text-wood-600 block">
              HLV Phùng Đức Việt
            </span>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden xl:flex items-center gap-1 bg-wood-50 p-1 rounded-xl border border-stone-200">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg font-semibold text-xs transition-colors ${
                  isActive
                    ? item.id === 'coach'
                      ? 'bg-wood-600 text-white'
                      : 'bg-stone-900 text-white'
                    : item.id === 'coach'
                    ? 'text-wood-800 hover:bg-white'
                    : 'text-stone-600 hover:bg-white hover:text-stone-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-wood-500 text-white' : 'bg-wood-200 text-wood-900'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Info & Account */}
        <div className="flex items-center gap-2">
          {!isCoach && (
            <>
              <div
                title="Chuỗi ngày liên tiếp"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-wood-50 border border-wood-200 text-wood-700 font-semibold text-xs sm:text-sm"
              >
                <Flame className="w-4 h-4 text-wood-600" />
                <span>{profile.streakDays}</span>
              </div>

              <div
                title="Điểm Sao xếp hạng (tích lũy từ Nhiệm vụ hàng ngày & Luyện tập tự chọn)"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-wood-50 border border-wood-200 text-stone-800 font-semibold text-xs sm:text-sm"
              >
                <Star className="w-4 h-4 fill-wood-500 text-wood-500" />
                <span>{profile.totalStars}</span>
              </div>
            </>
          )}

          <button
            onClick={onToggleSound}
            title={profile.soundEnabled ? 'Tắt âm hiệu ứng quân cờ' : 'Bật âm hiệu ứng quân cờ'}
            className="p-2 rounded-lg border border-stone-200 bg-white hover:bg-wood-50 text-stone-700 transition-colors"
          >
            {profile.soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-stone-400" />
            )}
          </button>

          <button
            onClick={() => onSelectTab(isCoach ? 'coach' : 'profile')}
            className={`flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border transition-colors text-left ${
              activeTab === 'profile' || (isCoach && activeTab === 'coach')
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-wood-50 hover:bg-wood-100 border-stone-200 text-stone-900'
            }`}
          >
            <span className="w-7 h-7 rounded-lg bg-wood-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {initial}
            </span>
            <div className="hidden sm:block leading-tight">
              <div className="text-xs font-bold max-w-[115px] truncate">
                {profile.name}
              </div>
              <div
                className={`text-[10px] font-medium max-w-[115px] truncate ${
                  activeTab === 'profile' || (isCoach && activeTab === 'coach')
                    ? 'text-wood-300'
                    : 'text-wood-700'
                }`}
              >
                {isCoach
                  ? 'Vai trò Huấn Luyện Viên'
                  : `${account.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @${
                      account.platformUsername
                    }`}
              </div>
            </div>
          </button>

          <button
            onClick={onLogout}
            title="Đăng xuất"
            className="p-2 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-600 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Nav */}
      <nav className="xl:hidden border-t border-stone-200/80 bg-white/80 px-2 py-1.5 overflow-x-auto">
        <div className="flex items-center justify-between gap-1 min-w-max mx-auto max-w-2xl">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors ${
                  isActive
                    ? item.id === 'coach'
                      ? 'bg-wood-600 text-white'
                      : 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:bg-wood-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">{item.label}</span>
                {item.badge !== undefined && (
                  <span className="px-1.5 rounded-full bg-wood-200 text-wood-900 text-[10px] font-bold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
