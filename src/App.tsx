import { useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  LayoutDashboard,
  Layers,
  Shield,
  Users,
  UserCheck,
  ListChecks,
  Radio,
  Calendar,
  TableProperties,
  Award,
  BarChart3,
  History,
  Trophy,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
} from 'lucide-react';
import { auth, signInWithGoogle, logOut } from './lib/firebase.ts';
import { apiJson, type Player, type Season, type SeasonSnapshot } from './lib/api.ts';
import { LandingAuthGate } from './components/LandingAuthGate.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { TeamsView } from './components/views/TeamsView.tsx';
import { PlayersView } from './components/views/PlayersView.tsx';
import { SquadsAndXiView } from './components/views/SquadsAndXiView.tsx';
import { LiveMatchCentreView } from './components/views/LiveMatchCentreView.tsx';
import { SeasonsView, ScheduleView, PointsTableView } from './components/views/TournamentViews.tsx';
import { LeaderboardsView, TeamStatsView } from './components/views/AnalyticsViews.tsx';
import { HistoryView, RecordsView, SettingsAdminView } from './components/views/HistoryRecordsSettingsViews.tsx';

type NavTab =
  | 'dashboard'
  | 'seasons'
  | 'teams'
  | 'players'
  | 'squads'
  | 'playing-xi'
  | 'live-match'
  | 'schedule'
  | 'points-table'
  | 'leaderboards'
  | 'team-stats'
  | 'history'
  | 'records'
  | 'settings';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Home Dashboard', icon: LayoutDashboard },
  { id: 'seasons', label: 'IPL Seasons', icon: Layers },
  { id: 'teams', label: 'Teams', icon: Shield },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'squads', label: 'Squads', icon: UserCheck },
  { id: 'playing-xi', label: 'Playing XI', icon: ListChecks },
  { id: 'live-match', label: 'Live Match Centre', icon: Radio },
  { id: 'schedule', label: 'Match Schedule', icon: Calendar },
  { id: 'points-table', label: 'Points Table', icon: TableProperties },
  { id: 'leaderboards', label: 'Player Leaderboards', icon: Award },
  { id: 'team-stats', label: 'Team Statistics', icon: BarChart3 },
  { id: 'history', label: 'Match History', icon: History },
  { id: 'records', label: 'IPL Records', icon: Trophy },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [seasons, setSeasons] = useState<Season[]>([]);
  const [activeSeasonId, setActiveSeasonId] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<SeasonSnapshot | null>(null);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null);
  const [selectedTeamForXi, setSelectedTeamForXi] = useState<number | null>(null);
  const [selectedTeamForSquads, setSelectedTeamForSquads] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem('creasehq-theme');
    const dark = saved ? saved === 'dark' : true;
    setIsDark(dark);
    document.documentElement.classList.toggle('dark', dark);
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    localStorage.setItem('creasehq-theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  };

  useEffect(() => {
    return onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
  }, []);

  const loadSeasonData = useCallback(async (seasonId: number) => {
    const [snap, playersRes, seasonsRes] = await Promise.all([
      apiJson<SeasonSnapshot>(`/api/seasons/${seasonId}/snapshot`),
      apiJson<{ players: Player[] }>('/api/players'),
      apiJson<{ seasons: Season[] }>('/api/seasons'),
    ]);
    setSnapshot(snap);
    setAllPlayers(playersRes.players);
    setSeasons(seasonsRes.seasons);
  }, []);

  useEffect(() => {
    if (!user) {
      setSnapshot(null);
      setSeasons([]);
      setActiveSeasonId(null);
      return;
    }
    let cancelled = false;
    const init = async () => {
      setLoadingWorkspace(true);
      setError(null);
      try {
        const boot = await apiJson<{ seasons: Season[] }>('/api/bootstrap', { method: 'POST' });
        if (cancelled) return;
        setSeasons(boot.seasons);
        const targetId = boot.seasons[0]?.id ?? null;
        if (targetId) {
          setActiveSeasonId(targetId);
          await loadSeasonData(targetId);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not initialize your IPL workspace.');
        }
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [user, loadSeasonData]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setActiveTab('dashboard');
  };

  const handleSwitchSeason = async (id: number) => {
    setActiveSeasonId(id);
    setSelectedMatchId(null);
    setLoadingWorkspace(true);
    try {
      await loadSeasonData(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load season');
    } finally {
      setLoadingWorkspace(false);
    }
  };

  const handleRefresh = async () => {
    if (!activeSeasonId) return;
    await loadSeasonData(activeSeasonId);
  };

  const handleOpenMatch = (matchId: number) => {
    setSelectedMatchId(matchId);
    setActiveTab('live-match');
    setMobileMenuOpen(false);
  };

  const handleBulkSim = async (count: number) => {
    if (!activeSeasonId) return;
    setBusyAction('bulk');
    setError(null);
    try {
      const res = await apiJson<{ completed: number; snapshot: SeasonSnapshot }>(
        `/api/seasons/${activeSeasonId}/simulate-bulk`,
        {
          method: 'POST',
          body: JSON.stringify({ count }),
        },
      );
      setSnapshot(res.snapshot);
      const seasonsRes = await apiJson<{ seasons: Season[] }>('/api/seasons');
      setSeasons(seasonsRes.seasons);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk simulation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0F17] flex items-center justify-center text-slate-400 text-sm">
        Loading CreaseHQ...
      </div>
    );
  }

  if (!user) {
    return <LandingAuthGate onSignIn={handleSignIn} signingIn={signingIn} error={error} />;
  }

  const navigate = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0E1420] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
          <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            CreaseHQ
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate text-slate-900 dark:text-white">{user.displayName || 'Manager'}</p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            onClick={handleSignOut}
            title="Sign out"
            className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-[#0E1420] border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-2xl font-bold">CreaseHQ</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`w-full px-3 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md sticky top-0 z-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {seasons.length > 0 && activeSeasonId && (
              <select
                value={activeSeasonId}
                onChange={(e) => handleSwitchSeason(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] max-w-[180px]"
              >
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500 transition-colors cursor-pointer"
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {error && (
            <div className="mb-6 px-4 py-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          {loadingWorkspace || !snapshot ? (
            <div className="space-y-4">
              <div className="h-44 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
              <div className="grid sm:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  snapshot={snapshot}
                  onOpenMatch={handleOpenMatch}
                  onNavigate={(tab) => navigate(tab as NavTab)}
                  onBulkSim={handleBulkSim}
                  busyAction={busyAction}
                />
              )}
              {activeTab === 'seasons' && (
                <SeasonsView
                  seasons={seasons}
                  activeSeasonId={snapshot.season.id}
                  onSelectSeason={handleSwitchSeason}
                  onCreatedSeason={async (s) => {
                    await handleSwitchSeason(s.id);
                  }}
                />
              )}
              {activeTab === 'teams' && (
                <TeamsView
                  snapshot={snapshot}
                  onRefresh={handleRefresh}
                  onOpenTeamXi={(tid) => {
                    setSelectedTeamForXi(tid);
                    navigate('playing-xi');
                  }}
                  onOpenTeamSquads={(tid) => {
                    setSelectedTeamForSquads(tid);
                    navigate('squads');
                  }}
                />
              )}
              {activeTab === 'players' && (
                <PlayersView snapshot={snapshot} allPlayers={allPlayers} onRefresh={handleRefresh} />
              )}
              {activeTab === 'squads' && (
                <SquadsAndXiView
                  snapshot={snapshot}
                  allPlayers={allPlayers}
                  initialTeamId={selectedTeamForSquads}
                  mode="squads"
                  onRefresh={handleRefresh}
                />
              )}
              {activeTab === 'playing-xi' && (
                <SquadsAndXiView
                  snapshot={snapshot}
                  allPlayers={allPlayers}
                  initialTeamId={selectedTeamForXi}
                  mode="playing-xi"
                  onRefresh={handleRefresh}
                />
              )}
              {activeTab === 'live-match' && (
                <LiveMatchCentreView
                  snapshot={snapshot}
                  matchId={selectedMatchId}
                  onSelectMatch={(id) => setSelectedMatchId(id)}
                  onRefreshSeason={handleRefresh}
                />
              )}
              {activeTab === 'schedule' && (
                <ScheduleView
                  snapshot={snapshot}
                  onOpenMatch={handleOpenMatch}
                  onBulkSim={handleBulkSim}
                  onRefresh={handleRefresh}
                  busyAction={busyAction}
                />
              )}
              {activeTab === 'points-table' && (
                <PointsTableView snapshot={snapshot} onOpenMatch={handleOpenMatch} />
              )}
              {activeTab === 'leaderboards' && <LeaderboardsView snapshot={snapshot} />}
              {activeTab === 'team-stats' && <TeamStatsView snapshot={snapshot} />}
              {activeTab === 'history' && <HistoryView snapshot={snapshot} onOpenMatch={handleOpenMatch} />}
              {activeTab === 'records' && <RecordsView />}
              {activeTab === 'settings' && (
                <SettingsAdminView
                  snapshot={snapshot}
                  isDark={isDark}
                  onToggleTheme={toggleTheme}
                  onRefresh={handleRefresh}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
