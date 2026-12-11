import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { ChatMessage, RegisteredAccount } from '../types';
import { soundEngine } from '../utils/sound';

interface ChatPageProps {
  currentAccount: RegisteredAccount;
  allAccounts: RegisteredAccount[];
  messages: ChatMessage[];
  loading: boolean;
  onSendMessage: (content: string) => Promise<boolean>;
  onDeleteMessage: (messageId: number) => Promise<void>;
  onRefreshMessages: () => Promise<void>;
}

const QUICK_CHIPS = [
  '👋 Chào mọi người!',
  '♟️ Ai rảnh đấu giao hữu không?',
  '🔥 Mình vừa hoàn thành nhiệm vụ ngày!',
  '👏 Thế cờ hôm nay hay quá!',
  '🤝 GG!',
  '♞',
  '👑',
  '🎯',
];

function formatChatTime(isoStr: string): string {
  try {
    const dt = new Date(isoStr);
    const now = new Date();
    const isSameDay =
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate();

    const timePart = dt.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (isSameDay) {
      return `Hôm nay • ${timePart}`;
    }

    const datePart = dt.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
    return `${datePart} • ${timePart}`;
  } catch {
    return '';
  }
}

export const ChatPage: React.FC<ChatPageProps> = ({
  currentAccount,
  allAccounts,
  messages,
  loading,
  onSendMessage,
  onDeleteMessage,
  onRefreshMessages,
}) => {
  const isCoach = currentAccount.role === 'coach';
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [errorNotice, setErrorNotice] = useState('');

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Map accountId -> live account record (so renamed members & live star counts always stay fresh)
  const accountMap = useMemo(() => {
    const map = new Map<string, RegisteredAccount>();
    for (const acc of allAccounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [allAccounts]);

  const sortedMembers = useMemo(() => {
    return allAccounts
      .filter((a) => a.role !== 'coach')
      .slice()
      .sort((a, b) => b.profile.totalStars - a.profile.totalStars);
  }, [allAccounts]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setErrorNotice('');
    setSending(true);
    const ok = await onSendMessage(text);
    setSending(false);

    if (ok) {
      setDraft('');
      soundEngine.playMove(currentAccount.profile.soundEnabled);
      inputRef.current?.focus();
    } else {
      setErrorNotice('Chưa gửi được tin nhắn. Vui lòng kiểm tra kết nối mạng và thử lại.');
    }
  };

  const handleAppendQuickChip = (chip: string) => {
    setDraft((prev) => {
      if (!prev.trim()) return chip;
      const next = `${prev} ${chip}`;
      return next.slice(0, 500);
    });
    inputRef.current?.focus();
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await onRefreshMessages();
    setRefreshing(false);
  };

  const handleDelete = async (msgId: number) => {
    setDeletingId(msgId);
    await onDeleteMessage(msgId);
    setDeletingId(null);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* HEADER */}
      <section className="rounded-2xl p-5 sm:p-7 bg-stone-900 text-white border border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-wood-500/20 border border-wood-400/30 text-wood-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Trực tuyến thời gian thực • CLB Chess with Coach Viet</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-wood-400 shrink-0" />
            <span>Phòng Chat Giao Lưu Thành Viên</span>
          </h1>
          <p className="text-xs sm:text-sm text-stone-300">
            Trò chuyện, trao đổi thế cờ hay và hẹn đấu giao hữu trên Lichess.org / Chess.com cùng các bạn trong lớp.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-center shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs">
            <span className="text-stone-400 block">Thành viên CLB</span>
            <span className="text-base font-bold text-wood-300">
              {sortedMembers.length} kỳ thủ
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              void handleManualRefresh();
            }}
            disabled={refreshing}
            title="Làm mới tin nhắn"
            className="p-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

      {/* MAIN GRID: CHAT FEED + CLUB MEMBERS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: CHAT BOX */}
        <section className="lg:col-span-8 card-clean overflow-hidden flex flex-col">
          {/* MESSAGES STREAM */}
          <div className="h-[440px] sm:h-[510px] overflow-y-auto p-4 sm:p-5 space-y-3.5 chess-chat-pattern">
            {loading && messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-stone-500 text-sm">
                <Loader2 className="w-6 h-6 animate-spin text-wood-600" />
                <span>Đang kết nối phòng chat...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-2">
                <div className="w-12 h-12 rounded-2xl bg-wood-100 text-wood-700 flex items-center justify-center">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-stone-900">
                  Chưa có tin nhắn nào trong phòng chat
                </h3>
                <p className="text-xs sm:text-sm text-stone-500 max-w-sm">
                  Hãy là người đầu tiên gửi lời chào hoặc rủ các bạn trong lớp đấu một ván cờ giao hữu!
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMine = msg.senderId === currentAccount.id;
                const isSenderCoach = msg.senderRole === 'coach';
                const liveSender = accountMap.get(msg.senderId);
                const resolvedName = isSenderCoach
                  ? 'HLV Phùng Đức Việt'
                  : liveSender?.profile.name || msg.senderName;
                const resolvedStars = liveSender?.profile.totalStars;
                const canDelete = isCoach || isMine;
                const initial = (resolvedName.trim()[0] || 'K').toUpperCase();

                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 group ${
                      isMine ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {/* AVATAR */}
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isSenderCoach
                          ? 'bg-wood-600 text-white ring-2 ring-wood-300'
                          : isMine
                          ? 'bg-stone-900 text-white'
                          : 'bg-wood-100 text-wood-900 border border-wood-300'
                      }`}
                    >
                      {isSenderCoach ? '♞' : initial}
                    </div>

                    {/* MESSAGE BUBBLE + META */}
                    <div
                      className={`max-w-[82%] sm:max-w-[75%] flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`flex flex-wrap items-center gap-1.5 mb-1 text-[11px] ${
                          isMine ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span className="font-bold text-stone-900">
                          {resolvedName}
                          {isMine ? ' (Bạn)' : ''}
                        </span>

                        {isSenderCoach ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-wood-600 text-white text-[10px] font-bold">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            <span>HLV</span>
                          </span>
                        ) : (
                          <>
                            {msg.senderUsername && (
                              <span className="text-stone-500 font-medium">
                                {msg.senderPlatform === 'lichess' ? 'Lichess' : 'Chess.com'} @
                                {msg.senderUsername}
                              </span>
                            )}
                            {resolvedStars !== undefined && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-wood-100 text-wood-800 text-[10px] font-bold">
                                <Star className="w-2.5 h-2.5 fill-wood-500 text-wood-500" />
                                <span>{resolvedStars}</span>
                              </span>
                            )}
                          </>
                        )}

                        <span className="text-stone-400">{formatChatTime(msg.createdAt)}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isMine && canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === msg.id}
                            onClick={() => {
                              void handleDelete(msg.id);
                            }}
                            title="Xóa tin nhắn"
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-stone-100 transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <div
                          className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
                            isSenderCoach
                              ? 'bg-wood-600 text-white rounded-tl-sm border border-wood-700'
                              : isMine
                              ? 'bg-stone-900 text-white rounded-tr-sm'
                              : 'bg-white text-stone-900 border border-stone-200 rounded-tl-sm'
                          }`}
                        >
                          {msg.content}
                        </div>

                        {!isMine && canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === msg.id}
                            onClick={() => {
                              void handleDelete(msg.id);
                            }}
                            title="Xóa tin nhắn (Quyền HLV)"
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-stone-100 transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={feedEndRef} />
          </div>

          {/* QUICK CHESS CHIPS & INPUT COMPOSER */}
          <div className="border-t border-stone-200 bg-white p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAppendQuickChip(chip)}
                  className="px-2.5 py-1 rounded-lg bg-wood-50 hover:bg-wood-100 border border-wood-200 text-stone-800 text-xs font-medium whitespace-nowrap transition-colors shrink-0"
                >
                  {chip}
                </button>
              ))}
            </div>

            {errorNotice && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {errorNotice}
              </div>
            )}

            <form onSubmit={handleSend} className="flex items-end gap-2">
              <div className="flex-1 relative">
                <textarea
                  ref={inputRef}
                  rows={2}
                  maxLength={500}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={`Nhắn tin với tư cách ${currentAccount.profile.name}... (Nhấn Enter để gửi)`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 focus:border-wood-600 focus:outline-none text-sm text-stone-900 resize-none"
                />
                <span className="absolute right-2.5 bottom-2 text-[10px] text-stone-400 pointer-events-none">
                  {draft.length}/500
                </span>
              </div>

              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="btn-brown px-4 py-3 text-sm flex items-center gap-1.5 shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Gửi</span>
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT: CLUB MEMBERS DIRECTORY (CLICK TO CHALLENGE ON LICHESS / CHESS.COM) */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="card-clean p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-wood-700" />
                <h2 className="text-base font-bold text-stone-900">
                  Thành Viên CLB ({sortedMembers.length})
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-stone-500">
                Bấm @ để thách đấu
              </span>
            </div>

            {sortedMembers.length === 0 ? (
              <p className="text-xs text-stone-500 py-4 text-center">
                Chưa có thành viên nào đăng ký.
              </p>
            ) : (
              <div className="space-y-2 max-h-[370px] overflow-y-auto pr-1">
                {sortedMembers.map((member) => {
                  const isMe = member.id === currentAccount.id;
                  return (
                    <div
                      key={member.id}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                        isMe
                          ? 'bg-wood-50 border-wood-400'
                          : 'bg-white border-stone-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
                          {(member.profile.name.trim()[0] || 'K').toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {member.profile.name} {isMe ? '• Bạn' : ''}
                          </p>
                          <a
                            href={member.profileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-wood-700 hover:underline truncate max-w-full"
                          >
                            <span className="truncate">
                              {member.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @
                              {member.platformUsername}
                            </span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-wood-50 border border-wood-200 text-xs font-bold text-stone-900 shrink-0">
                        <Star className="w-3 h-3 fill-wood-500 text-wood-500" />
                        <span>{member.profile.totalStars}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-wood-50 border border-wood-200 text-xs text-stone-700 space-y-1.5">
            <p className="font-bold text-stone-900">Nội quy Phòng Chat CLB</p>
            <p className="leading-relaxed">
              • Giao tiếp lịch sự, vui vẻ, tôn trọng thầy giáo và các bạn trong CLB.
            </p>
            <p className="leading-relaxed">
              • Khuyến khích chia sẻ lời giải hay và hẹn đấu tập trên Lichess.org hoặc Chess.com.
            </p>
            {isCoach && (
              <p className="leading-relaxed text-wood-800 font-semibold pt-1">
                • HLV có quyền xóa bất kỳ tin nhắn nào không phù hợp (di chuột vào tin nhắn để hiện nút xóa).
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
