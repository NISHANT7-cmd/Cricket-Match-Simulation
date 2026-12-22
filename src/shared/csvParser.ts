import { PLAYER_ROLES, type PlayerRole } from './cricketTypes.ts';

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export interface ParsedSquadRow {
  rowNumber: number;
  name: string;
  teamCode: string;
  nationality: string;
  age: number;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle: string;
  jerseyNumber: number;
  isOverseas: boolean;
  basePrice: number;
  auctionPrice: number;
  isCaptain: boolean;
  isViceCaptain: boolean;
  isWicketkeeper: boolean;
  battingSkill: number;
  timing: number;
  powerHitting: number;
  strikeRotation: number;
  againstPace: number;
  againstSpin: number;
  deathOverBatting: number;
  pressureHandling: number;
  bowlingSkill: number;
  pace: number;
  swing: number;
  seam: number;
  spin: number;
  accuracy: number;
  variation: number;
  deathOverBowling: number;
  powerplayBowling: number;
  fielding: number;
  catching: number;
  throwing: number;
  fitness: number;
  stamina: number;
  matchTemperament: number;
}

function clampAttr(val: string, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || val.trim() === '') return fallback;
  return Math.max(25, Math.min(97, Math.round(n)));
}

function normalizeRole(raw: string): PlayerRole {
  const low = raw.trim().toLowerCase();
  const exact = PLAYER_ROLES.find((r) => r.toLowerCase() === low);
  if (exact) return exact;
  if (low.includes('wk') || low.includes('wicket') || low.includes('keeper')) return 'Wicketkeeper Batter';
  if (low.includes('bowl') && low.includes('all')) return 'Bowling All-rounder';
  if (low.includes('all')) return 'All-rounder';
  if (low.includes('leg')) return 'Leg Spinner';
  if (low.includes('off')) return 'Off Spinner';
  if (low.includes('left') && low.includes('spin')) return 'Left-arm Spinner';
  if (low.includes('spin') || low.includes('orthodox')) return 'Spinner';
  if (low.includes('fast') || low.includes('pacer') && low.includes('fast')) return 'Fast Bowler';
  if (low.includes('medium') || low.includes('pace')) return 'Medium Pacer';
  if (low.includes('bowl')) return 'Fast Bowler';
  return 'Batter';
}

function parseBool(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes' || v === 'y' || v === 'overseas' || v === 'os';
}

export function parseSquadCsv(csvText: string, defaultTeamCode = ''): {
  rows: ParsedSquadRow[];
  skipped: { rowNumber: number; reason: string }[];
  headers: string[];
} {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rawLines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    return { rows: [], skipped: [], headers: [] };
  }

  const headers = parseCsvLine(rawLines[0]!).map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));

  const findIndex = (aliases: string[]): number => {
    for (const a of aliases) {
      const idx = headers.indexOf(a);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const rows: ParsedSquadRow[] = [];
  const skipped: { rowNumber: number; reason: string }[] = [];

  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i]!);
    const get = (aliases: string[], fallback = ''): string => {
      const idx = findIndex(aliases);
      if (idx < 0) return fallback;
      const val = cols[idx];
      return val !== undefined && val !== '' ? val : fallback;
    };

    const name = get(['name', 'player_name', 'player', 'full_name']);
    if (!name) {
      skipped.push({ rowNumber: i + 1, reason: 'Missing player name' });
      continue;
    }

    const teamCode = get(['team', 'team_code', 'franchise', 'short_code', 'ipl_team'], defaultTeamCode).toUpperCase();
    const role = normalizeRole(get(['role', 'player_role', 'category', 'type'], 'Batter'));
    const nationality = get(['nationality', 'country'], 'India');
    const overseasRaw = get(['overseas', 'is_overseas', 'foreign', 'player_type'], '');
    const isOverseas = overseasRaw !== '' ? parseBool(overseasRaw) : nationality.trim().toLowerCase() !== 'india' && nationality.trim().toLowerCase() !== 'ind';

    const ageRaw = Number(get(['age'], '25'));
    const age = Number.isFinite(ageRaw) && ageRaw >= 15 && ageRaw <= 50 ? Math.round(ageRaw) : 25;
    const jerseyRaw = Number(get(['jersey', 'jersey_number', 'shirt_number', 'no'], '7'));
    const jerseyNumber = Number.isFinite(jerseyRaw) && jerseyRaw >= 0 && jerseyRaw <= 999 ? Math.round(jerseyRaw) : 7;

    const basePrice = Math.max(0, Math.round(Number(get(['base_price', 'base'], '50')) || 50));
    const auctionPrice = Math.max(0, Math.round(Number(get(['auction_price', 'price', 'purchase_price', 'price_lakhs'], String(basePrice))) || basePrice));

    const isRoleBowler = role.includes('Bowler') || role.includes('Pacer') || role.includes('Spinner');
    const isRoleAllRounder = role.includes('All-rounder');
    const isRoleSpin = role.toLowerCase().includes('spin');

    const defaultBat = isRoleBowler ? 42 : isRoleAllRounder ? 74 : 78;
    const defaultBowl = isRoleBowler ? 79 : isRoleAllRounder ? 71 : 34;

    const battingSkill = clampAttr(get(['batting_skill', 'bat', 'batting']), defaultBat);
    const bowlingSkill = clampAttr(get(['bowling_skill', 'bowl', 'bowling']), defaultBowl);
    const powerHitting = clampAttr(get(['power_hitting', 'power', 'pwr']), battingSkill);
    const timing = clampAttr(get(['timing']), battingSkill);
    const strikeRotation = clampAttr(get(['strike_rotation', 'rotation']), battingSkill - 1);
    const againstPace = clampAttr(get(['against_pace', 'vs_pace']), battingSkill);
    const againstSpin = clampAttr(get(['against_spin', 'vs_spin']), battingSkill);
    const deathOverBatting = clampAttr(get(['death_over_batting', 'death_bat']), Math.round((battingSkill + powerHitting) / 2));
    const pressureHandling = clampAttr(get(['pressure_handling', 'pressure']), Math.max(battingSkill, bowlingSkill));

    const pace = clampAttr(get(['pace', 'speed']), isRoleSpin ? 32 : bowlingSkill);
    const swing = clampAttr(get(['swing']), isRoleSpin ? 28 : bowlingSkill);
    const seam = clampAttr(get(['seam']), isRoleSpin ? 30 : bowlingSkill);
    const spin = clampAttr(get(['spin']), isRoleSpin ? bowlingSkill : 30);
    const accuracy = clampAttr(get(['accuracy', 'control']), bowlingSkill + 1);
    const variation = clampAttr(get(['variation']), bowlingSkill);
    const deathOverBowling = clampAttr(get(['death_over_bowling', 'death_bowl']), bowlingSkill);
    const powerplayBowling = clampAttr(get(['powerplay_bowling', 'pp_bowl']), bowlingSkill);

    const isCaptain = parseBool(get(['is_captain', 'captain', 'c'], 'false'));
    const isViceCaptain = parseBool(get(['is_vice_captain', 'vice_captain', 'vc'], 'false'));
    const isWicketkeeper = parseBool(get(['is_wicketkeeper', 'wicketkeeper', 'wk'], role === 'Wicketkeeper Batter' ? 'true' : 'false'));

    const fielding = clampAttr(get(['fielding']), 74);
    const catching = clampAttr(get(['catching']), isWicketkeeper ? 88 : 74);
    const throwing = clampAttr(get(['throwing']), 73);
    const fitness = clampAttr(get(['fitness']), 82);
    const stamina = clampAttr(get(['stamina']), 80);
    const matchTemperament = clampAttr(get(['match_temperament', 'temperament']), Math.max(battingSkill, bowlingSkill));

    rows.push({
      rowNumber: i + 1,
      name,
      teamCode,
      nationality,
      age,
      role,
      battingStyle: get(['batting_style', 'bat_style'], 'Right-hand bat'),
      bowlingStyle: get(['bowling_style', 'bowl_style'], isRoleSpin ? 'Right-arm leg break' : 'Right-arm medium'),
      jerseyNumber,
      isOverseas,
      basePrice,
      auctionPrice,
      isCaptain,
      isViceCaptain,
      isWicketkeeper,
      battingSkill,
      timing,
      powerHitting,
      strikeRotation,
      againstPace,
      againstSpin,
      deathOverBatting,
      pressureHandling,
      bowlingSkill,
      pace,
      swing,
      seam,
      spin,
      accuracy,
      variation,
      deathOverBowling,
      powerplayBowling,
      fielding,
      catching,
      throwing,
      fitness,
      stamina,
      matchTemperament,
    });
  }

  return { rows, skipped, headers };
}

export const SQUAD_CSV_HEADERS = [
  'team',
  'name',
  'nationality',
  'age',
  'role',
  'batting_style',
  'bowling_style',
  'jersey',
  'overseas',
  'base_price',
  'auction_price',
  'is_captain',
  'is_vice_captain',
  'is_wicketkeeper',
  'batting_skill',
  'bowling_skill',
  'power_hitting',
  'pace',
  'spin',
  'death_over_batting',
  'death_over_bowling',
] as const;

export function buildSquadTemplateRows(teamCodes: string[]): (string | number | boolean)[][] {
  const slots: { role: PlayerRole; batStyle: string; bowlStyle: string; bat: number; bowl: number; pow: number; os: boolean; c?: boolean; wk?: boolean }[] = [
    { role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm off break', bat: 84, bowl: 30, pow: 82, os: false, c: true },
    { role: 'Batter', batStyle: 'Left-hand bat', bowlStyle: 'Right-arm medium', bat: 82, bowl: 28, pow: 85, os: true },
    { role: 'Wicketkeeper Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium', bat: 80, bowl: 24, pow: 83, os: false, wk: true },
    { role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm leg break', bat: 79, bowl: 32, pow: 78, os: false },
    { role: 'All-rounder', batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox', bat: 77, bowl: 72, pow: 82, os: false },
    { role: 'All-rounder', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium-fast', bat: 76, bowl: 74, pow: 84, os: true },
    { role: 'Wicketkeeper Batter', batStyle: 'Left-hand bat', bowlStyle: 'Right-arm medium', bat: 74, bowl: 24, pow: 79, os: false },
    { role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium', bat: 75, bowl: 30, pow: 80, os: false },
    { role: 'All-rounder', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm off break', bat: 72, bowl: 68, pow: 76, os: false },
    { role: 'Bowling All-rounder', batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast-medium', bat: 60, bowl: 79, pow: 66, os: true },
    { role: 'Leg Spinner', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm leg break', bat: 42, bowl: 84, pow: 46, os: false },
    { role: 'Fast Bowler', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast', bat: 34, bowl: 86, pow: 40, os: true },
    { role: 'Fast Bowler', batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast-medium', bat: 32, bowl: 82, pow: 36, os: false },
    { role: 'Medium Pacer', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium-fast', bat: 38, bowl: 78, pow: 40, os: false },
    { role: 'Off Spinner', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm off break', bat: 45, bowl: 76, pow: 48, os: false },
    { role: 'Left-arm Spinner', batStyle: 'Left-hand bat', bowlStyle: 'Left-arm orthodox', bat: 48, bowl: 75, pow: 50, os: false },
    { role: 'Batter', batStyle: 'Left-hand bat', bowlStyle: 'Right-arm off break', bat: 73, bowl: 32, pow: 77, os: false },
    { role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium', bat: 72, bowl: 28, pow: 75, os: true },
    { role: 'All-rounder', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium', bat: 69, bowl: 66, pow: 73, os: false },
    { role: 'Wicketkeeper Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium', bat: 68, bowl: 24, pow: 72, os: true },
    { role: 'Fast Bowler', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast', bat: 32, bowl: 77, pow: 35, os: true },
    { role: 'Fast Bowler', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-medium', bat: 34, bowl: 75, pow: 38, os: false },
    { role: 'Medium Pacer', batStyle: 'Left-hand bat', bowlStyle: 'Left-arm medium-fast', bat: 36, bowl: 74, pow: 40, os: false },
    { role: 'Leg Spinner', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm leg break', bat: 35, bowl: 74, pow: 38, os: false },
    { role: 'All-rounder', batStyle: 'Left-hand bat', bowlStyle: 'Right-arm fast-medium', bat: 66, bowl: 67, pow: 70, os: true },
  ];

  const out: (string | number | boolean)[][] = [];
  for (const code of teamCodes) {
    slots.forEach((s, idx) => {
      out.push([
        code,
        `${code} Player ${idx + 1}`,
        s.os ? 'Australia' : 'India',
        21 + (idx % 12),
        s.role,
        s.batStyle,
        s.bowlStyle,
        idx + 1,
        s.os,
        50,
        idx < 6 ? 800 : 150,
        Boolean(s.c),
        idx === 1,
        Boolean(s.wk),
        s.bat,
        s.bowl,
        s.pow,
        s.role.toLowerCase().includes('spin') ? 32 : s.bowl,
        s.role.toLowerCase().includes('spin') ? s.bowl : 30,
        s.bat,
        s.bowl,
      ]);
    });
  }
  return out;
}
