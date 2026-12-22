import type {
  BatterLiveRow,
  BattingIntent,
  BattingPlan,
  BowlerLiveRow,
  BowlingApproach,
  DeliveryEvent,
  FieldSetting,
  InningsState,
  MatchEngineState,
  PitchType,
  SimPlayer,
  SimStrategy,
  WeatherCondition,
} from './cricketTypes.ts';
import { formatOvers, isSpinnerRoleOrStyle } from './cricketTypes.ts';

// Deterministic Mulberry32 PRNG for reproducible seeded match simulation
export function createSeededRng(state: number): { next: () => number; getState: () => number } {
  let s = state >>> 0;
  return {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    getState() {
      return s >>> 0;
    },
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pick<T>(arr: T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)]!;
}

function initBatterRow(player: SimPlayer, order: number): BatterLiveRow {
  return {
    playerId: player.id,
    name: player.name,
    battingOrder: order,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    dotBalls: 0,
    isOut: false,
    dismissalText: 'not out',
    dismissalType: null,
    bowlerId: null,
    fielderId: null,
  };
}

function initBowlerRow(player: SimPlayer): BowlerLiveRow {
  return {
    playerId: player.id,
    name: player.name,
    legalBalls: 0,
    maidens: 0,
    runs: 0,
    wickets: 0,
    wides: 0,
    noBalls: 0,
    dotBalls: 0,
    foursConceded: 0,
    sixesConceded: 0,
    currentOverRuns: 0,
    currentOverLegalBalls: 0,
  };
}

export function createInningsState(params: {
  inningsNumber: number;
  battingTeamId: number;
  bowlingTeamId: number;
  battingXI: SimPlayer[];
  bowlingXI: SimPlayer[];
  bowlingPoolIds: number[];
  maxBalls: number;
  targetRuns: number | null;
  isSuperOver?: boolean;
}): InningsState {
  const { battingXI, bowlingXI } = params;
  const opener1 = battingXI[0]!;
  const opener2 = battingXI[1]!;

  const battingRows: Record<number, BatterLiveRow> = {};
  battingXI.forEach((p, idx) => {
    battingRows[p.id] = initBatterRow(p, idx + 1);
  });

  const bowlingRows: Record<number, BowlerLiveRow> = {};
  bowlingXI.forEach((p) => {
    bowlingRows[p.id] = initBowlerRow(p);
  });

  const pool =
    params.bowlingPoolIds.length >= 5
      ? params.bowlingPoolIds
      : [...bowlingXI]
          .sort((a, b) => b.attributes.bowlingSkill - a.attributes.bowlingSkill)
          .slice(0, 6)
          .map((p) => p.id);

  return {
    inningsNumber: params.inningsNumber,
    battingTeamId: params.battingTeamId,
    bowlingTeamId: params.bowlingTeamId,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    maxBalls: params.maxBalls,
    extrasTotal: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    penaltyRuns: 0,
    powerplayRuns: 0,
    powerplayWickets: 0,
    middleRuns: 0,
    middleWickets: 0,
    deathRuns: 0,
    deathWickets: 0,
    targetRuns: params.targetRuns,
    isCompleted: false,
    strikerId: opener1.id,
    nonStrikerId: opener2.id,
    currentBowlerId: pool[0] ?? bowlingXI[0]!.id,
    previousBowlerId: null,
    nextBatterIndex: 2,
    battingOrderIds: battingXI.map((p) => p.id),
    bowlingPoolIds: pool,
    battingRows,
    bowlingRows,
    partnerships: [
      {
        wicketNumber: 1,
        batter1Id: opener1.id,
        batter1Name: opener1.name,
        batter2Id: opener2.id,
        batter2Name: opener2.name,
        runs: 0,
        balls: 0,
        batter1Runs: 0,
        batter2Runs: 0,
        isUnbroken: true,
      },
    ],
    fow: [],
    overSummaries: [],
    freeHitActive: false,
    sequenceNumber: 0,
    isSuperOver: params.isSuperOver ?? false,
  };
}

export function createInitialMatchState(params: {
  seed: number;
  oversLimit: number;
  maxOversPerBowler: number;
  pitchType: PitchType;
  weather: WeatherCondition;
  boundarySizeMeters: number;
  homeTeamId: number;
  awayTeamId: number;
  tossWinnerTeamId: number;
  tossDecision: 'bat' | 'bowl';
  homeXI: SimPlayer[];
  awayXI: SimPlayer[];
  homeBowlingPoolIds: number[];
  awayBowlingPoolIds: number[];
  homeImpactPlayerId: number | null;
  awayImpactPlayerId: number | null;
}): MatchEngineState {
  const battingFirstTeamId =
    params.tossDecision === 'bat'
      ? params.tossWinnerTeamId
      : params.tossWinnerTeamId === params.homeTeamId
        ? params.awayTeamId
        : params.homeTeamId;
  const bowlingFirstTeamId =
    battingFirstTeamId === params.homeTeamId ? params.awayTeamId : params.homeTeamId;

  const battingXI = battingFirstTeamId === params.homeTeamId ? params.homeXI : params.awayXI;
  const bowlingXI = bowlingFirstTeamId === params.homeTeamId ? params.homeXI : params.awayXI;
  const bowlingPoolIds =
    bowlingFirstTeamId === params.homeTeamId
      ? params.homeBowlingPoolIds
      : params.awayBowlingPoolIds;

  const rainReduced = params.weather === 'Rain interruptions' && params.oversLimit > 12;
  const effectiveOvers = rainReduced ? Math.max(10, params.oversLimit - 2) : params.oversLimit;
  const effectiveMaxBowler = Math.min(params.maxOversPerBowler, Math.ceil(effectiveOvers / 5));

  const innings1 = createInningsState({
    inningsNumber: 1,
    battingTeamId: battingFirstTeamId,
    bowlingTeamId: bowlingFirstTeamId,
    battingXI,
    bowlingXI,
    bowlingPoolIds,
    maxBalls: effectiveOvers * 6,
    targetRuns: null,
  });

  return {
    rngState: params.seed >>> 0,
    seed: params.seed >>> 0,
    oversLimit: effectiveOvers,
    maxOversPerBowler: effectiveMaxBowler,
    pitchType: params.pitchType,
    weather: params.weather,
    boundarySizeMeters: params.boundarySizeMeters,
    homeTeamId: params.homeTeamId,
    awayTeamId: params.awayTeamId,
    battingFirstTeamId,
    bowlingFirstTeamId,
    awaitingDecision: false,
    awaitingNextInnings: false,
    awaitingSuperOver: false,
    currentInningsNumber: 1,
    innings: { 1: innings1 },
    strategy: {
      battingIntent: 'Balanced',
      battingPlan: 'Normal',
      bowlingApproach: 'Balanced',
      fieldSetting: 'Powerplay field',
      nextBowlerId: innings1.currentBowlerId,
    },
    homeImpactUsed: false,
    awayImpactUsed: false,
    homeImpactPlayerId: params.homeImpactPlayerId,
    awayImpactPlayerId: params.awayImpactPlayerId,
    matchComplete: false,
    winnerTeamId: null,
    resultType: null,
    marginText: '',
    superOverPlayed: false,
    rainReducedApplied: rainReduced,
    fatigue: {},
    lastWicketText: '',
  };
}

export function getEligibleBowlers(
  state: MatchEngineState,
  innings: InningsState,
  bowlingPlayers: SimPlayer[],
): SimPlayer[] {
  const maxBalls = innings.isSuperOver ? 6 : state.maxOversPerBowler * 6;
  const overInProgress = innings.legalBalls % 6 !== 0;

  if (overInProgress && innings.currentBowlerId) {
    const active = bowlingPlayers.find((p) => p.id === innings.currentBowlerId);
    return active ? [active] : [];
  }

  return bowlingPlayers.filter((p) => {
    const row = innings.bowlingRows[p.id];
    const bowled = row ? row.legalBalls : 0;
    if (bowled >= maxBalls) return false;
    if (!innings.isSuperOver && innings.previousBowlerId === p.id) return false;
    return true;
  });
}

export function chooseDefaultNextBowler(
  state: MatchEngineState,
  innings: InningsState,
  bowlingPlayers: SimPlayer[],
): number {
  const eligible = getEligibleBowlers(state, innings, bowlingPlayers);
  if (eligible.length === 0) {
    // Safety fallback if custom tiny overs
    return bowlingPlayers.find((p) => p.id !== innings.previousBowlerId)?.id ?? bowlingPlayers[0]!.id;
  }

  const currentOver = Math.floor(innings.legalBalls / 6);
  const phase =
    currentOver < 6 ? 'pp' : currentOver >= state.oversLimit - 4 ? 'death' : 'middle';

  const scored = eligible.map((p) => {
    const isInPool = innings.bowlingPoolIds.includes(p.id);
    const isSpin = isSpinnerRoleOrStyle(p.role, p.bowlingStyle);
    const bowledOvers = (innings.bowlingRows[p.id]?.legalBalls ?? 0) / 6;
    const remOvers = state.maxOversPerBowler - bowledOvers;
    let score = p.attributes.bowlingSkill + (isInPool ? 24 : 0) + remOvers * 3;
    if (phase === 'pp') {
      score += p.attributes.powerplayBowling * 0.4 + (isSpin ? -8 : 8);
    } else if (phase === 'death') {
      score += p.attributes.deathOverBowling * 0.5 + (isSpin ? -10 : 10);
    } else {
      score += p.attributes.variation * 0.35 + (isSpin ? 9 : 0);
      if (state.pitchType === 'Spin-friendly pitch' || state.pitchType === 'Dry pitch') {
        score += isSpin ? 14 : 0;
      }
    }
    return { id: p.id, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]!.id;
}

export function suggestAutoIntent(state: MatchEngineState, innings: InningsState): BattingIntent {
  const currentOver = Math.floor(innings.legalBalls / 6);
  const wickets = innings.wickets;
  if (innings.targetRuns !== null) {
    const ballsLeft = Math.max(1, innings.maxBalls - innings.legalBalls);
    const runsNeeded = innings.targetRuns - innings.runs;
    const rrr = (runsNeeded / ballsLeft) * 6;
    if (rrr > 12 || (ballsLeft <= 18 && wickets <= 6)) return 'Very Aggressive';
    if (rrr > 9.2) return 'Aggressive';
    if (rrr < 6.2 && wickets >= 4) return 'Defensive';
    return 'Balanced';
  }
  if (currentOver < 6 && wickets <= 2) return 'Aggressive';
  if (wickets >= 5 && currentOver < state.oversLimit - 4) return 'Defensive';
  if (currentOver >= state.oversLimit - 4) {
    return wickets <= 6 ? 'Very Aggressive' : 'Aggressive';
  }
  return 'Balanced';
}

function getPitchModifiers(pitch: PitchType, isSpin: boolean, isInnings2: boolean, weather: WeatherCondition) {
  let batMod = 0;
  let wicketMod = 0;
  let paceMod = 0;
  let spinMod = 0;

  switch (pitch) {
    case 'Flat batting pitch':
      batMod += 0.16;
      wicketMod -= 0.011;
      break;
    case 'Green pitch':
      paceMod += 0.14;
      wicketMod += isSpin ? -0.004 : 0.014;
      batMod -= isSpin ? 0 : 0.08;
      break;
    case 'Dry pitch':
      spinMod += 0.13;
      wicketMod += isSpin ? 0.012 : 0;
      batMod -= 0.05;
      break;
    case 'Spin-friendly pitch':
      spinMod += 0.18;
      wicketMod += isSpin ? 0.016 : -0.003;
      batMod -= isSpin ? 0.09 : 0.02;
      break;
    case 'Slow pitch':
      batMod -= 0.11;
      wicketMod += 0.005;
      break;
    case 'Balanced pitch':
    default:
      break;
  }

  if (weather === 'Cloudy' || weather === 'Humid') {
    if (!isSpin) {
      paceMod += 0.08;
      wicketMod += 0.005;
    }
  }
  if (weather === 'Dew conditions' && isInnings2) {
    batMod += 0.1;
    wicketMod -= 0.009;
    if (isSpin) spinMod -= 0.1;
  }

  return { batMod, wicketMod, paceMod, spinMod };
}

function intentModifiers(intent: BattingIntent, plan: BattingPlan, isSpin: boolean) {
  let agg = 0;
  let risk = 0;
  switch (intent) {
    case 'Very Defensive':
      agg = -0.3;
      risk = -0.024;
      break;
    case 'Defensive':
      agg = -0.15;
      risk = -0.014;
      break;
    case 'Balanced':
      agg = 0;
      risk = 0;
      break;
    case 'Aggressive':
      agg = 0.22;
      risk = 0.017;
      break;
    case 'Very Aggressive':
      agg = 0.4;
      risk = 0.036;
      break;
  }

  if (plan === 'Rotate strike') {
    agg -= 0.04;
    risk -= 0.009;
  } else if (plan === 'Attack spin' && isSpin) {
    agg += 0.16;
    risk += 0.011;
  } else if (plan === 'Attack pace' && !isSpin) {
    agg += 0.16;
    risk += 0.012;
  } else if (plan === 'Preserve wickets') {
    agg -= 0.18;
    risk -= 0.019;
  } else if (plan === 'Death-over acceleration') {
    agg += 0.28;
    risk += 0.022;
  }

  return { agg, risk };
}

function bowlingApproachMods(approach: BowlingApproach, fieldSetting: FieldSetting) {
  let wicketMod = 0;
  let econMod = 0; // positive = more runs conceded
  switch (approach) {
    case 'Attacking':
      wicketMod += 0.015;
      econMod += 0.1;
      break;
    case 'Defensive':
      wicketMod -= 0.01;
      econMod -= 0.11;
      break;
    case 'Yorkers & Death':
      wicketMod += 0.008;
      econMod -= 0.13;
      break;
    case 'Hard Length':
      wicketMod += 0.009;
      econMod -= 0.05;
      break;
    case 'Full & Swing':
      wicketMod += 0.014;
      econMod += 0.06;
      break;
    case 'Slow & Flighted':
      wicketMod += 0.016;
      econMod += 0.09;
      break;
    case 'Balanced':
    default:
      break;
  }

  if (fieldSetting === 'Attacking') {
    wicketMod += 0.008;
    econMod += 0.08;
  } else if (fieldSetting === 'Defensive' || fieldSetting === 'Death-over field') {
    wicketMod -= 0.007;
    econMod -= 0.08;
  } else if (fieldSetting === 'Powerplay field') {
    econMod += 0.05;
  }

  return { wicketMod, econMod };
}

function pickDeliveryType(bowler: SimPlayer, approach: BowlingApproach, rand: () => number): string {
  const isSpin = isSpinnerRoleOrStyle(bowler.role, bowler.bowlingStyle);
  if (isSpin) {
    if (approach === 'Slow & Flighted') return pick(['Flighted off-break', 'Tossed-up leg-break', 'Carrom ball', 'Googly'], rand);
    return pick(['Good length turner', 'Googly', 'Arm ball', 'Flat dart', 'Flighted delivery', 'Slider'], rand);
  }
  if (approach === 'Yorkers & Death') return pick(['Blockhole yorker', 'Wide yorker', 'Slower bouncer', 'Off-cutter', 'Full-toss attempt'], rand);
  if (approach === 'Hard Length') return pick(['Hard-length seam', 'Short-of-length', 'Back-of-a-length', 'Sharp bouncer'], rand);
  if (approach === 'Full & Swing') return pick(['Outswinger', 'Inswinging yorker', 'Full length', 'Late nip-backer'], rand);
  return pick(['Good length', 'Back of a length', 'Outswinger', 'Inswinger', 'Slower cutter', 'Yorker', 'Bouncer'], rand);
}

function buildCommentary(params: {
  bowler: SimPlayer;
  striker: SimPlayer;
  fielder?: SimPlayer;
  deliveryType: string;
  runsBat: number;
  extraType: DeliveryEvent['extraType'];
  isWicket: boolean;
  dismissalType: string | null;
  overLabel: string;
  rand: () => number;
}): string {
  const { bowler, striker, fielder, deliveryType, runsBat, extraType, isWicket, dismissalType, overLabel, rand } = params;
  const prefix = `${overLabel} ${bowler.name} to ${striker.name}`;

  if (extraType === 'wide') {
    return `${prefix}, WIDE! ${deliveryType} drifts down the leg line, umpire stretches arms wide.`;
  }
  if (extraType === 'noball') {
    return `${prefix}, NO BALL! Overstepped the popping crease. Free hit coming up!${runsBat > 0 ? ` Bat gets ${runsBat} off it too.` : ''}`;
  }
  if (extraType === 'bye') {
    return `${prefix}, ${runsBat} bye${runsBat === 1 ? '' : 's'}. Beat the bat and keeper, batters steal quick ground.`;
  }
  if (extraType === 'legbye') {
    return `${prefix}, ${runsBat} leg bye${runsBat === 1 ? '' : 's'}. Deflects off the pad into the gap.`;
  }
  if (isWicket) {
    switch (dismissalType) {
      case 'Bowled':
        return `${prefix}, OUT! BOWLED! ${deliveryType} sneaks past the bat and rearranges the timber!`;
      case 'LBW':
        return `${prefix}, OUT! LBW! Struck plumb in front by the ${deliveryType}, finger goes straight up.`;
      case 'Caught and bowled':
        return `${prefix}, OUT! CAUGHT & BOWLED! Hard hit straight back, sharp reflex catch by ${bowler.name}!`;
      case 'Stumped':
        return `${prefix}, OUT! STUMPED! Beaten in the flight, ${fielder?.name ?? 'the keeper'} whips the bails off in a flash.`;
      case 'Run out':
        return `${prefix}, OUT! RUN OUT! Direct hit territory from ${fielder?.name ?? 'the infield'}, batter caught short of the crease.`;
      case 'Hit wicket':
        return `${prefix}, OUT! HIT WICKET! Deep inside the crease and brushes the stumps on the follow-through.`;
      default:
        return `${prefix}, OUT! CAUGHT! ${deliveryType} induces the mistimed stroke, safe hands from ${fielder?.name ?? 'the fielder'}!`;
    }
  }
  if (runsBat === 0) {
    return `${prefix}, no run. ${pick([
      `${deliveryType} pushed straight back to the bowler.`,
      `Tidy ${deliveryType}, defended crisply with a straight bat.`,
      `Beaten outside off! Lovely shape on the ${deliveryType}.`,
      `Tucked firmly to mid-wicket, no single on offer.`,
    ], rand)}`;
  }
  if (runsBat === 1) {
    return `${prefix}, 1 run. ${pick([
      `Worked gently off the pads into the leg side.`,
      `Tapped into cover for a crisp single to rotate strike.`,
      `Steered down to third man, easy one.`,
    ], rand)}`;
  }
  if (runsBat === 2) {
    return `${prefix}, 2 runs. Driven neatly through the gap and they rush back for the second.`;
  }
  if (runsBat === 3) {
    return `${prefix}, 3 runs. Timed brilliantly into deep outfield, great chase saves the boundary.`;
  }
  if (runsBat === 4) {
    return `${prefix}, FOUR! ${pick([
      `Crunched through extra cover! Races away across the turf.`,
      `Short and punished — pulled firmly past mid-wicket to the rope.`,
      `Classy timing off the ${deliveryType}, threaded the gap for four.`,
      `Driven down the ground past the bowler for a crisp boundary.`,
    ], rand)}`;
  }
  if (runsBat === 5) {
    return `${prefix}, 5 runs! Driven into the deep plus an overthrow that speeds across the outfield!`;
  }
  return `${prefix}, SIX! ${pick([
    `Clean strike! Launched high and handsome over long-on!`,
    `Picked the length early and deposited into the second tier!`,
    `Massive blow off the ${deliveryType}, clears the ropes comfortably!`,
    `Slog-swept with authority deep over square leg for six!`,
  ], rand)}`;
}

export function simulateNextDelivery(params: {
  state: MatchEngineState;
  battingPlayers: SimPlayer[];
  bowlingPlayers: SimPlayer[];
  overrideStrategy?: Partial<SimStrategy>;
}): { state: MatchEngineState; delivery: DeliveryEvent } {
  const { battingPlayers, bowlingPlayers } = params;
  const state = structuredClone(params.state) as MatchEngineState;
  if (params.overrideStrategy) {
    state.strategy = { ...state.strategy, ...params.overrideStrategy };
  }

  const innings = state.innings[state.currentInningsNumber];
  if (!innings || innings.isCompleted || state.matchComplete) {
    throw new Error('Current innings or match is already completed.');
  }

  // Ensure bowler selected
  if (!innings.currentBowlerId) {
    innings.currentBowlerId = state.strategy.nextBowlerId ?? chooseDefaultNextBowler(state, innings, bowlingPlayers);
  } else if (innings.legalBalls % 6 === 0 && state.strategy.nextBowlerId) {
    const eligible = getEligibleBowlers(state, innings, bowlingPlayers);
    if (eligible.some((p) => p.id === state.strategy.nextBowlerId)) {
      innings.currentBowlerId = state.strategy.nextBowlerId;
    }
  }

  const playerMap = new Map<number, SimPlayer>();
  battingPlayers.forEach((p) => playerMap.set(p.id, p));
  bowlingPlayers.forEach((p) => playerMap.set(p.id, p));

  const striker = playerMap.get(innings.strikerId)!;
  const nonStriker = playerMap.get(innings.nonStrikerId)!;
  const bowler = playerMap.get(innings.currentBowlerId)!;

  if (!innings.battingRows[striker.id]) {
    innings.battingRows[striker.id] = initBatterRow(striker, Object.keys(innings.battingRows).length + 1);
  }
  if (!innings.bowlingRows[bowler.id]) {
    innings.bowlingRows[bowler.id] = initBowlerRow(bowler);
  }

  const batRow = innings.battingRows[striker.id]!;
  const bowlRow = innings.bowlingRows[bowler.id]!;

  const rng = createSeededRng(state.rngState);
  const rand = rng.next;

  const isSpin = isSpinnerRoleOrStyle(bowler.role, bowler.bowlingStyle);
  const currentOverIndex = Math.floor(innings.legalBalls / 6);
  const isPowerplay = !innings.isSuperOver && currentOverIndex < 6;
  const isDeath = !innings.isSuperOver && currentOverIndex >= state.oversLimit - 4;
  const isMiddle = !isPowerplay && !isDeath;

  // Compute context-aware matchup ratings
  const strikerFatigue = (state.fatigue[striker.id] ?? 0) * 0.25;
  const bowlerFatigue = (state.fatigue[bowler.id] ?? 0) * 0.35;

  const pitchMods = getPitchModifiers(state.pitchType, isSpin, state.currentInningsNumber === 2, state.weather);
  const intentMods = intentModifiers(state.strategy.battingIntent, state.strategy.battingPlan, isSpin);
  const bowlMods = bowlingApproachMods(state.strategy.bowlingApproach, state.strategy.fieldSetting);

  const batSkill =
    (striker.attributes.battingSkill * 0.35 +
      striker.attributes.timing * 0.2 +
      (isSpin ? striker.attributes.againstSpin : striker.attributes.againstPace) * 0.25 +
      (isDeath ? striker.attributes.deathOverBatting : striker.attributes.strikeRotation) * 0.2) -
    strikerFatigue;

  const bowlSkill =
    (bowler.attributes.bowlingSkill * 0.38 +
      bowler.attributes.accuracy * 0.2 +
      bowler.attributes.variation * 0.14 +
      (isPowerplay
        ? bowler.attributes.powerplayBowling
        : isDeath
          ? bowler.attributes.deathOverBowling
          : isSpin
            ? bowler.attributes.spin
            : bowler.attributes.seam) *
        0.28) -
    bowlerFatigue;

  const skillDiff = (batSkill - bowlSkill) / 100; // typically -0.45 to +0.45
  const boundaryFactor = clamp((70 - state.boundarySizeMeters) / 40, -0.15, 0.25);

  // Extras probabilities (realistic T20 frequency ~4-6%)
  const accuracyNorm = clamp(bowler.attributes.accuracy / 100, 0.3, 0.98);
  const wideProb = clamp(0.052 - accuracyNorm * 0.025 + (isDeath ? 0.01 : 0), 0.015, 0.075);
  const noBallProb = clamp(0.012 - accuracyNorm * 0.006, 0.003, 0.018);

  const overLabel = `${currentOverIndex}.${(innings.legalBalls % 6) + 1}`;
  const deliveryType = pickDeliveryType(bowler, state.strategy.bowlingApproach, rand);

  // Base probabilities
  const extraRoll = rand();
  let runsBat = 0;
  let runsExtras = 0;
  let extraType: DeliveryEvent['extraType'] = null;
  let isLegal = true;
  let isWicket = false;
  let dismissalType: string | null = null;
  let dismissedPlayerId: number | null = null;
  let fielder: SimPlayer | undefined;

  if (extraRoll < wideProb) {
    extraType = 'wide';
    runsExtras = 1;
    isLegal = false;
    // Occasional extra wide runs
    if (rand() < 0.06) runsExtras = 2;
  } else if (extraRoll < wideProb + noBallProb) {
    extraType = 'noball';
    runsExtras = 1;
    isLegal = false;
    // Free-hit awarded next ball
    innings.freeHitActive = true;
    const nbBatRoll = rand();
    if (nbBatRoll < 0.35) runsBat = 0;
    else if (nbBatRoll < 0.62) runsBat = 1;
    else if (nbBatRoll < 0.72) runsBat = 2;
    else if (nbBatRoll < 0.88) runsBat = 4;
    else runsBat = 6;
  } else {
    // Legal delivery!
    isLegal = true;
    const byeRoll = rand();
    if (byeRoll < 0.018) {
      extraType = rand() < 0.72 ? 'legbye' : 'bye';
      runsExtras = rand() < 0.82 ? 1 : rand() < 0.94 ? 2 : 4;
    } else {
      // Calculate wicket probability for a T20 ball (~0.048 average -> ~5.8 wickets per 20 overs)
      const phaseWicketBase = isPowerplay ? 0.042 : isDeath ? 0.068 : 0.044;
      const pressureBoost =
        innings.targetRuns !== null
          ? clamp(((innings.targetRuns - innings.runs) / Math.max(1, innings.maxBalls - innings.legalBalls)) * 6 - 9, 0, 6) * 0.004
          : 0;
      const settledPenalty = batRow.balls < 5 ? 0.012 : batRow.balls > 20 ? -0.009 : 0;

      const wicketProb = clamp(
        phaseWicketBase -
          skillDiff * 0.045 +
          intentMods.risk +
          pitchMods.wicketMod +
          bowlMods.wicketMod +
          pressureBoost +
          settledPenalty -
          (striker.attributes.pressureHandling - 70) * 0.0003,
        0.014,
        0.16,
      );

      const outcomeRoll = rand();
      const canLoseStandardWicket = !innings.freeHitActive;

      if (canLoseStandardWicket && outcomeRoll < wicketProb) {
        isWicket = true;
        dismissedPlayerId = striker.id;
        const dRoll = rand();
        const fieldingPool = bowlingPlayers.filter((p) => p.id !== bowler.id);
        fielder = fieldingPool.length ? pick(fieldingPool, rand) : bowler;

        if (dRoll < 0.56) dismissalType = 'Caught';
        else if (dRoll < 0.72) dismissalType = 'Bowled';
        else if (dRoll < 0.83) dismissalType = 'LBW';
        else if (dRoll < 0.89 && isSpin) dismissalType = 'Stumped';
        else if (dRoll < 0.94) dismissalType = 'Run out';
        else if (dRoll < 0.985) dismissalType = 'Caught and bowled';
        else dismissalType = 'Hit wicket';
      } else if (!canLoseStandardWicket && outcomeRoll < 0.007) {
        // Only run-out can happen on a free hit
        isWicket = true;
        dismissalType = 'Run out';
        dismissedPlayerId = rand() < 0.5 ? striker.id : nonStriker.id;
        const fieldingPool = bowlingPlayers.filter((p) => p.id !== bowler.id);
        fielder = fieldingPool.length ? pick(fieldingPool, rand) : bowler;
      } else {
        // Realistic T20 scoring distribution tuned by intent, phase, power, timing & conditions
        const powerNorm = striker.attributes.powerHitting / 100;
        const timingNorm = striker.attributes.timing / 100;
        const rotNorm = striker.attributes.strikeRotation / 100;

        let pDot = 0.36;
        let p1 = 0.34;
        let p2 = 0.085;
        let p3 = 0.01;
        let p4 = 0.125;
        let p5 = 0.003;
        let p6 = 0.077;

        const batAdvantage =
          skillDiff * 0.45 +
          intentMods.agg +
          pitchMods.batMod +
          bowlMods.econMod +
          (isSpin ? -pitchMods.spinMod : -pitchMods.paceMod) +
          (isPowerplay ? 0.09 : isDeath ? 0.16 : -0.04) +
          boundaryFactor * 0.25;

        pDot = clamp(pDot - batAdvantage * 0.28 - (rotNorm - 0.72) * 0.12, 0.15, 0.58);
        p4 = clamp(p4 + batAdvantage * 0.14 + (timingNorm - 0.72) * 0.08, 0.04, 0.28);
        p6 = clamp(p6 + batAdvantage * 0.11 + (powerNorm - 0.72) * 0.12, 0.02, 0.24);
        p2 = clamp(p2 + (rotNorm - 0.65) * 0.05 + (state.boundarySizeMeters > 70 ? 0.02 : 0), 0.04, 0.16);
        p3 = clamp(p3 + (state.boundarySizeMeters > 71 ? 0.01 : -0.002), 0.004, 0.028);
        p1 = clamp(1 - (pDot + p2 + p3 + p4 + p5 + p6), 0.18, 0.48);

        const totalP = pDot + p1 + p2 + p3 + p4 + p5 + p6;
        const r = rand() * totalP;
        if (r < pDot) runsBat = 0;
        else if (r < pDot + p1) runsBat = 1;
        else if (r < pDot + p1 + p2) runsBat = 2;
        else if (r < pDot + p1 + p2 + p3) runsBat = 3;
        else if (r < pDot + p1 + p2 + p3 + p4) runsBat = 4;
        else if (r < pDot + p1 + p2 + p3 + p4 + p5) runsBat = 5;
        else runsBat = 6;
      }
    }
    innings.freeHitActive = false;
  }

  const totalRuns = runsBat + runsExtras;
  const ballInOver = isLegal ? (innings.legalBalls % 6) + 1 : innings.legalBalls % 6;

  // Update innings totals
  innings.runs += totalRuns;
  innings.sequenceNumber += 1;
  if (extraType === 'wide') {
    innings.wides += runsExtras;
    innings.extrasTotal += runsExtras;
    bowlRow.wides += 1;
  } else if (extraType === 'noball') {
    innings.noBalls += runsExtras;
    innings.extrasTotal += runsExtras;
    bowlRow.noBalls += 1;
  } else if (extraType === 'bye') {
    innings.byes += runsExtras;
    innings.extrasTotal += runsExtras;
  } else if (extraType === 'legbye') {
    innings.legByes += runsExtras;
    innings.extrasTotal += runsExtras;
  }

  // Batter scorecard accounting
  if (extraType !== 'wide') {
    batRow.balls += 1;
    if (runsBat === 0 && !isWicket && extraType !== 'bye' && extraType !== 'legbye') {
      batRow.dotBalls += 1;
    }
    batRow.runs += runsBat;
    if (runsBat === 4) batRow.fours += 1;
    if (runsBat === 6) batRow.sixes += 1;
  }

  // Bowler scorecard accounting (byes & leg byes do NOT count against bowler's runs conceded)
  const bowlerRunsThisBall =
    extraType === 'bye' || extraType === 'legbye' ? 0 : runsBat + (extraType === 'wide' || extraType === 'noball' ? runsExtras : 0);
  bowlRow.runs += bowlerRunsThisBall;
  bowlRow.currentOverRuns += bowlerRunsThisBall;
  if (runsBat === 4) bowlRow.foursConceded += 1;
  if (runsBat === 6) bowlRow.sixesConceded += 1;
  if (isLegal) {
    bowlRow.legalBalls += 1;
    bowlRow.currentOverLegalBalls += 1;
    if (bowlerRunsThisBall === 0) bowlRow.dotBalls += 1;
  }

  // Phase splits
  if (isPowerplay) {
    innings.powerplayRuns += totalRuns;
    if (isWicket) innings.powerplayWickets += 1;
  } else if (isMiddle) {
    innings.middleRuns += totalRuns;
    if (isWicket) innings.middleWickets += 1;
  } else {
    innings.deathRuns += totalRuns;
    if (isWicket) innings.deathWickets += 1;
  }

  // Legal ball advancement
  if (isLegal) {
    innings.legalBalls += 1;
  }

  // Fatigue accumulation (mild realistic wear)
  state.fatigue[striker.id] = clamp((state.fatigue[striker.id] ?? 0) + (runsBat >= 2 ? 0.6 : 0.2), 0, 28);
  state.fatigue[bowler.id] = clamp((state.fatigue[bowler.id] ?? 0) + (isSpin ? 0.28 : 0.55), 0, 28);

  // Partnership update
  const activePartnership = innings.partnerships[innings.partnerships.length - 1];
  if (activePartnership && activePartnership.isUnbroken) {
    activePartnership.runs += totalRuns;
    if (isLegal) activePartnership.balls += 1;
    if (activePartnership.batter1Id === striker.id) activePartnership.batter1Runs += runsBat;
    else if (activePartnership.batter2Id === striker.id) activePartnership.batter2Runs += runsBat;
  }

  // Over summary ball token
  let ballToken = String(runsBat);
  if (isWicket) ballToken = 'W';
  else if (extraType === 'wide') ballToken = runsExtras > 1 ? `${runsExtras}wd` : 'wd';
  else if (extraType === 'noball') ballToken = runsBat > 0 ? `${runsBat}nb` : 'nb';
  else if (extraType === 'bye') ballToken = `${runsExtras}b`;
  else if (extraType === 'legbye') ballToken = `${runsExtras}lb`;
  else if (runsBat === 0) ballToken = '•';

  let currentSummary = innings.overSummaries.find((s) => s.over === currentOverIndex + 1);
  if (!currentSummary) {
    currentSummary = { over: currentOverIndex + 1, runs: 0, wickets: 0, bowlerName: bowler.name, balls: [] };
    innings.overSummaries.push(currentSummary);
  }
  currentSummary.runs += totalRuns;
  if (isWicket) currentSummary.wickets += 1;
  currentSummary.balls.push(ballToken);

  // Build dismissal text & update wicket
  let dismissalText = 'not out';
  if (isWicket) {
    innings.wickets += 1;
    const outId = dismissedPlayerId ?? striker.id;
    const outRow = innings.battingRows[outId]!;
    outRow.isOut = true;
    outRow.dismissalType = dismissalType;
    if (dismissalType !== 'Run out' && dismissalType !== 'Hit wicket') {
      bowlRow.wickets += 1;
      outRow.bowlerId = bowler.id;
    }
    if (dismissalType === 'Caught' || dismissalType === 'Stumped' || dismissalType === 'Run out') {
      outRow.fielderId = fielder?.id ?? bowler.id;
    }
    if (dismissalType === 'Bowled') dismissalText = `b ${bowler.name}`;
    else if (dismissalType === 'LBW') dismissalText = `lbw b ${bowler.name}`;
    else if (dismissalType === 'Caught') dismissalText = `c ${fielder?.name ?? 'Sub'} b ${bowler.name}`;
    else if (dismissalType === 'Caught and bowled') dismissalText = `c & b ${bowler.name}`;
    else if (dismissalType === 'Stumped') dismissalText = `st ${fielder?.name ?? 'WK'} b ${bowler.name}`;
    else if (dismissalType === 'Run out') dismissalText = `run out (${fielder?.name ?? 'Sub'})`;
    else if (dismissalType === 'Hit wicket') dismissalText = `hit wicket b ${bowler.name}`;
    else dismissalText = `b ${bowler.name}`;

    outRow.dismissalText = dismissalText;
    state.lastWicketText = `${outRow.name} ${outRow.runs} (${outRow.balls}) ${dismissalText}`;

    innings.fow.push({
      wicketNumber: innings.wickets,
      scoreAtFall: innings.runs,
      legalBallsAtFall: innings.legalBalls,
      dismissedPlayerId: outId,
      dismissedPlayerName: outRow.name,
      dismissalText,
    });

    if (activePartnership) activePartnership.isUnbroken = false;

    const maxWickets = innings.isSuperOver ? 2 : 10;
    if (innings.wickets < maxWickets && innings.nextBatterIndex < innings.battingOrderIds.length) {
      const nextBatterId = innings.battingOrderIds[innings.nextBatterIndex]!;
      innings.nextBatterIndex += 1;
      if (outId === innings.strikerId) innings.strikerId = nextBatterId;
      else innings.nonStrikerId = nextBatterId;

      const b1 = playerMap.get(innings.strikerId)!;
      const b2 = playerMap.get(innings.nonStrikerId)!;
      innings.partnerships.push({
        wicketNumber: innings.wickets + 1,
        batter1Id: b1.id,
        batter1Name: b1.name,
        batter2Id: b2.id,
        batter2Name: b2.name,
        runs: 0,
        balls: 0,
        batter1Runs: 0,
        batter2Runs: 0,
        isUnbroken: true,
      });
    }
  }

  // Striker rotation on odd runs (runsBat or byes/legbyes)
  const swapRuns = extraType === 'bye' || extraType === 'legbye' ? runsExtras : runsBat;
  if (swapRuns % 2 === 1) {
    const tmp = innings.strikerId;
    innings.strikerId = innings.nonStrikerId;
    innings.nonStrikerId = tmp;
  }

  const commentary = buildCommentary({
    bowler,
    striker,
    fielder,
    deliveryType,
    runsBat,
    extraType,
    isWicket,
    dismissalType,
    overLabel,
    rand,
  });

  const delivery: DeliveryEvent = {
    inningsNumber: innings.inningsNumber,
    overNumber: currentOverIndex,
    ballInOver,
    sequenceNumber: innings.sequenceNumber,
    strikerId: striker.id,
    nonStrikerId: nonStriker.id,
    bowlerId: bowler.id,
    runsBat,
    runsExtras,
    totalRuns,
    extraType,
    isLegal,
    isWicket,
    dismissalType,
    dismissedPlayerId,
    fielderId: fielder?.id ?? null,
    deliveryType,
    battingIntent: state.strategy.battingIntent,
    bowlingApproach: state.strategy.bowlingApproach,
    fieldSetting: state.strategy.fieldSetting,
    commentary,
    scoreAfter: innings.runs,
    wicketsAfter: innings.wickets,
  };

  // End-of-over accounting
  const overCompleted = isLegal && innings.legalBalls % 6 === 0;
  if (overCompleted) {
    if (bowlRow.currentOverRuns === 0 && bowlRow.currentOverLegalBalls === 6) {
      bowlRow.maidens += 1;
    }
    bowlRow.currentOverRuns = 0;
    bowlRow.currentOverLegalBalls = 0;
    innings.previousBowlerId = innings.currentBowlerId;
    innings.currentBowlerId = null;

    // Swap strike at end of over
    const tmp = innings.strikerId;
    innings.strikerId = innings.nonStrikerId;
    innings.nonStrikerId = tmp;

    // Auto field suggestion on powerplay end / death start
    const completedOvers = Math.floor(innings.legalBalls / 6);
    if (!innings.isSuperOver) {
      if (completedOvers === 6 && state.strategy.fieldSetting === 'Powerplay field') {
        state.strategy.fieldSetting = 'Balanced';
      } else if (completedOvers === state.oversLimit - 4 && state.strategy.fieldSetting !== 'Custom') {
        state.strategy.fieldSetting = 'Death-over field';
      }
    }
  }

  // Check innings termination
  const maxWickets = innings.isSuperOver ? 2 : 10;
  const targetReached = innings.targetRuns !== null && innings.runs >= innings.targetRuns;
  const allOut = innings.wickets >= maxWickets;
  const oversDone = innings.legalBalls >= innings.maxBalls;

  if (targetReached || allOut || oversDone) {
    innings.isCompleted = true;
    state.awaitingDecision = false;

    if (innings.inningsNumber === 1) {
      state.awaitingNextInnings = true;
    } else if (innings.inningsNumber === 2) {
      const inn1 = state.innings[1]!;
      if (innings.runs >= inn1.runs + 1) {
        const wktsLeft = 10 - innings.wickets;
        const ballsLeft = innings.maxBalls - innings.legalBalls;
        state.matchComplete = true;
        state.winnerTeamId = innings.battingTeamId;
        state.resultType = 'win';
        state.marginText = `won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'} (${ballsLeft} ball${ballsLeft === 1 ? '' : 's'} left)`;
      } else if (innings.runs === inn1.runs) {
        // Tie -> Super Over!
        state.awaitingSuperOver = true;
      } else {
        const diff = inn1.runs - innings.runs;
        state.matchComplete = true;
        state.winnerTeamId = inn1.battingTeamId;
        state.resultType = 'win';
        state.marginText = `won by ${diff} run${diff === 1 ? '' : 's'}`;
      }
    } else if (innings.inningsNumber === 3) {
      state.awaitingNextInnings = true;
    } else if (innings.inningsNumber === 4) {
      const so1 = state.innings[3]!;
      state.superOverPlayed = true;
      state.matchComplete = true;
      if (innings.runs > so1.runs) {
        state.winnerTeamId = innings.battingTeamId;
        state.resultType = 'super_over';
        state.marginText = `won via Super Over`;
      } else if (so1.runs > innings.runs) {
        state.winnerTeamId = so1.battingTeamId;
        state.resultType = 'super_over';
        state.marginText = `won via Super Over`;
      } else {
        state.winnerTeamId = null;
        state.resultType = 'tie';
        state.marginText = `Match tied after Super Over`;
      }
    }
  } else if (overCompleted) {
    // Pause after every over for live captaincy decision!
    state.awaitingDecision = true;
    state.strategy.nextBowlerId = chooseDefaultNextBowler(state, innings, bowlingPlayers);
  }

  state.rngState = rng.getState();
  return { state, delivery };
}

export function startNextInnings(params: {
  state: MatchEngineState;
  homeXI: SimPlayer[];
  awayXI: SimPlayer[];
  homeBowlingPoolIds: number[];
  awayBowlingPoolIds: number[];
  isSuperOver?: boolean;
}): MatchEngineState {
  const state = structuredClone(params.state) as MatchEngineState;

  if (params.isSuperOver) {
    // Team batting second in main match bats first in Super Over (official IPL rule)
    const soBatFirstId = state.bowlingFirstTeamId;
    const soBowlFirstId = state.battingFirstTeamId;
    const batXI = (soBatFirstId === state.homeTeamId ? params.homeXI : params.awayXI).slice(0, 3);
    const bowlXI = soBowlFirstId === state.homeTeamId ? params.homeXI : params.awayXI;
    const bowlPool = soBowlFirstId === state.homeTeamId ? params.homeBowlingPoolIds : params.awayBowlingPoolIds;
    const inn3 = createInningsState({
      inningsNumber: 3,
      battingTeamId: soBatFirstId,
      bowlingTeamId: soBowlFirstId,
      battingXI: batXI,
      bowlingXI: bowlXI,
      bowlingPoolIds: bowlPool,
      maxBalls: 6,
      targetRuns: null,
      isSuperOver: true,
    });
    state.innings[3] = inn3;
    state.currentInningsNumber = 3;
    state.awaitingSuperOver = false;
    state.awaitingNextInnings = false;
    state.awaitingDecision = false;
    state.strategy.nextBowlerId = inn3.currentBowlerId;
    state.strategy.battingIntent = 'Very Aggressive';
    state.strategy.fieldSetting = 'Death-over field';
    return state;
  }

  if (state.currentInningsNumber === 1) {
    const inn1 = state.innings[1]!;
    const batTeamId = state.bowlingFirstTeamId;
    const bowlTeamId = state.battingFirstTeamId;
    const batXI = batTeamId === state.homeTeamId ? params.homeXI : params.awayXI;
    const bowlXI = bowlTeamId === state.homeTeamId ? params.homeXI : params.awayXI;
    const bowlPool = bowlTeamId === state.homeTeamId ? params.homeBowlingPoolIds : params.awayBowlingPoolIds;
    const inn2 = createInningsState({
      inningsNumber: 2,
      battingTeamId: batTeamId,
      bowlingTeamId: bowlTeamId,
      battingXI: batXI,
      bowlingXI: bowlXI,
      bowlingPoolIds: bowlPool,
      maxBalls: state.oversLimit * 6,
      targetRuns: inn1.runs + 1,
    });
    state.innings[2] = inn2;
    state.currentInningsNumber = 2;
    state.awaitingNextInnings = false;
    state.awaitingDecision = false;
    state.strategy.battingIntent = 'Balanced';
    state.strategy.battingPlan = 'Normal';
    state.strategy.fieldSetting = 'Powerplay field';
    state.strategy.nextBowlerId = inn2.currentBowlerId;
    return state;
  }

  if (state.currentInningsNumber === 3) {
    const inn3 = state.innings[3]!;
    const batTeamId = inn3.bowlingTeamId;
    const bowlTeamId = inn3.battingTeamId;
    const batXI = (batTeamId === state.homeTeamId ? params.homeXI : params.awayXI).slice(0, 3);
    const bowlXI = bowlTeamId === state.homeTeamId ? params.homeXI : params.awayXI;
    const bowlPool = bowlTeamId === state.homeTeamId ? params.homeBowlingPoolIds : params.awayBowlingPoolIds;
    const inn4 = createInningsState({
      inningsNumber: 4,
      battingTeamId: batTeamId,
      bowlingTeamId: bowlTeamId,
      battingXI: batXI,
      bowlingXI: bowlXI,
      bowlingPoolIds: bowlPool,
      maxBalls: 6,
      targetRuns: inn3.runs + 1,
      isSuperOver: true,
    });
    state.innings[4] = inn4;
    state.currentInningsNumber = 4;
    state.awaitingNextInnings = false;
    state.awaitingDecision = false;
    state.strategy.nextBowlerId = inn4.currentBowlerId;
    return state;
  }

  return state;
}

export function calculateMvpPoints(stats: {
  runs: number;
  fours: number;
  sixes: number;
  wickets: number;
  maidens: number;
  dotBalls: number;
  catches: number;
  runOuts: number;
  stumpings: number;
  ballsFaced: number;
  runsConceded: number;
  legalBallsBowled: number;
}): number {
  let pts = 0;
  pts += stats.runs * 1;
  pts += stats.fours * 0.5;
  pts += stats.sixes * 1.5;
  if (stats.runs >= 100) pts += 12;
  else if (stats.runs >= 50) pts += 6;
  else if (stats.runs >= 30) pts += 2.5;
  if (stats.ballsFaced >= 10 && stats.runs / stats.ballsFaced >= 1.75) pts += 4;

  pts += stats.wickets * 16;
  pts += stats.dotBalls * 0.6;
  pts += stats.maidens * 6;
  if (stats.wickets >= 5) pts += 12;
  else if (stats.wickets >= 4) pts += 8;
  else if (stats.wickets >= 3) pts += 4;
  if (stats.legalBallsBowled >= 12) {
    const econ = stats.runsConceded / (stats.legalBallsBowled / 6);
    if (econ <= 6) pts += 5;
    else if (econ <= 7.5) pts += 2.5;
    else if (econ >= 11) pts -= 3;
  }

  pts += (stats.catches + stats.runOuts + stats.stumpings) * 4;
  return Math.round(pts * 10) / 10;
}

// Compute official IPL NRR (all-out teams count as full oversLimit * 6 balls!)
export function calculateNRR(
  runsFor: number,
  ballsFor: number,
  runsAgainst: number,
  ballsAgainst: number,
): number {
  if (ballsFor <= 0 || ballsAgainst <= 0) return 0;
  const rrf = runsFor / (ballsFor / 6);
  const rra = runsAgainst / (ballsAgainst / 6);
  return Math.round((rrf - rra) * 1000) / 1000;
}

// Standard 10-team double round-robin (14 matches per team = 70 league matches)
export function generateDoubleRoundRobinFixtures(teamIds: number[]): { homeTeamId: number; awayTeamId: number; matchNumber: number }[] {
  const n = teamIds.length;
  const list = n % 2 === 0 ? [...teamIds] : [...teamIds, -1];
  const rounds = list.length - 1;
  const half = list.length / 2;
  const fixtures: { homeTeamId: number; awayTeamId: number; matchNumber: number }[] = [];
  let matchNumber = 1;

  // First leg
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < half; i++) {
      const a = list[i]!;
      const b = list[list.length - 1 - i]!;
      if (a !== -1 && b !== -1) {
        if ((round + i) % 2 === 0) fixtures.push({ homeTeamId: a, awayTeamId: b, matchNumber: matchNumber++ });
        else fixtures.push({ homeTeamId: b, awayTeamId: a, matchNumber: matchNumber++ });
      }
    }
    const last = list.pop()!;
    list.splice(1, 0, last);
  }

  // Second leg (swap home/away)
  const firstLeg = [...fixtures];
  for (const fx of firstLeg) {
    fixtures.push({ homeTeamId: fx.awayTeamId, awayTeamId: fx.homeTeamId, matchNumber: matchNumber++ });
  }

  return fixtures;
}

export { formatOvers };
