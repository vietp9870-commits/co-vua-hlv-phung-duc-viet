import React from 'react';
import {
  CalendarCheck,
  Cpu,
  Flame,
  Home,
  LogOut,
  Puzzle,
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
  onToggleSound: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'daily', label: 'Nhiệm vụ hàng ngày', icon: CalendarCheck },
  { id: 'bear', label: 'Chơi với Thầy Việt', icon: Cpu },
  { id: 'practice', label: 'Luyện tập tự chọn', icon: Puzzle },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onSelectTab,
  account,
  profile,
  onToggleSound,
  onLogout,
}) => {
  const initial = (profile.name.trim()[0] || 'K').toUpperCase();

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand */}
        <button
          onClick={() => onSelectTab('home')}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center text-xl">
            ♔
          </div>
          <div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-stone-900 block leading-tight">
              Cờ Vua HLV Phùng Đức Việt
            </span>
            <span className="text-xs font-medium text-wood-600 block">
              Coach Fungdvie
            </span>
          </div>
        </button>

        {/* Desktop Nav: Trang chủ + The 3 Core Sections */}
        <nav className="hidden lg:flex items-center gap-1 bg-wood-50 p-1 rounded-xl border border-stone-200">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-semibold text-sm transition-colors ${
                  isActive
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:bg-white hover:text-stone-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Info & Account */}
        <div className="flex items-center gap-2">
          <div
            title="Chuỗi ngày liên tiếp"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-wood-50 border border-wood-200 text-wood-700 font-semibold text-xs sm:text-sm"
          >
            <Flame className="w-4 h-4 text-wood-600" />
            <span>{profile.streakDays}</span>
          </div>

          <div
            title="Điểm Sao xếp hạng (tích lũy từ Nhiệm vụ hàng ngày)"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-wood-50 border border-wood-200 text-stone-800 font-semibold text-xs sm:text-sm"
          >
            <Star className="w-4 h-4 fill-wood-500 text-wood-500" />
            <span>{profile.totalStars}</span>
          </div>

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
            onClick={() => onSelectTab('profile')}
            className={`flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border transition-colors text-left ${
              activeTab === 'profile'
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-wood-50 hover:bg-wood-100 border-stone-200 text-stone-900'
            }`}
          >
            <span className="w-7 h-7 rounded-lg bg-wood-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {initial}
            </span>
            <div className="hidden sm:block leading-tight">
              <div className="text-xs font-bold max-w-[100px] truncate">
                {profile.name}
              </div>
              <div
                className={`text-[10px] font-medium max-w-[100px] truncate ${
                  activeTab === 'profile' ? 'text-wood-300' : 'text-wood-700'
                }`}
              >
                {account.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @{account.platformUsername}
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
      <nav className="lg:hidden border-t border-stone-200 bg-white px-2 py-1.5 overflow-x-auto">
        <div className="flex items-center justify-between gap-1 min-w-max mx-auto max-w-xl">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-xs transition-colors ${
                  isActive
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:bg-wood-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
};
