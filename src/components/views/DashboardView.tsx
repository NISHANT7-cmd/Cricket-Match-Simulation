import { Play, FastForward, Trophy, ArrowRight, Calendar } from 'lucide-react';
import type { SeasonSnapshot, MatchSummary } from '../../lib/api.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { formatOvers } from '../../shared/cricketTypes.ts';

interface DashboardViewProps {
  snapshot: SeasonSnapshot;
  onOpenMatch: (matchId: number) => void;
  onNavigate: (tab: string) => void;
  onBulkSim: (count: number) => Promise<void>;
  busyAction: string | null;
}

export function DashboardView({ snapshot, onOpenMatch, onNavigate, onBulkSim, busyAction }: DashboardViewProps) {
  const { season, teams, standings, matches, leaderboards } = snapshot;
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const liveMatch = matches.find((m) => m.status === 'live' || m.status === 'paused');
  const nextScheduled = matches.find((m) => m.status === 'scheduled');
  const completedMatches = matches.filter((m) => m.status === 'completed' || m.status === 'no_result');
  const latestResults = [...completedMatches].sort((a, b) => b.matchNumber - a.matchNumber).slice(0, 5);
  const upcomingMatches = matches.filter((m) => m.status === 'scheduled').slice(0, 5);

  const orangeCap = [...leaderboards].sort((a, b) => b.runs - a.runs)[0];
  const purpleCap = [...leaderboards].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
  const mvpLeader = [...leaderboards].sort((a, b) => b.mvpPoints - a.mvpPoints)[0];
  const champion = season.championTeamId ? teamMap.get(season.championTeamId) : null;

  const featureMatch: MatchSummary | undefined = liveMatch ?? nextScheduled;
  const featureHome = featureMatch ? teamMap.get(featureMatch.homeTeamId) : undefined;
  const featureAway = featureMatch ? teamMap.get(featureMatch.awayTeamId) : undefined;
  const leagueTotal = matches.filter((m) => m.stage === 'league').length;
  const leagueDone = matches.filter((m) => m.stage === 'league' && (m.status === 'completed' || m.status === 'no_result')).length;

  return (
    <div className="space-y-8">
      {/* Season hero banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-white">
        <img
          src="/src/assets/images/pitch_deck_closeup_1797940793903.jpg"
          alt="Prepared T20 cricket pitch at dusk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="relative p-6 sm:p-8 bg-gradient-to-r from-[#0B0F17]/95 via-[#0B0F17]/80 to-[#0B0F17]/40 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-400 font-medium">
              <span>{season.name}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{season.status}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{leagueDone}/{leagueTotal} League Matches</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-none text-white">
              {champion ? `${champion.name} Crowned Champion` : 'Tournament Operations Centre'}
            </h1>
            <p className="text-sm text-slate-300 max-w-xl">
              {champion
                ? `Complete season archive preserved across all ${completedMatches.length} matches, scorecards, and individual awards.`
                : 'Simulate live ball-by-ball fixtures with full captaincy controls or advance league rounds while every statistic reconciles automatically.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {featureMatch && (
              <button
                onClick={() => onOpenMatch(featureMatch.id)}
                className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                {liveMatch ? 'Resume Live Match' : `Play Match #${featureMatch.matchNumber}`}
              </button>
            )}
            {nextScheduled && (
              <button
                onClick={() => onBulkSim(5)}
                disabled={busyAction !== null}
                className="px-4 py-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-sm inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <FastForward className="w-4 h-4" />
                {busyAction === 'bulk' ? 'Simulating...' : 'Sim Next 5 Matches'}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Cap holders + Tournament progress KPIs */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate('leaderboards')}
          className="text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-amber-500/50 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Orange Cap · Most Runs</p>
          <p className="font-display text-2xl font-bold mt-1 text-slate-900 dark:text-white truncate">
            {orangeCap && orangeCap.runs > 0 ? orangeCap.playerName : 'No runs recorded yet'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {orangeCap && orangeCap.runs > 0
              ? `${orangeCap.runs} runs · ${orangeCap.teamShortCode} · SR ${orangeCap.ballsFaced ? ((orangeCap.runs / orangeCap.ballsFaced) * 100).toFixed(1) : '0.0'}`
              : 'Play a match to populate'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('leaderboards')}
          className="text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-purple-500/50 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-purple-600 dark:text-purple-400">Purple Cap · Most Wickets</p>
          <p className="font-display text-2xl font-bold mt-1 text-slate-900 dark:text-white truncate">
            {purpleCap && purpleCap.wickets > 0 ? purpleCap.playerName : 'No wickets recorded yet'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {purpleCap && purpleCap.wickets > 0
              ? `${purpleCap.wickets} wkts · ${purpleCap.teamShortCode} · ECO ${purpleCap.legalBallsBowled ? (purpleCap.runsConceded / (purpleCap.legalBallsBowled / 6)).toFixed(2) : '0.00'}`
              : 'Play a match to populate'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('leaderboards')}
          className="text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Most Valuable Player</p>
          <p className="font-display text-2xl font-bold mt-1 text-slate-900 dark:text-white truncate">
            {mvpLeader && mvpLeader.mvpPoints > 0 ? mvpLeader.playerName : 'Awaiting match results'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {mvpLeader && mvpLeader.mvpPoints > 0
              ? `${mvpLeader.mvpPoints.toFixed(1)} pts · ${mvpLeader.teamShortCode} · ${mvpLeader.matches} M`
              : 'Calculated per delivery'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('points-table')}
          className="text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Season Progress</p>
          <p className="font-display text-2xl font-bold mt-1 text-slate-900 dark:text-white font-mono tabular-nums">
            {completedMatches.length} / {matches.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {season.status === 'playoffs' ? 'Playoff stage active' : season.status === 'completed' ? 'Season complete' : 'League stage in progress'}
          </p>
        </button>
      </section>

      {/* Main split: Featured Match + Points Table */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6">
          {/* Featured Match Card */}
          {featureMatch && featureHome && featureAway && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {liveMatch ? 'LIVE MATCH' : 'NEXT FIXTURE'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Match {featureMatch.matchNumber}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{featureMatch.stage.replace('_', ' ')}</span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">{featureMatch.scheduledDate}</span>
              </div>
              <div className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamLogo shortCode={featureHome.shortCode} primaryColor={featureHome.primaryColor} secondaryColor={featureHome.secondaryColor} size="lg" />
                    <div className="min-w-0">
                      <p className="font-display text-2xl font-bold text-slate-900 dark:text-white truncate">{featureHome.shortCode}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{featureHome.name}</p>
                    </div>
                  </div>
                  <span className="font-display text-xl text-slate-400 font-semibold shrink-0">VS</span>
                  <div className="flex items-center gap-3 min-w-0 justify-end text-right">
                    <div className="min-w-0">
                      <p className="font-display text-2xl font-bold text-slate-900 dark:text-white truncate">{featureAway.shortCode}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{featureAway.name}</p>
                    </div>
                    <TeamLogo shortCode={featureAway.shortCode} primaryColor={featureAway.primaryColor} secondaryColor={featureAway.secondaryColor} size="lg" />
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {featureMatch.venue} · {featureMatch.pitchType} · {featureMatch.weather}
                  </div>
                  <button
                    onClick={() => onOpenMatch(featureMatch.id)}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {liveMatch ? 'Open Live Scorecard' : 'Configure & Start'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Latest Results */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Latest Results</h2>
              <button onClick={() => onNavigate('history')} className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                View Archive
              </button>
            </div>
            {latestResults.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No completed matches yet in {season.name}. Start a fixture to record official results and ball-by-ball history.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {latestResults.map((m) => {
                  const h = teamMap.get(m.homeTeamId);
                  const a = teamMap.get(m.awayTeamId);
                  return (
                    <button
                      key={m.id}
                      onClick={() => onOpenMatch(m.id)}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          <span>#{m.matchNumber}</span>
                          <span className="text-slate-400">·</span>
                          <span>{h?.shortCode} vs {a?.shortCode}</span>
                          {m.stage !== 'league' && (
                            <span className="text-xs text-amber-500 capitalize">({m.stage.replace('_', ' ')})</span>
                          )}
                        </div>
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                          {m.resultSummary ?? m.marginText ?? 'Completed'}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">Scorecard →</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Fixtures */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" />
                Upcoming Fixtures
              </h2>
              <button onClick={() => onNavigate('schedule')} className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                Full Schedule
              </button>
            </div>
            {upcomingMatches.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                All scheduled fixtures have been completed.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingMatches.map((m) => {
                  const h = teamMap.get(m.homeTeamId);
                  const a = teamMap.get(m.awayTeamId);
                  return (
                    <div key={m.id} className="px-5 py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          #{m.matchNumber} · {h?.shortCode} vs {a?.shortCode}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {m.scheduledDate} · {m.venue}
                        </p>
                      </div>
                      <button
                        onClick={() => onOpenMatch(m.id)}
                        className="px-3 py-1.5 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Start
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Compact Standings */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-emerald-500" />
              Points Table
            </h2>
            <button onClick={() => onNavigate('points-table')} className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
              Full Table
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] font-medium text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 pl-4 pr-2 text-left">#</th>
                  <th className="py-2.5 px-2 text-left">Team</th>
                  <th className="py-2.5 px-2 text-right">P</th>
                  <th className="py-2.5 px-2 text-right">W</th>
                  <th className="py-2.5 px-2 text-right">L</th>
                  <th className="py-2.5 px-2 text-right">Pts</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">NRR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono text-xs tabular-nums">
                {standings.map((row) => (
                  <tr
                    key={row.id}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                      row.position <= 4 ? 'bg-emerald-500/[0.03]' : ''
                    }`}
                  >
                    <td className="py-2.5 pl-4 pr-2 text-slate-500">{row.position}</td>
                    <td className="py-2.5 px-2 font-sans">
                      <div className="flex items-center gap-2">
                        {row.team && (
                          <TeamLogo
                            shortCode={row.team.shortCode}
                            primaryColor={row.team.primaryColor}
                            secondaryColor={row.team.secondaryColor}
                            size="xs"
                          />
                        )}
                        <span className="font-semibold text-slate-900 dark:text-white">{row.team?.shortCode}</span>
                        {row.position <= 4 && row.played > 0 && (
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">Q</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right">{row.played}</td>
                    <td className="py-2.5 px-2 text-right">{row.won}</td>
                    <td className="py-2.5 px-2 text-right">{row.lost}</td>
                    <td className="py-2.5 px-2 text-right font-semibold text-slate-900 dark:text-white">{row.points}</td>
                    <td className={`py-2.5 pl-2 pr-4 text-right ${row.nrr > 0 ? 'text-emerald-600 dark:text-emerald-400' : row.nrr < 0 ? 'text-red-500' : 'text-slate-400'}`}>
                      {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            Top 4 teams qualify for Qualifier 1 &amp; Eliminator · NRR uses full overs quota when bowled out
            {standings[0]?.oversForBalls ? ` · Leader faced ${formatOvers(standings[0].oversForBalls)} overs` : ''}
          </div>
        </div>
      </div>
    </div>
  );
}
