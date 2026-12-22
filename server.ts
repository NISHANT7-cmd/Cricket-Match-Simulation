import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { db } from './src/db/index.ts';
import {
  matchResults,
  matches,
  players,
  playingXis,
  seasons,
  teamSquads,
  teams,
} from './src/db/schema.ts';
import { parseSquadCsv } from './src/shared/csvParser.ts';
import {
  advanceMatchSimulation,
  assertSeasonOwner,
  assertTeamOwner,
  bootstrapUserWorkspace,
  createNewSeason,
  getFullMatchDetail,
  getOrCreateUser,
  getSeasonSnapshot,
  recalculateSeasonPlayerStatsTx,
  recalculateSeasonStandingsTx,
  resetOrMarkNoResult,
  startOrSetupMatch,
  updateMatchStrategyAndSub,
  validateAndSavePlayingXi,
} from './src/db/service.ts';
import { computeOverallRating, type PlayerAttributes } from './src/shared/cricketTypes.ts';
import { generateDoubleRoundRobinFixtures } from './src/shared/simulationEngine.ts';
import { IPL_VENUES } from './src/shared/franchises.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

// Helper to translate errors cleanly without leaking internal SQL details
function handleError(res: express.Response, err: unknown, fallback = 'Request failed') {
  console.error('[API Error]', err);
  const msg = err instanceof Error ? err.message : fallback;
  if (msg.startsWith('NOT_FOUND:')) {
    res.status(404).json({ error: msg.replace('NOT_FOUND:', '').trim() });
    return;
  }
  if (msg.startsWith('VALIDATION:')) {
    res.status(400).json({ error: msg.replace('VALIDATION:', '').trim() });
    return;
  }
  res.status(500).json({ error: msg });
}

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : '';
  return getOrCreateUser(uid, email, name);
}

// Health check (no DB probe on startup)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Bootstrap authenticated user workspace (10 franchises + editable starter squads + Season 1)
app.post('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const data = await bootstrapUserWorkspace(user.id);
    res.json({ user: { id: user.id, email: user.email, displayName: user.displayName }, ...data });
  } catch (err) {
    handleError(res, err, 'Failed to initialize workspace');
  }
});

// List all seasons & historical summary records
app.get('/api/seasons', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const rows = await db
      .select()
      .from(seasons)
      .where(eq(seasons.ownerUserId, user.id))
      .orderBy(desc(seasons.year), desc(seasons.id));
    res.json({ seasons: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load seasons');
  }
});

app.post('/api/seasons', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const parsed = z.object({
      name: z.string().min(2).max(80),
      year: z.number().int().min(2008).max(2100),
      oversPerInnings: z.number().int().min(5).max(20).optional(),
      copySquadsFromSeasonId: z.number().int().positive().optional(),
    }).parse(req.body);
    const created = await createNewSeason(user.id, parsed);
    res.status(201).json({ season: created });
  } catch (err) {
    handleError(res, err, 'Failed to create season');
  }
});

// Complete synchronized season snapshot (single source of truth for dashboard, points table, schedule, leaderboards, playoffs, squads, XIs)
app.get('/api/seasons/:id/snapshot', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['id']);
    if (!Number.isInteger(seasonId) || seasonId <= 0) {
      res.status(400).json({ error: 'Invalid season ID' });
      return;
    }
    const snapshot = await getSeasonSnapshot(user.id, seasonId);
    res.json(snapshot);
  } catch (err) {
    handleError(res, err, 'Failed to load season snapshot');
  }
});

// Update season rules
app.patch('/api/seasons/:id/rules', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['id']);
    const season = await assertSeasonOwner(user.id, seasonId);
    const parsed = z.object({
      pointsForWin: z.number().int().min(1).max(4).optional(),
      pointsForLoss: z.number().int().min(0).max(2).optional(),
      pointsForNoResult: z.number().int().min(0).max(2).optional(),
      maxOverseasInXI: z.number().int().min(1).max(11).optional(),
      maxOversPerBowler: z.number().int().min(1).max(5).optional(),
      impactPlayerEnabled: z.boolean().optional(),
      tieBreaker: z.enum(['super_over', 'shared_points']).optional(),
    }).parse(req.body);

    const updatedRules = { ...season.rulesJson, ...parsed };
    const [updated] = await db
      .update(seasons)
      .set({ rulesJson: updatedRules })
      .where(eq(seasons.id, seasonId))
      .returning();

    await db.transaction(async (tx) => {
      await recalculateSeasonStandingsTx(tx, seasonId);
    });
    res.json({ season: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update rules');
  }
});

// Regenerate 70-match league fixtures (only if no matches played yet OR force flag)
app.post('/api/seasons/:id/generate-fixtures', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['id']);
    const season = await assertSeasonOwner(user.id, seasonId);
    const userTeams = await db.select().from(teams).where(eq(teams.ownerUserId, user.id)).orderBy(asc(teams.id));

    await db.transaction(async (tx) => {
      const existing = await tx.select().from(matches).where(and(eq(matches.seasonId, seasonId), eq(matches.stage, 'league')));
      const anyDone = existing.some((m) => m.status === 'completed' || m.status === 'live');
      if (anyDone) {
        throw new Error('VALIDATION: Cannot overwrite fixtures after matches have started or completed.');
      }
      await tx.delete(matches).where(and(eq(matches.seasonId, seasonId), eq(matches.stage, 'league')));
      const fixtures = generateDoubleRoundRobinFixtures(userTeams.map((t) => t.id));
      const teamById = new Map(userTeams.map((t) => [t.id, t]));
      const startDate = new Date(`${season.year}-03-22T14:00:00Z`);
      await tx.insert(matches).values(
        fixtures.map((fx, idx) => {
          const home = teamById.get(fx.homeTeamId)!;
          const v = IPL_VENUES.find((x) => x.name === home.homeVenue);
          const d = new Date(startDate.getTime() + Math.floor(idx / 1.2) * 86400000);
          return {
            seasonId,
            matchNumber: fx.matchNumber,
            stage: 'league',
            homeTeamId: fx.homeTeamId,
            awayTeamId: fx.awayTeamId,
            venue: home.homeVenue,
            scheduledDate: d.toISOString().slice(0, 10),
            pitchType: v?.pitch ?? 'Balanced pitch',
            weather: 'Sunny',
            boundarySizeMeters: v?.boundary ?? 68,
            oversLimit: season.oversPerInnings,
            seed: ((seasonId * 100003) + fx.matchNumber * 7919 + 424242) >>> 0,
            status: 'scheduled',
            currentInningsNumber: 1,
          };
        }),
      );
    });
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to generate fixtures');
  }
});

// Create custom match
app.post('/api/seasons/:id/matches', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['id']);
    const season = await assertSeasonOwner(user.id, seasonId);
    const parsed = z.object({
      homeTeamId: z.number().int().positive(),
      awayTeamId: z.number().int().positive(),
      venue: z.string().min(2),
      scheduledDate: z.string().min(4),
      pitchType: z.string().min(2).default('Balanced pitch'),
      weather: z.string().min(2).default('Sunny'),
      boundarySizeMeters: z.number().int().min(55).max(85).default(68),
      oversLimit: z.number().int().min(5).max(20).default(season.oversPerInnings),
      stage: z.enum(['league', 'qualifier_1', 'eliminator', 'qualifier_2', 'final']).default('league'),
    }).parse(req.body);

    if (parsed.homeTeamId === parsed.awayTeamId) {
      res.status(400).json({ error: 'Home and away teams must be different.' });
      return;
    }

    const existing = await db.select({ n: matches.matchNumber }).from(matches).where(eq(matches.seasonId, seasonId));
    const maxNum = existing.reduce((acc, r) => Math.max(acc, r.n), 0);

    const [created] = await db
      .insert(matches)
      .values({
        seasonId,
        matchNumber: maxNum + 1,
        stage: parsed.stage,
        homeTeamId: parsed.homeTeamId,
        awayTeamId: parsed.awayTeamId,
        venue: parsed.venue,
        scheduledDate: parsed.scheduledDate,
        pitchType: parsed.pitchType,
        weather: parsed.weather,
        boundarySizeMeters: parsed.boundarySizeMeters,
        oversLimit: parsed.oversLimit,
        seed: ((seasonId * 100003) + (maxNum + 1) * 7919 + Math.floor(Date.now() % 100000)) >>> 0,
        status: 'scheduled',
        currentInningsNumber: 1,
      })
      .returning();

    res.status(201).json({ match: created });
  } catch (err) {
    handleError(res, err, 'Failed to schedule match');
  }
});

// Franchise management
app.get('/api/teams', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const rows = await db.select().from(teams).where(eq(teams.ownerUserId, user.id)).orderBy(asc(teams.id));
    res.json({ teams: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load teams');
  }
});

app.patch('/api/teams/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const teamId = Number(req.params['id']);
    await assertTeamOwner(user.id, teamId);
    const parsed = z.object({
      name: z.string().min(2).max(80).optional(),
      city: z.string().min(2).max(60).optional(),
      homeVenue: z.string().min(2).max(120).optional(),
      primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      headCoach: z.string().min(1).max(80).optional(),
      captainPlayerId: z.number().int().positive().nullable().optional(),
      titlesWon: z.number().int().min(0).max(50).optional(),
      championshipYears: z.string().max(200).optional(),
    }).parse(req.body);

    const [updated] = await db.update(teams).set(parsed).where(eq(teams.id, teamId)).returning();
    res.json({ team: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update franchise');
  }
});

// Player database CRUD
app.get('/api/players', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const rows = await db.select().from(players).where(eq(players.ownerUserId, user.id)).orderBy(asc(players.name));
    res.json({ players: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load players');
  }
});

const attributesSchema = z.object({
  battingSkill: z.number().min(1).max(99),
  timing: z.number().min(1).max(99),
  powerHitting: z.number().min(1).max(99),
  strikeRotation: z.number().min(1).max(99),
  againstPace: z.number().min(1).max(99),
  againstSpin: z.number().min(1).max(99),
  deathOverBatting: z.number().min(1).max(99),
  pressureHandling: z.number().min(1).max(99),
  bowlingSkill: z.number().min(1).max(99),
  pace: z.number().min(1).max(99),
  swing: z.number().min(1).max(99),
  seam: z.number().min(1).max(99),
  spin: z.number().min(1).max(99),
  accuracy: z.number().min(1).max(99),
  variation: z.number().min(1).max(99),
  deathOverBowling: z.number().min(1).max(99),
  powerplayBowling: z.number().min(1).max(99),
  fielding: z.number().min(1).max(99),
  catching: z.number().min(1).max(99),
  throwing: z.number().min(1).max(99),
  fitness: z.number().min(1).max(99),
  stamina: z.number().min(1).max(99),
  matchTemperament: z.number().min(1).max(99),
});

app.post('/api/players', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const parsed = z.object({
      name: z.string().min(2).max(80),
      photoUrl: z.string().max(500).optional(),
      nationality: z.string().min(2).max(50).default('India'),
      age: z.number().int().min(15).max(50).default(25),
      role: z.string().min(2).max(40),
      battingStyle: z.string().default('Right-hand bat'),
      bowlingStyle: z.string().default('Right-arm medium'),
      jerseyNumber: z.number().int().min(0).max(999).default(7),
      isOverseas: z.boolean().default(false),
      basePrice: z.number().int().min(0).default(50),
      auctionPrice: z.number().int().min(0).default(100),
      attributesJson: attributesSchema,
      careerNote: z.string().max(250).optional(),
      assignSeasonId: z.number().int().positive().optional(),
      assignTeamId: z.number().int().positive().optional(),
    }).parse(req.body);

    const rating = computeOverallRating(parsed.role, parsed.attributesJson as PlayerAttributes);
    const created = await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(players)
        .values({
          ownerUserId: user.id,
          name: parsed.name,
          photoUrl: parsed.photoUrl ?? '',
          nationality: parsed.nationality,
          age: parsed.age,
          role: parsed.role,
          battingStyle: parsed.battingStyle,
          bowlingStyle: parsed.bowlingStyle,
          jerseyNumber: parsed.jerseyNumber,
          isOverseas: parsed.isOverseas,
          basePrice: parsed.basePrice,
          auctionPrice: parsed.auctionPrice,
          rating,
          attributesJson: parsed.attributesJson,
          careerNote: parsed.careerNote ?? 'User-provided player profile',
        })
        .returning();

      if (parsed.assignSeasonId && parsed.assignTeamId) {
        await tx
          .insert(teamSquads)
          .values({
            seasonId: parsed.assignSeasonId,
            teamId: parsed.assignTeamId,
            playerId: p!.id,
            roleTag: parsed.role,
            purchasePrice: parsed.auctionPrice,
          })
          .onConflictDoUpdate({
            target: [teamSquads.seasonId, teamSquads.playerId],
            set: { teamId: parsed.assignTeamId, roleTag: parsed.role, purchasePrice: parsed.auctionPrice },
          });
      }
      return p!;
    });

    res.status(201).json({ player: created });
  } catch (err) {
    handleError(res, err, 'Failed to create player');
  }
});

app.patch('/api/players/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const playerId = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(players)
      .where(and(eq(players.id, playerId), eq(players.ownerUserId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    const parsed = z.object({
      name: z.string().min(2).max(80).optional(),
      nationality: z.string().min(2).max(50).optional(),
      age: z.number().int().min(15).max(50).optional(),
      role: z.string().min(2).max(40).optional(),
      battingStyle: z.string().optional(),
      bowlingStyle: z.string().optional(),
      jerseyNumber: z.number().int().min(0).max(999).optional(),
      isOverseas: z.boolean().optional(),
      basePrice: z.number().int().min(0).optional(),
      auctionPrice: z.number().int().min(0).optional(),
      attributesJson: attributesSchema.optional(),
      careerNote: z.string().max(250).optional(),
    }).parse(req.body);

    const nextRole = parsed.role ?? existing.role;
    const nextAttrs = (parsed.attributesJson ?? existing.attributesJson) as PlayerAttributes;
    const rating = computeOverallRating(nextRole, nextAttrs);

    const [updated] = await db
      .update(players)
      .set({ ...parsed, rating })
      .where(eq(players.id, playerId))
      .returning();

    res.json({ player: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update player');
  }
});

// CSV bulk player import (uses RFC-4180 shared parser)
app.post('/api/players/import-csv', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { csvText, seasonId } = z.object({
      csvText: z.string().min(5),
      seasonId: z.number().int().positive().optional(),
    }).parse(req.body);

    const { rows, skipped } = parseSquadCsv(csvText);
    if (rows.length === 0) {
      res.status(400).json({ error: 'CSV must include a header row and at least one valid player row.' });
      return;
    }

    const userTeams = await db.select().from(teams).where(eq(teams.ownerUserId, user.id));
    const teamByCode = new Map(userTeams.map((t) => [t.shortCode.toUpperCase(), t.id]));

    let imported = 0;
    await db.transaction(async (tx) => {
      for (const r of rows) {
        const attrs: PlayerAttributes = {
          battingSkill: r.battingSkill,
          timing: r.timing,
          powerHitting: r.powerHitting,
          strikeRotation: r.strikeRotation,
          againstPace: r.againstPace,
          againstSpin: r.againstSpin,
          deathOverBatting: r.deathOverBatting,
          pressureHandling: r.pressureHandling,
          bowlingSkill: r.bowlingSkill,
          pace: r.pace,
          swing: r.swing,
          seam: r.seam,
          spin: r.spin,
          accuracy: r.accuracy,
          variation: r.variation,
          deathOverBowling: r.deathOverBowling,
          powerplayBowling: r.powerplayBowling,
          fielding: r.fielding,
          catching: r.catching,
          throwing: r.throwing,
          fitness: r.fitness,
          stamina: r.stamina,
          matchTemperament: r.matchTemperament,
        };
        const rating = computeOverallRating(r.role, attrs);

        const [created] = await tx
          .insert(players)
          .values({
            ownerUserId: user.id,
            name: r.name,
            nationality: r.nationality,
            age: r.age,
            role: r.role,
            battingStyle: r.battingStyle,
            bowlingStyle: r.bowlingStyle,
            jerseyNumber: r.jerseyNumber,
            isOverseas: r.isOverseas,
            basePrice: r.basePrice,
            auctionPrice: r.auctionPrice,
            rating,
            attributesJson: attrs,
            careerNote: 'Imported via CSV (user-provided)',
          })
          .returning();

        const teamId = teamByCode.get(r.teamCode.toUpperCase());
        if (seasonId && teamId && created) {
          await tx
            .insert(teamSquads)
            .values({
              seasonId,
              teamId,
              playerId: created.id,
              roleTag: r.role,
              purchasePrice: r.auctionPrice,
              isCaptain: r.isCaptain,
              isViceCaptain: r.isViceCaptain,
              isWicketkeeper: r.isWicketkeeper,
            })
            .onConflictDoUpdate({
              target: [teamSquads.seasonId, teamSquads.playerId],
              set: {
                teamId,
                roleTag: r.role,
                purchasePrice: r.auctionPrice,
                isCaptain: r.isCaptain,
                isViceCaptain: r.isViceCaptain,
                isWicketkeeper: r.isWicketkeeper,
              },
            });
        }
        imported += 1;
      }
    });

    res.json({ imported, skipped });
  } catch (err) {
    handleError(res, err, 'Failed to import CSV');
  }
});

// Dedicated Season Squad CSV Upload (single team up to 25+ players OR all 10 teams at once)
app.post('/api/seasons/:seasonId/squads/import-csv', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['seasonId']);
    await assertSeasonOwner(user.id, seasonId);

    const parsed = z.object({
      csvText: z.string().min(5),
      teamId: z.number().int().positive().nullable().optional(),
      mode: z.enum(['replace', 'append']).default('replace'),
    }).parse(req.body);

    const userTeams = await db.select().from(teams).where(eq(teams.ownerUserId, user.id));
    const teamByCode = new Map(userTeams.map((t) => [t.shortCode.toUpperCase(), t]));
    const teamById = new Map(userTeams.map((t) => [t.id, t]));

    let defaultCode = '';
    if (parsed.teamId) {
      const targetTeam = teamById.get(parsed.teamId);
      if (!targetTeam) {
        res.status(404).json({ error: 'Selected franchise not found.' });
        return;
      }
      defaultCode = targetTeam.shortCode;
    }

    const { rows, skipped } = parseSquadCsv(parsed.csvText, defaultCode);
    if (rows.length === 0) {
      res.status(400).json({ error: 'No valid player rows found. Check that your CSV includes a header row with a "name" column.' });
      return;
    }

    // Group rows by resolved team
    const grouped = new Map<number, typeof rows>();
    const skippedAll = [...skipped];

    for (const r of rows) {
      const resolvedTeam = parsed.teamId
        ? teamById.get(parsed.teamId)
        : teamByCode.get(r.teamCode.toUpperCase());
      if (!resolvedTeam) {
        skippedAll.push({ rowNumber: r.rowNumber, reason: `Unknown team code "${r.teamCode || '(empty)'}"` });
        continue;
      }
      const list = grouped.get(resolvedTeam.id) ?? [];
      list.push(r);
      grouped.set(resolvedTeam.id, list);
    }

    if (grouped.size === 0) {
      res.status(400).json({
        error: 'Could not match any row to an IPL franchise. Include a "team" column with codes (CSK, MI, RCB, KKR, RR, SRH, DC, PBKS, GT, LSG).',
      });
      return;
    }

    // Load existing user players for name-based upsert (avoids duplicate player records)
    const existingPlayers = await db
      .select()
      .from(players)
      .where(eq(players.ownerUserId, user.id));
    const existingByName = new Map(existingPlayers.map((p) => [p.name.trim().toLowerCase(), p]));

    let createdCount = 0;
    let updatedCount = 0;
    const perTeamCounts: Record<string, number> = {};

    await db.transaction(async (tx) => {
      const affectedTeamIds = [...grouped.keys()];

      if (parsed.mode === 'replace') {
        await tx
          .delete(teamSquads)
          .where(and(eq(teamSquads.seasonId, seasonId), inArray(teamSquads.teamId, affectedTeamIds)));
      }

      for (const [tid, teamRows] of grouped.entries()) {
        const teamInfo = teamById.get(tid)!;
        let captainPlayerId: number | null = null;

        for (const r of teamRows) {
          const attrs: PlayerAttributes = {
            battingSkill: r.battingSkill,
            timing: r.timing,
            powerHitting: r.powerHitting,
            strikeRotation: r.strikeRotation,
            againstPace: r.againstPace,
            againstSpin: r.againstSpin,
            deathOverBatting: r.deathOverBatting,
            pressureHandling: r.pressureHandling,
            bowlingSkill: r.bowlingSkill,
            pace: r.pace,
            swing: r.swing,
            seam: r.seam,
            spin: r.spin,
            accuracy: r.accuracy,
            variation: r.variation,
            deathOverBowling: r.deathOverBowling,
            powerplayBowling: r.powerplayBowling,
            fielding: r.fielding,
            catching: r.catching,
            throwing: r.throwing,
            fitness: r.fitness,
            stamina: r.stamina,
            matchTemperament: r.matchTemperament,
          };
          const rating = computeOverallRating(r.role, attrs);
          const key = r.name.trim().toLowerCase();
          const prev = existingByName.get(key);

          let playerId: number;
          if (prev) {
            await tx
              .update(players)
              .set({
                nationality: r.nationality,
                age: r.age,
                role: r.role,
                battingStyle: r.battingStyle,
                bowlingStyle: r.bowlingStyle,
                jerseyNumber: r.jerseyNumber,
                isOverseas: r.isOverseas,
                basePrice: r.basePrice,
                auctionPrice: r.auctionPrice,
                rating,
                attributesJson: attrs,
                careerNote: 'Updated via Squad CSV upload (user-provided)',
              })
              .where(eq(players.id, prev.id));
            playerId = prev.id;
            updatedCount += 1;
          } else {
            const [created] = await tx
              .insert(players)
              .values({
                ownerUserId: user.id,
                name: r.name,
                photoUrl: '',
                nationality: r.nationality,
                age: r.age,
                role: r.role,
                battingStyle: r.battingStyle,
                bowlingStyle: r.bowlingStyle,
                jerseyNumber: r.jerseyNumber,
                isOverseas: r.isOverseas,
                basePrice: r.basePrice,
                auctionPrice: r.auctionPrice,
                rating,
                attributesJson: attrs,
                careerNote: 'Imported via Squad CSV upload (user-provided)',
              })
              .returning();
            playerId = created!.id;
            existingByName.set(key, created!);
            createdCount += 1;
          }

          if (r.isCaptain) captainPlayerId = playerId;

          await tx
            .insert(teamSquads)
            .values({
              seasonId,
              teamId: tid,
              playerId,
              roleTag: r.role,
              purchasePrice: r.auctionPrice,
              isCaptain: r.isCaptain,
              isViceCaptain: r.isViceCaptain,
              isWicketkeeper: r.isWicketkeeper,
            })
            .onConflictDoUpdate({
              target: [teamSquads.seasonId, teamSquads.playerId],
              set: {
                teamId: tid,
                roleTag: r.role,
                purchasePrice: r.auctionPrice,
                isCaptain: r.isCaptain,
                isViceCaptain: r.isViceCaptain,
                isWicketkeeper: r.isWicketkeeper,
              },
            });
        }

        if (captainPlayerId) {
          await tx.update(teams).set({ captainPlayerId }).where(eq(teams.id, tid));
        }

        // Rebuild a valid default Playing XI for this team if replaced or if XI is now invalid
        const squadNow = await tx
          .select({ squad: teamSquads, player: players })
          .from(teamSquads)
          .innerJoin(players, eq(teamSquads.playerId, players.id))
          .where(and(eq(teamSquads.seasonId, seasonId), eq(teamSquads.teamId, tid)));

        perTeamCounts[teamInfo.shortCode] = squadNow.length;

        if (squadNow.length >= 11 && parsed.mode === 'replace') {
          const sorted = [...squadNow].sort((a, b) => b.player.rating - a.player.rating);
          const xi: typeof sorted = [];
          let os = 0;
          const canAdd = (item: (typeof sorted)[number]) => !xi.some((x) => x.player.id === item.player.id) && (!item.player.isOverseas || os < 4);
          const add = (item: (typeof sorted)[number]) => {
            xi.push(item);
            if (item.player.isOverseas) os += 1;
          };

          const cap = sorted.find((s) => s.squad.isCaptain);
          if (cap && canAdd(cap)) add(cap);
          const wk = sorted.find((s) => s.squad.isWicketkeeper && canAdd(s)) ?? sorted.find((s) => s.player.role === 'Wicketkeeper Batter' && canAdd(s));
          if (wk) add(wk);
          const bowls = [...sorted]
            .filter((s) => s.player.attributesJson.bowlingSkill >= 60)
            .sort((a, b) => b.player.attributesJson.bowlingSkill - a.player.attributesJson.bowlingSkill);
          for (const b of bowls) {
            if (xi.filter((x) => x.player.attributesJson.bowlingSkill >= 60).length >= 5) break;
            if (canAdd(b)) add(b);
          }
          for (const s of sorted) {
            if (xi.length >= 11) break;
            if (canAdd(s)) add(s);
          }
          for (const s of sorted) {
            if (xi.length >= 11) break;
            if (!xi.some((x) => x.player.id === s.player.id)) xi.push(s);
          }

          const xiIds = xi.slice(0, 11).map((x) => x.player.id);
          const primaryBowlers = [...xi]
            .sort((a, b) => b.player.attributesJson.bowlingSkill - a.player.attributesJson.bowlingSkill)
            .slice(0, 5)
            .map((x) => x.player.id);
          const impact = sorted.find((s) => !xiIds.includes(s.player.id));
          const capId = xi.find((x) => x.squad.isCaptain)?.player.id ?? xiIds[0]!;
          const vcId = xi.find((x) => x.squad.isViceCaptain && x.player.id !== capId)?.player.id ?? xiIds[1] ?? xiIds[0]!;
          const wkId = xi.find((x) => x.squad.isWicketkeeper || x.player.role === 'Wicketkeeper Batter')?.player.id ?? xiIds[0]!;

          await tx
            .delete(playingXis)
            .where(and(eq(playingXis.seasonId, seasonId), eq(playingXis.teamId, tid), sql`${playingXis.matchId} IS NULL`));
          await tx.insert(playingXis).values({
            seasonId,
            teamId: tid,
            matchId: null,
            playerIdsJson: xiIds,
            impactPlayerId: impact?.player.id ?? null,
            captainId: capId,
            viceCaptainId: vcId,
            wicketkeeperId: wkId,
            primaryBowlerIdsJson: primaryBowlers,
          });
        }
      }
    });

    res.json({
      created: createdCount,
      updated: updatedCount,
      teamsAffected: grouped.size,
      perTeamCounts,
      skipped: skippedAll,
    });
  } catch (err) {
    handleError(res, err, 'Failed to import squad CSV');
  }
});

// Squad assignment
app.post('/api/seasons/:seasonId/squads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['seasonId']);
    await assertSeasonOwner(user.id, seasonId);
    const parsed = z.object({
      teamId: z.number().int().positive(),
      playerId: z.number().int().positive(),
      purchasePrice: z.number().int().min(0).optional(),
      roleTag: z.string().optional(),
    }).parse(req.body);
    await assertTeamOwner(user.id, parsed.teamId);

    const [row] = await db
      .insert(teamSquads)
      .values({
        seasonId,
        teamId: parsed.teamId,
        playerId: parsed.playerId,
        purchasePrice: parsed.purchasePrice ?? 100,
        roleTag: parsed.roleTag ?? 'Squad',
      })
      .onConflictDoUpdate({
        target: [teamSquads.seasonId, teamSquads.playerId],
        set: { teamId: parsed.teamId, purchasePrice: parsed.purchasePrice ?? 100, roleTag: parsed.roleTag ?? 'Squad' },
      })
      .returning();

    res.json({ squadEntry: row });
  } catch (err) {
    handleError(res, err, 'Failed to assign player to squad');
  }
});

app.delete('/api/seasons/:seasonId/squads/:playerId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['seasonId']);
    const playerId = Number(req.params['playerId']);
    await assertSeasonOwner(user.id, seasonId);
    await db
      .delete(teamSquads)
      .where(and(eq(teamSquads.seasonId, seasonId), eq(teamSquads.playerId, playerId)));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to remove player from squad');
  }
});

// Playing XI selection & strict validation
app.post('/api/seasons/:seasonId/teams/:teamId/playing-xi', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['seasonId']);
    const teamId = Number(req.params['teamId']);
    const parsed = z.object({
      matchId: z.number().int().positive().nullable().optional(),
      playerIds: z.array(z.number().int().positive()),
      impactPlayerId: z.number().int().positive().nullable(),
      captainId: z.number().int().positive(),
      viceCaptainId: z.number().int().positive(),
      wicketkeeperId: z.number().int().positive(),
      primaryBowlerIds: z.array(z.number().int().positive()),
    }).parse(req.body);
    const saved = await validateAndSavePlayingXi(user.id, seasonId, teamId, parsed);
    res.json({ playingXi: saved });
  } catch (err) {
    handleError(res, err, 'Failed to save Playing XI');
  }
});

// Match Centre & Live Simulation
app.get('/api/matches/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const matchId = Number(req.params['id']);
    const detail = await getFullMatchDetail(user.id, matchId);
    res.json(detail);
  } catch (err) {
    handleError(res, err, 'Failed to load match details');
  }
});

app.post('/api/matches/:id/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const matchId = Number(req.params['id']);
    const parsed = z.object({
      pitchType: z.string().optional(),
      weather: z.string().optional(),
      boundarySizeMeters: z.number().int().min(55).max(85).optional(),
      oversLimit: z.number().int().min(5).max(20).optional(),
      tossWinnerTeamId: z.number().int().positive().optional(),
      tossDecision: z.enum(['bat', 'bowl']).optional(),
      venue: z.string().optional(),
      seed: z.number().int().optional(),
    }).parse(req.body ?? {});
    const detail = await startOrSetupMatch(user.id, matchId, parsed as Parameters<typeof startOrSetupMatch>[2]);
    res.json(detail);
  } catch (err) {
    handleError(res, err, 'Failed to start match');
  }
});

app.post('/api/matches/:id/simulate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const matchId = Number(req.params['id']);
    const parsed = z.object({
      mode: z.enum(['ball', 'over', 'innings', 'match', 'next_innings', 'super_over']),
      strategy: z.object({
        battingIntent: z.enum(['Very Defensive', 'Defensive', 'Balanced', 'Aggressive', 'Very Aggressive']).optional(),
        battingPlan: z.enum(['Normal', 'Rotate strike', 'Attack spin', 'Attack pace', 'Preserve wickets', 'Death-over acceleration']).optional(),
        bowlingApproach: z.enum(['Balanced', 'Attacking', 'Defensive', 'Yorkers & Death', 'Hard Length', 'Full & Swing', 'Slow & Flighted']).optional(),
        fieldSetting: z.enum(['Powerplay field', 'Attacking', 'Balanced', 'Defensive', 'Death-over field', 'Custom']).optional(),
        nextBowlerId: z.number().int().positive().nullable().optional(),
        customFielders: z.array(z.object({ id: z.number(), label: z.string(), x: z.number(), y: z.number() })).optional(),
      }).optional(),
    }).parse(req.body);

    const detail = await advanceMatchSimulation(user.id, matchId, parsed);
    res.json(detail);
  } catch (err) {
    handleError(res, err, 'Simulation step failed');
  }
});

app.patch('/api/matches/:id/strategy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const matchId = Number(req.params['id']);
    const detail = await updateMatchStrategyAndSub(user.id, matchId, req.body);
    res.json(detail);
  } catch (err) {
    handleError(res, err, 'Failed to update match strategy');
  }
});

app.post('/api/matches/:id/admin-action', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const matchId = Number(req.params['id']);
    const { action } = z.object({ action: z.enum(['no_result', 'reset']) }).parse(req.body);
    await resetOrMarkNoResult(user.id, matchId, action);
    const detail = await getFullMatchDetail(user.id, matchId);
    res.json(detail);
  } catch (err) {
    handleError(res, err, 'Failed to apply admin match action');
  }
});

// Bulk-simulate next N scheduled league matches cleanly & deterministically
app.post('/api/seasons/:id/simulate-bulk', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['id']);
    await assertSeasonOwner(user.id, seasonId);
    const { count } = z.object({ count: z.number().int().min(1).max(70) }).parse(req.body);

    const pending = await db
      .select()
      .from(matches)
      .where(and(eq(matches.seasonId, seasonId), eq(matches.status, 'scheduled')))
      .orderBy(asc(matches.matchNumber))
      .limit(count);

    let completed = 0;
    for (const m of pending) {
      await startOrSetupMatch(user.id, m.id, {});
      await advanceMatchSimulation(user.id, m.id, { mode: 'match' });
      completed += 1;
    }

    const snapshot = await getSeasonSnapshot(user.id, seasonId);
    res.json({ completed, snapshot });
  } catch (err) {
    handleError(res, err, 'Bulk simulation failed');
  }
});

// Historical Records across all seasons for this user
app.get('/api/records', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const userSeasons = await db
      .select()
      .from(seasons)
      .where(eq(seasons.ownerUserId, user.id))
      .orderBy(desc(seasons.year), desc(seasons.id));
    const userTeams = await db.select().from(teams).where(eq(teams.ownerUserId, user.id));
    const userPlayers = await db.select().from(players).where(eq(players.ownerUserId, user.id));

    const teamMap = new Map(userTeams.map((t) => [t.id, t]));
    const playerMap = new Map(userPlayers.map((p) => [p.id, p]));

    const history = userSeasons.map((s) => ({
      ...s,
      champion: s.championTeamId ? teamMap.get(s.championTeamId) ?? null : null,
      runnerUp: s.runnerUpTeamId ? teamMap.get(s.runnerUpTeamId) ?? null : null,
      orangeCap: s.orangeCapPlayerId ? playerMap.get(s.orangeCapPlayerId)?.name ?? null : null,
      purpleCap: s.purpleCapPlayerId ? playerMap.get(s.purpleCapPlayerId)?.name ?? null : null,
      mvp: s.mvpPlayerId ? playerMap.get(s.mvpPlayerId)?.name ?? null : null,
    }));

    const completedMatchCountRows = await db
      .select()
      .from(matchResults)
      .innerJoin(seasons, eq(matchResults.seasonId, seasons.id))
      .where(eq(seasons.ownerUserId, user.id));

    res.json({
      seasons: history,
      franchises: [...userTeams].sort((a, b) => b.titlesWon - a.titlesWon),
      totalCompletedMatches: completedMatchCountRows.length,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load historical records');
  }
});

// Reconcile season standings & stats manually from admin control centre
app.post('/api/seasons/:id/reconcile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const seasonId = Number(req.params['id']);
    await assertSeasonOwner(user.id, seasonId);
    await db.transaction(async (tx) => {
      await recalculateSeasonStandingsTx(tx, seasonId);
      await recalculateSeasonPlayerStatsTx(tx, seasonId);
    });
    res.json(await getSeasonSnapshot(user.id, seasonId));
  } catch (err) {
    handleError(res, err, 'Reconciliation failed');
  }
});

// Vite dev middleware / production static serving
const PORT = Number(process.env['PORT'] ?? 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CreaseHQ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
