import React, { useEffect, useMemo, useState } from 'react';
import { AuthGatePage } from './components/AuthGatePage';
import { BearBotPage } from './components/BearBotPage';
import { DailyQuestsPage } from './components/DailyQuestsPage';
import { HomePage } from './components/HomePage';
import { Navbar } from './components/Navbar';
import { PracticePage } from './components/PracticePage';
import { ProfilePage } from './components/ProfilePage';
import { FALLBACK_PUZZLES } from './data/mockData';
import {
  BearLevel,
  DailyQuestItem,
  DailyQuestSet,
  KidProfile,
  Puzzle,
  RegisteredAccount,
  TabId,
} from './types';
import {
  fetchDailyQuestsForDate,
  fetchLichessPuzzleBatch,
} from './utils/lichessPuzzles';
import {
  DEFAULT_PROFILE,
  getTodayStr,
  loadAccounts,
  loadCachedDailyQuestSet,
  loadCurrentAccountId,
  loadFreePuzzles,
  normalizeStoredProfile,
  saveAccounts,
  saveCachedDailyQuestSet,
  saveCurrentAccountId,
  saveFreePuzzles,
} from './utils/storage';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [practiceMenuNonce, setPracticeMenuNonce] = useState(0);
  const todayStr = getTodayStr();

  const [accounts, setAccounts] = useState<RegisteredAccount[]>(() => loadAccounts());
  const [currentAccountId, setCurrentAccountId] = useState<string | null>(() =>
    loadCurrentAccountId()
  );

  // 1. Daily Quests (ONLY source of Ranked Stars)
  const [dailyQuestSet, setDailyQuestSet] = useState<DailyQuestSet | null>(() =>
    loadCachedDailyQuestSet(todayStr)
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

  // Load Today's 5 Daily Quests from Lichess
  useEffect(() => {
    if (dailyQuestSet && dailyQuestSet.date === todayStr) return;

    let cancelled = false;
    setLoadingDailyQuests(true);
    fetchDailyQuestsForDate(todayStr)
      .then((set) => {
        if (cancelled) return;
        setDailyQuestSet(set);
        saveCachedDailyQuestSet(set);
      })
      .finally(() => {
        if (!cancelled) setLoadingDailyQuests(false);
      });

    return () => {
      cancelled = true;
    };
  }, [dailyQuestSet, todayStr]);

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

  const currentAccount = useMemo(
    () => accounts.find((a) => a.id === currentAccountId) || null,
    [accounts, currentAccountId]
  );

  const handleRegisterAccount = (newAccount: RegisteredAccount) => {
    const nextAccounts = [newAccount, ...accounts.filter((a) => a.id !== newAccount.id)];
    setAccounts(nextAccounts);
    saveAccounts(nextAccounts);
    setCurrentAccountId(newAccount.id);
    saveCurrentAccountId(newAccount.id);
    setActiveTab('home');
  };

  const handleLoginAccount = (loggedAccount: RegisteredAccount) => {
    const refreshed: RegisteredAccount = {
      ...loggedAccount,
      profile: normalizeStoredProfile(loggedAccount.profile, loggedAccount.platformUsername),
    };
    const nextAccounts = accounts.map((a) => (a.id === refreshed.id ? refreshed : a));
    setAccounts(nextAccounts);
    saveAccounts(nextAccounts);
    setCurrentAccountId(refreshed.id);
    saveCurrentAccountId(refreshed.id);
    setActiveTab('home');
  };

  const handleLogout = () => {
    setCurrentAccountId(null);
    saveCurrentAccountId(null);
    setActiveTab('home');
  };

  const updateCurrentAccount = (updater: (acc: RegisteredAccount) => RegisteredAccount) => {
    if (!currentAccountId) return;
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
   */
  const handleCompleteDailyQuest = (quest: DailyQuestItem, set: DailyQuestSet) => {
    updateCurrentAccount((acc) => {
      const prev = acc.profile;
      const dateKey = set.date;
      const doneToday = prev.dailyCompletedByDate[dateKey] || [];
      if (doneToday.includes(quest.questId)) {
        return acc;
      }

      const nextDoneToday = [...doneToday, quest.questId];
      let addedStars = quest.starsReward;

      const allQuestsCompleted = set.quests.every((q) => nextDoneToday.includes(q.questId));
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
      />
    );
  }

  const profile = currentAccount.profile;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'practice') {
            setPracticeMenuNonce((n) => n + 1);
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        account={currentAccount}
        profile={profile}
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
            onNavigate={(tab) => {
              setActiveTab(tab);
              if (tab === 'practice') {
                setPracticeMenuNonce((n) => n + 1);
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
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

        {activeTab === 'profile' && (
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
          <span className="text-stone-800 font-semibold">Lichess.org</span> • Tài khoản:{' '}
          <span className="text-wood-700 font-semibold">
            {currentAccount.platform === 'lichess' ? 'Lichess' : 'Chess.com'} @{currentAccount.platformUsername}
          </span>
        </p>
      </footer>
    </div>
  );
};

export default App;
