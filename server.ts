import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { CIRCUITS_CALENDAR } from './src/data/gameData';
import {
  COIN_PACKS,
  computeFairnessScore,
  computeOnlineHealthLossPerRace,
  computeOnlineLevelProgress,
  computeOnlinePlacementXp,
  generateOnlineAuctionRound,
  generateOnlineMarketPool,
  getIntelligencePointsPerRace,
  getOnlineHqBuildingUpgradeCostM,
  getOnlineHqUpgradeCostM,
  getWeeklyRankedPrizeM,
  HELMET_SKINS,
  INITIAL_ONLINE_CAR_STATS,
  INTELLIGENCE_PACKS,
  levelToStars,
  MONEY_PACKS,
  ONLINE_CAR_STAT_META,
  ONLINE_CIRCUITS,
  ONLINE_FUEL_SUPPLIERS,
  ONLINE_SPONSORS,
  ONLINE_TYRE_SUPPLIERS,
  REPAIR_PACKS,
  TRACK_SKINS,
} from './src/data/onlineData';
import type {
  CarSetup,
  CommunityRaceRoom,
  DisciplineId,
  LeagueRaceCommandKind,
  LeagueRaceCommandPayload,
  OnlineAuctionState,
  OnlineCarPartId,
  OnlineCarStatId,
  OnlineChatMessage,
  OnlineDriverTrainingArea,
  OnlineHQBuildingId,
  OnlineHQModuleId,
  OnlineLeague,
  OnlinePodiumSummary,
  OnlinePreRaceStrategy,
  OnlineRankedTier,
  StoryState,
  TyreCompoundId,
} from './src/types';
import {
  createUserWithSave,
  connectDatabase,
  DEFAULT_ONLINE_LIVERY,
  deleteNonRunningRacesForLeague,
  deletePublicLeagueAndClean,
  deleteSessionByHash,
  findUserBySessionHash,
  getActiveLeagueRaceForLeague,
  getCommunityRoom,
  getLeagueRaceById,
  getOnlineAuctionState,
  getPublicLeagueById,
  getPublicLeagueRecord,
  getRaceResult,
  getUserById,
  getUserByUsernameKey,
  getUserSave,
  hasAnyAdmin,
  insertSession,
  listAdminUsers,
  listCommunityRooms,
  listLeagueRacesForLeague,
  listPublicLeaguesForUser,
  listRankedBoardForUser,
  listRecentRaceResults,
  listRecentSignups,
  promoteUserToAdmin,
  recordRecentSignup,
  resetRankedBots,
  saveCommunityRoom,
  saveOnlineAuctionState,
  savePublicLeague,
  saveUserGameState,
  saveUserOnlineProfile,
  toPublicAccount,
  tryCreditStripeCoins,
  tryUnlockCustomStory,
  updateUserOnlineStats,
  upsertEnvAdminUser,
  withTransaction,
  type DbUserRow,
} from './server/db';
import { toLeagueRaceSummary } from './server/leagueTypes';
import { LeagueRaceScheduler } from './server/raceScheduler';
import {
  DEFAULT_LEAGUE_TIMEZONE,
  DEFAULT_LOBBY_LEAD_SEC,
  DEFAULT_RACE_DAYS,
  sanitizeRaceDays,
  sanitizeScheduleTimeLocal,
  sanitizeTimeZone,
} from './server/timeSchedule';
import {
  createSessionToken,
  encryptSensitiveField,
  getClientIp,
  hashPasswordAsync,
  hashSessionToken,
  normalizeUserKey,
  sameOriginMutationGuard,
  sanitizeHexColor,
  sanitizePlainText,
  securityHeadersMiddleware,
  SlidingRateLimiter,
  stripPrototypePollution,
  validateOptionalEmail,
  validatePassword,
  validateSafeLogoUrl,
  validateTeamName,
  validateUsername,
  verifyPasswordAsync,
  verifySignedSessionToken,
} from './server/security';

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = IS_PROD ? Number(process.env.PORT) || 3000 : 3000;

const PTS_TABLE: Record<number, number> = {
  1: 25,
  2: 18,
  3: 15,
  4: 12,
  5: 10,
  6: 8,
  7: 6,
  8: 4,
  9: 2,
  10: 1,
};

const VALID_DISCIPLINES = new Set<DisciplineId>(['monoplazas', 'gt', 'resistencia']);

const authFailLimiter = new SlidingRateLimiter(15 * 60 * 1000, 8);
const adminClaimLimiter = new SlidingRateLimiter(15 * 60 * 1000, 5);
const registerLimiter = new SlidingRateLimiter(60 * 60 * 1000, 12);
const apiLimiter = new SlidingRateLimiter(60 * 1000, 240);

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

const RESERVED_ADMIN_KEYS = new Set<string>(['movil_admin']);

function getEnvAdminConfigs(): Array<{ username: string; usernameKey: string; passcode: string }> {
  const configs: Array<{ username: string; usernameKey: string; passcode: string }> = [];
  const pairs: Array<[string | undefined, string | undefined]> = [
    [process.env.ADMIN_USERNAME, process.env.ADMIN_PASSCODE],
    [process.env.ADMIN2_USERNAME, process.env.ADMIN2_PASSCODE],
  ];
  for (const [uRaw, pRaw] of pairs) {
    const rawUser = uRaw?.trim() ?? '';
    const rawPass = pRaw ?? '';
    if (!rawPass || rawPass.length < 8) continue;
    configs.push({
      username: rawUser,
      usernameKey: rawUser ? normalizeUserKey(rawUser) : '',
      passcode: rawPass,
    });
  }
  return configs;
}

function getEnvAdminConfig(): { username: string; usernameKey: string; passcode: string } | null {
  return getEnvAdminConfigs()[0] ?? null;
}

interface AuthedRequest extends Request {
  authUser?: DbUserRow;
  authTokenHash?: string;
}

function asyncRoute(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next);
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

const requireAuth: RequestHandler = asyncRoute(async (req, res, next) => {
  const authedReq = req as AuthedRequest;
  const token = extractBearerToken(req);
  if (!token || !verifySignedSessionToken(token)) {
    res.status(401).json({ error: 'Sesión no válida o caducada. Inicia sesión de nuevo.' });
    return;
  }
  const tokenHash = hashSessionToken(token);
  const user = await findUserBySessionHash(tokenHash);
  if (!user) {
    res.status(401).json({ error: 'Sesión no activa. Inicia sesión de nuevo.' });
    return;
  }
  authedReq.authUser = user;
  authedReq.authTokenHash = tokenHash;
  next();
});

function getMadridClockParts(nowMs = Date.now()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date(nowMs)).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour ?? 0) % 24;
  const minute = Number(parts.minute ?? 0);
  const second = Number(parts.second ?? 0);
  const weekday = String(parts.weekday ?? 'Mon');
  const todayStamp = `${parts.year}-${parts.month}-${parts.day}`;
  const isWeekendRest = weekday === 'Sat' || weekday === 'Sun';
  return { todayStamp, weekday, hour, minute, second, isWeekendRest };
}

function getLeagueScheduleStatus(league: OnlineLeague, nowMs = Date.now()) {
  const clock = getMadridClockParts(nowMs);
  const [hhStr, mmStr] = (league.scheduleTime || '20:00').split(':');
  const schedH = Math.max(0, Math.min(23, Number(hhStr) || 20));
  const schedM = Math.max(0, Math.min(59, Number(mmStr) || 0));
  const schedTotalSec = schedH * 3600 + schedM * 60;
  const nowTotalSec = clock.hour * 3600 + clock.minute * 60 + clock.second;
  const alreadyRacedToday = league.lastRaceDayStamp === clock.todayStamp;

  if (clock.isWeekendRest) {
    return {
      phase: 'weekend_rest' as const,
      locked: true,
      canJoinLive: false,
      todayStamp: clock.todayStamp,
      secondsToLock: 0,
      secondsToStart: 0,
    };
  }
  if (alreadyRacedToday) {
    return {
      phase: 'completed_today' as const,
      locked: true,
      canJoinLive: false,
      todayStamp: clock.todayStamp,
      secondsToLock: 0,
      secondsToStart: 0,
    };
  }
  const diffSec = schedTotalSec - nowTotalSec;
  if (diffSec > 300) {
    return {
      phase: 'open' as const,
      locked: false,
      canJoinLive: false,
      todayStamp: clock.todayStamp,
      secondsToLock: diffSec - 300,
      secondsToStart: diffSec,
    };
  }
  if (diffSec > 0) {
    return {
      phase: 'locked' as const,
      locked: true,
      canJoinLive: false,
      todayStamp: clock.todayStamp,
      secondsToLock: 0,
      secondsToStart: diffSec,
    };
  }
  return {
    phase: 'live' as const,
    locked: true,
    canJoinLive: true,
    todayStamp: clock.todayStamp,
    secondsToLock: 0,
    secondsToStart: 0,
  };
}

function computeOnlineLapTimeSec(params: {
  circuitId: string;
  setup: CarSetup;
  hqStats: { engineLvl: number; aeroLvl: number; drsLvl: number; chassisLvl: number };
  driverPace: number;
  varianceSpan?: number;
}): { lapTimeSec: number; feedback: string } {
  const circuit = CIRCUITS_CALENDAR.find((c) => c.id === params.circuitId) ?? CIRCUITS_CALENDAR[0];
  const ideal = circuit.idealSetup;
  const aeroDiff = Math.abs(params.setup.aero - ideal.aero);
  const pressDiff = Math.abs(params.setup.tyrePressure - ideal.tyrePressure) * 14;
  const suspDiff = Math.abs(params.setup.suspension - ideal.suspension);
  const gearDiff = Math.abs(params.setup.gearRatio - ideal.gearRatio);
  const setupPenalty = (aeroDiff + pressDiff + suspDiff + gearDiff) * 0.022;

  const hqGain =
    (params.hqStats.engineLvl - 1) * 0.045 +
    (params.hqStats.aeroLvl - 1) * 0.04 +
    (params.hqStats.drsLvl - 1) * 0.025 +
    (params.hqStats.chassisLvl - 1) * 0.02;
  const driverGain = ((params.driverPace - 65) / 35) * 1.45;
  const variance = (Math.random() - 0.5) * (params.varianceSpan ?? 0.55);

  const lapTimeSec = Number(
    Math.max(48, circuit.baseLapSec + setupPenalty - hqGain - driverGain + variance).toFixed(3)
  );
  const avgDiff = (aeroDiff + suspDiff + gearDiff + pressDiff) / 4;
  const feedback =
    avgDiff <= 8
      ? 'Puesta a punto ÓPTIMA: balance aerodinámico y tracción clavados para este trazado.'
      : avgDiff <= 18
        ? 'Buen equilibrio general: pequeño margen de mejora en ala o relación de marchas.'
        : 'Setup desajustado: revisa la carga aerodinámica y la presión de neumáticos.';
  return { lapTimeSec, feedback };
}

function sanitizePreRaceStrategy(raw: unknown, fallback?: OnlinePreRaceStrategy): OnlinePreRaceStrategy {
  const base: OnlinePreRaceStrategy = fallback ?? {
    setup: { aero: 60, tyrePressure: 21.8, suspension: 60, gearRatio: 65 },
    startCompound: 'M',
    nextCompound: 'H',
    startFuelLiters: 75,
    refuelTargetLiters: 100,
    updatedAt: Date.now(),
  };
  if (!raw || typeof raw !== 'object') return { ...base, updatedAt: Date.now() };
  const obj = raw as Record<string, unknown>;
  const rawSetup = (obj.setup && typeof obj.setup === 'object' ? obj.setup : {}) as Record<string, unknown>;
  const clamp = (v: unknown, min: number, max: number, def: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
  };
  const validComp = (v: unknown, def: TyreCompoundId): TyreCompoundId =>
    v === 'S' || v === 'M' || v === 'H' || v === 'W' ? v : def;
  const validStartFuel = [55, 75, 100].includes(Number(obj.startFuelLiters))
    ? Number(obj.startFuelLiters)
    : base.startFuelLiters;
  const validRefuel = [0, 50, 75, 100].includes(Number(obj.refuelTargetLiters))
    ? Number(obj.refuelTargetLiters)
    : base.refuelTargetLiters;

  return {
    setup: {
      aero: Math.round(clamp(rawSetup.aero, 0, 100, base.setup.aero)),
      tyrePressure: Number(clamp(rawSetup.tyrePressure, 19.5, 24.5, base.setup.tyrePressure).toFixed(1)),
      suspension: Math.round(clamp(rawSetup.suspension, 0, 100, base.setup.suspension)),
      gearRatio: Math.round(clamp(rawSetup.gearRatio, 0, 100, base.setup.gearRatio)),
    },
    startCompound: validComp(obj.startCompound, base.startCompound),
    nextCompound: validComp(obj.nextCompound, base.nextCompound),
    startFuelLiters: validStartFuel,
    refuelTargetLiters: validRefuel,
    updatedAt: Date.now(),
  };
}

async function ensureCommunityRooms(): Promise<CommunityRaceRoom[]> {
  let rooms = await listCommunityRooms();
  const byId = new Map(rooms.map((r) => [r.id, r]));
  let createdAny = false;
  for (let i = 0; i < ONLINE_CIRCUITS.length; i++) {
    const oc = ONLINE_CIRCUITS[i];
    const roomId = `comm-${oc.id}`;
    if (!byId.has(roomId)) {
      const room: CommunityRaceRoom = {
        id: roomId,
        circuitId: oc.id,
        circuitName: oc.label,
        discipline: i % 3 === 1 ? 'gt' : 'monoplazas',
        raceNumber: 1,
        practiceEntries: [],
        qualyGrid: [],
        chatMessages: [
          {
            id: `cmsg-init-${oc.id}`,
            userId: 'system',
            username: 'Comisariado Comunidad',
            teamName: 'Sala Abierta 24/7',
            text: `Sala infinita de ${oc.label} lista. Corre cuando quieras (incluidos sábados y domingos) y suma XP Online.`,
            createdAt: Date.now(),
            isSystem: true,
          },
        ],
        strategiesByUser: {},
        lastUpdatedAt: Date.now(),
      };
      await saveCommunityRoom(room);
      createdAny = true;
    }
  }
  if (createdAny) {
    rooms = await listCommunityRooms();
  }
  return rooms;
}

async function getSettledAuctionsRaw(): Promise<{
  auctions: OnlineAuctionState;
  settled: boolean;
}> {
  return withTransaction(async (session) => {
    const state = await getOnlineAuctionState(session);
    const now = Date.now();
    if (now < state.endsAt) {
      return { auctions: state, settled: false };
    }

    // Adjudicar lotes ganados al mejor postor
    for (const lot of state.lots) {
      if (!lot.highestBidderUserId) continue;
      try {
        const winnerSave = await getUserSave(lot.highestBidderUserId);
        let nextProf = { ...winnerSave.onlineProfile };
        if (lot.kind === 'driver' && lot.driver) {
          nextProf = {
            ...nextProf,
            titularDriver: { ...lot.driver, health: 100, trainingProgressPct: 0 },
          };
        } else if (lot.kind === 'staff' && lot.staff) {
          const prevActive = nextProf.staffActive[lot.staff.role];
          const nextReserve = prevActive
            ? [prevActive, ...nextProf.staffReserve.filter((s) => s.id !== prevActive.id)].slice(0, 18)
            : nextProf.staffReserve;
          nextProf = {
            ...nextProf,
            staffActive: {
              ...nextProf.staffActive,
              [lot.staff.role]: lot.staff,
            },
            staffReserve: nextReserve,
          };
        }
        await saveUserOnlineProfile(lot.highestBidderUserId, nextProf, session);
      } catch {
        // Skip unreachable/deleted user without breaking auction rotation
      }
    }

    const nextRound = generateOnlineAuctionRound(state.roundNumber + 1, now);
    await saveOnlineAuctionState(nextRound, session);
    return { auctions: nextRound, settled: true };
  });
}

async function enrichLeaguesWithRaceMeta(leagues: OnlineLeague[]): Promise<OnlineLeague[]> {
  return Promise.all(
    leagues.map(async (lg) => {
      const [activeRace, recentResults] = await Promise.all([
        getActiveLeagueRaceForLeague(lg.id),
        listRecentRaceResults(lg.id, 6),
      ]);
      return {
        ...lg,
        timezone: lg.timezone || DEFAULT_LEAGUE_TIMEZONE,
        raceDays: Array.isArray(lg.raceDays) && lg.raceDays.length > 0 ? lg.raceDays : DEFAULT_RACE_DAYS,
        lobbyLeadSec: lg.lobbyLeadSec ?? DEFAULT_LOBBY_LEAD_SEC,
        nextRace: activeRace ? toLeagueRaceSummary(activeRace) : null,
        recentResults,
      };
    })
  );
}

async function buildAuthPayload(user: DbUserRow) {
  const [save, rawLeagues, rankedPlayers, communityRooms, recentSignups, auctionRes] = await Promise.all([
    getUserSave(user.id),
    listPublicLeaguesForUser(user.id),
    listRankedBoardForUser(user.id),
    ensureCommunityRooms(),
    listRecentSignups(6),
    getSettledAuctionsRaw(),
  ]);
  const leagues = await enrichLeaguesWithRaceMeta(rawLeagues);
  return {
    account: toPublicAccount(user),
    story: save.story,
    onlineProfile: save.onlineProfile,
    onlineLivery: save.onlineLivery,
    leagues,
    rankedPlayers,
    communityRooms,
    recentSignups,
    auctions: auctionRes.auctions,
    serverNow: Date.now(),
  };
}

function sanitizeStoryState(raw: unknown, fallbackTeamName: string): StoryState | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = stripPrototypePollution(raw as StoryState);
  if (!Array.isArray(obj.hqModules) || !Array.isArray(obj.carParts)) return null;

  const clampNum = (n: unknown, min: number, max: number, def: number) => {
    const parsed = Number(n);
    if (!Number.isFinite(parsed)) return def;
    return Math.max(min, Math.min(max, parsed));
  };

  return {
    ...obj,
    discipline: VALID_DISCIPLINES.has(obj.discipline) ? obj.discipline : 'monoplazas',
    seriesTierIndex: Math.round(clampNum(obj.seriesTierIndex, 0, 5, 0)),
    teamName: sanitizePlainText(obj.teamName, 40) || fallbackTeamName,
    budgetM: Number(clampNum(obj.budgetM, -200, 2000, 10).toFixed(2)),
    moral: Math.round(clampNum(obj.moral, 0, 100, 65)),
    reputacion: Math.round(clampNum(obj.reputacion, 0, 100, 40)),
    fama: Math.round(clampNum(obj.fama, 0, 100, 35)),
    racesCompleted: Math.round(clampNum(obj.racesCompleted, 0, 10000, 0)),
    seasonsCompleted: Math.round(clampNum(obj.seasonsCompleted, 0, 500, 0)),
    standingsPoints: Math.round(clampNum(obj.standingsPoints, 0, 100000, 0)),
    simulatorLevel: Math.round(clampNum(obj.simulatorLevel, 1, 50, 1)),
    livery: {
      primaryColor: sanitizeHexColor(obj.livery?.primaryColor, '#00dce3'),
      secondaryColor: sanitizeHexColor(obj.livery?.secondaryColor, '#12121d'),
      accentColor: sanitizeHexColor(obj.livery?.accentColor, '#e00600'),
      number: sanitizePlainText(obj.livery?.number ?? '27', 3) || '27',
      finish:
        obj.livery?.finish === 'mate' ||
        obj.livery?.finish === 'brillo' ||
        obj.livery?.finish === 'carbono'
          ? obj.livery.finish
          : 'carbono',
    },
  };
}

function sanitizeLivery(raw: unknown, fallback = DEFAULT_ONLINE_LIVERY) {
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Record<string, unknown>;
  return {
    primaryColor: sanitizeHexColor(r.primaryColor, fallback.primaryColor),
    secondaryColor: sanitizeHexColor(r.secondaryColor, fallback.secondaryColor),
    accentColor: sanitizeHexColor(r.accentColor, fallback.accentColor),
    number: sanitizePlainText(r.number ?? fallback.number, 3) || fallback.number,
    finish:
      r.finish === 'mate' || r.finish === 'brillo' || r.finish === 'carbono'
        ? r.finish
        : fallback.finish,
  };
}

async function startServer() {
  const useProdStatic = IS_PROD && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (!useProdStatic && !process.env.DISABLE_HMR) {
    process.env.DISABLE_HMR = 'true';
  }
  const [, viteDevServer] = await Promise.all([
    connectDatabase(),
    useProdStatic
      ? Promise.resolve(null)
      : createViteServer({
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: 'spa',
        }),
  ]);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  interface WsClientState {
    userId: string;
    username: string;
    teamName: string;
    rooms: Set<string>;
  }
  const wsClients = new Map<WebSocket, WsClientState>();
  const broadcastGlobal = (payload: Record<string, unknown>) => {
    const raw = JSON.stringify(payload);
    for (const [sock, info] of wsClients.entries()) {
      if (info && sock.readyState === WebSocket.OPEN) {
        sock.send(raw);
      }
    }
  };
  const broadcastRoom = (roomKey: string, payload: Record<string, unknown>) => {
    const raw = JSON.stringify(payload);
    const payloadBytes = Buffer.byteLength(raw, 'utf8');
    let recipientCount = 0;
    for (const [sock, info] of wsClients.entries()) {
      if (info && sock.readyState === WebSocket.OPEN && info.rooms.has(roomKey)) {
        sock.send(raw);
        recipientCount += 1;
      }
    }
    return { recipientCount, payloadBytes };
  };

  const raceScheduler = new LeagueRaceScheduler({ broadcastGlobal, broadcastRoom });
  const wsCmdLimiter = new SlidingRateLimiter(10_000, 30);

  app.use(securityHeadersMiddleware);

  // Digital Asset Links opcional para verificar un APK TWA gratuito (PWABuilder) o Google Play en el futuro
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const packageName = process.env.ANDROID_PACKAGE_NAME?.trim();
    const rawFingerprints = process.env.ANDROID_SHA256_FINGERPRINTS?.trim() ?? '';
    const fingerprints = rawFingerprints
      .split(',')
      .map((fp) => fp.trim().toUpperCase())
      .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (!packageName || fingerprints.length === 0) {
      res.status(200).json([]);
      return;
    }
    res.status(200).json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  // Stripe Webhook (raw body HMAC verification, exempt from same-origin browser guard)
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '256kb' }), asyncRoute(async (req, res) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      res.status(503).json({ error: 'Stripe webhook not configured.' });
      return;
    }
    const sigHeader = req.headers['stripe-signature'];
    if (typeof sigHeader !== 'string') {
      res.status(400).json({ error: 'Missing Stripe signature.' });
      return;
    }
    const parts = sigHeader.split(',').reduce<Record<string, string[]>>((acc, item) => {
      const [k, v] = item.split('=');
      if (k && v) {
        acc[k.trim()] = acc[k.trim()] ?? [];
        acc[k.trim()].push(v.trim());
      }
      return acc;
    }, {});
    const timestamp = parts.t?.[0];
    const signatures = parts.v1 ?? [];
    if (!timestamp || signatures.length === 0) {
      res.status(400).json({ error: 'Malformed Stripe signature.' });
      return;
    }
    const tsNum = Number(timestamp);
    if (!Number.isFinite(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > 300) {
      res.status(400).json({ error: 'Expired Stripe signature timestamp.' });
      return;
    }
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const expectedSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${timestamp}.${rawBody}`, 'utf8')
      .digest('hex');
    const valid = signatures.some((sig) => timingSafeSecretMatch(sig, expectedSig));
    if (!valid) {
      res.status(400).json({ error: 'Invalid Stripe signature.' });
      return;
    }

    let event: { type?: string; data?: { object?: Record<string, unknown> } };
    try {
      event = JSON.parse(rawBody) as { type?: string; data?: { object?: Record<string, unknown> } };
    } catch {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }

    if (event.type === 'checkout.session.completed') {
      const sessionObj = event.data?.object ?? {};
      const sessionId = typeof sessionObj.id === 'string' ? sessionObj.id : '';
      const paymentStatus = typeof sessionObj.payment_status === 'string' ? sessionObj.payment_status : '';
      const metadata = (sessionObj.metadata && typeof sessionObj.metadata === 'object'
        ? sessionObj.metadata
        : {}) as Record<string, unknown>;
      const kind = typeof metadata.kind === 'string' ? metadata.kind : '';
      const userId = typeof metadata.userId === 'string' ? metadata.userId : '';

      if (kind === 'donation') {
        // Voluntary donation acknowledged; no game entitlement mutated.
      } else if (kind === 'custom_story') {
        const amountTotal = typeof sessionObj.amount_total === 'number' ? sessionObj.amount_total : 0;
        const currency = typeof sessionObj.currency === 'string' ? sessionObj.currency.toLowerCase() : '';
        if (
          sessionId &&
          paymentStatus === 'paid' &&
          userId &&
          amountTotal === 399 &&
          currency === 'eur'
        ) {
          const unlocked = await tryUnlockCustomStory(sessionId, userId);
          if (unlocked) {
            const freshUser = await getUserById(userId);
            if (freshUser) {
              for (const [sock, info] of wsClients.entries()) {
                if (info.userId === userId && sock.readyState === WebSocket.OPEN) {
                  sock.send(JSON.stringify({
                    type: 'custom_story:unlocked',
                    account: toPublicAccount(freshUser),
                  }));
                }
              }
            }
          }
        }
      } else {
        const packId = typeof metadata.packId === 'string' ? metadata.packId : '';
        const pack = COIN_PACKS.find((p) => p.id === packId);

        if (sessionId && paymentStatus === 'paid' && userId && pack) {
          const credited = await tryCreditStripeCoins(sessionId, userId, pack.id, pack.coins);
          if (credited) {
            const save = await getUserSave(userId);
            for (const [sock, info] of wsClients.entries()) {
              if (info.userId === userId && sock.readyState === WebSocket.OPEN) {
                sock.send(JSON.stringify({
                  type: 'coins:credited',
                  coins: pack.coins,
                  onlineProfile: save.onlineProfile,
                }));
              }
            }
          }
        }
      }
    }
    res.json({ received: true });
  }));

  app.use(sameOriginMutationGuard);
  app.use(express.json({ limit: '1500kb' }));

  app.use('/api', (req, res, next) => {
    const ipKey = getClientIp(req);
    const lim = apiLimiter.hit(ipKey);
    if (!lim.allowed) {
      res.setHeader('Retry-After', String(lim.retryAfterSec));
      res.status(429).json({ error: 'Demasiadas peticiones. Espera un momento e inténtalo de nuevo.' });
      return;
    }
    if (req.body && typeof req.body === 'object') {
      req.body = stripPrototypePollution(req.body);
    }
    next();
  });

  // -------------------------------------------------------------------------
  // HEALTH & SERVER CLOCK / RECENT SIGNUPS
  // -------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/online/server-clock', (_req, res) => {
    const nowMs = Date.now();
    const clock = getMadridClockParts(nowMs);
    res.json({ nowMs, serverNowUtc: nowMs, ...clock });
  });

  app.get('/api/recent-signups', asyncRoute(async (_req, res) => {
    res.json({ signups: await listRecentSignups(8) });
  }));

  // -------------------------------------------------------------------------
  // AUTHENTICATION ROUTES
  // -------------------------------------------------------------------------
  app.post('/api/auth/register', asyncRoute(async (req, res) => {
    try {
      const ip = getClientIp(req);
      const regLim = registerLimiter.hit(ip);
      if (!regLim.allowed) {
        res.setHeader('Retry-After', String(regLim.retryAfterSec));
        res.status(429).json({ error: 'Límite de registros alcanzado temporalmente. Inténtalo más tarde.' });
        return;
      }

      const uCheck = validateUsername(req.body?.username);
      if (!uCheck.ok) {
        res.status(400).json({ error: uCheck.error });
        return;
      }
      const tCheck = validateTeamName(req.body?.teamName);
      if (!tCheck.ok) {
        res.status(400).json({ error: tCheck.error });
        return;
      }
      const pCheck = validatePassword(req.body?.password);
      if (!pCheck.ok) {
        res.status(400).json({ error: pCheck.error });
        return;
      }
      const eCheck = validateOptionalEmail(req.body?.email);
      if (!eCheck.ok) {
        res.status(400).json({ error: eCheck.error });
        return;
      }

      const usernameKey = normalizeUserKey(uCheck.value);
      const envAdminCfgs = getEnvAdminConfigs();
      if (
        RESERVED_ADMIN_KEYS.has(usernameKey) ||
        envAdminCfgs.some((cfg) => cfg.usernameKey && cfg.usernameKey === usernameKey)
      ) {
        res.status(409).json({ error: 'Ese nombre de usuario está reservado.' });
        return;
      }
      if (await getUserByUsernameKey(usernameKey)) {
        res.status(409).json({ error: 'Ese nombre de usuario ya está registrado.' });
        return;
      }

      const { saltHex, hashHex } = await hashPasswordAsync(pCheck.value);
      const emailEnc = encryptSensitiveField(eCheck.value);
      const created = await createUserWithSave({
        username: uCheck.value,
        usernameKey,
        teamName: tCheck.value,
        emailEnc,
        passwordSalt: saltHex,
        passwordHash: hashHex,
        isAdmin: false,
      });

      const { token, tokenHash } = createSessionToken();
      await insertSession(tokenHash, created.id);
      const signupEvt = await recordRecentSignup(created.username);
      broadcastGlobal({ type: 'user:registered', event: signupEvt });

      const authPayload = await buildAuthPayload(created);
      res.status(201).json({
        token,
        ...authPayload,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        res.status(409).json({ error: 'Ese nombre de usuario ya está registrado.' });
        return;
      }
      res.status(500).json({ error: 'No se pudo completar el registro en este momento.' });
    }
  }));

  app.post('/api/auth/login', asyncRoute(async (req, res) => {
    try {
      const usernameRaw = typeof req.body?.username === 'string' ? req.body.username : '';
      const passwordRaw = typeof req.body?.password === 'string' ? req.body.password : '';
      const usernameKey = normalizeUserKey(usernameRaw);
      const ip = getClientIp(req);
      const failKey = `${ip}:${usernameKey || 'anon'}`;

      const preCheck = authFailLimiter.check(failKey);
      if (!preCheck.allowed) {
        res.setHeader('Retry-After', String(preCheck.retryAfterSec));
        res.status(429).json({
          error: `Demasiados intentos fallidos. Espera ${preCheck.retryAfterSec}s antes de reintentar.`,
        });
        return;
      }

      if (!usernameKey || !passwordRaw || passwordRaw.length > 128) {
        authFailLimiter.hit(failKey);
        res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
        return;
      }

      const tLoginStart = performance.now();
      const matchedEnvAdmin = getEnvAdminConfigs().find(
        (cfg) => cfg.usernameKey && cfg.usernameKey === usernameKey
      );
      if (matchedEnvAdmin) {
        if (!timingSafeSecretMatch(passwordRaw, matchedEnvAdmin.passcode)) {
          authFailLimiter.hit(failKey);
          res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
          return;
        }

        const passcodeDigest = crypto
          .createHash('sha256')
          .update(matchedEnvAdmin.passcode)
          .digest('hex');
        const syncedCache = (globalThis as { __uracerEnvAdminDigest?: Map<string, string> })
          .__uracerEnvAdminDigest ?? new Map<string, string>();
        (globalThis as { __uracerEnvAdminDigest?: Map<string, string> }).__uracerEnvAdminDigest =
          syncedCache;

        let adminUser =
          syncedCache.get(matchedEnvAdmin.usernameKey) === passcodeDigest
            ? await getUserByUsernameKey(matchedEnvAdmin.usernameKey)
            : null;
        let scryptMs = 0;
        if (!adminUser) {
          const tHash = performance.now();
          const { saltHex, hashHex } = await hashPasswordAsync(passwordRaw);
          scryptMs = Math.round(performance.now() - tHash);
          adminUser = await upsertEnvAdminUser({
            username: matchedEnvAdmin.username,
            usernameKey: matchedEnvAdmin.usernameKey,
            passwordSalt: saltHex,
            passwordHash: hashHex,
          });
          syncedCache.set(matchedEnvAdmin.usernameKey, passcodeDigest);
        }
        authFailLimiter.reset(failKey);
        const { token, tokenHash } = createSessionToken();
        await insertSession(tokenHash, adminUser.id);
        const authPayload = await buildAuthPayload(adminUser);
        console.log(
          `[Auth] env-admin login ok | scrypt=${scryptMs}ms total=${Math.round(performance.now() - tLoginStart)}ms`
        );
        res.json({
          token,
          ...authPayload,
        });
        return;
      }

      const tDb0 = performance.now();
      const user = await getUserByUsernameKey(usernameKey);
      const dbMs = Math.round(performance.now() - tDb0);

      const tScrypt0 = performance.now();
      const valid = user
        ? await verifyPasswordAsync(passwordRaw, user.password_salt, user.password_hash)
        : false;
      const scryptMs = Math.round(performance.now() - tScrypt0);

      if (!user || !valid) {
        authFailLimiter.hit(failKey);
        console.log(
          `[Auth] login fail | db=${dbMs}ms scrypt=${scryptMs}ms total=${Math.round(performance.now() - tLoginStart)}ms`
        );
        res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
        return;
      }

      authFailLimiter.reset(failKey);
      const { token, tokenHash } = createSessionToken();
      await insertSession(tokenHash, user.id);

      const authPayload = await buildAuthPayload(user);
      console.log(
        `[Auth] login ok | db=${dbMs}ms scrypt=${scryptMs}ms total=${Math.round(performance.now() - tLoginStart)}ms`
      );
      res.json({
        token,
        ...authPayload,
      });
    } catch {
      res.status(500).json({ error: 'Error al verificar credenciales.' });
    }
  }));

  app.post('/api/auth/logout', asyncRoute(async (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      await deleteSessionByHash(hashSessionToken(token));
    }
    res.json({ ok: true });
  }));

  app.get('/api/auth/me', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const freshUser = await getUserById(req.authUser!.id);
    if (!freshUser) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }
    res.json(await buildAuthPayload(freshUser));
  }));

  // -------------------------------------------------------------------------
  // ADMIN STATUS & FIRST-RUN / PASSCODE CLAIM FOR ONLINE DEVELOPMENT
  // -------------------------------------------------------------------------
  app.get('/api/admin/status', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const freshUser = await getUserById(req.authUser!.id);
    if (!freshUser) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }
    const envAdminCfg = getEnvAdminConfig();
    res.json({
      hasAdmin: await hasAnyAdmin(),
      envPasscodeConfigured: Boolean(envAdminCfg),
      envUsernameRequired: Boolean(envAdminCfg?.usernameKey),
      isAdmin: Boolean(freshUser.is_admin),
    });
  }));

  app.post('/api/admin/claim', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const freshUser = await getUserById(req.authUser!.id);
    if (!freshUser) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }

    if (freshUser.is_admin) {
      res.json(await buildAuthPayload(freshUser));
      return;
    }

    const ip = getClientIp(req);
    const claimKey = `${ip}:${freshUser.id}`;
    const limCheck = adminClaimLimiter.check(claimKey);
    if (!limCheck.allowed) {
      res.setHeader('Retry-After', String(limCheck.retryAfterSec));
      res.status(429).json({
        error: `Demasiados intentos. Espera ${limCheck.retryAfterSec}s antes de reintentar.`,
      });
      return;
    }

    const envAdminCfg = getEnvAdminConfig();
    if (envAdminCfg) {
      if (envAdminCfg.usernameKey && freshUser.username_key !== envAdminCfg.usernameKey) {
        adminClaimLimiter.hit(claimKey);
        res.status(403).json({
          error: 'Inicia sesión con el usuario Admin configurado en el servidor.',
        });
        return;
      }
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      if (!passcode || passcode.length > 128 || !timingSafeSecretMatch(passcode, envAdminCfg.passcode)) {
        adminClaimLimiter.hit(claimKey);
        res.status(403).json({ error: 'Código de administrador incorrecto.' });
        return;
      }

      const promoted = await promoteUserToAdmin(freshUser.id);
      adminClaimLimiter.reset(claimKey);
      res.json(await buildAuthPayload(promoted));
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    if (
      !currentPassword ||
      currentPassword.length > 128 ||
      !(await verifyPasswordAsync(currentPassword, freshUser.password_salt, freshUser.password_hash))
    ) {
      adminClaimLimiter.hit(claimKey);
      res.status(403).json({ error: 'Debes confirmar la contraseña actual de tu cuenta.' });
      return;
    }

    try {
      const promoted = await withTransaction(async (session) => {
        if (await hasAnyAdmin(session)) return null;
        return promoteUserToAdmin(freshUser.id, session);
      });
      if (!promoted) {
        res.status(403).json({
          error: 'El acceso Admin ya fue reclamado en este servidor. Modo Online bloqueado.',
        });
        return;
      }
      adminClaimLimiter.reset(claimKey);
      res.json(await buildAuthPayload(promoted));
    } catch {
      res.status(500).json({ error: 'No se pudo activar el acceso Admin.' });
    }
  }));

  app.get('/api/admin/accounts', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const freshUser = await getUserById(req.authUser!.id);
    if (!freshUser || !freshUser.is_admin) {
      res.status(403).json({ error: 'Solo los administradores pueden ver esta lista.' });
      return;
    }
    res.json({
      admins: await listAdminUsers(),
      envAdmin2Configured: Boolean(process.env.ADMIN2_USERNAME?.trim() && (process.env.ADMIN2_PASSCODE?.length ?? 0) >= 8),
    });
  }));

  app.post('/api/admin/accounts', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const actor = await getUserById(req.authUser!.id);
    if (!actor || !actor.is_admin) {
      res.status(403).json({ error: 'Solo una cuenta Admin puede crear otra cuenta Admin.' });
      return;
    }

    const ip = getClientIp(req);
    const limCheck = adminClaimLimiter.hit(`${ip}:create:${actor.id}`);
    if (!limCheck.allowed) {
      res.setHeader('Retry-After', String(limCheck.retryAfterSec));
      res.status(429).json({
        error: `Demasiados intentos. Espera ${limCheck.retryAfterSec}s antes de reintentar.`,
      });
      return;
    }

    const uCheck = validateUsername(req.body?.username);
    if (!uCheck.ok) {
      res.status(400).json({ error: uCheck.error });
      return;
    }
    const tCheck = validateTeamName(req.body?.teamName || 'uRacer Mobile Lab');
    if (!tCheck.ok) {
      res.status(400).json({ error: tCheck.error });
      return;
    }
    const pCheck = validatePassword(req.body?.password);
    if (!pCheck.ok) {
      res.status(400).json({ error: pCheck.error });
      return;
    }

    const usernameKey = normalizeUserKey(uCheck.value);
    const existing = await getUserByUsernameKey(usernameKey);
    if (existing) {
      res.status(409).json({
        error: existing.is_admin
          ? `La cuenta admin "${existing.username}" ya existe.`
          : 'Ese nombre de usuario ya está registrado por otro jugador.',
      });
      return;
    }

    const { saltHex, hashHex } = await hashPasswordAsync(pCheck.value);
    const created = await createUserWithSave({
      username: uCheck.value,
      usernameKey,
      teamName: tCheck.value,
      emailEnc: null,
      passwordSalt: saltHex,
      passwordHash: hashHex,
      isAdmin: true,
      initialLevel: 15,
      initialXp: 1400,
    });
    adminClaimLimiter.reset(`${ip}:create:${actor.id}`);

    res.status(201).json({
      created: {
        id: created.id,
        username: created.username,
        teamName: created.team_name,
        level: created.level,
        xp: created.xp,
        isAdmin: Boolean(created.is_admin),
      },
      admins: await listAdminUsers(),
    });
  }));

  // -------------------------------------------------------------------------
  // STORY & ACCOUNT STATE SYNC (AUTHORITATIVE SERVER GUARDS)
  // -------------------------------------------------------------------------
  app.put('/api/game/state', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    try {
      const user = await getUserById(req.authUser!.id);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }

      const currentSave = await getUserSave(user.id);
      const bodyStory = req.body?.story;
      const cleanStory =
        bodyStory === null
          ? null
          : bodyStory !== undefined
            ? sanitizeStoryState(bodyStory, 'uRacer Racing Team')
            : currentSave.story;

      if (!user.is_admin && cleanStory?.discipline === 'resistencia') {
        res.status(403).json({
          error: 'Modo Resistencia bloqueado al público temporalmente. Solo disponible para Admin.',
        });
        return;
      }

      const cleanLivery =
        req.body?.onlineLivery !== undefined
          ? sanitizeLivery(req.body.onlineLivery, currentSave.onlineLivery)
          : currentSave.onlineLivery;

      // Bound XP progression per save request to prevent forged instant Level 99 tampering
      let nextXp = user.xp;
      if (req.body?.account && typeof req.body.account.xp === 'number' && Number.isFinite(req.body.account.xp)) {
        const requestedXp = Math.round(req.body.account.xp);
        if (requestedXp >= user.xp) {
          nextXp = Math.min(user.xp + 2000, Math.max(0, requestedXp));
        }
      }
      const nextLevel = Math.floor(nextXp / 100) + 1;
      const updatedUser = await saveUserGameState({
        userId: user.id,
        teamName: user.team_name,
        xp: nextXp,
        level: nextLevel,
        story: cleanStory,
        onlineLivery: cleanLivery,
      });
      res.json({
        account: toPublicAccount(updatedUser),
        story: cleanStory,
        onlineLivery: cleanLivery,
      });
    } catch {
      res.status(500).json({ error: 'No se pudo guardar el progreso en el servidor.' });
    }
  }));

  // -------------------------------------------------------------------------
  // ONLINE AUTHORITATIVE ENDPOINTS
  // -------------------------------------------------------------------------
  function requireOnlineUnlocked(_user: DbUserRow, _res: Response): boolean {
    // Unlocked for all registered players so real multiplayer leagues work across accounts.
    return true;
  }

  app.use('/api/online', requireAuth, asyncRoute(async (req: AuthedRequest, res, next) => {
    const user = await getUserById(req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (!requireOnlineUnlocked(user, res)) return;
    next();
  }));

  app.post('/api/online/store/checkout', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      res.status(503).json({
        configured: false,
        error:
          'Pasarela de tarjeta pendiente de activar: configura STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET en el servidor para recibir pagos reales.',
      });
      return;
    }

    const packId = typeof req.body?.packId === 'string' ? req.body.packId : '';
    const pack = COIN_PACKS.find((p) => p.id === packId);
    if (!pack) {
      res.status(400).json({ error: 'Paquete de Coins no válido.' });
      return;
    }

    const proto = (req.get('x-forwarded-proto')?.split(',')[0] || req.protocol || 'https').trim();
    const host = (req.get('x-forwarded-host')?.split(',')[0] || req.get('host') || '').trim();
    const originHeader = req.get('origin')?.trim();
    const baseUrl =
      process.env.APP_URL?.trim()?.replace(/\/$/, '') ||
      (originHeader && /^https?:\/\//i.test(originHeader)
        ? originHeader.replace(/\/$/, '')
        : `${proto}://${host}`);
    const bodyParams = new URLSearchParams();
    bodyParams.set('mode', 'payment');
    bodyParams.set('payment_method_types[0]', 'card');
    bodyParams.set('line_items[0][price_data][currency]', 'eur');
    bodyParams.set('line_items[0][price_data][product_data][name]', `${pack.coins} Coins Online · uRacerManager`);
    bodyParams.set('line_items[0][price_data][unit_amount]', String(Math.round(pack.priceEur * 100)));
    bodyParams.set('line_items[0][quantity]', '1');
    bodyParams.set('metadata[userId]', user.id);
    bodyParams.set('metadata[packId]', pack.id);
    bodyParams.set('metadata[coins]', String(pack.coins));
    bodyParams.set(
      'success_url',
      `${baseUrl}/?checkout=success&pack=${encodeURIComponent(pack.id)}&session_id={CHECKOUT_SESSION_ID}`
    );
    bodyParams.set('cancel_url', `${baseUrl}/?checkout=cancelled`);

    try {
      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: bodyParams.toString(),
      });
      const data = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !data.url) {
        res.status(502).json({
          configured: true,
          error: data.error?.message || 'Stripe no pudo crear la sesión de pago.',
        });
        return;
      }
      res.json({ configured: true, url: data.url, sessionId: data.id });
    } catch {
      res.status(502).json({ configured: true, error: 'Error conectando con la pasarela Stripe.' });
    }
  }));

  app.post('/api/online/store/verify-session', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!stripeKey || !/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Sesión de pago no válida.' });
      return;
    }

    try {
      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${stripeKey}` },
        }
      );
      const sessionObj = (await stripeRes.json()) as {
        id?: string;
        payment_status?: string;
        metadata?: Record<string, string>;
      };
      if (!stripeRes.ok || sessionObj.payment_status !== 'paid') {
        res.status(400).json({ error: 'El pago aún no figura como completado en Stripe.' });
        return;
      }
      const metaUserId = sessionObj.metadata?.userId ?? '';
      const packId = sessionObj.metadata?.packId ?? '';
      const pack = COIN_PACKS.find((p) => p.id === packId);
      if (metaUserId !== user.id || !pack) {
        res.status(403).json({ error: 'La sesión de pago no corresponde a esta cuenta.' });
        return;
      }

      const newlyCredited = await tryCreditStripeCoins(sessionId, user.id, pack.id, pack.coins);
      const save = await getUserSave(user.id);
      res.json({
        credited: newlyCredited,
        coins: pack.coins,
        onlineProfile: save.onlineProfile,
      });
    } catch {
      res.status(502).json({ error: 'No se pudo verificar el pago con Stripe.' });
    }
  }));

  const resolveCheckoutBaseUrl = (req: Request): string => {
    const envUrl = process.env.APP_URL?.trim()?.replace(/\/$/, '');
    if (envUrl && /^https?:\/\//i.test(envUrl)) return envUrl;
    const originHeader = req.get('origin')?.trim();
    if (originHeader && /^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/i.test(originHeader)) {
      return originHeader.replace(/\/$/, '');
    }
    const protoRaw = (req.get('x-forwarded-proto')?.split(',')[0] || req.protocol || 'https').trim();
    const proto = protoRaw === 'http' ? 'http' : 'https';
    const hostRaw = (req.get('x-forwarded-host')?.split(',')[0] || req.get('host') || 'localhost:3000').trim();
    const safeHost = /^[a-zA-Z0-9.-]+(?::\d+)?$/.test(hostRaw) ? hostRaw : 'localhost:3000';
    return `${proto}://${safeHost}`;
  };

  const CUSTOM_STORY_PRICE_CENTS = 399;

  app.post('/api/stripe/custom-story/checkout', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (user.custom_story_unlocked) {
      res.json({ configured: true, alreadyUnlocked: true, account: toPublicAccount(user) });
      return;
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      res.status(503).json({
        configured: false,
        error:
          'Pasarela Stripe pendiente de activar en el servidor. Configura STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET para habilitar el pago de 3,99 €.',
      });
      return;
    }

    const baseUrl = resolveCheckoutBaseUrl(req);
    const bodyParams = new URLSearchParams();
    bodyParams.set('mode', 'payment');
    bodyParams.set('payment_method_types[0]', 'card');
    bodyParams.set('line_items[0][price_data][currency]', 'eur');
    bodyParams.set('line_items[0][price_data][product_data][name]', 'Diseña tu historia · uRacerManager');
    bodyParams.set(
      'line_items[0][price_data][product_data][description]',
      'Acceso permanente al creador de historias personalizadas: presupuesto, IA, categoría y reglas a medida.'
    );
    bodyParams.set('line_items[0][price_data][unit_amount]', String(CUSTOM_STORY_PRICE_CENTS));
    bodyParams.set('line_items[0][quantity]', '1');
    bodyParams.set('metadata[kind]', 'custom_story');
    bodyParams.set('metadata[userId]', user.id);
    bodyParams.set(
      'success_url',
      `${baseUrl}/?checkout=custom_story_success&session_id={CHECKOUT_SESSION_ID}`
    );
    bodyParams.set('cancel_url', `${baseUrl}/?checkout=cancelled`);

    try {
      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: bodyParams.toString(),
      });
      const data = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !data.url) {
        res.status(502).json({
          configured: true,
          error: data.error?.message || 'Stripe no pudo crear la sesión de pago.',
        });
        return;
      }
      res.json({ configured: true, url: data.url, sessionId: data.id });
    } catch {
      res.status(502).json({ configured: true, error: 'Error conectando con la pasarela Stripe.' });
    }
  }));

  app.post('/api/stripe/custom-story/verify', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!stripeKey || !/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Sesión de pago no válida.' });
      return;
    }

    try {
      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          headers: { Authorization: `Bearer ${stripeKey}` },
        }
      );
      const sessionObj = (await stripeRes.json()) as {
        id?: string;
        payment_status?: string;
        amount_total?: number;
        currency?: string;
        metadata?: Record<string, string>;
      };
      if (!stripeRes.ok || sessionObj.payment_status !== 'paid') {
        res.status(400).json({ error: 'El pago aún no figura como completado en Stripe.' });
        return;
      }
      const metaUserId = sessionObj.metadata?.userId ?? '';
      const metaKind = sessionObj.metadata?.kind ?? '';
      const currency = (sessionObj.currency ?? '').toLowerCase();
      if (
        metaKind !== 'custom_story' ||
        metaUserId !== user.id ||
        sessionObj.amount_total !== CUSTOM_STORY_PRICE_CENTS ||
        currency !== 'eur'
      ) {
        res.status(403).json({ error: 'La sesión de pago no corresponde a este desbloqueo.' });
        return;
      }

      const newlyUnlocked = await tryUnlockCustomStory(sessionId, user.id);
      const freshUser = (await getUserById(user.id)) ?? user;
      res.json({
        unlocked: Boolean(freshUser.custom_story_unlocked),
        newlyUnlocked,
        account: toPublicAccount(freshUser),
      });
    } catch {
      res.status(502).json({ error: 'No se pudo verificar el pago con Stripe.' });
    }
  }));

  app.post('/api/stripe/donation/checkout', asyncRoute(async (req, res) => {
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      res.status(503).json({
        configured: false,
        error:
          'Donaciones pendientes de activar en el servidor. Configura STRIPE_SECRET_KEY para recibir aportes voluntarios.',
      });
      return;
    }

    const rawAmount = Number(req.body?.amountEur);
    if (!Number.isFinite(rawAmount)) {
      res.status(400).json({ error: 'Importe de donación no válido.' });
      return;
    }
    const amountCents = Math.round(rawAmount * 100);
    if (amountCents < 100 || amountCents > 50000) {
      res.status(400).json({ error: 'El importe debe estar entre 1 € y 500 €.' });
      return;
    }

    const baseUrl = resolveCheckoutBaseUrl(req);
    const bodyParams = new URLSearchParams();
    bodyParams.set('mode', 'payment');
    bodyParams.set('payment_method_types[0]', 'card');
    bodyParams.set('line_items[0][price_data][currency]', 'eur');
    bodyParams.set('line_items[0][price_data][product_data][name]', 'Apoyo voluntario · uRacerManager');
    bodyParams.set(
      'line_items[0][price_data][product_data][description]',
      'Donación voluntaria para apoyar el desarrollo y mantenimiento continuo de uRacerManager.'
    );
    bodyParams.set('line_items[0][price_data][unit_amount]', String(amountCents));
    bodyParams.set('line_items[0][quantity]', '1');
    bodyParams.set('metadata[kind]', 'donation');
    bodyParams.set('metadata[amountCents]', String(amountCents));
    bodyParams.set('success_url', `${baseUrl}/?checkout=donation_success&amount=${amountCents}`);
    bodyParams.set('cancel_url', `${baseUrl}/?checkout=donation_cancelled`);

    try {
      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: bodyParams.toString(),
      });
      const data = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !data.url) {
        res.status(502).json({
          configured: true,
          error: data.error?.message || 'Stripe no pudo iniciar la donación.',
        });
        return;
      }
      res.json({ configured: true, url: data.url, sessionId: data.id });
    } catch {
      res.status(502).json({ configured: true, error: 'Error conectando con la pasarela Stripe.' });
    }
  }));

  app.post('/api/online/sponsor', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const sponsorId = typeof req.body?.sponsorId === 'string' ? req.body.sponsorId : '';
    const sp = ONLINE_SPONSORS.find((s) => s.id === sponsorId);
    if (!sp) {
      res.status(400).json({ error: 'Patrocinador Online no válido.' });
      return;
    }

    const save = await getUserSave(user.id);
    const lvlState = computeOnlineLevelProgress(save.onlineProfile.onlineXp);
    if (lvlState.level < sp.minOnlineLevel) {
      res.status(403).json({
        error: `${sp.brandName} exige Nivel Online ${sp.minOnlineLevel}.`,
      });
      return;
    }

    const nextProfile = { ...save.onlineProfile, activeSponsorId: sp.id };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile });
  }));

  app.post('/api/online/store/redeem-money', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const packId = typeof req.body?.packId === 'string' ? req.body.packId : '';
    const pack = MONEY_PACKS.find((p) => p.id === packId);
    if (!pack) {
      res.status(400).json({ error: 'Paquete de fondos no válido.' });
      return;
    }

    const save = await getUserSave(user.id);
    if (save.onlineProfile.coins < pack.coinsCost) {
      res.status(400).json({ error: `No tienes suficientes Coins (${pack.coinsCost} requeridas).` });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      coins: save.onlineProfile.coins - pack.coinsCost,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM + pack.moneyM).toFixed(2)),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, pack });
  }));

  app.post('/api/online/store/unlock-skin', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const skinId = typeof req.body?.skinId === 'string' ? req.body.skinId : '';
    const skin = TRACK_SKINS.find((s) => s.id === skinId);
    if (!skin) {
      res.status(400).json({ error: 'Aspecto visual de pista no encontrado.' });
      return;
    }

    const save = await getUserSave(user.id);
    if (save.onlineProfile.ownedTrackSkins.includes(skin.id)) {
      const equippedProfile = { ...save.onlineProfile, equippedTrackSkin: skin.id };
      await saveUserOnlineProfile(user.id, equippedProfile);
      res.json({ onlineProfile: equippedProfile, skin, alreadyOwned: true });
      return;
    }

    if (skin.forSale === false) {
      res.status(400).json({ error: 'Este aspecto de pista está reservado para próximas temporadas.' });
      return;
    }

    if (save.onlineProfile.coins < skin.coinsCost) {
      res.status(400).json({
        error: `Necesitas ${skin.coinsCost} Coins para desbloquear ${skin.name}.`,
      });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      coins: save.onlineProfile.coins - skin.coinsCost,
      ownedTrackSkins: [...save.onlineProfile.ownedTrackSkins, skin.id],
      equippedTrackSkin: skin.id,
      onlineFama: Math.min(200, save.onlineProfile.onlineFama + skin.famaBonus),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, skin, alreadyOwned: false });
  }));

  app.post('/api/online/store/equip-skin', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const skinId = typeof req.body?.skinId === 'string' ? req.body.skinId : '';
    const skin = TRACK_SKINS.find((s) => s.id === skinId);
    const save = await getUserSave(user.id);
    if (!skin || !save.onlineProfile.ownedTrackSkins.includes(skin.id)) {
      res.status(403).json({ error: 'Debes desbloquear este aspecto antes de equiparlo.' });
      return;
    }

    const nextProfile = { ...save.onlineProfile, equippedTrackSkin: skin.id };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, skin });
  }));

  app.post('/api/online/store/unlock-helmet', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const helmetId = typeof req.body?.helmetId === 'string' ? req.body.helmetId : '';
    const helmet = HELMET_SKINS.find((h) => h.id === helmetId);
    if (!helmet) {
      res.status(400).json({ error: 'Casco 3D no encontrado.' });
      return;
    }

    const save = await getUserSave(user.id);
    if (helmet.id === 'default' || save.onlineProfile.ownedHelmets.includes(helmet.id)) {
      const equippedProfile = {
        ...save.onlineProfile,
        ownedHelmets: save.onlineProfile.ownedHelmets.includes(helmet.id)
          ? save.onlineProfile.ownedHelmets
          : [...save.onlineProfile.ownedHelmets, helmet.id],
        equippedHelmet: helmet.id,
      };
      await saveUserOnlineProfile(user.id, equippedProfile);
      res.json({ onlineProfile: equippedProfile, helmet, alreadyOwned: true });
      return;
    }

    if (save.onlineProfile.coins < helmet.coinsCost) {
      res.status(400).json({
        error: `Necesitas ${helmet.coinsCost} Coins para desbloquear ${helmet.name}.`,
      });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      coins: save.onlineProfile.coins - helmet.coinsCost,
      ownedHelmets: [...save.onlineProfile.ownedHelmets, helmet.id],
      equippedHelmet: helmet.id,
      onlineFama: Math.min(200, save.onlineProfile.onlineFama + helmet.famaBonus),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, helmet, alreadyOwned: false });
  }));

  app.post('/api/online/store/equip-helmet', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const helmetId = typeof req.body?.helmetId === 'string' ? req.body.helmetId : '';
    const helmet = HELMET_SKINS.find((h) => h.id === helmetId);
    const save = await getUserSave(user.id);
    if (!helmet || (helmet.id !== 'default' && !save.onlineProfile.ownedHelmets.includes(helmet.id))) {
      res.status(403).json({ error: 'Debes desbloquear este casco antes de equiparlo.' });
      return;
    }

    const nextProfile = { ...save.onlineProfile, equippedHelmet: helmet.id };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, helmet });
  }));

  app.post('/api/online/store/redeem-intelligence', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const packId = typeof req.body?.packId === 'string' ? req.body.packId : '';
    const pack = INTELLIGENCE_PACKS.find((p) => p.id === packId);
    if (!pack) {
      res.status(400).json({ error: 'Pack de Puntos de Inteligencia no válido.' });
      return;
    }

    const save = await getUserSave(user.id);
    if (save.onlineProfile.coins < pack.coinsCost) {
      res.status(400).json({ error: `Necesitas ${pack.coinsCost} Coins para este pack.` });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      coins: save.onlineProfile.coins - pack.coinsCost,
      intelligencePoints: save.onlineProfile.intelligencePoints + pack.points,
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, pack });
  }));

  app.post('/api/online/store/redeem-repair', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const packId = typeof req.body?.packId === 'string' ? req.body.packId : '';
    const pack = REPAIR_PACKS.find((p) => p.id === packId);
    if (!pack) {
      res.status(400).json({ error: 'Kit de reparación no válido.' });
      return;
    }

    const save = await getUserSave(user.id);
    if (save.onlineProfile.coins < pack.coinsCost) {
      res.status(400).json({ error: `Necesitas ${pack.coinsCost} Coins para este kit.` });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      coins: save.onlineProfile.coins - pack.coinsCost,
      carParts: save.onlineProfile.carParts.map((part) => ({
        ...part,
        health: Math.min(100, Number((part.health + pack.restorePct).toFixed(1))),
      })),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, pack });
  }));

  app.post('/api/online/hq/upgrade', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const buildingId = req.body?.buildingId as OnlineHQBuildingId | undefined;
    const moduleId = req.body?.moduleId as OnlineHQModuleId | undefined;
    const save = await getUserSave(user.id);
    const onlineLevel = computeOnlineLevelProgress(save.onlineProfile.onlineXp).level;

    if (buildingId) {
      const building = save.onlineProfile.hqBuildings.find((b) => b.id === buildingId);
      if (!building) {
        res.status(400).json({ error: 'Edificio de Sede Central no válido.' });
        return;
      }
      if (building.level >= building.maxLevel) {
        res.status(400).json({ error: `${building.name} ya alcanzó el nivel máximo (50).` });
        return;
      }
      if (building.level >= onlineLevel) {
        res.status(400).json({
          error: `Nivel insuficiente: necesitas Nivel Online ${building.level + 1} para mejorar ${building.name}.`,
        });
        return;
      }
      const costM = getOnlineHqBuildingUpgradeCostM(building.level, buildingId);
      if (save.onlineProfile.onlineBudgetM < costM) {
        res.status(400).json({
          error: `Presupuesto insuficiente (€${costM.toFixed(2)}M requeridos).`,
        });
        return;
      }
      const nextLvl = building.level + 1;
      const nextProfile = {
        ...save.onlineProfile,
        onlineLevel,
        onlineBudgetM: Number((save.onlineProfile.onlineBudgetM - costM).toFixed(2)),
        hqBuildings: save.onlineProfile.hqBuildings.map((b) =>
          b.id === buildingId
            ? {
                ...b,
                level: nextLvl,
                upgradeCostM: getOnlineHqBuildingUpgradeCostM(nextLvl, buildingId),
              }
            : b
        ),
      };
      await saveUserOnlineProfile(user.id, nextProfile);
      res.json({
        onlineProfile: nextProfile,
        upgradedModule: building.name,
        upgradedBuildingId: buildingId,
        nextLevel: nextLvl,
      });
      return;
    }

    const mod = save.onlineProfile.hqModules.find((m) => m.id === moduleId);
    if (!mod || !moduleId) {
      res.status(400).json({ error: 'Edificio de Sede Central Online no válido.' });
      return;
    }

    if (mod.level >= mod.maxLevel) {
      res.status(400).json({ error: `${mod.name} ya alcanzó el nivel máximo (50).` });
      return;
    }
    if (mod.level >= onlineLevel) {
      res.status(400).json({
        error: `Tope alcanzado: necesitas Nivel Online ${mod.level + 1} para mejorar ${mod.name}.`,
      });
      return;
    }

    const costM = getOnlineHqUpgradeCostM(mod.level, moduleId);
    if (save.onlineProfile.onlineBudgetM < costM) {
      res.status(400).json({
        error: `Presupuesto insuficiente (€${costM.toFixed(2)}M requeridos).`,
      });
      return;
    }

    const nextLvl = mod.level + 1;
    const nextProfile = {
      ...save.onlineProfile,
      onlineLevel,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM - costM).toFixed(2)),
      hqModules: save.onlineProfile.hqModules.map((m) =>
        m.id === moduleId
          ? {
              ...m,
              level: nextLvl,
              upgradeCostM: getOnlineHqUpgradeCostM(nextLvl, moduleId),
            }
          : m
      ),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, upgradedModule: mod.name, nextLevel: nextLvl });
  }));

  app.post('/api/online/car/upgrade-stat', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const statId = req.body?.statId as OnlineCarStatId;
    if (!ONLINE_CAR_STAT_META.some((m) => m.id === statId)) {
      res.status(400).json({ error: 'Estadística del vehículo no válida.' });
      return;
    }

    const save = await getUserSave(user.id);
    if (!save.onlineProfile.activeLeagueId) {
      res.status(400).json({
        error:
          'Los Puntos de Inteligencia solo funcionan dentro de una liga activa. Únete a una liga para usarlos.',
      });
      return;
    }
    if (save.onlineProfile.intelligencePoints < 1) {
      res.status(400).json({
        error: 'No tienes Puntos de Inteligencia. Completa carreras de liga o visita la Tienda.',
      });
      return;
    }
    const curVal = save.onlineProfile.carStats[statId];
    if (curVal >= 100) {
      res.status(400).json({ error: 'Esta estadística ya alcanzó el máximo de 100.' });
      return;
    }

    const newVal = Math.min(100, curVal + 2);
    const nextProfile = {
      ...save.onlineProfile,
      intelligencePoints: save.onlineProfile.intelligencePoints - 1,
      carStats: {
        ...save.onlineProfile.carStats,
        [statId]: newVal,
      },
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, statId, newValue: newVal });
  }));

  app.post('/api/online/car/repair', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const partId = req.body?.partId as OnlineCarPartId | 'all';
    if (partId !== 'all' && partId !== 'chassis' && partId !== 'engine' && partId !== 'wings') {
      res.status(400).json({ error: 'Pieza de vehículo Online no válida.' });
      return;
    }

    const save = await getUserSave(user.id);
    const fiabilidadLvl =
      save.onlineProfile.hqBuildings.find((b) => b.id === 'fiabilidad')?.level ?? 1;
    const discount = Math.min(0.45, (fiabilidadLvl - 1) * 0.015);

    const targets = save.onlineProfile.carParts.filter(
      (p) => (partId === 'all' || p.id === partId) && p.health < 99.5
    );
    if (targets.length === 0) {
      res.status(400).json({ error: 'La pieza seleccionada ya está al 100%.' });
      return;
    }

    const totalCostM = Number(
      targets
        .reduce((sum, p) => {
          const missingPct = Math.max(0.05, (100 - p.health) / 100);
          return sum + p.repairCostM * missingPct * (1 - discount);
        }, 0)
        .toFixed(2)
    );

    if (save.onlineProfile.onlineBudgetM < totalCostM) {
      res.status(400).json({
        error: `Presupuesto insuficiente (€${totalCostM.toFixed(2)}M requeridos).`,
      });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM - totalCostM).toFixed(2)),
      carParts: save.onlineProfile.carParts.map((p) =>
        partId === 'all' || p.id === partId ? { ...p, health: 100 } : p
      ),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, totalCostM });
  }));

  app.post('/api/online/car/config', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const save = await getUserSave(user.id);
    const carClass = req.body?.carClass;
    const tyreSupplier = req.body?.tyreSupplier;
    const fuelSupplier = req.body?.fuelSupplier;

    const nextClass: DisciplineId = VALID_DISCIPLINES.has(carClass)
      ? carClass
      : save.onlineProfile.carClass;
    const nextTyre =
      typeof tyreSupplier === 'string' && ONLINE_TYRE_SUPPLIERS.includes(tyreSupplier)
        ? tyreSupplier
        : save.onlineProfile.suppliers.tyreSupplier;
    const nextFuel =
      typeof fuelSupplier === 'string' && ONLINE_FUEL_SUPPLIERS.includes(fuelSupplier)
        ? fuelSupplier
        : save.onlineProfile.suppliers.fuelSupplier;

    const nextProfile = {
      ...save.onlineProfile,
      carClass: nextClass,
      suppliers: {
        tyreSupplier: nextTyre,
        fuelSupplier: nextFuel,
      },
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile });
  }));

  app.post('/api/online/driver/train', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const areaRaw = req.body?.area as OnlineDriverTrainingArea | undefined;
    const validAreas: OnlineDriverTrainingArea[] = [
      'conduccion',
      'defensa',
      'ataque',
      'mental',
      'fisico',
      'todo',
    ];
    const save = await getUserSave(user.id);
    const area: OnlineDriverTrainingArea =
      areaRaw && validAreas.includes(areaRaw)
        ? areaRaw
        : save.onlineProfile.titularDriver.activeTrainingArea;

    const sessionCostM = 0.35;
    if (save.onlineProfile.onlineBudgetM < sessionCostM) {
      res.status(400).json({ error: 'Necesitas €0.35M para iniciar una sesión de entrenamiento.' });
      return;
    }

    const entrenamientoLvl =
      save.onlineProfile.hqBuildings.find((b) => b.id === 'entrenamiento')?.level ?? 1;
    const gainPct = Math.min(95, Number((28 + (entrenamientoLvl - 1) * 2.5).toFixed(1)));

    const drv = {
      ...save.onlineProfile.titularDriver,
      skills: { ...save.onlineProfile.titularDriver.skills },
      mental: { ...save.onlineProfile.titularDriver.mental },
      activeTrainingArea: area,
      trainingProgressPct: save.onlineProfile.titularDriver.trainingProgressPct + gainPct,
    };

    const leveledUpStats: string[] = [];
    const boostLowest = (
      entries: Array<{ key: string; get: () => number; set: (v: number) => void }>,
      picks: number
    ) => {
      for (let i = 0; i < picks; i++) {
        const candidates = entries.filter((e) => e.get() < 50).sort((a, b) => a.get() - b.get());
        if (candidates.length === 0) break;
        const chosen = candidates[0];
        chosen.set(Math.min(50, chosen.get() + 1));
        leveledUpStats.push(chosen.key);
      }
    };

    while (drv.trainingProgressPct >= 100) {
      drv.trainingProgressPct = Number((drv.trainingProgressPct - 100).toFixed(1));
      if (area === 'conduccion') {
        boostLowest(
          [
            { key: 'Talento', get: () => drv.skills.talent, set: (v) => (drv.skills.talent = v) },
            { key: 'Curvas rápidas', get: () => drv.skills.fastCorners, set: (v) => (drv.skills.fastCorners = v) },
            { key: 'Curvas lentas', get: () => drv.skills.slowCorners, set: (v) => (drv.skills.slowCorners = v) },
          ],
          2
        );
      } else if (area === 'defensa') {
        boostLowest(
          [
            { key: 'Defensa', get: () => drv.skills.defense, set: (v) => (drv.skills.defense = v) },
            { key: 'Concentración', get: () => drv.mental.focus, set: (v) => (drv.mental.focus = v) },
          ],
          2
        );
      } else if (area === 'ataque') {
        boostLowest(
          [
            { key: 'Ataque', get: () => drv.skills.attack, set: (v) => (drv.skills.attack = v) },
            { key: 'Talento', get: () => drv.skills.talent, set: (v) => (drv.skills.talent = v) },
          ],
          2
        );
      } else if (area === 'mental') {
        boostLowest(
          [
            { key: 'Tranquilidad', get: () => drv.mental.composure, set: (v) => (drv.mental.composure = v) },
            { key: 'Experiencia', get: () => drv.mental.experience, set: (v) => (drv.mental.experience = v) },
            { key: 'Concentración', get: () => drv.mental.focus, set: (v) => (drv.mental.focus = v) },
            { key: 'Moral', get: () => drv.mental.morale, set: (v) => (drv.mental.morale = v) },
            { key: 'Conocimiento', get: () => drv.mental.knowledge, set: (v) => (drv.mental.knowledge = v) },
          ],
          2
        );
      } else if (area === 'fisico') {
        if (drv.physical < 50) {
          drv.physical = Math.min(50, drv.physical + 1);
          leveledUpStats.push('Físico');
        }
        drv.health = Math.min(100, Number((drv.health + 4).toFixed(1)));
      } else {
        boostLowest(
          [
            { key: 'Talento', get: () => drv.skills.talent, set: (v) => (drv.skills.talent = v) },
            { key: 'Curvas rápidas', get: () => drv.skills.fastCorners, set: (v) => (drv.skills.fastCorners = v) },
            { key: 'Curvas lentas', get: () => drv.skills.slowCorners, set: (v) => (drv.skills.slowCorners = v) },
            { key: 'Defensa', get: () => drv.skills.defense, set: (v) => (drv.skills.defense = v) },
            { key: 'Ataque', get: () => drv.skills.attack, set: (v) => (drv.skills.attack = v) },
            { key: 'Físico', get: () => drv.physical, set: (v) => (drv.physical = v) },
          ],
          2
        );
      }
    }

    const avg =
      (drv.skills.talent +
        drv.skills.fastCorners +
        drv.skills.slowCorners +
        drv.skills.defense +
        drv.skills.attack +
        drv.physical) /
      6;
    drv.level = Math.max(1, Math.min(50, Math.round(avg)));
    drv.stars = levelToStars(drv.level);

    const nextProfile = {
      ...save.onlineProfile,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM - sessionCostM).toFixed(2)),
      titularDriver: drv,
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, gainPct, leveledUpStats });
  }));

  app.post('/api/online/driver/heal', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const useCoins = Boolean(req.body?.useCoins);
    const save = await getUserSave(user.id);
    if (save.onlineProfile.titularDriver.health >= 99.5) {
      res.status(400).json({ error: 'Tu piloto ya tiene el 100% de salud.' });
      return;
    }

    if (useCoins) {
      if (save.onlineProfile.coins < 1) {
        res.status(400).json({ error: 'Necesitas 1 Coin para recuperación instantánea.' });
        return;
      }
    } else if (save.onlineProfile.onlineBudgetM < 0.5) {
      res.status(400).json({ error: 'Necesitas €0.50M para fisioterapia y descanso.' });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      coins: useCoins ? save.onlineProfile.coins - 1 : save.onlineProfile.coins,
      onlineBudgetM: useCoins
        ? save.onlineProfile.onlineBudgetM
        : Number((save.onlineProfile.onlineBudgetM - 0.5).toFixed(2)),
      titularDriver: {
        ...save.onlineProfile.titularDriver,
        health: 100,
      },
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile });
  }));

  app.post('/api/online/staff/activate', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const staffId = typeof req.body?.staffId === 'string' ? req.body.staffId : '';
    const save = await getUserSave(user.id);
    const target = save.onlineProfile.staffReserve.find((s) => s.id === staffId);
    if (!target) {
      res.status(404).json({ error: 'Personal de reserva no encontrado.' });
      return;
    }

    const prevActive = save.onlineProfile.staffActive[target.role];
    const nextReserve = [
      ...save.onlineProfile.staffReserve.filter((s) => s.id !== staffId),
      ...(prevActive ? [prevActive] : []),
    ];
    const nextProfile = {
      ...save.onlineProfile,
      staffActive: {
        ...save.onlineProfile.staffActive,
        [target.role]: target,
      },
      staffReserve: nextReserve,
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile });
  }));

  app.post('/api/online/staff/release', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const staffId = typeof req.body?.staffId === 'string' ? req.body.staffId : '';
    const save = await getUserSave(user.id);
    const target = save.onlineProfile.staffReserve.find((s) => s.id === staffId);
    if (!target) {
      res.status(404).json({ error: 'Miembro de reserva no encontrado.' });
      return;
    }

    const activeInRole = save.onlineProfile.staffActive[target.role];
    const activeCount = [
      save.onlineProfile.staffActive.team_principal,
      save.onlineProfile.staffActive.engineer,
      save.onlineProfile.staffActive.strategist,
    ].filter(Boolean).length;
    if (!activeInRole || activeCount + save.onlineProfile.staffReserve.length <= 1) {
      res.status(400).json({
        error: 'No puedes quedarte con 0 empleados. Activa a un sustituto antes de liberar este puesto.',
      });
      return;
    }

    const refund = 0.2;
    const nextProfile = {
      ...save.onlineProfile,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM + refund).toFixed(2)),
      staffReserve: save.onlineProfile.staffReserve.filter((s) => s.id !== staffId),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, refund });
  }));

  app.get('/api/online/market/auctions', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const { auctions, settled } = await getSettledAuctionsRaw();
    if (settled) {
      broadcastGlobal({ type: 'auction:updated', auctions });
    }
    const freshSave = await getUserSave(user.id);
    res.json({
      auctions,
      onlineProfile: freshSave.onlineProfile,
      serverNow: Date.now(),
    });
  }));

  app.post('/api/online/market/bid', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const preSettle = await getSettledAuctionsRaw();
    if (preSettle.settled) {
      broadcastGlobal({ type: 'auction:updated', auctions: preSettle.auctions });
    }

    const lotId = typeof req.body?.lotId === 'string' ? req.body.lotId : '';
    const requestedBidRaw = req.body?.bidAmountM;

    const result = await withTransaction(async (session) => {
      const auctionState = await getOnlineAuctionState(session);
      const now = Date.now();
      if (now >= auctionState.endsAt) {
        return { errorStatus: 409, error: 'La ronda de subastas acaba de cerrar. Actualizando nueva ronda.' };
      }

      const lotIdx = auctionState.lots.findIndex((l) => l.id === lotId);
      if (lotIdx === -1) {
        return { errorStatus: 404, error: 'Lote de subasta no encontrado en esta ronda.' };
      }
      const lot = auctionState.lots[lotIdx];
      if (lot.highestBidderUserId === user.id) {
        return { errorStatus: 400, error: 'Ya lideras la puja actual por este candidato.' };
      }

      const bidAmountM =
        requestedBidRaw !== undefined && requestedBidRaw !== null
          ? Number(Number(requestedBidRaw).toFixed(2))
          : lot.minNextBidM;
      if (!Number.isFinite(bidAmountM) || bidAmountM < lot.minNextBidM || bidAmountM > 500) {
        return {
          errorStatus: 400,
          error: `La puja mínima actual es €${lot.minNextBidM.toFixed(2)}M.`,
        };
      }

      const bidderSave = await getUserSave(user.id);
      if (bidderSave.onlineProfile.onlineBudgetM < bidAmountM) {
        return {
          errorStatus: 400,
          error: `Presupuesto insuficiente (€${bidAmountM.toFixed(2)}M requeridos).`,
        };
      }

      // Devolver depósito retenido al anterior postor si existía
      if (lot.highestBidderUserId) {
        try {
          const prevSave = await getUserSave(lot.highestBidderUserId);
          await saveUserOnlineProfile(
            lot.highestBidderUserId,
            {
              ...prevSave.onlineProfile,
              onlineBudgetM: Number(
                (prevSave.onlineProfile.onlineBudgetM + lot.currentBidM).toFixed(2)
              ),
            },
            session
          );
        } catch {
          // ignore if previous user removed
        }
      }

      const nextBidderProfile = {
        ...bidderSave.onlineProfile,
        onlineBudgetM: Number((bidderSave.onlineProfile.onlineBudgetM - bidAmountM).toFixed(2)),
      };
      await saveUserOnlineProfile(user.id, nextBidderProfile, session);

      const stepInc = lot.kind === 'driver' ? 0.15 : 0.1;
      const updatedLot = {
        ...lot,
        currentBidM: bidAmountM,
        minNextBidM: Number((bidAmountM + stepInc).toFixed(2)),
        highestBidderUserId: user.id,
        highestBidderName: user.username,
        highestBidderTeam: user.team_name || 'uRacer Racing Team',
        bidCount: lot.bidCount + 1,
        bidsHistory: [
          {
            userId: user.id,
            username: user.username,
            teamName: user.team_name || 'uRacer Racing Team',
            amountM: bidAmountM,
            createdAt: now,
          },
          ...lot.bidsHistory,
        ].slice(0, 12),
      };

      const nextAuctionState: OnlineAuctionState = {
        ...auctionState,
        lots: auctionState.lots.map((item, idx) => (idx === lotIdx ? updatedLot : item)),
      };
      await saveOnlineAuctionState(nextAuctionState, session);

      return {
        errorStatus: 0,
        onlineProfile: nextBidderProfile,
        auctions: nextAuctionState,
      };
    });

    if (result.errorStatus && 'error' in result) {
      res.status(result.errorStatus).json({ error: result.error });
      return;
    }

    broadcastGlobal({ type: 'auction:updated', auctions: result.auctions });
    res.json({
      onlineProfile: result.onlineProfile,
      auctions: result.auctions,
      serverNow: Date.now(),
    });
  }));

  app.post('/api/online/market/refresh', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const useCoins = Boolean(req.body?.useCoins);
    const save = await getUserSave(user.id);
    if (useCoins && save.onlineProfile.coins < 1) {
      res.status(400).json({ error: 'Necesitas 1 Coin para el ojeo inmediato del mercado.' });
      return;
    }

    const marketLvl = save.onlineProfile.hqModules.find((m) => m.id === 'market')?.level ?? 1;
    const freshPool = generateOnlineMarketPool(marketLvl, 12);
    const nextProfile = {
      ...save.onlineProfile,
      coins: useCoins ? save.onlineProfile.coins - 1 : save.onlineProfile.coins,
      marketPool: freshPool,
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile });
  }));

  app.post('/api/online/market/buy', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const driverId = typeof req.body?.driverId === 'string' ? req.body.driverId : '';
    const save = await getUserSave(user.id);
    if (save.onlineProfile.drivers.length >= 2) {
      res.status(400).json({ error: 'Ya tienes 2 pilotos en tu alineación de liga. Vende uno primero.' });
      return;
    }

    const driver = save.onlineProfile.marketPool.find((d) => d.id === driverId);
    if (!driver) {
      res.status(404).json({ error: 'Ese piloto ya no está disponible en tu mercado actual.' });
      return;
    }
    if (save.onlineProfile.onlineBudgetM < driver.priceM) {
      res.status(400).json({
        error: `Presupuesto insuficiente (€${driver.priceM.toFixed(2)}M requeridos).`,
      });
      return;
    }

    const nextProfile = {
      ...save.onlineProfile,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM - driver.priceM).toFixed(2)),
      drivers: [...save.onlineProfile.drivers, driver],
      marketPool: save.onlineProfile.marketPool.filter((d) => d.id !== driver.id),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, driver });
  }));

  app.post('/api/online/market/sell', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const driverId = typeof req.body?.driverId === 'string' ? req.body.driverId : '';
    const save = await getUserSave(user.id);
    const target = save.onlineProfile.drivers.find((d) => d.id === driverId);
    if (!target) {
      res.status(404).json({ error: 'Piloto no encontrado en tu alineación.' });
      return;
    }

    const refund = Number((target.priceM * 0.72).toFixed(2));
    const nextProfile = {
      ...save.onlineProfile,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM + refund).toFixed(2)),
      drivers: save.onlineProfile.drivers.filter((d) => d.id !== driverId),
    };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile, soldDriver: target, refund });
  }));

  app.get('/api/online/leagues', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;
    const raw = await listPublicLeaguesForUser(user.id);
    res.json({ leagues: await enrichLeaguesWithRaceMeta(raw), serverNowUtc: Date.now() });
  }));

  app.get('/api/online/leagues/:id', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    const [enriched] = await enrichLeaguesWithRaceMeta([
      {
        ...league,
        members: league.members.map((m) => ({ ...m, isPlayer: m.id === user.id })),
      },
    ]);
    const races = (await listLeagueRacesForLeague(leagueId, 20)).map(toLeagueRaceSummary);
    res.json({ league: enriched, races, serverNowUtc: Date.now() });
  }));

  app.post('/api/online/leagues', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const cleanName = sanitizePlainText(req.body?.name, 48);
    if (cleanName.length < 3) {
      res.status(400).json({ error: 'Indica un nombre de al menos 3 caracteres para la liga.' });
      return;
    }
    const cleanDesc =
      sanitizePlainText(req.body?.description, 260) ||
      'Liga abierta multijugador creada para competir con jugadores reales.';
    const cleanCountry = sanitizePlainText(req.body?.country, 32) || 'España';
    const cleanSchedule = sanitizeScheduleTimeLocal(req.body?.scheduleTime, '21:00');
    const cleanTimezone = sanitizeTimeZone(req.body?.timezone, DEFAULT_LEAGUE_TIMEZONE);
    const cleanRaceDays = sanitizeRaceDays(req.body?.raceDays, DEFAULT_RACE_DAYS);
    const disc: DisciplineId = VALID_DISCIPLINES.has(req.body?.discipline)
      ? req.body.discipline
      : 'monoplazas';
    const safeLogo = validateSafeLogoUrl(req.body?.logoUrl);

    const save = await getUserSave(user.id);
    if (save.onlineProfile.joinedLeagueIds.length > 0) {
      res.status(400).json({
        error: 'Solo puedes pertenecer a 1 liga a la vez. Sal primero de tu liga actual antes de crear otra.',
      });
      return;
    }

    const feeM = save.onlineProfile.leaguesCreatedCount === 0 ? 5 : 15;
    if (save.onlineProfile.onlineBudgetM < feeM) {
      res.status(400).json({
        error: `Saldo insuficiente para fundar la liga (requiere €${feeM}M en tu presupuesto Online).`,
      });
      return;
    }

    const newId = `lg-user-${crypto.randomUUID().slice(0, 8)}`;
    const prefix = cleanName
      .slice(0, 4)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, 'MS');
    const code = `${prefix || 'MSGP'}-${crypto.randomInt(1000, 9999)}`;
    const validCircuitIdSet = new Set(CIRCUITS_CALENDAR.map((c) => c.id));
    const rawCalendar: unknown[] = Array.isArray(req.body?.calendarCircuitIds)
      ? req.body.calendarCircuitIds
      : [];
    const validatedCalendar = rawCalendar
      .filter((id): id is string => typeof id === 'string' && validCircuitIdSet.has(id))
      .slice(0, 30);

    const defaultCalendar = Array.from(
      { length: 15 },
      (_, i) => ONLINE_CIRCUITS[i % ONLINE_CIRCUITS.length]?.id ?? 'barein'
    );
    const calendarCircuitIds = validatedCalendar.length > 0 ? validatedCalendar : defaultCalendar;

    if (rawCalendar.length > 0 && validatedCalendar.length === 0) {
      res.status(400).json({ error: 'Selecciona al menos 1 circuito válido para el calendario.' });
      return;
    }

    const newLeague: OnlineLeague = {
      id: newId,
      name: cleanName,
      description: cleanDesc,
      country: cleanCountry,
      scheduleTime: cleanSchedule,
      timezone: cleanTimezone,
      raceDays: cleanRaceDays,
      lobbyLeadSec: DEFAULT_LOBBY_LEAD_SEC,
      discipline: disc,
      logoUrl: safeLogo,
      creatorName: user.username,
      creatorUserId: user.id,
      inviteCode: code,
      isPublic: true,
      seasonNumber: 1,
      roundNumber: 1,
      totalRounds: calendarCircuitIds.length,
      nextCircuitId: calendarCircuitIds[0] ?? 'barein',
      calendarCircuitIds,
      chatMessages: [
        {
          id: `msg-init-${newId}`,
          userId: 'system',
          username: 'Comisariado FIA Online',
          teamName: 'Dirección de Liga',
          text: `Liga "${cleanName}" fundada por ${user.username}. ${calendarCircuitIds.length} ${calendarCircuitIds.length === 1 ? 'ronda' : 'rondas'} programadas a las ${cleanSchedule} (${cleanTimezone}). Sin bots.`,
          createdAt: Date.now(),
          isSystem: true,
        },
      ],
      practiceEntries: [],
      qualyGrid: [],
      strategiesByUser: {},
      members: [
        {
          id: user.id,
          managerName: user.username,
          teamName: user.team_name || 'uRacer Racing Team',
          country: cleanCountry,
          isPlayer: true,
          points: 0,
          wins: 0,
          podiums: 0,
          fastestLaps: 0,
          racesCompleted: 0,
          teamColor: save.onlineLivery.primaryColor,
        },
      ],
    };

    const nextProfile = {
      ...save.onlineProfile,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM - feeM).toFixed(2)),
      leaguesCreatedCount: save.onlineProfile.leaguesCreatedCount + 1,
      activeLeagueId: newId,
      joinedLeagueIds: [newId],
    };

    await withTransaction(async (session) => {
      await savePublicLeague(newLeague, user.id, session);
      await saveUserOnlineProfile(user.id, nextProfile, session);
    });

    await raceScheduler.ensureNextRaceForLeague(newLeague);
    broadcastGlobal({ type: 'leagues:refresh' });

    const enrichedList = await enrichLeaguesWithRaceMeta(await listPublicLeaguesForUser(user.id));
    const createdEnriched = enrichedList.find((l) => l.id === newId) ?? newLeague;

    res.status(201).json({
      onlineProfile: nextProfile,
      leagues: enrichedList,
      createdLeague: createdEnriched,
      feeM,
      serverNowUtc: Date.now(),
    });
  }));

  app.post('/api/online/leagues/:id/join', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }

    const save = await getUserSave(user.id);
    const alreadyIn = league.members.some((m) => m.id === user.id);
    const otherJoined = save.onlineProfile.joinedLeagueIds.filter((id) => id !== league.id);
    if (!alreadyIn && otherJoined.length > 0) {
      res.status(400).json({
        error: 'Solo puedes estar en 1 liga a la vez. Sal primero de tu liga actual antes de cambiar.',
      });
      return;
    }

    const joinMsg: OnlineChatMessage | null = alreadyIn
      ? null
      : {
          id: `msg-join-${crypto.randomUUID().slice(0, 8)}`,
          userId: 'system',
          username: 'Comisariado FIA Online',
          teamName: 'Foro de Liga',
          text: `${user.team_name || user.username} (${user.username}) se ha unido a la liga.`,
          createdAt: Date.now(),
          isSystem: true,
        };
    const updatedLeague: OnlineLeague = alreadyIn
      ? league
      : {
          ...league,
          chatMessages: joinMsg ? [...(league.chatMessages ?? []).slice(-95), joinMsg] : league.chatMessages,
          members: [
            ...league.members,
            {
              id: user.id,
              managerName: user.username,
              teamName: user.team_name || 'uRacer Racing Team',
              country: 'Internacional',
              isPlayer: false,
              points: 0,
              wins: 0,
              podiums: 0,
              fastestLaps: 0,
              racesCompleted: 0,
              teamColor: save.onlineLivery.primaryColor,
            },
          ],
        };

    const switchingLeague =
      save.onlineProfile.activeLeagueId !== null &&
      save.onlineProfile.activeLeagueId !== league.id;
    const nextProfile = {
      ...save.onlineProfile,
      activeLeagueId: league.id,
      joinedLeagueIds: [league.id],
      ...(switchingLeague
        ? {
            intelligencePoints: 0,
            carStats: { ...INITIAL_ONLINE_CAR_STATS },
          }
        : {}),
    };

    await withTransaction(async (session) => {
      if (!alreadyIn) await savePublicLeague(updatedLeague, null, session);
      await saveUserOnlineProfile(user.id, nextProfile, session);
    });

    if (!alreadyIn) {
      broadcastGlobal({ type: 'league:updated', leagueId: league.id });
    }

    res.json({
      onlineProfile: nextProfile,
      leagues: await enrichLeaguesWithRaceMeta(await listPublicLeaguesForUser(user.id)),
      serverNowUtc: Date.now(),
    });
  }));

  app.post('/api/online/leagues/:id/leave', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }

    const save = await getUserSave(user.id);
    const leaveMsg: OnlineChatMessage = {
      id: `msg-leave-${crypto.randomUUID().slice(0, 8)}`,
      userId: 'system',
      username: 'Comisariado FIA Online',
      teamName: 'Foro de Liga',
      text: `${user.username} (${user.team_name || 'Escudería'}) ha salido de la liga.`,
      createdAt: Date.now(),
      isSystem: true,
    };

    const updatedLeague: OnlineLeague = {
      ...league,
      members: league.members.filter((m) => m.id !== user.id),
      practiceEntries: (league.practiceEntries ?? []).filter((p) => p.userId !== user.id),
      qualyGrid: (league.qualyGrid ?? []).filter((q) => q.userId !== user.id),
      chatMessages: [...(league.chatMessages ?? []).slice(-95), leaveMsg],
    };

    const nextJoined = save.onlineProfile.joinedLeagueIds.filter((id) => id !== leagueId);
    const nextActive =
      save.onlineProfile.activeLeagueId === leagueId
        ? nextJoined[0] ?? null
        : save.onlineProfile.activeLeagueId;
    const nextProfile = {
      ...save.onlineProfile,
      joinedLeagueIds: nextJoined,
      activeLeagueId: nextActive,
      // Al salir de la liga se resetean los Puntos de Inteligencia y mejoras del coche para no arrastrar ventaja
      intelligencePoints: 0,
      carStats: { ...INITIAL_ONLINE_CAR_STATS },
    };

    await withTransaction(async (session) => {
      await savePublicLeague(updatedLeague, null, session);
      await saveUserOnlineProfile(user.id, nextProfile, session);
    });

    broadcastGlobal({ type: 'league:updated', leagueId });
    res.json({
      onlineProfile: nextProfile,
      leagues: await enrichLeaguesWithRaceMeta(await listPublicLeaguesForUser(user.id)),
      serverNowUtc: Date.now(),
    });
  }));

  app.delete('/api/online/leagues/:id', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const record = await getPublicLeagueRecord(leagueId);
    if (!record) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }

    const isCreator =
      (record.creatorUserId !== null && record.creatorUserId === user.id) ||
      Boolean(user.is_admin && record.creatorUserId === null);
    if (!isCreator) {
      res.status(403).json({ error: 'Solo el creador de esta liga puede eliminarla.' });
      return;
    }

    const activeRace = await getActiveLeagueRaceForLeague(leagueId);
    if (activeRace && activeRace.status === 'running') {
      res.status(409).json({
        error: 'No puedes eliminar la liga mientras hay una carrera oficial en curso.',
      });
      return;
    }

    await withTransaction(async (session) => {
      await deleteNonRunningRacesForLeague(leagueId, session);
      await deletePublicLeagueAndClean(leagueId, session);
    });

    const updatedSave = await getUserSave(user.id);
    broadcastGlobal({ type: 'league:deleted', leagueId });

    res.json({
      onlineProfile: updatedSave.onlineProfile,
      leagues: await enrichLeaguesWithRaceMeta(await listPublicLeaguesForUser(user.id)),
      deletedLeagueId: leagueId,
    });
  }));

  app.post('/api/online/leagues/select', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;
    const leagueId = req.body?.leagueId === null ? null : sanitizePlainText(req.body?.leagueId, 64);
    const save = await getUserSave(user.id);
    if (leagueId !== null && !(await getPublicLeagueById(leagueId))) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    const nextProfile = { ...save.onlineProfile, activeLeagueId: leagueId };
    await saveUserOnlineProfile(user.id, nextProfile);
    res.json({ onlineProfile: nextProfile });
  }));

  app.post('/api/online/leagues/:id/chat', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    if (!league.members.some((m) => m.id === user.id)) {
      res.status(403).json({ error: 'Únete a la liga para participar en su foro.' });
      return;
    }
    const text = sanitizePlainText(req.body?.text, 320);
    if (text.length < 1) {
      res.status(400).json({ error: 'Escribe un mensaje antes de enviar.' });
      return;
    }
    const msg: OnlineChatMessage = {
      id: `chat-${crypto.randomUUID().slice(0, 10)}`,
      userId: user.id,
      username: user.username,
      teamName: user.team_name || 'uRacer Racing Team',
      text,
      createdAt: Date.now(),
    };
    const updatedLeague: OnlineLeague = {
      ...league,
      chatMessages: [...(league.chatMessages ?? []).slice(-99), msg],
    };
    await savePublicLeague(updatedLeague, null);
    broadcastRoom(`league:${leagueId}`, { type: 'chat:message', room: `league:${leagueId}`, leagueId, message: msg });
    broadcastGlobal({ type: 'league:updated', leagueId });
    res.json({ message: msg, league: updatedLeague });
  }));

  app.post('/api/online/leagues/:id/strategy', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    if (!league.members.some((m) => m.id === user.id)) {
      res.status(403).json({ error: 'Debes pertenecer a la liga.' });
      return;
    }
    const activeRace = await getActiveLeagueRaceForLeague(leagueId);
    if (
      activeRace &&
      (activeRace.status === 'running' || Date.now() >= activeRace.scheduled_start_at_utc)
    ) {
      res.status(403).json({
        error: 'Estrategia pre-carrera bloqueada: la carrera ya está en curso.',
      });
      return;
    }

    const prevStrat = league.strategiesByUser?.[user.id];
    const nextStrat = sanitizePreRaceStrategy(req.body, prevStrat);
    const updatedLeague: OnlineLeague = {
      ...league,
      strategiesByUser: {
        ...(league.strategiesByUser ?? {}),
        [user.id]: nextStrat,
      },
    };
    await savePublicLeague(updatedLeague, null);
    broadcastGlobal({ type: 'league:updated', leagueId });
    res.json({
      strategy: nextStrat,
      leagues: await enrichLeaguesWithRaceMeta(await listPublicLeaguesForUser(user.id)),
      serverNowUtc: Date.now(),
    });
  }));

  app.get('/api/online/leagues/:id/races/:raceId', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const raceId = sanitizePlainText(req.params.raceId, 128);
    const rec = await getLeagueRaceById(raceId);
    if (!rec || rec.league_id !== leagueId) {
      res.status(404).json({ error: 'Carrera no encontrada.' });
      return;
    }
    const [snapshot, result] = await Promise.all([
      raceScheduler.buildRaceSnapshotForClient(raceId, user.id),
      getRaceResult(raceId),
    ]);
    res.json({
      race: toLeagueRaceSummary(rec),
      snapshot,
      result,
      serverNowUtc: Date.now(),
    });
  }));

  app.put('/api/online/leagues/:id/races/:raceId/strategy', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const raceId = sanitizePlainText(req.params.raceId, 128);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    if (!league.members.some((m) => m.id === user.id)) {
      res.status(403).json({ error: 'Debes pertenecer a la liga.' });
      return;
    }
    const rec = await getLeagueRaceById(raceId);
    if (!rec || rec.league_id !== leagueId) {
      res.status(404).json({ error: 'Carrera no encontrada.' });
      return;
    }
    if (
      (rec.status !== 'scheduled' && rec.status !== 'lobby') ||
      Date.now() >= rec.scheduled_start_at_utc
    ) {
      res.status(403).json({
        error: 'No puedes cambiar la estrategia inicial una vez que comienza la carrera.',
      });
      return;
    }
    const prevStrat = league.strategiesByUser?.[user.id];
    const nextStrat = sanitizePreRaceStrategy(req.body, prevStrat);
    await savePublicLeague(
      {
        ...league,
        strategiesByUser: {
          ...(league.strategiesByUser ?? {}),
          [user.id]: nextStrat,
        },
      },
      null
    );
    broadcastGlobal({ type: 'league:updated', leagueId });
    res.json({ strategy: nextStrat, serverNowUtc: Date.now() });
  }));

  app.post('/api/online/leagues/:id/practice', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    if (!league.members.some((m) => m.id === user.id)) {
      res.status(403).json({ error: 'Únete a la liga para rodar en práctica libre.' });
      return;
    }
    const activeRace = await getActiveLeagueRaceForLeague(leagueId);
    if (
      activeRace &&
      (activeRace.status === 'running' || Date.now() >= activeRace.scheduled_start_at_utc)
    ) {
      res.status(403).json({ error: 'Prácticas cerradas: la carrera ya está en curso.' });
      return;
    }

    const existingEntries = league.practiceEntries ?? [];
    const userPrev = existingEntries.find((e) => e.userId === user.id);
    const runsUsed = userPrev?.runsUsed ?? 0;
    if (runsUsed >= 3) {
      res.status(400).json({ error: 'Ya completaste tus 3 prácticas máximas para esta carrera.' });
      return;
    }

    const save = await getUserSave(user.id);
    const strategy = sanitizePreRaceStrategy(req.body, league.strategiesByUser?.[user.id]);
    const hqStats = {
      engineLvl: Math.max(1, Math.round(save.onlineProfile.carStats.acceleration / 5)),
      aeroLvl: Math.max(1, Math.round(save.onlineProfile.carStats.aero / 5)),
      drsLvl: save.onlineProfile.hqBuildings.find((b) => b.id === 'tecnologia')?.level ?? 1,
      chassisLvl: Math.max(1, Math.round(save.onlineProfile.carStats.handling / 5)),
    };
    const topPace = Math.round(52 + save.onlineProfile.titularDriver.level * 0.92);
    const { lapTimeSec, feedback } = computeOnlineLapTimeSec({
      circuitId: league.nextCircuitId,
      setup: strategy.setup,
      hqStats,
      driverPace: topPace,
    });

    const nextBest = userPrev ? Math.min(userPrev.bestLapSec, lapTimeSec) : lapTimeSec;
    const nextEntry = {
      userId: user.id,
      managerName: user.username,
      teamName: user.team_name || 'uRacer Racing Team',
      teamColor: save.onlineLivery.primaryColor,
      bestLapSec: nextBest,
      runsUsed: runsUsed + 1,
      updatedAt: Date.now(),
    };

    // Hard Rule 1: Record ONLY real players' actual runs — never synthesize fake laps for others.
    const mergedMap = new Map(existingEntries.filter((e) => e.userId.startsWith('usr_')).map((e) => [e.userId, e]));
    mergedMap.set(user.id, nextEntry);

    const nextEntries = Array.from(mergedMap.values()).sort((a, b) => a.bestLapSec - b.bestLapSec);
    const updatedLeague: OnlineLeague = {
      ...league,
      practiceEntries: nextEntries,
      strategiesByUser: {
        ...(league.strategiesByUser ?? {}),
        [user.id]: strategy,
      },
    };
    await savePublicLeague(updatedLeague, null);
    broadcastGlobal({ type: 'league:updated', leagueId });

    res.json({
      lapTimeSec,
      bestLapSec: nextBest,
      runsUsed: nextEntry.runsUsed,
      feedback,
      leagues: await enrichLeaguesWithRaceMeta(await listPublicLeaguesForUser(user.id)),
    });
  }));

  app.post('/api/online/leagues/:id/qualy', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    if (!league.members.some((m) => m.id === user.id)) {
      res.status(403).json({ error: 'Únete a la liga para clasificar.' });
      return;
    }
    const activeRace = await getActiveLeagueRaceForLeague(leagueId);
    if (
      activeRace &&
      (activeRace.status === 'running' || Date.now() >= activeRace.scheduled_start_at_utc)
    ) {
      res.status(403).json({ error: 'Clasificación cerrada: la carrera ya está en curso.' });
      return;
    }

    const existingQualy = (league.qualyGrid ?? []).filter((q) => q.userId.startsWith('usr_'));
    if (existingQualy.some((q) => q.userId === user.id)) {
      res.status(400).json({ error: 'Ya completaste tu vuelta única de Clasificación para esta ronda.' });
      return;
    }

    const save = await getUserSave(user.id);
    const strategy = sanitizePreRaceStrategy(req.body, league.strategiesByUser?.[user.id]);
    const hqStats = {
      engineLvl: Math.max(1, Math.round(save.onlineProfile.carStats.acceleration / 5)),
      aeroLvl: Math.max(1, Math.round(save.onlineProfile.carStats.aero / 5)),
      drsLvl: save.onlineProfile.hqBuildings.find((b) => b.id === 'tecnologia')?.level ?? 1,
      chassisLvl: Math.max(1, Math.round(save.onlineProfile.carStats.handling / 5)),
    };
    const topPace = Math.round(52 + save.onlineProfile.titularDriver.level * 0.92);
    const { lapTimeSec } = computeOnlineLapTimeSec({
      circuitId: league.nextCircuitId,
      setup: strategy.setup,
      hqStats,
      driverPace: topPace,
      varianceSpan: 0.4,
    });

    // Hard Rule 1: Record ONLY real players' actual qualifying laps — never synthesize fake laps.
    const qualyMap = new Map(existingQualy.map((q) => [q.userId, q]));
    qualyMap.set(user.id, {
      userId: user.id,
      managerName: user.username,
      teamName: user.team_name || 'uRacer Racing Team',
      teamColor: save.onlineLivery.primaryColor,
      lapTimeSec,
      position: 1,
    });

    const sortedQualy = Array.from(qualyMap.values())
      .sort((a, b) => a.lapTimeSec - b.lapTimeSec)
      .map((q, idx) => ({ ...q, position: idx + 1 }));

    const updatedLeague: OnlineLeague = {
      ...league,
      qualyGrid: sortedQualy,
    };
    await savePublicLeague(updatedLeague, null);
    broadcastGlobal({ type: 'league:updated', leagueId });

    const playerEntry = sortedQualy.find((q) => q.userId === user.id);
    res.json({
      lapTimeSec,
      gridPosition: playerEntry?.position ?? 1,
      qualyGrid: sortedQualy,
      leagues: await enrichLeaguesWithRaceMeta(await listPublicLeaguesForUser(user.id)),
    });
  }));

  app.post('/api/online/leagues/:id/race', requireAuth, asyncRoute(async (_req: AuthedRequest, res) => {
    // Hard Rule: Server is authoritative. Clients can never start or self-report league race results.
    res.status(410).json({
      error:
        'Las carreras de liga las simula y cierra automáticamente el servidor a la hora programada. No se aceptan resultados enviados por el cliente.',
    });
  }));

  // -------------------------------------------------------------------------
  // INFINITE COMMUNITY RACES (24/7 INCLUDING WEEKENDS)
  // -------------------------------------------------------------------------
  app.get('/api/online/community', requireAuth, asyncRoute(async (_req, res) => {
    const rooms = await ensureCommunityRooms();
    res.json({ rooms });
  }));

  app.post('/api/online/community/:roomId/chat', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const roomId = sanitizePlainText(req.params.roomId, 64);
    await ensureCommunityRooms();
    const room = await getCommunityRoom(roomId);
    if (!room) {
      res.status(404).json({ error: 'Sala de comunidad no encontrada.' });
      return;
    }
    const text = sanitizePlainText(req.body?.text, 320);
    if (text.length < 1) {
      res.status(400).json({ error: 'Escribe un mensaje.' });
      return;
    }
    const msg: OnlineChatMessage = {
      id: `cchat-${crypto.randomUUID().slice(0, 10)}`,
      userId: user.id,
      username: user.username,
      teamName: user.team_name || 'uRacer Racing Team',
      text,
      createdAt: Date.now(),
    };
    const updated: CommunityRaceRoom = {
      ...room,
      chatMessages: [...room.chatMessages.slice(-79), msg],
      lastUpdatedAt: Date.now(),
    };
    await saveCommunityRoom(updated);
    broadcastRoom(`community:${roomId}`, { type: 'chat:message', room: `community:${roomId}`, roomId, message: msg });
    broadcastGlobal({ type: 'community:updated', roomId });
    res.json({ message: msg, room: updated });
  }));

  app.post('/api/online/community/:roomId/strategy', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const roomId = sanitizePlainText(req.params.roomId, 64);
    await ensureCommunityRooms();
    const room = await getCommunityRoom(roomId);
    if (!room) {
      res.status(404).json({ error: 'Sala de comunidad no encontrada.' });
      return;
    }
    const strat = sanitizePreRaceStrategy(req.body, room.strategiesByUser?.[user.id]);
    const updated: CommunityRaceRoom = {
      ...room,
      strategiesByUser: {
        ...(room.strategiesByUser ?? {}),
        [user.id]: strat,
      },
      lastUpdatedAt: Date.now(),
    };
    await saveCommunityRoom(updated);
    broadcastGlobal({ type: 'community:updated', roomId });
    res.json({ strategy: strat, room: updated });
  }));

  app.post('/api/online/community/:roomId/practice', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const roomId = sanitizePlainText(req.params.roomId, 64);
    await ensureCommunityRooms();
    const room = await getCommunityRoom(roomId);
    if (!room) {
      res.status(404).json({ error: 'Sala de comunidad no encontrada.' });
      return;
    }
    const userPrev = room.practiceEntries.find((e) => e.userId === user.id);
    const runsUsed = userPrev?.runsUsed ?? 0;
    if (runsUsed >= 3) {
      res.status(400).json({ error: 'Ya completaste las 3 prácticas para esta carrera de comunidad.' });
      return;
    }

    const save = await getUserSave(user.id);
    const strat = sanitizePreRaceStrategy(req.body, room.strategiesByUser?.[user.id]);
    const hqStats = {
      engineLvl: Math.max(1, Math.round(save.onlineProfile.carStats.acceleration / 5)),
      aeroLvl: Math.max(1, Math.round(save.onlineProfile.carStats.aero / 5)),
      drsLvl: save.onlineProfile.hqBuildings.find((b) => b.id === 'tecnologia')?.level ?? 1,
      chassisLvl: Math.max(1, Math.round(save.onlineProfile.carStats.handling / 5)),
    };
    const { lapTimeSec, feedback } = computeOnlineLapTimeSec({
      circuitId: room.circuitId,
      setup: strat.setup,
      hqStats,
      driverPace: Math.round(52 + save.onlineProfile.titularDriver.level * 0.92),
    });
    const nextBest = userPrev ? Math.min(userPrev.bestLapSec, lapTimeSec) : lapTimeSec;
    const entry = {
      userId: user.id,
      managerName: user.username,
      teamName: user.team_name || 'uRacer Racing Team',
      teamColor: save.onlineLivery.primaryColor,
      bestLapSec: nextBest,
      runsUsed: runsUsed + 1,
      updatedAt: Date.now(),
    };
    const map = new Map(room.practiceEntries.map((e) => [e.userId, e]));
    map.set(user.id, entry);
    const updated: CommunityRaceRoom = {
      ...room,
      practiceEntries: Array.from(map.values()).sort((a, b) => a.bestLapSec - b.bestLapSec),
      strategiesByUser: { ...(room.strategiesByUser ?? {}), [user.id]: strat },
      lastUpdatedAt: Date.now(),
    };
    await saveCommunityRoom(updated);
    broadcastGlobal({ type: 'community:updated', roomId });
    res.json({ lapTimeSec, bestLapSec: nextBest, runsUsed: entry.runsUsed, feedback, room: updated });
  }));

  app.post('/api/online/community/:roomId/qualy', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const roomId = sanitizePlainText(req.params.roomId, 64);
    await ensureCommunityRooms();
    const room = await getCommunityRoom(roomId);
    if (!room) {
      res.status(404).json({ error: 'Sala de comunidad no encontrada.' });
      return;
    }
    if (room.qualyGrid.some((q) => q.userId === user.id)) {
      res.status(400).json({ error: 'Ya registraste tu vuelta única de Clasificación en esta sesión.' });
      return;
    }
    const save = await getUserSave(user.id);
    const strat = sanitizePreRaceStrategy(req.body, room.strategiesByUser?.[user.id]);
    const hqStats = {
      engineLvl: Math.max(1, Math.round(save.onlineProfile.carStats.acceleration / 5)),
      aeroLvl: Math.max(1, Math.round(save.onlineProfile.carStats.aero / 5)),
      drsLvl: save.onlineProfile.hqBuildings.find((b) => b.id === 'tecnologia')?.level ?? 1,
      chassisLvl: Math.max(1, Math.round(save.onlineProfile.carStats.handling / 5)),
    };
    const { lapTimeSec } = computeOnlineLapTimeSec({
      circuitId: room.circuitId,
      setup: strat.setup,
      hqStats,
      driverPace: Math.round(52 + save.onlineProfile.titularDriver.level * 0.92),
      varianceSpan: 0.4,
    });
    const gridList = [
      ...room.qualyGrid,
      {
        userId: user.id,
        managerName: user.username,
        teamName: user.team_name || 'uRacer Racing Team',
        teamColor: save.onlineLivery.primaryColor,
        lapTimeSec,
        position: 1,
      },
    ]
      .sort((a, b) => a.lapTimeSec - b.lapTimeSec)
      .map((q, idx) => ({ ...q, position: idx + 1 }));

    const updated: CommunityRaceRoom = {
      ...room,
      qualyGrid: gridList,
      lastUpdatedAt: Date.now(),
    };
    await saveCommunityRoom(updated);
    broadcastGlobal({ type: 'community:updated', roomId });
    const pos = gridList.find((q) => q.userId === user.id)?.position ?? 5;
    res.json({ lapTimeSec, gridPosition: pos, room: updated });
  }));

  app.post('/api/online/community/:roomId/race', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    const roomId = sanitizePlainText(req.params.roomId, 64);
    await ensureCommunityRooms();
    const room = await getCommunityRoom(roomId);
    if (!room) {
      res.status(404).json({ error: 'Sala de comunidad no encontrada.' });
      return;
    }

    const clampPos = (v: unknown, def: number) => {
      const n = Math.round(Number(v));
      return Number.isFinite(n) ? Math.max(1, Math.min(20, n)) : def;
    };
    const p1Pos = clampPos(req.body?.p1Pos, 10);
    const p2Pos = p1Pos;
    const raceClassification = Array.isArray(req.body?.raceClassification)
      ? (req.body.raceClassification as {
          id?: string;
          name?: string;
          teamName?: string;
          teamColor?: string;
          gapSec?: number;
          position?: number;
          isPlayer?: boolean;
        }[])
      : [];

    const save = await getUserSave(user.id);
    const bestPos = p1Pos;
    const wonRace = bestPos === 1;
    const xpEarned = computeOnlinePlacementXp(bestPos);
    const prizeM = Number(Math.max(0.35, (21 - bestPos) * 0.14).toFixed(2));
    const newTotalXp = save.onlineProfile.onlineXp + xpEarned;
    const levelState = computeOnlineLevelProgress(newTotalXp);

    const intelligenceEarned = 0; // Los Puntos de Inteligencia solo se ganan y usan dentro de una liga activa
    const fiabilidadLvl =
      save.onlineProfile.hqBuildings.find((b) => b.id === 'fiabilidad')?.level ?? 1;
    const healthLoss = computeOnlineHealthLossPerRace(save.onlineProfile.titularDriver.physical);
    const partWearMit = Math.min(0.45, (fiabilidadLvl - 1) * 0.012 + (save.onlineProfile.carStats.reliability / 100) * 0.22);

    const nextProfile = {
      ...save.onlineProfile,
      onlineXp: newTotalXp,
      onlineLevel: levelState.level,
      intelligencePoints: save.onlineProfile.intelligencePoints + intelligenceEarned,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM + prizeM).toFixed(2)),
      onlineFama: Math.min(200, save.onlineProfile.onlineFama + (wonRace ? 2 : 1)),
      titularDriver: {
        ...save.onlineProfile.titularDriver,
        health: Math.max(
          20,
          Number((save.onlineProfile.titularDriver.health - healthLoss).toFixed(1))
        ),
        contractRaces: Math.max(1, save.onlineProfile.titularDriver.contractRaces - 1),
      },
      carParts: save.onlineProfile.carParts.map((part, idx) => {
        const baseWear = idx === 1 ? 3.8 : 2.8;
        const wear = Math.max(1.0, baseWear * (1 - partWearMit));
        return {
          ...part,
          health: Math.max(10, Number((part.health - wear).toFixed(1))),
        };
      }),
    };

    const nextAccountXp = user.xp + xpEarned;
    const nextAccountLevel = Math.floor(nextAccountXp / 100) + 1;

    const updatedRoom: CommunityRaceRoom = {
      ...room,
      raceNumber: room.raceNumber + 1,
      practiceEntries: [],
      qualyGrid: [],
      strategiesByUser: {},
      chatMessages: [
        ...room.chatMessages.slice(-76),
        {
          id: `cwin-${Date.now()}`,
          userId: 'system',
          username: 'Comisariado Comunidad',
          teamName: room.circuitName,
          text: `Carrera #${room.raceNumber} en ${room.circuitName}: ${user.team_name || user.username} finalizó P${bestPos} (+${xpEarned} XP · +${intelligenceEarned} P. Int). ¡Nueva sesión abierta!`,
          createdAt: Date.now(),
          isSystem: true,
        },
      ],
      lastUpdatedAt: Date.now(),
    };

    await withTransaction(async (session) => {
      await saveCommunityRoom(updatedRoom, session);
      await saveUserOnlineProfile(user.id, nextProfile, session);
      await updateUserOnlineStats(
        user.id,
        nextAccountXp,
        nextAccountLevel,
        user.online_races + 1,
        user.online_wins + (wonRace ? 1 : 0),
        session
      );
    });

    broadcastGlobal({ type: 'community:updated', roomId });

    const podiumTop3 = raceClassification
      .filter((r) => typeof r.position === 'number' && r.position >= 1 && r.position <= 3)
      .sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
      .slice(0, 3)
      .map((r) => ({
        position: r.position ?? 1,
        name: sanitizePlainText(r.name, 48) || 'Piloto',
        teamName: sanitizePlainText(r.teamName, 48) || 'Escudería',
        teamColor: sanitizeHexColor(r.teamColor, '#00dce3'),
        gapSec: typeof r.gapSec === 'number' ? r.gapSec : 0,
        isPlayer: Boolean(r.isPlayer),
      }));

    const podiumSummary: OnlinePodiumSummary = {
      eventTitle: `Carrera Comunidad #${room.raceNumber} · ${room.circuitName}`,
      circuitName: room.circuitName,
      podium: podiumTop3,
      playerP1Pos: p1Pos,
      playerP2Pos: p2Pos,
      xpEarned,
      intelligenceEarned,
      prizeM,
      coinsEarned: 0,
      isCommunity: true,
      championAnnouncement: null,
    };

    const updatedUser = (await getUserById(user.id))!;
    res.json({
      account: toPublicAccount(updatedUser),
      onlineProfile: nextProfile,
      rooms: await ensureCommunityRooms(),
      reward: { xpEarned, newOnlineLevel: levelState.level, coinsEarned: 0, intelligenceEarned, prizeM },
      podiumSummary,
    });
  }));

  app.get('/api/online/ranked', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;
    res.json({ rankedPlayers: await listRankedBoardForUser(user.id) });
  }));

  app.post('/api/online/ranked/claim-cycle', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const save = await getUserSave(user.id);
    const now = Date.now();
    if (now < save.onlineProfile.rankedCycleEndsAt) {
      const remainingHours = Math.ceil((save.onlineProfile.rankedCycleEndsAt - now) / (1000 * 60 * 60));
      res.status(400).json({
        error: `El ciclo semanal de 7 días aún sigue en curso (faltan ${remainingHours}h).`,
      });
      return;
    }

    const tierOrder: OnlineRankedTier[] = ['Learner', 'Amateur', 'Professional', 'King', 'GOAT'];
    const currentTier = save.onlineProfile.rankedTier;
    const allBoard = await listRankedBoardForUser(user.id);
    const tierPlayers = [
      ...allBoard.filter((p) => p.tier === currentTier),
      {
        id: user.id,
        managerName: user.username,
        teamName: user.team_name || 'uRacer Racing Team',
        country: 'Internacional',
        tier: currentTier,
        weeklyWins: save.onlineProfile.weeklyWins,
        weeklyPoints: save.onlineProfile.weeklyPoints,
        weeklyRaces: save.onlineProfile.weeklyRaces,
        fairnessScore: computeFairnessScore(
          save.onlineProfile.weeklyWins,
          save.onlineProfile.weeklyPoints,
          save.onlineProfile.weeklyRaces
        ),
        isPlayer: true,
      },
    ].sort(
      (a, b) =>
        b.weeklyWins - a.weeklyWins ||
        b.fairnessScore - a.fairnessScore ||
        b.weeklyPoints - a.weeklyPoints
    );

    const rankPos = tierPlayers.findIndex((p) => p.isPlayer) + 1;
    const totalInTier = tierPlayers.length;
    const prizeM = getWeeklyRankedPrizeM(currentTier, rankPos);
    const tierIdx = tierOrder.indexOf(currentTier);

    let newTier: OnlineRankedTier = currentTier;
    let outcomeLabel = `Mantienes división ${currentTier.toUpperCase()} (P${rankPos}/${totalInTier})`;

    if (rankPos <= 10 && tierIdx < tierOrder.length - 1) {
      newTier = tierOrder[tierIdx + 1];
      outcomeLabel = `¡ASCENSO! Top ${rankPos} -> Subes a ${newTier.toUpperCase()}`;
    } else if (rankPos > totalInTier - 3 && tierIdx > 0) {
      newTier = tierOrder[tierIdx - 1];
      outcomeLabel = `Descenso de ciclo (P${rankPos}/${totalInTier}) -> Bajas a ${newTier.toUpperCase()}`;
    }

    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const nextProfile = {
      ...save.onlineProfile,
      rankedTier: newTier,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM + prizeM).toFixed(2)),
      weeklyWins: 0,
      weeklyPoints: 0,
      weeklyRaces: 0,
      lastCycleClaimAt: now,
      rankedCycleEndsAt: now + sevenDaysMs,
    };

    await withTransaction(async (session) => {
      await saveUserOnlineProfile(user.id, nextProfile, session);
      await resetRankedBots(session);
    });

    res.json({
      onlineProfile: nextProfile,
      rankedPlayers: await listRankedBoardForUser(user.id),
      outcome: {
        oldTier: currentTier,
        newTier,
        rankPos,
        prizeM,
        outcomeLabel,
      },
    });
  }));

  // Catch-all for unknown /api routes (returns JSON, never HTML)
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint no encontrado.' });
  });

  // Global error handler (no stack traces leaked)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(
      'API request failed:',
      err instanceof Error ? err.message : 'unknown error'
    );
    res.status(500).json({ error: 'Error interno del servidor.' });
  });

  // Block dotfiles, server modules, database files, and project metadata from HTTP access
  app.use((req, res, next) => {
    const p = req.path || '';
    const isViteDevBundle = !IS_PROD && /^\/node_modules\/\.vite\//i.test(p);
    if (
      !isViteDevBundle &&
      (/(^|\/)\./.test(p) ||
        /^\/(server\/|server\.ts|package\.json|package-lock\.json|bun\.lock|tsconfig\.json|walkthrough\.md)/i.test(
          p
        ))
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  // -------------------------------------------------------------------------
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC DIST
  // -------------------------------------------------------------------------
  if (useProdStatic) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else if (viteDevServer) {
    // Vite 8 injects /@vite/client which always opens a WS to port 24678 in middlewareMode.
    // Serve a clean no-HMR shim preserving CSS style injection while reserving WS for /ws.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(viteDevServer.middlewares);
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '/';
    const pathname = reqUrl.split('?')[0];
    if (pathname !== '/ws') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    wsClients.set(ws, {
      userId: '',
      username: '',
      teamName: '',
      rooms: new Set(['global']),
    });

    ws.on('message', async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          token?: string;
          room?: string;
          leagueId?: string;
          raceId?: string;
          clientSentAt?: number;
          clientCmdId?: string;
          kind?: LeagueRaceCommandKind;
          payload?: LeagueRaceCommandPayload;
        };
        const state = wsClients.get(ws);
        if (!state) return;

        if (msg.type === 'clock:ping') {
          ws.send(
            JSON.stringify({
              type: 'clock:pong',
              clientSentAt: typeof msg.clientSentAt === 'number' ? msg.clientSentAt : 0,
              serverNowUtc: Date.now(),
            })
          );
          return;
        }

        if (msg.type === 'auth' && typeof msg.token === 'string') {
          if (!verifySignedSessionToken(msg.token)) return;
          const user = await findUserBySessionHash(hashSessionToken(msg.token));
          if (!user) return;
          state.userId = user.id;
          state.username = user.username;
          state.teamName = user.team_name || 'uRacer Racing Team';
          ws.send(JSON.stringify({ type: 'ws:ready', userId: user.id, serverNowUtc: Date.now() }));
        } else if (msg.type === 'subscribe' && typeof msg.room === 'string') {
          const cleanRoom = sanitizePlainText(msg.room, 128);
          if (cleanRoom) state.rooms.add(cleanRoom);
        } else if (msg.type === 'unsubscribe' && typeof msg.room === 'string') {
          state.rooms.delete(msg.room);
        } else if (msg.type === 'league:subscribe' && typeof msg.leagueId === 'string') {
          const leagueId = sanitizePlainText(msg.leagueId, 64);
          if (!leagueId) return;
          state.rooms.add(`league:${leagueId}`);
          const league = await getPublicLeagueById(leagueId);
          if (league) {
            const [enriched] = await enrichLeaguesWithRaceMeta([
              {
                ...league,
                members: league.members.map((m) => ({
                  ...m,
                  isPlayer: Boolean(state.userId) && m.id === state.userId,
                })),
              },
            ]);
            ws.send(
              JSON.stringify({
                type: 'league:snapshot',
                league: enriched,
                nextRace: enriched.nextRace ?? null,
                recentResults: enriched.recentResults ?? [],
                serverNowUtc: Date.now(),
              })
            );
          }
        } else if (msg.type === 'league:unsubscribe' && typeof msg.leagueId === 'string') {
          state.rooms.delete(`league:${sanitizePlainText(msg.leagueId, 64)}`);
        } else if (msg.type === 'race:join' && typeof msg.raceId === 'string') {
          const raceId = sanitizePlainText(msg.raceId, 128);
          if (!raceId) return;
          const snapshot = await raceScheduler.buildRaceSnapshotForClient(
            raceId,
            state.userId || null
          );
          if (!snapshot) {
            ws.send(
              JSON.stringify({
                type: 'error',
                code: 'RACE_NOT_FOUND',
                message: 'Carrera no encontrada.',
              })
            );
            return;
          }
          state.rooms.add(`race:${raceId}`);
          ws.send(JSON.stringify({ type: 'race:snapshot', ...snapshot }));
        } else if (msg.type === 'race:leave' && typeof msg.raceId === 'string') {
          state.rooms.delete(`race:${sanitizePlainText(msg.raceId, 128)}`);
        } else if (msg.type === 'race:command') {
          if (!state.userId) {
            ws.send(
              JSON.stringify({
                type: 'error',
                code: 'UNAUTHENTICATED',
                message: 'Debes iniciar sesión para enviar órdenes de estrategia.',
              })
            );
            return;
          }
          const lim = wsCmdLimiter.hit(state.userId);
          if (!lim.allowed) {
            ws.send(
              JSON.stringify({
                type: 'error',
                code: 'RATE_LIMITED',
                message: 'Demasiadas órdenes en poco tiempo. Espera un segundo.',
              })
            );
            return;
          }
          const raceId = sanitizePlainText(msg.raceId, 128);
          const clientCmdId =
            sanitizePlainText(msg.clientCmdId, 64) || `cmd_${crypto.randomUUID().slice(0, 12)}`;
          const res = await raceScheduler.submitRaceCommand({
            raceId,
            userId: state.userId,
            clientCmdId,
            kind: msg.kind as LeagueRaceCommandKind,
            payload: (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as LeagueRaceCommandPayload,
          });
          if (!res.ok) {
            ws.send(
              JSON.stringify({
                type: 'race:command:ack',
                raceId,
                clientCmdId,
                accepted: false,
                code: res.code,
                reason: res.message,
              })
            );
            return;
          }
          ws.send(
            JSON.stringify({
              type: 'race:command:ack',
              raceId,
              clientCmdId,
              seq: res.command.seq,
              tick: res.command.tick,
              accepted: true,
              duplicate: res.duplicate,
            })
          );
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(ws);
    });
    ws.on('error', () => {
      wsClients.delete(ws);
    });
  });

  setInterval(() => {
    void getSettledAuctionsRaw()
      .then((res) => {
        if (res.settled) {
          broadcastGlobal({ type: 'auction:updated', auctions: res.auctions });
        }
      })
      .catch(() => {});
  }, 15000);

  await raceScheduler.recoverAndStart();

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Listening on http://0.0.0.0:${PORT} (HTTP + WS + RaceScheduler)`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});
