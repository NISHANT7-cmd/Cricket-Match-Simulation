import { useEffect, useState } from 'react';
import { Play, FastForward, RotateCcw, Pause, SkipForward, AlertCircle, ShieldAlert } from 'lucide-react';
import { apiJson, type MatchDetailPayload, type SeasonSnapshot } from '../../lib/api.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { CricketGround } from '../CricketGround.tsx';
import {
  BATTING_INTENTS,
  BATTING_PLANS,
  BOWLING_APPROACHES,
  FIELD_SETTINGS,
  PITCH_TYPES,
  WEATHER_CONDITIONS,
  formatOvers,
  type BattingIntent,
  type BattingPlan,
  type BowlingApproach,
  type FieldSetting,
  type FielderCoord,
  type MatchEngineState,
} from '../../shared/cricketTypes.ts';

interface LiveMatchCentreViewProps {
  snapshot: SeasonSnapshot;
  matchId: number | null;
  onSelectMatch: (id: number) => void;
  onRefreshSeason: () => Promise<void>;
}

export function LiveMatchCentreView({ snapshot, matchId, onSelectMatch, onRefreshSeason }: LiveMatchCentreViewProps) {
  const { matches, teams } = snapshot;
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const activeId =
    matchId ??
    matches.find((m) => m.status === 'live' || m.status === 'paused')?.id ??
    matches.find((m) => m.status === 'scheduled')?.id ??
    matches[0]?.id ??
    null;

  const [detail, setDetail] = useState<MatchDetailPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scoreTab, setScoreTab] = useState<'scorecard' | 'commentary' | 'overs' | 'partnerships'>('scorecard');
  const [viewInnings, setViewInnings] = useState<number>(1);

  // Pre-match setup state
  const [pitchType, setPitchType] = useState('Balanced pitch');
  const [weather, setWeather] = useState('Sunny');
  const [boundarySize, setBoundarySize] = useState(68);
  const [oversLimit, setOversLimit] = useState(20);
  const [tossWinnerId, setTossWinnerId] = useState<number>(0);
  const [tossDecision, setTossDecision] = useState<'bat' | 'bowl'>('bowl');

  // Captaincy live strategy state
  const [battingIntent, setBattingIntent] = useState<BattingIntent>('Balanced');
  const [battingPlan, setBattingPlan] = useState<BattingPlan>('Normal');
  const [bowlingApproach, setBowlingApproach] = useState<BowlingApproach>('Balanced');
  const [fieldSetting, setFieldSetting] = useState<FieldSetting>('Balanced');
  const [customFielders, setCustomFielders] = useState<FielderCoord[] | undefined>(undefined);
  const [nextBowlerId, setNextBowlerId] = useState<number | null>(null);
  const [impactOutId, setImpactOutId] = useState<number | ''>('');

  const loadDetail = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<MatchDetailPayload>(`/api/matches/${id}`);
      setDetail(data);
      setPitchType(data.match.pitchType);
      setWeather(data.match.weather);
      setBoundarySize(data.match.boundarySizeMeters);
      setOversLimit(data.match.oversLimit);
      setTossWinnerId(data.match.tossWinnerTeamId ?? data.homeTeam.id);
      setTossDecision((data.match.tossDecision as 'bat' | 'bowl') ?? 'bowl');
      const st = data.match.liveStateJson as MatchEngineState | null | undefined;
      if (st?.strategy) {
        setBattingIntent(st.strategy.battingIntent);
        setBattingPlan(st.strategy.battingPlan);
        setBowlingApproach(st.strategy.bowlingApproach);
        setFieldSetting(st.strategy.fieldSetting);
        setCustomFielders(st.strategy.customFielders);
        setNextBowlerId(st.strategy.nextBowlerId);
      }
      setViewInnings(data.match.currentInningsNumber || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load match.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeId) loadDetail(activeId);
  }, [activeId]);

  const handleStart = async () => {
    if (!detail) return;
    setSimulating('start');
    setError(null);
    try {
      const data = await apiJson<MatchDetailPayload>(`/api/matches/${detail.match.id}/start`, {
        method: 'POST',
        body: JSON.stringify({
          pitchType,
          weather,
          boundarySizeMeters: boundarySize,
          oversLimit,
          tossWinnerTeamId: tossWinnerId || detail.homeTeam.id,
          tossDecision,
        }),
      });
      setDetail(data);
      const st = data.match.liveStateJson as MatchEngineState | null;
      if (st?.strategy) {
        setFieldSetting(st.strategy.fieldSetting);
        setNextBowlerId(st.strategy.nextBowlerId);
      }
      setViewInnings(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start match.');
    } finally {
      setSimulating(null);
    }
  };

  const handleSim = async (mode: 'ball' | 'over' | 'innings' | 'match' | 'next_innings' | 'super_over') => {
    if (!detail) return;
    setSimulating(mode);
    setError(null);
    try {
      const data = await apiJson<MatchDetailPayload>(`/api/matches/${detail.match.id}/simulate`, {
        method: 'POST',
        body: JSON.stringify({
          mode,
          strategy: {
            battingIntent,
            battingPlan,
            bowlingApproach,
            fieldSetting,
            nextBowlerId,
            customFielders,
          },
        }),
      });
      setDetail(data);
      const st = data.match.liveStateJson as MatchEngineState | null;
      if (st?.strategy) {
        setBattingIntent(st.strategy.battingIntent);
        setFieldSetting(st.strategy.fieldSetting);
        setNextBowlerId(st.strategy.nextBowlerId);
      }
      setViewInnings(data.match.currentInningsNumber || 1);
      if (data.match.status === 'completed') {
        await onRefreshSeason();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation step failed.');
    } finally {
      setSimulating(null);
    }
  };

  const handlePauseToggle = async () => {
    if (!detail) return;
    const nextStatus = detail.match.status === 'paused' ? 'live' : 'paused';
    const data = await apiJson<MatchDetailPayload>(`/api/matches/${detail.match.id}/strategy`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setDetail(data);
  };

  const handleAdminAction = async (action: 'no_result' | 'reset') => {
    if (!detail) return;
    setSimulating(action);
    try {
      const data = await apiJson<MatchDetailPayload>(`/api/matches/${detail.match.id}/admin-action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setDetail(data);
      await onRefreshSeason();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin action failed.');
    } finally {
      setSimulating(null);
    }
  };

  const handleImpactSub = async (teamId: number, impactPlayerId: number) => {
    if (!detail || !impactOutId) return;
    try {
      const data = await apiJson<MatchDetailPayload>(`/api/matches/${detail.match.id}/strategy`, {
        method: 'PATCH',
        body: JSON.stringify({
          impactSub: { teamId, playerOutId: Number(impactOutId), playerInId: impactPlayerId },
        }),
      });
      setDetail(data);
      setImpactOutId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impact sub failed.');
    }
  };

  if (!activeId) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        No matches scheduled in this season yet.
      </div>
    );
  }

  const engine = detail?.match.liveStateJson as MatchEngineState | null | undefined;
  const activeInnings = engine?.innings?.[engine.currentInningsNumber];
  const bowlingPlayers =
    activeInnings && detail
      ? activeInnings.bowlingTeamId === detail.homeTeam.id
        ? detail.homeXi
        : detail.awayXi
      : [];
  const battingTeam = activeInnings ? teamMap.get(activeInnings.battingTeamId) : null;
  const bowlingTeam = activeInnings ? teamMap.get(activeInnings.bowlingTeamId) : null;
  const maxBowlerBalls = activeInnings?.isSuperOver ? 6 : (engine?.maxOversPerBowler ?? 4) * 6;
  const overInProgress = Boolean(activeInnings && activeInnings.legalBalls % 6 !== 0);

  const selectedInningsSummary = detail?.innings.find((i) => i.inningsNumber === viewInnings);
  const selectedBatCard = detail?.battingScorecards.filter((b) => b.inningsNumber === viewInnings) ?? [];
  const selectedBowlCard = detail?.bowlingScorecards.filter((b) => b.inningsNumber === viewInnings) ?? [];
  const selectedFow = detail?.fallOfWickets.filter((f) => f.inningsNumber === viewInnings) ?? [];
  const selectedPartnerships = detail?.partnerships.filter((p) => p.inningsNumber === viewInnings) ?? [];
  const selectedCommentary = detail?.deliveries.filter((d) => d.inningsNumber === viewInnings) ?? [];

  const crr = activeInnings && activeInnings.legalBalls > 0 ? (activeInnings.runs / (activeInnings.legalBalls / 6)).toFixed(2) : '0.00';
  const runsReq = activeInnings?.targetRuns ? Math.max(0, activeInnings.targetRuns - activeInnings.runs) : null;
  const ballsLeft = activeInnings ? Math.max(0, activeInnings.maxBalls - activeInnings.legalBalls) : 0;
  const rrr = runsReq !== null && ballsLeft > 0 ? ((runsReq / ballsLeft) * 6).toFixed(2) : null;
  const activePartnership = activeInnings?.partnerships[activeInnings.partnerships.length - 1];

  return (
    <div className="space-y-6">
      {/* Match picker bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Live Match Centre</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Seeded ball-by-ball simulation engine · Pause after every over for live captaincy decisions
          </p>
        </div>
        <select
          value={activeId}
          onChange={(e) => onSelectMatch(Number(e.target.value))}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] max-w-xs"
        >
          {matches.map((m) => {
            const h = teamMap.get(m.homeTeamId);
            const a = teamMap.get(m.awayTeamId);
            return (
              <option key={m.id} value={m.id}>
                #{m.matchNumber} {h?.shortCode} vs {a?.shortCode} ({m.status})
              </option>
            );
          })}
        </select>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {loading || !detail ? (
        <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] animate-pulse" />
      ) : (
        <>
          {/* Live Scoreboard Header */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#0F172A] to-[#091916] text-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 mb-4">
              <div>
                Match #{detail.match.matchNumber} · {detail.match.stage.replace('_', ' ').toUpperCase()} · {detail.match.venue}
              </div>
              <div className="font-mono text-slate-400">
                {detail.match.pitchType} · {detail.match.weather} · {detail.match.boundarySizeMeters}m · Seed {detail.match.seed}
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5 flex items-center gap-4">
                <TeamLogo shortCode={detail.homeTeam.shortCode} primaryColor={detail.homeTeam.primaryColor} secondaryColor={detail.homeTeam.secondaryColor} size="lg" />
                <div>
                  <p className="font-display text-2xl font-bold">{detail.homeTeam.name}</p>
                  {detail.innings
                    .filter((i) => i.battingTeamId === detail.homeTeam.id)
                    .map((i) => (
                      <p key={i.id} className="font-mono text-2xl font-semibold text-white tabular-nums">
                        {i.runs}/{i.wickets}{' '}
                        <span className="text-sm text-slate-300 font-normal">({formatOvers(i.legalBalls)} ov){i.inningsNumber > 2 ? ' SO' : ''}</span>
                      </p>
                    ))}
                </div>
              </div>

              <div className="md:col-span-2 text-center">
                <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">{detail.match.status}</p>
                {activeInnings?.targetRuns && !engine?.matchComplete && (
                  <p className="font-mono text-xs text-amber-300 mt-1">Target {activeInnings.targetRuns}</p>
                )}
              </div>

              <div className="md:col-span-5 flex items-center gap-4 md:justify-end md:text-right">
                <div>
                  <p className="font-display text-2xl font-bold">{detail.awayTeam.name}</p>
                  {detail.innings
                    .filter((i) => i.battingTeamId === detail.awayTeam.id)
                    .map((i) => (
                      <p key={i.id} className="font-mono text-2xl font-semibold text-white tabular-nums">
                        {i.runs}/{i.wickets}{' '}
                        <span className="text-sm text-slate-300 font-normal">({formatOvers(i.legalBalls)} ov){i.inningsNumber > 2 ? ' SO' : ''}</span>
                      </p>
                    ))}
                </div>
                <TeamLogo shortCode={detail.awayTeam.shortCode} primaryColor={detail.awayTeam.primaryColor} secondaryColor={detail.awayTeam.secondaryColor} size="lg" />
              </div>
            </div>

            {/* Live ticker / result bar */}
            <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs">
              {detail.match.status === 'completed' ? (
                <div className="text-emerald-300 font-semibold text-sm">
                  {detail.match.resultSummary}
                  {detail.match.playerOfMatchName && (
                    <span className="text-slate-300 font-normal ml-3">· Player of the Match: {detail.match.playerOfMatchName}</span>
                  )}
                </div>
              ) : activeInnings ? (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-slate-200 tabular-nums">
                  <span>CRR: <strong>{crr}</strong></span>
                  {rrr && <span>RRR: <strong className="text-amber-300">{rrr}</strong></span>}
                  {runsReq !== null && <span>Need <strong>{runsReq}</strong> off <strong>{ballsLeft}</strong> balls</span>}
                  {activePartnership && (
                    <span className="font-sans text-slate-300">
                      P&apos;ship: <strong className="font-mono text-white">{activePartnership.runs}({activePartnership.balls})</strong>
                    </span>
                  )}
                  {engine?.lastWicketText && (
                    <span className="font-sans text-red-300 truncate max-w-md">Last Wkt: {engine.lastWicketText}</span>
                  )}
                </div>
              ) : (
                <div className="text-slate-300">Configure toss, pitch, and weather below to begin simulation.</div>
              )}

              {detail.match.status !== 'scheduled' && (
                <div className="flex items-center gap-2">
                  {detail.match.status !== 'completed' && (
                    <button
                      onClick={handlePauseToggle}
                      className="px-2.5 py-1 rounded border border-white/20 text-[11px] hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pause className="w-3 h-3" />
                      {detail.match.status === 'paused' ? 'Resume' : 'Pause'}
                    </button>
                  )}
                  <button
                    onClick={() => handleAdminAction('reset')}
                    disabled={simulating !== null}
                    className="px-2.5 py-1 rounded border border-white/20 text-[11px] hover:bg-red-500/20 inline-flex items-center gap-1 cursor-pointer"
                    title="Reset match (admin error recovery)"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                  {detail.match.status !== 'completed' && (
                    <button
                      onClick={() => handleAdminAction('no_result')}
                      disabled={simulating !== null}
                      className="px-2.5 py-1 rounded border border-white/20 text-[11px] hover:bg-amber-500/20 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldAlert className="w-3 h-3" />
                      No Result
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Pre-match setup */}
          {detail.match.status === 'scheduled' && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-5">
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Match Setup &amp; Conditions</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">Pitch Type</span>
                  <select value={pitchType} onChange={(e) => setPitchType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                    {PITCH_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Weather</span>
                  <select value={weather} onChange={(e) => setWeather(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                    {WEATHER_CONDITIONS.map((w) => <option key={w} value={w}>{w}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Boundary Dimensions ({boundarySize}m)</span>
                  <input type="range" min={58} max={82} value={boundarySize} onChange={(e) => setBoundarySize(Number(e.target.value))} className="w-full accent-emerald-500 mt-2" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Overs Per Innings</span>
                  <input type="number" min={5} max={20} value={oversLimit} onChange={(e) => setOversLimit(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Toss Winner</span>
                  <select value={tossWinnerId} onChange={(e) => setTossWinnerId(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                    <option value={detail.homeTeam.id}>{detail.homeTeam.name}</option>
                    <option value={detail.awayTeam.id}>{detail.awayTeam.name}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Toss Decision</span>
                  <select value={tossDecision} onChange={(e) => setTossDecision(e.target.value as 'bat' | 'bowl')} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                    <option value="bowl">Bowl First</option>
                    <option value="bat">Bat First</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={handleStart}
                  disabled={simulating !== null}
                  className="px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {simulating === 'start' ? 'Starting Match...' : 'Start Live Match'}
                </button>
              </div>
            </section>
          )}

          {/* Live controls + Field Placement */}
          {detail.match.status !== 'scheduled' && detail.match.status !== 'completed' && engine && activeInnings && (
            <section className="grid xl:grid-cols-12 gap-6">
              {/* Left: Live Action Buttons & Captaincy Strategy */}
              <div className="xl:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-5">
                {/* Action bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-xs">
                    {engine.awaitingDecision ? (
                      <span className="font-semibold text-amber-500">Over Complete — Select next bowler &amp; strategy to continue</span>
                    ) : engine.awaitingNextInnings ? (
                      <span className="font-semibold text-emerald-500">Innings Complete — Ready for the chase</span>
                    ) : engine.awaitingSuperOver ? (
                      <span className="font-semibold text-amber-500">Scores Level! Start the Super Over</span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">
                        {battingTeam?.shortCode} batting · {bowlingTeam?.shortCode} bowling · Free Hit: {activeInnings.freeHitActive ? 'YES' : 'No'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {engine.awaitingNextInnings ? (
                      <button
                        onClick={() => handleSim('next_innings')}
                        disabled={simulating !== null}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Start Innings {engine.currentInningsNumber + 1}
                      </button>
                    ) : engine.awaitingSuperOver ? (
                      <button
                        onClick={() => handleSim('super_over')}
                        disabled={simulating !== null}
                        className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Start Super Over
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => handleSim('ball')}
                          disabled={simulating !== null}
                          className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {simulating === 'ball' ? '...' : 'Next Ball'}
                        </button>
                        <button
                          onClick={() => handleSim('over')}
                          disabled={simulating !== null}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium cursor-pointer"
                        >
                          {simulating === 'over' ? '...' : 'Sim Over'}
                        </button>
                        <button
                          onClick={() => handleSim('innings')}
                          disabled={simulating !== null}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium cursor-pointer"
                        >
                          {simulating === 'innings' ? '...' : 'Finish Innings'}
                        </button>
                        <button
                          onClick={() => handleSim('match')}
                          disabled={simulating !== null}
                          className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FastForward className="w-3.5 h-3.5" />
                          {simulating === 'match' ? '...' : 'Sim Match'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* At-the-crease mini readout */}
                <div className="grid sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                  {[activeInnings.strikerId, activeInnings.nonStrikerId].map((pid, i) => {
                    const row = activeInnings.battingRows[pid];
                    if (!row) return null;
                    const sr = row.balls ? ((row.runs / row.balls) * 100).toFixed(1) : '0.0';
                    return (
                      <div key={pid} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                        <p className="font-sans font-semibold text-slate-900 dark:text-white truncate">
                          {row.name} {i === 0 ? '*' : ''}
                        </p>
                        <p className="mt-1 text-emerald-600 dark:text-emerald-400">
                          {row.runs} ({row.balls}) · {row.fours}×4 · {row.sixes}×6 · SR {sr}
                        </p>
                      </div>
                    );
                  })}
                  {(() => {
                    const bId = activeInnings.currentBowlerId ?? nextBowlerId;
                    const bRow = bId ? activeInnings.bowlingRows[bId] : undefined;
                    if (!bRow) return null;
                    const eco = bRow.legalBalls ? (bRow.runs / (bRow.legalBalls / 6)).toFixed(2) : '0.00';
                    return (
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                        <p className="font-sans font-semibold text-slate-900 dark:text-white truncate">{bRow.name}</p>
                        <p className="mt-1 text-sky-600 dark:text-sky-400">
                          {bRow.wickets}/{bRow.runs} ({formatOvers(bRow.legalBalls)}) · ECO {eco}
                        </p>
                      </div>
                    );
                  })()}
                </div>

                {/* Strategy selectors */}
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-500">Batting Intent ({battingTeam?.shortCode})</span>
                    <select value={battingIntent} onChange={(e) => setBattingIntent(e.target.value as BattingIntent)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                      {BATTING_INTENTS.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Batting Plan</span>
                    <select value={battingPlan} onChange={(e) => setBattingPlan(e.target.value as BattingPlan)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                      {BATTING_PLANS.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Bowling Approach ({bowlingTeam?.shortCode})</span>
                    <select value={bowlingApproach} onChange={(e) => setBowlingApproach(e.target.value as BowlingApproach)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                      {BOWLING_APPROACHES.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-500">Field Setting</span>
                    <select
                      value={fieldSetting}
                      onChange={(e) => setFieldSetting(e.target.value as FieldSetting)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {FIELD_SETTINGS.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-500">
                      Next Bowler {overInProgress ? '(Locked during active over)' : `(Max ${engine.maxOversPerBowler} ov quota)`}
                    </span>
                    <select
                      disabled={overInProgress}
                      value={overInProgress ? (activeInnings.currentBowlerId ?? '') : (nextBowlerId ?? '')}
                      onChange={(e) => setNextBowlerId(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-60"
                    >
                      {bowlingPlayers.map((p) => {
                        const row = activeInnings.bowlingRows[p.id];
                        const bowled = row?.legalBalls ?? 0;
                        const ineligible = !overInProgress && (bowled >= maxBowlerBalls || (!activeInnings.isSuperOver && activeInnings.previousBowlerId === p.id));
                        return (
                          <option key={p.id} value={p.id} disabled={ineligible}>
                            {p.name} ({p.role}) — {formatOvers(bowled)}/{engine.maxOversPerBowler} ov{ineligible ? ' (ineligible)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                </div>

                {/* Impact Player Substitution Control */}
                {(() => {
                  const battingIsHome = activeInnings.battingTeamId === detail.homeTeam.id;
                  const batUsed = battingIsHome ? engine.homeImpactUsed : engine.awayImpactUsed;
                  const batImpact = battingIsHome ? detail.homeImpactPlayer : detail.awayImpactPlayer;
                  if (batUsed || !batImpact) return null;
                  return (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
                      <span className="text-slate-500">Impact Sub Available ({battingTeam?.shortCode}): <strong>{batImpact.name}</strong></span>
                      <select
                        value={impactOutId}
                        onChange={(e) => setImpactOutId(e.target.value ? Number(e.target.value) : '')}
                        className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="">Replace player...</option>
                        {(battingIsHome ? detail.homeXi : detail.awayXi).map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                      <button
                        disabled={!impactOutId}
                        onClick={() => handleImpactSub(activeInnings.battingTeamId, batImpact.id)}
                        className="px-3 py-1.5 rounded bg-amber-500/20 text-amber-500 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Apply Sub
                      </button>
                    </div>
                  );
                })()}
              </div>

              {/* Right: Interactive Field Placement */}
              <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 flex flex-col justify-center">
                <h3 className="font-display text-lg font-bold text-center text-slate-900 dark:text-white mb-2">
                  Field Placement
                </h3>
                <CricketGround
                  fieldSetting={fieldSetting}
                  customFielders={customFielders}
                  bowlingColor={bowlingTeam?.primaryColor ?? '#10B981'}
                  onChangeCustomFielders={(coords) => {
                    setFieldSetting('Custom');
                    setCustomFielders(coords);
                  }}
                />
              </div>
            </section>
          )}

          {/* Scorecard / Commentary / Overs / Partnerships tabs */}
          {detail.innings.length > 0 && (
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(['scorecard', 'commentary', 'overs', 'partnerships'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setScoreTab(t)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                        scoreTab === t
                          ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  {detail.innings.map((inn) => {
                    const bt = teamMap.get(inn.battingTeamId);
                    return (
                      <button
                        key={inn.id}
                        onClick={() => setViewInnings(inn.inningsNumber)}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          viewInnings === inn.inningsNumber
                            ? 'bg-emerald-500 text-slate-950'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {bt?.shortCode} Inn {inn.inningsNumber > 2 ? `SO${inn.inningsNumber - 2}` : inn.inningsNumber}
                      </button>
                    );
                  })}
                </div>
              </div>

              {scoreTab === 'scorecard' && (
                <div className="p-5 space-y-6">
                  {/* Phase splits */}
                  {selectedInningsSummary && (
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      <span>Powerplay: <strong className="text-slate-900 dark:text-white">{selectedInningsSummary.powerplayRuns}/{selectedInningsSummary.powerplayWickets}</strong></span>
                      <span>Middle: <strong className="text-slate-900 dark:text-white">{selectedInningsSummary.middleRuns}/{selectedInningsSummary.middleWickets}</strong></span>
                      <span>Death: <strong className="text-slate-900 dark:text-white">{selectedInningsSummary.deathRuns}/{selectedInningsSummary.deathWickets}</strong></span>
                      <span>Extras: <strong className="text-slate-900 dark:text-white">{selectedInningsSummary.extrasTotal}</strong> (wd {selectedInningsSummary.wides}, nb {selectedInningsSummary.noBalls}, b {selectedInningsSummary.byes}, lb {selectedInningsSummary.legByes})</span>
                    </div>
                  )}

                  {/* Batting table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                          <th className="py-2 text-left">Batter</th>
                          <th className="py-2 text-left">Dismissal</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">B</th>
                          <th className="py-2 text-right">4s</th>
                          <th className="py-2 text-right">6s</th>
                          <th className="py-2 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                        {selectedBatCard.map((b) => {
                          const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '-';
                          return (
                            <tr key={b.id}>
                              <td className="py-2 font-semibold text-slate-900 dark:text-white">{b.playerName}</td>
                              <td className="py-2 text-slate-500 dark:text-slate-400">
                                {b.balls === 0 && !b.isOut ? 'did not bat' : b.dismissalText}
                              </td>
                              <td className="py-2 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{b.runs}</td>
                              <td className="py-2 text-right font-mono tabular-nums">{b.balls}</td>
                              <td className="py-2 text-right font-mono tabular-nums">{b.fours}</td>
                              <td className="py-2 text-right font-mono tabular-nums">{b.sixes}</td>
                              <td className="py-2 text-right font-mono tabular-nums">{sr}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Fall of Wickets */}
                  {selectedFow.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Fall of Wickets</p>
                      <p className="text-slate-500 dark:text-slate-400 font-mono leading-relaxed">
                        {selectedFow
                          .map((f) => `${f.scoreAtFall}-${f.wicketNumber} (${f.playerName}, ${formatOvers(f.legalBallsAtFall)})`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                  {/* Bowling table */}
                  <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                          <th className="py-2 text-left">Bowler</th>
                          <th className="py-2 text-right">O</th>
                          <th className="py-2 text-right">M</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">W</th>
                          <th className="py-2 text-right">WD</th>
                          <th className="py-2 text-right">NB</th>
                          <th className="py-2 text-right">Dots</th>
                          <th className="py-2 text-right">ECO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs font-mono tabular-nums">
                        {selectedBowlCard.map((bw) => {
                          const eco = bw.legalBalls > 0 ? (bw.runs / (bw.legalBalls / 6)).toFixed(2) : '0.00';
                          return (
                            <tr key={bw.id}>
                              <td className="py-2 font-sans font-semibold text-slate-900 dark:text-white">{bw.playerName}</td>
                              <td className="py-2 text-right">{formatOvers(bw.legalBalls)}</td>
                              <td className="py-2 text-right">{bw.maidens}</td>
                              <td className="py-2 text-right">{bw.runs}</td>
                              <td className="py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">{bw.wickets}</td>
                              <td className="py-2 text-right">{bw.wides}</td>
                              <td className="py-2 text-right">{bw.noBalls}</td>
                              <td className="py-2 text-right">{bw.dotBalls}</td>
                              <td className="py-2 text-right">{eco}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {scoreTab === 'commentary' && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
                  {selectedCommentary.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">No deliveries bowled yet.</div>
                  ) : (
                    selectedCommentary.map((d) => (
                      <div key={d.id} className="px-5 py-3 flex items-start gap-4">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                            d.isWicket
                              ? 'bg-red-500 text-white'
                              : d.runsBat === 6
                                ? 'bg-purple-500 text-white'
                                : d.runsBat === 4
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {d.isWicket ? 'W' : d.extraType === 'wide' ? 'WD' : d.extraType === 'noball' ? 'NB' : d.totalRuns}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-slate-800 dark:text-slate-100">{d.commentary}</p>
                          <p className="text-[11px] text-slate-500 mt-1 font-mono">
                            {d.scoreAfter}/{d.wicketsAfter} · {d.deliveryType} · {d.battingIntent} vs {d.bowlingApproach}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {scoreTab === 'overs' && (
                <div className="p-5 space-y-2">
                  {(engine?.innings?.[viewInnings]?.overSummaries ?? []).map((ov) => (
                    <div key={ov.over} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-mono font-bold text-slate-900 dark:text-white mr-2">Over {ov.over}</span>
                        <span className="text-slate-500">{ov.bowlerName}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono">
                        {ov.balls.map((b, i) => (
                          <span
                            key={i}
                            className={`min-w-6 h-6 px-1 rounded flex items-center justify-center text-[11px] font-semibold ${
                              b === 'W'
                                ? 'bg-red-500 text-white'
                                : b === '6'
                                  ? 'bg-purple-500 text-white'
                                  : b === '4'
                                    ? 'bg-emerald-500 text-slate-950'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {ov.runs} runs{ov.wickets > 0 ? ` · ${ov.wickets} wkt` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {scoreTab === 'partnerships' && (
                <div className="p-5 space-y-3">
                  {selectedPartnerships.map((p) => {
                    const b1 = detail.battingScorecards.find((x) => x.playerId === p.batter1Id)?.playerName ?? `Batter #${p.batter1Id}`;
                    const b2 = detail.battingScorecards.find((x) => x.playerId === p.batter2Id)?.playerName ?? `Batter #${p.batter2Id}`;
                    return (
                      <div key={p.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {p.wicketNumber}w · {b1} ({p.batter1Runs}) &amp; {b2} ({p.batter2Runs})
                          </span>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {p.runs} ({p.balls}){p.isUnbroken ? '*' : ''}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                          <div className="h-full bg-emerald-500" style={{ width: `${p.runs ? (p.batter1Runs / p.runs) * 100 : 50}%` }} />
                          <div className="h-full bg-sky-500" style={{ width: `${p.runs ? (p.batter2Runs / p.runs) * 100 : 50}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
