import { useState } from 'react';
import { Edit2, X, Check, Trophy, Upload } from 'lucide-react';
import { apiJson, type SeasonSnapshot, type Team } from '../../lib/api.ts';
import { TeamLogo } from '../TeamLogo.tsx';

interface TeamsViewProps {
  snapshot: SeasonSnapshot;
  onRefresh: () => Promise<void>;
  onOpenTeamXi: (teamId: number) => void;
  onOpenTeamSquads: (teamId: number) => void;
}

export function TeamsView({ snapshot, onRefresh, onOpenTeamXi, onOpenTeamSquads }: TeamsViewProps) {
  const { teams, standings, teamStats, squads, playingXis } = snapshot;
  const [selectedTeamId, setSelectedTeamId] = useState<number>(teams[0]?.id ?? 0);
  const [editing, setEditing] = useState<Team | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTeam = teams.find((t) => t.id === selectedTeamId) ?? teams[0];
  if (!selectedTeam) return null;

  const standing = standings.find((s) => s.teamId === selectedTeam.id);
  const tStat = teamStats.find((s) => s.teamId === selectedTeam.id);
  const teamSquad = squads.filter((s) => s.teamId === selectedTeam.id);
  const teamXi = playingXis.find((x) => x.teamId === selectedTeam.id);
  const captain = teamSquad.find((s) => s.player.id === selectedTeam.captainPlayerId)?.player;
  const overseasCount = teamSquad.filter((s) => s.player.isOverseas).length;

  const avgAttr = (fn: (p: typeof teamSquad[number]['player']) => number) =>
    teamSquad.length ? Math.round(teamSquad.reduce((acc, s) => acc + fn(s.player), 0) / teamSquad.length) : 0;

  const battingStr = avgAttr((p) => p.attributesJson.battingSkill);
  const bowlingStr = avgAttr((p) => p.attributesJson.bowlingSkill);
  const allRounders = teamSquad.filter((s) => s.player.role.toLowerCase().includes('all-rounder'));
  const allRoundStr = allRounders.length
    ? Math.round(allRounders.reduce((acc, s) => acc + s.player.rating, 0) / allRounders.length)
    : 0;
  const wkPlayers = teamSquad.filter((s) => s.player.role === 'Wicketkeeper Batter');
  const wkStr = wkPlayers.length
    ? Math.round(wkPlayers.reduce((acc, s) => acc + s.player.attributesJson.catching, 0) / wkPlayers.length)
    : 0;

  const handleSaveTeam = async () => {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      await apiJson(`/api/teams/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editing.name,
          city: editing.city,
          homeVenue: editing.homeVenue,
          headCoach: editing.headCoach,
          primaryColor: editing.primaryColor,
          secondaryColor: editing.secondaryColor,
          captainPlayerId: editing.captainPlayerId,
          titlesWon: editing.titlesWon,
          championshipYears: editing.championshipYears,
        }),
      });
      await onRefresh();
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update franchise');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">IPL Franchises</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Team profiles, computed squad strengths, championship records, and coaching details for all 10 franchises.
          </p>
        </div>
      </div>

      {/* Franchise selector strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {teams.map((t) => {
          const active = t.id === selectedTeam.id;
          const pos = standings.find((s) => s.teamId === t.id)?.position;
          return (
            <button
              key={t.id}
              onClick={() => setSelectedTeamId(t.id)}
              className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                active
                  ? 'border-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <TeamLogo shortCode={t.shortCode} primaryColor={t.primaryColor} secondaryColor={t.secondaryColor} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{t.shortCode}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  #{pos ?? '-'} · {t.titlesWon}x
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Franchise Profile */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div
          className="p-6 sm:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6"
          style={{
            background: `linear-gradient(120deg, ${selectedTeam.primaryColor}CC 0%, #0F172A 68%)`,
          }}
        >
          <div className="flex items-center gap-5">
            <TeamLogo shortCode={selectedTeam.shortCode} primaryColor={selectedTeam.primaryColor} secondaryColor={selectedTeam.secondaryColor} size="xl" />
            <div>
              <p className="text-xs text-white/80">{selectedTeam.city} · {selectedTeam.homeVenue}</p>
              <h2 className="font-display text-4xl font-bold leading-tight">{selectedTeam.name}</h2>
              <p className="text-xs text-white/85 mt-1">
                Captain: {captain?.name ?? 'Unassigned'} · Coach: {selectedTeam.headCoach}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={() => onOpenTeamSquads(selectedTeam.id)}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Squad CSV
            </button>
            <button
              onClick={() => onOpenTeamXi(selectedTeam.id)}
              className="px-4 py-2 rounded-lg bg-white text-slate-950 font-semibold text-xs hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Manage Playing XI
            </button>
            <button
              onClick={() => setEditing({ ...selectedTeam })}
              className="px-4 py-2 rounded-lg bg-black/35 hover:bg-black/50 border border-white/25 text-white font-medium text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              Edit Profile
            </button>
          </div>
        </div>

        {/* Strength meters & Season record */}
        <div className="p-6 grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 space-y-4">
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">Squad Strength Ratings</h3>
            {[
              { label: 'Batting Strength', value: battingStr },
              { label: 'Bowling Strength', value: bowlingStr },
              { label: 'All-rounder Strength', value: allRoundStr },
              { label: 'Wicketkeeping Strength', value: wkStr },
            ].map((bar) => (
              <div key={bar.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">{bar.label}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{bar.value}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.min(100, bar.value)}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Squad Size: <strong className="text-slate-900 dark:text-white font-mono">{teamSquad.length}</strong></span>
              <span>Overseas: <strong className="text-slate-900 dark:text-white font-mono">{overseasCount}</strong></span>
              <span>Playing XI Saved: <strong className="text-slate-900 dark:text-white">{teamXi ? 'Yes' : 'Auto'}</strong></span>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              { label: 'Position', value: standing ? `#${standing.position}` : '-' },
              { label: 'Played', value: standing?.played ?? 0 },
              { label: 'Wins / Losses', value: `${standing?.won ?? 0} / ${standing?.lost ?? 0}` },
              { label: 'No Results', value: standing?.noResult ?? 0 },
              { label: 'Points', value: standing?.points ?? 0 },
              { label: 'NRR', value: standing ? (standing.nrr >= 0 ? `+${standing.nrr.toFixed(3)}` : standing.nrr.toFixed(3)) : '0.000' },
              { label: 'Runs For', value: tStat?.runsFor ?? 0 },
              { label: 'Runs Against', value: tStat?.runsAgainst ?? 0 },
              { label: 'Highest / Lowest', value: `${tStat?.highestScore ?? 0} / ${tStat?.lowestScore ?? 0}` },
            ].map((item) => (
              <div key={item.label} className="p-3.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</p>
                <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{item.value}</p>
              </div>
            ))}
            <div className="col-span-2 sm:col-span-3 p-3.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>Titles Won: <strong className="font-mono text-slate-900 dark:text-white">{selectedTeam.titlesWon}</strong></span>
                <span className="text-slate-400">·</span>
                <span>{selectedTeam.championshipYears || 'No titles yet'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Form:</span>
                {(standing?.formJson ?? []).length === 0 ? (
                  <span className="text-slate-400">—</span>
                ) : (
                  standing!.formJson.map((r, i) => (
                    <span
                      key={i}
                      className={`font-mono font-semibold text-[11px] ${
                        r === 'W' ? 'text-emerald-500' : r === 'L' ? 'text-red-500' : 'text-amber-500'
                      }`}
                    >
                      {r}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Franchise Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Edit {editing.shortCode}</h3>
              <button onClick={() => setEditing(null)} className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <p className="text-xs text-red-500">{error}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs text-slate-500">Franchise Name</span>
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">City</span>
                <input
                  value={editing.city}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">Head Coach</span>
                <input
                  value={editing.headCoach}
                  onChange={(e) => setEditing({ ...editing, headCoach: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs text-slate-500">Home Venue</span>
                <input
                  value={editing.homeVenue}
                  onChange={(e) => setEditing({ ...editing, homeVenue: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">Primary Color</span>
                <input
                  type="color"
                  value={editing.primaryColor}
                  onChange={(e) => setEditing({ ...editing, primaryColor: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-slate-500">Secondary Color</span>
                <input
                  type="color"
                  value={editing.secondaryColor}
                  onChange={(e) => setEditing({ ...editing, secondaryColor: e.target.value })}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs text-slate-500">Captain</span>
                <select
                  value={editing.captainPlayerId ?? ''}
                  onChange={(e) => setEditing({ ...editing, captainPlayerId: e.target.value ? Number(e.target.value) : null })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="">Unassigned</option>
                  {teamSquad.map((s) => (
                    <option key={s.player.id} value={s.player.id}>{s.player.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-200 cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleSaveTeam}
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
