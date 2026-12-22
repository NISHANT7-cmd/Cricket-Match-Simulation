import { useMemo, useState } from 'react';
import { Plus, Upload, Download, Search, X, Edit2 } from 'lucide-react';
import { apiJson, type Player, type SeasonSnapshot } from '../../lib/api.ts';
import { PLAYER_ROLES, type PlayerAttributes } from '../../shared/cricketTypes.ts';
import { downloadCsv } from '../../lib/csv.ts';

interface PlayersViewProps {
  snapshot: SeasonSnapshot;
  allPlayers: Player[];
  onRefresh: () => Promise<void>;
}

const DEFAULT_ATTRS: PlayerAttributes = {
  battingSkill: 74,
  timing: 74,
  powerHitting: 72,
  strikeRotation: 72,
  againstPace: 73,
  againstSpin: 72,
  deathOverBatting: 70,
  pressureHandling: 74,
  bowlingSkill: 55,
  pace: 55,
  swing: 50,
  seam: 50,
  spin: 45,
  accuracy: 60,
  variation: 52,
  deathOverBowling: 50,
  powerplayBowling: 52,
  fielding: 74,
  catching: 74,
  throwing: 74,
  fitness: 82,
  stamina: 80,
  matchTemperament: 74,
};

export function PlayersView({ snapshot, allPlayers, onRefresh }: PlayersViewProps) {
  const { teams, squads, season } = snapshot;
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [teamFilter, setTeamFilter] = useState('All');
  const [overseasFilter, setOverseasFilter] = useState<'all' | 'domestic' | 'overseas'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,nationality,age,role,batting_style,bowling_style,jersey,overseas,base_price,auction_price,batting_skill,bowling_skill,power_hitting,team\nAarav Patel,India,22,Batter,Right-hand bat,Right-arm off break,14,false,30,120,76,42,78,MI',
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    nationality: 'India',
    age: 24,
    role: 'Batter',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
    jerseyNumber: 10,
    isOverseas: false,
    basePrice: 50,
    auctionPrice: 150,
    assignTeamId: teams[0]?.id ?? 0,
    attributesJson: { ...DEFAULT_ATTRS },
  });

  const playerTeamMap = useMemo(() => {
    const map = new Map<number, { teamId: number; shortCode: string }>();
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    for (const s of squads) {
      const t = teamMap.get(s.teamId);
      if (t) map.set(s.playerId, { teamId: t.id, shortCode: t.shortCode });
    }
    return map;
  }, [squads, teams]);

  const filtered = useMemo(() => {
    return allPlayers.filter((p) => {
      const q = search.trim().toLowerCase();
      if (q && !p.name.toLowerCase().includes(q) && !p.nationality.toLowerCase().includes(q)) return false;
      if (roleFilter !== 'All' && p.role !== roleFilter) return false;
      const pt = playerTeamMap.get(p.id);
      if (teamFilter !== 'All' && String(pt?.teamId ?? '') !== teamFilter) return false;
      if (overseasFilter === 'overseas' && !p.isOverseas) return false;
      if (overseasFilter === 'domestic' && p.isOverseas) return false;
      return true;
    });
  }, [allPlayers, search, roleFilter, teamFilter, overseasFilter, playerTeamMap]);

  const handleSaveNew = async () => {
    try {
      setStatusMsg(null);
      await apiJson('/api/players', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          assignSeasonId: season.id,
          assignTeamId: form.assignTeamId || undefined,
        }),
      });
      await onRefresh();
      setShowAdd(false);
      setForm({ ...form, name: '' });
      setStatusMsg('Player added to database and assigned to squad.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not add player.');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingPlayer) return;
    try {
      setStatusMsg(null);
      await apiJson(`/api/players/${editingPlayer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingPlayer.name,
          nationality: editingPlayer.nationality,
          age: editingPlayer.age,
          role: editingPlayer.role,
          battingStyle: editingPlayer.battingStyle,
          bowlingStyle: editingPlayer.bowlingStyle,
          jerseyNumber: editingPlayer.jerseyNumber,
          isOverseas: editingPlayer.isOverseas,
          auctionPrice: editingPlayer.auctionPrice,
          attributesJson: editingPlayer.attributesJson,
        }),
      });
      await onRefresh();
      setEditingPlayer(null);
      setStatusMsg('Player attributes updated.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleImportCsv = async () => {
    try {
      const res = await apiJson<{ imported: number }>('/api/players/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csvText, seasonId: season.id }),
      });
      await onRefresh();
      setShowCsv(false);
      setStatusMsg(`Imported ${res.imported} players from CSV.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'CSV import failed.');
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `creasehq-players-${season.year}.csv`,
      ['name', 'team', 'nationality', 'age', 'role', 'overseas', 'jersey', 'auction_price_lakhs', 'rating', 'batting_skill', 'bowling_skill', 'power_hitting', 'note'],
      filtered.map((p) => [
        p.name,
        playerTeamMap.get(p.id)?.shortCode ?? 'FA',
        p.nationality,
        p.age,
        p.role,
        p.isOverseas,
        p.jerseyNumber,
        p.auctionPrice,
        p.rating,
        p.attributesJson.battingSkill,
        p.attributesJson.bowlingSkill,
        p.attributesJson.powerHitting,
        p.careerNote,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">Player Database</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {allPlayers.length} players · Attributes directly drive ball-by-ball simulation. Historical real-world career stats are marked unavailable unless user-imported.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowCsv(true)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-emerald-500 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV
          </button>
          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-emerald-500 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Player
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player or nationality..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]"
          />
        </div>
        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]"
        >
          <option value="All">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.shortCode}</option>
          ))}
        </select>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]"
        >
          <option value="All">All Roles</option>
          {PLAYER_ROLES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <select
          value={overseasFilter}
          onChange={(e) => setOverseasFilter(e.target.value as 'all' | 'domestic' | 'overseas')}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]"
        >
          <option value="all">Domestic + Overseas</option>
          <option value="domestic">Domestic Only</option>
          <option value="overseas">Overseas Only</option>
        </select>
      </div>

      {/* Player Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 pl-4 pr-2 text-left">Player</th>
                <th className="py-3 px-2 text-left">Team</th>
                <th className="py-3 px-2 text-left">Role</th>
                <th className="py-3 px-2 text-left">Nationality</th>
                <th className="py-3 px-2 text-right">BAT</th>
                <th className="py-3 px-2 text-right">BOWL</th>
                <th className="py-3 px-2 text-right">PWR</th>
                <th className="py-3 px-2 text-right">OVR</th>
                <th className="py-3 px-2 text-right">Price (L)</th>
                <th className="py-3 pl-2 pr-4 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pl-4 pr-2">
                    <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      #{p.jerseyNumber} · {p.battingStyle} · {p.isOverseas ? 'Overseas' : 'Domestic'}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {playerTeamMap.get(p.id)?.shortCode ?? 'FA'}
                  </td>
                  <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">{p.role}</td>
                  <td className="py-2.5 px-2 text-slate-500 dark:text-slate-400">{p.nationality}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.attributesJson.battingSkill}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.attributesJson.bowlingSkill}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.attributesJson.powerHitting}</td>
                  <td className="py-2.5 px-2 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{p.rating}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{p.auctionPrice}</td>
                  <td className="py-2.5 pl-2 pr-4 text-right">
                    <button
                      onClick={() => setEditingPlayer(structuredClone(p))}
                      className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      title="Edit Player Attributes"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Player Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold">Add New Player</h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500">Full Name</span>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Assign Franchise</span>
                <select value={form.assignTeamId} onChange={(e) => setForm({ ...form, assignTeamId: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                  {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Role</span>
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                  {PLAYER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Nationality</span>
                <input value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Age</span>
                <input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Auction Price (INR Lakhs)</span>
                <input type="number" value={form.auctionPrice} onChange={(e) => setForm({ ...form, auctionPrice: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-sm" />
              </label>
              <label className="flex items-center gap-2 sm:col-span-2 pt-1">
                <input type="checkbox" checked={form.isOverseas} onChange={(e) => setForm({ ...form, isOverseas: e.target.checked })} />
                <span>Overseas player (counts toward Playing XI limit of 4)</span>
              </label>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {(
                [
                  ['battingSkill', 'Batting'],
                  ['timing', 'Timing'],
                  ['powerHitting', 'Power'],
                  ['deathOverBatting', 'Death Bat'],
                  ['bowlingSkill', 'Bowling'],
                  ['pace', 'Pace'],
                  ['spin', 'Spin'],
                  ['deathOverBowling', 'Death Bowl'],
                ] as [keyof PlayerAttributes, string][]
              ).map(([key, label]) => (
                <label key={key} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{label}</span>
                    <span className="font-mono font-semibold">{form.attributesJson[key]}</span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={97}
                    value={form.attributesJson[key]}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        attributesJson: { ...form.attributesJson, [key]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-emerald-500"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 text-xs text-slate-400 cursor-pointer">Cancel</button>
              <button onClick={handleSaveNew} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">
                Save Player
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Player Attributes Modal */}
      {editingPlayer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold">{editingPlayer.name}</h3>
                <p className="text-xs text-slate-500">{editingPlayer.careerNote}</p>
              </div>
              <button onClick={() => setEditingPlayer(null)} className="text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {(Object.keys(editingPlayer.attributesJson) as (keyof PlayerAttributes)[]).map((key) => (
                <label key={key} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                    <span className="font-mono font-semibold">{editingPlayer.attributesJson[key]}</span>
                  </div>
                  <input
                    type="range"
                    min={25}
                    max={97}
                    value={editingPlayer.attributesJson[key]}
                    onChange={(e) =>
                      setEditingPlayer({
                        ...editingPlayer,
                        attributesJson: { ...editingPlayer.attributesJson, [key]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-emerald-500"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingPlayer(null)} className="px-4 py-2 text-xs text-slate-400 cursor-pointer">Cancel</button>
              <button onClick={handleSaveEdit} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">
                Update Attributes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showCsv && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold">Import Players via CSV</h3>
              <button onClick={() => setShowCsv(false)} className="text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Paste CSV rows or upload a `.csv` file. Columns supported: <span className="font-mono">name, nationality, age, role, batting_style, bowling_style, jersey, overseas, base_price, auction_price, batting_skill, bowling_skill, power_hitting, team</span>.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setCsvText(String(reader.result ?? ''));
                reader.readAsText(file);
              }}
              className="text-xs"
            />
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={8}
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowCsv(false)} className="px-4 py-2 text-xs text-slate-400 cursor-pointer">Cancel</button>
              <button onClick={handleImportCsv} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">
                Import Players
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
