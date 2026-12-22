import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { SeasonSnapshot } from '../../lib/api.ts';
import { downloadCsv } from '../../lib/csv.ts';
import { formatOvers } from '../../shared/cricketTypes.ts';
import { TeamLogo } from '../TeamLogo.tsx';

type LeaderCat =
  | 'orange_cap'
  | 'avg'
  | 'sr'
  | 'sixes'
  | 'fours'
  | 'hundreds'
  | 'fifties'
  | 'purple_cap'
  | 'economy'
  | 'bowl_avg'
  | 'best_bowling'
  | 'dots'
  | 'mvp'
  | 'potm';

export function LeaderboardsView({ snapshot }: { snapshot: SeasonSnapshot }) {
  const { leaderboards, teams, season } = snapshot;
  const [group, setGroup] = useState<'batting' | 'bowling' | 'allround'>('batting');
  const [cat, setCat] = useState<LeaderCat>('orange_cap');
  const [teamFilter, setTeamFilter] = useState('all');

  const battingTabs: { id: LeaderCat; label: string }[] = [
    { id: 'orange_cap', label: 'Orange Cap (Runs)' },
    { id: 'avg', label: 'Highest Average' },
    { id: 'sr', label: 'Best Strike Rate' },
    { id: 'sixes', label: 'Most Sixes' },
    { id: 'fours', label: 'Most Fours' },
    { id: 'hundreds', label: 'Hundreds' },
    { id: 'fifties', label: 'Fifties' },
  ];

  const bowlingTabs: { id: LeaderCat; label: string }[] = [
    { id: 'purple_cap', label: 'Purple Cap (Wkts)' },
    { id: 'economy', label: 'Best Economy' },
    { id: 'bowl_avg', label: 'Best Average' },
    { id: 'best_bowling', label: 'Best Figures' },
    { id: 'dots', label: 'Most Dot Balls' },
  ];

  const allroundTabs: { id: LeaderCat; label: string }[] = [
    { id: 'mvp', label: 'Most Valuable Player' },
    { id: 'potm', label: 'Player of Match Awards' },
  ];

  const rows = useMemo(() => {
    const filtered = leaderboards.filter((r) => (teamFilter === 'all' ? true : String(r.teamId) === teamFilter));
    const batAvg = (r: typeof filtered[number]) => {
      const outs = r.inningsBatted - r.notOuts;
      return outs > 0 ? r.runs / outs : r.runs;
    };
    const sr = (r: typeof filtered[number]) => (r.ballsFaced > 0 ? (r.runs / r.ballsFaced) * 100 : 0);
    const econ = (r: typeof filtered[number]) => (r.legalBallsBowled > 0 ? r.runsConceded / (r.legalBallsBowled / 6) : 99);
    const bAvg = (r: typeof filtered[number]) => (r.wickets > 0 ? r.runsConceded / r.wickets : 999);

    switch (cat) {
      case 'orange_cap':
        return [...filtered].filter((r) => r.inningsBatted > 0).sort((a, b) => b.runs - a.runs);
      case 'avg':
        return [...filtered].filter((r) => r.inningsBatted >= 1).sort((a, b) => batAvg(b) - batAvg(a));
      case 'sr':
        return [...filtered].filter((r) => r.ballsFaced >= 15).sort((a, b) => sr(b) - sr(a));
      case 'sixes':
        return [...filtered].filter((r) => r.sixes > 0).sort((a, b) => b.sixes - a.sixes);
      case 'fours':
        return [...filtered].filter((r) => r.fours > 0).sort((a, b) => b.fours - a.fours);
      case 'hundreds':
        return [...filtered].filter((r) => r.hundreds > 0).sort((a, b) => b.hundreds - a.hundreds);
      case 'fifties':
        return [...filtered].filter((r) => r.fifties > 0).sort((a, b) => b.fifties - a.fifties);
      case 'purple_cap':
        return [...filtered].filter((r) => r.inningsBowled > 0).sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
      case 'economy':
        return [...filtered].filter((r) => r.legalBallsBowled >= 12).sort((a, b) => econ(a) - econ(b));
      case 'bowl_avg':
        return [...filtered].filter((r) => r.wickets > 0).sort((a, b) => bAvg(a) - bAvg(b));
      case 'best_bowling':
        return [...filtered].filter((r) => r.bestBowlingWickets > 0).sort((a, b) => b.bestBowlingWickets - a.bestBowlingWickets || a.bestBowlingRuns - b.bestBowlingRuns);
      case 'dots':
        return [...filtered].filter((r) => r.dotBalls > 0).sort((a, b) => b.dotBalls - a.dotBalls);
      case 'potm':
        return [...filtered].filter((r) => r.potmAwards > 0).sort((a, b) => b.potmAwards - a.potmAwards || b.mvpPoints - a.mvpPoints);
      case 'mvp':
      default:
        return [...filtered].sort((a, b) => b.mvpPoints - a.mvpPoints);
    }
  }, [leaderboards, cat, teamFilter]);

  const activeTabs = group === 'batting' ? battingTabs : group === 'bowling' ? bowlingTabs : allroundTabs;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Player Leaderboards</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Reconciled from completed {season.name} match scorecards · Zero fabricated numbers
          </p>
        </div>
        <button
          onClick={() =>
            downloadCsv(
              `player-stats-${season.year}.csv`,
              ['player', 'team', 'matches', 'runs', 'balls', '4s', '6s', 'hs', '50s', '100s', 'wickets', 'overs', 'runs_conceded', 'maidens', 'dots', 'catches', 'potm', 'mvp'],
              leaderboards.map((r) => [
                r.playerName,
                r.teamShortCode,
                r.matches,
                r.runs,
                r.ballsFaced,
                r.fours,
                r.sixes,
                `${r.highestScore}${r.highestNotOut ? '*' : ''}`,
                r.fifties,
                r.hundreds,
                r.wickets,
                formatOvers(r.legalBallsBowled),
                r.runsConceded,
                r.maidens,
                r.dotBalls,
                r.catches,
                r.potmAwards,
                r.mvpPoints,
              ]),
            )
          }
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export Stats CSV
        </button>
      </div>

      {/* Category Switcher */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['batting', 'bowling', 'allround'] as const).map((g) => (
            <button
              key={g}
              onClick={() => {
                setGroup(g);
                setCat(g === 'batting' ? 'orange_cap' : g === 'bowling' ? 'purple_cap' : 'mvp');
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                group === g ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
              }`}
            >
              {g === 'allround' ? 'All-Round & MVP' : g}
            </button>
          ))}
        </div>
        <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]">
          <option value="all">All Teams</option>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.shortCode}</option>)}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {activeTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setCat(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              cat === t.id
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Leaderboard Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No player statistics recorded for this category yet. Simulate matches to populate live leaderboards.
          </div>
        ) : (
          <div className="overflow-x-auto">
            {group === 'batting' && (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 pl-5 pr-2 text-left">#</th>
                    <th className="py-3 px-2 text-left">Player</th>
                    <th className="py-3 px-2 text-left">Team</th>
                    <th className="py-3 px-2 text-right">M</th>
                    <th className="py-3 px-2 text-right">Inn</th>
                    <th className="py-3 px-2 text-right">Runs</th>
                    <th className="py-3 px-2 text-right">HS</th>
                    <th className="py-3 px-2 text-right">Avg</th>
                    <th className="py-3 px-2 text-right">SR</th>
                    <th className="py-3 px-2 text-right">4s</th>
                    <th className="py-3 px-2 text-right">6s</th>
                    <th className="py-3 pl-2 pr-5 text-right">50 / 100</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono tabular-nums">
                  {rows.slice(0, 30).map((r, i) => {
                    const outs = r.inningsBatted - r.notOuts;
                    const avg = outs > 0 ? (r.runs / outs).toFixed(2) : r.runs.toFixed(2);
                    const sr = r.ballsFaced > 0 ? ((r.runs / r.ballsFaced) * 100).toFixed(1) : '0.0';
                    return (
                      <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 pl-5 pr-2 text-slate-500">{i + 1}</td>
                        <td className="py-2.5 px-2 font-sans font-semibold text-slate-900 dark:text-white">{r.playerName}</td>
                        <td className="py-2.5 px-2 text-slate-500">{r.teamShortCode}</td>
                        <td className="py-2.5 px-2 text-right">{r.matches}</td>
                        <td className="py-2.5 px-2 text-right">{r.inningsBatted}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-amber-600 dark:text-amber-400">{r.runs}</td>
                        <td className="py-2.5 px-2 text-right">{r.highestScore}{r.highestNotOut ? '*' : ''}</td>
                        <td className="py-2.5 px-2 text-right">{avg}</td>
                        <td className="py-2.5 px-2 text-right">{sr}</td>
                        <td className="py-2.5 px-2 text-right">{r.fours}</td>
                        <td className="py-2.5 px-2 text-right">{r.sixes}</td>
                        <td className="py-2.5 pl-2 pr-5 text-right">{r.fifties} / {r.hundreds}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {group === 'bowling' && (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 pl-5 pr-2 text-left">#</th>
                    <th className="py-3 px-2 text-left">Bowler</th>
                    <th className="py-3 px-2 text-left">Team</th>
                    <th className="py-3 px-2 text-right">M</th>
                    <th className="py-3 px-2 text-right">O</th>
                    <th className="py-3 px-2 text-right">Wkts</th>
                    <th className="py-3 px-2 text-right">BBI</th>
                    <th className="py-3 px-2 text-right">Avg</th>
                    <th className="py-3 px-2 text-right">ECO</th>
                    <th className="py-3 px-2 text-right">Dots</th>
                    <th className="py-3 pl-2 pr-5 text-right">4w / 5w</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono tabular-nums">
                  {rows.slice(0, 30).map((r, i) => {
                    const avg = r.wickets > 0 ? (r.runsConceded / r.wickets).toFixed(2) : '-';
                    const eco = r.legalBallsBowled > 0 ? (r.runsConceded / (r.legalBallsBowled / 6)).toFixed(2) : '0.00';
                    return (
                      <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 pl-5 pr-2 text-slate-500">{i + 1}</td>
                        <td className="py-2.5 px-2 font-sans font-semibold text-slate-900 dark:text-white">{r.playerName}</td>
                        <td className="py-2.5 px-2 text-slate-500">{r.teamShortCode}</td>
                        <td className="py-2.5 px-2 text-right">{r.matches}</td>
                        <td className="py-2.5 px-2 text-right">{formatOvers(r.legalBallsBowled)}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-purple-600 dark:text-purple-400">{r.wickets}</td>
                        <td className="py-2.5 px-2 text-right">{r.bestBowlingWickets}/{r.bestBowlingRuns}</td>
                        <td className="py-2.5 px-2 text-right">{avg}</td>
                        <td className="py-2.5 px-2 text-right">{eco}</td>
                        <td className="py-2.5 px-2 text-right">{r.dotBalls}</td>
                        <td className="py-2.5 pl-2 pr-5 text-right">{r.fourWicketHauls} / {r.fiveWicketHauls}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {group === 'allround' && (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 pl-5 pr-2 text-left">#</th>
                    <th className="py-3 px-2 text-left">Player</th>
                    <th className="py-3 px-2 text-left">Team</th>
                    <th className="py-3 px-2 text-right">M</th>
                    <th className="py-3 px-2 text-right">Runs</th>
                    <th className="py-3 px-2 text-right">Wkts</th>
                    <th className="py-3 px-2 text-right">Catches</th>
                    <th className="py-3 px-2 text-right">St / RO</th>
                    <th className="py-3 px-2 text-right">POTM</th>
                    <th className="py-3 pl-2 pr-5 text-right">MVP Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono tabular-nums">
                  {rows.slice(0, 30).map((r, i) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pl-5 pr-2 text-slate-500">{i + 1}</td>
                      <td className="py-2.5 px-2 font-sans font-semibold text-slate-900 dark:text-white">{r.playerName}</td>
                      <td className="py-2.5 px-2 text-slate-500">{r.teamShortCode}</td>
                      <td className="py-2.5 px-2 text-right">{r.matches}</td>
                      <td className="py-2.5 px-2 text-right">{r.runs}</td>
                      <td className="py-2.5 px-2 text-right">{r.wickets}</td>
                      <td className="py-2.5 px-2 text-right">{r.catches}</td>
                      <td className="py-2.5 px-2 text-right">{r.stumpings} / {r.runOuts}</td>
                      <td className="py-2.5 px-2 text-right">{r.potmAwards}</td>
                      <td className="py-2.5 pl-2 pr-5 text-right font-bold text-emerald-600 dark:text-emerald-400">{r.mvpPoints.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function TeamStatsView({ snapshot }: { snapshot: SeasonSnapshot }) {
  const { teams, teamStats, season } = snapshot;
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const chartData = teamStats.map((s) => {
    const t = teamMap.get(s.teamId);
    return {
      team: t?.shortCode ?? '',
      runsFor: s.runsFor,
      runsAgainst: s.runsAgainst,
      wickets: s.totalWicketsTaken,
      pp: s.powerplayRunsFor,
      mid: s.middleRunsFor,
      death: s.deathRunsFor,
    };
  });

  const hasData = teamStats.some((s) => s.matchesPlayed > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Team Performance Analytics</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {season.name} · Scoring efficiency, phase breakdowns, home/away splits, and wicket comparisons
        </p>
      </div>

      {!hasData ? (
        <div className="p-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-center text-sm text-slate-500">
          No completed matches yet in {season.name}. Team analytics charts update live after every match completes.
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <h2 className="font-display text-xl font-bold mb-4 text-slate-900 dark:text-white">Runs Scored vs Conceded</h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="team" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid #334155', color: '#fff', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="runsFor" name="Runs Scored" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="runsAgainst" name="Runs Conceded" fill="#64748B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <h2 className="font-display text-xl font-bold mb-4 text-slate-900 dark:text-white">Phase Scoring Breakdown</h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="team" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: '1px solid #334155', color: '#fff', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="pp" stackId="a" name="Powerplay (1-6)" fill="#0EA5E9" />
                  <Bar dataKey="mid" stackId="a" name="Middle (7-16)" fill="#10B981" />
                  <Bar dataKey="death" stackId="a" name="Death (17-20)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 pl-5 pr-2 text-left">Franchise</th>
                <th className="py-3 px-2 text-right">M</th>
                <th className="py-3 px-2 text-right">Win %</th>
                <th className="py-3 px-2 text-right">Avg Score</th>
                <th className="py-3 px-2 text-right">High / Low</th>
                <th className="py-3 px-2 text-right">Wkts</th>
                <th className="py-3 px-2 text-right">Home (W-L)</th>
                <th className="py-3 pl-2 pr-5 text-right">Away (W-L)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-xs tabular-nums">
              {teamStats.map((s) => {
                const t = teamMap.get(s.teamId);
                const winPct = s.matchesPlayed ? ((s.wins / s.matchesPlayed) * 100).toFixed(1) : '0.0';
                const avgScore = s.matchesPlayed ? Math.round(s.runsFor / s.matchesPlayed) : 0;
                return (
                  <tr key={s.id}>
                    <td className="py-3 pl-5 pr-2 font-sans">
                      <div className="flex items-center gap-2">
                        {t && <TeamLogo shortCode={t.shortCode} primaryColor={t.primaryColor} secondaryColor={t.secondaryColor} size="xs" />}
                        <span className="font-semibold text-slate-900 dark:text-white">{t?.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right">{s.matchesPlayed}</td>
                    <td className="py-3 px-2 text-right">{winPct}%</td>
                    <td className="py-3 px-2 text-right">{avgScore}</td>
                    <td className="py-3 px-2 text-right">{s.highestScore} / {s.lowestScore}</td>
                    <td className="py-3 px-2 text-right">{s.totalWicketsTaken}</td>
                    <td className="py-3 px-2 text-right">{s.homeWins}-{s.homeLosses}</td>
                    <td className="py-3 pl-2 pr-5 text-right">{s.awayWins}-{s.awayLosses}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
