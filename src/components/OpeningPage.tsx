import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Compass,
  Copy,
  Edit3,
  Eraser,
  ExternalLink,
  FileText,
  GitBranch,
  GraduationCap,
  Link2,
  Loader2,
  MessageSquareText,
  MousePointer,
  Pause,
  PenLine,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Square as SquareIcon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AnnotationColorCode,
  KidProfile,
  MoveNag,
  OpeningArrow,
  OpeningChapter,
  OpeningHighlight,
  OpeningMoveNode,
  OpeningStudy,
} from '../types';
import {
  arrowColorToCss,
  createNewOpeningChapter,
  createNewOpeningStudy,
  deleteMoveSubtreeInChapter,
  exportChapterToPgn,
  fetchLichessStudyFromUrl,
  findNodePathById,
  getChapterMainLine,
  highlightColorToCss,
  isVariationBranchStart,
  parseOpeningStudyFromPgn,
  promoteVariationNodeInChapter,
  recordMoveInChapter,
  STANDARD_START_FEN,
  updateMoveNodeInChapter,
} from '../utils/openingStudies';
import {
  extractPromotionChar,
  isLegalPawnPromotionFen,
  PendingPromotion,
  PromotionPieceChar,
} from '../utils/promotion';
import { soundEngine } from '../utils/sound';

interface OpeningPageProps {
  studies: OpeningStudy[];
  profile: KidProfile;
  isCoach: boolean;
  onUpsertStudy: (study: OpeningStudy) => Promise<void> | void;
  onDeleteStudy: (studyId: string) => Promise<void> | void;
}

type WorkspaceMode = 'edit' | 'learn';
type BoardTool = 'move' | 'arrow' | 'square';

const NAG_OPTIONS: Array<{ value: MoveNag; label: string; colorClass: string }> = [
  { value: '!', label: '! Nước hay', colorClass: 'text-sky-700 bg-sky-50 border-sky-200' },
  { value: '!!', label: '!! Thiên tài', colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  { value: '!?', label: '!? Đáng chú ý', colorClass: 'text-violet-700 bg-violet-50 border-violet-200' },
  { value: '?!', label: '?! Nghi vấn', colorClass: 'text-amber-700 bg-amber-50 border-amber-200' },
  { value: '?', label: '? Sai lầm', colorClass: 'text-orange-700 bg-orange-50 border-orange-200' },
  { value: '??', label: '?? Ngớ ngẩn', colorClass: 'text-red-700 bg-red-50 border-red-200' },
];

const COLOR_PALETTE: Array<{
  code: AnnotationColorCode;
  label: string;
  dotClass: string;
}> = [
  { code: 'G', label: 'Xanh lá', dotClass: 'bg-green-600' },
  { code: 'R', label: 'Đỏ', dotClass: 'bg-red-600' },
  { code: 'Y', label: 'Vàng', dotClass: 'bg-amber-500' },
  { code: 'B', label: 'Xanh dương', dotClass: 'bg-blue-600' },
];

export const OpeningPage: React.FC<OpeningPageProps> = ({
  studies,
  profile,
  isCoach,
  onUpsertStudy,
  onDeleteStudy,
}) => {
  const [selectedStudyId, setSelectedStudyId] = useState<string | null>(null);

  const activeStudy = useMemo(
    () => studies.find((s) => s.id === selectedStudyId) || null,
    [studies, selectedStudyId]
  );

  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [mode, setMode] = useState<WorkspaceMode>(() => (isCoach ? 'edit' : 'learn'));
  const [boardFlipped, setBoardFlipped] = useState(false);

  // =========================================================================
  // STUDY CREATION / EDITING / IMPORT STATE
  // =========================================================================
  const [showCreateStudyModal, setShowCreateStudyModal] = useState(false);
  const [newStudyTitle, setNewStudyTitle] = useState('');
  const [newStudySide, setNewStudySide] = useState<'white' | 'black' | 'both'>('white');
  const [newStudyDesc, setNewStudyDesc] = useState('');
  const [newStudyFirstChTitle, setNewStudyFirstChTitle] = useState(
    'Chương 1: Ý tưởng cơ bản'
  );
  const [newStudyFirstChNotes, setNewStudyFirstChNotes] = useState('');
  const [newStudyLichessUrl, setNewStudyLichessUrl] = useState('');
  const [creatingFromLichess, setCreatingFromLichess] = useState(false);
  const [createStudyError, setCreateStudyError] = useState('');

  // Quick Lichess link / PGN conversion bar
  const [importUrl, setImportUrl] = useState('');
  const [importTitle, setImportTitle] = useState('');
  const [importingLichess, setImportingLichess] = useState(false);
  const [importError, setImportError] = useState('');
  const [resyncingActiveStudy, setResyncingActiveStudy] = useState(false);

  // Edit existing study metadata
  const [editingStudyMetaId, setEditingStudyMetaId] = useState<string | null>(null);
  const [editStudyTitle, setEditStudyTitle] = useState('');
  const [editStudyDesc, setEditStudyDesc] = useState('');
  const [editStudySide, setEditStudySide] = useState<'white' | 'black' | 'both'>('white');
  const [confirmDeleteStudyId, setConfirmDeleteStudyId] = useState<string | null>(null);

  // =========================================================================
  // CHAPTER CREATION / EDITING STATE
  // =========================================================================
  const [showAddChapterForm, setShowAddChapterForm] = useState(false);
  const [chFormTitle, setChFormTitle] = useState('');
  const [chFormSubtitle, setChFormSubtitle] = useState('');
  const [chFormOrientation, setChFormOrientation] = useState<'white' | 'black'>('white');
  const [chFormInitType, setChFormInitType] = useState<
    'standard' | 'lichess' | 'fen' | 'pgn'
  >('standard');
  const [chFormFen, setChFormFen] = useState(STANDARD_START_FEN);
  const [chFormPgn, setChFormPgn] = useState('');
  const [chFormLichessUrl, setChFormLichessUrl] = useState('');
  const [chFormConvertingLichess, setChFormConvertingLichess] = useState(false);
  const [chFormNotes, setChFormNotes] = useState('');
  const [chFormError, setChFormError] = useState('');

  const [editingChapterMetaId, setEditingChapterMetaId] = useState<string | null>(null);
  const [editChTitle, setEditChTitle] = useState('');
  const [editChSubtitle, setEditChSubtitle] = useState('');
  const [editChOrientation, setEditChOrientation] = useState<'white' | 'black'>('white');
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(
    null
  );

  // Save indicator & PGN copy feedback
  const [saveBadgeText, setSaveBadgeText] = useState<string>('');
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [confirmClearAllMoves, setConfirmClearAllMoves] = useState(false);

  // =========================================================================
  // BOARD TOOLS & ACTIVE MOVE PATH (EDIT + LEARN MODES)
  // =========================================================================
  const [activePathIds, setActivePathIds] = useState<string[]>([]);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [selectedPieceSq, setSelectedPieceSq] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);

  // Coach drawing tools (Arrows & Highlighted Squares)
  const [boardTool, setBoardTool] = useState<BoardTool>('move');
  const [drawColor, setDrawColor] = useState<AnnotationColorCode>('G');
  const [arrowStartSq, setArrowStartSq] = useState<Square | null>(null);

  // Controlled drafts for instant typing in Coach comment & chapter notes
  const [moveCommentDraft, setMoveCommentDraft] = useState('');
  const [chapterNotesDraft, setChapterNotesDraft] = useState('');
  const commentDebounceRef = useRef<number | null>(null);
  const notesDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!activeStudy) return;
    if (!activeStudy.chapters.some((c) => c.id === activeChapterId)) {
      setActiveChapterId(activeStudy.chapters[0]?.id || '');
    }
  }, [activeStudy, activeChapterId]);

  useEffect(() => {
    if (!isCoach && mode === 'edit') {
      setMode('learn');
    }
  }, [isCoach, mode]);

  const activeChapter = useMemo(() => {
    if (!activeStudy) return null;
    return (
      activeStudy.chapters.find((c) => c.id === activeChapterId) ||
      activeStudy.chapters[0] ||
      null
    );
  }, [activeStudy, activeChapterId]);

  const activePathNodes = useMemo((): OpeningMoveNode[] => {
    if (!activeChapter || activePathIds.length === 0) return [];
    const lastId = activePathIds[activePathIds.length - 1];
    return findNodePathById(activeChapter.rootMoves, lastId) || [];
  }, [activeChapter, activePathIds]);

  const currentNode =
    activePathNodes.length > 0 ? activePathNodes[activePathNodes.length - 1] : null;

  const mainLine = useMemo(
    () => (activeChapter ? getChapterMainLine(activeChapter) : []),
    [activeChapter]
  );

  // Sync comment drafts whenever chapter or selected move changes
  useEffect(() => {
    if (!activeChapter) {
      setMoveCommentDraft('');
      return;
    }
    const targetComment = currentNode
      ? currentNode.comment
      : activeChapter.initialComment;
    setMoveCommentDraft(targetComment || '');
  }, [activeChapter?.id, currentNode?.id]);

  useEffect(() => {
    setChapterNotesDraft(activeChapter?.chapterNotes || '');
  }, [activeChapter?.id]);

  const flashSavedBadge = useCallback((label = 'Đã lưu thay đổi') => {
    setSaveBadgeText(label);
    window.setTimeout(() => {
      setSaveBadgeText((prev) => (prev === label ? '' : prev));
    }, 2200);
  }, []);

  const persistUpdatedChapter = useCallback(
    (updatedChapter: OpeningChapter, badgeLabel?: string) => {
      if (!activeStudy) return;
      const updatedStudy: OpeningStudy = {
        ...activeStudy,
        chapters: activeStudy.chapters.map((c) =>
          c.id === updatedChapter.id ? updatedChapter : c
        ),
        updatedAt: new Date().toISOString(),
      };
      void onUpsertStudy(updatedStudy);
      if (badgeLabel) flashSavedBadge(badgeLabel);
    },
    [activeStudy, onUpsertStudy, flashSavedBadge]
  );

  useEffect(() => {
    setActivePathIds([]);
    setIsAutoPlaying(false);
    setSelectedPieceSq(null);
    setPendingPromotion(null);
    setArrowStartSq(null);
    setBoardFlipped(false);
    setEditingChapterMetaId(null);
    setConfirmDeleteChapterId(null);
    setConfirmClearAllMoves(false);
  }, [activeChapter?.id]);

  const handleSwitchMode = (nextMode: WorkspaceMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setIsAutoPlaying(false);
    setSelectedPieceSq(null);
    setPendingPromotion(null);
    setArrowStartSq(null);
  };

  // =========================================================================
  // STUDY CRUD & LICHESS CONVERSION HANDLERS (COACH)
  // =========================================================================
  const handleCreateBrandNewStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateStudyError('');

    if (newStudyLichessUrl.trim()) {
      setCreatingFromLichess(true);
      const res = await fetchLichessStudyFromUrl({
        urlOrId: newStudyLichessUrl.trim(),
        customTitle: newStudyTitle.trim() || undefined,
        customDescription: newStudyDesc.trim() || undefined,
      });
      setCreatingFromLichess(false);

      if (!res.ok) {
        setCreateStudyError(res.error);
        return;
      }

      const converted: OpeningStudy = {
        ...res.study,
        id: `study-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        side: newStudySide || res.study.side,
      };
      await onUpsertStudy(converted);
      setNewStudyTitle('');
      setNewStudyDesc('');
      setNewStudyLichessUrl('');
      setNewStudyFirstChTitle('Chương 1: Ý tưởng cơ bản');
      setNewStudyFirstChNotes('');
      setShowCreateStudyModal(false);
      setSelectedStudyId(converted.id);
      setActiveChapterId(converted.chapters[0]?.id || '');
      setMode('edit');
      flashSavedBadge(`Đã chuyển hóa ${converted.chapters.length} chương từ Lichess`);
      return;
    }

    if (!newStudyTitle.trim()) {
      setCreateStudyError('Vui lòng nhập tên khai cuộc (hoặc gắn link Lichess).');
      return;
    }

    const created = createNewOpeningStudy({
      title: newStudyTitle,
      description: newStudyDesc,
      side: newStudySide,
      firstChapterTitle: newStudyFirstChTitle,
      firstChapterNotes: newStudyFirstChNotes,
    });

    await onUpsertStudy(created);
    setNewStudyTitle('');
    setNewStudyDesc('');
    setNewStudyLichessUrl('');
    setNewStudyFirstChTitle('Chương 1: Ý tưởng cơ bản');
    setNewStudyFirstChNotes('');
    setShowCreateStudyModal(false);
    setSelectedStudyId(created.id);
    setActiveChapterId(created.chapters[0]?.id || '');
    setMode('edit');
    flashSavedBadge('Đã tạo khai cuộc mới');
  };

  const handleQuickImportLichessStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError('');
    if (!importUrl.trim()) {
      setImportError('Vui lòng nhập link Lichess (VD: https://lichess.org/study/mBnohmxm).');
      return;
    }

    setImportingLichess(true);
    const res = await fetchLichessStudyFromUrl({
      urlOrId: importUrl.trim(),
      customTitle: importTitle.trim() || undefined,
    });
    setImportingLichess(false);

    if (!res.ok) {
      setImportError(res.error);
      return;
    }

    await onUpsertStudy(res.study);
    setImportUrl('');
    setImportTitle('');
    setSelectedStudyId(res.study.id);
    setActiveChapterId(res.study.chapters[0]?.id || '');
    setMode(isCoach ? 'edit' : 'learn');
    flashSavedBadge('Đã chuyển hóa từ Lichess');
  };

  const handleUploadStudyPgnFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseOpeningStudyFromPgn({
        pgnText: text,
        customTitle: importTitle.trim() || file.name.replace(/\.pgn$/i, ''),
      });
      if (!parsed) {
        setImportError('Không đọc được chương khai cuộc hợp lệ từ file PGN này.');
      } else {
        await onUpsertStudy(parsed);
        setImportTitle('');
        setSelectedStudyId(parsed.id);
        setActiveChapterId(parsed.chapters[0]?.id || '');
        setMode(isCoach ? 'edit' : 'learn');
        flashSavedBadge('Đã nhập file PGN');
      }
    } catch {
      setImportError('Không thể đọc file PGN.');
    }
    e.target.value = '';
  };

  const startEditingStudyMeta = (study: OpeningStudy) => {
    setEditingStudyMetaId(study.id);
    setEditStudyTitle(study.title);
    setEditStudyDesc(study.description);
    setEditStudySide(study.side);
  };

  const handleSaveStudyMeta = async (study: OpeningStudy) => {
    if (!editStudyTitle.trim()) return;
    const updated: OpeningStudy = {
      ...study,
      title: editStudyTitle.trim(),
      description: editStudyDesc.trim(),
      side: editStudySide,
      updatedAt: new Date().toISOString(),
    };
    await onUpsertStudy(updated);
    setEditingStudyMetaId(null);
    flashSavedBadge('Đã cập nhật thông tin khai cuộc');
  };

  // =========================================================================
  // CHAPTER CRUD HANDLERS (COACH)
  // =========================================================================
  const handleOpenNewChapterForm = (defaultType: 'standard' | 'lichess' = 'standard') => {
    if (!activeStudy) return;
    const nextNum = activeStudy.chapters.length + 1;
    setChFormTitle(defaultType === 'lichess' ? '' : `Chương ${nextNum}: `);
    setChFormSubtitle('');
    setChFormOrientation(activeStudy.side === 'black' ? 'black' : 'white');
    setChFormInitType(defaultType);
    setChFormFen(STANDARD_START_FEN);
    setChFormPgn('');
    setChFormLichessUrl('');
    setChFormNotes('');
    setChFormError('');
    setShowAddChapterForm(true);
  };

  const handleResyncCurrentStudyFromLichess = async () => {
    if (!activeStudy || (!activeStudy.lichessUrl && !activeStudy.lichessStudyId)) return;
    setResyncingActiveStudy(true);
    const res = await fetchLichessStudyFromUrl({
      urlOrId: activeStudy.lichessUrl || activeStudy.lichessStudyId || '',
      customTitle: activeStudy.title,
      customDescription: activeStudy.description,
      existingStudyId: activeStudy.id,
    });
    setResyncingActiveStudy(false);

    if (!res.ok) {
      flashSavedBadge(res.error);
      return;
    }

    await onUpsertStudy(res.study);
    flashSavedBadge(`Đã đồng bộ ${res.study.chapters.length} chương từ Lichess`);
  };

  const handleCreateChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudy) return;
    setChFormError('');

    if (chFormInitType === 'lichess') {
      if (!chFormLichessUrl.trim()) {
        setChFormError(
          'Vui lòng dán link Lichess Study / Chương / Ván cờ cần chuyển hóa.'
        );
        return;
      }

      setChFormConvertingLichess(true);
      const fetched = await fetchLichessStudyFromUrl({
        urlOrId: chFormLichessUrl.trim(),
      });
      setChFormConvertingLichess(false);

      if (!fetched.ok) {
        setChFormError(fetched.error);
        return;
      }

      const importedChapters: OpeningChapter[] = fetched.study.chapters.map(
        (ch, i) => ({
          ...ch,
          id: `${activeStudy.id}-lich-${Date.now()}-${i}`,
          title:
            fetched.study.chapters.length === 1 && chFormTitle.trim()
              ? chFormTitle.trim()
              : ch.title,
          subtitle:
            fetched.study.chapters.length === 1 && chFormSubtitle.trim()
              ? chFormSubtitle.trim()
              : ch.subtitle,
          chapterNotes: chFormNotes.trim() || ch.chapterNotes,
        })
      );

      const updatedStudy: OpeningStudy = {
        ...activeStudy,
        chapters: [...activeStudy.chapters, ...importedChapters],
        updatedAt: new Date().toISOString(),
      };

      await onUpsertStudy(updatedStudy);
      setShowAddChapterForm(false);
      setActiveChapterId(importedChapters[0]?.id || activeChapterId);
      setMode('edit');
      flashSavedBadge(
        `Đã chuyển hóa ${importedChapters.length} chương từ link Lichess`
      );
      return;
    }

    const res = createNewOpeningChapter({
      title: chFormTitle.trim() || `Chương ${activeStudy.chapters.length + 1}`,
      subtitle: chFormSubtitle,
      chapterNotes: chFormNotes,
      orientation: chFormOrientation,
      initialFen: chFormInitType === 'fen' ? chFormFen : STANDARD_START_FEN,
      pgnText: chFormInitType === 'pgn' ? chFormPgn : undefined,
      studyIdPrefix: activeStudy.id,
      chapterIndex: activeStudy.chapters.length,
    });

    if (!res.ok) {
      setChFormError(res.error);
      return;
    }

    const updatedStudy: OpeningStudy = {
      ...activeStudy,
      chapters: [...activeStudy.chapters, res.chapter],
      updatedAt: new Date().toISOString(),
    };

    await onUpsertStudy(updatedStudy);
    setShowAddChapterForm(false);
    setActiveChapterId(res.chapter.id);
    setMode('edit');
    flashSavedBadge('Đã thêm chương mới');
  };

  const handleStartEditChapterMeta = (ch: OpeningChapter) => {
    setEditingChapterMetaId(ch.id);
    setEditChTitle(ch.title);
    setEditChSubtitle(ch.subtitle || '');
    setEditChOrientation(ch.orientation);
  };

  const handleSaveChapterMeta = (ch: OpeningChapter) => {
    if (!editChTitle.trim()) return;
    persistUpdatedChapter(
      {
        ...ch,
        title: editChTitle.trim(),
        subtitle: editChSubtitle.trim() || undefined,
        orientation: editChOrientation,
      },
      'Đã lưu thông tin chương'
    );
    setEditingChapterMetaId(null);
  };

  const handleReorderChapter = async (idx: number, direction: -1 | 1) => {
    if (!activeStudy) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= activeStudy.chapters.length) return;
    const nextChapters = [...activeStudy.chapters];
    const [moved] = nextChapters.splice(idx, 1);
    nextChapters.splice(targetIdx, 0, moved);

    await onUpsertStudy({
      ...activeStudy,
      chapters: nextChapters,
      updatedAt: new Date().toISOString(),
    });
    flashSavedBadge('Đã đổi thứ tự chương');
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (!activeStudy || activeStudy.chapters.length <= 1) return;
    const nextChapters = activeStudy.chapters.filter((c) => c.id !== chapterId);
    await onUpsertStudy({
      ...activeStudy,
      chapters: nextChapters,
      updatedAt: new Date().toISOString(),
    });
    setConfirmDeleteChapterId(null);
    if (activeChapterId === chapterId) {
      setActiveChapterId(nextChapters[0]?.id || '');
    }
    flashSavedBadge('Đã xóa chương');
  };

  // =========================================================================
  // ANNOTATION & TREE EDITING HANDLERS (COACH REC MODE)
  // =========================================================================
  const commitMoveComment = useCallback(
    (text: string, showToast = false) => {
      if (!activeChapter || !isCoach) return;
      if (currentNode) {
        if (currentNode.comment === text) return;
        const updated = updateMoveNodeInChapter(activeChapter, currentNode.id, (n) => ({
          ...n,
          comment: text,
        }));
        persistUpdatedChapter(updated, showToast ? 'Đã lưu chú thích nước đi' : undefined);
      } else {
        if (activeChapter.initialComment === text) return;
        persistUpdatedChapter(
          {
            ...activeChapter,
            initialComment: text,
          },
          showToast ? 'Đã lưu chú thích đầu chương' : undefined
        );
      }
    },
    [activeChapter, isCoach, currentNode, persistUpdatedChapter]
  );

  const handleMoveCommentChange = (val: string) => {
    setMoveCommentDraft(val);
    if (commentDebounceRef.current !== null) {
      window.clearTimeout(commentDebounceRef.current);
    }
    commentDebounceRef.current = window.setTimeout(() => {
      commitMoveComment(val, true);
    }, 500);
  };

  const commitChapterNotes = useCallback(
    (text: string, showToast = false) => {
      if (!activeChapter || !isCoach) return;
      if ((activeChapter.chapterNotes || '') === text) return;
      persistUpdatedChapter(
        {
          ...activeChapter,
          chapterNotes: text,
        },
        showToast ? 'Đã lưu ghi chú chương' : undefined
      );
    },
    [activeChapter, isCoach, persistUpdatedChapter]
  );

  const handleChapterNotesChange = (val: string) => {
    setChapterNotesDraft(val);
    if (notesDebounceRef.current !== null) {
      window.clearTimeout(notesDebounceRef.current);
    }
    notesDebounceRef.current = window.setTimeout(() => {
      commitChapterNotes(val, true);
    }, 500);
  };

  const handleToggleNag = (nag: MoveNag) => {
    if (!activeChapter || !currentNode || !isCoach) return;
    const updated = updateMoveNodeInChapter(activeChapter, currentNode.id, (n) => ({
      ...n,
      nag: n.nag === nag ? undefined : nag,
    }));
    persistUpdatedChapter(updated, 'Đã cập nhật ký hiệu nước đi');
  };

  const handleToggleSquareHighlight = (sq: Square, color: AnnotationColorCode) => {
    if (!activeChapter || !isCoach) return;
    const toggleList = (list: OpeningHighlight[]): OpeningHighlight[] => {
      const existing = list.find((h) => h.square === sq);
      if (existing && existing.color === color) {
        return list.filter((h) => h.square !== sq);
      }
      return [...list.filter((h) => h.square !== sq), { square: sq, color }];
    };

    if (currentNode) {
      const updated = updateMoveNodeInChapter(activeChapter, currentNode.id, (n) => ({
        ...n,
        highlights: toggleList(n.highlights),
      }));
      persistUpdatedChapter(updated, 'Đã cập nhật ô đánh dấu');
    } else {
      persistUpdatedChapter(
        {
          ...activeChapter,
          initialHighlights: toggleList(activeChapter.initialHighlights),
        },
        'Đã cập nhật ô đánh dấu'
      );
    }
  };

  const handleToggleArrow = (
    from: Square,
    to: Square,
    color: AnnotationColorCode
  ) => {
    if (!activeChapter || !isCoach || from === to) return;
    const toggleList = (list: OpeningArrow[]): OpeningArrow[] => {
      const existing = list.find((a) => a.from === from && a.to === to);
      if (existing && existing.color === color) {
        return list.filter((a) => !(a.from === from && a.to === to));
      }
      return [
        ...list.filter((a) => !(a.from === from && a.to === to)),
        { from, to, color },
      ];
    };

    if (currentNode) {
      const updated = updateMoveNodeInChapter(activeChapter, currentNode.id, (n) => ({
        ...n,
        arrows: toggleList(n.arrows),
      }));
      persistUpdatedChapter(updated, 'Đã cập nhật mũi tên');
    } else {
      persistUpdatedChapter(
        {
          ...activeChapter,
          initialArrows: toggleList(activeChapter.initialArrows),
        },
        'Đã cập nhật mũi tên'
      );
    }
  };

  const handleClearPositionDrawings = () => {
    if (!activeChapter || !isCoach) return;
    setArrowStartSq(null);
    if (currentNode) {
      const updated = updateMoveNodeInChapter(activeChapter, currentNode.id, (n) => ({
        ...n,
        arrows: [],
        highlights: [],
      }));
      persistUpdatedChapter(updated, 'Đã xóa mũi tên & ô màu');
    } else {
      persistUpdatedChapter(
        {
          ...activeChapter,
          initialArrows: [],
          initialHighlights: [],
        },
        'Đã xóa mũi tên & ô màu'
      );
    }
  };

  const handleDeleteMoveById = useCallback(
    (targetNodeId: string) => {
      if (!activeChapter || !isCoach) return;
      if (commentDebounceRef.current !== null) {
        window.clearTimeout(commentDebounceRef.current);
        commentDebounceRef.current = null;
      }
      setIsAutoPlaying(false);
      const res = deleteMoveSubtreeInChapter(activeChapter, targetNodeId);
      setActivePathIds((prev) =>
        prev.includes(targetNodeId) ? res.parentPathIds : prev
      );
      setSelectedPieceSq(null);
      setArrowStartSq(null);
      persistUpdatedChapter(res.chapter, 'Đã xóa nước đi');
    },
    [activeChapter, isCoach, persistUpdatedChapter]
  );

  const handleDeleteCurrentMoveSubtree = () => {
    if (!currentNode) return;
    handleDeleteMoveById(currentNode.id);
  };

  const handleClearAllChapterMoves = () => {
    if (!activeChapter || !isCoach) return;
    if (commentDebounceRef.current !== null) {
      window.clearTimeout(commentDebounceRef.current);
      commentDebounceRef.current = null;
    }
    setIsAutoPlaying(false);
    setActivePathIds([]);
    setSelectedPieceSq(null);
    setArrowStartSq(null);
    setConfirmClearAllMoves(false);
    persistUpdatedChapter(
      {
        ...activeChapter,
        rootMoves: [],
      },
      'Đã xóa toàn bộ biên bản chương'
    );
  };

  const handlePromoteCurrentVariation = () => {
    if (!activeChapter || !currentNode || !isCoach) return;
    const updated = promoteVariationNodeInChapter(activeChapter, currentNode.id);
    persistUpdatedChapter(updated, 'Đã đưa nhánh lên làm biến chính');
  };

  const handleCopyChapterPgn = async () => {
    if (!activeStudy || !activeChapter) return;
    const pgn = exportChapterToPgn(activeStudy.title, activeChapter);
    try {
      await navigator.clipboard.writeText(pgn);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 2200);
    } catch {
      // Ignore clipboard errors
    }
  };

  // =========================================================================
  // AUTO-PLAY & KEYBOARD NAVIGATION
  // =========================================================================
  useEffect(() => {
    if (!isAutoPlaying || !activeChapter) return;

    const nextNode = currentNode ? currentNode.children[0] : activeChapter.rootMoves[0];
    if (!nextNode) {
      setIsAutoPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      soundEngine.playMove(profile.soundEnabled);
      setActivePathIds((prev) => [...prev, nextNode.id]);
    }, 1250);

    return () => window.clearTimeout(timer);
  }, [isAutoPlaying, currentNode, activeChapter, profile.soundEnabled]);

  useEffect(() => {
    if (!activeChapter) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsAutoPlaying(false);
        setActivePathIds((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsAutoPlaying(false);
        const next = currentNode
          ? currentNode.children[0]
          : activeChapter.rootMoves[0];
        if (next) {
          soundEngine.playMove(profile.soundEnabled);
          setActivePathIds((prev) => [...prev, next.id]);
        }
      } else if (
        (e.key === 'Backspace' || e.key === 'Delete') &&
        mode === 'edit' &&
        isCoach &&
        currentNode
      ) {
        e.preventDefault();
        handleDeleteMoveById(currentNode.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, isCoach, activeChapter, currentNode, profile.soundEnabled, handleDeleteMoveById]);

  // =========================================================================
  // BOARD DISPLAY COMPUTATIONS
  // =========================================================================
  const currentFen = useMemo(() => {
    if (!activeChapter) return STANDARD_START_FEN;
    return currentNode ? currentNode.fen : activeChapter.initialFen;
  }, [activeChapter, currentNode]);

  const effectiveOrientation: 'white' | 'black' = useMemo(() => {
    const base = activeChapter?.orientation || 'white';
    if (!boardFlipped) return base;
    return base === 'white' ? 'black' : 'white';
  }, [activeChapter?.orientation, boardFlipped]);

  const activeArrows: OpeningArrow[] = useMemo(() => {
    if (!activeChapter) return [];
    return currentNode ? currentNode.arrows : activeChapter.initialArrows;
  }, [activeChapter, currentNode]);

  const activeHighlights: OpeningHighlight[] = useMemo(() => {
    if (!activeChapter) return [];
    return currentNode ? currentNode.highlights : activeChapter.initialHighlights;
  }, [activeChapter, currentNode]);

  const customArrows = useMemo(
    () =>
      activeArrows.map(
        (a) => [a.from as Square, a.to as Square, arrowColorToCss(a.color)] as [
          Square,
          Square,
          string
        ]
      ),
    [activeArrows]
  );

  const customSquareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (currentNode) {
      styles[currentNode.from] = { backgroundColor: 'rgba(245, 158, 11, 0.28)' };
      styles[currentNode.to] = { backgroundColor: 'rgba(245, 158, 11, 0.42)' };
    }

    for (const h of activeHighlights) {
      styles[h.square] = {
        ...styles[h.square],
        backgroundColor: highlightColorToCss(h.color),
      };
    }

    if (mode === 'edit' && boardTool === 'arrow' && arrowStartSq) {
      styles[arrowStartSq] = {
        backgroundColor: highlightColorToCss(drawColor),
        boxShadow: 'inset 0 0 0 3px #1C1917',
      };
    }

    if (selectedPieceSq) {
      styles[selectedPieceSq] = {
        backgroundColor: 'rgba(139, 94, 60, 0.55)',
      };
    }

    return styles;
  }, [
    mode,
    currentNode,
    activeHighlights,
    boardTool,
    arrowStartSq,
    drawColor,
    selectedPieceSq,
  ]);

  const nextOptions = useMemo(() => {
    if (!activeChapter) return [];
    return currentNode ? currentNode.children : activeChapter.rootMoves;
  }, [activeChapter, currentNode]);

  // =========================================================================
  // BOARD DROP & CLICK HANDLERS
  // =========================================================================
  const handleBoardMove = (
    fromSq: Square,
    toSq: Square,
    promotion: PromotionPieceChar = 'q'
  ): boolean => {
    if (!activeChapter) return false;
    setIsAutoPlaying(false);
    setPendingPromotion(null);

    if (mode === 'edit' && isCoach) {
      if (commentDebounceRef.current !== null) {
        window.clearTimeout(commentDebounceRef.current);
        commentDebounceRef.current = null;
        commitMoveComment(moveCommentDraft, false);
      }

      const recorded = recordMoveInChapter(activeChapter, activePathIds, {
        from: fromSq,
        to: toSq,
        promotion,
      });
      if (!recorded) {
        setSelectedPieceSq(null);
        return false;
      }

      soundEngine.playMove(profile.soundEnabled);
      setSelectedPieceSq(null);
      setActivePathIds(recorded.nextPathIds);
      if (recorded.chapter !== activeChapter) {
        persistUpdatedChapter(recorded.chapter, 'Đã ghi nước đi mới');
      }
      return true;
    }

    // LEARN mode: step along existing moves/variations in the study
    let tempChess: Chess;
    try {
      tempChess = new Chess(currentFen);
    } catch {
      return false;
    }
    let played = null;
    try {
      played = tempChess.move({ from: fromSq, to: toSq, promotion });
    } catch {
      return false;
    }
    if (!played) return false;

    const matchingChild = nextOptions.find((n) => n.san === played.san);
    if (!matchingChild) {
      setSelectedPieceSq(null);
      return false;
    }

    soundEngine.playMove(profile.soundEnabled);
    setActivePathIds((prev) => [...prev, matchingChild.id]);
    setSelectedPieceSq(null);
    return true;
  };

  const handleJumpToNode = (nodeId: string) => {
    if (!activeChapter) return;
    if (commentDebounceRef.current !== null) {
      window.clearTimeout(commentDebounceRef.current);
      commentDebounceRef.current = null;
      commitMoveComment(moveCommentDraft, false);
    }
    setIsAutoPlaying(false);
    const found = findNodePathById(activeChapter.rootMoves, nodeId);
    if (found) {
      soundEngine.playMove(profile.soundEnabled);
      setActivePathIds(found.map((n) => n.id));
      setSelectedPieceSq(null);
      setArrowStartSq(null);
    }
  };

  const handleStepFirst = () => {
    setIsAutoPlaying(false);
    setActivePathIds([]);
    setArrowStartSq(null);
  };

  const handleStepPrev = () => {
    setIsAutoPlaying(false);
    setActivePathIds((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
    setArrowStartSq(null);
  };

  const handleStepNext = () => {
    if (!activeChapter) return;
    setIsAutoPlaying(false);
    const next = currentNode ? currentNode.children[0] : activeChapter.rootMoves[0];
    if (next) {
      soundEngine.playMove(profile.soundEnabled);
      setActivePathIds((prev) => [...prev, next.id]);
      setArrowStartSq(null);
    }
  };

  const handleStepLast = () => {
    if (!activeChapter) return;
    setIsAutoPlaying(false);
    const nextIds = [...activePathIds];
    let curr = currentNode;
    let next = curr ? curr.children[0] : activeChapter.rootMoves[0];
    while (next) {
      nextIds.push(next.id);
      curr = next;
      next = curr.children[0];
    }
    setActivePathIds(nextIds);
    setArrowStartSq(null);
  };

  // =========================================================================
  // RECURSIVE MOVE TREE RENDERER (WITH INLINE COMMENTS)
  // =========================================================================
  const renderVariationTree = (
    startNode: OpeningMoveNode,
    depth = 0
  ): React.ReactNode => {
    const line: OpeningMoveNode[] = [];
    let curr: OpeningMoveNode | undefined = startNode;
    while (curr) {
      line.push(curr);
      curr = curr.children[0];
    }

    return (
      <div
        key={startNode.id}
        className={`rounded-xl border border-stone-200 bg-wood-50/60 px-2.5 py-2 text-xs space-y-1.5 ${
          depth > 0 ? 'ml-2.5' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-wood-700 mr-0.5">
            <GitBranch className="w-3 h-3" />
            <span>Nhánh:</span>
          </span>

          {line.map((node, idx) => {
            const isActive = currentNode?.id === node.id;
            const showNum = node.color === 'w' || idx === 0;
            const prefix = showNum
              ? `${node.moveNumber}${node.color === 'b' ? '...' : '.'}`
              : '';
            const subAlts = idx > 0 ? line[idx - 1].children.slice(1) : [];

            return (
              <React.Fragment key={node.id}>
                {subAlts.length > 0 && (
                  <div className="w-full py-0.5 space-y-1">
                    {subAlts.map((alt) => renderVariationTree(alt, depth + 1))}
                  </div>
                )}

                <span
                  className={`inline-flex items-center rounded font-mono text-[11px] font-bold transition-colors ${
                    isActive
                      ? 'bg-wood-600 text-white shadow-sm'
                      : 'hover:bg-white text-stone-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleJumpToNode(node.id)}
                    className="px-1.5 py-0.5"
                  >
                    {prefix}
                    {node.san}
                    {node.nag || ''}
                  </button>
                  {isCoach && mode === 'edit' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMoveById(node.id);
                      }}
                      title={`Xóa từ nước ${prefix}${node.san}`}
                      className={`pr-1.5 pl-0.5 py-0.5 hover:text-red-500 ${
                        isActive ? 'text-wood-200 hover:text-red-200' : 'text-stone-400'
                      }`}
                    >
                      ×
                    </button>
                  )}
                </span>

                {node.comment.trim() && (
                  <div className="w-full my-0.5 px-2.5 py-1.5 rounded-lg bg-white border-l-2 border-wood-500 text-[11px] text-stone-700 leading-relaxed whitespace-pre-line">
                    {node.comment}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  };

  // =========================================================================
  // VIEW 1: OPENING STUDY LIBRARY
  // =========================================================================
  if (!activeStudy) {
    return (
      <div className="space-y-6 pb-12">
        {/* MINIMALIST HEADER: ONLY "Học khai cuộc" */}
        <section className="rounded-2xl px-6 py-5 bg-stone-900 text-white border border-stone-800 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Học khai cuộc
          </h1>

          {isCoach && (
            <button
              type="button"
              onClick={() => setShowCreateStudyModal((v) => !v)}
              className="btn-brown text-xs sm:text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo Khai Cuộc Mới</span>
            </button>
          )}
        </section>

        {/* COACH: QUICK LICHESS LINK CONVERTER BAR */}
        {isCoach && (
          <form
            onSubmit={(e) => {
              void handleQuickImportLichessStudy(e);
            }}
            className="card-clean p-5 border border-wood-300 bg-wood-50/70 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center shrink-0">
                  <Link2 className="w-4 h-4 text-wood-300" />
                </div>
                <h2 className="text-sm sm:text-base font-bold text-stone-900">
                  Gắn Link Lichess Để Chuyển Hóa Thành Khai Cuộc
                </h2>
              </div>

              <label className="cursor-pointer px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 inline-flex items-center gap-1.5 shrink-0">
                <Upload className="w-3.5 h-3.5 text-wood-700" />
                <span>Tải file .PGN</span>
                <input
                  type="file"
                  accept=".pgn,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadStudyPgnFile(e);
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={importUrl}
                onChange={(e) => {
                  setImportUrl(e.target.value);
                  setImportError('');
                }}
                placeholder="Dán link Lichess vào đây (VD: https://lichess.org/study/mBnohmxm)..."
                className="md:col-span-6 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
              />
              <input
                type="text"
                value={importTitle}
                onChange={(e) => setImportTitle(e.target.value)}
                placeholder="Tên khai cuộc tùy chọn (để trống tự lấy theo Lichess)"
                className="md:col-span-4 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={importingLichess}
                className="md:col-span-2 btn-black py-2.5 text-xs sm:text-sm flex items-center justify-center gap-1.5"
              >
                {importingLichess ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang chuyển...</span>
                  </>
                ) : (
                  <>
                    <span>Chuyển hóa</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>

            {importError && (
              <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {importError}
              </p>
            )}
          </form>
        )}

        {/* COACH: CREATE NEW STUDY FORM */}
        {isCoach && showCreateStudyModal && (
          <form
            onSubmit={(e) => {
              void handleCreateBrandNewStudy(e);
            }}
            className="card-clean p-6 border-2 border-wood-500 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-wood-700" />
                <h2 className="text-lg font-bold text-stone-900">
                  Tạo Khai Cuộc Mới
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateStudyModal(false)}
                className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Tên khai cuộc {newStudyLichessUrl.trim() ? '(để trống sẽ lấy theo Lichess)' : '*'}
                </label>
                <input
                  type="text"
                  required={!newStudyLichessUrl.trim()}
                  autoFocus
                  value={newStudyTitle}
                  onChange={(e) => setNewStudyTitle(e.target.value)}
                  placeholder="VD: Khai Cuộc Ý (Italian Game)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Dành cho bên
                </label>
                <select
                  value={newStudySide}
                  onChange={(e) =>
                    setNewStudySide(e.target.value as 'white' | 'black' | 'both')
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
                >
                  <option value="white">Quân Trắng</option>
                  <option value="black">Quân Đen</option>
                  <option value="both">Cả Trắng & Đen</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Mô tả khai cuộc (tùy chọn)
              </label>
              <textarea
                rows={2}
                value={newStudyDesc}
                onChange={(e) => setNewStudyDesc(e.target.value)}
                placeholder="Giới thiệu ý tưởng chủ đạo của khai cuộc này..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
              <label className="block text-xs font-bold text-stone-800 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-wood-700" />
                <span>
                  Gắn link Lichess để tự động chuyển hóa các chương (tùy chọn)
                </span>
              </label>
              <input
                type="text"
                value={newStudyLichessUrl}
                onChange={(e) => {
                  setNewStudyLichessUrl(e.target.value);
                  setCreateStudyError('');
                }}
                placeholder="VD: https://lichess.org/study/mBnohmxm"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            {!newStudyLichessUrl.trim() && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-wood-50 border border-stone-200">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Tên Chương 1 đầu tiên
                  </label>
                  <input
                    type="text"
                    value={newStudyFirstChTitle}
                    onChange={(e) => setNewStudyFirstChTitle(e.target.value)}
                    placeholder="Chương 1: Ý tưởng cơ bản"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Ghi chú Chương 1 (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={newStudyFirstChNotes}
                    onChange={(e) => setNewStudyFirstChNotes(e.target.value)}
                    placeholder="VD: Kiểm soát trung tâm e4-d4..."
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {createStudyError && (
              <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {createStudyError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateStudyModal(false)}
                className="btn-white text-xs sm:text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creatingFromLichess}
                className="btn-brown text-xs sm:text-sm flex items-center gap-1.5"
              >
                {creatingFromLichess ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang chuyển hóa...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>
                      {newStudyLichessUrl.trim()
                        ? 'Chuyển hóa link Lichess & Mở bàn cờ'
                        : 'Tạo & Bắt đầu soạn chương'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* STUDY CARDS GRID */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {isCoach && (
            <button
              type="button"
              onClick={() => setShowCreateStudyModal(true)}
              className="rounded-2xl border-2 border-dashed border-wood-400 bg-white/80 hover:bg-wood-50/80 p-6 text-left flex flex-col items-center justify-center gap-3 min-h-[220px] transition-colors group"
            >
              <div className="w-12 h-12 rounded-2xl bg-wood-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <Plus className="w-6 h-6" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-base font-bold text-stone-900">
                  + Tạo Khai Cuộc Mới
                </h3>
              </div>
            </button>
          )}

          {studies.map((study) => {
            const isEditingMeta = editingStudyMetaId === study.id;

            if (isEditingMeta && isCoach) {
              return (
                <div
                  key={study.id}
                  className="card-clean p-5 border-2 border-wood-500 space-y-3"
                >
                  <h3 className="text-sm font-bold text-stone-900">
                    Chỉnh sửa thông tin khai cuộc
                  </h3>
                  <input
                    type="text"
                    value={editStudyTitle}
                    onChange={(e) => setEditStudyTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-bold focus:border-wood-600 focus:outline-none"
                    placeholder="Tên khai cuộc"
                  />
                  <select
                    value={editStudySide}
                    onChange={(e) =>
                      setEditStudySide(e.target.value as 'white' | 'black' | 'both')
                    }
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold"
                  >
                    <option value="white">Khai cuộc Quân Trắng</option>
                    <option value="black">Khai cuộc Quân Đen</option>
                    <option value="both">Cả Trắng & Đen</option>
                  </select>
                  <textarea
                    rows={3}
                    value={editStudyDesc}
                    onChange={(e) => setEditStudyDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs focus:border-wood-600 focus:outline-none"
                    placeholder="Mô tả khai cuộc..."
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingStudyMetaId(null)}
                      className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleSaveStudyMeta(study);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-wood-600 text-white text-xs font-bold"
                    >
                      Lưu thay đổi
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={study.id}
                className="card-clean p-6 hover:border-wood-500 transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                        study.side === 'black'
                          ? 'bg-stone-900 text-white'
                          : study.side === 'white'
                          ? 'bg-wood-100 text-stone-900 border border-wood-300'
                          : 'bg-wood-600 text-white'
                      }`}
                    >
                      {study.side === 'black'
                        ? 'Quân Đen'
                        : study.side === 'white'
                        ? 'Quân Trắng'
                        : 'Trắng & Đen'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-wood-50 border border-wood-200 text-xs font-bold text-wood-800">
                        {study.chapters.length} chương
                      </span>

                      {isCoach && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditingStudyMeta(study)}
                            title="Sửa tên & mô tả khai cuộc"
                            className="p-1.5 rounded-lg border border-stone-200 hover:bg-wood-50 text-stone-600"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteStudyId === study.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void onDeleteStudy(study.id);
                                  setConfirmDeleteStudyId(null);
                                }}
                                className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold"
                              >
                                Xóa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStudyId(null)}
                                className="px-1.5 py-1 rounded bg-stone-100 text-stone-600 text-[10px] font-semibold"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStudyId(study.id)}
                              title="Xóa khai cuộc này"
                              className="p-1.5 rounded-lg border border-stone-200 hover:bg-red-50 hover:text-red-700 text-stone-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudyId(study.id);
                      setActiveChapterId(study.chapters[0]?.id || '');
                      setMode(isCoach ? 'edit' : 'learn');
                    }}
                    className="text-left block w-full group"
                  >
                    <h2 className="text-lg font-bold text-stone-900 group-hover:text-wood-700 transition-colors">
                      {study.title}
                    </h2>
                    {study.description && (
                      <p className="text-xs sm:text-sm text-stone-600 leading-relaxed mt-1 line-clamp-2">
                        {study.description}
                      </p>
                    )}
                  </button>

                  <div className="space-y-1 pt-1">
                    {study.chapters.slice(0, 3).map((ch, i) => (
                      <div
                        key={ch.id}
                        className="text-xs text-stone-600 truncate flex items-center gap-1.5"
                      >
                        <span className="w-4 h-4 rounded bg-stone-100 text-stone-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <span className="truncate">{ch.title}</span>
                      </div>
                    ))}
                    {study.chapters.length > 3 && (
                      <p className="text-[11px] font-semibold text-wood-700 pl-5">
                        + {study.chapters.length - 3} chương khác...
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudyId(study.id);
                      setActiveChapterId(study.chapters[0]?.id || '');
                      setMode(isCoach ? 'edit' : 'learn');
                    }}
                    className="w-full btn-black py-2.5 text-xs flex items-center justify-center gap-1.5"
                  >
                    {isCoach ? (
                      <>
                        <PenLine className="w-3.5 h-3.5 text-wood-300" />
                        <span>Mở & Soạn Các Chương</span>
                      </>
                    ) : (
                      <>
                        <span>Vào Học Khai Cuộc</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: STUDY WORKSPACE (CHAPTERS + BOARD + MOVE TREE & ANNOTATIONS)
  // =========================================================================
  const canPromoteCurrentNode =
    isCoach &&
    mode === 'edit' &&
    Boolean(
      activeChapter &&
        currentNode &&
        isVariationBranchStart(activeChapter, currentNode.id)
    );

  const mainLinePairs: Array<{
    moveNumber: number;
    white?: { node: OpeningMoveNode; index: number; alts: OpeningMoveNode[] };
    black?: { node: OpeningMoveNode; index: number; alts: OpeningMoveNode[] };
  }> = [];

  if (activeChapter) {
    for (let i = 0; i < mainLine.length; i++) {
      const node = mainLine[i];
      const parentChildren =
        i === 0 ? activeChapter.rootMoves : mainLine[i - 1].children;
      const alts = parentChildren.slice(1);

      if (node.color === 'w') {
        mainLinePairs.push({
          moveNumber: node.moveNumber,
          white: { node, index: i, alts },
        });
      } else {
        const lastRow = mainLinePairs[mainLinePairs.length - 1];
        if (lastRow && lastRow.moveNumber === node.moveNumber && !lastRow.black) {
          lastRow.black = { node, index: i, alts };
        } else {
          mainLinePairs.push({
            moveNumber: node.moveNumber,
            black: { node, index: i, alts },
          });
        }
      }
    }
  }

  return (
    <div className="space-y-5 pb-12">
      {/* WORKSPACE TOP HEADER */}
      <section className="rounded-2xl p-5 bg-stone-900 text-white border border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedStudyId(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-wood-200 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Học khai cuộc ({studies.length})</span>
            </button>

            <span className="px-2.5 py-1 rounded-lg bg-wood-500/20 border border-wood-400/30 text-wood-300 text-xs font-semibold">
              {activeStudy.side === 'black'
                ? 'Quân Đen'
                : activeStudy.side === 'white'
                ? 'Quân Trắng'
                : 'Trắng & Đen'}
            </span>

            {activeStudy.lichessUrl && (
              <a
                href={activeStudy.lichessUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 text-xs font-semibold"
              >
                <span>Lichess gốc</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            {saveBadgeText && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold">
                <Check className="w-3.5 h-3.5" />
                <span>{saveBadgeText}</span>
              </span>
            )}
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-white truncate">
            {activeStudy.title}
          </h1>
          {activeStudy.description && (
            <p className="text-xs sm:text-sm text-stone-300 max-w-3xl">
              {activeStudy.description}
            </p>
          )}
        </div>

        {isCoach && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(activeStudy.lichessUrl || activeStudy.lichessStudyId) && (
              <button
                type="button"
                disabled={resyncingActiveStudy}
                onClick={() => {
                  void handleResyncCurrentStudyFromLichess();
                }}
                title="Tải cập nhật mới nhất từ Lichess Study gốc"
                className="px-3.5 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    resyncingActiveStudy ? 'animate-spin' : ''
                  }`}
                />
                <span>Đồng bộ Lichess</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleOpenNewChapterForm('lichess')}
              className="px-3.5 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-wood-200 text-xs font-bold flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Gắn link Lichess</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenNewChapterForm('standard')}
              className="btn-brown text-xs sm:text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm chương mới</span>
            </button>
          </div>
        )}
      </section>

      {/* COACH: ADD NEW CHAPTER PANEL */}
      {isCoach && showAddChapterForm && (
        <form
          onSubmit={(e) => {
            void handleCreateChapter(e);
          }}
          className="card-clean p-5 border-2 border-wood-500 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-2.5">
            <h2 className="text-base font-bold text-stone-900">
              + Tạo Chương Mới Trong "{activeStudy.title}"
            </h2>
            <button
              type="button"
              onClick={() => setShowAddChapterForm(false)}
              className="p-1 rounded-lg hover:bg-stone-100 text-stone-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Tên chương {chFormInitType === 'lichess' ? '(để trống sẽ lấy theo Lichess)' : '*'}
              </label>
              <input
                type="text"
                required={chFormInitType !== 'lichess'}
                autoFocus={chFormInitType !== 'lichess'}
                value={chFormTitle}
                onChange={(e) => setChFormTitle(e.target.value)}
                placeholder="VD: Chương 2: Phương án Đổi tốt"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Phụ đề / Tên phương án (tùy chọn)
              </label>
              <input
                type="text"
                value={chFormSubtitle}
                onChange={(e) => setChFormSubtitle(e.target.value)}
                placeholder="VD: 1.e4 c6 2.d4 d5 3.exd5"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Góc nhìn bàn cờ
              </label>
              <select
                value={chFormOrientation}
                onChange={(e) =>
                  setChFormOrientation(e.target.value as 'white' | 'black')
                }
                className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm focus:border-wood-600 focus:outline-none"
              >
                <option value="white">Quân Trắng ở dưới</option>
                <option value="black">Quân Đen ở dưới</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700">
              Nguồn dữ liệu bàn cờ của chương
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setChFormInitType('standard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  chFormInitType === 'standard'
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-300'
                }`}
              >
                Bàn cờ chuẩn từ nước 1
              </button>
              <button
                type="button"
                onClick={() => setChFormInitType('lichess')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 ${
                  chFormInitType === 'lichess'
                    ? 'bg-wood-600 text-white border-wood-600'
                    : 'bg-wood-50 text-wood-800 border-wood-300'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Gắn link Lichess chuyển hóa</span>
              </button>
              <button
                type="button"
                onClick={() => setChFormInitType('fen')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  chFormInitType === 'fen'
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-300'
                }`}
              >
                Từ mã thế cờ FEN
              </button>
              <button
                type="button"
                onClick={() => setChFormInitType('pgn')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  chFormInitType === 'pgn'
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-300'
                }`}
              >
                Dán biên bản PGN có sẵn
              </button>
            </div>

            {chFormInitType === 'lichess' && (
              <div className="space-y-1">
                <input
                  type="text"
                  autoFocus
                  value={chFormLichessUrl}
                  onChange={(e) => setChFormLichessUrl(e.target.value)}
                  placeholder="Dán link Lichess Study / Chương / Ván cờ (VD: https://lichess.org/study/mBnohmxm/CqFSPdkS)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-wood-400 bg-wood-50/40 text-sm focus:border-wood-600 focus:outline-none"
                />
                <p className="text-[11px] text-stone-500">
                  Dán link 1 chương cụ thể để chuyển hóa chương đó, hoặc dán link cả Study để nhập toàn bộ các chương vào khai cuộc này.
                </p>
              </div>
            )}

            {chFormInitType === 'fen' && (
              <input
                type="text"
                value={chFormFen}
                onChange={(e) => setChFormFen(e.target.value)}
                placeholder="Nhập chuỗi FEN..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-mono focus:border-wood-600 focus:outline-none"
              />
            )}

            {chFormInitType === 'pgn' && (
              <textarea
                rows={3}
                value={chFormPgn}
                onChange={(e) => setChFormPgn(e.target.value)}
                placeholder="Dán biên bản PGN (VD: 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 ...)"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-mono focus:border-wood-600 focus:outline-none"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Ghi chú / Chú thích của Chương (tùy chọn)
            </label>
            <textarea
              rows={2}
              value={chFormNotes}
              onChange={(e) => setChFormNotes(e.target.value)}
              placeholder="Ghi chú ý tưởng chính hoặc lời dặn của HLV cho chương này..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm focus:border-wood-600 focus:outline-none"
            />
          </div>

          {chFormError && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {chFormError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddChapterForm(false)}
              className="btn-white text-xs"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={chFormConvertingLichess}
              className="btn-brown text-xs flex items-center gap-1.5"
            >
              {chFormConvertingLichess ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Đang chuyển hóa từ Lichess...</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {chFormInitType === 'lichess'
                      ? 'Chuyển hóa link Lichess vào khai cuộc'
                      : 'Tạo chương & Vào bàn cờ soạn nước đi'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* 3-COLUMN STUDY WORKSPACE */}
      {activeChapter && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* =============================================================== */}
          {/* LEFT PANEL: CHAPTERS LIST                                       */}
          {/* =============================================================== */}
          <aside className="order-2 lg:order-1 lg:col-span-3 card-clean p-4 space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-wood-700" />
                <h3 className="text-sm sm:text-base font-bold text-stone-900">
                  Các chương ({activeStudy.chapters.length})
                </h3>
              </div>

              {isCoach && (
                <button
                  type="button"
                  onClick={() => handleOpenNewChapterForm('standard')}
                  className="px-2.5 py-1 rounded-lg bg-wood-600 hover:bg-wood-700 text-white text-xs font-bold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Chương</span>
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-[580px] overflow-y-auto pr-1">
              {activeStudy.chapters.map((ch, idx) => {
                const isActive = ch.id === activeChapter.id;
                const chMainLen = getChapterMainLine(ch).length;
                const hasNotes = Boolean(
                  ch.chapterNotes?.trim() || ch.initialComment?.trim()
                );
                const isEditingCh = editingChapterMetaId === ch.id;

                if (isEditingCh && isCoach) {
                  return (
                    <div
                      key={ch.id}
                      className="p-3 rounded-xl border-2 border-wood-500 bg-wood-50/70 space-y-2"
                    >
                      <input
                        type="text"
                        value={editChTitle}
                        onChange={(e) => setEditChTitle(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold"
                        placeholder="Tên chương"
                      />
                      <input
                        type="text"
                        value={editChSubtitle}
                        onChange={(e) => setEditChSubtitle(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                        placeholder="Phụ đề (tùy chọn)"
                      />
                      <select
                        value={editChOrientation}
                        onChange={(e) =>
                          setEditChOrientation(e.target.value as 'white' | 'black')
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold"
                      >
                        <option value="white">Góc nhìn Quân Trắng</option>
                        <option value="black">Góc nhìn Quân Đen</option>
                      </select>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingChapterMetaId(null)}
                          className="px-2 py-1 rounded bg-white border border-stone-300 text-[11px] font-semibold"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveChapterMeta(ch)}
                          className="px-2.5 py-1 rounded bg-wood-600 text-white text-[11px] font-bold"
                        >
                          Lưu
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-stone-900 text-white border-stone-900 shadow-sm'
                        : 'bg-white hover:bg-wood-50 border-stone-200 text-stone-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveChapterId(ch.id)}
                      className="w-full p-3 text-left space-y-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${
                            isActive
                              ? 'bg-wood-600 text-white'
                              : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-xs font-bold leading-snug line-clamp-2">
                          {ch.title}
                        </span>
                      </div>

                      {ch.subtitle && (
                        <p
                          className={`text-[11px] leading-snug line-clamp-1 ${
                            isActive ? 'text-stone-300' : 'text-stone-500'
                          }`}
                        >
                          {ch.subtitle}
                        </p>
                      )}

                      <div
                        className={`flex flex-wrap items-center gap-2 text-[10px] font-semibold ${
                          isActive ? 'text-wood-300' : 'text-wood-700'
                        }`}
                      >
                        <span>
                          {ch.orientation === 'black' ? 'Quân Đen' : 'Quân Trắng'}
                        </span>
                        <span>• {Math.ceil(chMainLen / 2)} nước</span>
                        {hasNotes && (
                          <span className="inline-flex items-center gap-0.5">
                            • <FileText className="w-2.5 h-2.5" /> Có chú thích
                          </span>
                        )}
                      </div>
                    </button>

                    {isCoach && isActive && (
                      <div className="px-3 pb-2.5 pt-1 border-t border-stone-800 flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEditChapterMeta(ch)}
                            title="Sửa tên & hướng bàn cờ chương này"
                            className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-semibold flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Sửa tên</span>
                          </button>

                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              void handleReorderChapter(idx, -1);
                            }}
                            title="Đưa chương lên trên"
                            className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>

                          <button
                            type="button"
                            disabled={idx === activeStudy.chapters.length - 1}
                            onClick={() => {
                              void handleReorderChapter(idx, 1);
                            }}
                            title="Đưa chương xuống dưới"
                            className="p-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>

                        {activeStudy.chapters.length > 1 &&
                          (confirmDeleteChapterId === ch.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  void handleDeleteChapter(ch.id);
                                }}
                                className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold"
                              >
                                Xóa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteChapterId(null)}
                                className="px-1.5 py-0.5 rounded bg-stone-700 text-stone-200 text-[10px]"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteChapterId(ch.id)}
                              title="Xóa chương này"
                              className="p-1 rounded bg-stone-800 hover:bg-red-600 text-stone-300 hover:text-white"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          {/* =============================================================== */}
          {/* CENTER PANEL: CHESSBOARD + DRAWING TOOLS + CHAPTER/MOVE NOTES   */}
          {/* =============================================================== */}
          <main className="order-1 lg:order-2 lg:col-span-6 card-clean p-4 sm:p-5 space-y-4">
            {/* Coach-only Toggle: Edit (REC) vs Student Preview */}
            {isCoach && (
              <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl bg-stone-100 border border-stone-200">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('edit')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'edit'
                      ? 'bg-wood-600 text-white shadow-sm'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/60'
                  }`}
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Soạn & Ghi chú (REC)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchMode('learn')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'learn'
                      ? 'bg-stone-900 text-white shadow-sm'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/60'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Xem như Học viên</span>
                </button>
              </div>
            )}

            {/* Chapter Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-wood-50 border border-stone-200 rounded-xl p-3.5">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-stone-900 text-white">
                    {activeChapter.orientation === 'black'
                      ? 'Góc nhìn Quân Đen'
                      : 'Góc nhìn Quân Trắng'}
                  </span>
                  {mode === 'edit' && isCoach && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-600 text-white">
                      ● REC: Đi quân trên bàn cờ để thêm nước / nhánh phụ
                    </span>
                  )}
                </div>
                <h2 className="text-base font-bold text-stone-900 truncate">
                  {activeChapter.title}
                </h2>
                {activeChapter.subtitle && (
                  <p className="text-xs text-stone-600 truncate">
                    {activeChapter.subtitle}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => setBoardFlipped((f) => !f)}
                  title="Xoay bàn cờ"
                  className="btn-white px-2.5 py-1.5 text-xs flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Xoay</span>
                </button>

                <button
                  type="button"
                  onClick={handleStepFirst}
                  title="Về đầu chương"
                  className="btn-white px-2.5 py-1.5 text-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Pinned Chapter-Wide Notes in Student View */}
            {mode === 'learn' && activeChapter.chapterNotes?.trim() && (
              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-wood-300 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-wood-800">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Ghi chú chương:</span>
                </div>
                <p className="text-xs sm:text-sm text-stone-800 leading-relaxed whitespace-pre-line">
                  {activeChapter.chapterNotes}
                </p>
              </div>
            )}

            {/* CHESSBOARD */}
            <div className="max-w-[510px] mx-auto">
              <div className="chessboard-touch-guard rounded-xl overflow-hidden border-4 border-stone-800 shadow-md">
                <Chessboard
                  id="OpeningStudyChessboard"
                  position={currentFen}
                  boardOrientation={effectiveOrientation}
                  customArrows={customArrows}
                  customSquareStyles={customSquareStyles}
                  customLightSquareStyle={{ backgroundColor: '#F0D9B5' }}
                  customDarkSquareStyle={{ backgroundColor: '#B58863' }}
                  animationDuration={200}
                  arePiecesDraggable={
                    (mode === 'edit' && boardTool === 'move') || mode === 'learn'
                  }
                  promotionDialogVariant="modal"
                  showPromotionDialog={Boolean(pendingPromotion)}
                  promotionToSquare={pendingPromotion?.to ?? null}
                  onPromotionCheck={(sourceSq, targetSq) =>
                    ((mode === 'edit' && boardTool === 'move') || mode === 'learn') &&
                    isLegalPawnPromotionFen(
                      currentFen,
                      sourceSq as Square,
                      targetSq as Square
                    )
                  }
                  onPromotionPieceSelect={(piece) => {
                    if (!piece) {
                      setPendingPromotion(null);
                      return false;
                    }
                    if (pendingPromotion) {
                      const { from, to } = pendingPromotion;
                      setPendingPromotion(null);
                      handleBoardMove(from, to, extractPromotionChar(piece));
                      return false;
                    }
                    return true;
                  }}
                  onPieceDrop={(sourceSq, targetSq, piece) =>
                    handleBoardMove(
                      sourceSq as Square,
                      targetSq as Square,
                      extractPromotionChar(piece)
                    )
                  }
                  onSquareClick={(sq) => {
                    const square = sq as Square;

                    if (mode === 'edit' && isCoach && boardTool === 'square') {
                      handleToggleSquareHighlight(square, drawColor);
                      return;
                    }
                    if (mode === 'edit' && isCoach && boardTool === 'arrow') {
                      if (!arrowStartSq) {
                        setArrowStartSq(square);
                      } else if (arrowStartSq === square) {
                        setArrowStartSq(null);
                      } else {
                        handleToggleArrow(arrowStartSq, square, drawColor);
                        setArrowStartSq(null);
                      }
                      return;
                    }

                    if (selectedPieceSq && selectedPieceSq !== square) {
                      try {
                        const c = new Chess(currentFen);
                        const legal = c
                          .moves({ square: selectedPieceSq, verbose: true })
                          .some((m) => m.to === square);
                        if (legal) {
                          if (
                            isLegalPawnPromotionFen(currentFen, selectedPieceSq, square)
                          ) {
                            setPendingPromotion({ from: selectedPieceSq, to: square });
                            setSelectedPieceSq(null);
                            return;
                          }
                          handleBoardMove(selectedPieceSq, square);
                          return;
                        }
                      } catch {
                        // Ignore
                      }
                    }
                    try {
                      const c = new Chess(currentFen);
                      const p = c.get(square);
                      if (p && p.color === c.turn()) {
                        setSelectedPieceSq(square);
                      } else {
                        setSelectedPieceSq(null);
                      }
                    } catch {
                      setSelectedPieceSq(null);
                    }
                  }}
                />
              </div>
            </div>

            {/* COACH DRAWING TOOLBAR (Arrows & Colored Squares) */}
            {mode === 'edit' && isCoach && (
              <div className="p-2.5 rounded-xl bg-stone-100 border border-stone-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBoardTool('move');
                      setArrowStartSq(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${
                      boardTool === 'move'
                        ? 'bg-stone-900 text-white'
                        : 'bg-white text-stone-700 hover:bg-wood-50'
                    }`}
                  >
                    <MousePointer className="w-3.5 h-3.5" />
                    <span>Đi quân</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBoardTool('arrow');
                      setSelectedPieceSq(null);
                      setArrowStartSq(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${
                      boardTool === 'arrow'
                        ? 'bg-wood-600 text-white'
                        : 'bg-white text-stone-700 hover:bg-wood-50'
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Vẽ mũi tên</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBoardTool('square');
                      setSelectedPieceSq(null);
                      setArrowStartSq(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${
                      boardTool === 'square'
                        ? 'bg-wood-600 text-white'
                        : 'bg-white text-stone-700 hover:bg-wood-50'
                    }`}
                  >
                    <SquareIcon className="w-3.5 h-3.5" />
                    <span>Tô ô màu</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {COLOR_PALETTE.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      title={`Màu ${c.label}`}
                      onClick={() => setDrawColor(c.code)}
                      className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-transform ${
                        drawColor === c.code
                          ? 'border-stone-900 scale-110'
                          : 'border-white opacity-75 hover:opacity-100'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full ${c.dotClass}`} />
                    </button>
                  ))}

                  {(activeArrows.length > 0 || activeHighlights.length > 0) && (
                    <button
                      type="button"
                      onClick={handleClearPositionDrawings}
                      title="Xóa toàn bộ mũi tên & ô màu ở nước này"
                      className="px-2 py-1 rounded-lg bg-white hover:bg-red-50 text-stone-600 hover:text-red-700 border border-stone-300 text-[11px] font-semibold flex items-center gap-1 ml-1"
                    >
                      <Eraser className="w-3 h-3" />
                      <span>Xóa vẽ</span>
                    </button>
                  )}
                </div>

                {boardTool !== 'move' && (
                  <p className="w-full text-[11px] font-semibold text-wood-800 px-1">
                    {boardTool === 'arrow'
                      ? arrowStartSq
                        ? `Đã chọn ô đầu ${arrowStartSq.toUpperCase()} → bấm ô đích để vẽ mũi tên.`
                        : 'Bấm chọn ô xuất phát rồi bấm ô đích trên bàn cờ để vẽ/xóa mũi tên.'
                      : 'Bấm vào bất kỳ ô nào trên bàn cờ để tô/bỏ tô màu ô trọng tâm.'}
                  </p>
                )}
              </div>
            )}

            {/* STEP CONTROLS */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleStepFirst}
                disabled={activePathIds.length === 0}
                title="Về đầu chương"
                className="btn-white px-3 py-2 text-xs"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleStepPrev}
                disabled={activePathIds.length === 0}
                title="Lùi 1 nước (Phím ←)"
                className="btn-white px-3.5 py-2 text-xs flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Lùi</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAutoPlaying((p) => !p)}
                disabled={nextOptions.length === 0 && !isAutoPlaying}
                className="btn-brown px-4 py-2 text-xs flex items-center gap-1.5"
              >
                {isAutoPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Tự chạy</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleStepNext}
                disabled={nextOptions.length === 0}
                title="Tiến 1 nước (Phím →)"
                className="btn-black px-3.5 py-2 text-xs flex items-center gap-1"
              >
                <span>Tiếp</span>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleStepLast}
                disabled={nextOptions.length === 0}
                title="Tới cuối nhánh"
                className="btn-white px-3 py-2 text-xs"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>

              {isCoach && mode === 'edit' && (
                <button
                  type="button"
                  disabled={!currentNode}
                  onClick={handleDeleteCurrentMoveSubtree}
                  title={
                    currentNode
                      ? `Xóa từ nước ${currentNode.moveNumber}${
                          currentNode.color === 'b' ? '...' : '.'
                        }${currentNode.san} (Phím Delete / Backspace)`
                      : 'Bấm chọn 1 nước đi để xóa'
                  }
                  className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-600 text-red-700 hover:text-white font-bold text-xs flex items-center gap-1 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa nước</span>
                </button>
              )}
            </div>

            {/* BRANCH SELECTOR WHEN POSITION HAS VARIATIONS */}
            {nextOptions.length > 1 && (
              <div className="p-3 rounded-xl bg-wood-50 border border-wood-300 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-wood-800">
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>
                    Từ đây có {nextOptions.length} phương án — bấm chọn để đi vào từng nhánh:
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {nextOptions.map((opt, idx) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playMove(profile.soundEnabled);
                        setActivePathIds((prev) => [...prev, opt.id]);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        idx === 0
                          ? 'bg-stone-900 hover:bg-stone-800 text-white'
                          : 'bg-white hover:bg-wood-100 text-stone-800 border border-wood-300'
                      }`}
                    >
                      <span>{idx === 0 ? 'Biến chính:' : `Nhánh phụ ${idx}:`}</span>
                      <span className="font-mono">
                        {opt.moveNumber}
                        {opt.color === 'b' ? '...' : '.'}
                        {opt.san}
                        {opt.nag || ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* COACH ANNOTATION EDITORS (PER-MOVE COMMENT + CHAPTER NOTES) */}
            {mode === 'edit' && isCoach && (
              <div className="space-y-3 pt-1">
                <div className="p-4 rounded-xl bg-wood-50/70 border border-wood-300 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <MessageSquareText className="w-4 h-4 text-wood-700" />
                      <span>
                        {currentNode
                          ? `Chú thích tại nước ${currentNode.moveNumber}${
                              currentNode.color === 'b' ? '...' : '.'
                            } ${currentNode.san}${currentNode.nag || ''}`
                          : 'Chú thích mở đầu chương (trước nước đi thứ 1)'}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => commitMoveComment(moveCommentDraft, true)}
                      className="px-2.5 py-1 rounded-lg bg-wood-600 hover:bg-wood-700 text-white text-[11px] font-bold"
                    >
                      Lưu chú thích
                    </button>
                  </div>

                  {currentNode && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {NAG_OPTIONS.map((opt) => {
                        const active = currentNode.nag === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleToggleNag(opt.value)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                              active
                                ? 'bg-stone-900 text-white border-stone-900'
                                : `${opt.colorClass} hover:opacity-90`
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={moveCommentDraft}
                    onChange={(e) => handleMoveCommentChange(e.target.value)}
                    onBlur={() => commitMoveComment(moveCommentDraft, false)}
                    placeholder={
                      currentNode
                        ? `Viết lời bình, giải thích ý tưởng cho nước ${currentNode.san}...`
                        : 'Viết lời dẫn nhập mở đầu khi học viên vừa mở chương này...'
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs sm:text-sm focus:border-wood-600 focus:outline-none"
                  />
                </div>

                <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-wood-700" />
                      <span>Ghi chú chung của cả chương ("{activeChapter.title}")</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => commitChapterNotes(chapterNotesDraft, true)}
                      className="px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-bold"
                    >
                      Lưu ghi chú chương
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    value={chapterNotesDraft}
                    onChange={(e) => handleChapterNotesChange(e.target.value)}
                    onBlur={() => commitChapterNotes(chapterNotesDraft, false)}
                    placeholder="Ghi chú tổng quát được hiển thị xuyên suốt chương này..."
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs sm:text-sm focus:border-wood-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* STUDENT VIEW: DISPLAY CURRENT MOVE COMMENT */}
            {mode === 'learn' &&
              Boolean(
                (currentNode ? currentNode.comment : activeChapter.initialComment)?.trim()
              ) && (
                <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                  <span className="text-xs font-bold text-stone-900 block">
                    {currentNode
                      ? `Nước ${currentNode.moveNumber}${
                          currentNode.color === 'b' ? '...' : '.'
                        } ${currentNode.san}${currentNode.nag || ''}:`
                      : 'Giới thiệu chương:'}
                  </span>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                    {currentNode ? currentNode.comment : activeChapter.initialComment}
                  </p>
                </div>
              )}
          </main>

          {/* =============================================================== */}
          {/* RIGHT PANEL: MOVE TREE WITH INLINE ANNOTATIONS                  */}
          {/* =============================================================== */}
          <aside className="order-3 lg:col-span-3 card-clean p-4 space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-stone-200">
              <h3 className="text-sm sm:text-base font-bold text-stone-900">
                Biên bản & Chú thích
              </h3>

              <button
                type="button"
                onClick={() => {
                  void handleCopyChapterPgn();
                }}
                title="Sao chép PGN của chương này"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-wood-700 hover:underline"
              >
                {copiedPgn ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-600" />
                    <span className="text-emerald-700">Đã chép PGN</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Chép PGN</span>
                  </>
                )}
              </button>
            </div>

            <div className="space-y-2">
              {isCoach && mode === 'edit' && activeChapter.rootMoves.length > 0 && (
                <div className="p-2.5 rounded-xl bg-stone-100 border border-stone-200 space-y-2">
                  {currentNode ? (
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={handleDeleteCurrentMoveSubtree}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>
                          Xóa từ {currentNode.moveNumber}
                          {currentNode.color === 'b' ? '...' : '.'}
                          {currentNode.san}
                        </span>
                      </button>

                      {canPromoteCurrentNode && (
                        <button
                          type="button"
                          onClick={handlePromoteCurrentVariation}
                          className="px-2.5 py-1.5 rounded-lg bg-wood-600 hover:bg-wood-700 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <ArrowUp className="w-3 h-3" />
                          <span>Lên biến chính</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-stone-600 font-medium">
                      Bấm chọn nước đi (hoặc dấu <strong>×</strong> cạnh nước đi) để xóa từ nước đó.
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-1 border-t border-stone-200/80">
                    <span className="text-[10px] font-semibold text-stone-500">
                      Phím tắt: Delete / Backspace
                    </span>

                    {confirmClearAllMoves ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleClearAllChapterMoves}
                          className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold"
                        >
                          Xác nhận xóa hết
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAllMoves(false)}
                          className="px-1.5 py-0.5 rounded bg-white border border-stone-300 text-stone-600 text-[10px] font-semibold"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearAllMoves(true)}
                        className="text-[11px] font-bold text-red-700 hover:underline"
                      >
                        Xóa sạch biên bản chương
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
                {activeChapter.initialComment.trim() && (
                  <button
                    type="button"
                    onClick={handleStepFirst}
                    className={`w-full text-left p-2.5 rounded-xl border text-xs leading-relaxed whitespace-pre-line transition-colors ${
                      activePathIds.length === 0
                        ? 'bg-wood-50 border-wood-400 text-stone-900'
                        : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-wood-50/50'
                    }`}
                  >
                    {activeChapter.initialComment}
                  </button>
                )}

                {mainLinePairs.length === 0 ? (
                  <div className="p-6 rounded-xl bg-stone-50 border border-dashed border-stone-300 text-center text-xs text-stone-500 space-y-1">
                    <p className="font-semibold text-stone-700">
                      Chưa có nước đi nào trong chương này.
                    </p>
                    {isCoach && mode === 'edit' && (
                      <p>
                        Hãy kéo hoặc bấm đi quân trực tiếp trên bàn cờ để bắt đầu ghi biên bản!
                      </p>
                    )}
                  </div>
                ) : (
                  mainLinePairs.map((pair) => (
                    <div key={pair.moveNumber} className="space-y-1">
                      <div className="grid grid-cols-12 items-center gap-1 px-2 py-1 rounded-lg bg-stone-50 border border-stone-200/80 text-xs">
                        <span className="col-span-2 font-bold text-stone-400">
                          {pair.moveNumber}.
                        </span>

                        <div className="col-span-5">
                          {pair.white ? (
                            <div
                              className={`w-full rounded font-mono font-bold flex items-center justify-between transition-colors ${
                                currentNode?.id === pair.white.node.id
                                  ? 'bg-stone-900 text-white'
                                  : 'hover:bg-wood-100 text-stone-800'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleJumpToNode(pair.white!.node.id)}
                                className="flex-1 text-left px-2 py-1 truncate"
                              >
                                {pair.white.node.san}
                                {pair.white.node.nag || ''}
                              </button>
                              {isCoach && mode === 'edit' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteMoveById(pair.white!.node.id);
                                  }}
                                  title={`Xóa từ nước ${pair.moveNumber}.${pair.white.node.san}`}
                                  className={`px-1.5 py-1 text-xs leading-none hover:text-red-500 ${
                                    currentNode?.id === pair.white.node.id
                                      ? 'text-stone-300 hover:text-red-300'
                                      : 'text-stone-400'
                                  }`}
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="px-2 text-stone-400">...</span>
                          )}
                        </div>

                        <div className="col-span-5">
                          {pair.black ? (
                            <div
                              className={`w-full rounded font-mono font-bold flex items-center justify-between transition-colors ${
                                currentNode?.id === pair.black.node.id
                                  ? 'bg-stone-900 text-white'
                                  : 'hover:bg-wood-100 text-stone-800'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleJumpToNode(pair.black!.node.id)}
                                className="flex-1 text-left px-2 py-1 truncate"
                              >
                                {pair.black.node.san}
                                {pair.black.node.nag || ''}
                              </button>
                              {isCoach && mode === 'edit' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteMoveById(pair.black!.node.id);
                                  }}
                                  title={`Xóa từ nước ${pair.moveNumber}...${pair.black.node.san}`}
                                  className={`px-1.5 py-1 text-xs leading-none hover:text-red-500 ${
                                    currentNode?.id === pair.black.node.id
                                      ? 'text-stone-300 hover:text-red-300'
                                      : 'text-stone-400'
                                  }`}
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {pair.white?.node.comment.trim() && (
                        <div
                          onClick={() => handleJumpToNode(pair.white!.node.id)}
                          className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-wood-50/70 border border-wood-200 text-xs text-stone-700 leading-relaxed whitespace-pre-line hover:bg-wood-50"
                        >
                          <span className="font-bold text-wood-800 mr-1">
                            {pair.moveNumber}.{pair.white.node.san}:
                          </span>
                          {pair.white.node.comment}
                        </div>
                      )}

                      {pair.white?.alts.map((alt) => renderVariationTree(alt, 0))}

                      {pair.black?.node.comment.trim() && (
                        <div
                          onClick={() => handleJumpToNode(pair.black!.node.id)}
                          className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-wood-50/70 border border-wood-200 text-xs text-stone-700 leading-relaxed whitespace-pre-line hover:bg-wood-50"
                        >
                          <span className="font-bold text-wood-800 mr-1">
                            {pair.moveNumber}...{pair.black.node.san}:
                          </span>
                          {pair.black.node.comment}
                        </div>
                      )}

                      {pair.black?.alts.map((alt) => renderVariationTree(alt, 0))}
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
