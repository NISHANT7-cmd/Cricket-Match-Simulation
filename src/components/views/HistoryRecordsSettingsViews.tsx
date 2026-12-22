import { useEffect, useState } from 'react';
import { Trophy, RefreshCw, Sun, Moon, Check } from 'lucide-react';
import { apiJson, type SeasonSnapshot, type Team } from '../../lib/api.ts';
import { TeamLogo } from '../TeamLogo.tsx';

export function HistoryView({
  snapshot,
  onOpenMatch,
}: {
  snapshot: SeasonSnapshot;
  onOpenMatch: (id: number) => void;
}) {
  const { matches, teams, season } = snapshot;
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const [teamFilter, setTeamFilter] = useState('all');

  const completed = matches
    .filter((m) => m.status === 'completed' || m.status === 'no_result')
    .filter((m) => (teamFilter === 'all' ? true : String(m.homeTeamId) === teamFilter || String(m.awayTeamId) === teamFilter))
    .sort((a, b) => b.matchNumber - a.matchNumber);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Match History &amp; Archive</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {completed.length} permanently archived matches in {season.name}. Click any match to inspect full scorecard &amp; ball-by-ball log.
          </p>
        </div>
        <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]">
          <option value="all">All Teams</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.shortCode}</option>)}
        </select>
      </div>

      {completed.length === 0 ? (
        <div className="p-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-center text-sm text-slate-500">
          Completed matches are permanently stored here and never overwritten when new matches start.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {completed.map((m) => {
            const h = teamMap.get(m.homeTeamId);
            const a = teamMap.get(m.awayTeamId);
            return (
              <button
                key={m.id}
                onClick={() => onOpenMatch(m.id)}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-emerald-500/60 text-left transition-colors cursor-pointer space-y-3"
              >
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Match #{m.matchNumber} · {m.stage.replace('_', ' ').toUpperCase()}</span>
                  <span className="font-mono">{m.scheduledDate}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {h && <TeamLogo shortCode={h.shortCode} primaryColor={h.primaryColor} secondaryColor={h.secondaryColor} size="sm" />}
                    <span className="font-display text-xl font-bold text-slate-900 dark:text-white">{h?.shortCode}</span>
                  </div>
                  <span className="text-xs text-slate-400">vs</span>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xl font-bold text-slate-900 dark:text-white">{a?.shortCode}</span>
                    {a && <TeamLogo shortCode={a.shortCode} primaryColor={a.primaryColor} secondaryColor={a.secondaryColor} size="sm" />}
                  </div>
                </div>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{m.resultSummary}</p>
                <p className="text-[11px] text-slate-500">{m.venue} · {m.pitchType}</p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface RecordsData {
  seasons: {
    id: number;
    name: string;
    year: number;
    status: string;
    champion: Team | null;
    runnerUp: Team | null;
    orangeCap: string | null;
    purpleCap: string | null;
    mvp: string | null;
  }[];
  franchises: Team[];
  totalCompletedMatches: number;
}

export function RecordsView() {
  const [data, setData] = useState<RecordsData | null>(null);

  useEffect(() => {
    apiJson<RecordsData>('/api/records').then(setData).catch(() => setData(null));
  }, []);

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading historical IPL records...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">IPL Records &amp; Season History</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Multi-season archive · {data.seasons.length} season(s) · {data.totalCompletedMatches} completed matches recorded
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-500" />
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Season Winners &amp; Awards</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 pl-5 text-left">Season</th>
                <th className="py-3 px-2 text-left">Status</th>
                <th className="py-3 px-2 text-left">Champion</th>
                <th className="py-3 px-2 text-left">Runner-up</th>
                <th className="py-3 px-2 text-left">Orange Cap</th>
                <th className="py-3 px-2 text-left">Purple Cap</th>
                <th className="py-3 pr-5 text-left">MVP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.seasons.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 pl-5 font-semibold text-slate-900 dark:text-white">{s.name}</td>
                  <td className="py-3 px-2 capitalize text-slate-500">{s.status}</td>
                  <td className="py-3 px-2 font-semibold text-emerald-600 dark:text-emerald-400">{s.champion?.name ?? 'TBD'}</td>
                  <td className="py-3 px-2 text-slate-500">{s.runnerUp?.name ?? 'TBD'}</td>
                  <td className="py-3 px-2 text-amber-600 dark:text-amber-400">{s.orangeCap ?? '—'}</td>
                  <td className="py-3 px-2 text-purple-600 dark:text-purple-400">{s.purpleCap ?? '—'}</td>
                  <td className="py-3 pr-5">{s.mvp ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Franchise Championship Leaderboard</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 p-5">
          {data.franchises.map((f) => (
            <div key={f.id} className="p-4 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2">
              <div className="flex items-center gap-2.5">
                <TeamLogo shortCode={f.shortCode} primaryColor={f.primaryColor} secondaryColor={f.secondaryColor} size="sm" />
                <div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">{f.shortCode}</p>
                  <p className="font-mono text-xs text-amber-500 font-bold">{f.titlesWon} Titles</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">{f.championshipYears || 'Seeking first title'}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsAdminView({
  snapshot,
  isDark,
  onToggleTheme,
  onRefresh,
  onSignOut,
}: {
  snapshot: SeasonSnapshot;
  isDark: boolean;
  onToggleTheme: () => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}) {
  const { season } = snapshot;
  const [rules, setRules] = useState(season.rulesJson);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSaveRules = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiJson(`/api/seasons/${season.id}/rules`, {
        method: 'PATCH',
        body: JSON.stringify(rules),
      });
      await onRefresh();
      setMsg('Tournament rules saved and points table updated.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save rules');
    } finally {
      setBusy(false);
    }
  };

  const handleReconcile = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await apiJson(`/api/seasons/${season.id}/reconcile`, { method: 'POST' });
      await onRefresh();
      setMsg('All standings, Net Run Rates, and player season statistics reconciled from PostgreSQL match records.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Reconciliation failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Settings &amp; Admin Control</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Appearance, tournament rules, data reconciliation, and account controls.
        </p>
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-600 dark:text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4" />
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Tournament Rules ({season.name})</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500">Points for Win</span>
              <input type="number" min={1} max={4} value={rules.pointsForWin} onChange={(e) => setRules({ ...rules, pointsForWin: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Points for No Result</span>
              <input type="number" min={0} max={2} value={rules.pointsForNoResult} onChange={(e) => setRules({ ...rules, pointsForNoResult: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Max Overseas in XI</span>
              <input type="number" min={1} max={11} value={rules.maxOverseasInXI} onChange={(e) => setRules({ ...rules, maxOverseasInXI: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Max Overs Per Bowler</span>
              <input type="number" min={1} max={5} value={rules.maxOversPerBowler} onChange={(e) => setRules({ ...rules, maxOversPerBowler: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
            </label>
          </div>
          <button
            onClick={handleSaveRules}
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs cursor-pointer"
          >
            Save Tournament Rules
          </button>
        </div>

        <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Interface Theme</h2>
              <p className="text-xs text-slate-500">Switch between deep broadcast dark mode and crisp daylight mode.</p>
            </div>
            <button
              onClick={onToggleTheme}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-500" />}
              {isDark ? 'Light Mode' : 'Dark Mode'}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">Data Consistency Controls</h3>
            <p className="text-xs text-slate-500">
              Recompute points table, official Net Run Rate, and player season totals directly from stored completed matches.
            </p>
            <button
              onClick={handleReconcile}
              disabled={busy}
              className="px-4 py-2 rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-2 hover:bg-emerald-500/10 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reconcile Season Statistics
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={onSignOut}
              className="px-4 py-2 rounded-lg border border-red-500/40 text-red-500 text-xs font-medium hover:bg-red-500/10 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
