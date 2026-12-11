import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { ChessPlatform, RegisteredAccount, VerifiedPlatformInfo } from '../types';
import {
  extractCleanUsername,
  hashPassword,
  verifyChessPlatformAccount,
} from '../utils/chessPlatformAuth';
import { fireCelebrationConfetti, soundEngine } from '../utils/sound';
import {
  buildCoachSessionAccount,
  createInitialPlayerProfile,
  getTodayStr,
  sanitizeDisplayName,
} from '../utils/storage';
import {
  computeUpdatedStreak,
  findAccountByIdFromDb,
  upsertAccountInDb,
  verifyCoachPasswordOnline,
} from '../utils/supabaseDb';

interface AuthGatePageProps {
  accounts: RegisteredAccount[];
  onRegisterSuccess: (newAccount: RegisteredAccount) => void;
  onLoginSuccess: (account: RegisteredAccount) => void;
  onCoachLoginSuccess: (coachAccount: RegisteredAccount) => void;
}

export const AuthGatePage: React.FC<AuthGatePageProps> = ({
  accounts,
  onRegisterSuccess,
  onLoginSuccess,
  onCoachLoginSuccess,
}) => {
  const [mode, setMode] = useState<'register' | 'login' | 'coach'>(() =>
    accounts.length > 0 ? 'login' : 'register'
  );
  const [coachPasswordInput, setCoachPasswordInput] = useState('');

  const [platform, setPlatform] = useState<ChessPlatform>('lichess');
  const [usernameInput, setUsernameInput] = useState('');

  const [verifying, setVerifying] = useState(false);
  const [verifiedInfo, setVerifiedInfo] = useState<VerifiedPlatformInfo | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');

  const handleSelectPlatform = (nextPlatform: ChessPlatform) => {
    setPlatform(nextPlatform);
    setVerifiedInfo(null);
    setErrorMsg('');
  };

  const handleUsernameChange = (val: string) => {
    setUsernameInput(val);
    setVerifiedInfo(null);
    setErrorMsg('');
  };

  const runPlatformVerification = async (): Promise<VerifiedPlatformInfo | null> => {
    setErrorMsg('');
    setVerifying(true);
    const result = await verifyChessPlatformAccount(platform, usernameInput);
    setVerifying(false);

    if (!result.ok) {
      setVerifiedInfo(null);
      setErrorMsg(result.error);
      soundEngine.playWrong(true);
      return null;
    }

    setVerifiedInfo(result.info);
    soundEngine.playMove(true);
    if (!displayName.trim()) {
      setDisplayName(result.info.username);
    }
    return result.info;
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    let info = verifiedInfo;
    const cleanTyped = extractCleanUsername(usernameInput).toLowerCase();
    if (
      !info ||
      info.platform !== platform ||
      info.username.toLowerCase() !== cleanTyped
    ) {
      info = await runPlatformVerification();
      if (!info) return;
    }

    setSubmittingAuth(true);
    const remoteExisting = await findAccountByIdFromDb(info.normalizedId);
    const existing = remoteExisting || accounts.find((a) => a.id === info!.normalizedId);
    if (existing) {
      setSubmittingAuth(false);
      setErrorMsg(
        `Tài khoản ${info.platform === 'lichess' ? 'Lichess' : 'Chess.com'} "${
          info.username
        }" đã được đăng ký trên hệ thống. Vui lòng chuyển sang mục Đăng nhập.`
      );
      return;
    }

    if (!displayName.trim()) {
      setSubmittingAuth(false);
      setErrorMsg('Vui lòng nhập tên hiển thị.');
      return;
    }

    if (password.length < 4) {
      setSubmittingAuth(false);
      setErrorMsg('Mật khẩu cần có ít nhất 4 ký tự.');
      return;
    }

    if (password !== confirmPassword) {
      setSubmittingAuth(false);
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }

    const nowIso = new Date().toISOString();
    const newAccount: RegisteredAccount = {
      id: info.normalizedId,
      role: 'student',
      platform: info.platform,
      platformUsername: info.username,
      profileUrl: info.profileUrl,
      platformAvatarUrl: info.avatarUrl,
      platformTitle: info.title,
      ratings: info.ratings,
      passwordHash: hashPassword(password, info.normalizedId),
      createdAt: nowIso,
      lastLoginAt: nowIso,
      profile: createInitialPlayerProfile(displayName),
    };

    await upsertAccountInDb(newAccount);
    setSubmittingAuth(false);
    soundEngine.playSuccess(true);
    fireCelebrationConfetti();
    onRegisterSuccess(newAccount);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const clean = extractCleanUsername(usernameInput);
    if (!clean) {
      setErrorMsg('Vui lòng nhập Username Lichess hoặc Chess.com đã đăng ký.');
      return;
    }

    const lookupId = `${platform}:${clean.toLowerCase()}`;
    setSubmittingAuth(true);
    const remoteAccount = await findAccountByIdFromDb(lookupId);
    const account = remoteAccount || accounts.find((a) => a.id === lookupId);

    if (!account) {
      setSubmittingAuth(false);
      setErrorMsg(
        `Chưa tìm thấy tài khoản ${
          platform === 'lichess' ? 'Lichess' : 'Chess.com'
        } "${clean}" trên hệ thống. Vui lòng tạo tài khoản mới trước.`
      );
      soundEngine.playWrong(true);
      return;
    }

    const attemptedHash = hashPassword(password, account.id);
    if (attemptedHash !== account.passwordHash) {
      setSubmittingAuth(false);
      setErrorMsg('Mật khẩu không chính xác.');
      soundEngine.playWrong(true);
      return;
    }

    const today = getTodayStr();
    const streakInfo = computeUpdatedStreak(
      account.profile.streakDays,
      account.profile.lastActiveDate,
      today
    );

    const updatedAccount: RegisteredAccount = {
      ...account,
      lastLoginAt: new Date().toISOString(),
      profile: {
        ...account.profile,
        name: sanitizeDisplayName(account.profile.name, account.platformUsername),
        streakDays: streakInfo.streakDays,
        lastActiveDate: streakInfo.lastActiveDate,
      },
    };

    await upsertAccountInDb(updatedAccount);
    setSubmittingAuth(false);
    soundEngine.playMove(account.profile.soundEnabled);
    onLoginSuccess(updatedAccount);
  };

  const handleCoachLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmittingAuth(true);
    const ok = await verifyCoachPasswordOnline(coachPasswordInput.trim());
    setSubmittingAuth(false);

    if (!ok) {
      setErrorMsg('Mã xác thực HLV không chính xác.');
      soundEngine.playWrong(true);
      return;
    }

    const coachAcc = buildCoachSessionAccount();
    soundEngine.playSuccess(true);
    onCoachLoginSuccess(coachAcc);
  };

  const alreadyRegisteredMatch = verifiedInfo
    ? accounts.find((a) => a.id === verifiedInfo.normalizedId)
    : undefined;

  return (
    <div className="min-h-screen chess-app-shell flex flex-col justify-between py-8 px-4 sm:px-6">
      <div className="max-w-4xl w-full mx-auto my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden border border-stone-300/90 shadow-2xl bg-white/95 backdrop-blur-sm">
          {/* LEFT PANEL */}
          <div className="lg:col-span-5 bg-stone-900 text-white p-7 sm:p-8 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r border-stone-800">
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <img
                  src="/knight-logo.png"
                  alt="Chess with Coach Viet"
                  className="w-11 h-11 rounded-xl object-cover border border-stone-700 bg-stone-900 shrink-0"
                />
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-white">
                    Chess with Coach Viet
                  </h1>
                  <p className="text-xs font-medium text-wood-300">
                    HLV Phùng Đức Việt
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-wood-500/20 border border-wood-400/30 text-wood-200 text-xs font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Xác thực Lichess.org & Chess.com</span>
                </div>
                <h2 className="text-2xl font-bold leading-snug text-white">
                  Luyện tập chiến thuật & Thi đấu cờ vua
                </h2>
                <p className="text-sm text-stone-300 leading-relaxed">
                  Tài khoản chỉ được đăng ký thông qua hồ sơ có thật trên{' '}
                  <strong className="text-white">Lichess.org</strong> hoặc{' '}
                  <strong className="text-white">Chess.com</strong>.
                </p>
              </div>

              <ul className="space-y-2.5 text-xs sm:text-sm text-stone-300 pt-2 border-t border-stone-800">
                <li className="flex items-center gap-2">
                  <span className="text-wood-400">▪</span>
                  <span>Nhiệm vụ hàng ngày tích Sao đua Top Bảng Xếp Hạng</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-wood-400">▪</span>
                  <span>Thi đấu 5 cấp độ trực tiếp cùng HLV Phùng Đức Việt</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-wood-400">▪</span>
                  <span>Luyện tập chiến thuật tự chọn (+1 Sao mỗi bài giải đúng)</span>
                </li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-stone-800/80 border border-stone-700 text-xs text-stone-300 space-y-2">
              <p className="font-medium text-stone-200">
                Chưa có tài khoản Lichess hoặc Chess.com?
              </p>
              <div className="flex flex-wrap gap-4">
                <a
                  href="https://lichess.org/signup"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-wood-300 hover:text-white underline font-semibold"
                >
                  <span>Tạo trên Lichess.org</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href="https://www.chess.com/register"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-wood-300 hover:text-white underline font-semibold"
                >
                  <span>Tạo trên Chess.com</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          {/* RIGHT FORM PANEL */}
          <div className="lg:col-span-7 p-6 sm:p-8 space-y-5 bg-white">
            <div className="grid grid-cols-3 gap-1.5 bg-wood-50 p-1 rounded-xl border border-stone-200">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                }}
                className={`py-2 px-2.5 rounded-lg font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors ${
                  mode === 'register'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Tạo tài khoản</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                }}
                className={`py-2 px-2.5 rounded-lg font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors ${
                  mode === 'login'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Học viên ({accounts.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('coach');
                  setErrorMsg('');
                }}
                className={`py-2 px-2.5 rounded-lg font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors ${
                  mode === 'coach'
                    ? 'bg-wood-600 text-white'
                    : 'text-wood-800 hover:text-stone-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Vai trò HLV</span>
              </button>
            </div>

            {mode !== 'coach' && (
              /* Platform Selector */
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Chọn nền tảng liên kết
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectPlatform('lichess')}
                    className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                      platform === 'lichess'
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-800 border-stone-300 hover:bg-wood-50'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-xl shrink-0 ${
                        platform === 'lichess'
                          ? 'bg-white text-stone-900'
                          : 'bg-wood-100 text-stone-900'
                      }`}
                    >
                      ♞
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-sm">Lichess.org</div>
                      <div
                        className={`text-[11px] truncate ${
                          platform === 'lichess' ? 'text-stone-300' : 'text-stone-500'
                        }`}
                      >
                        Tài khoản Lichess
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectPlatform('chesscom')}
                    className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                      platform === 'chesscom'
                        ? 'bg-wood-600 text-white border-wood-600'
                        : 'bg-white text-stone-800 border-stone-300 hover:bg-wood-50'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-xl shrink-0 ${
                        platform === 'chesscom'
                          ? 'bg-white text-wood-700'
                          : 'bg-wood-100 text-wood-800'
                      }`}
                    >
                      ♟
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-sm">Chess.com</div>
                      <div
                        className={`text-[11px] truncate ${
                          platform === 'chesscom' ? 'text-wood-100' : 'text-stone-500'
                        }`}
                      >
                        Tài khoản Chess.com
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {mode === 'coach' ? (
              <form onSubmit={handleCoachLoginSubmit} className="space-y-4 pt-1">
                <div className="p-4 rounded-xl bg-wood-50 border border-wood-200 space-y-1.5">
                  <div className="flex items-center gap-2 text-stone-900 font-bold text-sm">
                    <ShieldCheck className="w-4 h-4 text-wood-700" />
                    <span>Đăng nhập Quản trị Huấn Luyện Viên</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Dành riêng cho HLV Phùng Đức Việt: quản lý, sửa tên & xóa tài khoản học viên, cập nhật thông tin giải đấu và giao bài tập về nhà (FEN, PGN, PDF).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                    Mật khẩu / Mã xác thực HLV *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={coachPasswordInput}
                      onChange={(e) => {
                        setCoachPasswordInput(e.target.value);
                        setErrorMsg('');
                      }}
                      placeholder="Nhập mật khẩu HLV..."
                      className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm font-medium text-stone-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-800">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingAuth}
                  className="w-full btn-brown py-3 text-sm sm:text-base flex items-center justify-center gap-2"
                >
                  {submittingAuth ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{submittingAuth ? 'Đang xác thực...' : 'Đăng nhập Vai trò HLV'}</span>
                </button>
              </form>
            ) : mode === 'register' ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500">
                    Username {platform === 'lichess' ? 'Lichess.org' : 'Chess.com'} *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      placeholder={`Nhập Username ${
                        platform === 'lichess' ? 'Lichess' : 'Chess.com'
                      }...`}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm font-medium text-stone-900"
                    />
                    <button
                      type="button"
                      disabled={verifying || !usernameInput.trim()}
                      onClick={() => {
                        void runPlatformVerification();
                      }}
                      className="btn-brown px-3.5 py-2.5 text-xs sm:text-sm flex items-center gap-1.5 shrink-0"
                    >
                      {verifying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang kiểm tra</span>
                        </>
                      ) : (
                        <>
                          <Search className="w-4 h-4" />
                          <span>Kiểm tra</span>
                        </>
                      )}
                    </button>
                  </div>

                  {verifiedInfo && (
                    <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-pop">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-wood-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            Đã xác thực trên {verifiedInfo.platform === 'lichess' ? 'Lichess.org' : 'Chess.com'}:{' '}
                            <strong className="text-stone-900">@{verifiedInfo.username}</strong>
                          </span>
                        </div>
                        <p className="text-xs text-stone-600">
                          Rapid: <strong>{verifiedInfo.ratings.rapid ?? '—'}</strong> • Blitz:{' '}
                          <strong>{verifiedInfo.ratings.blitz ?? '—'}</strong> • Puzzle:{' '}
                          <strong>{verifiedInfo.ratings.puzzle ?? '—'}</strong>
                        </p>
                      </div>

                      {alreadyRegisteredMatch ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('login');
                            setErrorMsg('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold shrink-0"
                        >
                          Chuyển sang Đăng nhập
                        </button>
                      ) : (
                        <a
                          href={verifiedInfo.profileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-wood-700 hover:underline inline-flex items-center gap-1 shrink-0"
                        >
                          <span>Hồ sơ gốc</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                    Tên hiển thị *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={26}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ví dụ: Đức Việt, Minh Khôi..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm font-medium text-stone-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                      Mật khẩu *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Tối thiểu 4 ký tự"
                        className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm font-medium text-stone-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((s) => !s)}
                        className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                      Xác nhận mật khẩu *
                    </label>
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm font-medium text-stone-900"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-800">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifying || submittingAuth}
                  className="w-full btn-black py-3 text-sm sm:text-base flex items-center justify-center gap-2"
                >
                  {verifying || submittingAuth ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang lưu tài khoản lên hệ thống...</span>
                    </>
                  ) : (
                    <span>Hoàn tất đăng ký & Vào ứng dụng</span>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                {accounts.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Tài khoản đã lưu trên thiết bị
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                      {accounts.map((acc) => {
                        const isSelected =
                          platform === acc.platform &&
                          extractCleanUsername(usernameInput).toLowerCase() ===
                            acc.platformUsername.toLowerCase();

                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              setPlatform(acc.platform);
                              setUsernameInput(acc.platformUsername);
                              setErrorMsg('');
                            }}
                            className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                              isSelected
                                ? 'bg-wood-50 border-wood-500'
                                : 'bg-white border-stone-200 hover:bg-stone-50'
                            }`}
                          >
                            <span className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                              {acc.profile.name.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-xs text-stone-900 truncate">
                                {acc.profile.name}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate">
                                {acc.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @
                                {acc.platformUsername}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                    Username {platform === 'lichess' ? 'Lichess.org' : 'Chess.com'} *
                  </label>
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    placeholder={`Nhập Username ${
                      platform === 'lichess' ? 'Lichess' : 'Chess.com'
                    }...`}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm font-medium text-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-1">
                    Mật khẩu *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      className="w-full pl-9 pr-9 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm font-medium text-stone-900"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-700"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-800">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingAuth}
                  className="w-full btn-black py-3 text-sm sm:text-base flex items-center justify-center gap-2"
                >
                  {submittingAuth ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>{submittingAuth ? 'Đang kết nối CSDL...' : 'Đăng nhập'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      <footer className="text-center pt-6">
        <span className="inline-block px-4 py-1.5 rounded-full bg-white/85 backdrop-blur-sm border border-stone-200/90 text-xs font-medium text-stone-700 shadow-sm">
          Chess with Coach Viet • HLV Phùng Đức Việt • Liên kết Lichess.org & Chess.com
        </span>
      </footer>
    </div>
  );
};
