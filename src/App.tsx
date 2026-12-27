import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { AdvancedPracticePage } from './components/AdvancedPracticePage';
import { AuthGatePage } from './components/AuthGatePage';
import { BearBotPage } from './components/BearBotPage';
import { ChatPage } from './components/ChatPage';
import { CoachAdminPage, CoachSection } from './components/CoachAdminPage';
import { DailyQuestsPage } from './components/DailyQuestsPage';
import { HomePage } from './components/HomePage';
import { HomeworkPage } from './components/HomeworkPage';
import { Navbar } from './components/Navbar';
import { OpeningPage } from './components/OpeningPage';
import { PracticePage } from './components/PracticePage';
import { ProfilePage } from './components/ProfilePage';
import { FALLBACK_PUZZLES } from './data/mockData';
import {
  AdvancedPuzzle,
  BearLevel,
  ChatMessage,
  DailyQuestItem,
  DailyQuestSet,
  HomeworkAssignment,
  KidProfile,
  OpeningStudy,
  Puzzle,
  RegisteredAccount,
  TabId,
  TournamentInfo,
} from './types';
import { ADVANCED_PUZZLE_STARS } from './utils/advancedPuzzles';
import {
  fetchDailyQuestsForDate,
  fetchLichessPuzzleBatch,
} from './utils/lichessPuzzles';
import {
  buildCoachSessionAccount,
  COACH_ACCOUNT_ID,
  DEFAULT_PROFILE,
  getTodayStr,
  loadAccounts,
  loadAdvancedPuzzles,
  loadCachedChatMessages,
  loadCachedDailyQuestSet,
  loadCurrentAccountId,
  loadFreePuzzles,
  loadHomeworks,
  loadLastReadChatId,
  loadOpeningStudies,
  loadTournaments,
  loadUsedDailyPuzzleHistory,
  normalizeStoredProfile,
  sanitizeDisplayName,
  saveAccounts,
  saveAdvancedPuzzles,
  saveCachedChatMessages,
  saveCachedDailyQuestSet,
  saveCurrentAccountId,
  saveFreePuzzles,
  saveHomeworks,
  saveLastReadChatId,
  saveOpeningStudies,
  saveTournaments,
  saveUsedDailyPuzzleHistory,
} from './utils/storage';
import {
  computeUpdatedStreak,
  deleteAccountFromDb,
  deleteChatMessageFromDb,
  deleteHomeworkFromDb,
  deleteTournamentFromDb,
  fetchAdvancedPuzzlesFromDb,
  fetchAllAccountsFromDb,
  fetchChatMessagesFromDb,
  fetchDailyQuestSetFromDb,
  fetchHomeworksFromDb,
  fetchOpeningStudiesFromDb,
  fetchRecentDailyPuzzleIdsFromDb,
  fetchTournamentsFromDb,
  insertHomeworkInDb,
  recordSolveHistoryInDb,
  saveAdvancedPuzzlesToDb,
  saveDailyQuestSetToDb,
  saveOpeningStudiesToDb,
  sendChatMessageInDb,
  subscribeToChatMessages,
  updateAccountDisplayNameInDb,
  upsertAccountInDb,
  upsertTournamentInDb,
} from './utils/supabaseDb';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [practiceMenuNonce, setPracticeMenuNonce] = useState(0);
  const [coachInitialSection, setCoachInitialSection] = useState<CoachSection>('accounts');

  // Reactive calendar date (auto-detects midnight roll-over to rotate Daily Quests)
  const [todayStr, setTodayStr] = useState<string>(() => getTodayStr());

  useEffect(() => {
    const checkDate = () => {
      const latest = getTodayStr();
      setTodayStr((prev) => (prev !== latest ? latest : prev));
    };
    const timer = window.setInterval(checkDate, 20000);
    document.addEventListener('visibilitychange', checkDate);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, []);

  const [accounts, setAccounts] = useState<RegisteredAccount[]>(() => loadAccounts());
  const [currentAccountId, setCurrentAccountId] = useState<string | null>(() =>
    loadCurrentAccountId()
  );
  const [coachSessionAccount, setCoachSessionAccount] = useState<RegisteredAccount | null>(
    () => (loadCurrentAccountId() === COACH_ACCOUNT_ID ? buildCoachSessionAccount() : null)
  );

  // Coach-managed Tournaments, Homeworks & Opening Studies (synced with Supabase)
  const [tournaments, setTournaments] = useState<TournamentInfo[]>(() => loadTournaments());
  const [homeworks, setHomeworks] = useState<HomeworkAssignment[]>(() => loadHomeworks());
  const [openingStudies, setOpeningStudies] = useState<OpeningStudy[]>(() =>
    loadOpeningStudies()
  );
  const openingStudiesRef = useRef<OpeningStudy[]>(openingStudies);
  const savingOpeningCountRef = useRef(0);

  const [advancedPuzzles, setAdvancedPuzzles] = useState<AdvancedPuzzle[]>(() =>
    loadAdvancedPuzzles()
  );
  const advancedPuzzlesRef = useRef<AdvancedPuzzle[]>(advancedPuzzles);
  const savingAdvancedCountRef = useRef(0);

  // Real-time Club Chat Messages (synced via Supabase Realtime)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    loadCachedChatMessages()
  );
  const [loadingChat, setLoadingChat] = useState(false);
  const [lastReadChatId, setLastReadChatId] = useState<number>(() => {
    const initId = loadCurrentAccountId();
    return initId ? loadLastReadChatId(initId) : 0;
  });

  // 1. Daily Quests (ONLY source of Ranked Stars — strictly 5 quests/day, shared via Supabase)
  const [dailyQuestSet, setDailyQuestSet] = useState<DailyQuestSet | null>(() =>
    loadCachedDailyQuestSet(getTodayStr())
  );
  const [loadingDailyQuests, setLoadingDailyQuests] = useState(false);

  // 2. Free Custom Theme Practice Puzzles (0 Stars): Lichess + Steps Method
  const [freePuzzles, setFreePuzzles] = useState<Puzzle[]>(() =>
    loadFreePuzzles(FALLBACK_PUZZLES)
  );
  const [stepsPuzzles, setStepsPuzzles] = useState<Puzzle[]>([]);
  const [loadingFreePuzzles, setLoadingFreePuzzles] = useState(false);

  // Sync Accounts, Tournaments, Homeworks, Opening Studies, and Advanced Puzzles from Supabase
  const syncAllFromSupabase = useCallback(async (migrateLocal = false) => {
    const [
      remoteAccounts,
      remoteTours,
      remoteHws,
      remoteOpenings,
      remoteAdvanced,
    ] = await Promise.all([
      fetchAllAccountsFromDb(),
      fetchTournamentsFromDb(),
      fetchHomeworksFromDb(),
      fetchOpeningStudiesFromDb(),
      fetchAdvancedPuzzlesFromDb(),
    ]);

    if (remoteAccounts) {
      let mergedAccounts = remoteAccounts;
      if (migrateLocal) {
        const localOnly = loadAccounts().filter(
          (loc) =>
            loc.id !== COACH_ACCOUNT_ID &&
            !remoteAccounts.some((rem) => rem.id === loc.id)
        );
        if (localOnly.length > 0) {
          await Promise.all(localOnly.map((acc) => upsertAccountInDb(acc)));
          mergedAccounts = [...remoteAccounts, ...localOnly];
        }
      }
      setAccounts(mergedAccounts);
      saveAccounts(mergedAccounts);
    }

    if (remoteTours) {
      setTournaments(remoteTours);
      saveTournaments(remoteTours);
    }

    if (remoteHws) {
      setHomeworks(remoteHws);
      saveHomeworks(remoteHws);
    }

    if (remoteOpenings !== null) {
      if (savingOpeningCountRef.current === 0) {
        openingStudiesRef.current = remoteOpenings;
        setOpeningStudies(remoteOpenings);
        saveOpeningStudies(remoteOpenings);
      }
    } else if (migrateLocal) {
      const seeded = loadOpeningStudies();
      openingStudiesRef.current = seeded;
      if (seeded.length > 0) {
        void saveOpeningStudiesToDb(seeded);
      }
    }

    if (remoteAdvanced !== null) {
      if (savingAdvancedCountRef.current === 0) {
        advancedPuzzlesRef.current = remoteAdvanced;
        setAdvancedPuzzles(remoteAdvanced);
        saveAdvancedPuzzles(remoteAdvanced);
      }
    } else if (migrateLocal) {
      const localAdv = loadAdvancedPuzzles();
      advancedPuzzlesRef.current = localAdv;
      if (localAdv.length > 0) {
        void saveAdvancedPuzzlesToDb(localAdv);
      }
    }
  }, []);

  useEffect(() => {
    void syncAllFromSupabase(true);
  }, [syncAllFromSupabase]);

  // Refresh live data from Supabase when switching tabs or returning to window
  useEffect(() => {
    void syncAllFromSupabase(false);
  }, [activeTab, syncAllFromSupabase]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void syncAllFromSupabase(false);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [syncAllFromSupabase]);

  // Load 506 verified Steps Method puzzles from public/steps-puzzles.json
  useEffect(() => {
    let cancelled = false;
    fetch('/steps-puzzles.json')
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Puzzle[]) => {
        if (!cancelled && Array.isArray(data)) {
          setStepsPuzzles(data);
        }
      })
      .catch(() => {
        // Ignore if unavailable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load or Generate Today's Shared 5 Daily Quests via Supabase (`public.daily_quest_sets`)
  useEffect(() => {
    let cancelled = false;

    const loadTodayQuests = async () => {
      // 1. Check Supabase shared daily quest set for `todayStr` first
      const remoteSet = await fetchDailyQuestSetFromDb(todayStr);
      if (cancelled) return;

      if (remoteSet && remoteSet.date === todayStr) {
        setDailyQuestSet(remoteSet);
        saveCachedDailyQuestSet(remoteSet);
        return;
      }

      // 2. Fallback to local cache if same date
      const cached = loadCachedDailyQuestSet(todayStr);
      if (cached && cached.date === todayStr) {
        setDailyQuestSet(cached);
        void saveDailyQuestSetToDb(cached);
        return;
      }

      // 3. Brand-new day: generate 5 fresh quests avoiding past days' puzzles and save to Supabase
      setLoadingDailyQuests(true);
      try {
        const [remoteHistory, localHistory] = await Promise.all([
          fetchRecentDailyPuzzleIdsFromDb(45),
          Promise.resolve(loadUsedDailyPuzzleHistory()),
        ]);
        const combinedHistory = Array.from(new Set([...remoteHistory, ...localHistory]));
        const freshSet = await fetchDailyQuestsForDate(todayStr, combinedHistory, stepsPuzzles);
        if (cancelled) return;

        setDailyQuestSet(freshSet);
        saveCachedDailyQuestSet(freshSet);
        saveUsedDailyPuzzleHistory([
          ...combinedHistory,
          ...freshSet.quests.map((q) => q.puzzle.id),
        ]);
        await saveDailyQuestSetToDb(freshSet);
      } finally {
        if (!cancelled) setLoadingDailyQuests(false);
      }
    };

    void loadTodayQuests();
    return () => {
      cancelled = true;
    };
  }, [todayStr, stepsPuzzles]);

  // Seed initial Free Practice Lichess puzzles for default topic (fork) if none exist
  useEffect(() => {
    if (
      freePuzzles.some(
        (p) => p.lichessId && (p.topicAngle === 'fork' || p.lichessThemes?.includes('fork'))
      )
    ) {
      return;
    }

    let cancelled = false;
    setLoadingFreePuzzles(true);
    fetchLichessPuzzleBatch({ count: 5, angle: 'fork', difficulty: 'easier' })
      .then((batch) => {
        if (cancelled || batch.length === 0) return;
        setFreePuzzles((prev) => {
          const incomingIds = new Set(batch.map((p) => p.id));
          const next = [...batch, ...prev.filter((p) => !incomingIds.has(p.id))];
          saveFreePuzzles(next);
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingFreePuzzles(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const currentAccount = useMemo(() => {
    if (currentAccountId === COACH_ACCOUNT_ID) {
      return coachSessionAccount || buildCoachSessionAccount();
    }
    return accounts.find((a) => a.id === currentAccountId) || null;
  }, [accounts, currentAccountId, coachSessionAccount]);

  const refreshChatMessages = useCallback(async () => {
    const rows = await fetchChatMessagesFromDb(120);
    if (rows) {
      setChatMessages(rows);
      saveCachedChatMessages(rows);
    }
  }, []);

  useEffect(() => {
    if (!currentAccountId) return;
    setLastReadChatId(loadLastReadChatId(currentAccountId));
  }, [currentAccountId]);

  useEffect(() => {
    if (!currentAccount) return;
    let cancelled = false;
    setLoadingChat(true);
    fetchChatMessagesFromDb(120)
      .then((rows) => {
        if (!cancelled && rows) {
          setChatMessages(rows);
          saveCachedChatMessages(rows);
          // Initialize lastReadChatId on very first visit so historical messages don't flood badge
          const existingRead = loadLastReadChatId(currentAccount.id);
          if (existingRead === 0 && rows.length > 0) {
            const newestId = rows[rows.length - 1].id;
            saveLastReadChatId(currentAccount.id, newestId);
            setLastReadChatId(newestId);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingChat(false);
      });

    const unsubscribe = subscribeToChatMessages({
      onInsert: (incoming) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          const next = [...prev, incoming].slice(-120);
          saveCachedChatMessages(next);
          return next;
        });
      },
      onDelete: (deletedId) => {
        setChatMessages((prev) => {
          const next = prev.filter((m) => m.id !== deletedId);
          saveCachedChatMessages(next);
          return next;
        });
      },
    });

    const fallbackPoll = window.setInterval(() => {
      void refreshChatMessages();
    }, 15000);

    return () => {
      cancelled = true;
      unsubscribe();
      window.clearInterval(fallbackPoll);
    };
  }, [currentAccount?.id, refreshChatMessages]);

  useEffect(() => {
    if (activeTab !== 'chat' || !currentAccount || chatMessages.length === 0) return;
    const newestId = chatMessages[chatMessages.length - 1].id;
    if (newestId > lastReadChatId) {
      setLastReadChatId(newestId);
      saveLastReadChatId(currentAccount.id, newestId);
    }
  }, [activeTab, chatMessages, currentAccount, lastReadChatId]);

  const unreadChatCount = useMemo(() => {
    if (!currentAccount || activeTab === 'chat') return 0;
    return chatMessages.filter(
      (m) => m.id > lastReadChatId && m.senderId !== currentAccount.id
    ).length;
  }, [chatMessages, lastReadChatId, currentAccount, activeTab]);

  const handleSendChatMessage = async (content: string): Promise<boolean> => {
    if (!currentAccount) return false;
    const created = await sendChatMessageInDb({
      senderId: currentAccount.id,
      senderName: currentAccount.profile.name,
      senderRole: currentAccount.role === 'coach' ? 'coach' : 'student',
      senderPlatform: currentAccount.platform,
      senderUsername: currentAccount.platformUsername,
      content,
    });
    if (!created) return false;

    setChatMessages((prev) => {
      if (prev.some((m) => m.id === created.id)) return prev;
      const next = [...prev, created].slice(-120);
      saveCachedChatMessages(next);
      return next;
    });
    setLastReadChatId(created.id);
    saveLastReadChatId(currentAccount.id, created.id);
    return true;
  };

  const handleDeleteChatMessage = async (messageId: number): Promise<void> => {
    if (!currentAccount) return;
    const ok = await deleteChatMessageFromDb(messageId);
    if (ok) {
      setChatMessages((prev) => {
        const next = prev.filter((m) => m.id !== messageId);
        saveCachedChatMessages(next);
        return next;
      });
    }
  };

  const handleRegisterAccount = (newAccount: RegisteredAccount) => {
    const studentAcc: RegisteredAccount = { ...newAccount, role: 'student' };
    const nextAccounts = [studentAcc, ...accounts.filter((a) => a.id !== studentAcc.id)];
    setAccounts(nextAccounts);
    saveAccounts(nextAccounts);
    setCoachSessionAccount(null);
    setCurrentAccountId(studentAcc.id);
    saveCurrentAccountId(studentAcc.id);
    setActiveTab('home');
    void syncAllFromSupabase(false);
  };

  const handleLoginAccount = (loggedAccount: RegisteredAccount) => {
    const refreshed: RegisteredAccount = {
      ...loggedAccount,
      role: 'student',
      profile: normalizeStoredProfile(loggedAccount.profile, loggedAccount.platformUsername),
    };
    const existsInList = accounts.some((a) => a.id === refreshed.id);
    const nextAccounts = existsInList
      ? accounts.map((a) => (a.id === refreshed.id ? refreshed : a))
      : [refreshed, ...accounts];
    setAccounts(nextAccounts);
    saveAccounts(nextAccounts);
    setCoachSessionAccount(null);
    setCurrentAccountId(refreshed.id);
    saveCurrentAccountId(refreshed.id);
    setActiveTab('home');
    void syncAllFromSupabase(false);
  };

  const handleCoachLogin = (coachAcc: RegisteredAccount) => {
    setCoachSessionAccount(coachAcc);
    setCurrentAccountId(COACH_ACCOUNT_ID);
    saveCurrentAccountId(COACH_ACCOUNT_ID);
    setActiveTab('coach');
    void syncAllFromSupabase(false);
  };

  const handleLogout = () => {
    setCoachSessionAccount(null);
    setCurrentAccountId(null);
    saveCurrentAccountId(null);
    setActiveTab('home');
  };

  const updateCurrentAccountAndSync = (
    updater: (acc: RegisteredAccount) => RegisteredAccount
  ) => {
    if (!currentAccountId) return;
    if (currentAccountId === COACH_ACCOUNT_ID) {
      setCoachSessionAccount((prev) => updater(prev || buildCoachSessionAccount()));
      return;
    }

    setAccounts((prev) => {
      let updatedTarget: RegisteredAccount | null = null;
      const next = prev.map((acc) => {
        if (acc.id !== currentAccountId) return acc;
        updatedTarget = updater(acc);
        return updatedTarget;
      });
      saveAccounts(next);
      if (updatedTarget) {
        void upsertAccountInDb(updatedTarget);
      }
      return next;
    });
  };

  const updateProfileState = (nextProfile: KidProfile) => {
    const today = getTodayStr();
    updateCurrentAccountAndSync((acc) => {
      const streak = computeUpdatedStreak(
        nextProfile.streakDays,
        acc.profile.lastActiveDate,
        today
      );
      return {
        ...acc,
        profile: {
          ...nextProfile,
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
        },
      };
    });
  };

  const handleSyncAccountInfo = (updatedAccount: RegisteredAccount) => {
    updateCurrentAccountAndSync(() => updatedAccount);
  };

  const handleAddFreePuzzles = (incoming: Puzzle[]) => {
    setFreePuzzles((prev) => {
      const incomingIds = new Set(incoming.map((p) => p.id));
      const next = [...incoming, ...prev.filter((p) => !incomingIds.has(p.id))];
      saveFreePuzzles(next);
      return next;
    });
  };

  /**
   * ONLY Daily Quests award Stars for the Ranked Leaderboard!
   * Strictly capped at 5 quests per calendar date — persists Stars, Streak, and Solve History to Supabase.
   */
  const handleCompleteDailyQuest = (quest: DailyQuestItem, set: DailyQuestSet) => {
    if (!currentAccount || currentAccount.id === COACH_ACCOUNT_ID) return;
    const dateKey = set.date;
    const alreadyDone = currentAccount.profile.dailyCompletedByDate[dateKey] || [];
    if (alreadyDone.length >= 5 || alreadyDone.includes(quest.questId)) {
      return;
    }

    const nextDone = [...alreadyDone, quest.questId].slice(0, 5);
    let earnedStars = quest.starsReward;
    const allFiveCompleted =
      nextDone.length >= 5 &&
      set.quests.slice(0, 5).every((q) => nextDone.includes(q.questId));
    const bonusAlreadyClaimed = currentAccount.profile.dailyBonusDates.includes(dateKey);

    if (allFiveCompleted && !bonusAlreadyClaimed) {
      earnedStars += set.allCompletedBonusStars;
    }

    updateCurrentAccountAndSync((acc) => {
      const prev = acc.profile;
      const doneToday = prev.dailyCompletedByDate[dateKey] || [];
      if (doneToday.length >= 5 || doneToday.includes(quest.questId)) {
        return acc;
      }

      const nextDoneToday = [...doneToday, quest.questId].slice(0, 5);
      let addedStars = quest.starsReward;
      const fullDone =
        nextDoneToday.length >= 5 &&
        set.quests.slice(0, 5).every((q) => nextDoneToday.includes(q.questId));
      const claimed = prev.dailyBonusDates.includes(dateKey);
      const nextBonusDates =
        fullDone && !claimed ? [...prev.dailyBonusDates, dateKey] : prev.dailyBonusDates;

      if (fullDone && !claimed) {
        addedStars += set.allCompletedBonusStars;
      }

      const streak = computeUpdatedStreak(prev.streakDays, prev.lastActiveDate, dateKey);

      return {
        ...acc,
        profile: {
          ...prev,
          totalStars: prev.totalStars + addedStars,
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
          dailyCompletedByDate: {
            ...prev.dailyCompletedByDate,
            [dateKey]: nextDoneToday,
          },
          dailyBonusDates: nextBonusDates,
        },
      };
    });

    void recordSolveHistoryInDb({
      accountId: currentAccount.id,
      puzzleId: quest.puzzle.id,
      puzzleTitle: `${quest.slotLabel}: ${quest.themeLabel}`,
      mode: 'daily',
      topic: quest.themeLabel,
      starsEarned: earnedStars,
    });
  };

  /**
   * Free Theme Practice (+1 Star per unique solved puzzle) — records Stars, progress & history to Supabase.
   */
  const handleSolveFreePractice = (puzzle: Puzzle) => {
    if (!currentAccount) return;
    const today = getTodayStr();
    const isFirstSolve = !currentAccount.profile.solvedPuzzleIds.includes(puzzle.id);

    updateCurrentAccountAndSync((acc) => {
      const prev = acc.profile;
      const alreadySolved = prev.solvedPuzzleIds.includes(puzzle.id);
      const streak = computeUpdatedStreak(prev.streakDays, prev.lastActiveDate, today);
      const nextSolved = alreadySolved
        ? prev.solvedPuzzleIds
        : [...prev.solvedPuzzleIds, puzzle.id];
      return {
        ...acc,
        profile: {
          ...prev,
          totalStars: alreadySolved ? prev.totalStars : prev.totalStars + 1,
          solvedPuzzleIds: nextSolved,
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
        },
      };
    });

    if (isFirstSolve && currentAccount.id !== COACH_ACCOUNT_ID) {
      void recordSolveHistoryInDb({
        accountId: currentAccount.id,
        puzzleId: puzzle.id,
        puzzleTitle: puzzle.title,
        mode: 'practice',
        topic: puzzle.topicAngle || 'Luyện tập tự chọn',
        starsEarned: 1,
      });
    }
  };

  /**
   * Homework completion tracking (0 Ranked Stars) — synced to Supabase.
   */
  const handleSolveHomeworkPuzzle = (assignmentId: string, puzzle: Puzzle) => {
    if (!currentAccount) return;
    const hw = homeworks.find((h) => h.id === assignmentId);
    const today = getTodayStr();
    const isFirstSolve = !currentAccount.profile.completedHomeworkPuzzleIds.includes(puzzle.id);

    updateCurrentAccountAndSync((acc) => {
      const prev = acc.profile;
      const streak = computeUpdatedStreak(prev.streakDays, prev.lastActiveDate, today);
      const nextPzIds = prev.completedHomeworkPuzzleIds.includes(puzzle.id)
        ? prev.completedHomeworkPuzzleIds
        : [...prev.completedHomeworkPuzzleIds, puzzle.id];

      const allPzSolved =
        hw && hw.puzzles.length > 0 && hw.puzzles.every((p) => nextPzIds.includes(p.id));
      const nextHwIds =
        allPzSolved && !prev.completedHomeworkIds.includes(assignmentId)
          ? [...prev.completedHomeworkIds, assignmentId]
          : prev.completedHomeworkIds;

      return {
        ...acc,
        profile: {
          ...prev,
          completedHomeworkPuzzleIds: nextPzIds,
          completedHomeworkIds: nextHwIds,
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
        },
      };
    });

    if (isFirstSolve && currentAccount.id !== COACH_ACCOUNT_ID) {
      void recordSolveHistoryInDb({
        accountId: currentAccount.id,
        puzzleId: puzzle.id,
        puzzleTitle: `${hw?.title || 'Bài về nhà'} — ${puzzle.title}`,
        mode: 'homework',
        topic: hw?.title || 'Bài tập về nhà',
        starsEarned: 0,
      });
    }
  };

  const handleMarkHomeworkDone = (assignmentId: string) => {
    if (!currentAccount) return;
    const hw = homeworks.find((h) => h.id === assignmentId);
    const today = getTodayStr();
    const isFirstMark = !currentAccount.profile.completedHomeworkIds.includes(assignmentId);

    updateCurrentAccountAndSync((acc) => {
      const prev = acc.profile;
      if (prev.completedHomeworkIds.includes(assignmentId)) return acc;
      const streak = computeUpdatedStreak(prev.streakDays, prev.lastActiveDate, today);
      return {
        ...acc,
        profile: {
          ...prev,
          completedHomeworkIds: [...prev.completedHomeworkIds, assignmentId],
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
        },
      };
    });

    if (isFirstMark && currentAccount.id !== COACH_ACCOUNT_ID) {
      void recordSolveHistoryInDb({
        accountId: currentAccount.id,
        puzzleId: assignmentId,
        puzzleTitle: `Hoàn thành đợt bài: ${hw?.title || 'Bài tập về nhà'}`,
        mode: 'homework',
        topic: hw?.title || 'Bài tập về nhà',
        starsEarned: 0,
      });
    }
  };

  /**
   * Playing vs Coach Viet (0 Ranked Stars) — stats synced to Supabase.
   */
  const handleRecordBearGame = (level: BearLevel, won: boolean) => {
    const today = getTodayStr();
    updateCurrentAccountAndSync((acc) => {
      const prev = acc.profile;
      const streak = computeUpdatedStreak(prev.streakDays, prev.lastActiveDate, today);
      const stats = { ...prev.bearStats };
      if (level === 'cub') {
        stats.cubGames += 1;
        if (won) stats.cubWins += 1;
      } else if (level === 'panda') {
        stats.pandaGames += 1;
        if (won) stats.pandaWins += 1;
      } else {
        stats.grizzlyGames += 1;
        if (won) stats.grizzlyWins += 1;
      }

      return {
        ...acc,
        profile: {
          ...prev,
          bearStats: stats,
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
        },
      };
    });
  };

  // Coach Management Actions (Synced Directly to Supabase)
  const handleRenameStudentAccount = async (accountId: string, newName: string) => {
    if (accountId === COACH_ACCOUNT_ID) return;
    const target = accounts.find((a) => a.id === accountId);
    const cleanName = sanitizeDisplayName(newName, target?.platformUsername || 'Kỳ thủ');
    await updateAccountDisplayNameInDb(accountId, cleanName);
    setAccounts((prev) => {
      const next = prev.map((a) =>
        a.id === accountId
          ? {
              ...a,
              profile: {
                ...a.profile,
                name: cleanName,
              },
            }
          : a
      );
      saveAccounts(next);
      return next;
    });
  };

  const handleDeleteStudentAccount = async (accountId: string) => {
    if (accountId === COACH_ACCOUNT_ID) return;
    await deleteAccountFromDb(accountId);
    setAccounts((prev) => {
      const next = prev.filter((a) => a.id !== accountId);
      saveAccounts(next);
      return next;
    });
  };

  const handleUpsertTournament = async (item: TournamentInfo) => {
    await upsertTournamentInDb(item);
    setTournaments((prev) => {
      const exists = prev.some((t) => t.id === item.id);
      const next = exists ? prev.map((t) => (t.id === item.id ? item : t)) : [item, ...prev];
      saveTournaments(next);
      return next;
    });
  };

  const handleDeleteTournament = async (id: string) => {
    await deleteTournamentFromDb(id);
    setTournaments((prev) => {
      const next = prev.filter((t) => t.id !== id);
      saveTournaments(next);
      return next;
    });
  };

  const handlePublishHomework = async (hw: HomeworkAssignment) => {
    await insertHomeworkInDb(hw);
    setHomeworks((prev) => {
      const next = [hw, ...prev.filter((h) => h.id !== hw.id)];
      saveHomeworks(next);
      return next;
    });
  };

  const handleDeleteHomework = async (hw: HomeworkAssignment) => {
    await deleteHomeworkFromDb(hw);
    setHomeworks((prev) => {
      const next = prev.filter((h) => h.id !== hw.id);
      saveHomeworks(next);
      return next;
    });
  };

  /**
   * Advanced Exercises (+10 Stars per unique solved puzzle) — synced to Supabase.
   */
  const handleSolveAdvancedPuzzle = (puzzle: AdvancedPuzzle) => {
    if (!currentAccount) return;
    const today = getTodayStr();
    const isFirstSolve = !currentAccount.profile.solvedAdvancedPuzzleIds.includes(
      puzzle.id
    );

    updateCurrentAccountAndSync((acc) => {
      const prev = acc.profile;
      const alreadySolved = prev.solvedAdvancedPuzzleIds.includes(puzzle.id);
      const streak = computeUpdatedStreak(prev.streakDays, prev.lastActiveDate, today);
      const nextSolved = alreadySolved
        ? prev.solvedAdvancedPuzzleIds
        : [...prev.solvedAdvancedPuzzleIds, puzzle.id];

      return {
        ...acc,
        profile: {
          ...prev,
          totalStars: alreadySolved
            ? prev.totalStars
            : prev.totalStars + ADVANCED_PUZZLE_STARS,
          solvedAdvancedPuzzleIds: nextSolved,
          streakDays: streak.streakDays,
          lastActiveDate: streak.lastActiveDate,
        },
      };
    });

    if (isFirstSolve && currentAccount.id !== COACH_ACCOUNT_ID) {
      void recordSolveHistoryInDb({
        accountId: currentAccount.id,
        puzzleId: puzzle.id,
        puzzleTitle: puzzle.title,
        mode: 'advanced',
        topic: puzzle.groupTitle || 'Bài tập nâng cao',
        starsEarned: ADVANCED_PUZZLE_STARS,
      });
    }
  };

  const handleAddAdvancedPuzzles = async (incoming: AdvancedPuzzle[]) => {
    if (incoming.length === 0) return;
    const prev = advancedPuzzlesRef.current;
    const incomingMap = new Map(incoming.map((p) => [p.id, p]));
    const updatedExisting = prev.map((p) => incomingMap.get(p.id) || p);
    const brandNew = incoming.filter((p) => !prev.some((ex) => ex.id === p.id));
    const nextList = [...brandNew, ...updatedExisting];

    advancedPuzzlesRef.current = nextList;
    setAdvancedPuzzles(nextList);
    saveAdvancedPuzzles(nextList);

    savingAdvancedCountRef.current += 1;
    try {
      await saveAdvancedPuzzlesToDb(nextList);
    } finally {
      savingAdvancedCountRef.current -= 1;
    }
  };

  const handleDeleteAdvancedPuzzle = async (puzzleId: string) => {
    const nextList = advancedPuzzlesRef.current.filter((p) => p.id !== puzzleId);
    advancedPuzzlesRef.current = nextList;
    setAdvancedPuzzles(nextList);
    saveAdvancedPuzzles(nextList);

    savingAdvancedCountRef.current += 1;
    try {
      await saveAdvancedPuzzlesToDb(nextList);
    } finally {
      savingAdvancedCountRef.current -= 1;
    }
  };

  const handleClearAllAdvancedPuzzles = async () => {
    advancedPuzzlesRef.current = [];
    setAdvancedPuzzles([]);
    saveAdvancedPuzzles([]);

    savingAdvancedCountRef.current += 1;
    try {
      await saveAdvancedPuzzlesToDb([]);
    } finally {
      savingAdvancedCountRef.current -= 1;
    }
  };

  const handleUpsertOpeningStudy = async (study: OpeningStudy) => {
    const prev = openingStudiesRef.current;
    const exists = prev.some((s) => s.id === study.id);
    const nextList = exists
      ? prev.map((s) => (s.id === study.id ? study : s))
      : [study, ...prev];

    openingStudiesRef.current = nextList;
    setOpeningStudies(nextList);
    saveOpeningStudies(nextList);

    savingOpeningCountRef.current += 1;
    try {
      await saveOpeningStudiesToDb(nextList);
    } finally {
      savingOpeningCountRef.current -= 1;
    }
  };

  const handleDeleteOpeningStudy = async (studyId: string) => {
    const nextList = openingStudiesRef.current.filter((s) => s.id !== studyId);
    openingStudiesRef.current = nextList;
    setOpeningStudies(nextList);
    saveOpeningStudies(nextList);

    savingOpeningCountRef.current += 1;
    try {
      await saveOpeningStudiesToDb(nextList);
    } finally {
      savingOpeningCountRef.current -= 1;
    }
  };

  const handleResetProgress = () => {
    if (!currentAccount) return;
    const reset: KidProfile = {
      ...DEFAULT_PROFILE,
      name: currentAccount.profile.name,
      totalStars: 0,
      streakDays: 1,
    };
    updateProfileState(reset);
  };

  if (!currentAccount) {
    return (
      <AuthGatePage
        accounts={accounts}
        onRegisterSuccess={handleRegisterAccount}
        onLoginSuccess={handleLoginAccount}
        onCoachLoginSuccess={handleCoachLogin}
      />
    );
  }

  const profile = currentAccount.profile;
  const isCoach = currentAccount.role === 'coach';

  const navigateToTab = (tab: TabId) => {
    if (tab === 'coach') {
      setCoachInitialSection('accounts');
    }
    setActiveTab(tab);
    if (tab === 'practice') {
      setPracticeMenuNonce((n) => n + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCoachSection = (sec: CoachSection) => {
    setCoachInitialSection(sec);
    setActiveTab('coach');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col chess-app-shell">
      <Navbar
        activeTab={activeTab}
        onSelectTab={navigateToTab}
        account={currentAccount}
        profile={profile}
        homeworkCount={homeworks.length}
        advancedCount={advancedPuzzles.length}
        chatUnreadCount={unreadChatCount}
        onToggleSound={() =>
          updateProfileState({ ...profile, soundEnabled: !profile.soundEnabled })
        }
        onLogout={handleLogout}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 pt-5 sm:pt-7">
        {activeTab === 'home' && (
          <HomePage
            currentAccount={currentAccount}
            allAccounts={accounts}
            profile={profile}
            dailyQuestSet={dailyQuestSet}
            tournaments={tournaments}
            homeworks={homeworks}
            openingStudies={openingStudies}
            advancedPuzzles={advancedPuzzles}
            onNavigate={navigateToTab}
          />
        )}

        {activeTab === 'advanced' && (
          <AdvancedPracticePage
            puzzles={advancedPuzzles}
            profile={profile}
            isCoach={isCoach}
            onSolveAdvancedPuzzle={handleSolveAdvancedPuzzle}
            onAddAdvancedPuzzles={handleAddAdvancedPuzzles}
            onDeleteAdvancedPuzzle={handleDeleteAdvancedPuzzle}
            onClearAllAdvancedPuzzles={handleClearAllAdvancedPuzzles}
          />
        )}

        {activeTab === 'openings' && (
          <OpeningPage
            studies={openingStudies}
            profile={profile}
            isCoach={isCoach}
            onUpsertStudy={handleUpsertOpeningStudy}
            onDeleteStudy={handleDeleteOpeningStudy}
          />
        )}

        {activeTab === 'daily' && (
          <DailyQuestsPage
            questSet={dailyQuestSet}
            loadingQuests={loadingDailyQuests}
            currentAccount={currentAccount}
            allAccounts={accounts}
            profile={profile}
            onCompleteDailyQuest={handleCompleteDailyQuest}
            onNavigateTab={navigateToTab}
          />
        )}

        {activeTab === 'homework' && (
          <HomeworkPage
            homeworks={homeworks}
            profile={profile}
            isCoach={isCoach}
            onSolveHomeworkPuzzle={handleSolveHomeworkPuzzle}
            onMarkHomeworkDone={handleMarkHomeworkDone}
            onOpenCoachUpload={() => openCoachSection('homeworks')}
          />
        )}

        {activeTab === 'bear' && (
          <BearBotPage
            profile={profile}
            onRecordBearGame={(lvl, won) => handleRecordBearGame(lvl, won)}
          />
        )}

        {activeTab === 'practice' && (
          <PracticePage
            key={practiceMenuNonce}
            puzzles={freePuzzles}
            stepsPuzzles={stepsPuzzles}
            profile={profile}
            loadingInitial={loadingFreePuzzles}
            onAddPuzzles={handleAddFreePuzzles}
            onSolveFreePractice={handleSolveFreePractice}
          />
        )}

        {activeTab === 'chat' && (
          <ChatPage
            currentAccount={currentAccount}
            allAccounts={accounts}
            messages={chatMessages}
            loading={loadingChat}
            onSendMessage={handleSendChatMessage}
            onDeleteMessage={handleDeleteChatMessage}
            onRefreshMessages={refreshChatMessages}
          />
        )}

        {activeTab === 'coach' && isCoach && (
          <CoachAdminPage
            accounts={accounts}
            tournaments={tournaments}
            homeworks={homeworks}
            openingStudies={openingStudies}
            initialSection={coachInitialSection}
            todayStr={todayStr}
            onRenameAccount={handleRenameStudentAccount}
            onDeleteAccount={handleDeleteStudentAccount}
            onUpsertTournament={handleUpsertTournament}
            onDeleteTournament={handleDeleteTournament}
            onPublishHomework={handlePublishHomework}
            onDeleteHomework={handleDeleteHomework}
            onUpsertOpeningStudy={handleUpsertOpeningStudy}
            onDeleteOpeningStudy={handleDeleteOpeningStudy}
          />
        )}

        {activeTab === 'profile' && !isCoach && (
          <ProfilePage
            account={currentAccount}
            profile={profile}
            todayStr={todayStr}
            onUpdateProfile={updateProfileState}
            onSyncAccountInfo={handleSyncAccountInfo}
            onResetProgress={handleResetProgress}
            onLogout={handleLogout}
          />
        )}
      </main>

      {activeTab !== 'chat' && (
        <button
          type="button"
          onClick={() => navigateToTab('chat')}
          title="Mở Phòng Chat CLB"
          className="fixed bottom-5 right-5 z-30 flex items-center gap-2 px-4 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white shadow-lg border border-stone-700 transition-transform hover:scale-105"
        >
          <MessageSquare className="w-4 h-4 text-wood-300" />
          <span className="text-xs sm:text-sm font-bold">Chat CLB</span>
          {unreadChatCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-wood-500 text-white text-[10px] font-bold">
              {unreadChatCount}
            </span>
          )}
        </button>
      )}

      <footer className="border-t border-stone-200/90 bg-white/90 backdrop-blur-md py-5 px-4 text-center text-xs text-stone-600">
        <p>
          <span className="font-bold text-stone-900">Chess with Coach Viet</span> •{' '}
          <span className="text-wood-700 font-semibold">HLV Phùng Đức Việt</span> • CSDL{' '}
          <span className="text-stone-800 font-semibold">Supabase</span> • Tài khoản:{' '}
          <span className="text-wood-700 font-semibold">
            {isCoach
              ? 'Vai trò HLV (Quản trị viên)'
              : `${currentAccount.platform === 'lichess' ? 'Lichess' : 'Chess.com'} @${
                  currentAccount.platformUsername
                }`}
          </span>
        </p>
      </footer>
    </div>
  );
};

export default App;
