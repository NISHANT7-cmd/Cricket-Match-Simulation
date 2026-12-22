import { authFetch } from './firebase.ts';
import type { MatchEngineState, PlayerAttributes, SimPlayer } from '../shared/cricketTypes.ts';

export interface SeasonRules {
  pointsForWin: number;
  pointsForLoss: number;
  pointsForNoResult: number;
  tieBreaker: 'super_over' | 'shared_points';
  impactPlayerEnabled: boolean;
  maxOverseasInXI: number;
  maxOversPerBowler: number;
  oversPerInnings: number;
}

export interface Season {
  id: number;
  name: string;
  year: number;
  format: string;
  oversPerInnings: number;
  status: string;
  championTeamId: number | null;
  runnerUpTeamId: number | null;
  orangeCapPlayerId: number | null;
  purpleCapPlayerId: number | null;
  mvpPlayerId: number | null;
  rulesJson: SeasonRules;
  createdAt?: string;
}

export interface Team {
  id: number;
  shortCode: string;
  name: string;
  city: string;
  homeVenue: string;
  primaryColor: string;
  secondaryColor: string;
  headCoach: string;
  captainPlayerId: number | null;
  titlesWon: number;
  championshipYears: string;
  logoKey: string;
}

export interface Player {
  id: number;
  name: string;
  photoUrl: string;
  nationality: string;
  age: number;
  role: string;
  battingStyle: string;
  bowlingStyle: string;
  jerseyNumber: number;
  isOverseas: boolean;
  basePrice: number;
  auctionPrice: number;
  rating: number;
  attributesJson: PlayerAttributes;
  careerNote: string;
}

export interface StandingRow {
  id: number;
  seasonId: number;
  teamId: number;
  position: number;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  nrr: number;
  runsFor: number;
  oversForBalls: number;
  runsAgainst: number;
  oversAgainstBalls: number;
  formJson: string[];
  qualified: boolean;
  team?: Team;
}

export interface TeamSeasonStat {
  id: number;
  seasonId: number;
  teamId: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
  noResults: number;
  points: number;
  runsFor: number;
  ballsFacedFor: number;
  runsAgainst: number;
  ballsBowledAgainst: number;
  netRunRate: number;
  highestScore: number;
  lowestScore: number;
  totalWicketsTaken: number;
  homeWins: number;
  homeLosses: number;
  awayWins: number;
  awayLosses: number;
  powerplayRunsFor: number;
  middleRunsFor: number;
  deathRunsFor: number;
  recentFormJson: string[];
}

export interface MatchSummary {
  id: number;
  seasonId: number;
  matchNumber: number;
  stage: string;
  homeTeamId: number;
  awayTeamId: number;
  venue: string;
  scheduledDate: string;
  pitchType: string;
  weather: string;
  boundarySizeMeters: number;
  oversLimit: number;
  seed: number;
  tossWinnerTeamId: number | null;
  tossDecision: string | null;
  status: string;
  currentInningsNumber: number;
  resultSummary: string | null;
  winnerTeamId: number | null;
  marginText: string | null;
  playerOfMatchId: number | null;
  playerOfMatchName?: string | null;
  superOverPlayed: boolean;
  liveStateJson?: MatchEngineState | null;
}

export interface PlayoffRow {
  id: number;
  seasonId: number;
  round: string;
  matchId: number | null;
  teamAId: number | null;
  teamBId: number | null;
  winnerTeamId: number | null;
  loserTeamId: number | null;
  status: string;
}

export interface LeaderboardRow {
  id: number;
  seasonId: number;
  teamId: number;
  playerId: number;
  matches: number;
  inningsBatted: number;
  runs: number;
  ballsFaced: number;
  highestScore: number;
  highestNotOut: boolean;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  notOuts: number;
  ducks: number;
  inningsBowled: number;
  legalBallsBowled: number;
  runsConceded: number;
  wickets: number;
  maidens: number;
  dotBalls: number;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  fourWicketHauls: number;
  fiveWicketHauls: number;
  catches: number;
  runOuts: number;
  stumpings: number;
  potmAwards: number;
  mvpPoints: number;
  playerName: string;
  playerRole: string;
  isOverseas: boolean;
  nationality: string;
  teamShortCode: string;
  teamColor: string;
  isSpinner: boolean;
}

export interface SquadEntry {
  id: number;
  seasonId: number;
  teamId: number;
  playerId: number;
  roleTag: string;
  purchasePrice: number;
  isCaptain: boolean;
  isViceCaptain: boolean;
  isWicketkeeper: boolean;
  player: Player;
}

export interface PlayingXiRecord {
  id: number;
  seasonId: number;
  teamId: number;
  matchId: number | null;
  playerIdsJson: number[];
  impactPlayerId: number | null;
  captainId: number | null;
  viceCaptainId: number | null;
  wicketkeeperId: number | null;
  primaryBowlerIdsJson: number[];
}

export interface SeasonSnapshot {
  season: Season;
  teams: Team[];
  standings: StandingRow[];
  teamStats: TeamSeasonStat[];
  matches: MatchSummary[];
  playoffs: PlayoffRow[];
  leaderboards: LeaderboardRow[];
  squads: SquadEntry[];
  playingXis: PlayingXiRecord[];
}

export interface MatchDetailPayload {
  match: MatchSummary;
  homeTeam: Team;
  awayTeam: Team;
  innings: {
    id: number;
    inningsNumber: number;
    battingTeamId: number;
    bowlingTeamId: number;
    runs: number;
    wickets: number;
    legalBalls: number;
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
  }[];
  deliveries: {
    id: number;
    inningsNumber: number;
    overNumber: number;
    ballInOver: number;
    sequenceNumber: number;
    runsBat: number;
    runsExtras: number;
    totalRuns: number;
    extraType: string | null;
    isLegal: boolean;
    isWicket: boolean;
    dismissalType: string | null;
    deliveryType: string;
    battingIntent: string;
    bowlingApproach: string;
    fieldSetting: string;
    commentary: string;
    scoreAfter: number;
    wicketsAfter: number;
  }[];
  battingScorecards: {
    id: number;
    inningsNumber: number;
    teamId: number;
    playerId: number;
    playerName: string;
    playerRole: string;
    battingOrder: number;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    dotBalls: number;
    isOut: boolean;
    dismissalText: string;
  }[];
  bowlingScorecards: {
    id: number;
    inningsNumber: number;
    teamId: number;
    playerId: number;
    playerName: string;
    bowlingStyle: string;
    legalBalls: number;
    maidens: number;
    runs: number;
    wickets: number;
    wides: number;
    noBalls: number;
    dotBalls: number;
    foursConceded: number;
    sixesConceded: number;
  }[];
  partnerships: {
    id: number;
    inningsNumber: number;
    wicketNumber: number;
    batter1Id: number;
    batter2Id: number;
    runs: number;
    balls: number;
    batter1Runs: number;
    batter2Runs: number;
    isUnbroken: boolean;
  }[];
  fallOfWickets: {
    id: number;
    inningsNumber: number;
    wicketNumber: number;
    scoreAtFall: number;
    legalBallsAtFall: number;
    dismissedPlayerId: number;
    playerName: string;
    dismissalText: string;
  }[];
  homeXi: SimPlayer[];
  awayXi: SimPlayer[];
  homeImpactPlayer: SimPlayer | null;
  awayImpactPlayer: SimPlayer | null;
}

export async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(url, init);
  const raw = await res.text().catch(() => '');
  let data: Record<string, unknown> = {};
  if (raw) {
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    if (typeof data.error === 'string' && data.error.trim()) {
      throw new Error(data.error);
    }
    const snippet = raw.replace(/\s+/g, ' ').trim().slice(0, 180);
    throw new Error(snippet ? `Request failed (${res.status}): ${snippet}` : `Request failed (${res.status})`);
  }
  return data as T;
}
