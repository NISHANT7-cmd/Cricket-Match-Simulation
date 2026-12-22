export const PLAYER_ROLES = [
  'Batter',
  'Wicketkeeper Batter',
  'All-rounder',
  'Bowling All-rounder',
  'Fast Bowler',
  'Medium Pacer',
  'Spinner',
  'Leg Spinner',
  'Off Spinner',
  'Left-arm Spinner',
] as const;

export type PlayerRole = (typeof PLAYER_ROLES)[number];

export const PITCH_TYPES = [
  'Flat batting pitch',
  'Balanced pitch',
  'Green pitch',
  'Dry pitch',
  'Spin-friendly pitch',
  'Slow pitch',
] as const;

export type PitchType = (typeof PITCH_TYPES)[number];

export const WEATHER_CONDITIONS = [
  'Sunny',
  'Cloudy',
  'Humid',
  'Dew conditions',
  'Rain interruptions',
] as const;

export type WeatherCondition = (typeof WEATHER_CONDITIONS)[number];

export const BATTING_INTENTS = [
  'Very Defensive',
  'Defensive',
  'Balanced',
  'Aggressive',
  'Very Aggressive',
] as const;

export type BattingIntent = (typeof BATTING_INTENTS)[number];

export const BATTING_PLANS = [
  'Normal',
  'Rotate strike',
  'Attack spin',
  'Attack pace',
  'Preserve wickets',
  'Death-over acceleration',
] as const;

export type BattingPlan = (typeof BATTING_PLANS)[number];

export const BOWLING_APPROACHES = [
  'Balanced',
  'Attacking',
  'Defensive',
  'Yorkers & Death',
  'Hard Length',
  'Full & Swing',
  'Slow & Flighted',
] as const;

export type BowlingApproach = (typeof BOWLING_APPROACHES)[number];

export const FIELD_SETTINGS = [
  'Powerplay field',
  'Attacking',
  'Balanced',
  'Defensive',
  'Death-over field',
  'Custom',
] as const;

export type FieldSetting = (typeof FIELD_SETTINGS)[number];

export interface FielderCoord {
  id: number;
  label: string;
  x: number; // 0..100 percentage of ground canvas
  y: number; // 0..100 percentage of ground canvas
}

export interface PlayerAttributes {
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

export interface SimPlayer {
  id: number;
  name: string;
  role: string;
  battingStyle: string;
  bowlingStyle: string;
  jerseyNumber: number;
  isOverseas: boolean;
  rating: number;
  attributes: PlayerAttributes;
}

export interface SimStrategy {
  battingIntent: BattingIntent;
  battingPlan: BattingPlan;
  bowlingApproach: BowlingApproach;
  fieldSetting: FieldSetting;
  nextBowlerId: number | null;
  customFielders?: FielderCoord[];
}

export interface BatterLiveRow {
  playerId: number;
  name: string;
  battingOrder: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dotBalls: number;
  isOut: boolean;
  dismissalText: string;
  dismissalType: string | null;
  bowlerId: number | null;
  fielderId: number | null;
}

export interface BowlerLiveRow {
  playerId: number;
  name: string;
  legalBalls: number;
  maidens: number;
  runs: number;
  wickets: number;
  wides: number;
  noBalls: number;
  dotBalls: number;
  foursConceded: number;
  sixesConceded: number;
  currentOverRuns: number;
  currentOverLegalBalls: number;
}

export interface PartnershipRow {
  wicketNumber: number;
  batter1Id: number;
  batter1Name: string;
  batter2Id: number;
  batter2Name: string;
  runs: number;
  balls: number;
  batter1Runs: number;
  batter2Runs: number;
  isUnbroken: boolean;
}

export interface FowRow {
  wicketNumber: number;
  scoreAtFall: number;
  legalBallsAtFall: number;
  dismissedPlayerId: number;
  dismissedPlayerName: string;
  dismissalText: string;
}

export interface DeliveryEvent {
  inningsNumber: number;
  overNumber: number; // 0-indexed completed over number during over
  ballInOver: number; // legal ball index within over (1..6)
  sequenceNumber: number;
  strikerId: number;
  nonStrikerId: number;
  bowlerId: number;
  runsBat: number;
  runsExtras: number;
  totalRuns: number;
  extraType: 'wide' | 'noball' | 'bye' | 'legbye' | 'penalty' | null;
  isLegal: boolean;
  isWicket: boolean;
  dismissalType: string | null;
  dismissedPlayerId: number | null;
  fielderId: number | null;
  deliveryType: string;
  battingIntent: BattingIntent;
  bowlingApproach: BowlingApproach;
  fieldSetting: FieldSetting;
  commentary: string;
  scoreAfter: number;
  wicketsAfter: number;
}

export interface InningsState {
  inningsNumber: number;
  battingTeamId: number;
  bowlingTeamId: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  maxBalls: number;
  extrasTotal: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  penaltyRuns: number;
  powerplayRuns: number;
  powerplayWickets: number;
  middleRuns: number;
  middleWickets: number;
  deathRuns: number;
  deathWickets: number;
  targetRuns: number | null;
  isCompleted: boolean;
  strikerId: number;
  nonStrikerId: number;
  currentBowlerId: number | null;
  previousBowlerId: number | null;
  nextBatterIndex: number;
  battingOrderIds: number[];
  bowlingPoolIds: number[];
  battingRows: Record<number, BatterLiveRow>;
  bowlingRows: Record<number, BowlerLiveRow>;
  partnerships: PartnershipRow[];
  fow: FowRow[];
  overSummaries: { over: number; runs: number; wickets: number; bowlerName: string; balls: string[] }[];
  freeHitActive: boolean;
  sequenceNumber: number;
  isSuperOver: boolean;
}

export interface MatchEngineState {
  rngState: number;
  seed: number;
  oversLimit: number;
  maxOversPerBowler: number;
  pitchType: PitchType;
  weather: WeatherCondition;
  boundarySizeMeters: number;
  homeTeamId: number;
  awayTeamId: number;
  battingFirstTeamId: number;
  bowlingFirstTeamId: number;
  awaitingDecision: boolean; // Pause after each over for captaincy controls
  awaitingNextInnings: boolean;
  awaitingSuperOver: boolean;
  currentInningsNumber: number;
  innings: Record<number, InningsState>;
  strategy: SimStrategy;
  homeImpactUsed: boolean;
  awayImpactUsed: boolean;
  homeImpactPlayerId: number | null;
  awayImpactPlayerId: number | null;
  matchComplete: boolean;
  winnerTeamId: number | null;
  resultType: 'win' | 'tie' | 'super_over' | 'no_result' | null;
  marginText: string;
  superOverPlayed: boolean;
  rainReducedApplied: boolean;
  fatigue: Record<number, number>; // playerId -> 0..30 fatigue penalty
  lastWicketText: string;
}

export const FIELD_PRESETS: Record<Exclude<FieldSetting, 'Custom'>, FielderCoord[]> = {
  'Powerplay field': [
    { id: 1, label: 'WK', x: 50, y: 31 },
    { id: 2, label: '1st Slip', x: 43, y: 31 },
    { id: 3, label: 'Point', x: 28, y: 49 },
    { id: 4, label: 'Cover', x: 30, y: 63 },
    { id: 5, label: 'Mid-off', x: 42, y: 69 },
    { id: 6, label: 'Mid-on', x: 58, y: 69 },
    { id: 7, label: 'Mid-wkt', x: 70, y: 60 },
    { id: 8, label: 'Sq Leg', x: 71, y: 45 },
    { id: 9, label: 'Fine Leg', x: 64, y: 17 },
  ],
  Attacking: [
    { id: 1, label: 'WK', x: 50, y: 31 },
    { id: 2, label: '1st Slip', x: 44, y: 30 },
    { id: 3, label: 'Gully', x: 36, y: 34 },
    { id: 4, label: 'Silly Pt', x: 40, y: 46 },
    { id: 5, label: 'Cover', x: 31, y: 60 },
    { id: 6, label: 'Mid-off', x: 43, y: 68 },
    { id: 7, label: 'Mid-on', x: 57, y: 68 },
    { id: 8, label: 'Short Leg', x: 60, y: 46 },
    { id: 9, label: 'Deep Sq', x: 84, y: 42 },
  ],
  Balanced: [
    { id: 1, label: 'WK', x: 50, y: 31 },
    { id: 2, label: 'Point', x: 27, y: 49 },
    { id: 3, label: 'Deep Cov', x: 16, y: 67 },
    { id: 4, label: 'Mid-off', x: 42, y: 69 },
    { id: 5, label: 'Long-off', x: 35, y: 85 },
    { id: 6, label: 'Long-on', x: 65, y: 85 },
    { id: 7, label: 'Mid-wkt', x: 71, y: 60 },
    { id: 8, label: 'Deep Sq', x: 84, y: 45 },
    { id: 9, label: 'Third', x: 28, y: 18 },
  ],
  Defensive: [
    { id: 1, label: 'WK', x: 50, y: 31 },
    { id: 2, label: 'Third', x: 27, y: 16 },
    { id: 3, label: 'Deep Pt', x: 12, y: 48 },
    { id: 4, label: 'Deep Cov', x: 17, y: 71 },
    { id: 5, label: 'Long-off', x: 36, y: 86 },
    { id: 6, label: 'Long-on', x: 64, y: 86 },
    { id: 7, label: 'Cow Cnr', x: 82, y: 70 },
    { id: 8, label: 'Deep Sq', x: 86, y: 45 },
    { id: 9, label: 'Fine Leg', x: 68, y: 15 },
  ],
  'Death-over field': [
    { id: 1, label: 'WK', x: 50, y: 31 },
    { id: 2, label: 'Short 3rd', x: 37, y: 27 },
    { id: 3, label: 'Deep Pt', x: 12, y: 50 },
    { id: 4, label: 'Deep Cov', x: 16, y: 71 },
    { id: 5, label: 'Long-off', x: 37, y: 87 },
    { id: 6, label: 'Long-on', x: 63, y: 87 },
    { id: 7, label: 'Deep Mid', x: 82, y: 68 },
    { id: 8, label: 'Deep Sq', x: 85, y: 46 },
    { id: 9, label: 'Fine Leg', x: 65, y: 15 },
  ],
};

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completedOvers}.${rem}`;
}

export function isSpinnerRoleOrStyle(role: string, bowlingStyle: string): boolean {
  const combined = `${role} ${bowlingStyle}`.toLowerCase();
  return (
    combined.includes('spin') ||
    combined.includes('orthodox') ||
    combined.includes('chinaman') ||
    combined.includes('leg break') ||
    combined.includes('off break') ||
    combined.includes('googly')
  );
}

export function computeOverallRating(role: string, attrs: PlayerAttributes): number {
  const batScore =
    attrs.battingSkill * 0.25 +
    attrs.timing * 0.16 +
    attrs.powerHitting * 0.15 +
    attrs.strikeRotation * 0.1 +
    attrs.againstPace * 0.1 +
    attrs.againstSpin * 0.08 +
    attrs.deathOverBatting * 0.08 +
    attrs.pressureHandling * 0.08;

  const bowlScore =
    attrs.bowlingSkill * 0.25 +
    attrs.accuracy * 0.15 +
    attrs.variation * 0.12 +
    attrs.deathOverBowling * 0.12 +
    attrs.powerplayBowling * 0.1 +
    attrs.pace * 0.07 +
    attrs.swing * 0.06 +
    attrs.seam * 0.06 +
    attrs.spin * 0.07;

  const fieldBonus = (attrs.fielding + attrs.catching + attrs.fitness + attrs.matchTemperament) / 4;

  const r = role.toLowerCase();
  if (r.includes('all-rounder')) {
    return Math.round(batScore * 0.44 + bowlScore * 0.44 + fieldBonus * 0.12);
  }
  if (r.includes('bowler') || r.includes('pacer') || r.includes('spinner')) {
    return Math.round(bowlScore * 0.72 + batScore * 0.14 + fieldBonus * 0.14);
  }
  return Math.round(batScore * 0.74 + fieldBonus * 0.18 + bowlScore * 0.08);
}
