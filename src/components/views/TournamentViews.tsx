import { useState } from 'react';
import { Plus, FastForward, Download, Trophy, Play } from 'lucide-react';
import { apiJson, type Season, type SeasonSnapshot } from '../../lib/api.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { downloadCsv } from '../../lib/csv.ts';
import { formatOvers } from '../../shared/cricketTypes.ts';
import { IPL_VENUES } from '../../shared/franchises.ts';

export function SeasonsView({
  seasons,
  activeSeasonId,
  onSelectSeason,
  onCreatedSeason,
}: {
  seasons: Season[];
  activeSeasonId: number;
  onSelectSeason: (id: number) => void;
  onCreatedSeason: (season: Season) => Promise<void>;
}) {
  const [name, setName] = useState(`IPL Season ${new Date().getFullYear() + 1}`);
  const [year, setYear] = useState(2027);
  const [overs, setOvers] = useState(20);
  const [copyFrom, setCopyFrom] = useState<number>(activeSeasonId);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleCreate = async () => {
    setCreating(true);
    setMsg(null);
    try {
      const res = await apiJson<{ season: Season }>('/api/seasons', {
        method: 'POST',
        body: JSON.stringify({
          name,
          year,
          oversPerInnings: overs,
          copySquadsFromSeasonId: copyFrom || undefined,
        }),
      });
      await onCreatedSeason(res.season);
      setMsg(`Created ${res.season.name} with 70 league fixtures.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to create season');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">IPL Seasons</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Switch between isolated seasons or launch a new edition while preserving previous historical databases.
        </p>
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-600 dark:text-emerald-300">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          {seasons.map((s) => (
            <button
              key={s.id}
              onClick={() => onSelectSeason(s.id)}
              className={`w-full p-5 rounded-xl border text-left flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                s.id === activeSeasonId
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-400'
              }`}
            >
              <div>
                <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">{s.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                  {s.year} · {s.format} ({s.oversPerInnings} ov) · Status: <span className="capitalize">{s.status}</span>
                </p>
              </div>
              <span className={`text-xs font-semibold ${s.id === activeSeasonId ? 'text-emerald-500' : 'text-slate-400'}`}>
                {s.id === activeSeasonId ? 'Active' : 'Switch →'}
              </span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Create New Season</h2>
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-500">Season Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-slate-500">Year</span>
                <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Overs/Innings</span>
                <input type="number" min={5} max={20} value={overs} onChange={(e) => setOvers(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-slate-500">Carry Over Squads From</span>
              <select value={copyFrom} onChange={(e) => setCopyFrom(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                <option value={0}>Empty Squads (Draft Manually)</option>
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
          </div>
          <button
            onClick={handleCreate}
            disabled={creating}
            className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Creating Season...' : 'Create Season & Generate Fixtures'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ScheduleView({
  snapshot,
  onOpenMatch,
  onBulkSim,
  onRefresh,
  busyAction,
}: {
  snapshot: SeasonSnapshot;
  onOpenMatch: (id: number) => void;
  onBulkSim: (count: number) => Promise<void>;
  onRefresh: () => Promise<void>;
  busyAction: string | null;
}) {
  const { season, teams, matches } = snapshot;
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const [filterStatus, setFilterStatus] = useState<'all' | 'scheduled' | 'live' | 'completed'>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [newHome, setNewHome] = useState(teams[0]?.id ?? 0);
  const [newAway, setNewAway] = useState(teams[1]?.id ?? 0);
  const [newVenue, setNewVenue] = useState<string>(IPL_VENUES[0].name);
  const [newDate, setNewDate] = useState('2026-05-15');

  const filtered = matches.filter((m) => {
    if (filterStatus === 'live' && m.status !== 'live' && m.status !== 'paused') return false;
    if (filterStatus !== 'all' && filterStatus !== 'live' && m.status !== filterStatus) return false;
    if (teamFilter !== 'all' && String(m.homeTeamId) !== teamFilter && String(m.awayTeamId) !== teamFilter) return false;
    return true;
  });

  const scheduledCount = matches.filter((m) => m.status === 'scheduled').length;

  const handleScheduleCustom = async () => {
    await apiJson(`/api/seasons/${season.id}/matches`, {
      method: 'POST',
      body: JSON.stringify({
        homeTeamId: newHome,
        awayTeamId: newAway,
        venue: newVenue,
        scheduledDate: newDate,
        oversLimit: season.oversPerInnings,
      }),
    });
    await onRefresh();
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Match Schedule</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {matches.length} fixtures · {scheduledCount} upcoming · Double round-robin league + playoffs
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() =>
              downloadCsv(
                `fixtures-${season.year}.csv`,
                ['match', 'stage', 'date', 'home', 'away', 'venue', 'pitch', 'status', 'result'],
                matches.map((m) => [
                  m.matchNumber,
                  m.stage,
                  m.scheduledDate,
                  teamMap.get(m.homeTeamId)?.shortCode,
                  teamMap.get(m.awayTeamId)?.shortCode,
                  m.venue,
                  m.pitchType,
                  m.status,
                  m.resultSummary ?? '',
                ]),
              )
            }
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Match
          </button>
          {scheduledCount > 0 && (
            <>
              <button
                onClick={() => onBulkSim(5)}
                disabled={busyAction !== null}
                className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                {busyAction === 'bulk' ? 'Simulating...' : 'Sim Next 5'}
              </button>
              <button
                onClick={() => onBulkSim(Math.min(70, scheduledCount))}
                disabled={busyAction !== null}
                className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Sim Remaining ({Math.min(70, scheduledCount)})
              </button>
            </>
          )}
        </div>
      </div>

      {showAdd && (
        <div className="p-5 rounded-xl border border-emerald-500/40 bg-white dark:bg-[#111827] grid sm:grid-cols-5 gap-3 text-xs items-end">
          <label className="space-y-1">
            <span className="text-slate-500">Home Team</span>
            <select value={newHome} onChange={(e) => setNewHome(Number(e.target.value))} className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              {teams.map((t) => <option key={t.id} value={t.id}>{t.shortCode}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Away Team</span>
            <select value={newAway} onChange={(e) => setNewAway(Number(e.target.value))} className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              {teams.map((t) => <option key={t.id} value={t.id}>{t.shortCode}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Venue</span>
            <select value={newVenue} onChange={(e) => setNewVenue(e.target.value)} className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
              {IPL_VENUES.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Date</span>
            <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-transparent" />
          </label>
          <button onClick={handleScheduleCustom} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer">
            Schedule
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['all', 'scheduled', 'live', 'completed'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                filterStatus === st ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]">
          <option value="all">All Teams</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.shortCode}</option>)}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800">
        {filtered.map((m) => {
          const h = teamMap.get(m.homeTeamId);
          const a = teamMap.get(m.awayTeamId);
          return (
            <div key={m.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/30">
              <div className="flex items-center gap-4 min-w-0">
                <span className="font-mono text-xs text-slate-400 w-9 shrink-0">#{m.matchNumber}</span>
                <div className="flex items-center gap-2.5 min-w-0">
                  {h && <TeamLogo shortCode={h.shortCode} primaryColor={h.primaryColor} secondaryColor={h.secondaryColor} size="xs" />}
                  <span className="font-semibold text-sm text-slate-900 dark:text-white">{h?.shortCode}</span>
                  <span className="text-xs text-slate-400">vs</span>
                  {a && <TeamLogo shortCode={a.shortCode} primaryColor={a.primaryColor} secondaryColor={a.secondaryColor} size="xs" />}
                  <span className="font-semibold text-sm text-slate-900 dark:text-white">{a?.shortCode}</span>
                </div>
                <div className="hidden md:block text-xs text-slate-500 dark:text-slate-400 truncate">
                  {m.scheduledDate} · {m.venue} {m.stage !== 'league' ? `· ${m.stage.replace('_', ' ').toUpperCase()}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-xs ${m.status === 'completed' ? 'text-emerald-600 dark:text-emerald-400' : m.status === 'live' ? 'text-amber-500 font-semibold' : 'text-slate-400'}`}>
                  {m.resultSummary ?? m.status}
                </span>
                <button
                  onClick={() => onOpenMatch(m.id)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3" />
                  {m.status === 'completed' ? 'Scorecard' : m.status === 'live' ? 'Resume' : 'Play'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PointsTableView({
  snapshot,
  onOpenMatch,
}: {
  snapshot: SeasonSnapshot;
  onOpenMatch: (id: number) => void;
}) {
  const { standings, playoffs, teams, season } = snapshot;
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const roundLabel: Record<string, string> = {
    qualifier_1: 'Qualifier 1 (1st vs 2nd)',
    eliminator: 'Eliminator (3rd vs 4th)',
    qualifier_2: 'Qualifier 2 (L Q1 vs W Elim)',
    final: 'IPL Final',
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Points Table &amp; Playoffs</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {season.name} · Win: {season.rulesJson.pointsForWin} pts · NR: {season.rulesJson.pointsForNoResult} pt · Official NRR sorting
          </p>
        </div>
        <button
          onClick={() =>
            downloadCsv(
              `points-table-${season.year}.csv`,
              ['pos', 'team', 'played', 'won', 'lost', 'no_result', 'points', 'nrr', 'runs_for', 'runs_against'],
              standings.map((r) => [r.position, r.team?.shortCode, r.played, r.won, r.lost, r.noResult, r.points, r.nrr, r.runsFor, r.runsAgainst]),
            )
          }
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Full Points Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] font-medium text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 pl-5 pr-2 text-left">Pos</th>
                <th className="py-3 px-2 text-left">Team</th>
                <th className="py-3 px-2 text-right">P</th>
                <th className="py-3 px-2 text-right">W</th>
                <th className="py-3 px-2 text-right">L</th>
                <th className="py-3 px-2 text-right">NR</th>
                <th className="py-3 px-2 text-right">Pts</th>
                <th className="py-3 px-2 text-right">NRR</th>
                <th className="py-3 px-2 text-right">For</th>
                <th className="py-3 px-2 text-right">Against</th>
                <th className="py-3 pl-2 pr-5 text-right">Last 5</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-xs tabular-nums">
              {standings.map((r) => (
                <tr key={r.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${r.position <= 4 ? 'bg-emerald-500/[0.03]' : ''}`}>
                  <td className="py-3 pl-5 pr-2 text-slate-500">{r.position}</td>
                  <td className="py-3 px-2 font-sans">
                    <div className="flex items-center gap-2.5">
                      {r.team && <TeamLogo shortCode={r.team.shortCode} primaryColor={r.team.primaryColor} secondaryColor={r.team.secondaryColor} size="sm" />}
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">{r.team?.name}</span>
                        {r.position <= 4 && r.played > 0 && (
                          <span className="ml-2 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">QUALIFIED</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-2 text-right">{r.played}</td>
                  <td className="py-3 px-2 text-right">{r.won}</td>
                  <td className="py-3 px-2 text-right">{r.lost}</td>
                  <td className="py-3 px-2 text-right">{r.noResult}</td>
                  <td className="py-3 px-2 text-right font-bold text-slate-900 dark:text-white">{r.points}</td>
                  <td className={`py-3 px-2 text-right font-semibold ${r.nrr > 0 ? 'text-emerald-600 dark:text-emerald-400' : r.nrr < 0 ? 'text-red-500' : 'text-slate-400'}`}>
                    {r.nrr >= 0 ? `+${r.nrr.toFixed(3)}` : r.nrr.toFixed(3)}
                  </td>
                  <td className="py-3 px-2 text-right text-slate-500">{r.runsFor}/{formatOvers(r.oversForBalls)}</td>
                  <td className="py-3 px-2 text-right text-slate-500">{r.runsAgainst}/{formatOvers(r.oversAgainstBalls)}</td>
                  <td className="py-3 pl-2 pr-5 text-right">
                    <div className="inline-flex items-center gap-1">
                      {r.formJson.length === 0 ? <span className="text-slate-400">—</span> : r.formJson.map((x, i) => (
                        <span key={i} className={`w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center ${
                          x === 'W' ? 'bg-emerald-500/20 text-emerald-500' : x === 'L' ? 'bg-red-500/20 text-red-500' : 'bg-amber-500/20 text-amber-500'
                        }`}>
                          {x}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Playoff Bracket */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-500" />
          <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Playoff Bracket</h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {['qualifier_1', 'eliminator', 'qualifier_2', 'final'].map((roundKey) => {
            const po = playoffs.find((p) => p.round === roundKey);
            const tA = po?.teamAId ? teamMap.get(po.teamAId) : null;
            const tB = po?.teamBId ? teamMap.get(po.teamBId) : null;
            const winner = po?.winnerTeamId ? teamMap.get(po.winnerTeamId) : null;
            return (
              <div
                key={roundKey}
                className={`p-5 rounded-xl border bg-white dark:bg-[#111827] flex flex-col justify-between gap-4 ${
                  roundKey === 'final' ? 'border-amber-500/50' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <p className={`text-xs font-semibold ${roundKey === 'final' ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {roundLabel[roundKey]}
                  </p>
                  <div className="mt-4 space-y-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {tA && <TeamLogo shortCode={tA.shortCode} primaryColor={tA.primaryColor} secondaryColor={tA.secondaryColor} size="xs" />}
                        <span className={winner?.id === tA?.id ? 'font-bold text-emerald-500' : 'text-slate-700 dark:text-slate-200'}>
                          {tA?.shortCode ?? 'TBD'}
                        </span>
                      </div>
                      {winner?.id === tA?.id && <span className="text-[10px] font-bold text-emerald-500">WIN</span>}
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {tB && <TeamLogo shortCode={tB.shortCode} primaryColor={tB.primaryColor} secondaryColor={tB.secondaryColor} size="xs" />}
                        <span className={winner?.id === tB?.id ? 'font-bold text-emerald-500' : 'text-slate-700 dark:text-slate-200'}>
                          {tB?.shortCode ?? 'TBD'}
                        </span>
                      </div>
                      {winner?.id === tB?.id && <span className="text-[10px] font-bold text-emerald-500">WIN</span>}
                    </div>
                  </div>
                </div>
                {po?.matchId ? (
                  <button
                    onClick={() => onOpenMatch(po.matchId!)}
                    className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium cursor-pointer"
                  >
                    {po.status === 'completed' ? 'View Scorecard' : 'Open Match'}
                  </button>
                ) : (
                  <p className="text-[11px] text-slate-400">Generated once league stage completes</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
