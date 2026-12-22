import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface PlayerAttributesJson {
  // Batting
  battingSkill: number;
  timing: number;
  powerHitting: number;
  strikeRotation: number;
  againstPace: number;
  againstSpin: number;
  deathOverBatting: number;
  pressureHandling: number;
  // Bowling
  bowlingSkill: number;
  pace: number;
  swing: number;
  seam: number;
  spin: number;
  accuracy: number;
  variation: number;
  deathOverBowling: number;
  powerplayBowling: number;
  // Other
  fielding: number;
  catching: number;
  throwing: number;
  fitness: number;
  stamina: number;
  matchTemperament: number;
}

export interface SeasonRulesJson {
  pointsForWin: number;
  pointsForLoss: number;
  pointsForNoResult: number;
  tieBreaker: 'super_over' | 'shared_points';
  impactPlayerEnabled: boolean;
  maxOverseasInXI: number;
  maxOversPerBowler: number;
  oversPerInnings: number;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  role: text('role').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const seasons = pgTable('seasons', {
  id: serial('id').primaryKey(),
  ownerUserId: integer('owner_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  year: integer('year').notNull(),
  format: text('format').notNull().default('T20'),
  oversPerInnings: integer('overs_per_innings').notNull().default(20),
  status: text('status').notNull().default('setup'), // setup | league | playoffs | completed
  championTeamId: integer('champion_team_id'),
  runnerUpTeamId: integer('runner_up_team_id'),
  orangeCapPlayerId: integer('orange_cap_player_id'),
  purpleCapPlayerId: integer('purple_cap_player_id'),
  mvpPlayerId: integer('mvp_player_id'),
  rulesJson: jsonb('rules_json').$type<SeasonRulesJson>().notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const teams = pgTable(
  'teams',
  {
    id: serial('id').primaryKey(),
    ownerUserId: integer('owner_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    shortCode: text('short_code').notNull(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    homeVenue: text('home_venue').notNull(),
    primaryColor: text('primary_color').notNull(),
    secondaryColor: text('secondary_color').notNull(),
    headCoach: text('head_coach').notNull().default('TBD'),
    captainPlayerId: integer('captain_player_id'),
    titlesWon: integer('titles_won').notNull().default(0),
    championshipYears: text('championship_years').notNull().default(''),
    logoKey: text('logo_key').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('teams_owner_shortcode_idx').on(table.ownerUserId, table.shortCode)],
);

export const players = pgTable('players', {
  id: serial('id').primaryKey(),
  ownerUserId: integer('owner_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  photoUrl: text('photo_url').notNull().default(''),
  nationality: text('nationality').notNull().default('India'),
  age: integer('age').notNull().default(25),
  role: text('role').notNull(), // Batter | Wicketkeeper Batter | All-rounder | Bowling All-rounder | Fast Bowler | Medium Pacer | Spinner | Leg Spinner | Off Spinner | Left-arm Spinner
  battingStyle: text('batting_style').notNull().default('Right-hand bat'),
  bowlingStyle: text('bowling_style').notNull().default('Right-arm medium'),
  jerseyNumber: integer('jersey_number').notNull().default(7),
  isOverseas: boolean('is_overseas').notNull().default(false),
  basePrice: integer('base_price').notNull().default(50), // INR Lakhs
  auctionPrice: integer('auction_price').notNull().default(200), // INR Lakhs
  rating: integer('rating').notNull().default(75),
  attributesJson: jsonb('attributes_json').$type<PlayerAttributesJson>().notNull(),
  careerNote: text('career_note').notNull().default('Historical career data unavailable — user-editable simulation profile'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const teamSquads = pgTable(
  'team_squads',
  {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id')
      .references(() => seasons.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: integer('team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    playerId: integer('player_id')
      .references(() => players.id, { onDelete: 'cascade' })
      .notNull(),
    roleTag: text('role_tag').notNull().default('Squad'),
    purchasePrice: integer('purchase_price').notNull().default(100),
    isCaptain: boolean('is_captain').notNull().default(false),
    isViceCaptain: boolean('is_vice_captain').notNull().default(false),
    isWicketkeeper: boolean('is_wicketkeeper').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [uniqueIndex('team_squads_season_player_idx').on(table.seasonId, table.playerId)],
);

export const playingXis = pgTable('playing_xis', {
  id: serial('id').primaryKey(),
  seasonId: integer('season_id')
    .references(() => seasons.id, { onDelete: 'cascade' })
    .notNull(),
  teamId: integer('team_id')
    .references(() => teams.id, { onDelete: 'cascade' })
    .notNull(),
  matchId: integer('match_id'), // null = default team XI for this season
  playerIdsJson: jsonb('player_ids_json').$type<number[]>().notNull(),
  impactPlayerId: integer('impact_player_id'),
  captainId: integer('captain_id'),
  viceCaptainId: integer('vice_captain_id'),
  wicketkeeperId: integer('wicketkeeper_id'),
  primaryBowlerIdsJson: jsonb('primary_bowler_ids_json').$type<number[]>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const matches = pgTable(
  'matches',
  {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id')
      .references(() => seasons.id, { onDelete: 'cascade' })
      .notNull(),
    matchNumber: integer('match_number').notNull(),
    stage: text('stage').notNull().default('league'), // league | qualifier_1 | eliminator | qualifier_2 | final
    homeTeamId: integer('home_team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    awayTeamId: integer('away_team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    venue: text('venue').notNull(),
    scheduledDate: text('scheduled_date').notNull(),
    pitchType: text('pitch_type').notNull().default('Balanced'),
    weather: text('weather').notNull().default('Sunny'),
    boundarySizeMeters: integer('boundary_size_meters').notNull().default(68),
    oversLimit: integer('overs_limit').notNull().default(20),
    seed: integer('seed').notNull(),
    tossWinnerTeamId: integer('toss_winner_team_id'),
    tossDecision: text('toss_decision'), // bat | bowl
    status: text('status').notNull().default('scheduled'), // scheduled | live | paused | completed | no_result
    currentInningsNumber: integer('current_innings_number').notNull().default(1),
    liveStateJson: jsonb('live_state_json').$type<Record<string, unknown> | null>(),
    strategyStateJson: jsonb('strategy_state_json').$type<Record<string, unknown> | null>(),
    resultSummary: text('result_summary'),
    winnerTeamId: integer('winner_team_id'),
    marginText: text('margin_text'),
    playerOfMatchId: integer('player_of_match_id'),
    superOverPlayed: boolean('super_over_played').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [uniqueIndex('matches_season_number_idx').on(table.seasonId, table.matchNumber)],
);

export const matchInnings = pgTable(
  'match_innings',
  {
    id: serial('id').primaryKey(),
    matchId: integer('match_id')
      .references(() => matches.id, { onDelete: 'cascade' })
      .notNull(),
    inningsNumber: integer('innings_number').notNull(),
    battingTeamId: integer('batting_team_id')
      .references(() => teams.id)
      .notNull(),
    bowlingTeamId: integer('bowling_team_id')
      .references(() => teams.id)
      .notNull(),
    runs: integer('runs').notNull().default(0),
    wickets: integer('wickets').notNull().default(0),
    legalBalls: integer('legal_balls').notNull().default(0),
    extrasTotal: integer('extras_total').notNull().default(0),
    wides: integer('wides').notNull().default(0),
    noBalls: integer('no_balls').notNull().default(0),
    byes: integer('byes').notNull().default(0),
    legByes: integer('leg_byes').notNull().default(0),
    penaltyRuns: integer('penalty_runs').notNull().default(0),
    powerplayRuns: integer('powerplay_runs').notNull().default(0),
    powerplayWickets: integer('powerplay_wickets').notNull().default(0),
    middleRuns: integer('middle_runs').notNull().default(0),
    middleWickets: integer('middle_wickets').notNull().default(0),
    deathRuns: integer('death_runs').notNull().default(0),
    deathWickets: integer('death_wickets').notNull().default(0),
    targetRuns: integer('target_runs'),
    isCompleted: boolean('is_completed').notNull().default(false),
  },
  (table) => [uniqueIndex('match_innings_match_num_idx').on(table.matchId, table.inningsNumber)],
);

export const deliveries = pgTable(
  'deliveries',
  {
    id: serial('id').primaryKey(),
    matchId: integer('match_id')
      .references(() => matches.id, { onDelete: 'cascade' })
      .notNull(),
    inningsNumber: integer('innings_number').notNull(),
    overNumber: integer('over_number').notNull(),
    ballInOver: integer('ball_in_over').notNull(),
    sequenceNumber: integer('sequence_number').notNull(),
    strikerId: integer('striker_id').references(() => players.id).notNull(),
    nonStrikerId: integer('non_striker_id').references(() => players.id).notNull(),
    bowlerId: integer('bowler_id').references(() => players.id).notNull(),
    runsBat: integer('runs_bat').notNull().default(0),
    runsExtras: integer('runs_extras').notNull().default(0),
    totalRuns: integer('total_runs').notNull().default(0),
    extraType: text('extra_type'), // wide | noball | bye | legbye | penalty | null
    isLegal: boolean('is_legal').notNull().default(true),
    isWicket: boolean('is_wicket').notNull().default(false),
    dismissalType: text('dismissal_type'),
    dismissedPlayerId: integer('dismissed_player_id'),
    fielderId: integer('fielder_id'),
    deliveryType: text('delivery_type').notNull().default('Stock Ball'),
    battingIntent: text('batting_intent').notNull().default('Balanced'),
    bowlingApproach: text('bowling_approach').notNull().default('Balanced'),
    fieldSetting: text('field_setting').notNull().default('Balanced'),
    commentary: text('commentary').notNull(),
    scoreAfter: integer('score_after').notNull().default(0),
    wicketsAfter: integer('wickets_after').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('deliveries_match_inn_seq_idx').on(
      table.matchId,
      table.inningsNumber,
      table.sequenceNumber,
    ),
  ],
);

export const battingScorecards = pgTable(
  'batting_scorecards',
  {
    id: serial('id').primaryKey(),
    matchId: integer('match_id')
      .references(() => matches.id, { onDelete: 'cascade' })
      .notNull(),
    inningsNumber: integer('innings_number').notNull(),
    teamId: integer('team_id').references(() => teams.id).notNull(),
    playerId: integer('player_id').references(() => players.id).notNull(),
    battingOrder: integer('batting_order').notNull(),
    runs: integer('runs').notNull().default(0),
    balls: integer('balls').notNull().default(0),
    fours: integer('fours').notNull().default(0),
    sixes: integer('sixes').notNull().default(0),
    dotBalls: integer('dot_balls').notNull().default(0),
    isOut: boolean('is_out').notNull().default(false),
    dismissalText: text('dismissal_text').notNull().default('not out'),
    dismissalType: text('dismissal_type'),
    bowlerId: integer('bowler_id'),
    fielderId: integer('fielder_id'),
  },
  (table) => [
    uniqueIndex('batting_card_unique_idx').on(table.matchId, table.inningsNumber, table.playerId),
  ],
);

export const bowlingScorecards = pgTable(
  'bowling_scorecards',
  {
    id: serial('id').primaryKey(),
    matchId: integer('match_id')
      .references(() => matches.id, { onDelete: 'cascade' })
      .notNull(),
    inningsNumber: integer('innings_number').notNull(),
    teamId: integer('team_id').references(() => teams.id).notNull(),
    playerId: integer('player_id').references(() => players.id).notNull(),
    legalBalls: integer('legal_balls').notNull().default(0),
    maidens: integer('maidens').notNull().default(0),
    runs: integer('runs').notNull().default(0),
    wickets: integer('wickets').notNull().default(0),
    wides: integer('wides').notNull().default(0),
    noBalls: integer('no_balls').notNull().default(0),
    dotBalls: integer('dot_balls').notNull().default(0),
    foursConceded: integer('fours_conceded').notNull().default(0),
    sixesConceded: integer('sixes_conceded').notNull().default(0),
  },
  (table) => [
    uniqueIndex('bowling_card_unique_idx').on(table.matchId, table.inningsNumber, table.playerId),
  ],
);

export const partnerships = pgTable('partnerships', {
  id: serial('id').primaryKey(),
  matchId: integer('match_id')
    .references(() => matches.id, { onDelete: 'cascade' })
    .notNull(),
  inningsNumber: integer('innings_number').notNull(),
  wicketNumber: integer('wicket_number').notNull(),
  batter1Id: integer('batter1_id').references(() => players.id).notNull(),
  batter2Id: integer('batter2_id').references(() => players.id).notNull(),
  runs: integer('runs').notNull().default(0),
  balls: integer('balls').notNull().default(0),
  batter1Runs: integer('batter1_runs').notNull().default(0),
  batter2Runs: integer('batter2_runs').notNull().default(0),
  isUnbroken: boolean('is_unbroken').notNull().default(true),
});

export const fallOfWickets = pgTable('fall_of_wickets', {
  id: serial('id').primaryKey(),
  matchId: integer('match_id')
    .references(() => matches.id, { onDelete: 'cascade' })
    .notNull(),
  inningsNumber: integer('innings_number').notNull(),
  wicketNumber: integer('wicket_number').notNull(),
  scoreAtFall: integer('score_at_fall').notNull(),
  legalBallsAtFall: integer('legal_balls_at_fall').notNull(),
  dismissedPlayerId: integer('dismissed_player_id').references(() => players.id).notNull(),
  dismissalText: text('dismissal_text').notNull(),
});

export const playerMatchStats = pgTable(
  'player_match_stats',
  {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id')
      .references(() => seasons.id, { onDelete: 'cascade' })
      .notNull(),
    matchId: integer('match_id')
      .references(() => matches.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: integer('team_id').references(() => teams.id).notNull(),
    playerId: integer('player_id').references(() => players.id).notNull(),
    didBat: boolean('did_bat').notNull().default(false),
    runsScored: integer('runs_scored').notNull().default(0),
    ballsFaced: integer('balls_faced').notNull().default(0),
    fours: integer('fours').notNull().default(0),
    sixes: integer('sixes').notNull().default(0),
    notOut: boolean('not_out').notNull().default(false),
    didBowl: boolean('did_bowl').notNull().default(false),
    wickets: integer('wickets').notNull().default(0),
    legalBallsBowled: integer('legal_balls_bowled').notNull().default(0),
    runsConceded: integer('runs_conceded').notNull().default(0),
    maidens: integer('maidens').notNull().default(0),
    dotBalls: integer('dot_balls').notNull().default(0),
    catches: integer('catches').notNull().default(0),
    runOuts: integer('run_outs').notNull().default(0),
    stumpings: integer('stumpings').notNull().default(0),
    mvpPoints: doublePrecision('mvp_points').notNull().default(0),
  },
  (table) => [uniqueIndex('player_match_stats_unique_idx').on(table.matchId, table.playerId)],
);

export const playerSeasonStats = pgTable(
  'player_season_stats',
  {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id')
      .references(() => seasons.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: integer('team_id').references(() => teams.id).notNull(),
    playerId: integer('player_id').references(() => players.id).notNull(),
    matches: integer('matches').notNull().default(0),
    inningsBatted: integer('innings_batted').notNull().default(0),
    runs: integer('runs').notNull().default(0),
    ballsFaced: integer('balls_faced').notNull().default(0),
    highestScore: integer('highest_score').notNull().default(0),
    highestNotOut: boolean('highest_not_out').notNull().default(false),
    fours: integer('fours').notNull().default(0),
    sixes: integer('sixes').notNull().default(0),
    fifties: integer('fifties').notNull().default(0),
    hundreds: integer('hundreds').notNull().default(0),
    notOuts: integer('not_outs').notNull().default(0),
    ducks: integer('ducks').notNull().default(0),
    inningsBowled: integer('innings_bowled').notNull().default(0),
    legalBallsBowled: integer('legal_balls_bowled').notNull().default(0),
    runsConceded: integer('runs_conceded').notNull().default(0),
    wickets: integer('wickets').notNull().default(0),
    maidens: integer('maidens').notNull().default(0),
    dotBalls: integer('dot_balls').notNull().default(0),
    bestBowlingWickets: integer('best_bowling_wickets').notNull().default(0),
    bestBowlingRuns: integer('best_bowling_runs').notNull().default(0),
    fourWicketHauls: integer('four_wicket_hauls').notNull().default(0),
    fiveWicketHauls: integer('five_wicket_hauls').notNull().default(0),
    catches: integer('catches').notNull().default(0),
    runOuts: integer('run_outs').notNull().default(0),
    stumpings: integer('stumpings').notNull().default(0),
    potmAwards: integer('potm_awards').notNull().default(0),
    mvpPoints: doublePrecision('mvp_points').notNull().default(0),
  },
  (table) => [uniqueIndex('player_season_stats_unique_idx').on(table.seasonId, table.playerId)],
);

export const teamSeasonStats = pgTable(
  'team_season_stats',
  {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id')
      .references(() => seasons.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: integer('team_id').references(() => teams.id).notNull(),
    matchesPlayed: integer('matches_played').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    ties: integer('ties').notNull().default(0),
    noResults: integer('no_results').notNull().default(0),
    points: integer('points').notNull().default(0),
    runsFor: integer('runs_for').notNull().default(0),
    ballsFacedFor: integer('balls_faced_for').notNull().default(0),
    runsAgainst: integer('runs_against').notNull().default(0),
    ballsBowledAgainst: integer('balls_bowled_against').notNull().default(0),
    netRunRate: doublePrecision('net_run_rate').notNull().default(0),
    highestScore: integer('highest_score').notNull().default(0),
    lowestScore: integer('lowest_score').notNull().default(0),
    totalWicketsTaken: integer('total_wickets_taken').notNull().default(0),
    homeWins: integer('home_wins').notNull().default(0),
    homeLosses: integer('home_losses').notNull().default(0),
    awayWins: integer('away_wins').notNull().default(0),
    awayLosses: integer('away_losses').notNull().default(0),
    powerplayRunsFor: integer('powerplay_runs_for').notNull().default(0),
    middleRunsFor: integer('middle_runs_for').notNull().default(0),
    deathRunsFor: integer('death_runs_for').notNull().default(0),
    recentFormJson: jsonb('recent_form_json').$type<string[]>().notNull(),
  },
  (table) => [uniqueIndex('team_season_stats_unique_idx').on(table.seasonId, table.teamId)],
);

export const pointsTable = pgTable(
  'points_table',
  {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id')
      .references(() => seasons.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: integer('team_id').references(() => teams.id).notNull(),
    position: integer('position').notNull().default(1),
    played: integer('played').notNull().default(0),
    won: integer('won').notNull().default(0),
    lost: integer('lost').notNull().default(0),
    tied: integer('tied').notNull().default(0),
    noResult: integer('no_result').notNull().default(0),
    points: integer('points').notNull().default(0),
    nrr: doublePrecision('nrr').notNull().default(0),
    runsFor: integer('runs_for').notNull().default(0),
    oversForBalls: integer('overs_for_balls').notNull().default(0),
    runsAgainst: integer('runs_against').notNull().default(0),
    oversAgainstBalls: integer('overs_against_balls').notNull().default(0),
    formJson: jsonb('form_json').$type<string[]>().notNull(),
    qualified: boolean('qualified').notNull().default(false),
  },
  (table) => [uniqueIndex('points_table_unique_idx').on(table.seasonId, table.teamId)],
);

export const tournamentPlayoffs = pgTable(
  'tournament_playoffs',
  {
    id: serial('id').primaryKey(),
    seasonId: integer('season_id')
      .references(() => seasons.id, { onDelete: 'cascade' })
      .notNull(),
    round: text('round').notNull(), // qualifier_1 | eliminator | qualifier_2 | final
    matchId: integer('match_id').references(() => matches.id, { onDelete: 'set null' }),
    teamAId: integer('team_a_id'),
    teamBId: integer('team_b_id'),
    winnerTeamId: integer('winner_team_id'),
    loserTeamId: integer('loser_team_id'),
    status: text('status').notNull().default('pending'), // pending | scheduled | completed
  },
  (table) => [uniqueIndex('tournament_playoffs_unique_idx').on(table.seasonId, table.round)],
);

export const matchResults = pgTable('match_results', {
  id: serial('id').primaryKey(),
  seasonId: integer('season_id')
    .references(() => seasons.id, { onDelete: 'cascade' })
    .notNull(),
  matchId: integer('match_id')
    .references(() => matches.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  winnerTeamId: integer('winner_team_id'),
  loserTeamId: integer('loser_team_id'),
  resultType: text('result_type').notNull(), // win | tie | super_over | no_result
  marginText: text('margin_text').notNull(),
  playerOfMatchId: integer('player_of_match_id'),
  completedAt: timestamp('completed_at').defaultNow(),
});

export const playerAwards = pgTable('player_awards', {
  id: serial('id').primaryKey(),
  seasonId: integer('season_id')
    .references(() => seasons.id, { onDelete: 'cascade' })
    .notNull(),
  matchId: integer('match_id').references(() => matches.id, { onDelete: 'cascade' }),
  playerId: integer('player_id').references(() => players.id, { onDelete: 'cascade' }).notNull(),
  awardType: text('award_type').notNull(), // potm | orange_cap | purple_cap | mvp
  valueLabel: text('value_label').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});
