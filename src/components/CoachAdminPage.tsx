import React, { useEffect, useMemo, useState } from 'react';
import { Chess, Square } from 'chess.js';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Edit3,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import {
  HomeworkAssignment,
  OpeningStudy,
  Puzzle,
  RegisteredAccount,
  SolveHistoryEntry,
  TournamentInfo,
  TournamentStatus,
} from '../types';
import {
  fetchLichessStudyFromUrl,
  parseOpeningStudyFromPgn,
} from '../utils/openingStudies';
import { deleteHomeworkPdfBlob, saveHomeworkPdfBlob } from '../utils/pdfStore';
import {
  fetchSolveHistoryForAccount,
  updateCoachPasswordOnline,
  uploadHomeworkPdfToSupabase,
  verifyCoachPasswordOnline,
} from '../utils/supabaseDb';

export type CoachSection = 'accounts' | 'openings' | 'tournaments' | 'homeworks' | 'security';

interface CoachAdminPageProps {
  accounts: RegisteredAccount[];
  tournaments: TournamentInfo[];
  homeworks: HomeworkAssignment[];
  openingStudies: OpeningStudy[];
  initialSection?: CoachSection;
  todayStr: string;
  onRenameAccount: (accountId: string, newName: string) => Promise<void> | void;
  onDeleteAccount: (accountId: string) => Promise<void> | void;
  onUpsertTournament: (item: TournamentInfo) => Promise<void> | void;
  onDeleteTournament: (id: string) => Promise<void> | void;
  onPublishHomework: (hw: HomeworkAssignment) => Promise<void> | void;
  onDeleteHomework: (hw: HomeworkAssignment) => Promise<void> | void;
  onUpsertOpeningStudy: (study: OpeningStudy) => Promise<void> | void;
  onDeleteOpeningStudy: (studyId: string) => Promise<void> | void;
}

const PIECE_NAME_VI: Record<string, string> = {
  p: 'quân Tốt',
  n: 'quân Mã',
  b: 'quân Tượng',
  r: 'quân Xe',
  q: 'quân Hậu',
  k: 'quân Vua',
};

function parseAndValidateSinglePuzzle(
  rawFen: string,
  rawSolution: string,
  customTitle: string,
  customInstruction: string,
  indexNum: number
): { ok: true; puzzle: Puzzle } | { ok: false; error: string } {
  const fen = rawFen.trim();
  if (!fen) {
    return { ok: false, error: 'Vui lòng nhập chuỗi FEN của thế cờ.' };
  }

  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { ok: false, error: 'Chuỗi FEN không hợp lệ. Vui lòng kiểm tra lại.' };
  }

  const turnColor = chess.turn() === 'b' ? 'Đen' : 'Trắng';
  const rawTokens = rawSolution
    .replace(/\{[^}]*\}/g, '')
    .split(/[\s,;]+/)
    .map((t) => t.replace(/^\d+\.(\.\.)?/, '').trim())
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));

  if (rawTokens.length === 0) {
    return { ok: false, error: 'Vui lòng nhập ít nhất 1 nước đi lời giải (VD: Qb7# hoặc Bxf6+ Kxf6 Rxd5).' };
  }

  const sanMoves: string[] = [];
  let firstMoveMeta: { piece: string; from: string; captured?: string } | null = null;

  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i];
    let played = null;
    try {
      played = chess.move(token);
    } catch {
      played = null;
    }
    if (!played) {
      try {
        played = chess.move(token.replace(/[+#!?]/g, ''));
      } catch {
        played = null;
      }
    }
    if (!played && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token)) {
      try {
        played = chess.move({
          from: token.slice(0, 2).toLowerCase() as Square,
          to: token.slice(2, 4).toLowerCase() as Square,
          promotion: (token[4]?.toLowerCase() as 'q' | 'r' | 'b' | 'n') || 'q',
        });
      } catch {
        played = null;
      }
    }

    if (!played) {
      return {
        ok: false,
        error: `Nước đi "${token}" không hợp lệ trên thế cờ FEN đã nhập.`,
      };
    }

    if (i === 0) {
      firstMoveMeta = {
        piece: played.piece,
        from: played.from,
        captured: played.captured,
      };
    }
    sanMoves.push(played.san);
  }

  const pieceVi = PIECE_NAME_VI[firstMoveMeta?.piece || 'p'] || 'quân cờ';
  const hint = firstMoveMeta
    ? `Quan sát ô ${firstMoveMeta.from}: hãy tính phương án di chuyển ${pieceVi}.`
    : 'Quan sát kỹ các quân đang bị tấn công.';

  return {
    ok: true,
    puzzle: {
      id: `hw-pz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${indexNum}`,
      title: customTitle.trim() || `Bài tập #${indexNum}`,
      fen,
      solutionMoves: sanMoves,
      instruction:
        customInstruction.trim() ||
        `Quân ${turnColor} đi: Tìm phương án chiến thuật chính xác.`,
      hint,
      stars: 0,
      source: 'coach',
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Parse multiple tactical puzzles from an uploaded PGN file (e.g. exported from ChessBase or Lichess Study).
 */
function parsePuzzlesFromPgnText(pgnText: string): Puzzle[] {
  const normalized = pgnText.replace(/\r\n/g, '\n');
  const chunks = normalized
    .split(/\n(?=\[Event\s)/g)
    .map((c) => c.trim())
    .filter(Boolean);

  const extracted: Puzzle[] = [];

  for (let idx = 0; idx < chunks.length; idx++) {
    const chunk = chunks[idx];
    const fenMatch = chunk.match(/\[FEN\s+"([^"]+)"\]/i);
    if (!fenMatch?.[1]) continue;

    const eventMatch = chunk.match(/\[Event\s+"([^"]+)"\]/i);
    const whiteMatch = chunk.match(/\[White\s+"([^"]+)"\]/i);

    // Strip header tags, comments, and sub-variations (...)
    let movetext = chunk.replace(/^\[[^\]]*\]\s*$/gm, ' ').trim();
    movetext = movetext.replace(/\{[^}]*\}/g, ' ');
    let prev = '';
    while (prev !== movetext) {
      prev = movetext;
      movetext = movetext.replace(/\([^()]*\)/g, ' ');
    }

    const titleCandidate =
      whiteMatch?.[1] && whiteMatch[1] !== '?'
        ? whiteMatch[1]
        : eventMatch?.[1] && eventMatch[1] !== '?'
        ? `${eventMatch[1]} #${extracted.length + 1}`
        : `Thế cờ #${extracted.length + 1}`;

    const res = parseAndValidateSinglePuzzle(
      fenMatch[1],
      movetext,
      titleCandidate,
      '',
      extracted.length + 1
    );
    if (res.ok) {
      extracted.push(res.puzzle);
    }
  }

  return extracted;
}

export const CoachAdminPage: React.FC<CoachAdminPageProps> = ({
  accounts,
  tournaments,
  homeworks,
  openingStudies,
  initialSection = 'accounts',
  todayStr,
  onRenameAccount,
  onDeleteAccount,
  onUpsertTournament,
  onDeleteTournament,
  onPublishHomework,
  onDeleteHomework,
  onUpsertOpeningStudy,
  onDeleteOpeningStudy,
}) => {
  const [section, setSection] = useState<CoachSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  // 1. Account Management State
  const [accountQuery, setAccountQuery] = useState('');
  const [editingNameAccId, setEditingNameAccId] = useState<string | null>(null);
  const [editingNameInput, setEditingNameInput] = useState('');
  const [savingNameAccId, setSavingNameAccId] = useState<string | null>(null);
  const [savedNameAccId, setSavedNameAccId] = useState<string | null>(null);
  const [confirmDeleteAccId, setConfirmDeleteAccId] = useState<string | null>(null);
  const [viewingHistoryAccId, setViewingHistoryAccId] = useState<string | null>(null);
  const [studentHistory, setStudentHistory] = useState<SolveHistoryEntry[]>([]);
  const [loadingStudentHistory, setLoadingStudentHistory] = useState(false);

  const handleStartEditName = (acc: RegisteredAccount) => {
    setConfirmDeleteAccId(null);
    setEditingNameAccId(acc.id);
    setEditingNameInput(acc.profile.name);
  };

  const handleSaveStudentName = async (acc: RegisteredAccount) => {
    const trimmed = editingNameInput.trim();
    if (!trimmed) return;
    setSavingNameAccId(acc.id);
    await onRenameAccount(acc.id, trimmed);
    setSavingNameAccId(null);
    setEditingNameAccId(null);
    setSavedNameAccId(acc.id);
    setTimeout(() => {
      setSavedNameAccId((prev) => (prev === acc.id ? null : prev));
    }, 2500);
  };

  const handleToggleStudentHistory = async (accountId: string) => {
    if (viewingHistoryAccId === accountId) {
      setViewingHistoryAccId(null);
      setStudentHistory([]);
      return;
    }
    setViewingHistoryAccId(accountId);
    setLoadingStudentHistory(true);
    const rows = await fetchSolveHistoryForAccount(accountId, 25);
    setStudentHistory(rows);
    setLoadingStudentHistory(false);
  };

  const studentAccounts = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    return accounts
      .filter((a) => a.role !== 'coach')
      .filter(
        (a) =>
          !q ||
          a.profile.name.toLowerCase().includes(q) ||
          a.platformUsername.toLowerCase().includes(q)
      );
  }, [accounts, accountQuery]);

  // 2. Tournament Management State
  const [editingTourId, setEditingTourId] = useState<string | null>(null);
  const [tourTitle, setTourTitle] = useState('');
  const [tourDateText, setTourDateText] = useState('');
  const [tourLocation, setTourLocation] = useState('');
  const [tourFormat, setTourFormat] = useState('');
  const [tourStatus, setTourStatus] = useState<TournamentStatus>('upcoming');
  const [tourRegUrl, setTourRegUrl] = useState('');
  const [tourDesc, setTourDesc] = useState('');
  const [tourNotice, setTourNotice] = useState('');
  const [confirmDeleteTourId, setConfirmDeleteTourId] = useState<string | null>(null);

  const resetTourForm = () => {
    setEditingTourId(null);
    setTourTitle('');
    setTourDateText('');
    setTourLocation('');
    setTourFormat('');
    setTourStatus('upcoming');
    setTourRegUrl('');
    setTourDesc('');
  };

  const startEditTournament = (t: TournamentInfo) => {
    setEditingTourId(t.id);
    setTourTitle(t.title);
    setTourDateText(t.dateText);
    setTourLocation(t.location);
    setTourFormat(t.format);
    setTourStatus(t.status);
    setTourRegUrl(t.registrationUrl || '');
    setTourDesc(t.description);
    setTourNotice('');
  };

  const handleSubmitTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tourTitle.trim() || !tourDateText.trim()) return;

    const item: TournamentInfo = {
      id: editingTourId || `tour-${Date.now()}`,
      title: tourTitle.trim(),
      dateText: tourDateText.trim(),
      location: tourLocation.trim() || 'CLB Cờ Vua HLV Phùng Đức Việt',
      format: tourFormat.trim() || 'Cờ nhanh',
      status: tourStatus,
      registrationUrl: tourRegUrl.trim() || undefined,
      description: tourDesc.trim(),
      updatedAt: new Date().toISOString(),
    };

    await onUpsertTournament(item);
    resetTourForm();
    setTourNotice(
      editingTourId
        ? 'Đã cập nhật thông tin giải đấu lên CSDL Supabase.'
        : 'Đã đăng thông tin giải đấu mới lên CSDL Supabase.'
    );
    setTimeout(() => setTourNotice(''), 3500);
  };

  const handleDeleteTournament = async (id: string) => {
    await onDeleteTournament(id);
    if (editingTourId === id) resetTourForm();
    setConfirmDeleteTourId(null);
  };

  // 3. Homework Upload State
  const [hwTitle, setHwTitle] = useState('');
  const [hwDueDate, setHwDueDate] = useState('');
  const [hwDesc, setHwDesc] = useState('');
  const [hwExternalUrl, setHwExternalUrl] = useState('');
  const [hwPdfFile, setHwPdfFile] = useState<File | null>(null);
  const [stagedPuzzles, setStagedPuzzles] = useState<Puzzle[]>([]);

  // Single FEN builder inside Homework form
  const [fenInput, setFenInput] = useState('');
  const [solInput, setSolInput] = useState('');
  const [pzTitleInput, setPzTitleInput] = useState('');
  const [pzInstInput, setPzInstInput] = useState('');
  const [hwError, setHwError] = useState('');
  const [hwSuccess, setHwSuccess] = useState('');
  const [savingHw, setSavingHw] = useState(false);
  const [confirmDeleteHwId, setConfirmDeleteHwId] = useState<string | null>(null);

  const handleAddSingleFenPuzzle = () => {
    setHwError('');
    const res = parseAndValidateSinglePuzzle(
      fenInput,
      solInput,
      pzTitleInput,
      pzInstInput,
      stagedPuzzles.length + 1
    );
    if (!res.ok) {
      setHwError(res.error);
      return;
    }
    setStagedPuzzles((prev) => [...prev, res.puzzle]);
    setFenInput('');
    setSolInput('');
    setPzTitleInput('');
    setPzInstInput('');
  };

  const handlePgnFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setHwError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parsePuzzlesFromPgnText(text);
      if (parsed.length === 0) {
        setHwError(
          'Không tìm thấy thế cờ có thẻ [FEN "..."] hợp lệ trong file PGN này.'
        );
      } else {
        setStagedPuzzles((prev) => [...prev, ...parsed]);
        setHwSuccess(`Đã đọc thành công ${parsed.length} thế cờ từ file "${file.name}".`);
        setTimeout(() => setHwSuccess(''), 4000);
      }
    } catch {
      setHwError('Không đọc được file PGN.');
    }
    e.target.value = '';
  };

  const handlePublishHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    setHwError('');

    if (!hwTitle.trim()) {
      setHwError('Vui lòng nhập tiêu đề đợt Bài tập về nhà.');
      return;
    }

    if (stagedPuzzles.length === 0 && !hwPdfFile && !hwExternalUrl.trim()) {
      setHwError(
        'Vui lòng thêm ít nhất 1 thế cờ (FEN/PGN), hoặc tải lên file PDF, hoặc đính kèm đường link bài tập.'
      );
      return;
    }

    setSavingHw(true);
    try {
      let pdfMeta: HomeworkAssignment['pdfAttachment'] = undefined;
      if (hwPdfFile) {
        const uploaded = await uploadHomeworkPdfToSupabase(hwPdfFile);
        const fileId = `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        if (uploaded) {
          pdfMeta = {
            fileId,
            fileName: hwPdfFile.name,
            fileSize: hwPdfFile.size,
            pdfUrl: uploaded.pdfUrl,
            pdfPath: uploaded.pdfPath,
          };
        } else {
          await saveHomeworkPdfBlob(fileId, hwPdfFile);
          pdfMeta = {
            fileId,
            fileName: hwPdfFile.name,
            fileSize: hwPdfFile.size,
          };
        }
      }

      const newAssignment: HomeworkAssignment = {
        id: `hw-${Date.now()}`,
        title: hwTitle.trim(),
        description: hwDesc.trim(),
        dueDate: hwDueDate.trim() || undefined,
        externalUrl: hwExternalUrl.trim() || undefined,
        pdfAttachment: pdfMeta,
        puzzles: stagedPuzzles,
        createdAt: new Date().toISOString(),
      };

      await onPublishHomework(newAssignment);
      setHwTitle('');
      setHwDueDate('');
      setHwDesc('');
      setHwExternalUrl('');
      setHwPdfFile(null);
      setStagedPuzzles([]);
      setHwSuccess('Đã lưu và giao Bài tập về nhà lên CSDL Supabase thành công!');
      setTimeout(() => setHwSuccess(''), 4000);
    } catch {
      setHwError('Không thể lưu Bài tập về nhà. Vui lòng thử lại.');
    } finally {
      setSavingHw(false);
    }
  };

  const handleDeleteHomework = async (hw: HomeworkAssignment) => {
    if (hw.pdfAttachment?.fileId && !hw.pdfAttachment.pdfUrl) {
      await deleteHomeworkPdfBlob(hw.pdfAttachment.fileId);
    }
    await onDeleteHomework(hw);
    setConfirmDeleteHwId(null);
  };

  // 4. Opening Study Importer State (Lichess Study Link / PGN)
  const [studyUrlInput, setStudyUrlInput] = useState('');
  const [studyTitleInput, setStudyTitleInput] = useState('');
  const [studyDescInput, setStudyDescInput] = useState('');
  const [studyApiToken, setStudyApiToken] = useState('');
  const [importingStudy, setImportingStudy] = useState(false);
  const [syncingStudyId, setSyncingStudyId] = useState<string | null>(null);
  const [studyError, setStudyError] = useState('');
  const [studySuccess, setStudySuccess] = useState('');
  const [confirmDeleteStudyId, setConfirmDeleteStudyId] = useState<string | null>(null);

  const handleImportLichessStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudyError('');
    setStudySuccess('');

    if (!studyUrlInput.trim()) {
      setStudyError('Vui lòng dán đường link Lichess Study (VD: https://lichess.org/study/mBnohmxm).');
      return;
    }

    setImportingStudy(true);
    const res = await fetchLichessStudyFromUrl({
      urlOrId: studyUrlInput.trim(),
      customTitle: studyTitleInput.trim() || undefined,
      customDescription: studyDescInput.trim() || undefined,
      apiToken: studyApiToken.trim() || undefined,
    });
    setImportingStudy(false);

    if (!res.ok) {
      setStudyError(res.error);
      return;
    }

    await onUpsertOpeningStudy(res.study);
    setStudyUrlInput('');
    setStudyTitleInput('');
    setStudyDescInput('');
    setStudySuccess(
      `Đã nhập thành công "${res.study.title}" (${res.study.chapters.length} chương) lên hệ thống!`
    );
    setTimeout(() => setStudySuccess(''), 5000);
  };

  const handleUploadOpeningPgnFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setStudyError('');
    setStudySuccess('');
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const pgnText = await file.text();
      const parsed = parseOpeningStudyFromPgn({
        pgnText,
        customTitle: studyTitleInput.trim() || file.name.replace(/\.pgn$/i, ''),
        customDescription: studyDescInput.trim() || undefined,
      });

      if (!parsed) {
        setStudyError('File PGN không chứa chương khai cuộc hợp lệ.');
      } else {
        await onUpsertOpeningStudy(parsed);
        setStudyTitleInput('');
        setStudyDescInput('');
        setStudySuccess(
          `Đã tải lên chuyên đề "${parsed.title}" (${parsed.chapters.length} chương) từ file PGN!`
        );
        setTimeout(() => setStudySuccess(''), 5000);
      }
    } catch {
      setStudyError('Không thể đọc file PGN.');
    }
    e.target.value = '';
  };

  const handleResyncStudyFromLichess = async (study: OpeningStudy) => {
    if (!study.lichessStudyId && !study.lichessUrl) return;
    setStudyError('');
    setStudySuccess('');
    setSyncingStudyId(study.id);

    const res = await fetchLichessStudyFromUrl({
      urlOrId: study.lichessUrl || study.lichessStudyId || '',
      customTitle: study.title,
      customDescription: study.description,
      apiToken: studyApiToken.trim() || undefined,
      existingStudyId: study.id,
    });
    setSyncingStudyId(null);

    if (!res.ok) {
      setStudyError(res.error);
      return;
    }

    await onUpsertOpeningStudy(res.study);
    setStudySuccess(
      `Đã đồng bộ mới nhất "${res.study.title}" (${res.study.chapters.length} chương) từ Lichess!`
    );
    setTimeout(() => setStudySuccess(''), 4500);
  };

  // 5. Coach Password Change State
  const [oldCoachPass, setOldCoachPass] = useState('');
  const [newCoachPass, setNewCoachPass] = useState('');
  const [confirmCoachPass, setConfirmCoachPass] = useState('');
  const [passMsg, setPassMsg] = useState('');

  const handleChangeCoachPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const okOld = await verifyCoachPasswordOnline(oldCoachPass);
    if (!okOld) {
      setPassMsg('Mật khẩu HLV hiện tại không đúng.');
      return;
    }
    if (newCoachPass.trim().length < 4) {
      setPassMsg('Mật khẩu HLV mới cần ít nhất 4 ký tự.');
      return;
    }
    if (newCoachPass.trim() !== confirmCoachPass.trim()) {
      setPassMsg('Xác nhận mật khẩu mới không khớp.');
      return;
    }
    await updateCoachPasswordOnline(newCoachPass.trim());
    setOldCoachPass('');
    setNewCoachPass('');
    setConfirmCoachPass('');
    setPassMsg('Đã đồng bộ mật khẩu HLV mới lên Supabase!');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* COACH HEADER */}
      <section className="rounded-2xl p-6 bg-stone-900 text-white border border-stone-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-wood-500/25 border border-wood-400/30 text-wood-300 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Bảng Điều Khiển Vai Trò HLV</span>
            </span>
            <h1 className="text-2xl font-bold text-white">
              Quản Trị Lớp Cờ Vua — HLV Phùng Đức Việt
            </h1>
            <p className="text-xs sm:text-sm text-stone-300">
              Quản lý, sửa tên & xóa tài khoản học viên, cập nhật thông tin giải đấu và giao bài tập về nhà.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs">
              <span className="text-stone-400 block">Học viên</span>
              <span className="text-base font-bold text-white">
                {accounts.filter((a) => a.role !== 'coach').length}
              </span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs">
              <span className="text-stone-400 block">Khai cuộc</span>
              <span className="text-base font-bold text-wood-300">{openingStudies.length}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs">
              <span className="text-stone-400 block">Giải đấu</span>
              <span className="text-base font-bold text-wood-300">{tournaments.length}</span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-stone-800 border border-stone-700 text-xs">
              <span className="text-stone-400 block">Bài về nhà</span>
              <span className="text-base font-bold text-wood-300">{homeworks.length}</span>
            </div>
          </div>
        </div>

        {/* SUB-NAVIGATION TABS */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-stone-800">
          <button
            type="button"
            onClick={() => setSection('accounts')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
              section === 'accounts'
                ? 'bg-wood-600 text-white'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Quản lý tài khoản</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('openings')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
              section === 'openings'
                ? 'bg-wood-600 text-white'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>Quản lý Khai cuộc (Lichess Study)</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('tournaments')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
              section === 'tournaments'
                ? 'bg-wood-600 text-white'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Cập nhật Giải đấu</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('homeworks')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
              section === 'homeworks'
                ? 'bg-wood-600 text-white'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Up Bài tập về nhà</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('security')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors ${
              section === 'security'
                ? 'bg-wood-600 text-white'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Đổi mật khẩu HLV</span>
          </button>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 1. QUẢN LÝ & XÓA TÀI KHOẢN HỌC VIÊN */}
      {/* ================================================================= */}
      {section === 'accounts' && (
        <section className="card-clean p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Danh Sách Tài Khoản Học Viên ({studentAccounts.length})
              </h2>
              <p className="text-xs text-stone-500">
                HLV có quyền sửa tên hiển thị, kiểm tra tiến độ hàng ngày và xóa tài khoản học viên khỏi hệ thống.
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={accountQuery}
                onChange={(e) => setAccountQuery(e.target.value)}
                placeholder="Tìm tên hoặc username..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-xs sm:text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>
          </div>

          {studentAccounts.length === 0 ? (
            <div className="p-10 text-center rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-500">
              Chưa có tài khoản học viên nào phù hợp.
            </div>
          ) : (
            <div className="space-y-2.5">
              {studentAccounts.map((acc) => {
                const doneToday = (acc.profile.dailyCompletedByDate[todayStr] || []).length;
                const hwSolvedCount =
                  acc.profile.completedHomeworkIds.length +
                  acc.profile.completedHomeworkPuzzleIds.length;
                const isConfirming = confirmDeleteAccId === acc.id;
                const isEditingName = editingNameAccId === acc.id;
                const isSavingName = savingNameAccId === acc.id;

                return (
                  <div
                    key={acc.id}
                    className="p-4 rounded-xl border border-stone-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
                        {(acc.profile.name[0] || 'K').toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {isEditingName ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleSaveStudentName(acc);
                              }}
                              className="flex flex-wrap items-center gap-1.5"
                            >
                              <input
                                type="text"
                                autoFocus
                                maxLength={32}
                                value={editingNameInput}
                                onChange={(e) => setEditingNameInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    setEditingNameAccId(null);
                                  }
                                }}
                                placeholder="Nhập tên học viên..."
                                className="px-2.5 py-1 rounded-lg border border-wood-500 focus:outline-none text-sm font-bold text-stone-900 w-44 sm:w-52"
                              />
                              <button
                                type="submit"
                                disabled={isSavingName || !editingNameInput.trim()}
                                className="px-2.5 py-1 rounded-lg bg-wood-600 hover:bg-wood-700 text-white text-xs font-bold disabled:opacity-50"
                              >
                                {isSavingName ? 'Đang lưu...' : 'Lưu tên'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNameAccId(null)}
                                className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold"
                              >
                                Hủy
                              </button>
                            </form>
                          ) : (
                            <>
                              <p className="font-bold text-sm text-stone-900">
                                {acc.profile.name}
                              </p>
                              {savedNameAccId === acc.id && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Đã đổi tên</span>
                                </span>
                              )}
                            </>
                          )}
                          <a
                            href={acc.profileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-wood-50 border border-wood-200 text-wood-800 text-xs font-semibold hover:underline"
                          >
                            <span>
                              {acc.platform === 'lichess' ? 'Lichess' : 'Chess.com'} • @
                              {acc.platformUsername}
                            </span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 mt-1">
                          <span className="inline-flex items-center gap-1 font-semibold text-stone-800">
                            <Star className="w-3.5 h-3.5 fill-wood-500 text-wood-500" />
                            {acc.profile.totalStars} Sao
                          </span>
                          <span>• Nhiệm vụ hôm nay: {doneToday}/5</span>
                          <span>• Bài nâng cao: {acc.profile.solvedAdvancedPuzzleIds.length} (+{acc.profile.solvedAdvancedPuzzleIds.length * 10} Sao)</span>
                          <span>• Bài tự chọn: {acc.profile.solvedPuzzleIds.length} (+{acc.profile.solvedPuzzleIds.length} Sao)</span>
                          <span>• Bài về nhà đã làm: {hwSolvedCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-end md:self-center shrink-0">
                      {!isEditingName && (
                        <button
                          type="button"
                          onClick={() => handleStartEditName(acc)}
                          className="px-3 py-2 rounded-xl border border-stone-300 hover:bg-wood-50 text-stone-800 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-wood-700" />
                          <span>Sửa tên</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          void handleToggleStudentHistory(acc.id);
                        }}
                        className="px-3 py-2 rounded-xl border border-stone-300 hover:bg-wood-50 text-stone-800 text-xs font-semibold transition-colors"
                      >
                        {viewingHistoryAccId === acc.id ? 'Đóng lịch sử' : 'Lịch sử làm bài'}
                      </button>

                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteAccount(acc.id);
                              setConfirmDeleteAccId(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-bold"
                          >
                            Xác nhận xóa vĩnh viễn
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAccId(null)}
                            className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold"
                          >
                            Hủy
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAccId(acc.id)}
                          className="px-3 py-2 rounded-xl border border-stone-300 hover:bg-stone-900 hover:text-white hover:border-stone-900 text-stone-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa tài khoản</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewingHistoryAccId && (
            <div className="p-4 rounded-xl bg-wood-50/60 border border-wood-200 space-y-2.5">
              <h3 className="text-sm font-bold text-stone-900">
                Lịch sử làm bài gần nhất —{' '}
                {studentAccounts.find((s) => s.id === viewingHistoryAccId)?.profile.name || viewingHistoryAccId}
              </h3>
              {loadingStudentHistory ? (
                <p className="text-xs text-stone-500">Đang tải lịch sử từ Supabase...</p>
              ) : studentHistory.length === 0 ? (
                <p className="text-xs text-stone-500">Học viên này chưa có bản ghi lịch sử làm bài nào.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {studentHistory.map((h) => (
                    <div
                      key={h.id}
                      className="px-3 py-2 rounded-lg bg-white border border-stone-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium text-stone-800 truncate">
                        <strong>
                          [
                          {h.mode === 'daily'
                            ? 'Nhiệm vụ ngày'
                            : h.mode === 'homework'
                            ? 'Bài về nhà'
                            : h.mode === 'advanced'
                            ? 'Bài nâng cao'
                            : h.mode === 'opening'
                            ? 'Khai cuộc'
                            : 'Tự chọn'}
                          ]
                        </strong>{' '}
                        {h.puzzleTitle}
                      </span>
                      <span className="text-stone-500 shrink-0">
                        {h.starsEarned > 0 ? `+${h.starsEarned} Sao • ` : ''}
                        {new Date(h.solvedAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* 1B. QUẢN LÝ KHAI CUỘC TỪ LINK LICHESS STUDY / PGN */}
      {/* ================================================================= */}
      {section === 'openings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => {
              void handleImportLichessStudy(e);
            }}
            className="lg:col-span-5 card-clean p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-stone-900">
                Nhập Nghiên Cứu Khai Cuộc Từ Lichess Study
              </h2>
              <p className="text-xs text-stone-500 leading-relaxed">
                Dán link Lichess Study (ở chế độ Public hoặc Unlisted) — hệ thống tự động lấy toàn bộ các chương, nước đi, nhánh phụ, lời bình và mũi tên màu của HLV.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Đường link Lichess Study *
              </label>
              <input
                type="text"
                value={studyUrlInput}
                onChange={(e) => setStudyUrlInput(e.target.value)}
                placeholder="VD: https://lichess.org/study/mBnohmxm"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Tên chuyên đề hiển thị trên web (để trống sẽ lấy theo Lichess)
              </label>
              <input
                type="text"
                value={studyTitleInput}
                onChange={(e) => setStudyTitleInput(e.target.value)}
                placeholder="VD: Phòng Thủ Caro-Kann — Thầy Việt"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Mô tả ngắn cho học viên (tùy chọn)
              </label>
              <textarea
                rows={2}
                value={studyDescInput}
                onChange={(e) => setStudyDescInput(e.target.value)}
                placeholder="Giới thiệu mục tiêu chuyên đề khai cuộc này..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-500 mb-1">
                Lichess API Token (chỉ cần nếu Study để chế độ Private)
              </label>
              <input
                type="password"
                value={studyApiToken}
                onChange={(e) => setStudyApiToken(e.target.value)}
                placeholder="Tùy chọn: lip_..."
                className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-xs focus:border-wood-600 focus:outline-none"
              />
            </div>

            {studyError && (
              <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-800">
                {studyError}
              </div>
            )}

            {studySuccess && (
              <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 text-xs font-semibold text-wood-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{studySuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={importingStudy}
              className="w-full btn-brown py-3 text-sm flex items-center justify-center gap-2"
            >
              {importingStudy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tải các chương từ Lichess...</span>
                </>
              ) : (
                <>
                  <Compass className="w-4 h-4" />
                  <span>Lấy từ Lichess Study & Xuất bản</span>
                </>
              )}
            </button>

            <div className="pt-2 border-t border-stone-200 flex items-center justify-between gap-2">
              <span className="text-xs text-stone-500">
                Hoặc nhập từ file .PGN máy tính:
              </span>
              <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>Tải file .PGN</span>
                <input
                  type="file"
                  accept=".pgn,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadOpeningPgnFile(e);
                  }}
                />
              </label>
            </div>
          </form>

          {/* Existing Opening Studies */}
          <div className="lg:col-span-7 card-clean p-6 space-y-4">
            <h2 className="text-lg font-bold text-stone-900">
              Thư Viện Chuyên Đề Khai Cuộc Hiện Có ({openingStudies.length})
            </h2>

            {openingStudies.length === 0 ? (
              <div className="p-10 text-center rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-500">
                Chưa có chuyên đề khai cuộc nào.
              </div>
            ) : (
              <div className="space-y-3">
                {openingStudies.map((st) => (
                  <div
                    key={st.id}
                    className="p-4 rounded-xl border border-stone-200 bg-white space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-stone-900 text-white text-[11px] font-bold">
                            {st.side === 'black'
                              ? 'Quân Đen'
                              : st.side === 'white'
                              ? 'Quân Trắng'
                              : 'Trắng & Đen'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-wood-100 text-wood-800 text-[11px] font-bold">
                            {st.chapters.length} chương
                          </span>
                          {st.lichessUrl && (
                            <a
                              href={st.lichessUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-wood-700 hover:underline"
                            >
                              <span>Lichess ({st.lichessStudyId})</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-stone-900">{st.title}</h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {(st.lichessStudyId || st.lichessUrl) && (
                          <button
                            type="button"
                            disabled={syncingStudyId === st.id}
                            onClick={() => {
                              void handleResyncStudyFromLichess(st);
                            }}
                            title="Cập nhật chương & mũi tên mới nhất từ Lichess"
                            className="px-2.5 py-1.5 rounded-lg border border-stone-300 hover:bg-wood-50 text-xs font-semibold text-stone-800 flex items-center gap-1 disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                syncingStudyId === st.id ? 'animate-spin' : ''
                              }`}
                            />
                            <span>Đồng bộ Lichess</span>
                          </button>
                        )}

                        {confirmDeleteStudyId === st.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                void onDeleteOpeningStudy(st.id);
                                setConfirmDeleteStudyId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-bold"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStudyId(null)}
                              className="px-2 py-1.5 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold"
                            >
                              Hủy
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStudyId(st.id)}
                            className="p-1.5 rounded-lg border border-stone-300 hover:bg-stone-900 hover:text-white text-stone-600"
                            title="Xóa chuyên đề"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-stone-600 leading-relaxed">
                      {st.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {st.chapters.map((ch, idx) => (
                        <span
                          key={ch.id}
                          className="px-2 py-0.5 rounded-md bg-stone-50 border border-stone-200 text-[11px] font-medium text-stone-700"
                        >
                          {idx + 1}. {ch.title}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. CẬP NHẬT THÔNG TIN GIẢI ĐẤU */}
      {/* ================================================================= */}
      {section === 'tournaments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitTournament}
            className="lg:col-span-5 card-clean p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">
                {editingTourId ? 'Chỉnh Sửa Giải Đấu' : 'Đăng Thông Tin Giải Đấu Mới'}
              </h2>
              {editingTourId && (
                <button
                  type="button"
                  onClick={resetTourForm}
                  className="text-xs font-semibold text-wood-700 hover:underline"
                >
                  + Tạo mới
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Tên giải đấu *
              </label>
              <input
                type="text"
                required
                value={tourTitle}
                onChange={(e) => setTourTitle(e.target.value)}
                placeholder="VD: Giải Cờ Vua Mùa Đông CLB HLV Phùng Đức Việt"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Thời gian thi đấu *
                </label>
                <input
                  type="text"
                  required
                  value={tourDateText}
                  onChange={(e) => setTourDateText(e.target.value)}
                  placeholder="VD: 08:30 • Chủ nhật 20/12/2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Trạng thái
                </label>
                <select
                  value={tourStatus}
                  onChange={(e) => setTourStatus(e.target.value as TournamentStatus)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white focus:border-wood-600 focus:outline-none"
                >
                  <option value="upcoming">Sắp diễn ra</option>
                  <option value="ongoing">Đang diễn ra</option>
                  <option value="finished">Đã kết thúc</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Địa điểm / Nền tảng
                </label>
                <input
                  type="text"
                  value={tourLocation}
                  onChange={(e) => setTourLocation(e.target.value)}
                  placeholder="VD: Lichess.org hoặc Trực tiếp tại CLB"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Thể thức thi đấu
                </label>
                <input
                  type="text"
                  value={tourFormat}
                  onChange={(e) => setTourFormat(e.target.value)}
                  placeholder="VD: Cờ nhanh 10+5 • 7 ván Thụy Sĩ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Link phòng giải / Link đăng ký (tùy chọn)
              </label>
              <input
                type="url"
                value={tourRegUrl}
                onChange={(e) => setTourRegUrl(e.target.value)}
                placeholder="https://lichess.org/tournament/..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Nội dung chi tiết / Điều lệ / Kết quả
              </label>
              <textarea
                rows={3}
                value={tourDesc}
                onChange={(e) => setTourDesc(e.target.value)}
                placeholder="Nhập thông báo, điều lệ, cơ cấu giải thưởng hoặc bảng vàng kết quả..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            {tourNotice && (
              <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 text-xs font-semibold text-wood-800">
                {tourNotice}
              </div>
            )}

            <button
              type="submit"
              className="w-full btn-brown py-3 text-sm flex items-center justify-center gap-2"
            >
              <Trophy className="w-4 h-4" />
              <span>
                {editingTourId ? 'Lưu cập nhật Giải đấu' : 'Đăng thông tin Giải đấu'}
              </span>
            </button>
          </form>

          {/* Existing Tournaments */}
          <div className="lg:col-span-7 card-clean p-6 space-y-4">
            <h2 className="text-lg font-bold text-stone-900">
              Danh Sách Giải Đấu Hiện Có ({tournaments.length})
            </h2>

            {tournaments.length === 0 ? (
              <div className="p-10 text-center rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-500">
                Chưa có thông tin giải đấu nào.
              </div>
            ) : (
              <div className="space-y-3">
                {tournaments.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 rounded-xl border border-stone-200 bg-white space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold mb-1 ${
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
                        <h3 className="text-base font-bold text-stone-900">{t.title}</h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditTournament(t)}
                          className="px-2.5 py-1.5 rounded-lg border border-stone-300 hover:bg-wood-50 text-xs font-semibold text-stone-800 flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>

                        {confirmDeleteTourId === t.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteTournament(t.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-bold"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTourId(null)}
                              className="px-2 py-1.5 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold"
                            >
                              Hủy
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTourId(t.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-900 hover:text-white text-xs font-semibold text-stone-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-stone-600 flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        <strong>Thời gian:</strong> {t.dateText}
                      </span>
                      <span>
                        <strong>Địa điểm:</strong> {t.location}
                      </span>
                      <span>
                        <strong>Thể thức:</strong> {t.format}
                      </span>
                    </div>

                    {t.description && (
                      <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-line">
                        {t.description}
                      </p>
                    )}

                    {t.registrationUrl && (
                      <a
                        href={t.registrationUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-wood-700 hover:underline"
                      >
                        <span>Mở link phòng giải / đăng ký</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. UP BÀI TẬP VỀ NHÀ (FEN / PGN / PDF / LINK) */}
      {/* ================================================================= */}
      {section === 'homeworks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => {
              void handlePublishHomework(e);
            }}
            className="lg:col-span-6 card-clean p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Giao & Upload Bài Tập Về Nhà Mới
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Tiêu đề đợt Bài tập về nhà *
                </label>
                <input
                  type="text"
                  required
                  value={hwTitle}
                  onChange={(e) => setHwTitle(e.target.value)}
                  placeholder="VD: Bài tập về nhà Tuần 1 — Đòn Ghim & Chiếu hết"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Hạn nộp (tùy chọn)
                </label>
                <input
                  type="text"
                  value={hwDueDate}
                  onChange={(e) => setHwDueDate(e.target.value)}
                  placeholder="VD: 15/12/2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Dặn dò / Hướng dẫn của HLV
              </label>
              <textarea
                rows={2}
                value={hwDesc}
                onChange={(e) => setHwDesc(e.target.value)}
                placeholder="Ghi chú yêu cầu cho học viên trước khi làm bài..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            {/* OPTION A: UPLOAD PDF FILE OR EXTERNAL LINK */}
            <div className="p-4 rounded-xl bg-wood-50 border border-stone-200 space-y-3">
              <div className="text-xs font-bold text-stone-900 uppercase tracking-wide">
                1. Đính kèm File Sách / Phiếu Bài Tập PDF hoặc Link (tùy chọn)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-wood-400 bg-white hover:bg-wood-50 text-xs font-semibold text-stone-800 flex items-center justify-center gap-2">
                  <Upload className="w-4 h-4 text-wood-700 shrink-0" />
                  <span className="truncate">
                    {hwPdfFile ? hwPdfFile.name : 'Chọn file bài tập .PDF'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => setHwPdfFile(e.target.files?.[0] || null)}
                  />
                </label>

                <input
                  type="url"
                  value={hwExternalUrl}
                  onChange={(e) => setHwExternalUrl(e.target.value)}
                  placeholder="Hoặc dán link Lichess Study / Drive..."
                  className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs sm:text-sm focus:border-wood-600 focus:outline-none"
                />
              </div>
              {hwPdfFile && (
                <div className="flex items-center justify-between text-xs text-wood-800 bg-white px-3 py-1.5 rounded-lg border border-wood-200">
                  <span className="truncate">
                    Đã chọn PDF: <strong>{hwPdfFile.name}</strong> (
                    {(hwPdfFile.size / 1024 / 1024).toFixed(2)} MB)
                  </span>
                  <button
                    type="button"
                    onClick={() => setHwPdfFile(null)}
                    className="text-stone-500 hover:text-stone-900 font-bold ml-2"
                  >
                    Gỡ
                  </button>
                </div>
              )}
            </div>

            {/* OPTION B: INTERACTIVE CHESS PUZZLES (PGN UPLOAD OR MANUAL FEN) */}
            <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-900 uppercase tracking-wide">
                  2. Thế cờ giải trực tiếp trên bàn cờ ({stagedPuzzles.length} bài)
                </span>

                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Nhập hàng loạt từ file .PGN</span>
                  <input
                    type="file"
                    accept=".pgn,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      void handlePgnFileUpload(e);
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={pzTitleInput}
                  onChange={(e) => setPzTitleInput(e.target.value)}
                  placeholder="Tên bài (VD: Bài 1 - Đòn ghim)"
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:border-wood-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={pzInstInput}
                  onChange={(e) => setPzInstInput(e.target.value)}
                  placeholder="Yêu cầu (để trống sẽ tự tạo)"
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs focus:border-wood-600 focus:outline-none"
                />
              </div>

              <input
                type="text"
                value={fenInput}
                onChange={(e) => setFenInput(e.target.value)}
                placeholder="Dán mã FEN thế cờ (VD: 6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1)"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-mono focus:border-wood-600 focus:outline-none"
              />

              <div className="flex gap-2">
                <input
                  type="text"
                  value={solInput}
                  onChange={(e) => setSolInput(e.target.value)}
                  placeholder="Chuỗi nước đi lời giải (VD: Rd8# hoặc Bxf6+ Kxf6 Rxd5)"
                  className="flex-1 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-mono focus:border-wood-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSingleFenPuzzle}
                  className="px-3.5 py-2 rounded-lg bg-wood-600 hover:bg-wood-700 text-white text-xs font-bold flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm thế cờ</span>
                </button>
              </div>

              {stagedPuzzles.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                  {stagedPuzzles.map((pz, idx) => (
                    <div
                      key={pz.id}
                      className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate font-medium text-stone-800">
                        <strong>#{idx + 1}</strong> {pz.title} ({pz.solutionMoves.join(' → ')})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setStagedPuzzles((prev) => prev.filter((item) => item.id !== pz.id))
                        }
                        className="text-stone-400 hover:text-stone-900 font-bold"
                      >
                        Xóa
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {hwError && (
              <div className="p-3 rounded-xl bg-stone-100 border border-stone-300 text-xs font-semibold text-stone-800">
                {hwError}
              </div>
            )}

            {hwSuccess && (
              <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 text-xs font-semibold text-wood-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{hwSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingHw}
              className="w-full btn-brown py-3 text-sm flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>{savingHw ? 'Đang lưu bài tập...' : 'Xuất bản & Giao Bài Tập Về Nhà'}</span>
            </button>
          </form>

          {/* Existing Published Homeworks */}
          <div className="lg:col-span-6 card-clean p-6 space-y-4">
            <h2 className="text-lg font-bold text-stone-900">
              Bài Tập Về Nhà Đã Giao ({homeworks.length})
            </h2>

            {homeworks.length === 0 ? (
              <div className="p-10 text-center rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-500">
                Chưa có đợt bài tập về nhà nào được giao.
              </div>
            ) : (
              <div className="space-y-3">
                {homeworks.map((hw) => (
                  <div
                    key={hw.id}
                    className="p-4 rounded-xl border border-stone-200 bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-stone-900">{hw.title}</h3>
                        {hw.dueDate && (
                          <span className="text-xs font-semibold text-wood-700">
                            Hạn nộp: {hw.dueDate}
                          </span>
                        )}
                      </div>

                      {confirmDeleteHwId === hw.id ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              void handleDeleteHomework(hw);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-stone-900 text-white text-xs font-bold"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteHwId(null)}
                            className="px-2 py-1 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteHwId(hw.id)}
                          className="p-2 rounded-lg border border-stone-300 hover:bg-stone-900 hover:text-white text-stone-600 transition-colors"
                          title="Xóa đợt bài tập này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {hw.description && (
                      <p className="text-xs text-stone-600 leading-relaxed">
                        {hw.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {hw.puzzles.length > 0 && (
                        <span className="px-2.5 py-0.5 rounded bg-stone-900 text-white text-xs font-semibold">
                          {hw.puzzles.length} thế cờ tương tác
                        </span>
                      )}
                      {hw.pdfAttachment && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-wood-100 text-wood-800 text-xs font-semibold">
                          <FileText className="w-3 h-3" />
                          <span>PDF: {hw.pdfAttachment.fileName}</span>
                        </span>
                      )}
                      {hw.externalUrl && (
                        <a
                          href={hw.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-stone-100 text-stone-800 text-xs font-semibold hover:underline"
                        >
                          <span>Link tài liệu</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. ĐỔI MẬT KHẨU HLV */}
      {/* ================================================================= */}
      {section === 'security' && (
        <section className="card-clean p-6 max-w-md space-y-4">
          <h2 className="text-lg font-bold text-stone-900">
            Đổi Mật Khẩu Đăng Nhập Vai Trò HLV
          </h2>
          <form onSubmit={handleChangeCoachPassword} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Mật khẩu HLV hiện tại
              </label>
              <input
                type="password"
                required
                value={oldCoachPass}
                onChange={(e) => setOldCoachPass(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Mật khẩu HLV mới
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={newCoachPass}
                onChange={(e) => setNewCoachPass(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Xác nhận mật khẩu mới
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={confirmCoachPass}
                onChange={(e) => setConfirmCoachPass(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            {passMsg && (
              <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 text-xs font-semibold text-stone-900">
                {passMsg}
              </div>
            )}

            <button type="submit" className="btn-black px-5 py-2.5 text-sm">
              Cập nhật mật khẩu HLV
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
