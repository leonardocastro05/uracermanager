import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  MongoClient,
  type ClientSession,
  type Collection,
  type Db,
  type Document,
} from 'mongodb';
import {
  generateOnlineAuctionRound,
  hydrateOnlineProfile,
  INITIAL_ONLINE_CAR_STATS,
} from '../src/data/onlineData';
import type {
  AccountState,
  CarLivery,
  CommunityRaceRoom,
  LeagueRaceResult,
  LeagueRaceStatus,
  OnlineAuctionState,
  OnlineLeague,
  OnlineProfileState,
  RankedServerPlayer,
  RecentSignupEvent,
  StoryState,
} from '../src/types';
import {
  SEEDED_FAKE_LEAGUE_IDS,
  type LeagueRaceCommandRecord,
  type LeagueRaceRecord,
} from './leagueTypes';
import {
  initSqliteFallback,
  sqliteAppendRaceCommand,
  sqliteCreateUserWithSave,
  sqliteDeleteNonRunningRacesForLeague,
  sqliteDeletePublicLeagueAndClean,
  sqliteDeleteSessionByHash,
  sqliteFindUserBySessionHash,
  sqliteGetActiveLeagueRaceForLeague,
  sqliteGetCommunityRoom,
  sqliteGetLeagueRaceById,
  sqliteGetOnlineAuctionState,
  sqliteGetPublicLeagueById,
  sqliteGetPublicLeagueRecord,
  sqliteGetRaceResult,
  sqliteGetUserById,
  sqliteGetUserByUsernameKey,
  sqliteGetUserSave,
  sqliteHasAnyAdmin,
  sqliteListAdminUsers,
  sqliteInsertRaceResultOnce,
  sqliteInsertSession,
  sqliteListCommunityRooms,
  sqliteListLeagueRacesByStatus,
  sqliteListLeagueRacesForLeague,
  sqliteListPublicLeaguesForUser,
  sqliteListRaceCommands,
  sqliteListRankedBoardForUser,
  sqliteListRecentRaceResults,
  sqliteListRecentSignups,
  sqlitePromoteUserToAdmin,
  sqliteRecordRecentSignup,
  sqliteResetRankedBots,
  sqliteSaveCommunityRoom,
  sqliteSaveOnlineAuctionState,
  sqliteSavePublicLeague,
  sqliteSaveUserGameState,
  sqliteSaveUserOnlineProfile,
  sqliteTransitionLeagueRaceStatus,
  sqliteTryCreditStripeCoins,
  sqliteTryUnlockCustomStory,
  sqliteUpdateLeagueRaceCheckpoint,
  sqliteUpdateUserOnlineStats,
  sqliteUpsertEnvAdminUser,
  sqliteUpsertLeagueRaceIfAbsent,
  sqliteWithTransaction,
} from './sqliteFallback';

export interface DbUserRow {
  id: string;
  username: string;
  username_key: string;
  team_name: string;
  xp: number;
  level: number;
  online_wins: number;
  online_races: number;
  is_admin: number;
  custom_story_unlocked?: number;
  password_salt: string;
  password_hash: string;
  created_at: number;
  updated_at: number;
}

interface UserDocument extends DbUserRow, Document {
  email_enc: string | null;
}

interface GameSaveDocument extends Document {
  user_id: string;
  story: StoryState | null;
  online_profile: OnlineProfileState;
  online_livery: CarLivery;
  updated_at: number;
}

interface LeagueDocument extends Document {
  id: string;
  creator_user_id: string | null;
  name: string;
  country: string;
  schedule_time: string;
  discipline: string;
  payload: OnlineLeague;
  created_at: number;
  updated_at: number;
}

interface RankedBotDocument extends Document {
  id: string;
  tier: string;
  payload: RankedServerPlayer;
}

interface SessionDocument extends Document {
  token_hash: string;
  user_id: string;
  expires_at: number;
  expires_at_date: Date;
  created_at: number;
}

interface CommunityRoomDocument extends Document {
  id: string;
  payload: CommunityRaceRoom;
  updated_at: number;
}

interface RecentSignupDocument extends Document {
  id: string;
  username: string;
  created_at: number;
}

interface StripePaymentDocument extends Document {
  session_id: string;
  user_id: string;
  pack_id: string;
  coins: number;
  created_at: number;
}

interface OnlineAuctionDocument extends Document {
  id: string;
  payload: OnlineAuctionState;
  updated_at: number;
}

interface LeagueRaceDocument extends LeagueRaceRecord, Document {}
interface LeagueRaceCommandDocument extends LeagueRaceCommandRecord, Document {}
interface LeagueRaceResultDocument extends Document {
  race_id: string;
  league_id: string;
  season_number: number;
  round_number: number;
  circuit_id: string;
  finished_at_utc: number;
  sim_version: number;
  rng_seed: string;
  payload: LeagueRaceResult;
}

function isWritableExternalDir(dir: string): boolean {
  const root = process.cwd();
  const publicDir = path.resolve(root, 'public');
  const distDir = path.resolve(root, 'dist');
  const isInside = (target: string, parent: string) =>
    target === parent || target.startsWith(`${parent}${path.sep}`);

  const resolved = path.resolve(dir);
  if (isInside(resolved, publicDir) || isInside(resolved, distDir) || isInside(resolved, root)) {
    return false;
  }

  try {
    fs.mkdirSync(resolved, { recursive: true, mode: 0o700 });
    fs.accessSync(resolved, fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveExternalDataDir(): string {
  const root = process.cwd();
  const configured = process.env.GAME_DATA_DIR?.trim();
  const uidSuffix = typeof process.getuid === 'function' ? String(process.getuid()) : 'app';

  const candidates = [
    ...(configured ? [configured] : []),
    path.resolve(root, '..', '.ms_manager_data'),
    path.join(os.homedir(), '.ms_manager_data'),
    path.join(os.tmpdir(), `ms_manager_data_${uidSuffix}`),
  ];

  const dir = candidates.find(isWritableExternalDir);
  if (!dir) throw new Error('Unable to initialize a writable external data directory.');
  return path.resolve(dir);
}

export const DATA_DIR = resolveExternalDataDir();

export const DEFAULT_ONLINE_LIVERY: CarLivery = {
  primaryColor: '#dc2626',
  secondaryColor: '#12141c',
  accentColor: '#fbbf24',
  number: '11',
  finish: 'brillo',
};

let client: MongoClient | null = null;
export let db: Db;
let users: Collection<UserDocument>;
let gameSaves: Collection<GameSaveDocument>;
let publicLeagues: Collection<LeagueDocument>;
let rankedBots: Collection<RankedBotDocument>;
let sessions: Collection<SessionDocument>;
let communityRooms: Collection<CommunityRoomDocument>;
let recentSignups: Collection<RecentSignupDocument>;
let stripePayments: Collection<StripePaymentDocument>;
let onlineAuctions: Collection<OnlineAuctionDocument>;
let leagueRaces: Collection<LeagueRaceDocument>;
let leagueRaceCommands: Collection<LeagueRaceCommandDocument>;
let leagueRaceResults: Collection<LeagueRaceResultDocument>;
let useSqliteFallback = false;

export function createInitialOnlineProfile(now = Date.now()): OnlineProfileState {
  return hydrateOnlineProfile({}, now);
}

function legacySqlitePath(): string | null {
  const root = process.cwd();
  const configured = process.env.GAME_DATA_DIR?.trim();
  const uidSuffix = typeof process.getuid === 'function' ? String(process.getuid()) : 'app';
  const candidates = [
    ...(configured ? [configured] : []),
    path.resolve(root, '..', '.ms_manager_data'),
    path.join(os.homedir(), '.ms_manager_data'),
    path.join(os.tmpdir(), `ms_manager_data_${uidSuffix}`),
  ];

  for (const dir of candidates) {
    const file = path.join(path.resolve(dir), 'ms_manager.db');
    if (fs.existsSync(file)) return file;
  }
  return null;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

async function migrateLegacySqlite(): Promise<void> {
  const file = legacySqlitePath();
  if (!file) return;

  const state = db.collection<{ _id: string; completed_at?: number }>('migration_state');
  if (await state.findOne({ _id: 'sqlite-to-mongo-v1' })) return;

  const legacy = new DatabaseSync(file, { readOnly: true });
  const session = client!.startSession();
  try {
    await session.withTransaction(async () => {
      if (await state.findOne({ _id: 'sqlite-to-mongo-v1' }, { session })) return;

      const oldUsers = legacy.prepare('SELECT * FROM users').all() as UserDocument[];
      const currentUserCount = await users.countDocuments({}, { session });
      if (currentUserCount > 0 && oldUsers.length > 0) {
        throw new Error(
          'MongoDB already contains users while a legacy SQLite database also has users; refusing to merge automatically.'
        );
      }

      if (currentUserCount === 0 && oldUsers.length > 0) {
        await users.insertMany(oldUsers, { session });
        const oldSaves = legacy.prepare('SELECT * FROM game_saves').all() as {
          user_id: string;
          story_json: string | null;
          online_profile_json: string;
          online_livery_json: string;
          updated_at: number;
        }[];
        if (oldSaves.length > 0) {
          await gameSaves.insertMany(
            oldSaves.map((save) => ({
              user_id: save.user_id,
              story: parseJson<StoryState | null>(save.story_json, null),
              online_profile: parseJson(save.online_profile_json, createInitialOnlineProfile()),
              online_livery: parseJson(save.online_livery_json, { ...DEFAULT_ONLINE_LIVERY }),
              updated_at: save.updated_at,
            })),
            { session }
          );
        }
      }

      const oldLeagues = legacy.prepare('SELECT * FROM public_leagues').all() as {
        id: string;
        creator_user_id: string | null;
        name: string;
        country: string;
        schedule_time: string;
        discipline: string;
        payload_json: string;
        created_at: number;
        updated_at: number;
      }[];
      if (oldLeagues.length > 0 && (await publicLeagues.countDocuments({}, { session })) === 0) {
        const leagues = oldLeagues.flatMap((league) => {
          const payload = parseJson<OnlineLeague | null>(league.payload_json, null);
          return payload ? [{ ...league, payload }] : [];
        });
        if (leagues.length > 0) await publicLeagues.insertMany(leagues, { session });
      }

      const oldBots = legacy.prepare('SELECT * FROM ranked_bots').all() as {
        id: string;
        tier: string;
        payload_json: string;
      }[];
      if (oldBots.length > 0 && (await rankedBots.countDocuments({}, { session })) === 0) {
        const bots = oldBots.flatMap((bot) => {
          const payload = parseJson<RankedServerPlayer | null>(bot.payload_json, null);
          return payload ? [{ id: bot.id, tier: bot.tier, payload }] : [];
        });
        if (bots.length > 0) await rankedBots.insertMany(bots, { session });
      }

      await state.updateOne(
        { _id: 'sqlite-to-mongo-v1' },
        { $setOnInsert: { completed_at: Date.now() } },
        { upsert: true, session }
      );
    });
  } finally {
    await session.endSession();
    legacy.close();
  }
}

async function purgeLegacyFakeData(): Promise<void> {
  const state = db.collection<{ _id: string; completed_at?: number }>('migration_state');
  if (await state.findOne({ _id: 'legacy-fake-purge-v1' })) return;

  // Hard Rule 1: Remove any previously seeded fake leagues and ranked bots. Never seed fake data.
  for (const fakeId of SEEDED_FAKE_LEAGUE_IDS) {
    await deletePublicLeagueAndClean(fakeId);
  }
  await rankedBots.deleteMany({});
  await state.updateOne(
    { _id: 'legacy-fake-purge-v1' },
    { $set: { completed_at: Date.now() } },
    { upsert: true }
  );
}

export async function connectDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI?.trim();
  const allowLocalFallback = process.env.NODE_ENV !== 'production' || !process.env.RENDER;

  if (!uri) {
    if (allowLocalFallback) {
      useSqliteFallback = true;
      initSqliteFallback(DATA_DIR);
      console.log(
        '[DB] MONGODB_URI not set in this environment; using local SQLite storage.'
      );
      return;
    }
    throw new Error('MONGODB_URI must be configured before starting the server.');
  }

  let activeClient: MongoClient | null = null;
  let timedOut = false;

  const connectMongo = async (): Promise<void> => {
    const t0 = performance.now();
    const timeoutMs = allowLocalFallback ? 2000 : 10000;
    const mongoClient = new MongoClient(uri, {
      maxPoolSize: 10,
      maxIdleTimeMS: 60000,
      serverSelectionTimeoutMS: timeoutMs,
      connectTimeoutMS: timeoutMs,
      autoSelectFamily: false,
    });
    activeClient = mongoClient;
    mongoClient.on('error', () => {
      // Prevent unhandled 'error' events during background topology/TLS failures
    });

    await mongoClient.connect();
    const tConnect = performance.now();
    if (timedOut) {
      await mongoClient.close().catch(() => {});
      return;
    }

    client = mongoClient;
    useSqliteFallback = false;
    db = mongoClient.db(process.env.MONGODB_DB_NAME?.trim() || 'uracermanager');
    users = db.collection<UserDocument>('users');
    gameSaves = db.collection<GameSaveDocument>('game_saves');
    publicLeagues = db.collection<LeagueDocument>('public_leagues');
    rankedBots = db.collection<RankedBotDocument>('ranked_bots');
    sessions = db.collection<SessionDocument>('sessions');
    communityRooms = db.collection<CommunityRoomDocument>('community_rooms');
    recentSignups = db.collection<RecentSignupDocument>('recent_signups');
    stripePayments = db.collection<StripePaymentDocument>('stripe_payments');
    onlineAuctions = db.collection<OnlineAuctionDocument>('online_auctions');
    leagueRaces = db.collection<LeagueRaceDocument>('league_races');
    leagueRaceCommands = db.collection<LeagueRaceCommandDocument>('league_race_commands');
    leagueRaceResults = db.collection<LeagueRaceResultDocument>('league_race_results');

    await Promise.all([
      users.createIndex({ id: 1 }, { unique: true }),
      users.createIndex({ username_key: 1 }, { unique: true }),
      gameSaves.createIndex({ user_id: 1 }, { unique: true }),
      publicLeagues.createIndex({ id: 1 }, { unique: true }),
      rankedBots.createIndex({ id: 1 }, { unique: true }),
      sessions.createIndex({ token_hash: 1 }, { unique: true }),
      sessions.createIndex({ expires_at_date: 1 }, { expireAfterSeconds: 0 }),
      communityRooms.createIndex({ id: 1 }, { unique: true }),
      recentSignups.createIndex({ created_at: -1 }),
      stripePayments.createIndex({ session_id: 1 }, { unique: true }),
      onlineAuctions.createIndex({ id: 1 }, { unique: true }),
      leagueRaces.createIndex({ id: 1 }, { unique: true }),
      leagueRaces.createIndex({ league_id: 1, season_number: 1, round_number: 1 }, { unique: true }),
      leagueRaces.createIndex({ status: 1, lobby_opens_at_utc: 1 }),
      leagueRaces.createIndex({ status: 1, scheduled_start_at_utc: 1 }),
      leagueRaceCommands.createIndex({ race_id: 1, seq: 1 }, { unique: true }),
      leagueRaceCommands.createIndex({ race_id: 1, user_id: 1, id: 1 }, { unique: true }),
      leagueRaceCommands.createIndex({ race_id: 1, tick: 1, seq: 1 }),
      leagueRaceResults.createIndex({ race_id: 1 }, { unique: true }),
      leagueRaceResults.createIndex({ league_id: 1, finished_at_utc: -1 }),
    ]);

    // Drop legacy unique single-admin index so secondary test admins (e.g. movil_admin) can coexist
    await users.dropIndex('is_admin_1').catch(() => {});
    const tIndexes = performance.now();

    await migrateLegacySqlite();
    const tMigrate = performance.now();
    await purgeLegacyFakeData();
    const tPurge = performance.now();

    console.log(
      `[DB] Mongo ready | connect=${Math.round(tConnect - t0)}ms indexes=${Math.round(tIndexes - tConnect)}ms migrate=${Math.round(tMigrate - tIndexes)}ms purge=${Math.round(tPurge - tMigrate)}ms total=${Math.round(tPurge - t0)}ms`
    );
  };

  try {
    if (allowLocalFallback) {
      let timerId: ReturnType<typeof setTimeout> | undefined;
      const attempt = connectMongo().catch((err) => {
        if (timedOut) return;
        throw err;
      });
      await Promise.race([
        attempt,
        new Promise<never>((_, reject) => {
          timerId = setTimeout(() => {
            timedOut = true;
            reject(new Error('MongoDB connection timed out in local preview'));
          }, 2800);
        }),
      ]).finally(() => {
        if (timerId) clearTimeout(timerId);
      });
    } else {
      await connectMongo();
    }
  } catch (err) {
    timedOut = true;
    if (activeClient) {
      await (activeClient as MongoClient).close().catch(() => {});
    }
    client = null;
    const msg = err instanceof Error ? err.message : String(err);
    if (allowLocalFallback) {
      useSqliteFallback = true;
      initSqliteFallback(DATA_DIR);
      const reason = /alert number 80|tlsv1 alert|SSL routines/i.test(msg)
        ? 'TLS handshake rejected by Atlas (check 0.0.0.0/0 in Atlas Network Access)'
        : 'connection unavailable in preview';
      console.log(`[DB] Using local SQLite fallback (${reason}).`);
      return;
    }
    if (/alert number 80|tlsv1 alert|SSL routines/i.test(msg)) {
      console.error(
        '[DB] MongoDB Atlas rejected the TLS handshake (SSL alert 80). Verify that 0.0.0.0/0 is whitelisted in MongoDB Atlas Network Access and that MONGODB_URI is valid.'
      );
    }
    throw err;
  }
}

export async function withTransaction<T>(
  work: (session?: ClientSession) => Promise<T>
): Promise<T> {
  if (useSqliteFallback) {
    return sqliteWithTransaction(() => work(undefined));
  }
  if (!client) throw new Error('MongoDB is not connected.');
  const session = client.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export function toPublicAccount(user: DbUserRow): AccountState {
  return {
    username: user.username,
    teamName: user.team_name,
    xp: user.xp,
    level: user.level,
    onlineWins: user.online_wins,
    onlineRaces: user.online_races,
    isAdmin: Boolean(user.is_admin),
    customStoryUnlocked: Boolean(user.custom_story_unlocked),
  };
}

function stripMongoId(row: UserDocument): DbUserRow {
  const { _id: _mongoId, email_enc: _email, ...user } = row;
  return user;
}

export async function getUserByUsernameKey(
  usernameKey: string,
  session?: ClientSession
): Promise<DbUserRow | null> {
  if (useSqliteFallback) return sqliteGetUserByUsernameKey(usernameKey);
  const row = await users.findOne({ username_key: usernameKey }, { session });
  return row ? stripMongoId(row) : null;
}

export async function getUserById(
  userId: string,
  session?: ClientSession
): Promise<DbUserRow | null> {
  if (useSqliteFallback) return sqliteGetUserById(userId);
  const row = await users.findOne({ id: userId }, { session });
  return row ? stripMongoId(row) : null;
}

export async function hasAnyAdmin(session?: ClientSession): Promise<boolean> {
  if (useSqliteFallback) return sqliteHasAnyAdmin();
  return (await users.countDocuments({ is_admin: 1 }, { limit: 1, session })) > 0;
}

export async function listAdminUsers(): Promise<
  Array<{
    id: string;
    username: string;
    teamName: string;
    level: number;
    xp: number;
    isAdmin: boolean;
  }>
> {
  if (useSqliteFallback) {
    return sqliteListAdminUsers().map((u) => ({
      id: u.id,
      username: u.username,
      teamName: u.team_name,
      level: u.level,
      xp: u.xp,
      isAdmin: Boolean(u.is_admin),
    }));
  }
  const rows = await users
    .find(
      { is_admin: 1 },
      { projection: { id: 1, username: 1, team_name: 1, level: 1, xp: 1, is_admin: 1, _id: 0 } }
    )
    .sort({ created_at: 1 })
    .toArray();
  return rows.map((u) => ({
    id: u.id,
    username: u.username,
    teamName: u.team_name,
    level: u.level,
    xp: u.xp,
    isAdmin: Boolean(u.is_admin),
  }));
}

export async function promoteUserToAdmin(
  userId: string,
  session?: ClientSession
): Promise<DbUserRow> {
  if (useSqliteFallback) return sqlitePromoteUserToAdmin(userId);
  await users.updateOne(
    { id: userId },
    [
      {
        $set: {
          is_admin: 1,
          level: { $max: ['$level', 15] },
          xp: { $max: ['$xp', 1400] },
          updated_at: Date.now(),
        },
      },
    ],
    { session }
  );
  const user = await getUserById(userId, session);
  if (!user) throw new Error('Account disappeared while promoting to admin.');
  return user;
}

export async function createUserWithSave(params: {
  username: string;
  usernameKey: string;
  teamName: string;
  emailEnc: string | null;
  passwordSalt: string;
  passwordHash: string;
  isAdmin?: boolean;
  initialLevel?: number;
  initialXp?: number;
}): Promise<DbUserRow> {
  if (useSqliteFallback) return sqliteCreateUserWithSave(params);
  const now = Date.now();
  const id = `usr_${crypto.randomUUID()}`;
  const initialOnline = createInitialOnlineProfile(now);
  const user: UserDocument = {
    id,
    username: params.username,
    username_key: params.usernameKey,
    team_name: params.teamName,
    email_enc: params.emailEnc,
    password_salt: params.passwordSalt,
    password_hash: params.passwordHash,
    xp: params.initialXp ?? (params.isAdmin ? 1400 : 0),
    level: params.initialLevel ?? (params.isAdmin ? 15 : 1),
    online_wins: 0,
    online_races: 0,
    is_admin: params.isAdmin ? 1 : 0,
    custom_story_unlocked: 0,
    created_at: now,
    updated_at: now,
  };

  await withTransaction(async (session) => {
    await users.insertOne(user, { session });
    await gameSaves.insertOne(
      {
        user_id: id,
        story: null,
        online_profile: initialOnline,
        online_livery: { ...DEFAULT_ONLINE_LIVERY },
        updated_at: now,
      },
      { session }
    );
  });

  return stripMongoId(user);
}

export async function upsertEnvAdminUser(params: {
  username: string;
  usernameKey: string;
  passwordSalt: string;
  passwordHash: string;
}): Promise<DbUserRow> {
  if (useSqliteFallback) return sqliteUpsertEnvAdminUser(params);
  const existing = await getUserByUsernameKey(params.usernameKey);
  if (!existing) {
    return createUserWithSave({
      username: params.username,
      usernameKey: params.usernameKey,
      teamName: 'uRacer Racing Team',
      emailEnc: null,
      passwordSalt: params.passwordSalt,
      passwordHash: params.passwordHash,
      isAdmin: true,
      initialLevel: 15,
      initialXp: 1400,
    });
  }

  await users.updateOne(
    { id: existing.id },
    [
      {
        $set: {
          is_admin: 1,
          password_salt: params.passwordSalt,
          password_hash: params.passwordHash,
          level: { $max: ['$level', 15] },
          xp: { $max: ['$xp', 1400] },
          updated_at: Date.now(),
        },
      },
    ]
  );

  const user = await getUserById(existing.id);
  if (!user) throw new Error('Admin account disappeared while updating credentials.');
  return user;
}

export async function insertSession(
  tokenHash: string,
  userId: string,
  ttlMs = 24 * 60 * 60 * 1000
): Promise<void> {
  if (useSqliteFallback) {
    sqliteInsertSession(tokenHash, userId, ttlMs);
    return;
  }
  const now = Date.now();
  await sessions.deleteMany({ expires_at: { $lte: now } });
  await sessions.insertOne({
    token_hash: tokenHash,
    user_id: userId,
    expires_at: now + ttlMs,
    expires_at_date: new Date(now + ttlMs),
    created_at: now,
  });
}

export async function findUserBySessionHash(tokenHash: string): Promise<DbUserRow | null> {
  if (useSqliteFallback) return sqliteFindUserBySessionHash(tokenHash);
  const now = Date.now();
  const activeSession = await sessions.findOne({
    token_hash: tokenHash,
    expires_at: { $gt: now },
  });
  return activeSession ? getUserById(activeSession.user_id) : null;
}

export async function deleteSessionByHash(tokenHash: string): Promise<void> {
  if (useSqliteFallback) {
    sqliteDeleteSessionByHash(tokenHash);
    return;
  }
  await sessions.deleteOne({ token_hash: tokenHash });
}

export async function getUserSave(userId: string): Promise<{
  story: StoryState | null;
  onlineProfile: OnlineProfileState;
  onlineLivery: CarLivery;
}> {
  if (useSqliteFallback) return sqliteGetUserSave(userId);
  let row = await gameSaves.findOne({ user_id: userId });
  if (!row) {
    const save: GameSaveDocument = {
      user_id: userId,
      story: null,
      online_profile: createInitialOnlineProfile(),
      online_livery: { ...DEFAULT_ONLINE_LIVERY },
      updated_at: Date.now(),
    };
    try {
      await gameSaves.insertOne(save);
      row = await gameSaves.findOne({ user_id: userId });
      if (!row) throw new Error('Account save was not stored.');
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      row = await gameSaves.findOne({ user_id: userId });
      if (!row) throw new Error('Could not initialize the account save.');
    }
  }
  return {
    story: row.story,
    onlineProfile: hydrateOnlineProfile(row.online_profile),
    onlineLivery: row.online_livery,
  };
}

export async function saveUserOnlineProfile(
  userId: string,
  profile: OnlineProfileState,
  session?: ClientSession
): Promise<void> {
  if (useSqliteFallback) {
    sqliteSaveUserOnlineProfile(userId, profile);
    return;
  }
  const result = await gameSaves.updateOne(
    { user_id: userId },
    { $set: { online_profile: profile, updated_at: Date.now() } },
    { session }
  );
  if (result.matchedCount === 0) throw new Error('Account save not found while saving online profile.');
}

export async function saveUserGameState(params: {
  userId: string;
  teamName: string;
  xp: number;
  level: number;
  story: StoryState | null;
  onlineLivery: CarLivery;
}): Promise<DbUserRow> {
  if (useSqliteFallback) return sqliteSaveUserGameState(params);
  return withTransaction(async (session) => {
    await users.updateOne(
      { id: params.userId },
      {
        $set: {
          team_name: params.teamName,
          xp: params.xp,
          level: params.level,
          updated_at: Date.now(),
        },
      },
      { session }
    );
    const savedGame = await gameSaves.updateOne(
      { user_id: params.userId },
      {
        $set: {
          story: params.story,
          online_livery: params.onlineLivery,
          updated_at: Date.now(),
        },
      },
      { session }
    );
    if (savedGame.matchedCount === 0) {
      throw new Error('Game save not found while saving game state.');
    }
    const updatedUser = await getUserById(params.userId, session);
    if (!updatedUser) throw new Error('Account not found while saving game state.');
    return updatedUser;
  });
}

export async function updateUserOnlineStats(
  userId: string,
  xp: number,
  level: number,
  onlineRaces: number,
  onlineWins: number,
  session?: ClientSession
): Promise<void> {
  if (useSqliteFallback) {
    sqliteUpdateUserOnlineStats(userId, xp, level, onlineRaces, onlineWins);
    return;
  }
  const result = await users.updateOne(
    { id: userId },
    {
      $set: {
        xp,
        level,
        online_races: onlineRaces,
        online_wins: onlineWins,
        updated_at: Date.now(),
      },
    },
    { session }
  );
  if (result.matchedCount === 0) throw new Error('Account not found while updating online stats.');
}

export async function listPublicLeaguesForUser(userId: string | null): Promise<OnlineLeague[]> {
  if (useSqliteFallback) return sqliteListPublicLeaguesForUser(userId);
  const rows = await publicLeagues
    .find({}, { projection: { creator_user_id: 1, payload: 1, _id: 0 } })
    .sort({ updated_at: -1 })
    .toArray();
  return rows.map((row) => ({
    ...row.payload,
    creatorUserId: row.creator_user_id ?? row.payload.creatorUserId ?? null,
    members: row.payload.members.map((member) => ({
      ...member,
      isPlayer: userId !== null && member.id === userId,
    })),
  }));
}

export async function getPublicLeagueById(leagueId: string): Promise<OnlineLeague | null> {
  if (useSqliteFallback) return sqliteGetPublicLeagueById(leagueId);
  const row = await publicLeagues.findOne(
    { id: leagueId },
    { projection: { creator_user_id: 1, payload: 1, _id: 0 } }
  );
  if (!row?.payload) return null;
  return {
    ...row.payload,
    creatorUserId: row.creator_user_id ?? row.payload.creatorUserId ?? null,
  };
}

export async function getPublicLeagueRecord(
  leagueId: string
): Promise<{ league: OnlineLeague; creatorUserId: string | null } | null> {
  if (useSqliteFallback) return sqliteGetPublicLeagueRecord(leagueId);
  const row = await publicLeagues.findOne(
    { id: leagueId },
    { projection: { creator_user_id: 1, payload: 1, _id: 0 } }
  );
  if (!row?.payload) return null;
  const creatorUserId = row.creator_user_id ?? row.payload.creatorUserId ?? null;
  return {
    league: { ...row.payload, creatorUserId },
    creatorUserId,
  };
}

export async function savePublicLeague(
  league: OnlineLeague,
  creatorUserId: string | null,
  session?: ClientSession
): Promise<void> {
  if (useSqliteFallback) {
    sqliteSavePublicLeague(league, creatorUserId);
    return;
  }
  const now = Date.now();
  const cleanPayload: OnlineLeague = {
    ...league,
    members: league.members.map((member) => ({ ...member, isPlayer: false })),
  };
  if (creatorUserId) {
    cleanPayload.creatorUserId = creatorUserId;
  }
  await publicLeagues.updateOne(
    { id: cleanPayload.id },
    {
      $set: {
        name: cleanPayload.name,
        country: cleanPayload.country,
        schedule_time: cleanPayload.scheduleTime,
        discipline: cleanPayload.discipline,
        payload: cleanPayload,
        updated_at: now,
      },
      $setOnInsert: {
        id: cleanPayload.id,
        creator_user_id: creatorUserId,
        created_at: now,
      },
    },
    { upsert: true, session }
  );
}

export async function deletePublicLeagueAndClean(
  leagueId: string,
  session?: ClientSession
): Promise<void> {
  if (useSqliteFallback) {
    sqliteDeletePublicLeagueAndClean(leagueId);
    return;
  }
  await publicLeagues.deleteOne({ id: leagueId }, { session });
  const affectedSaves = await gameSaves
    .find(
      {
        $or: [
          { 'online_profile.joinedLeagueIds': leagueId },
          { 'online_profile.activeLeagueId': leagueId },
        ],
      },
      { session }
    )
    .toArray();
  const now = Date.now();
  for (const s of affectedSaves) {
    const nextJoined = (s.online_profile.joinedLeagueIds ?? []).filter((id) => id !== leagueId);
    const nextActive =
      s.online_profile.activeLeagueId === leagueId
        ? nextJoined[0] ?? null
        : s.online_profile.activeLeagueId;
    const lostActive = s.online_profile.activeLeagueId === leagueId || nextJoined.length === 0;
    await gameSaves.updateOne(
      { user_id: s.user_id },
      {
        $set: {
          'online_profile.joinedLeagueIds': nextJoined,
          'online_profile.activeLeagueId': nextActive,
          ...(lostActive
            ? {
                'online_profile.intelligencePoints': 0,
                'online_profile.carStats': { ...INITIAL_ONLINE_CAR_STATS },
              }
            : {}),
          updated_at: now,
        },
      },
      { session }
    );
  }
}

export async function listCommunityRooms(): Promise<CommunityRaceRoom[]> {
  if (useSqliteFallback) return sqliteListCommunityRooms();
  const rows = await communityRooms
    .find({}, { projection: { payload: 1, _id: 0 } })
    .sort({ id: 1 })
    .toArray();
  return rows.map((r) => r.payload);
}

export async function getCommunityRoom(roomId: string): Promise<CommunityRaceRoom | null> {
  if (useSqliteFallback) return sqliteGetCommunityRoom(roomId);
  const row = await communityRooms.findOne({ id: roomId }, { projection: { payload: 1, _id: 0 } });
  return row?.payload ?? null;
}

export async function saveCommunityRoom(
  room: CommunityRaceRoom,
  session?: ClientSession
): Promise<void> {
  if (useSqliteFallback) {
    sqliteSaveCommunityRoom(room);
    return;
  }
  await communityRooms.updateOne(
    { id: room.id },
    {
      $set: {
        id: room.id,
        payload: room,
        updated_at: Date.now(),
      },
    },
    { upsert: true, session }
  );
}

export async function recordRecentSignup(username: string): Promise<RecentSignupEvent> {
  if (useSqliteFallback) return sqliteRecordRecentSignup(username);
  const evt: RecentSignupEvent = {
    id: `reg_${crypto.randomUUID()}`,
    username,
    createdAt: Date.now(),
  };
  await recentSignups.insertOne({
    id: evt.id,
    username: evt.username,
    created_at: evt.createdAt,
  });
  const count = await recentSignups.countDocuments();
  if (count > 20) {
    const oldRows = await recentSignups
      .find({}, { projection: { id: 1, _id: 0 } })
      .sort({ created_at: -1 })
      .skip(12)
      .toArray();
    if (oldRows.length > 0) {
      await recentSignups.deleteMany({ id: { $in: oldRows.map((r) => r.id) } });
    }
  }
  return evt;
}

export async function listRecentSignups(limit = 8): Promise<RecentSignupEvent[]> {
  if (useSqliteFallback) return sqliteListRecentSignups(limit);
  const rows = await recentSignups
    .find({}, { projection: { id: 1, username: 1, created_at: 1, _id: 0 } })
    .sort({ created_at: -1 })
    .limit(Math.max(1, Math.min(20, limit)))
    .toArray();
  return rows.map((r) => ({ id: r.id, username: r.username, createdAt: r.created_at }));
}

export async function tryCreditStripeCoins(
  sessionId: string,
  userId: string,
  packId: string,
  coins: number
): Promise<boolean> {
  if (useSqliteFallback) return sqliteTryCreditStripeCoins(sessionId, userId, packId, coins);
  return withTransaction(async (session) => {
    const existing = await stripePayments.findOne({ session_id: sessionId }, { session });
    if (existing) return false;
    await stripePayments.insertOne(
      {
        session_id: sessionId,
        user_id: userId,
        pack_id: packId,
        coins,
        created_at: Date.now(),
      },
      { session }
    );
    await gameSaves.updateOne(
      { user_id: userId },
      {
        $inc: { 'online_profile.coins': coins },
        $set: { updated_at: Date.now() },
      },
      { session }
    );
    return true;
  });
}

export async function tryUnlockCustomStory(
  sessionId: string,
  userId: string
): Promise<boolean> {
  if (useSqliteFallback) return sqliteTryUnlockCustomStory(sessionId, userId);
  return withTransaction(async (session) => {
    const existing = await stripePayments.findOne({ session_id: sessionId }, { session });
    if (existing) return false;
    const now = Date.now();
    await stripePayments.insertOne(
      {
        session_id: sessionId,
        user_id: userId,
        pack_id: 'custom_story_mode',
        coins: 0,
        created_at: now,
      },
      { session }
    );
    await users.updateOne(
      { id: userId },
      { $set: { custom_story_unlocked: 1, updated_at: now } },
      { session }
    );
    return true;
  });
}

export async function listRankedBoardForUser(userId: string): Promise<RankedServerPlayer[]> {
  if (useSqliteFallback) return sqliteListRankedBoardForUser(userId);
  const players: RankedServerPlayer[] = [];

  // Hard Rule 1: Real registered users only — never include ranked_bots.
  const realUsers = await users
    .find({ id: { $ne: userId } })
    .project<Pick<DbUserRow, 'id' | 'username' | 'team_name'>>({
      id: 1,
      username: 1,
      team_name: 1,
      _id: 0,
    })
    .toArray();
  const saves = await gameSaves
    .find({ user_id: { $in: realUsers.map((user) => user.id) } })
    .project<Pick<GameSaveDocument, 'user_id' | 'online_profile'>>({
      user_id: 1,
      online_profile: 1,
      _id: 0,
    })
    .toArray();
  const saveByUserId = new Map(saves.map((save) => [save.user_id, save.online_profile]));

  for (const user of realUsers) {
    const profile = saveByUserId.get(user.id);
    if (!profile) continue;
    const races = profile.weeklyRaces ?? 0;
    const wins = profile.weeklyWins ?? 0;
    const points = profile.weeklyPoints ?? 0;
    const effectiveRaces = Math.max(1, Math.min(7, races));
    const winRate = races > 0 ? wins / Math.max(races, 1) : 0;
    players.push({
      id: user.id,
      managerName: user.username,
      teamName: user.team_name || 'uRacer Racing Team',
      country: 'Internacional',
      tier: profile.rankedTier ?? 'Learner',
      weeklyWins: wins,
      weeklyPoints: points,
      weeklyRaces: races,
      fairnessScore: Math.round(wins * 120 + (points / effectiveRaces) * 4 + winRate * 160),
      isPlayer: false,
    });
  }

  return players;
}

export async function resetRankedBots(session?: ClientSession): Promise<RankedServerPlayer[]> {
  if (useSqliteFallback) return sqliteResetRankedBots();
  await rankedBots.deleteMany({}, { session });
  return [];
}

export async function getOnlineAuctionState(
  session?: ClientSession
): Promise<OnlineAuctionState> {
  if (useSqliteFallback) return sqliteGetOnlineAuctionState();
  const row = await onlineAuctions.findOne(
    { id: 'global' },
    { projection: { payload: 1, _id: 0 }, session }
  );
  if (row?.payload) return row.payload;
  const initial = generateOnlineAuctionRound(1, Date.now());
  await saveOnlineAuctionState(initial, session);
  return initial;
}

export async function saveOnlineAuctionState(
  state: OnlineAuctionState,
  session?: ClientSession
): Promise<void> {
  if (useSqliteFallback) {
    sqliteSaveOnlineAuctionState(state);
    return;
  }
  await onlineAuctions.updateOne(
    { id: 'global' },
    {
      $set: {
        id: 'global',
        payload: state,
        updated_at: Date.now(),
      },
    },
    { upsert: true, session }
  );
}

// =========================================================================
// AUTHORITATIVE LEAGUE RACES, COMMAND LOG & RESULTS (MongoDB + SQLite)
// =========================================================================

function stripRaceMongoId(doc: LeagueRaceDocument): LeagueRaceRecord {
  const { _id: _mongoId, ...rest } = doc;
  return rest;
}

export async function upsertLeagueRaceIfAbsent(
  rec: LeagueRaceRecord,
  session?: ClientSession
): Promise<boolean> {
  if (useSqliteFallback) return sqliteUpsertLeagueRaceIfAbsent(rec);
  const res = await leagueRaces.updateOne(
    { id: rec.id },
    { $setOnInsert: rec },
    { upsert: true, session }
  );
  return res.upsertedCount > 0;
}

export async function getLeagueRaceById(
  raceId: string,
  session?: ClientSession
): Promise<LeagueRaceRecord | null> {
  if (useSqliteFallback) return sqliteGetLeagueRaceById(raceId);
  const doc = await leagueRaces.findOne({ id: raceId }, { session });
  return doc ? stripRaceMongoId(doc) : null;
}

export async function getActiveLeagueRaceForLeague(
  leagueId: string
): Promise<LeagueRaceRecord | null> {
  if (useSqliteFallback) return sqliteGetActiveLeagueRaceForLeague(leagueId);
  const doc = await leagueRaces.findOne(
    { league_id: leagueId, status: { $in: ['scheduled', 'lobby', 'running'] } },
    { sort: { scheduled_start_at_utc: 1 } }
  );
  return doc ? stripRaceMongoId(doc) : null;
}

export async function listLeagueRacesByStatus(
  statuses: LeagueRaceStatus[]
): Promise<LeagueRaceRecord[]> {
  if (useSqliteFallback) return sqliteListLeagueRacesByStatus(statuses);
  if (statuses.length === 0) return [];
  const docs = await leagueRaces
    .find({ status: { $in: statuses } })
    .sort({ scheduled_start_at_utc: 1 })
    .toArray();
  return docs.map(stripRaceMongoId);
}

export async function listLeagueRacesForLeague(
  leagueId: string,
  limit = 20
): Promise<LeagueRaceRecord[]> {
  if (useSqliteFallback) return sqliteListLeagueRacesForLeague(leagueId, limit);
  const docs = await leagueRaces
    .find({ league_id: leagueId })
    .sort({ scheduled_start_at_utc: -1 })
    .limit(Math.max(1, Math.min(100, limit)))
    .toArray();
  return docs.map(stripRaceMongoId);
}

export async function transitionLeagueRaceStatus(
  params: {
    raceId: string;
    expectedStatuses: LeagueRaceStatus[];
    nextStatus: LeagueRaceStatus;
    patch?: Partial<
      Pick<
        LeagueRaceRecord,
        | 'actual_started_at_utc'
        | 'finished_at_utc'
        | 'cancel_reason'
        | 'rng_seed'
        | 'entrants'
        | 'last_tick'
        | 'sim_elapsed_ms'
        | 'settled'
      >
    >;
  },
  session?: ClientSession
): Promise<LeagueRaceRecord | null> {
  if (useSqliteFallback) return sqliteTransitionLeagueRaceStatus(params);
  const updateSet: Record<string, unknown> = {
    status: params.nextStatus,
    updated_at: Date.now(),
    ...(params.patch ?? {}),
  };
  const updated = await leagueRaces.findOneAndUpdate(
    { id: params.raceId, status: { $in: params.expectedStatuses } },
    { $set: updateSet },
    { returnDocument: 'after', session }
  );
  return updated ? stripRaceMongoId(updated) : null;
}

export async function updateLeagueRaceCheckpoint(
  raceId: string,
  lastTick: number,
  simElapsedMs: number
): Promise<void> {
  if (useSqliteFallback) {
    sqliteUpdateLeagueRaceCheckpoint(raceId, lastTick, simElapsedMs);
    return;
  }
  await leagueRaces.updateOne(
    { id: raceId, status: 'running' },
    { $set: { last_tick: lastTick, sim_elapsed_ms: simElapsedMs, updated_at: Date.now() } }
  );
}

export async function appendRaceCommand(
  cmd: Omit<LeagueRaceCommandRecord, 'seq'>
): Promise<{ command: LeagueRaceCommandRecord; inserted: boolean }> {
  if (useSqliteFallback) return sqliteAppendRaceCommand(cmd);
  const existing = await leagueRaceCommands.findOne({
    race_id: cmd.race_id,
    user_id: cmd.user_id,
    id: cmd.id,
  });
  if (existing) {
    const { _id: _m, ...rest } = existing;
    return { command: rest, inserted: false };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const latest = await leagueRaceCommands.findOne(
      { race_id: cmd.race_id },
      { sort: { seq: -1 }, projection: { seq: 1 } }
    );
    const seq = (latest?.seq ?? 0) + 1;
    const doc: LeagueRaceCommandDocument = { ...cmd, seq };
    try {
      await leagueRaceCommands.insertOne(doc);
      return { command: { ...cmd, seq }, inserted: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const recheck = await leagueRaceCommands.findOne({
        race_id: cmd.race_id,
        user_id: cmd.user_id,
        id: cmd.id,
      });
      if (recheck) {
        const { _id: _m, ...rest } = recheck;
        return { command: rest, inserted: false };
      }
    }
  }
  throw new Error('Failed to assign monotonic sequence number for race command.');
}

export async function listRaceCommands(raceId: string): Promise<LeagueRaceCommandRecord[]> {
  if (useSqliteFallback) return sqliteListRaceCommands(raceId);
  const docs = await leagueRaceCommands
    .find({ race_id: raceId })
    .sort({ seq: 1 })
    .toArray();
  return docs.map(({ _id: _m, ...rest }) => rest);
}

export async function insertRaceResultOnce(
  result: LeagueRaceResult,
  session?: ClientSession
): Promise<boolean> {
  if (useSqliteFallback) return sqliteInsertRaceResultOnce(result);
  try {
    await leagueRaceResults.insertOne(
      {
        race_id: result.raceId,
        league_id: result.leagueId,
        season_number: result.seasonNumber,
        round_number: result.roundNumber,
        circuit_id: result.circuitId,
        finished_at_utc: result.finishedAtUtc,
        sim_version: result.simVersion,
        rng_seed: result.rngSeed,
        payload: result,
      },
      { session }
    );
    return true;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return false;
    throw err;
  }
}

export async function getRaceResult(raceId: string): Promise<LeagueRaceResult | null> {
  if (useSqliteFallback) return sqliteGetRaceResult(raceId);
  const doc = await leagueRaceResults.findOne(
    { race_id: raceId },
    { projection: { payload: 1, _id: 0 } }
  );
  return doc?.payload ?? null;
}

export async function listRecentRaceResults(
  leagueId: string,
  limit = 10
): Promise<LeagueRaceResult[]> {
  if (useSqliteFallback) return sqliteListRecentRaceResults(leagueId, limit);
  const docs = await leagueRaceResults
    .find({ league_id: leagueId }, { projection: { payload: 1, _id: 0 } })
    .sort({ finished_at_utc: -1 })
    .limit(Math.max(1, Math.min(50, limit)))
    .toArray();
  return docs.map((d) => d.payload);
}

export async function deleteNonRunningRacesForLeague(
  leagueId: string,
  session?: ClientSession
): Promise<void> {
  if (useSqliteFallback) {
    sqliteDeleteNonRunningRacesForLeague(leagueId);
    return;
  }
  await leagueRaces.updateMany(
    { league_id: leagueId, status: { $in: ['scheduled', 'lobby'] } },
    { $set: { status: 'cancelled', cancel_reason: 'league_deleted', updated_at: Date.now() } },
    { session }
  );
}

