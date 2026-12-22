import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { ensureSchema } from './ensureSchema.ts';
import {
  battingScorecards,
  bowlingScorecards,
  deliveries,
  fallOfWickets,
  matchInnings,
  matches,
  matchResults,
  partnerships,
  playerAwards,
  playerMatchStats,
  players,
  playerSeasonStats,
  playingXis,
  pointsTable,
  seasons,
  teamSeasonStats,
  teamSquads,
  teams,
  tournamentPlayoffs,
  users,
  type PlayerAttributesJson,
  type SeasonRulesJson,
} from './schema.ts';
import {
  IPL_FRANCHISES,
  IPL_VENUES,
  STARTER_SQUADS,
  preparePlayerInsertValues,
} from '../shared/franchises.ts';
import {
  formatOvers,
  isSpinnerRoleOrStyle,
  type DeliveryEvent,
  type MatchEngineState,
  type PitchType,
  type SimPlayer,
  type SimStrategy,
  type WeatherCondition,
} from '../shared/cricketTypes.ts';
import {
  calculateMvpPoints,
  calculateNRR,
  chooseDefaultNextBowler,
  createInitialMatchState,
  generateDoubleRoundRobinFixtures,
  simulateNextDelivery,
  startNextInnings,
  suggestAutoIntent,
} from '../shared/simulationEngine.ts';

export const DEFAULT_SEASON_RULES: SeasonRulesJson = {
  pointsForWin: 2,
  pointsForLoss: 0,
  pointsForNoResult: 1,
  tieBreaker: 'super_over',
  impactPlayerEnabled: true,
  maxOverseasInXI: 4,
  maxOversPerBowler: 4,
  oversPerInnings: 20,
};

function dbError(label: string, error: unknown): Error {
  console.error(`[DB] ${label}:`, error);
  const hasDbConfig = Boolean(process.env['DATABASE_URL'] || process.env['POSTGRES_URL'] || process.env['SQL_HOST']);
  if (!hasDbConfig) {
    return new Error('Database is not configured. Set DATABASE_URL in your Vercel Environment Variables and redeploy.', { cause: error });
  }
  const errObj = (error as { code?: string; message?: string; cause?: { code?: string; message?: string } }) ?? {};
  const code = errObj.code ?? errObj.cause?.code ?? '';
  const msg = String(errObj.message ?? errObj.cause?.message ?? '').toLowerCase();

  if (code === '42P01' || msg.includes('does not exist')) {
    return new Error('Database tables are missing. Run: DATABASE_URL="your_url" npm run db:push', { cause: error });
  }
  if (code === '28P01' || msg.includes('password authentication failed')) {
    return new Error('Database authentication failed. Check the username/password in DATABASE_URL.', { cause: error });
  }
  if (msg.includes('ssl') || msg.includes('self-signed') || msg.includes('certificate')) {
    return new Error('Database SSL connection failed. Check ?sslmode=require in DATABASE_URL.', { cause: error });
  }
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT' || msg.includes('timeout')) {
    return new Error('Could not reach PostgreSQL database. Verify DATABASE_URL and network access.', { cause: error });
  }
  return new Error(`Database operation failed (${label}). Check Vercel Function logs for details.`, { cause: error });
}

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    await ensureSchema();
    const [row] = await db
      .insert(users)
      .values({ uid, email, displayName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, ...(displayName ? { displayName } : {}) },
      })
      .returning();
    return row!;
  } catch (error) {
    throw dbError('getOrCreateUser', error);
  }
}

export async function assertSeasonOwner(userId: number, seasonId: number) {
  const [season] = await db
    .select()
    .from(seasons)
    .where(and(eq(seasons.id, seasonId), eq(seasons.ownerUserId, userId)))
    .limit(1);
  if (!season) {
    throw new Error('NOT_FOUND: Season not found.');
  }
  return season;
}

export async function assertTeamOwner(userId: number, teamId: number) {
  const [team] = await db
    .select()
    .from(teams)
    .where(and(eq(teams.id, teamId), eq(teams.ownerUserId, userId)))
    .limit(1);
  if (!team) {
    throw new Error('NOT_FOUND: Team not found.');
  }
  return team;
}

function buildAutoXI(squadPlayers: { id: number; role: string; isOverseas: boolean; rating: number; bowlingStyle: string; attributesJson: PlayerAttributesJson; isCaptain?: boolean; isWicketkeeper?: boolean }[]) {
  // Always respect max 4 overseas, include >=1 WK, and >=5 strong bowlers
  const sorted = [...squadPlayers].sort((a, b) => b.rating - a.rating);
  const selected: typeof sorted = [];
  let overseasCount = 0;

  const canAdd = (p: (typeof sorted)[number]) => {
    if (selected.some((s) => s.id === p.id)) return false;
    if (p.isOverseas && overseasCount >= 4) return false;
    return true;
  };
  const add = (p: (typeof sorted)[number]) => {
    selected.push(p);
    if (p.isOverseas) overseasCount += 1;
  };

  // 1. Captain first
  const cap = sorted.find((p) => p.isCaptain);
  if (cap && canAdd(cap)) add(cap);

  // 2. Wicketkeeper
  const wk = sorted.find((p) => p.isWicketkeeper && canAdd(p)) ?? sorted.find((p) => p.role === 'Wicketkeeper Batter' && canAdd(p));
  if (wk) add(wk);

  // 3. Ensure at least 5 capable bowlers / all-rounders
  const bowlers = [...squadPlayers]
    .filter((p) => p.attributesJson.bowlingSkill >= 60)
    .sort((a, b) => b.attributesJson.bowlingSkill - a.attributesJson.bowlingSkill);
  for (const b of bowlers) {
    if (selected.filter((s) => s.attributesJson.bowlingSkill >= 60).length >= 5) break;
    if (canAdd(b)) add(b);
  }

  // 4. Fill remaining slots with top batters/all-rounders up to 11
  for (const p of sorted) {
    if (selected.length >= 11) break;
    if (canAdd(p)) add(p);
  }
  // If somehow still under 11 (e.g., too many overseas), fill remaining
  for (const p of sorted) {
    if (selected.length >= 11) break;
    if (!selected.some((s) => s.id === p.id)) selected.push(p);
  }

  // Sort batting order naturally: openers/batters/WK -> all-rounders -> bowlers
  const orderWeight = (p: (typeof sorted)[number]) => {
    const r = p.role.toLowerCase();
    if (r === 'batter') return 1;
    if (r === 'wicketkeeper batter') return 2;
    if (r === 'all-rounder') return 3;
    if (r === 'bowling all-rounder') return 4;
    return 5;
  };
  selected.sort((a, b) => {
    const wa = orderWeight(a);
    const wb = orderWeight(b);
    if (wa !== wb) return wa - wb;
    return b.attributesJson.battingSkill - a.attributesJson.battingSkill;
  });

  const primaryBowlers = [...selected]
    .sort((a, b) => b.attributesJson.bowlingSkill - a.attributesJson.bowlingSkill)
    .slice(0, 5)
    .map((p) => p.id);

  const captainId = selected.find((p) => p.isCaptain)?.id ?? selected[0]?.id ?? null;
  const viceCaptainId = selected.find((p) => p.id !== captainId)?.id ?? selected[0]?.id ?? null;
  const wkId =
    selected.find((p) => p.isWicketkeeper)?.id ??
    selected.find((p) => p.role === 'Wicketkeeper Batter')?.id ??
    selected[0]?.id ??
    null;

  const impactCandidate = sorted.find((p) => !selected.some((s) => s.id === p.id) && (!p.isOverseas || overseasCount < 4)) ?? sorted.find((p) => !selected.some((s) => s.id === p.id));

  return {
    playerIds: selected.slice(0, 11).map((p) => p.id),
    impactPlayerId: impactCandidate?.id ?? null,
    captainId,
    viceCaptainId,
    wicketkeeperId: wkId,
    primaryBowlerIds: primaryBowlers,
  };
}

export async function bootstrapUserWorkspace(userId: number) {
  try {
    const existingTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.ownerUserId, userId))
      .orderBy(asc(teams.id));

    if (existingTeams.length > 0) {
      const existingSeasons = await db
        .select()
        .from(seasons)
        .where(eq(seasons.ownerUserId, userId))
        .orderBy(desc(seasons.id));
      return { teams: existingTeams, seasons: existingSeasons };
    }

    // Seed all 10 IPL franchises + starter editable squads + Season 1 (zero stats!) inside a transaction
    return await db.transaction(async (tx) => {
      const insertedTeams = await tx
        .insert(teams)
        .values(
          IPL_FRANCHISES.map((f) => ({
            ownerUserId: userId,
            shortCode: f.shortCode,
            name: f.name,
            city: f.city,
            homeVenue: f.homeVenue,
            primaryColor: f.primaryColor,
            secondaryColor: f.secondaryColor,
            headCoach: f.headCoach,
            titlesWon: f.titlesWon,
            championshipYears: f.championshipYears,
            logoKey: f.logoKey,
          })),
        )
        .returning();

      const [season] = await tx
        .insert(seasons)
        .values({
          ownerUserId: userId,
          name: 'IPL Season 2026',
          year: 2026,
          format: 'T20',
          oversPerInnings: 20,
          status: 'league',
          rulesJson: DEFAULT_SEASON_RULES,
        })
        .returning();

      for (const team of insertedTeams) {
        const starterList = STARTER_SQUADS[team.shortCode] ?? [];
        if (starterList.length === 0) continue;

        const insertedPlayers = await tx
          .insert(players)
          .values(starterList.map((item) => preparePlayerInsertValues(userId, item)))
          .returning();

        const captainIdx = starterList.findIndex((p) => p.isCaptain);
        const captainPlayer = insertedPlayers[captainIdx >= 0 ? captainIdx : 0];
        if (captainPlayer) {
          await tx
            .update(teams)
            .set({ captainPlayerId: captainPlayer.id })
            .where(eq(teams.id, team.id));
        }

        await tx.insert(teamSquads).values(
          insertedPlayers.map((p, idx) => ({
            seasonId: season!.id,
            teamId: team.id,
            playerId: p.id,
            roleTag: starterList[idx]!.role,
            purchasePrice: starterList[idx]!.auctionPrice,
            isCaptain: Boolean(starterList[idx]!.isCaptain),
            isViceCaptain: idx === 1,
            isWicketkeeper: Boolean(starterList[idx]!.isWicketkeeper),
          })),
        );

        const autoXi = buildAutoXI(
          insertedPlayers.map((p, idx) => ({
            id: p.id,
            role: p.role,
            isOverseas: p.isOverseas,
            rating: p.rating,
            bowlingStyle: p.bowlingStyle,
            attributesJson: p.attributesJson,
            isCaptain: starterList[idx]!.isCaptain,
            isWicketkeeper: starterList[idx]!.isWicketkeeper,
          })),
        );

        await tx.insert(playingXis).values({
          seasonId: season!.id,
          teamId: team.id,
          matchId: null,
          playerIdsJson: autoXi.playerIds,
          impactPlayerId: autoXi.impactPlayerId,
          captainId: autoXi.captainId,
          viceCaptainId: autoXi.viceCaptainId,
          wicketkeeperId: autoXi.wicketkeeperId,
          primaryBowlerIdsJson: autoXi.primaryBowlerIds,
        });
      }

      // Initialize zeroed points table & team_season_stats
      await tx.insert(pointsTable).values(
        insertedTeams.map((t, idx) => ({
          seasonId: season!.id,
          teamId: t.id,
          position: idx + 1,
          played: 0,
          won: 0,
          lost: 0,
          tied: 0,
          noResult: 0,
          points: 0,
          nrr: 0,
          runsFor: 0,
          oversForBalls: 0,
          runsAgainst: 0,
          oversAgainstBalls: 0,
          formJson: [],
          qualified: false,
        })),
      );

      await tx.insert(teamSeasonStats).values(
        insertedTeams.map((t) => ({
          seasonId: season!.id,
          teamId: t.id,
          matchesPlayed: 0,
          wins: 0,
          losses: 0,
          ties: 0,
          noResults: 0,
          points: 0,
          runsFor: 0,
          ballsFacedFor: 0,
          runsAgainst: 0,
          ballsBowledAgainst: 0,
          netRunRate: 0,
          highestScore: 0,
          lowestScore: 0,
          totalWicketsTaken: 0,
          homeWins: 0,
          homeLosses: 0,
          awayWins: 0,
          awayLosses: 0,
          powerplayRunsFor: 0,
          middleRunsFor: 0,
          deathRunsFor: 0,
          recentFormJson: [],
        })),
      );

      // Generate official 70-match double round-robin league schedule
      const fixtures = generateDoubleRoundRobinFixtures(insertedTeams.map((t) => t.id));
      const teamById = new Map(insertedTeams.map((t) => [t.id, t]));
      const startDate = new Date('2026-03-22T14:00:00Z');
      const weathers: WeatherCondition[] = ['Sunny', 'Cloudy', 'Humid', 'Dew conditions', 'Sunny'];

      await tx.insert(matches).values(
        fixtures.map((fx, idx) => {
          const home = teamById.get(fx.homeTeamId)!;
          const venueMeta = IPL_VENUES.find((v) => v.name === home.homeVenue);
          const matchDate = new Date(startDate.getTime() + Math.floor(idx / 1.2) * 86400000);
          return {
            seasonId: season!.id,
            matchNumber: fx.matchNumber,
            stage: 'league',
            homeTeamId: fx.homeTeamId,
            awayTeamId: fx.awayTeamId,
            venue: home.homeVenue,
            scheduledDate: matchDate.toISOString().slice(0, 10),
            pitchType: (venueMeta?.pitch ?? 'Balanced pitch') as PitchType,
            weather: weathers[idx % weathers.length]!,
            boundarySizeMeters: venueMeta?.boundary ?? 68,
            oversLimit: 20,
            seed: ((season!.id * 100003) + fx.matchNumber * 7919 + 424242) >>> 0,
            status: 'scheduled',
            currentInningsNumber: 1,
          };
        }),
      );

      // Initialize pending playoff bracket rows
      await tx.insert(tournamentPlayoffs).values([
        { seasonId: season!.id, round: 'qualifier_1', status: 'pending' },
        { seasonId: season!.id, round: 'eliminator', status: 'pending' },
        { seasonId: season!.id, round: 'qualifier_2', status: 'pending' },
        { seasonId: season!.id, round: 'final', status: 'pending' },
      ]);

      return { teams: insertedTeams, seasons: [season!] };
    });
  } catch (error) {
    throw dbError('bootstrapUserWorkspace', error);
  }
}

export async function createNewSeason(
  userId: number,
  payload: { name: string; year: number; oversPerInnings?: number; copySquadsFromSeasonId?: number },
) {
  try {
    const userTeams = await db
      .select()
      .from(teams)
      .where(eq(teams.ownerUserId, userId))
      .orderBy(asc(teams.id));

    return await db.transaction(async (tx) => {
      const overs = payload.oversPerInnings ?? 20;
      const [season] = await tx
        .insert(seasons)
        .values({
          ownerUserId: userId,
          name: payload.name,
          year: payload.year,
          format: 'T20',
          oversPerInnings: overs,
          status: 'league',
          rulesJson: { ...DEFAULT_SEASON_RULES, oversPerInnings: overs, maxOversPerBowler: Math.max(1, Math.ceil(overs / 5)) },
        })
        .returning();

      if (payload.copySquadsFromSeasonId) {
        const srcSquads = await tx
          .select()
          .from(teamSquads)
          .where(eq(teamSquads.seasonId, payload.copySquadsFromSeasonId));
        if (srcSquads.length > 0) {
          await tx.insert(teamSquads).values(
            srcSquads.map((s) => ({
              seasonId: season!.id,
              teamId: s.teamId,
              playerId: s.playerId,
              roleTag: s.roleTag,
              purchasePrice: s.purchasePrice,
              isCaptain: s.isCaptain,
              isViceCaptain: s.isViceCaptain,
              isWicketkeeper: s.isWicketkeeper,
            })),
          );
        }
        const srcXis = await tx
          .select()
          .from(playingXis)
          .where(and(eq(playingXis.seasonId, payload.copySquadsFromSeasonId), sql`${playingXis.matchId} IS NULL`));
        if (srcXis.length > 0) {
          await tx.insert(playingXis).values(
            srcXis.map((xi) => ({
              seasonId: season!.id,
              teamId: xi.teamId,
              matchId: null,
              playerIdsJson: xi.playerIdsJson,
              impactPlayerId: xi.impactPlayerId,
              captainId: xi.captainId,
              viceCaptainId: xi.viceCaptainId,
              wicketkeeperId: xi.wicketkeeperId,
              primaryBowlerIdsJson: xi.primaryBowlerIdsJson,
            })),
          );
        }
      }

      if (userTeams.length > 0) {
        await tx.insert(pointsTable).values(
          userTeams.map((t, idx) => ({
            seasonId: season!.id,
            teamId: t.id,
            position: idx + 1,
            formJson: [],
            qualified: false,
          })),
        );
        await tx.insert(teamSeasonStats).values(
          userTeams.map((t) => ({
            seasonId: season!.id,
            teamId: t.id,
            recentFormJson: [],
          })),
        );

        const fixtures = generateDoubleRoundRobinFixtures(userTeams.map((t) => t.id));
        const teamById = new Map(userTeams.map((t) => [t.id, t]));
        const startDate = new Date(`${payload.year}-03-22T14:00:00Z`);
        await tx.insert(matches).values(
          fixtures.map((fx, idx) => {
            const home = teamById.get(fx.homeTeamId)!;
            const venueMeta = IPL_VENUES.find((v) => v.name === home.homeVenue);
            const matchDate = new Date(startDate.getTime() + Math.floor(idx / 1.2) * 86400000);
            return {
              seasonId: season!.id,
              matchNumber: fx.matchNumber,
              stage: 'league',
              homeTeamId: fx.homeTeamId,
              awayTeamId: fx.awayTeamId,
              venue: home.homeVenue,
              scheduledDate: matchDate.toISOString().slice(0, 10),
              pitchType: (venueMeta?.pitch ?? 'Balanced pitch') as PitchType,
              weather: 'Sunny',
              boundarySizeMeters: venueMeta?.boundary ?? 68,
              oversLimit: overs,
              seed: ((season!.id * 100003) + fx.matchNumber * 7919 + 424242) >>> 0,
              status: 'scheduled',
              currentInningsNumber: 1,
            };
          }),
        );
      }

      await tx.insert(tournamentPlayoffs).values([
        { seasonId: season!.id, round: 'qualifier_1', status: 'pending' },
        { seasonId: season!.id, round: 'eliminator', status: 'pending' },
        { seasonId: season!.id, round: 'qualifier_2', status: 'pending' },
        { seasonId: season!.id, round: 'final', status: 'pending' },
      ]);

      return season!;
    });
  } catch (error) {
    throw dbError('createNewSeason', error);
  }
}

async function loadTeamSimPlayers(seasonId: number, teamId: number, matchId: number | null): Promise<{
  xiPlayers: SimPlayer[];
  bowlingPoolIds: number[];
  impactPlayer: SimPlayer | null;
  allSquadPlayers: SimPlayer[];
}> {
  const squadRows = await db
    .select({
      player: players,
    })
    .from(teamSquads)
    .innerJoin(players, eq(teamSquads.playerId, players.id))
    .where(and(eq(teamSquads.seasonId, seasonId), eq(teamSquads.teamId, teamId)));

  const toSim = (p: typeof players.$inferSelect): SimPlayer => ({
    id: p.id,
    name: p.name,
    role: p.role,
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle,
    jerseyNumber: p.jerseyNumber,
    isOverseas: p.isOverseas,
    rating: p.rating,
    attributes: p.attributesJson,
  });

  const allSquadPlayers = squadRows.map((r) => toSim(r.player));
  const playerMap = new Map(allSquadPlayers.map((p) => [p.id, p]));

  let xiRow = null;
  if (matchId) {
    const [mXi] = await db
      .select()
      .from(playingXis)
      .where(and(eq(playingXis.seasonId, seasonId), eq(playingXis.teamId, teamId), eq(playingXis.matchId, matchId)))
      .limit(1);
    xiRow = mXi ?? null;
  }
  if (!xiRow) {
    const [defXi] = await db
      .select()
      .from(playingXis)
      .where(and(eq(playingXis.seasonId, seasonId), eq(playingXis.teamId, teamId), sql`${playingXis.matchId} IS NULL`))
      .limit(1);
    xiRow = defXi ?? null;
  }

  let xiPlayers: SimPlayer[] = [];
  let bowlingPoolIds: number[] = [];
  let impactPlayer: SimPlayer | null = null;

  if (xiRow && xiRow.playerIdsJson.length === 11) {
    xiPlayers = xiRow.playerIdsJson.map((id) => playerMap.get(id)).filter((p): p is SimPlayer => Boolean(p));
    bowlingPoolIds = xiRow.primaryBowlerIdsJson.filter((id) => playerMap.has(id));
    if (xiRow.impactPlayerId) impactPlayer = playerMap.get(xiRow.impactPlayerId) ?? null;
  }

  if (xiPlayers.length < 11) {
    const auto = buildAutoXI(
      squadRows.map((r) => ({
        id: r.player.id,
        role: r.player.role,
        isOverseas: r.player.isOverseas,
        rating: r.player.rating,
        bowlingStyle: r.player.bowlingStyle,
        attributesJson: r.player.attributesJson,
      })),
    );
    xiPlayers = auto.playerIds.map((id) => playerMap.get(id)).filter((p): p is SimPlayer => Boolean(p));
    bowlingPoolIds = auto.primaryBowlerIds;
    impactPlayer = auto.impactPlayerId ? playerMap.get(auto.impactPlayerId) ?? null : null;
  }

  if (xiPlayers.length < 11) {
    throw new Error(`Team #${teamId} needs at least 11 players in its squad to play a match.`);
  }

  return { xiPlayers, bowlingPoolIds, impactPlayer, allSquadPlayers };
}

export async function startOrSetupMatch(
  userId: number,
  matchId: number,
  config: {
    pitchType?: PitchType;
    weather?: WeatherCondition;
    boundarySizeMeters?: number;
    oversLimit?: number;
    tossWinnerTeamId?: number;
    tossDecision?: 'bat' | 'bowl';
    venue?: string;
    seed?: number;
  },
) {
  const [matchRow] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
  if (!matchRow) throw new Error('NOT_FOUND: Match not found.');
  const season = await assertSeasonOwner(userId, matchRow.seasonId);

  if (matchRow.status === 'completed') {
    throw new Error('Completed matches are locked in history and cannot be overwritten.');
  }

  const homeData = await loadTeamSimPlayers(season.id, matchRow.homeTeamId, matchRow.id);
  const awayData = await loadTeamSimPlayers(season.id, matchRow.awayTeamId, matchRow.id);

  const tossWinner =
    config.tossWinnerTeamId ?? (matchRow.seed % 2 === 0 ? matchRow.homeTeamId : matchRow.awayTeamId);
  const tossDecision = config.tossDecision ?? (matchRow.seed % 3 === 0 ? 'bat' : 'bowl');
  const pitchType = config.pitchType ?? (matchRow.pitchType as PitchType);
  const weather = config.weather ?? (matchRow.weather as WeatherCondition);
  const boundarySizeMeters = config.boundarySizeMeters ?? matchRow.boundarySizeMeters;
  const oversLimit = config.oversLimit ?? matchRow.oversLimit;
  const seed = config.seed ?? matchRow.seed;

  const state = createInitialMatchState({
    seed,
    oversLimit,
    maxOversPerBowler: season.rulesJson.maxOversPerBowler ?? 4,
    pitchType,
    weather,
    boundarySizeMeters,
    homeTeamId: matchRow.homeTeamId,
    awayTeamId: matchRow.awayTeamId,
    tossWinnerTeamId: tossWinner,
    tossDecision,
    homeXI: homeData.xiPlayers,
    awayXI: awayData.xiPlayers,
    homeBowlingPoolIds: homeData.bowlingPoolIds,
    awayBowlingPoolIds: awayData.bowlingPoolIds,
    homeImpactPlayerId: homeData.impactPlayer?.id ?? null,
    awayImpactPlayerId: awayData.impactPlayer?.id ?? null,
  });

  // Wipe any prior partial state only if restarting a non-completed match
  await db.transaction(async (tx) => {
    await tx.delete(deliveries).where(eq(deliveries.matchId, matchId));
    await tx.delete(matchInnings).where(eq(matchInnings.matchId, matchId));
    await tx.delete(battingScorecards).where(eq(battingScorecards.matchId, matchId));
    await tx.delete(bowlingScorecards).where(eq(bowlingScorecards.matchId, matchId));
    await tx.delete(partnerships).where(eq(partnerships.matchId, matchId));
    await tx.delete(fallOfWickets).where(eq(fallOfWickets.matchId, matchId));

    const inn1 = state.innings[1]!;
    await tx.insert(matchInnings).values({
      matchId,
      inningsNumber: 1,
      battingTeamId: inn1.battingTeamId,
      bowlingTeamId: inn1.bowlingTeamId,
    });

    await tx
      .update(matches)
      .set({
        venue: config.venue ?? matchRow.venue,
        pitchType,
        weather,
        boundarySizeMeters,
        oversLimit: state.oversLimit,
        seed,
        tossWinnerTeamId: tossWinner,
        tossDecision,
        status: 'live',
        currentInningsNumber: 1,
        liveStateJson: state as unknown as Record<string, unknown>,
        strategyStateJson: state.strategy as unknown as Record<string, unknown>,
      })
      .where(eq(matches.id, matchId));
  });

  return getFullMatchDetail(userId, matchId);
}

async function syncInningsTablesTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  matchId: number,
  state: MatchEngineState,
  newDeliveries: DeliveryEvent[],
) {
  if (newDeliveries.length > 0) {
    await tx
      .insert(deliveries)
      .values(
        newDeliveries.map((d) => ({
          matchId,
          inningsNumber: d.inningsNumber,
          overNumber: d.overNumber,
          ballInOver: d.ballInOver,
          sequenceNumber: d.sequenceNumber,
          strikerId: d.strikerId,
          nonStrikerId: d.nonStrikerId,
          bowlerId: d.bowlerId,
          runsBat: d.runsBat,
          runsExtras: d.runsExtras,
          totalRuns: d.totalRuns,
          extraType: d.extraType,
          isLegal: d.isLegal,
          isWicket: d.isWicket,
          dismissalType: d.dismissalType,
          dismissedPlayerId: d.dismissedPlayerId,
          fielderId: d.fielderId,
          deliveryType: d.deliveryType,
          battingIntent: d.battingIntent,
          bowlingApproach: d.bowlingApproach,
          fieldSetting: d.fieldSetting,
          commentary: d.commentary,
          scoreAfter: d.scoreAfter,
          wicketsAfter: d.wicketsAfter,
        })),
      )
      .onConflictDoNothing();
  }

  for (const inn of Object.values(state.innings)) {
    await tx
      .insert(matchInnings)
      .values({
        matchId,
        inningsNumber: inn.inningsNumber,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        runs: inn.runs,
        wickets: inn.wickets,
        legalBalls: inn.legalBalls,
        extrasTotal: inn.extrasTotal,
        wides: inn.wides,
        noBalls: inn.noBalls,
        byes: inn.byes,
        legByes: inn.legByes,
        penaltyRuns: inn.penaltyRuns,
        powerplayRuns: inn.powerplayRuns,
        powerplayWickets: inn.powerplayWickets,
        middleRuns: inn.middleRuns,
        middleWickets: inn.middleWickets,
        deathRuns: inn.deathRuns,
        deathWickets: inn.deathWickets,
        targetRuns: inn.targetRuns,
        isCompleted: inn.isCompleted,
      })
      .onConflictDoUpdate({
        target: [matchInnings.matchId, matchInnings.inningsNumber],
        set: {
          runs: inn.runs,
          wickets: inn.wickets,
          legalBalls: inn.legalBalls,
          extrasTotal: inn.extrasTotal,
          wides: inn.wides,
          noBalls: inn.noBalls,
          byes: inn.byes,
          legByes: inn.legByes,
          powerplayRuns: inn.powerplayRuns,
          powerplayWickets: inn.powerplayWickets,
          middleRuns: inn.middleRuns,
          middleWickets: inn.middleWickets,
          deathRuns: inn.deathRuns,
          deathWickets: inn.deathWickets,
          targetRuns: inn.targetRuns,
          isCompleted: inn.isCompleted,
        },
      });

    // Upsert batting scorecards
    for (const b of Object.values(inn.battingRows)) {
      await tx
        .insert(battingScorecards)
        .values({
          matchId,
          inningsNumber: inn.inningsNumber,
          teamId: inn.battingTeamId,
          playerId: b.playerId,
          battingOrder: b.battingOrder,
          runs: b.runs,
          balls: b.balls,
          fours: b.fours,
          sixes: b.sixes,
          dotBalls: b.dotBalls,
          isOut: b.isOut,
          dismissalText: b.dismissalText,
          dismissalType: b.dismissalType,
          bowlerId: b.bowlerId,
          fielderId: b.fielderId,
        })
        .onConflictDoUpdate({
          target: [battingScorecards.matchId, battingScorecards.inningsNumber, battingScorecards.playerId],
          set: {
            runs: b.runs,
            balls: b.balls,
            fours: b.fours,
            sixes: b.sixes,
            dotBalls: b.dotBalls,
            isOut: b.isOut,
            dismissalText: b.dismissalText,
            dismissalType: b.dismissalType,
            bowlerId: b.bowlerId,
            fielderId: b.fielderId,
          },
        });
    }

    // Upsert bowling scorecards (only those who bowled or delivered an extra)
    for (const bw of Object.values(inn.bowlingRows)) {
      if (bw.legalBalls === 0 && bw.wides === 0 && bw.noBalls === 0 && bw.runs === 0) continue;
      await tx
        .insert(bowlingScorecards)
        .values({
          matchId,
          inningsNumber: inn.inningsNumber,
          teamId: inn.bowlingTeamId,
          playerId: bw.playerId,
          legalBalls: bw.legalBalls,
          maidens: bw.maidens,
          runs: bw.runs,
          wickets: bw.wickets,
          wides: bw.wides,
          noBalls: bw.noBalls,
          dotBalls: bw.dotBalls,
          foursConceded: bw.foursConceded,
          sixesConceded: bw.sixesConceded,
        })
        .onConflictDoUpdate({
          target: [bowlingScorecards.matchId, bowlingScorecards.inningsNumber, bowlingScorecards.playerId],
          set: {
            legalBalls: bw.legalBalls,
            maidens: bw.maidens,
            runs: bw.runs,
            wickets: bw.wickets,
            wides: bw.wides,
            noBalls: bw.noBalls,
            dotBalls: bw.dotBalls,
            foursConceded: bw.foursConceded,
            sixesConceded: bw.sixesConceded,
          },
        });
    }

    // Replace partnerships & FOW snapshots for this innings cleanly
    await tx
      .delete(partnerships)
      .where(and(eq(partnerships.matchId, matchId), eq(partnerships.inningsNumber, inn.inningsNumber)));
    if (inn.partnerships.length > 0) {
      await tx.insert(partnerships).values(
        inn.partnerships.map((p) => ({
          matchId,
          inningsNumber: inn.inningsNumber,
          wicketNumber: p.wicketNumber,
          batter1Id: p.batter1Id,
          batter2Id: p.batter2Id,
          runs: p.runs,
          balls: p.balls,
          batter1Runs: p.batter1Runs,
          batter2Runs: p.batter2Runs,
          isUnbroken: p.isUnbroken,
        })),
      );
    }

    await tx
      .delete(fallOfWickets)
      .where(and(eq(fallOfWickets.matchId, matchId), eq(fallOfWickets.inningsNumber, inn.inningsNumber)));
    if (inn.fow.length > 0) {
      await tx.insert(fallOfWickets).values(
        inn.fow.map((f) => ({
          matchId,
          inningsNumber: inn.inningsNumber,
          wicketNumber: f.wicketNumber,
          scoreAtFall: f.scoreAtFall,
          legalBallsAtFall: f.legalBallsAtFall,
          dismissedPlayerId: f.dismissedPlayerId,
          dismissalText: f.dismissalText,
        })),
      );
    }
  }
}

export async function recalculateSeasonStandingsTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  seasonId: number,
) {
  const [season] = await tx.select().from(seasons).where(eq(seasons.id, seasonId)).limit(1);
  if (!season) return;
  const rules = season.rulesJson;
  const seasonTeams = await tx
    .select()
    .from(teams)
    .where(eq(teams.ownerUserId, season.ownerUserId))
    .orderBy(asc(teams.id));

  const leagueMatches = await tx
    .select()
    .from(matches)
    .where(and(eq(matches.seasonId, seasonId), eq(matches.stage, 'league')));

  const completedIds = leagueMatches
    .filter((m) => m.status === 'completed' || m.status === 'no_result')
    .map((m) => m.id);

  const inningsRows = completedIds.length
    ? await tx.select().from(matchInnings).where(inArray(matchInnings.matchId, completedIds))
    : [];

  const acc = new Map<
    number,
    {
      teamId: number;
      played: number;
      won: number;
      lost: number;
      tied: number;
      noResult: number;
      points: number;
      runsFor: number;
      ballsFor: number;
      runsAgainst: number;
      ballsAgainst: number;
      highest: number;
      lowest: number;
      wicketsTaken: number;
      homeWins: number;
      homeLosses: number;
      awayWins: number;
      awayLosses: number;
      ppRuns: number;
      midRuns: number;
      deathRuns: number;
      form: string[];
    }
  >();

  for (const t of seasonTeams) {
    acc.set(t.id, {
      teamId: t.id,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      noResult: 0,
      points: 0,
      runsFor: 0,
      ballsFor: 0,
      runsAgainst: 0,
      ballsAgainst: 0,
      highest: 0,
      lowest: 9999,
      wicketsTaken: 0,
      homeWins: 0,
      homeLosses: 0,
      awayWins: 0,
      awayLosses: 0,
      ppRuns: 0,
      midRuns: 0,
      deathRuns: 0,
      form: [],
    });
  }

  const orderedCompleted = leagueMatches
    .filter((m) => m.status === 'completed' || m.status === 'no_result')
    .sort((a, b) => a.matchNumber - b.matchNumber);

  for (const m of orderedCompleted) {
    const h = acc.get(m.homeTeamId);
    const a = acc.get(m.awayTeamId);
    if (!h || !a) continue;

    h.played += 1;
    a.played += 1;

    if (m.status === 'no_result') {
      h.noResult += 1;
      a.noResult += 1;
      h.points += rules.pointsForNoResult;
      a.points += rules.pointsForNoResult;
      h.form.push('NR');
      a.form.push('NR');
      continue;
    }

    if (m.winnerTeamId === m.homeTeamId) {
      h.won += 1;
      h.homeWins += 1;
      h.points += rules.pointsForWin;
      h.form.push('W');
      a.lost += 1;
      a.awayLosses += 1;
      a.points += rules.pointsForLoss;
      a.form.push('L');
    } else if (m.winnerTeamId === m.awayTeamId) {
      a.won += 1;
      a.awayWins += 1;
      a.points += rules.pointsForWin;
      a.form.push('W');
      h.lost += 1;
      h.homeLosses += 1;
      h.points += rules.pointsForLoss;
      h.form.push('L');
    } else {
      h.tied += 1;
      a.tied += 1;
      h.points += rules.pointsForNoResult;
      a.points += rules.pointsForNoResult;
      h.form.push('T');
      a.form.push('T');
    }

    // Use main innings (1 & 2) for official IPL NRR
    const mInn = inningsRows.filter((i) => i.matchId === m.id && i.inningsNumber <= 2);
    const maxBalls = m.oversLimit * 6;
    for (const inn of mInn) {
      const bat = acc.get(inn.battingTeamId);
      const bowl = acc.get(inn.bowlingTeamId);
      // Official IPL NRR rule: if batting team is all out, full quota of overs is used!
      const effectiveBalls = inn.wickets >= 10 ? maxBalls : inn.legalBalls;
      if (bat) {
        bat.runsFor += inn.runs;
        bat.ballsFor += effectiveBalls;
        if (inn.runs > bat.highest) bat.highest = inn.runs;
        if (inn.runs < bat.lowest) bat.lowest = inn.runs;
        bat.ppRuns += inn.powerplayRuns;
        bat.midRuns += inn.middleRuns;
        bat.deathRuns += inn.deathRuns;
      }
      if (bowl) {
        bowl.runsAgainst += inn.runs;
        bowl.ballsAgainst += effectiveBalls;
        bowl.wicketsTaken += inn.wickets;
      }
    }
  }

  const ranked = [...acc.values()].map((r) => ({
    ...r,
    nrr: calculateNRR(r.runsFor, r.ballsFor, r.runsAgainst, r.ballsAgainst),
    lowest: r.lowest === 9999 ? 0 : r.lowest,
  }));

  ranked.sort((x, y) => {
    if (y.points !== x.points) return y.points - x.points;
    if (y.won !== x.won && Math.abs(y.nrr - x.nrr) < 0.0001) return y.won - x.won;
    if (y.nrr !== x.nrr) return y.nrr - x.nrr;
    return y.runsFor - x.runsFor;
  });

  for (let i = 0; i < ranked.length; i++) {
    const r = ranked[i]!;
    const formLast5 = r.form.slice(-5);
    await tx
      .insert(pointsTable)
      .values({
        seasonId,
        teamId: r.teamId,
        position: i + 1,
        played: r.played,
        won: r.won,
        lost: r.lost,
        tied: r.tied,
        noResult: r.noResult,
        points: r.points,
        nrr: r.nrr,
        runsFor: r.runsFor,
        oversForBalls: r.ballsFor,
        runsAgainst: r.runsAgainst,
        oversAgainstBalls: r.ballsAgainst,
        formJson: formLast5,
        qualified: i < 4 && r.played > 0,
      })
      .onConflictDoUpdate({
        target: [pointsTable.seasonId, pointsTable.teamId],
        set: {
          position: i + 1,
          played: r.played,
          won: r.won,
          lost: r.lost,
          tied: r.tied,
          noResult: r.noResult,
          points: r.points,
          nrr: r.nrr,
          runsFor: r.runsFor,
          oversForBalls: r.ballsFor,
          runsAgainst: r.runsAgainst,
          oversAgainstBalls: r.ballsAgainst,
          formJson: formLast5,
          qualified: i < 4 && r.played > 0,
        },
      });

    await tx
      .insert(teamSeasonStats)
      .values({
        seasonId,
        teamId: r.teamId,
        matchesPlayed: r.played,
        wins: r.won,
        losses: r.lost,
        ties: r.tied,
        noResults: r.noResult,
        points: r.points,
        runsFor: r.runsFor,
        ballsFacedFor: r.ballsFor,
        runsAgainst: r.runsAgainst,
        ballsBowledAgainst: r.ballsAgainst,
        netRunRate: r.nrr,
        highestScore: r.highest,
        lowestScore: r.lowest,
        totalWicketsTaken: r.wicketsTaken,
        homeWins: r.homeWins,
        homeLosses: r.homeLosses,
        awayWins: r.awayWins,
        awayLosses: r.awayLosses,
        powerplayRunsFor: r.ppRuns,
        middleRunsFor: r.midRuns,
        deathRunsFor: r.deathRuns,
        recentFormJson: formLast5,
      })
      .onConflictDoUpdate({
        target: [teamSeasonStats.seasonId, teamSeasonStats.teamId],
        set: {
          matchesPlayed: r.played,
          wins: r.won,
          losses: r.lost,
          ties: r.tied,
          noResults: r.noResult,
          points: r.points,
          runsFor: r.runsFor,
          ballsFacedFor: r.ballsFor,
          runsAgainst: r.runsAgainst,
          ballsBowledAgainst: r.ballsAgainst,
          netRunRate: r.nrr,
          highestScore: r.highest,
          lowestScore: r.lowest,
          totalWicketsTaken: r.wicketsTaken,
          homeWins: r.homeWins,
          homeLosses: r.homeLosses,
          awayWins: r.awayWins,
          awayLosses: r.awayLosses,
          powerplayRunsFor: r.ppRuns,
          middleRunsFor: r.midRuns,
          deathRunsFor: r.deathRuns,
          recentFormJson: formLast5,
        },
      });
  }

  // Auto-generate playoffs if all league matches completed!
  const remainingLeague = leagueMatches.filter((m) => m.status !== 'completed' && m.status !== 'no_result');
  if (leagueMatches.length > 0 && remainingLeague.length === 0 && ranked.length >= 4 && season.status === 'league') {
    await generateOrAdvancePlayoffsTx(tx, seasonId, ranked.slice(0, 4).map((r) => r.teamId));
  }
}

export async function generateOrAdvancePlayoffsTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  seasonId: number,
  topFourTeamIds?: number[],
) {
  const [season] = await tx.select().from(seasons).where(eq(seasons.id, seasonId)).limit(1);
  if (!season) return;

  let top4 = topFourTeamIds;
  if (!top4 || top4.length < 4) {
    const pt = await tx
      .select()
      .from(pointsTable)
      .where(eq(pointsTable.seasonId, seasonId))
      .orderBy(asc(pointsTable.position));
    top4 = pt.slice(0, 4).map((r) => r.teamId);
  }
  if (top4.length < 4) return;

  const existingMatches = await tx
    .select()
    .from(matches)
    .where(eq(matches.seasonId, seasonId));
  let maxNum = existingMatches.reduce((m, r) => Math.max(m, r.matchNumber), 0);

  const ensurePlayoffMatch = async (
    round: 'qualifier_1' | 'eliminator' | 'qualifier_2' | 'final',
    teamAId: number,
    teamBId: number,
    venue: string,
    daysOffset: number,
  ) => {
    const [po] = await tx
      .select()
      .from(tournamentPlayoffs)
      .where(and(eq(tournamentPlayoffs.seasonId, seasonId), eq(tournamentPlayoffs.round, round)))
      .limit(1);
    if (po && po.matchId) return;

    maxNum += 1;
    const d = new Date(`${season.year}-05-19T14:00:00Z`);
    d.setDate(d.getDate() + daysOffset);
    const [created] = await tx
      .insert(matches)
      .values({
        seasonId,
        matchNumber: maxNum,
        stage: round,
        homeTeamId: teamAId,
        awayTeamId: teamBId,
        venue,
        scheduledDate: d.toISOString().slice(0, 10),
        pitchType: 'Balanced pitch',
        weather: 'Dew conditions',
        boundarySizeMeters: 68,
        oversLimit: season.oversPerInnings,
        seed: ((seasonId * 100003) + maxNum * 7919 + 99991) >>> 0,
        status: 'scheduled',
        currentInningsNumber: 1,
      })
      .returning();

    await tx
      .insert(tournamentPlayoffs)
      .values({
        seasonId,
        round,
        matchId: created!.id,
        teamAId,
        teamBId,
        status: 'scheduled',
      })
      .onConflictDoUpdate({
        target: [tournamentPlayoffs.seasonId, tournamentPlayoffs.round],
        set: {
          matchId: created!.id,
          teamAId,
          teamBId,
          status: 'scheduled',
        },
      });
  };

  await tx.update(seasons).set({ status: 'playoffs' }).where(eq(seasons.id, seasonId));

  // Create Q1 (1 vs 2) and Eliminator (3 vs 4)
  await ensurePlayoffMatch('qualifier_1', top4[0]!, top4[1]!, 'Narendra Modi Stadium, Ahmedabad', 0);
  await ensurePlayoffMatch('eliminator', top4[2]!, top4[3]!, 'Narendra Modi Stadium, Ahmedabad', 1);

  const poRows = await tx
    .select()
    .from(tournamentPlayoffs)
    .where(eq(tournamentPlayoffs.seasonId, seasonId));
  const q1 = poRows.find((r) => r.round === 'qualifier_1');
  const el = poRows.find((r) => r.round === 'eliminator');
  const q2 = poRows.find((r) => r.round === 'qualifier_2');
  const fn = poRows.find((r) => r.round === 'final');

  if (q1?.loserTeamId && el?.winnerTeamId && !q2?.matchId) {
    await ensurePlayoffMatch('qualifier_2', q1.loserTeamId, el.winnerTeamId, 'M. A. Chidambaram Stadium, Chennai', 3);
  }
  if (q1?.winnerTeamId && q2?.winnerTeamId && !fn?.matchId) {
    await ensurePlayoffMatch('final', q1.winnerTeamId, q2.winnerTeamId, 'M. A. Chidambaram Stadium, Chennai', 5);
  }
}

export async function recalculateSeasonPlayerStatsTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  seasonId: number,
) {
  const pmRows = await tx
    .select()
    .from(playerMatchStats)
    .where(eq(playerMatchStats.seasonId, seasonId));

  const resRows = await tx
    .select()
    .from(matchResults)
    .where(eq(matchResults.seasonId, seasonId));

  const potmCount = new Map<number, number>();
  for (const r of resRows) {
    if (r.playerOfMatchId) {
      potmCount.set(r.playerOfMatchId, (potmCount.get(r.playerOfMatchId) ?? 0) + 1);
    }
  }

  const agg = new Map<number, typeof playerSeasonStats.$inferInsert>();
  for (const pm of pmRows) {
    let row = agg.get(pm.playerId);
    if (!row) {
      row = {
        seasonId,
        teamId: pm.teamId,
        playerId: pm.playerId,
        matches: 0,
        inningsBatted: 0,
        runs: 0,
        ballsFaced: 0,
        highestScore: 0,
        highestNotOut: false,
        fours: 0,
        sixes: 0,
        fifties: 0,
        hundreds: 0,
        notOuts: 0,
        ducks: 0,
        inningsBowled: 0,
        legalBallsBowled: 0,
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        dotBalls: 0,
        bestBowlingWickets: 0,
        bestBowlingRuns: 999,
        fourWicketHauls: 0,
        fiveWicketHauls: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
        potmAwards: potmCount.get(pm.playerId) ?? 0,
        mvpPoints: 0,
      };
      agg.set(pm.playerId, row);
    }

    row.matches = (row.matches ?? 0) + 1;
    if (pm.didBat) {
      row.inningsBatted = (row.inningsBatted ?? 0) + 1;
      row.runs = (row.runs ?? 0) + pm.runsScored;
      row.ballsFaced = (row.ballsFaced ?? 0) + pm.ballsFaced;
      row.fours = (row.fours ?? 0) + pm.fours;
      row.sixes = (row.sixes ?? 0) + pm.sixes;
      if (pm.notOut) row.notOuts = (row.notOuts ?? 0) + 1;
      if (pm.runsScored === 0 && !pm.notOut) row.ducks = (row.ducks ?? 0) + 1;
      if (pm.runsScored >= 100) row.hundreds = (row.hundreds ?? 0) + 1;
      else if (pm.runsScored >= 50) row.fifties = (row.fifties ?? 0) + 1;
      if (
        pm.runsScored > (row.highestScore ?? 0) ||
        (pm.runsScored === (row.highestScore ?? 0) && pm.notOut && !row.highestNotOut)
      ) {
        row.highestScore = pm.runsScored;
        row.highestNotOut = pm.notOut;
      }
    }
    if (pm.didBowl) {
      row.inningsBowled = (row.inningsBowled ?? 0) + 1;
      row.legalBallsBowled = (row.legalBallsBowled ?? 0) + pm.legalBallsBowled;
      row.runsConceded = (row.runsConceded ?? 0) + pm.runsConceded;
      row.wickets = (row.wickets ?? 0) + pm.wickets;
      row.maidens = (row.maidens ?? 0) + pm.maidens;
      row.dotBalls = (row.dotBalls ?? 0) + pm.dotBalls;
      if (pm.wickets >= 5) row.fiveWicketHauls = (row.fiveWicketHauls ?? 0) + 1;
      else if (pm.wickets >= 4) row.fourWicketHauls = (row.fourWicketHauls ?? 0) + 1;

      if (
        pm.wickets > (row.bestBowlingWickets ?? 0) ||
        (pm.wickets === (row.bestBowlingWickets ?? 0) && pm.runsConceded < (row.bestBowlingRuns ?? 999))
      ) {
        row.bestBowlingWickets = pm.wickets;
        row.bestBowlingRuns = pm.runsConceded;
      }
    }
    row.catches = (row.catches ?? 0) + pm.catches;
    row.runOuts = (row.runOuts ?? 0) + pm.runOuts;
    row.stumpings = (row.stumpings ?? 0) + pm.stumpings;
    row.mvpPoints = Math.round(((row.mvpPoints ?? 0) + pm.mvpPoints) * 10) / 10;
  }

  await tx.delete(playerSeasonStats).where(eq(playerSeasonStats.seasonId, seasonId));
  const values = [...agg.values()].map((r) => ({
    ...r,
    bestBowlingRuns: r.bestBowlingRuns === 999 ? 0 : (r.bestBowlingRuns ?? 0),
  }));
  if (values.length > 0) {
    await tx.insert(playerSeasonStats).values(values);
  }

  // Update season cap leaders
  const byRuns = [...values].sort((a, b) => (b.runs ?? 0) - (a.runs ?? 0));
  const byWickets = [...values].sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0) || (a.runsConceded ?? 0) - (b.runsConceded ?? 0));
  const byMvp = [...values].sort((a, b) => (b.mvpPoints ?? 0) - (a.mvpPoints ?? 0));

  await tx
    .update(seasons)
    .set({
      orangeCapPlayerId: byRuns[0]?.runs ? byRuns[0].playerId : null,
      purpleCapPlayerId: byWickets[0]?.wickets ? byWickets[0].playerId : null,
      mvpPlayerId: byMvp[0]?.mvpPoints ? byMvp[0].playerId : null,
    })
    .where(eq(seasons.id, seasonId));
}

async function finalizeCompletedMatchTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  matchRow: typeof matches.$inferSelect,
  state: MatchEngineState,
) {
  // Prevent double-counting!
  const [existingRes] = await tx
    .select()
    .from(matchResults)
    .where(eq(matchResults.matchId, matchRow.id))
    .limit(1);
  if (existingRes) return;

  const loserTeamId =
    state.winnerTeamId === matchRow.homeTeamId
      ? matchRow.awayTeamId
      : state.winnerTeamId === matchRow.awayTeamId
        ? matchRow.homeTeamId
        : null;

  // Compute player match stats from main innings (1 & 2) + fielding credits
  const statsMap = new Map<
    number,
    {
      teamId: number;
      didBat: boolean;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      notOut: boolean;
      didBowl: boolean;
      wickets: number;
      legalBallsBowled: number;
      runsConceded: number;
      maidens: number;
      dotBalls: number;
      catches: number;
      runOuts: number;
      stumpings: number;
    }
  >();

  const ensureStat = (playerId: number, teamId: number) => {
    let s = statsMap.get(playerId);
    if (!s) {
      s = {
        teamId,
        didBat: false,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        notOut: true,
        didBowl: false,
        wickets: 0,
        legalBallsBowled: 0,
        runsConceded: 0,
        maidens: 0,
        dotBalls: 0,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
      };
      statsMap.set(playerId, s);
    }
    return s;
  };

  for (const inn of Object.values(state.innings)) {
    if (inn.inningsNumber > 2) continue; // Super over does not inflate main career stats
    for (const b of Object.values(inn.battingRows)) {
      const s = ensureStat(b.playerId, inn.battingTeamId);
      if (b.balls > 0 || b.isOut || b.runs > 0) {
        s.didBat = true;
        s.runs += b.runs;
        s.balls += b.balls;
        s.fours += b.fours;
        s.sixes += b.sixes;
        s.notOut = !b.isOut;
      }
      if (b.isOut && b.fielderId) {
        const fielderStat = ensureStat(b.fielderId, inn.bowlingTeamId);
        if (b.dismissalType === 'Caught' || b.dismissalType === 'Caught and bowled') fielderStat.catches += 1;
        else if (b.dismissalType === 'Run out') fielderStat.runOuts += 1;
        else if (b.dismissalType === 'Stumped') fielderStat.stumpings += 1;
      }
    }
    for (const bw of Object.values(inn.bowlingRows)) {
      const s = ensureStat(bw.playerId, inn.bowlingTeamId);
      if (bw.legalBalls > 0 || bw.wides > 0 || bw.noBalls > 0) {
        s.didBowl = true;
        s.wickets += bw.wickets;
        s.legalBallsBowled += bw.legalBalls;
        s.runsConceded += bw.runs;
        s.maidens += bw.maidens;
        s.dotBalls += bw.dotBalls;
      }
    }
  }

  let potmId: number | null = null;
  let potmPts = -1;

  const pmValues = [...statsMap.entries()].map(([playerId, s]) => {
    const mvp = calculateMvpPoints({
      runs: s.runs,
      fours: s.fours,
      sixes: s.sixes,
      wickets: s.wickets,
      maidens: s.maidens,
      dotBalls: s.dotBalls,
      catches: s.catches,
      runOuts: s.runOuts,
      stumpings: s.stumpings,
      ballsFaced: s.balls,
      runsConceded: s.runsConceded,
      legalBallsBowled: s.legalBallsBowled,
    }) + (s.teamId === state.winnerTeamId ? 4 : 0);

    if (mvp > potmPts) {
      potmPts = mvp;
      potmId = playerId;
    }

    return {
      seasonId: matchRow.seasonId,
      matchId: matchRow.id,
      teamId: s.teamId,
      playerId,
      didBat: s.didBat,
      runsScored: s.runs,
      ballsFaced: s.balls,
      fours: s.fours,
      sixes: s.sixes,
      notOut: s.notOut,
      didBowl: s.didBowl,
      wickets: s.wickets,
      legalBallsBowled: s.legalBallsBowled,
      runsConceded: s.runsConceded,
      maidens: s.maidens,
      dotBalls: s.dotBalls,
      catches: s.catches,
      runOuts: s.runOuts,
      stumpings: s.stumpings,
      mvpPoints: mvp,
    };
  });

  if (pmValues.length > 0) {
    await tx.insert(playerMatchStats).values(pmValues).onConflictDoNothing();
  }

  const allTeams = await tx
    .select()
    .from(teams)
    .where(inArray(teams.id, [matchRow.homeTeamId, matchRow.awayTeamId]));
  const winnerTeam = allTeams.find((t) => t.id === state.winnerTeamId);
  const summary = winnerTeam ? `${winnerTeam.name} ${state.marginText}` : state.marginText;

  await tx.insert(matchResults).values({
    seasonId: matchRow.seasonId,
    matchId: matchRow.id,
    winnerTeamId: state.winnerTeamId,
    loserTeamId,
    resultType: state.resultType ?? 'win',
    marginText: state.marginText,
    playerOfMatchId: potmId,
  });

  if (potmId) {
    const potmStat = statsMap.get(potmId);
    const label = potmStat ? `${potmStat.runs} (${potmStat.balls}) · ${potmStat.wickets}/${potmStat.runsConceded}` : '';
    await tx.insert(playerAwards).values({
      seasonId: matchRow.seasonId,
      matchId: matchRow.id,
      playerId: potmId,
      awardType: 'potm',
      valueLabel: label,
    });
  }

  await tx
    .update(matches)
    .set({
      status: 'completed',
      winnerTeamId: state.winnerTeamId,
      marginText: state.marginText,
      resultSummary: summary,
      playerOfMatchId: potmId,
      superOverPlayed: state.superOverPlayed,
      completedAt: new Date(),
    })
    .where(eq(matches.id, matchRow.id));

  // Playoff progression if this match is a playoff round
  if (matchRow.stage !== 'league') {
    await tx
      .update(tournamentPlayoffs)
      .set({
        winnerTeamId: state.winnerTeamId,
        loserTeamId,
        status: 'completed',
      })
      .where(and(eq(tournamentPlayoffs.seasonId, matchRow.seasonId), eq(tournamentPlayoffs.round, matchRow.stage)));

    if (matchRow.stage === 'final' && state.winnerTeamId) {
      const [season] = await tx.select().from(seasons).where(eq(seasons.id, matchRow.seasonId)).limit(1);
      await tx
        .update(seasons)
        .set({
          status: 'completed',
          championTeamId: state.winnerTeamId,
          runnerUpTeamId: loserTeamId,
        })
        .where(eq(seasons.id, matchRow.seasonId));

      // Increment franchise championship history
      const [champ] = await tx.select().from(teams).where(eq(teams.id, state.winnerTeamId)).limit(1);
      if (champ && season) {
        const yearStr = String(season.year);
        const existingYears = champ.championshipYears ? champ.championshipYears.split(',').map((s) => s.trim()).filter(Boolean) : [];
        if (!existingYears.includes(yearStr)) {
          existingYears.push(yearStr);
          await tx
            .update(teams)
            .set({ titlesWon: champ.titlesWon + 1, championshipYears: existingYears.join(', ') })
            .where(eq(teams.id, champ.id));
        }
      }
    } else {
      await generateOrAdvancePlayoffsTx(tx, matchRow.seasonId);
    }
  }

  await recalculateSeasonStandingsTx(tx, matchRow.seasonId);
  await recalculateSeasonPlayerStatsTx(tx, matchRow.seasonId);
}

export async function advanceMatchSimulation(
  userId: number,
  matchId: number,
  options: {
    mode: 'ball' | 'over' | 'innings' | 'match' | 'next_innings' | 'super_over';
    strategy?: Partial<SimStrategy>;
  },
) {
  const [matchRow] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
  if (!matchRow) throw new Error('NOT_FOUND: Match not found.');
  await assertSeasonOwner(userId, matchRow.seasonId);

  if (matchRow.status === 'completed') {
    throw new Error('Match is already completed.');
  }

  if (!matchRow.liveStateJson) {
    await startOrSetupMatch(userId, matchId, {});
    const [reloaded] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
    if (!reloaded || !reloaded.liveStateJson) throw new Error('Could not initialize match state.');
    matchRow.liveStateJson = reloaded.liveStateJson;
  }

  const homeData = await loadTeamSimPlayers(matchRow.seasonId, matchRow.homeTeamId, matchRow.id);
  const awayData = await loadTeamSimPlayers(matchRow.seasonId, matchRow.awayTeamId, matchRow.id);

  let state = matchRow.liveStateJson as unknown as MatchEngineState;
  if (options.strategy) {
    state = { ...state, strategy: { ...state.strategy, ...options.strategy } };
  }

  const getBatBowl = (st: MatchEngineState) => {
    const inn = st.innings[st.currentInningsNumber]!;
    const battingPlayers = inn.battingTeamId === matchRow.homeTeamId ? homeData.xiPlayers : awayData.xiPlayers;
    const bowlingPlayers = inn.bowlingTeamId === matchRow.homeTeamId ? homeData.xiPlayers : awayData.xiPlayers;
    return { inn, battingPlayers, bowlingPlayers };
  };

  if (options.mode === 'next_innings' || options.mode === 'super_over') {
    state = startNextInnings({
      state,
      homeXI: homeData.xiPlayers,
      awayXI: awayData.xiPlayers,
      homeBowlingPoolIds: homeData.bowlingPoolIds,
      awayBowlingPoolIds: awayData.bowlingPoolIds,
      isSuperOver: options.mode === 'super_over',
    });
    await db.transaction(async (tx) => {
      await syncInningsTablesTx(tx, matchId, state, []);
      await tx
        .update(matches)
        .set({
          currentInningsNumber: state.currentInningsNumber,
          liveStateJson: state as unknown as Record<string, unknown>,
          strategyStateJson: state.strategy as unknown as Record<string, unknown>,
          status: 'live',
        })
        .where(eq(matches.id, matchId));
    });
    return getFullMatchDetail(userId, matchId);
  }

  const newDeliveries: DeliveryEvent[] = [];
  const startInnings = state.currentInningsNumber;
  const startOver = Math.floor((state.innings[startInnings]?.legalBalls ?? 0) / 6);

  // Guard loop cap so simulation can never infinite-loop
  let steps = 0;
  const maxSteps = options.mode === 'ball' ? 1 : options.mode === 'over' ? 24 : options.mode === 'innings' ? 200 : 450;

  while (steps < maxSteps && !state.matchComplete) {
    if (state.awaitingNextInnings) {
      if (options.mode === 'match') {
        state = startNextInnings({
          state,
          homeXI: homeData.xiPlayers,
          awayXI: awayData.xiPlayers,
          homeBowlingPoolIds: homeData.bowlingPoolIds,
          awayBowlingPoolIds: awayData.bowlingPoolIds,
        });
        continue;
      }
      break;
    }

    if (state.awaitingSuperOver) {
      if (options.mode === 'match') {
        state = startNextInnings({
          state,
          homeXI: homeData.xiPlayers,
          awayXI: awayData.xiPlayers,
          homeBowlingPoolIds: homeData.bowlingPoolIds,
          awayBowlingPoolIds: awayData.bowlingPoolIds,
          isSuperOver: true,
        });
        continue;
      }
      break;
    }

    const { inn, battingPlayers, bowlingPlayers } = getBatBowl(state);
    if (state.awaitingDecision && options.mode === 'ball' && steps === 0) {
      // Allow user to proceed directly with current/overridden decision
      state.awaitingDecision = false;
    } else if (state.awaitingDecision && options.mode === 'over' && steps === 0) {
      state.awaitingDecision = false;
    } else if (state.awaitingDecision && (options.mode === 'innings' || options.mode === 'match')) {
      state.awaitingDecision = false;
      state.strategy.nextBowlerId = chooseDefaultNextBowler(state, inn, bowlingPlayers);
      state.strategy.battingIntent = suggestAutoIntent(state, inn);
    }

    const res = simulateNextDelivery({
      state,
      battingPlayers,
      bowlingPlayers,
    });
    state = res.state;
    newDeliveries.push(res.delivery);
    steps += 1;

    if (options.mode === 'ball') break;
    if (options.mode === 'over') {
      const updatedInn = state.innings[startInnings]!;
      const nowOver = Math.floor(updatedInn.legalBalls / 6);
      if (nowOver > startOver || updatedInn.isCompleted || state.awaitingDecision) break;
    }
    if (options.mode === 'innings') {
      if (state.innings[startInnings]?.isCompleted) break;
    }
  }

  await db.transaction(async (tx) => {
    await syncInningsTablesTx(tx, matchId, state, newDeliveries);
    await tx
      .update(matches)
      .set({
        currentInningsNumber: state.currentInningsNumber,
        liveStateJson: state as unknown as Record<string, unknown>,
        strategyStateJson: state.strategy as unknown as Record<string, unknown>,
        status: state.matchComplete ? 'completed' : 'live',
      })
      .where(eq(matches.id, matchId));

    if (state.matchComplete) {
      await finalizeCompletedMatchTx(tx, matchRow, state);
    }
  });

  return getFullMatchDetail(userId, matchId);
}

export async function updateMatchStrategyAndSub(
  userId: number,
  matchId: number,
  payload: {
    strategy?: Partial<SimStrategy>;
    impactSub?: { teamId: number; playerOutId: number; playerInId: number };
    status?: 'live' | 'paused';
  },
) {
  const [matchRow] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
  if (!matchRow) throw new Error('NOT_FOUND: Match not found.');
  await assertSeasonOwner(userId, matchRow.seasonId);

  if (!matchRow.liveStateJson) {
    throw new Error('Match has not started yet.');
  }

  const state = structuredClone(matchRow.liveStateJson) as unknown as MatchEngineState;

  if (payload.strategy) {
    state.strategy = { ...state.strategy, ...payload.strategy };
    const inn = state.innings[state.currentInningsNumber];
    if (inn && inn.legalBalls % 6 === 0 && payload.strategy.nextBowlerId) {
      inn.currentBowlerId = payload.strategy.nextBowlerId;
    }
  }

  if (payload.impactSub) {
    const { teamId, playerOutId, playerInId } = payload.impactSub;
    const isHome = teamId === matchRow.homeTeamId;
    if ((isHome && state.homeImpactUsed) || (!isHome && state.awayImpactUsed)) {
      throw new Error('Impact Player has already been used for this team.');
    }
    const [playerIn] = await db.select().from(players).where(eq(players.id, playerInId)).limit(1);
    if (!playerIn) throw new Error('Impact player not found.');

    const inn = state.innings[state.currentInningsNumber]!;
    if (inn.battingTeamId === teamId) {
      const idx = inn.battingOrderIds.indexOf(playerOutId);
      if (idx >= 0) inn.battingOrderIds[idx] = playerInId;
      inn.battingRows[playerInId] = {
        playerId: playerIn.id,
        name: playerIn.name,
        battingOrder: idx >= 0 ? idx + 1 : Object.keys(inn.battingRows).length + 1,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        dotBalls: 0,
        isOut: false,
        dismissalText: 'not out (Impact Sub)',
        dismissalType: null,
        bowlerId: null,
        fielderId: null,
      };
    } else if (inn.bowlingTeamId === teamId) {
      inn.bowlingPoolIds.push(playerInId);
      inn.bowlingRows[playerInId] = {
        playerId: playerIn.id,
        name: playerIn.name,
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
    if (isHome) state.homeImpactUsed = true;
    else state.awayImpactUsed = true;
  }

  await db
    .update(matches)
    .set({
      liveStateJson: state as unknown as Record<string, unknown>,
      strategyStateJson: state.strategy as unknown as Record<string, unknown>,
      ...(payload.status ? { status: payload.status } : {}),
    })
    .where(eq(matches.id, matchId));

  return getFullMatchDetail(userId, matchId);
}

export async function getFullMatchDetail(userId: number, matchId: number) {
  const [matchRow] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
  if (!matchRow) throw new Error('NOT_FOUND: Match not found.');
  await assertSeasonOwner(userId, matchRow.seasonId);

  const [homeTeam] = await db.select().from(teams).where(eq(teams.id, matchRow.homeTeamId)).limit(1);
  const [awayTeam] = await db.select().from(teams).where(eq(teams.id, matchRow.awayTeamId)).limit(1);
  const inningsList = await db
    .select()
    .from(matchInnings)
    .where(eq(matchInnings.matchId, matchId))
    .orderBy(asc(matchInnings.inningsNumber));
  const deliveryRows = await db
    .select()
    .from(deliveries)
    .where(eq(deliveries.matchId, matchId))
    .orderBy(desc(deliveries.inningsNumber), desc(deliveries.sequenceNumber))
    .limit(260);
  const batRows = await db
    .select({
      card: battingScorecards,
      playerName: players.name,
      playerRole: players.role,
    })
    .from(battingScorecards)
    .innerJoin(players, eq(battingScorecards.playerId, players.id))
    .where(eq(battingScorecards.matchId, matchId))
    .orderBy(asc(battingScorecards.inningsNumber), asc(battingScorecards.battingOrder));
  const bowlRows = await db
    .select({
      card: bowlingScorecards,
      playerName: players.name,
      bowlingStyle: players.bowlingStyle,
    })
    .from(bowlingScorecards)
    .innerJoin(players, eq(bowlingScorecards.playerId, players.id))
    .where(eq(bowlingScorecards.matchId, matchId))
    .orderBy(asc(bowlingScorecards.inningsNumber), asc(bowlingScorecards.id));
  const partRows = await db
    .select()
    .from(partnerships)
    .where(eq(partnerships.matchId, matchId))
    .orderBy(asc(partnerships.inningsNumber), asc(partnerships.wicketNumber));
  const fowRows = await db
    .select({
      row: fallOfWickets,
      playerName: players.name,
    })
    .from(fallOfWickets)
    .innerJoin(players, eq(fallOfWickets.dismissedPlayerId, players.id))
    .where(eq(fallOfWickets.matchId, matchId))
    .orderBy(asc(fallOfWickets.inningsNumber), asc(fallOfWickets.wicketNumber));

  const homeXi = await loadTeamSimPlayers(matchRow.seasonId, matchRow.homeTeamId, matchRow.id).catch(() => null);
  const awayXi = await loadTeamSimPlayers(matchRow.seasonId, matchRow.awayTeamId, matchRow.id).catch(() => null);

  let playerOfMatchName: string | null = null;
  if (matchRow.playerOfMatchId) {
    const [p] = await db.select({ name: players.name }).from(players).where(eq(players.id, matchRow.playerOfMatchId)).limit(1);
    playerOfMatchName = p?.name ?? null;
  }

  return {
    match: { ...matchRow, playerOfMatchName },
    homeTeam,
    awayTeam,
    innings: inningsList,
    deliveries: deliveryRows,
    battingScorecards: batRows.map((r) => ({ ...r.card, playerName: r.playerName, playerRole: r.playerRole })),
    bowlingScorecards: bowlRows.map((r) => ({ ...r.card, playerName: r.playerName, bowlingStyle: r.bowlingStyle })),
    partnerships: partRows,
    fallOfWickets: fowRows.map((r) => ({ ...r.row, playerName: r.playerName })),
    homeXi: homeXi?.xiPlayers ?? [],
    awayXi: awayXi?.xiPlayers ?? [],
    homeImpactPlayer: homeXi?.impactPlayer ?? null,
    awayImpactPlayer: awayXi?.impactPlayer ?? null,
  };
}

export async function validateAndSavePlayingXi(
  userId: number,
  seasonId: number,
  teamId: number,
  payload: {
    matchId?: number | null;
    playerIds: number[];
    impactPlayerId: number | null;
    captainId: number;
    viceCaptainId: number;
    wicketkeeperId: number;
    primaryBowlerIds: number[];
  },
) {
  await assertSeasonOwner(userId, seasonId);
  await assertTeamOwner(userId, teamId);

  const uniqueIds = [...new Set(payload.playerIds)];
  if (uniqueIds.length !== 11) {
    throw new Error('VALIDATION: Playing XI must contain exactly 11 unique starting players.');
  }

  const squad = await db
    .select({ player: players })
    .from(teamSquads)
    .innerJoin(players, eq(teamSquads.playerId, players.id))
    .where(and(eq(teamSquads.seasonId, seasonId), eq(teamSquads.teamId, teamId)));
  const squadMap = new Map(squad.map((s) => [s.player.id, s.player]));

  for (const id of uniqueIds) {
    if (!squadMap.has(id)) {
      throw new Error('VALIDATION: Every Playing XI player must belong to this team squad.');
    }
  }

  const overseasCount = uniqueIds.filter((id) => squadMap.get(id)?.isOverseas).length;
  if (overseasCount > 4) {
    throw new Error(`VALIDATION: Maximum 4 overseas players allowed in Playing XI (selected ${overseasCount}).`);
  }

  if (!uniqueIds.includes(payload.captainId)) {
    throw new Error('VALIDATION: Captain must be in the Playing XI.');
  }
  if (!uniqueIds.includes(payload.viceCaptainId)) {
    throw new Error('VALIDATION: Vice-captain must be in the Playing XI.');
  }
  if (!uniqueIds.includes(payload.wicketkeeperId)) {
    throw new Error('VALIDATION: Designated wicketkeeper must be in the Playing XI.');
  }

  if (payload.impactPlayerId) {
    if (!squadMap.has(payload.impactPlayerId)) {
      throw new Error('VALIDATION: Impact player must belong to this team squad.');
    }
    if (uniqueIds.includes(payload.impactPlayerId)) {
      throw new Error('VALIDATION: Impact player cannot already be in the starting XI.');
    }
  }

  const validBowlers = [...new Set(payload.primaryBowlerIds)].filter((id) => uniqueIds.includes(id));
  if (validBowlers.length < 5) {
    throw new Error('VALIDATION: Please select at least 5 primary bowling options from the Playing XI.');
  }

  const matchIdVal = payload.matchId ?? null;
  const existing = await db
    .select()
    .from(playingXis)
    .where(
      and(
        eq(playingXis.seasonId, seasonId),
        eq(playingXis.teamId, teamId),
        matchIdVal ? eq(playingXis.matchId, matchIdVal) : sql`${playingXis.matchId} IS NULL`,
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    const [updated] = await db
      .update(playingXis)
      .set({
        playerIdsJson: uniqueIds,
        impactPlayerId: payload.impactPlayerId,
        captainId: payload.captainId,
        viceCaptainId: payload.viceCaptainId,
        wicketkeeperId: payload.wicketkeeperId,
        primaryBowlerIdsJson: validBowlers.slice(0, 6),
        updatedAt: new Date(),
      })
      .where(eq(playingXis.id, existing[0]!.id))
      .returning();
    return updated!;
  }

  const [created] = await db
    .insert(playingXis)
    .values({
      seasonId,
      teamId,
      matchId: matchIdVal,
      playerIdsJson: uniqueIds,
      impactPlayerId: payload.impactPlayerId,
      captainId: payload.captainId,
      viceCaptainId: payload.viceCaptainId,
      wicketkeeperId: payload.wicketkeeperId,
      primaryBowlerIdsJson: validBowlers.slice(0, 6),
    })
    .returning();
  return created!;
}

export async function getSeasonSnapshot(userId: number, seasonId: number) {
  const season = await assertSeasonOwner(userId, seasonId);
  const teamRows = await db
    .select()
    .from(teams)
    .where(eq(teams.ownerUserId, userId))
    .orderBy(asc(teams.id));
  const ptRows = await db
    .select()
    .from(pointsTable)
    .where(eq(pointsTable.seasonId, seasonId))
    .orderBy(asc(pointsTable.position));
  const tssRows = await db
    .select()
    .from(teamSeasonStats)
    .where(eq(teamSeasonStats.seasonId, seasonId));
  const matchRows = await db
    .select()
    .from(matches)
    .where(eq(matches.seasonId, seasonId))
    .orderBy(asc(matches.matchNumber));
  const playoffRows = await db
    .select()
    .from(tournamentPlayoffs)
    .where(eq(tournamentPlayoffs.seasonId, seasonId));
  const pssRows = await db
    .select({
      stat: playerSeasonStats,
      player: players,
    })
    .from(playerSeasonStats)
    .innerJoin(players, eq(playerSeasonStats.playerId, players.id))
    .where(eq(playerSeasonStats.seasonId, seasonId));
  const squadRows = await db
    .select({
      squad: teamSquads,
      player: players,
    })
    .from(teamSquads)
    .innerJoin(players, eq(teamSquads.playerId, players.id))
    .where(eq(teamSquads.seasonId, seasonId));
  const xiRows = await db
    .select()
    .from(playingXis)
    .where(and(eq(playingXis.seasonId, seasonId), sql`${playingXis.matchId} IS NULL`));

  const teamMap = new Map(teamRows.map((t) => [t.id, t]));
  const standings = ptRows.map((r) => ({
    ...r,
    team: teamMap.get(r.teamId),
  }));

  const leaderboards = pssRows.map((r) => ({
    ...r.stat,
    playerName: r.player.name,
    playerRole: r.player.role,
    isOverseas: r.player.isOverseas,
    nationality: r.player.nationality,
    teamShortCode: teamMap.get(r.stat.teamId)?.shortCode ?? '',
    teamColor: teamMap.get(r.stat.teamId)?.primaryColor ?? '#10b981',
    isSpinner: isSpinnerRoleOrStyle(r.player.role, r.player.bowlingStyle),
  }));

  return {
    season,
    teams: teamRows,
    standings,
    teamStats: tssRows,
    matches: matchRows,
    playoffs: playoffRows,
    leaderboards,
    squads: squadRows.map((r) => ({
      ...r.squad,
      player: r.player,
    })),
    playingXis: xiRows,
  };
}

export async function resetOrMarkNoResult(userId: number, matchId: number, action: 'no_result' | 'reset') {
  const [matchRow] = await db.select().from(matches).where(eq(matches.id, matchId)).limit(1);
  if (!matchRow) throw new Error('NOT_FOUND: Match not found.');
  await assertSeasonOwner(userId, matchRow.seasonId);

  await db.transaction(async (tx) => {
    await tx.delete(deliveries).where(eq(deliveries.matchId, matchId));
    await tx.delete(matchInnings).where(eq(matchInnings.matchId, matchId));
    await tx.delete(battingScorecards).where(eq(battingScorecards.matchId, matchId));
    await tx.delete(bowlingScorecards).where(eq(bowlingScorecards.matchId, matchId));
    await tx.delete(partnerships).where(eq(partnerships.matchId, matchId));
    await tx.delete(fallOfWickets).where(eq(fallOfWickets.matchId, matchId));
    await tx.delete(playerMatchStats).where(eq(playerMatchStats.matchId, matchId));
    await tx.delete(playerAwards).where(eq(playerAwards.matchId, matchId));
    await tx.delete(matchResults).where(eq(matchResults.matchId, matchId));

    if (action === 'no_result') {
      await tx.insert(matchResults).values({
        seasonId: matchRow.seasonId,
        matchId,
        winnerTeamId: null,
        loserTeamId: null,
        resultType: 'no_result',
        marginText: 'No result (abandoned)',
      });
      await tx
        .update(matches)
        .set({
          status: 'no_result',
          liveStateJson: null,
          winnerTeamId: null,
          marginText: 'No result',
          resultSummary: 'Match abandoned — No result (1 pt each)',
          completedAt: new Date(),
        })
        .where(eq(matches.id, matchId));
    } else {
      await tx
        .update(matches)
        .set({
          status: 'scheduled',
          liveStateJson: null,
          strategyStateJson: null,
          tossWinnerTeamId: null,
          tossDecision: null,
          winnerTeamId: null,
          marginText: null,
          resultSummary: null,
          playerOfMatchId: null,
          completedAt: null,
        })
        .where(eq(matches.id, matchId));
    }

    await recalculateSeasonStandingsTx(tx, matchRow.seasonId);
    await recalculateSeasonPlayerStatsTx(tx, matchRow.seasonId);
  });
}
