import React, { useEffect, useMemo, useState } from 'react';
import { AuthGatePage } from './components/AuthGatePage';
import { BearBotPage } from './components/BearBotPage';
import { CoachAdminPage } from './components/CoachAdminPage';
import { DailyQuestsPage } from './components/DailyQuestsPage';
import { HomePage } from './components/HomePage';
import { HomeworkPage } from './components/HomeworkPage';
import { Navbar } from './components/Navbar';
import { PracticePage } from './components/PracticePage';
import { ProfilePage } from './components/ProfilePage';
import { FALLBACK_PUZZLES } from './data/mockData';
import {
  BearLevel,
  DailyQuestItem,
  DailyQuestSet,
  HomeworkAssignment,
  KidProfile,
  Puzzle,
  RegisteredAccount,
  TabId,
  TournamentInfo,
} from './types';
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
  loadCachedDailyQuestSet,
  loadCurrentAccountId,
  loadFreePuzzles,
  loadHomeworks,
  loadTournaments,
  loadUsedDailyPuzzleHistory,
  normalizeStoredProfile,
  saveAccounts,
  saveCachedDailyQuestSet,
  saveCurrentAccountId,
  saveFreePuzzles,
  saveHomeworks,
  saveTournaments,
  saveUsedDailyPuzzleHistory,
} from './utils/storage';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [practiceMenuNonce, setPracticeMenuNonce] = useState(0);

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

  // Coach-managed Tournaments & Homework Assignments
  const [tournaments, setTournaments] = useState<TournamentInfo[]>(() => loadTournaments());
  const [homeworks, setHomeworks] = useState<HomeworkAssignment[]>(() => loadHomeworks());

  // 1. Daily Quests (ONLY source of Ranked Stars — strictly 5 quests/day, rotated daily)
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

  // Load or Rotate Today's 5 Daily Quests whenever `todayStr` changes
  useEffect(() => {
    const cached = loadCachedDailyQuestSet(todayStr);
    if (cached && cached.date === todayStr) {
      if (!dailyQuestSet || dailyQuestSet.date !== todayStr) {
        setDailyQuestSet(cached);
      }
      return;
    }

    let cancelled = false;
    setLoadingDailyQuests(true);
    const historyIds = loadUsedDailyPuzzleHistory();

    fetchDailyQuestsForDate(todayStr, historyIds, stepsPuzzles)
      .then((set) => {
        if (cancelled) return;
        setDailyQuestSet(set);
        saveCachedDailyQuestSet(set);
        saveUsedDailyPuzzleHistory([
          ...historyIds,
          ...set.quests.map((q) => q.puzzle.id),
        ]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDailyQuests(false);
      });

    return () => {
      cancelled = true;
    };
  }, [todayStr, dailyQuestSet, stepsPuzzles]);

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

  const handleRegisterAccount = (newAccount: RegisteredAccount) => {
    const studentAcc: RegisteredAccount = { ...newAccount, role: 'student' };
    const nextAccounts = [studentAcc, ...accounts.filter((a) => a.id !== studentAcc.id)];
    setAccounts(nextAccounts);
    saveAccounts(nextAccounts);
    setCoachSessionAccount(null);
    setCurrentAccountId(studentAcc.id);
    saveCurrentAccountId(studentAcc.id);
    setActiveTab('home');
  };

  const handleLoginAccount = (loggedAccount: RegisteredAccount) => {
    const refreshed: RegisteredAccount = {
      ...loggedAccount,
      role: 'student',
      profile: normalizeStoredProfile(loggedAccount.profile, loggedAccount.platformUsername),
    };
    const nextAccounts = accounts.map((a) => (a.id === refreshed.id ? refreshed : a));
    setAccounts(nextAccounts);
    saveAccounts(nextAccounts);
    setCoachSessionAccount(null);
    setCurrentAccountId(refreshed.id);
    saveCurrentAccountId(refreshed.id);
    setActiveTab('home');
  };

  const handleCoachLogin = (coachAcc: RegisteredAccount) => {
    setCoachSessionAccount(coachAcc);
    setCurrentAccountId(COACH_ACCOUNT_ID);
    saveCurrentAccountId(COACH_ACCOUNT_ID);
    setActiveTab('coach');
  };

  const handleLogout = () => {
    setCoachSessionAccount(null);
    setCurrentAccountId(null);
    saveCurrentAccountId(null);
    setActiveTab('home');
  };

  const updateCurrentAccount = (updater: (acc: RegisteredAccount) => RegisteredAccount) => {
    if (!currentAccountId) return;
    if (currentAccountId === COACH_ACCOUNT_ID) {
      setCoachSessionAccount((prev) => updater(prev || buildCoachSessionAccount()));
      return;
    }
    setAccounts((prev) => {
      const next = prev.map((acc) => (acc.id === currentAccountId ? updater(acc) : acc));
      saveAccounts(next);
      return next;
    });
  };

  const updateProfileState = (nextProfile: KidProfile) => {
    updateCurrentAccount((acc) => ({
      ...acc,
      profile: {
        ...nextProfile,
        lastActiveDate: getTodayStr(),
      },
    }));
  };

  const handleSyncAccountInfo = (updatedAccount: RegisteredAccount) => {
    updateCurrentAccount(() => updatedAccount);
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
   * Strictly capped at 5 quests per calendar date — never allows solving > 5/day.
   */
  const handleCompleteDailyQuest = (quest: DailyQuestItem, set: DailyQuestSet) => {
    updateCurrentAccount((acc) => {
      const prev = acc.profile;
      const dateKey = set.date;
      const doneToday = prev.dailyCompletedByDate[dateKey] || [];
      if (doneToday.length >= 5 || doneToday.includes(quest.questId)) {
        return acc;
      }

      const nextDoneToday = [...doneToday, quest.questId].slice(0, 5);
      let addedStars = quest.starsReward;

      const allQuestsCompleted =
        nextDoneToday.length >= 5 &&
        set.quests.slice(0, 5).every((q) => nextDoneToday.includes(q.questId));
      const alreadyClaimedBonus = prev.dailyBonusDates.includes(dateKey);
      let nextBonusDates = prev.dailyBonusDates;

      if (allQuestsCompleted && !alreadyClaimedBonus) {
        addedStars += set.allCompletedBonusStars;
        nextBonusDates = [...prev.dailyBonusDates, dateKey];
      }

      return {
        ...acc,
        profile: {
          ...prev,
          totalStars: prev.totalStars + addedStars,
          dailyCompletedByDate: {
            ...prev.dailyCompletedByDate,
            [dateKey]: nextDoneToday,
          },
          dailyBonusDates: nextBonusDates,
          lastActiveDate: getTodayStr(),
        },
      };
    });
  };

  /**
   * Free Theme Practice does NOT award stars.
   */
  const handleSolveFreePractice = (puzzle: Puzzle) => {
    updateCurrentAccount((acc) => {
      const prev = acc.profile;
      if (prev.solvedPuzzleIds.includes(puzzle.id)) return acc;
      return {
        ...acc,
        profile: {
          ...prev,
          solvedPuzzleIds: [...prev.solvedPuzzleIds, puzzle.id],
          lastActiveDate: getTodayStr(),
        },
      };
    });
  };

  /**
   * Homework completion tracking (0 Ranked Stars).
   */
  const handleSolveHomeworkPuzzle = (assignmentId: string, puzzle: Puzzle) => {
    const hw = homeworks.find((h) => h.id === assignmentId);
    updateCurrentAccount((acc) => {
      const prev = acc.profile;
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
          lastActiveDate: getTodayStr(),
        },
      };
    });
  };

  const handleMarkHomeworkDone = (assignmentId: string) => {
    updateCurrentAccount((acc) => {
      const prev = acc.profile;
      if (prev.completedHomeworkIds.includes(assignmentId)) return acc;
      return {
        ...acc,
        profile: {
          ...prev,
          completedHomeworkIds: [...prev.completedHomeworkIds, assignmentId],
          lastActiveDate: getTodayStr(),
        },
      };
    });
  };

  /**
   * Playing vs Coach Viet does NOT award stars.
   */
  const handleRecordBearGame = (level: BearLevel, won: boolean) => {
    updateCurrentAccount((acc) => {
      const prev = acc.profile;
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
          lastActiveDate: getTodayStr(),
        },
      };
    });
  };

  // Coach Management Actions
  const handleDeleteStudentAccount = (accountId: string) => {
    if (accountId === COACH_ACCOUNT_ID) return;
    setAccounts((prev) => {
      const next = prev.filter((a) => a.id !== accountId);
      saveAccounts(next);
      return next;
    });
  };

  const handleSaveTournaments = (next: TournamentInfo[]) => {
    setTournaments(next);
    saveTournaments(next);
  };

  const handleSaveHomeworks = (next: HomeworkAssignment[]) => {
    setHomeworks(next);
    saveHomeworks(next);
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
    setActiveTab(tab);
    if (tab === 'practice') {
      setPracticeMenuNonce((n) => n + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={navigateToTab}
        account={currentAccount}
        profile={profile}
        homeworkCount={homeworks.length}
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
            onNavigate={navigateToTab}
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
            onOpenCoachUpload={() => navigateToTab('coach')}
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

        {activeTab === 'coach' && isCoach && (
          <CoachAdminPage
            accounts={accounts}
            tournaments={tournaments}
            homeworks={homeworks}
            todayStr={todayStr}
            onDeleteAccount={handleDeleteStudentAccount}
            onSaveTournaments={handleSaveTournaments}
            onSaveHomeworks={handleSaveHomeworks}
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

      <footer className="border-t border-stone-200 bg-white py-5 px-4 text-center text-xs text-stone-500">
        <p>
          <span className="font-bold text-stone-900">Cờ Vua HLV Phùng Đức Việt</span> • Kho bài tập từ{' '}
          <span className="text-stone-800 font-semibold">Lichess.org & Giáo trình Steps</span> • Tài khoản:{' '}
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
