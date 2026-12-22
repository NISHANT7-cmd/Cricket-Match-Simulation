import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  GripVertical,
  Check,
  AlertTriangle,
  UserMinus,
  UserPlus,
  Upload,
  Download,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { apiJson, type Player, type SeasonSnapshot } from '../../lib/api.ts';
import { downloadCsv } from '../../lib/csv.ts';
import { parseSquadCsv, SQUAD_CSV_HEADERS, buildSquadTemplateRows } from '../../shared/csvParser.ts';
import { TeamLogo } from '../TeamLogo.tsx';

interface SquadCsvImportResult {
  created: number;
  updated: number;
  teamsAffected: number;
  perTeamCounts: Record<string, number>;
  skipped: { rowNumber: number; reason: string }[];
}

interface SquadsViewProps {
  snapshot: SeasonSnapshot;
  allPlayers: Player[];
  initialTeamId?: number | null;
  mode: 'squads' | 'playing-xi';
  onRefresh: () => Promise<void>;
}

export function SquadsAndXiView({ snapshot, allPlayers, initialTeamId, mode, onRefresh }: SquadsViewProps) {
  const { season, teams, squads, playingXis } = snapshot;
  const [teamId, setTeamId] = useState<number>(initialTeamId ?? teams[0]?.id ?? 0);

  useEffect(() => {
    if (initialTeamId) setTeamId(initialTeamId);
  }, [initialTeamId]);

  const team = teams.find((t) => t.id === teamId) ?? teams[0];
  const teamSquad = useMemo(() => squads.filter((s) => s.teamId === team?.id), [squads, team?.id]);
  const assignedIds = useMemo(() => new Set(squads.map((s) => s.playerId)), [squads]);
  const freeAgents = useMemo(() => allPlayers.filter((p) => !assignedIds.has(p.id)), [allPlayers, assignedIds]);

  const savedXi = useMemo(() => playingXis.find((x) => x.teamId === team?.id), [playingXis, team?.id]);

  const [xiIds, setXiIds] = useState<number[]>([]);
  const [impactId, setImpactId] = useState<number | null>(null);
  const [captainId, setCaptainId] = useState<number | null>(null);
  const [viceCaptainId, setViceCaptainId] = useState<number | null>(null);
  const [wkId, setWkId] = useState<number | null>(null);
  const [bowlerIds, setBowlerIds] = useState<number[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // CSV Squad Upload modal state
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvScope, setCsvScope] = useState<'single' | 'all'>('single');
  const [csvMode, setCsvMode] = useState<'replace' | 'append'>('replace');
  const [csvText, setCsvText] = useState('');
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const teamSquadCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const s of squads) {
      map.set(s.teamId, (map.get(s.teamId) ?? 0) + 1);
    }
    return map;
  }, [squads]);

  const knownTeamCodes = useMemo(() => new Set(teams.map((t) => t.shortCode.toUpperCase())), [teams]);

  useEffect(() => {
    if (!team) return;
    if (savedXi && savedXi.playerIdsJson.length === 11) {
      setXiIds(savedXi.playerIdsJson);
      setImpactId(savedXi.impactPlayerId);
      setCaptainId(savedXi.captainId);
      setViceCaptainId(savedXi.viceCaptainId);
      setWkId(savedXi.wicketkeeperId);
      setBowlerIds(savedXi.primaryBowlerIdsJson);
    } else {
      const def = teamSquad.slice(0, 11).map((s) => s.player.id);
      setXiIds(def);
      setImpactId(teamSquad[11]?.player.id ?? null);
      setCaptainId(def[0] ?? null);
      setViceCaptainId(def[1] ?? null);
      setWkId(teamSquad.find((s) => s.player.role === 'Wicketkeeper Batter')?.player.id ?? def[0] ?? null);
      setBowlerIds(
        [...teamSquad]
          .filter((s) => def.includes(s.player.id))
          .sort((a, b) => b.player.attributesJson.bowlingSkill - a.player.attributesJson.bowlingSkill)
          .slice(0, 5)
          .map((s) => s.player.id),
      );
    }
    setMsg(null);
  }, [team?.id, savedXi, teamSquad.length]);

  if (!team) return null;

  const squadMap = new Map(teamSquad.map((s) => [s.player.id, s.player]));
  const xiPlayers = xiIds.map((id) => squadMap.get(id)).filter((p): p is Player => Boolean(p));
  const benchPlayers = teamSquad.map((s) => s.player).filter((p) => !xiIds.includes(p.id));
  const overseasCount = xiPlayers.filter((p) => p.isOverseas).length;

  const validationErrors: string[] = [];
  if (xiIds.length !== 11) validationErrors.push(`Need exactly 11 players (${xiIds.length}/11)`);
  if (overseasCount > 4) validationErrors.push(`Max 4 overseas players (${overseasCount}/4)`);
  if (!captainId || !xiIds.includes(captainId)) validationErrors.push('Select Captain in XI');
  if (!viceCaptainId || !xiIds.includes(viceCaptainId)) validationErrors.push('Select Vice-Captain in XI');
  if (!wkId || !xiIds.includes(wkId)) validationErrors.push('Select Wicketkeeper in XI');
  if (impactId && xiIds.includes(impactId)) validationErrors.push('Impact Player must be outside XI');
  if (bowlerIds.filter((id) => xiIds.includes(id)).length < 5) validationErrors.push('Select at least 5 primary bowlers');

  const moveOrder = (from: number, to: number) => {
    if (to < 0 || to >= xiIds.length) return;
    const next = [...xiIds];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    setXiIds(next);
  };

  const toggleInXi = (pid: number) => {
    if (xiIds.includes(pid)) {
      setXiIds(xiIds.filter((id) => id !== pid));
      setBowlerIds(bowlerIds.filter((id) => id !== pid));
    } else if (xiIds.length < 11) {
      setXiIds([...xiIds, pid]);
      if (impactId === pid) setImpactId(null);
    }
  };

  const toggleBowler = (pid: number) => {
    if (bowlerIds.includes(pid)) setBowlerIds(bowlerIds.filter((id) => id !== pid));
    else if (bowlerIds.length < 6) setBowlerIds([...bowlerIds, pid]);
  };

  const handleSaveXi = async () => {
    if (validationErrors.length > 0) {
      setMsg({ type: 'err', text: validationErrors[0]! });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      await apiJson(`/api/seasons/${season.id}/teams/${team.id}/playing-xi`, {
        method: 'POST',
        body: JSON.stringify({
          playerIds: xiIds,
          impactPlayerId: impactId,
          captainId,
          viceCaptainId,
          wicketkeeperId: wkId,
          primaryBowlerIds: bowlerIds.filter((id) => xiIds.includes(id)),
        }),
      });
      await onRefresh();
      setMsg({ type: 'ok', text: `${team.shortCode} Playing XI & Impact Player saved.` });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save Playing XI' });
    } finally {
      setSaving(false);
    }
  };

  const handleAssignPlayer = async (playerId: number) => {
    try {
      await apiJson(`/api/seasons/${season.id}/squads`, {
        method: 'POST',
        body: JSON.stringify({ teamId: team.id, playerId }),
      });
      await onRefresh();
      setMsg({ type: 'ok', text: 'Player assigned to squad.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Assignment failed' });
    }
  };

  const handleRemoveFromSquad = async (playerId: number) => {
    try {
      await apiJson(`/api/seasons/${season.id}/squads/${playerId}`, { method: 'DELETE' });
      await onRefresh();
      setMsg({ type: 'ok', text: 'Player released to free agent pool.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Removal failed' });
    }
  };

  const openCsvModal = (scope: 'single' | 'all') => {
    setCsvScope(scope);
    setCsvMode('replace');
    setCsvText('');
    setCsvFileName(null);
    setCsvError(null);
    setCsvOpen(true);
  };

  const handleDownloadSingleTemplate = () => {
    const rows = buildSquadTemplateRows([team.shortCode]);
    downloadCsv(`${team.shortCode.toLowerCase()}_25_player_squad_template.csv`, [...SQUAD_CSV_HEADERS], rows);
  };

  const handleDownloadAllTemplate = () => {
    const rows = buildSquadTemplateRows(teams.map((t) => t.shortCode));
    downloadCsv('ipl_all_10_teams_250_players_template.csv', [...SQUAD_CSV_HEADERS], rows);
  };

  const handleExportCurrentSquad = () => {
    const rows = teamSquad.map((s) => [
      team.shortCode,
      s.player.name,
      s.player.nationality,
      s.player.age,
      s.player.role,
      s.player.battingStyle,
      s.player.bowlingStyle,
      s.player.jerseyNumber,
      s.player.isOverseas,
      s.player.basePrice,
      s.purchasePrice,
      s.isCaptain,
      s.isViceCaptain,
      s.isWicketkeeper,
      s.player.attributesJson.battingSkill,
      s.player.attributesJson.bowlingSkill,
      s.player.attributesJson.powerHitting,
      s.player.attributesJson.pace,
      s.player.attributesJson.spin,
      s.player.attributesJson.deathOverBatting,
      s.player.attributesJson.deathOverBowling,
    ]);
    downloadCsv(`${team.shortCode.toLowerCase()}_squad_${season.year}.csv`, [...SQUAD_CSV_HEADERS], rows);
  };

  const handleCsvFileSelected = async (file: File | null) => {
    if (!file) return;
    setCsvError(null);
    setCsvFileName(file.name);
    try {
      const content = await file.text();
      setCsvText(content);
    } catch {
      setCsvError('Could not read the selected CSV file.');
    }
  };

  const csvPreview = (() => {
    if (!csvText.trim()) return null;
    const parsed = parseSquadCsv(csvText, csvScope === 'single' ? team.shortCode : '');
    const teamBreakdown: Record<string, number> = {};
    let overseas = 0;
    let unmatched = 0;
    const roles: Record<string, number> = {};

    for (const r of parsed.rows) {
      const code = csvScope === 'single' ? team.shortCode : r.teamCode.toUpperCase();
      if (csvScope === 'all' && !knownTeamCodes.has(code)) {
        unmatched += 1;
      } else {
        teamBreakdown[code] = (teamBreakdown[code] ?? 0) + 1;
      }
      if (r.isOverseas) overseas += 1;
      roles[r.role] = (roles[r.role] ?? 0) + 1;
    }

    return {
      rows: parsed.rows,
      skipped: parsed.skipped,
      teamBreakdown,
      overseas,
      unmatched,
      roles,
    };
  })();

  const handleImportCsv = async () => {
    if (!csvText.trim()) {
      setCsvError('Upload a .csv file or paste CSV rows first.');
      return;
    }
    setImportingCsv(true);
    setCsvError(null);
    try {
      const result = await apiJson<SquadCsvImportResult>(`/api/seasons/${season.id}/squads/import-csv`, {
        method: 'POST',
        body: JSON.stringify({
          csvText,
          teamId: csvScope === 'single' ? team.id : null,
          mode: csvMode,
        }),
      });
      await onRefresh();
      setCsvOpen(false);
      setCsvText('');
      setCsvFileName(null);
      const teamBreakdownText = Object.entries(result.perTeamCounts)
        .map(([code, count]) => `${code}: ${count}`)
        .join(', ');
      const skipNote = result.skipped.length > 0 ? ` (${result.skipped.length} row(s) skipped)` : '';
      setMsg({
        type: 'ok',
        text: `Imported squad CSV — Created ${result.created}, updated ${result.updated} across ${result.teamsAffected} team(s)${teamBreakdownText ? ` [${teamBreakdownText}]` : ''}${skipNote}.`,
      });
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Failed to import squad CSV.');
    } finally {
      setImportingCsv(false);
    }
  };

  const squadOverseasCount = teamSquad.filter((s) => s.player.isOverseas).length;
  const squadFillPct = Math.min(100, Math.round((teamSquad.length / 25) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">
            {mode === 'squads' ? 'Squad Management' : 'Playing XI & Impact Player'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {mode === 'squads'
              ? `Manage full 25-player rosters for ${season.name}. Upload individual team CSVs or all 10 franchises at once.`
              : `Drag rows to set batting order, assign Captain/VC/WK, pick 5 primary bowlers, and enforce the 4-overseas limit.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {teams.map((t) => {
            const count = teamSquadCounts.get(t.id) ?? 0;
            return (
              <button
                key={t.id}
                onClick={() => setTeamId(t.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  t.id === team.id
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <TeamLogo shortCode={t.shortCode} primaryColor={t.primaryColor} secondaryColor={t.secondaryColor} size="xs" />
                <span>{t.shortCode}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    t.id === team.id
                      ? 'text-emerald-700/80 dark:text-emerald-300/80'
                      : count === 25
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : count > 25
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}/25
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {msg && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center gap-2 ${
            msg.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
          }`}
        >
          {msg.type === 'ok' ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {mode === 'squads' ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <TeamLogo shortCode={team.shortCode} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} size="sm" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">{team.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {teamSquad.length} / 25 Players · {squadOverseasCount} Overseas
                      {teamSquad.length > 25 && (
                        <span className="text-amber-600 dark:text-amber-400 font-sans ml-2">
                          (Exceeds standard 25-player limit)
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => openCsvModal('single')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload {team.shortCode} CSV
                  </button>
                  <button
                    onClick={() => openCsvModal('all')}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-500 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Upload All 10 Teams CSV
                  </button>
                  <button
                    onClick={handleExportCurrentSquad}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500 text-slate-600 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    title={`Export ${team.shortCode} squad as CSV`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${teamSquad.length > 25 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                  style={{ width: `${squadFillPct}%` }}
                />
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {teamSquad.map(({ player, purchasePrice }) => (
                <div key={player.id} className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {player.name} {player.isOverseas ? '· OS' : ''}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {player.role} · {player.nationality} · BAT {player.attributesJson.battingSkill} / BOWL {player.attributesJson.bowlingSkill}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="font-mono text-xs text-slate-500 tabular-nums">₹{purchasePrice}L</span>
                    <button
                      onClick={() => handleRemoveFromSquad(player.id)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      title="Release to Free Agents"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Free Agent Pool</h2>
              <p className="text-xs text-slate-500">{freeAgents.length} unassigned players</p>
            </div>
            {freeAgents.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">
                All players are currently assigned. Release players or add new players in the Player Database.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
                {freeAgents.map((p) => (
                  <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{p.name}</p>
                      <p className="text-[11px] text-slate-500">{p.role} · OVR {p.rating}</p>
                    </div>
                    <button
                      onClick={() => handleAssignPlayer(p.id)}
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Sign
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Playing XI Builder */
        <div className="grid xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <TeamLogo shortCode={team.shortCode} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} size="sm" />
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{team.name} Lineup Card</h2>
                  <p className="text-xs text-slate-500 font-mono">
                    XI: {xiIds.length}/11 · Overseas: {overseasCount}/4 · Bowlers: {bowlerIds.filter((id) => xiIds.includes(id)).length}/5
                  </p>
                </div>
              </div>
              <button
                onClick={handleSaveXi}
                disabled={saving || validationErrors.length > 0}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Playing XI'}
              </button>
            </div>

            {validationErrors.length > 0 && (
              <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex flex-wrap gap-3">
                {validationErrors.map((e, i) => (
                  <span key={i}>• {e}</span>
                ))}
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {xiPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) moveOrder(dragIdx, idx);
                    setDragIdx(null);
                  }}
                  className="px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                  <span className="font-mono text-xs text-slate-400 w-5 text-right">{idx + 1}.</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {p.name}{' '}
                      <span className="text-[11px] font-normal text-slate-500">
                        {p.isOverseas ? '(OS)' : ''}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {idx < 2 ? 'Opener' : idx < 5 ? 'Middle Order' : idx < 7 ? 'Finisher' : 'Bowler'} · {p.role} · BAT {p.attributesJson.battingSkill} / BOWL {p.attributesJson.bowlingSkill}
                    </p>
                  </div>

                  {/* Role toggles */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setCaptainId(p.id)}
                      className={`w-7 h-7 rounded text-[11px] font-bold cursor-pointer ${
                        captainId === p.id ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                      title="Captain"
                    >
                      C
                    </button>
                    <button
                      onClick={() => setViceCaptainId(p.id)}
                      className={`w-7 h-7 rounded text-[10px] font-bold cursor-pointer ${
                        viceCaptainId === p.id ? 'bg-sky-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                      title="Vice-Captain"
                    >
                      VC
                    </button>
                    <button
                      onClick={() => setWkId(p.id)}
                      className={`w-7 h-7 rounded text-[10px] font-bold cursor-pointer ${
                        wkId === p.id ? 'bg-purple-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                      title="Wicketkeeper"
                    >
                      WK
                    </button>
                    <button
                      onClick={() => toggleBowler(p.id)}
                      className={`px-2 h-7 rounded text-[10px] font-bold cursor-pointer ${
                        bowlerIds.includes(p.id) ? 'bg-emerald-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                      title="Primary Bowler Option"
                    >
                      BWL
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button onClick={() => moveOrder(idx, idx - 1)} disabled={idx === 0} className="p-1 text-slate-400 hover:text-white disabled:opacity-20 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button onClick={() => moveOrder(idx, idx + 1)} disabled={idx === xiPlayers.length - 1} className="p-1 text-slate-400 hover:text-white disabled:opacity-20 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button onClick={() => toggleInXi(p.id)} className="px-2 py-1 text-[11px] text-red-500 hover:bg-red-500/10 rounded cursor-pointer">Out</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-5 space-y-6">
            {/* Bench & Impact Sub */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Bench &amp; Impact Player</h2>
                <p className="text-xs text-slate-500">Select 1 eligible Impact Player from outside the starting XI.</p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {benchPlayers.map((p) => (
                  <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {p.name} {p.isOverseas ? '· OS' : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {p.role} · BAT {p.attributesJson.battingSkill} / BOWL {p.attributesJson.bowlingSkill}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => setImpactId(impactId === p.id ? null : p.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          impactId === p.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {impactId === p.id ? 'Impact Sub' : 'Set Impact'}
                      </button>
                      <button
                        onClick={() => toggleInXi(p.id)}
                        disabled={xiIds.length >= 11}
                        className="px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 disabled:opacity-30 cursor-pointer"
                      >
                        + XI
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 25-Player / All-10-Teams Squad CSV Upload Modal */}
      {csvOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  Upload Squad CSV
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Import a complete 25-player roster for {team.shortCode} or bulk upload up to 250 players across all 10 IPL franchises.
                </p>
              </div>
              <button
                onClick={() => setCsvOpen(false)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Scope & Mode controls */}
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Upload Scope
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCsvScope('single')}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        csvScope === 'single'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Selected Team ({team.shortCode})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCsvScope('all')}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        csvScope === 'all'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      All 10 Franchises
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Import Mode
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCsvMode('replace')}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        csvMode === 'replace'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Replace Existing Squad
                    </button>
                    <button
                      type="button"
                      onClick={() => setCsvMode('append')}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        csvMode === 'append'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Append / Update
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {csvMode === 'replace'
                  ? 'Replace mode clears current roster entries for the affected franchise(s), inserts your CSV players (updating matching names cleanly), and auto-rebuilds a valid default Playing XI.'
                  : 'Append mode keeps existing squad members, adds new players, and updates attributes for any player whose name matches.'}{' '}
                {csvScope === 'single'
                  ? `The "team" column is optional for single-team uploads — every row assigns to ${team.shortCode}.`
                  : 'Include a "team" column using short codes: CSK, MI, RCB, KKR, RR, SRH, DC, PBKS, GT, LSG.'}
              </p>

              {/* Templates */}
              <div className="flex flex-wrap items-center gap-2 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 mr-1">Download Templates:</span>
                <button
                  type="button"
                  onClick={handleDownloadSingleTemplate}
                  className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:border-emerald-500 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  25-Player Template ({team.shortCode})
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAllTemplate}
                  className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:border-emerald-500 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  All 10 Teams Template (250 rows)
                </button>
              </div>

              {/* File picker + Paste area */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(e) => {
                        void handleCsvFileSelected(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-lg border border-dashed border-emerald-500/70 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Choose CSV File
                    </button>
                    {csvFileName && (
                      <span className="text-xs font-mono text-slate-600 dark:text-slate-300">{csvFileName}</span>
                    )}
                  </div>
                  {csvText && (
                    <button
                      type="button"
                      onClick={() => {
                        setCsvText('');
                        setCsvFileName(null);
                        setCsvError(null);
                      }}
                      className="text-xs text-slate-500 hover:text-red-500 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <textarea
                  value={csvText}
                  onChange={(e) => {
                    setCsvText(e.target.value);
                    setCsvError(null);
                  }}
                  rows={5}
                  placeholder={`team,name,nationality,age,role,overseas,batting_skill,bowling_skill,auction_price\n${team.shortCode},Player One,India,26,Batter,false,84,30,1200`}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {csvError && (
                <div className="px-3.5 py-2.5 rounded-lg border border-red-500/40 bg-red-500/10 text-xs text-red-600 dark:text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {csvError}
                </div>
              )}

              {/* Live Preview */}
              {csvPreview && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Preview · <span className="font-mono tabular-nums">{csvPreview.rows.length}</span> valid rows ·{' '}
                      <span className="font-mono tabular-nums">{csvPreview.overseas}</span> overseas
                      {csvPreview.skipped.length > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {' '}· {csvPreview.skipped.length} skipped
                        </span>
                      )}
                      {csvPreview.unmatched > 0 && (
                        <span className="text-red-600 dark:text-red-400">
                          {' '}· {csvPreview.unmatched} unmatched team code(s)
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {Object.entries(csvPreview.teamBreakdown)
                        .map(([code, n]) => `${code} ${n}`)
                        .join(' · ')}
                    </span>
                  </div>

                  {csvPreview.rows.length > 0 && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <div className="max-h-56 overflow-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-slate-900 sticky top-0 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Team</th>
                              <th className="px-3 py-2 font-semibold">Name</th>
                              <th className="px-3 py-2 font-semibold">Role</th>
                              <th className="px-3 py-2 font-semibold">OS</th>
                              <th className="px-3 py-2 font-semibold text-right">BAT</th>
                              <th className="px-3 py-2 font-semibold text-right">BOWL</th>
                              <th className="px-3 py-2 font-semibold text-right">Price</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {csvPreview.rows.slice(0, 60).map((r) => {
                              const resolvedCode = csvScope === 'single' ? team.shortCode : r.teamCode.toUpperCase();
                              const validTeam = csvScope === 'single' || knownTeamCodes.has(resolvedCode);
                              return (
                                <tr key={`${r.rowNumber}-${r.name}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                                  <td className={`px-3 py-1.5 font-mono font-semibold ${validTeam ? 'text-slate-700 dark:text-slate-200' : 'text-red-500'}`}>
                                    {resolvedCode || '—'}
                                  </td>
                                  <td className="px-3 py-1.5 font-medium text-slate-900 dark:text-white">
                                    {r.name}
                                    {r.isCaptain ? ' (C)' : ''}
                                    {r.isWicketkeeper ? ' (WK)' : ''}
                                  </td>
                                  <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">{r.role}</td>
                                  <td className="px-3 py-1.5 font-mono text-slate-500">{r.isOverseas ? 'Yes' : 'No'}</td>
                                  <td className="px-3 py-1.5 font-mono text-right tabular-nums">{r.battingSkill}</td>
                                  <td className="px-3 py-1.5 font-mono text-right tabular-nums">{r.bowlingSkill}</td>
                                  <td className="px-3 py-1.5 font-mono text-right tabular-nums text-slate-500">₹{r.auctionPrice}L</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {csvPreview.rows.length > 60 && (
                        <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-500">
                          Showing first 60 of {csvPreview.rows.length} parsed players. All valid rows will be imported.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-900/40">
              <span className="text-[11px] text-slate-500">
                Supports standard CSV with flexible column headers (name, team, role, overseas, batting_skill, bowling_skill, auction_price, etc.).
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCsvOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImportCsv}
                  disabled={importingCsv || !csvPreview || csvPreview.rows.length === 0}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {importingCsv
                    ? 'Importing...'
                    : csvPreview && csvPreview.rows.length > 0
                      ? `Import ${csvPreview.rows.length} Players`
                      : 'Import Squad CSV'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
