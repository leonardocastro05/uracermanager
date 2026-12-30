import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  generateOnlineAuctionRound,
  hydrateOnlineProfile,
  INITIAL_ONLINE_CAR_STATS,
} from '../src/data/onlineData';
import type {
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
import type { DbUserRow } from './db';
import {
  SEEDED_FAKE_LEAGUE_IDS,
  type LeagueRaceCommandRecord,
  type LeagueRaceRecord,
} from './leagueTypes';

const DEFAULT_LIVERY: CarLivery = {
  primaryColor: '#dc2626',
  secondaryColor: '#12141c',
  accentColor: '#fbbf24',
  number: '11',
  finish: 'brillo',
};

function createOnlineProfile(now = Date.now()): OnlineProfileState {
  return hydrateOnlineProfile({}, now);
}

let sqliteDb: DatabaseSync | null = null;
let txChain: Promise<unknown> = Promise.resolve();

function requireDb(): DatabaseSync {
  if (!sqliteDb) {
    throw new Error('SQLite fallback database has not been initialized.');
  }
  return sqliteDb;
}

export function initSqliteFallback(dataDir: string): void {
  if (sqliteDb) return;
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  }
  const dbPath = path.join(dataDir, 'ms_manager.db');
  sqliteDb = new DatabaseSync(dbPath);
  try {
    if (fs.existsSync(dbPath)) fs.chmodSync(dbPath, 0o600);
  } catch {
    // ignore
  }

  sqliteDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      username_key TEXT NOT NULL UNIQUE,
      team_name TEXT NOT NULL,
      email_enc TEXT,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      online_wins INTEGER NOT NULL DEFAULT 0,
      online_races INTEGER NOT NULL DEFAULT 0,
      is_admin INTEGER NOT NULL DEFAULT 0,
      custom_story_unlocked INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS game_saves (
      user_id TEXT PRIMARY KEY,
      story_json TEXT,
      online_profile_json TEXT NOT NULL,
      online_livery_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS public_leagues (
      id TEXT PRIMARY KEY,
      creator_user_id TEXT,
      name TEXT NOT NULL,
      country TEXT NOT NULL,
      schedule_time TEXT NOT NULL,
      discipline TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ranked_bots (
      id TEXT PRIMARY KEY,
      tier TEXT NOT NULL,
      payload_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS community_rooms (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recent_signups (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stripe_payments (
      session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      pack_id TEXT NOT NULL,
      coins INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS online_auctions (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS league_races (
      id TEXT PRIMARY KEY,
      league_id TEXT NOT NULL,
      season_number INTEGER NOT NULL,
      round_number INTEGER NOT NULL,
      circuit_id TEXT NOT NULL,
      discipline TEXT NOT NULL,
      timezone TEXT NOT NULL,
      lobby_opens_at_utc INTEGER NOT NULL,
      scheduled_start_at_utc INTEGER NOT NULL,
      actual_started_at_utc INTEGER,
      finished_at_utc INTEGER,
      status TEXT NOT NULL,
      cancel_reason TEXT,
      rng_seed TEXT NOT NULL,
      sim_version INTEGER NOT NULL,
      total_laps INTEGER NOT NULL,
      tick_rate_hz INTEGER NOT NULL,
      last_tick INTEGER NOT NULL DEFAULT 0,
      sim_elapsed_ms INTEGER NOT NULL DEFAULT 0,
      entrants_json TEXT NOT NULL DEFAULT '[]',
      settled INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      UNIQUE(league_id, season_number, round_number)
    );

    CREATE INDEX IF NOT EXISTS idx_league_races_status_lobby ON league_races(status, lobby_opens_at_utc);
    CREATE INDEX IF NOT EXISTS idx_league_races_status_start ON league_races(status, scheduled_start_at_utc);
    CREATE INDEX IF NOT EXISTS idx_league_races_league ON league_races(league_id, season_number, round_number);

    CREATE TABLE IF NOT EXISTS league_race_commands (
      id TEXT NOT NULL,
      race_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      tick INTEGER NOT NULL,
      kind TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      accepted_at_utc INTEGER NOT NULL,
      PRIMARY KEY(race_id, seq),
      UNIQUE(race_id, user_id, id)
    );

    CREATE INDEX IF NOT EXISTS idx_race_cmds_race_tick ON league_race_commands(race_id, tick, seq);

    CREATE TABLE IF NOT EXISTS league_race_results (
      race_id TEXT PRIMARY KEY,
      league_id TEXT NOT NULL,
      season_number INTEGER NOT NULL,
      round_number INTEGER NOT NULL,
      circuit_id TEXT NOT NULL,
      finished_at_utc INTEGER NOT NULL,
      sim_version INTEGER NOT NULL,
      rng_seed TEXT NOT NULL,
      payload_json TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_race_results_league ON league_race_results(league_id, finished_at_utc DESC);
  `);

  const userCols = sqliteDb.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  if (!userCols.some((c) => c.name === 'custom_story_unlocked')) {
    sqliteDb.exec('ALTER TABLE users ADD COLUMN custom_story_unlocked INTEGER NOT NULL DEFAULT 0');
  }

  // Hard Rule 1: Purge any previously seeded fake leagues and ranked bots. Never seed fakes.
  for (const fakeId of SEEDED_FAKE_LEAGUE_IDS) {
    sqliteDeletePublicLeagueAndClean(fakeId);
  }
  sqliteDb.exec('DELETE FROM ranked_bots');
}

export async function sqliteWithTransaction<T>(work: () => Promise<T>): Promise<T> {
  const run = txChain.then(async () => {
    const d = requireDb();
    d.exec('BEGIN');
    try {
      const res = await work();
      d.exec('COMMIT');
      return res;
    } catch (err) {
      d.exec('ROLLBACK');
      throw err;
    }
  });
  txChain = run.catch(() => undefined);
  return run;
}

export function sqliteGetUserByUsernameKey(usernameKey: string): DbUserRow | null {
  const row = requireDb()
    .prepare(
      `SELECT id, username, username_key, team_name, xp, level, online_wins, online_races, is_admin,
              custom_story_unlocked, password_salt, password_hash, created_at, updated_at
       FROM users WHERE username_key = ?`
    )
    .get(usernameKey) as DbUserRow | undefined;
  return row ?? null;
}

export function sqliteGetUserById(userId: string): DbUserRow | null {
  const row = requireDb()
    .prepare(
      `SELECT id, username, username_key, team_name, xp, level, online_wins, online_races, is_admin,
              custom_story_unlocked, password_salt, password_hash, created_at, updated_at
       FROM users WHERE id = ?`
    )
    .get(userId) as DbUserRow | undefined;
  return row ?? null;
}

export function sqliteHasAnyAdmin(): boolean {
  const row = requireDb()
    .prepare('SELECT COUNT(*) as cnt FROM users WHERE is_admin = 1')
    .get() as { cnt: number };
  return row.cnt > 0;
}

export function sqliteListAdminUsers(): Array<{
  id: string;
  username: string;
  team_name: string;
  level: number;
  xp: number;
  is_admin: number;
}> {
  return requireDb()
    .prepare(
      `SELECT id, username, team_name, level, xp, is_admin
       FROM users WHERE is_admin = 1
       ORDER BY created_at ASC`
    )
    .all() as Array<{
    id: string;
    username: string;
    team_name: string;
    level: number;
    xp: number;
    is_admin: number;
  }>;
}

export function sqlitePromoteUserToAdmin(userId: string): DbUserRow {
  const now = Date.now();
  requireDb()
    .prepare(
      `UPDATE users
       SET is_admin = 1,
           level = CASE WHEN level < 15 THEN 15 ELSE level END,
           xp = CASE WHEN xp < 1400 THEN 1400 ELSE xp END,
           updated_at = ?
       WHERE id = ?`
    )
    .run(now, userId);
  return sqliteGetUserById(userId)!;
}

export function sqliteCreateUserWithSave(params: {
  username: string;
  usernameKey: string;
  teamName: string;
  emailEnc: string | null;
  passwordSalt: string;
  passwordHash: string;
  isAdmin?: boolean;
  initialLevel?: number;
  initialXp?: number;
}): DbUserRow {
  const d = requireDb();
  const now = Date.now();
  const id = `usr_${crypto.randomUUID()}`;
  const initialOnline = createOnlineProfile(now);
  const isAdminFlag = params.isAdmin ? 1 : 0;
  const startLevel = params.initialLevel ?? (params.isAdmin ? 15 : 1);
  const startXp = params.initialXp ?? (params.isAdmin ? 1400 : 0);

  d.exec('BEGIN');
  try {
    d.prepare(
      `INSERT INTO users (
        id, username, username_key, team_name, email_enc,
        password_salt, password_hash, xp, level, online_wins, online_races, is_admin, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)`
    ).run(
      id,
      params.username,
      params.usernameKey,
      params.teamName,
      params.emailEnc,
      params.passwordSalt,
      params.passwordHash,
      startXp,
      startLevel,
      isAdminFlag,
      now,
      now
    );

    d.prepare(
      `INSERT INTO game_saves (user_id, story_json, online_profile_json, online_livery_json, updated_at)
       VALUES (?, NULL, ?, ?, ?)`
    ).run(id, JSON.stringify(initialOnline), JSON.stringify(DEFAULT_LIVERY), now);

    d.exec('COMMIT');
  } catch (err) {
    d.exec('ROLLBACK');
    throw err;
  }

  return sqliteGetUserById(id)!;
}

export function sqliteUpsertEnvAdminUser(params: {
  username: string;
  usernameKey: string;
  passwordSalt: string;
  passwordHash: string;
}): DbUserRow {
  const existing = sqliteGetUserByUsernameKey(params.usernameKey);
  if (!existing) {
    return sqliteCreateUserWithSave({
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

  const now = Date.now();
  requireDb()
    .prepare(
      `UPDATE users
       SET is_admin = 1,
           password_salt = ?,
           password_hash = ?,
           level = CASE WHEN level < 15 THEN 15 ELSE level END,
           xp = CASE WHEN xp < 1400 THEN 1400 ELSE xp END,
           updated_at = ?
       WHERE id = ?`
    )
    .run(params.passwordSalt, params.passwordHash, now, existing.id);

  return sqliteGetUserById(existing.id)!;
}

export function sqliteInsertSession(
  tokenHash: string,
  userId: string,
  ttlMs = 24 * 60 * 60 * 1000
): void {
  const d = requireDb();
  const now = Date.now();
  d.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  d.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, now + ttlMs, now);
}

export function sqliteFindUserBySessionHash(tokenHash: string): DbUserRow | null {
  const now = Date.now();
  const row = requireDb()
    .prepare(
      `SELECT u.id, u.username, u.username_key, u.team_name, u.xp, u.level, u.online_wins, u.online_races, u.is_admin,
              u.custom_story_unlocked, u.password_salt, u.password_hash, u.created_at, u.updated_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .get(tokenHash, now) as DbUserRow | undefined;
  return row ?? null;
}

export function sqliteDeleteSessionByHash(tokenHash: string): void {
  requireDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function sqliteGetUserSave(userId: string): {
  story: StoryState | null;
  onlineProfile: OnlineProfileState;
  onlineLivery: CarLivery;
} {
  const d = requireDb();
  const row = d
    .prepare(
      'SELECT story_json, online_profile_json, online_livery_json FROM game_saves WHERE user_id = ?'
    )
    .get(userId) as
    | { story_json: string | null; online_profile_json: string; online_livery_json: string }
    | undefined;

  if (!row) {
    const onlineProfile = createOnlineProfile();
    d.prepare(
      'INSERT INTO game_saves (user_id, story_json, online_profile_json, online_livery_json, updated_at) VALUES (?, NULL, ?, ?, ?)'
    ).run(userId, JSON.stringify(onlineProfile), JSON.stringify(DEFAULT_LIVERY), Date.now());
    return { story: null, onlineProfile, onlineLivery: { ...DEFAULT_LIVERY } };
  }

  let story: StoryState | null = null;
  if (row.story_json) {
    try {
      story = JSON.parse(row.story_json) as StoryState;
    } catch {
      story = null;
    }
  }

  let onlineProfile: OnlineProfileState;
  try {
    onlineProfile = hydrateOnlineProfile(
      JSON.parse(row.online_profile_json) as Partial<OnlineProfileState>
    );
  } catch {
    onlineProfile = createOnlineProfile();
  }

  let onlineLivery: CarLivery;
  try {
    onlineLivery = JSON.parse(row.online_livery_json) as CarLivery;
  } catch {
    onlineLivery = { ...DEFAULT_LIVERY };
  }

  return { story, onlineProfile, onlineLivery };
}

export function sqliteSaveUserOnlineProfile(userId: string, profile: OnlineProfileState): void {
  requireDb()
    .prepare('UPDATE game_saves SET online_profile_json = ?, updated_at = ? WHERE user_id = ?')
    .run(JSON.stringify(profile), Date.now(), userId);
}

export function sqliteSaveUserGameState(params: {
  userId: string;
  teamName: string;
  xp: number;
  level: number;
  story: StoryState | null;
  onlineLivery: CarLivery;
}): DbUserRow {
  const d = requireDb();
  const now = Date.now();
  d.prepare('UPDATE users SET team_name = ?, xp = ?, level = ?, updated_at = ? WHERE id = ?').run(
    params.teamName,
    params.xp,
    params.level,
    now,
    params.userId
  );
  d.prepare(
    'UPDATE game_saves SET story_json = ?, online_livery_json = ?, updated_at = ? WHERE user_id = ?'
  ).run(
    params.story === null ? null : JSON.stringify(params.story),
    JSON.stringify(params.onlineLivery),
    now,
    params.userId
  );
  const updated = sqliteGetUserById(params.userId);
  if (!updated) throw new Error('Account not found while saving game state.');
  return updated;
}

export function sqliteUpdateUserOnlineStats(
  userId: string,
  xp: number,
  level: number,
  onlineRaces: number,
  onlineWins: number
): void {
  requireDb()
    .prepare(
      'UPDATE users SET xp = ?, level = ?, online_races = ?, online_wins = ?, updated_at = ? WHERE id = ?'
    )
    .run(xp, level, onlineRaces, onlineWins, Date.now(), userId);
}

export function sqliteListPublicLeaguesForUser(userId: string | null): OnlineLeague[] {
  const rows = requireDb()
    .prepare('SELECT creator_user_id, payload_json FROM public_leagues ORDER BY updated_at DESC')
    .all() as { creator_user_id: string | null; payload_json: string }[];

  const leagues: OnlineLeague[] = [];
  for (const r of rows) {
    try {
      const lg = JSON.parse(r.payload_json) as OnlineLeague;
      leagues.push({
        ...lg,
        creatorUserId: r.creator_user_id ?? lg.creatorUserId ?? null,
        members: lg.members.map((m) => ({
          ...m,
          isPlayer: userId !== null && m.id === userId,
        })),
      });
    } catch {
      // ignore
    }
  }
  return leagues;
}

export function sqliteGetPublicLeagueById(leagueId: string): OnlineLeague | null {
  const row = requireDb()
    .prepare('SELECT creator_user_id, payload_json FROM public_leagues WHERE id = ?')
    .get(leagueId) as { creator_user_id: string | null; payload_json: string } | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.payload_json) as OnlineLeague;
    return {
      ...parsed,
      creatorUserId: row.creator_user_id ?? parsed.creatorUserId ?? null,
    };
  } catch {
    return null;
  }
}

export function sqliteGetPublicLeagueRecord(
  leagueId: string
): { league: OnlineLeague; creatorUserId: string | null } | null {
  const row = requireDb()
    .prepare('SELECT creator_user_id, payload_json FROM public_leagues WHERE id = ?')
    .get(leagueId) as { creator_user_id: string | null; payload_json: string } | undefined;
  if (!row) return null;
  try {
    const league = JSON.parse(row.payload_json) as OnlineLeague;
    const creatorUserId = row.creator_user_id ?? league.creatorUserId ?? null;
    return { league: { ...league, creatorUserId }, creatorUserId };
  } catch {
    return null;
  }
}

export function sqliteSavePublicLeague(league: OnlineLeague, creatorUserId: string | null): void {
  const d = requireDb();
  const now = Date.now();
  const exists = d.prepare('SELECT id, creator_user_id FROM public_leagues WHERE id = ?').get(league.id) as
    | { id: string; creator_user_id: string | null }
    | undefined;
  const resolvedCreatorId = creatorUserId ?? exists?.creator_user_id ?? league.creatorUserId ?? null;
  const cleanPayload: OnlineLeague = {
    ...league,
    creatorUserId: resolvedCreatorId,
    members: league.members.map((m) => ({ ...m, isPlayer: false })),
  };
  if (exists) {
    d.prepare(
      `UPDATE public_leagues
       SET name = ?, country = ?, schedule_time = ?, discipline = ?, payload_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      cleanPayload.name,
      cleanPayload.country,
      cleanPayload.scheduleTime,
      cleanPayload.discipline,
      JSON.stringify(cleanPayload),
      now,
      cleanPayload.id
    );
  } else {
    d.prepare(
      `INSERT INTO public_leagues (id, creator_user_id, name, country, schedule_time, discipline, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      cleanPayload.id,
      resolvedCreatorId,
      cleanPayload.name,
      cleanPayload.country,
      cleanPayload.scheduleTime,
      cleanPayload.discipline,
      JSON.stringify(cleanPayload),
      now,
      now
    );
  }
}

export function sqliteDeletePublicLeagueAndClean(leagueId: string): void {
  const d = requireDb();
  d.prepare('DELETE FROM public_leagues WHERE id = ?').run(leagueId);
  const saves = d
    .prepare('SELECT user_id, online_profile_json FROM game_saves')
    .all() as { user_id: string; online_profile_json: string }[];
  const updateStmt = d.prepare(
    'UPDATE game_saves SET online_profile_json = ?, updated_at = ? WHERE user_id = ?'
  );
  const now = Date.now();
  for (const s of saves) {
    try {
      const prof = JSON.parse(s.online_profile_json) as OnlineProfileState;
      const hadJoined = Array.isArray(prof.joinedLeagueIds) && prof.joinedLeagueIds.includes(leagueId);
      const hadActive = prof.activeLeagueId === leagueId;
      if (!hadJoined && !hadActive) continue;
      const nextJoined = (prof.joinedLeagueIds ?? []).filter((id) => id !== leagueId);
      const nextProf: OnlineProfileState = {
        ...prof,
        joinedLeagueIds: nextJoined,
        activeLeagueId: hadActive ? nextJoined[0] ?? null : prof.activeLeagueId,
        ...(hadActive || nextJoined.length === 0
          ? { intelligencePoints: 0, carStats: { ...INITIAL_ONLINE_CAR_STATS } }
          : {}),
      };
      updateStmt.run(JSON.stringify(nextProf), now, s.user_id);
    } catch {
      // ignore
    }
  }
}

export function sqliteListCommunityRooms(): CommunityRaceRoom[] {
  const rows = requireDb()
    .prepare('SELECT payload_json FROM community_rooms ORDER BY id ASC')
    .all() as { payload_json: string }[];
  const rooms: CommunityRaceRoom[] = [];
  for (const r of rows) {
    try {
      rooms.push(JSON.parse(r.payload_json) as CommunityRaceRoom);
    } catch {
      // ignore
    }
  }
  return rooms;
}

export function sqliteGetCommunityRoom(roomId: string): CommunityRaceRoom | null {
  const row = requireDb()
    .prepare('SELECT payload_json FROM community_rooms WHERE id = ?')
    .get(roomId) as { payload_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as CommunityRaceRoom;
  } catch {
    return null;
  }
}

export function sqliteSaveCommunityRoom(room: CommunityRaceRoom): void {
  const d = requireDb();
  const now = Date.now();
  const exists = d.prepare('SELECT id FROM community_rooms WHERE id = ?').get(room.id);
  if (exists) {
    d.prepare('UPDATE community_rooms SET payload_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(room),
      now,
      room.id
    );
  } else {
    d.prepare('INSERT INTO community_rooms (id, payload_json, updated_at) VALUES (?, ?, ?)').run(
      room.id,
      JSON.stringify(room),
      now
    );
  }
}

export function sqliteRecordRecentSignup(username: string): RecentSignupEvent {
  const evt: RecentSignupEvent = {
    id: `reg_${crypto.randomUUID()}`,
    username,
    createdAt: Date.now(),
  };
  const d = requireDb();
  d.prepare('INSERT INTO recent_signups (id, username, created_at) VALUES (?, ?, ?)').run(
    evt.id,
    evt.username,
    evt.createdAt
  );
  d.prepare(
    `DELETE FROM recent_signups WHERE id NOT IN (
      SELECT id FROM recent_signups ORDER BY created_at DESC LIMIT 12
    )`
  ).run();
  return evt;
}

export function sqliteListRecentSignups(limit = 8): RecentSignupEvent[] {
  const rows = requireDb()
    .prepare('SELECT id, username, created_at as createdAt FROM recent_signups ORDER BY created_at DESC LIMIT ?')
    .all(Math.max(1, Math.min(20, limit))) as Array<{
      id?: unknown;
      username?: unknown;
      createdAt?: unknown;
    }>;
  return rows.map((r) => ({
    id: String(r.id ?? ''),
    username: String(r.username ?? ''),
    createdAt: Number(r.createdAt ?? 0),
  }));
}

export function sqliteTryCreditStripeCoins(
  sessionId: string,
  userId: string,
  packId: string,
  coins: number
): boolean {
  const d = requireDb();
  const existing = d
    .prepare('SELECT session_id FROM stripe_payments WHERE session_id = ?')
    .get(sessionId);
  if (existing) return false;
  const save = sqliteGetUserSave(userId);
  const nextProfile: OnlineProfileState = {
    ...save.onlineProfile,
    coins: save.onlineProfile.coins + coins,
  };
  d.prepare(
    'INSERT INTO stripe_payments (session_id, user_id, pack_id, coins, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(sessionId, userId, packId, coins, Date.now());
  sqliteSaveUserOnlineProfile(userId, nextProfile);
  return true;
}

export function sqliteTryUnlockCustomStory(sessionId: string, userId: string): boolean {
  const d = requireDb();
  const existing = d
    .prepare('SELECT session_id FROM stripe_payments WHERE session_id = ?')
    .get(sessionId);
  if (existing) return false;
  const now = Date.now();
  d.exec('BEGIN');
  try {
    d.prepare(
      'INSERT INTO stripe_payments (session_id, user_id, pack_id, coins, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(sessionId, userId, 'custom_story_mode', 0, now);
    d.prepare('UPDATE users SET custom_story_unlocked = 1, updated_at = ? WHERE id = ?').run(
      now,
      userId
    );
    d.exec('COMMIT');
    return true;
  } catch (err) {
    d.exec('ROLLBACK');
    throw err;
  }
}

export function sqliteListRankedBoardForUser(userId: string): RankedServerPlayer[] {
  const d = requireDb();
  const players: RankedServerPlayer[] = [];

  // Hard Rule 1: Real registered users only — never include ranked_bots.
  const realRows = d
    .prepare(
      `SELECT u.id, u.username, u.team_name, g.online_profile_json
       FROM users u
       JOIN game_saves g ON g.user_id = u.id
       WHERE u.id != ?`
    )
    .all(userId) as { id: string; username: string; team_name: string; online_profile_json: string }[];

  for (const r of realRows) {
    try {
      const prof = JSON.parse(r.online_profile_json) as OnlineProfileState;
      const races = prof.weeklyRaces ?? 0;
      const wins = prof.weeklyWins ?? 0;
      const pts = prof.weeklyPoints ?? 0;
      const effectiveRaces = Math.max(1, Math.min(7, races));
      const winRate = races > 0 ? wins / Math.max(races, 1) : 0;
      players.push({
        id: r.id,
        managerName: r.username,
        teamName: r.team_name || 'uRacer Racing Team',
        country: 'Internacional',
        tier: prof.rankedTier ?? 'Learner',
        weeklyWins: wins,
        weeklyPoints: pts,
        weeklyRaces: races,
        fairnessScore: Math.round(wins * 120 + (pts / effectiveRaces) * 4 + winRate * 160),
        isPlayer: false,
      });
    } catch {
      // ignore malformed row
    }
  }
  return players;
}

export function sqliteResetRankedBots(): RankedServerPlayer[] {
  requireDb().prepare('DELETE FROM ranked_bots').run();
  return [];
}

export function sqliteGetOnlineAuctionState(): OnlineAuctionState {
  const d = requireDb();
  const row = d
    .prepare('SELECT payload_json FROM online_auctions WHERE id = ?')
    .get('global') as { payload_json: string } | undefined;
  if (row) {
    try {
      return JSON.parse(row.payload_json) as OnlineAuctionState;
    } catch {
      // regenerate
    }
  }
  const initial = generateOnlineAuctionRound(1, Date.now());
  sqliteSaveOnlineAuctionState(initial);
  return initial;
}

export function sqliteSaveOnlineAuctionState(state: OnlineAuctionState): void {
  const d = requireDb();
  const now = Date.now();
  const exists = d.prepare('SELECT id FROM online_auctions WHERE id = ?').get('global');
  if (exists) {
    d.prepare('UPDATE online_auctions SET payload_json = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(state),
      now,
      'global'
    );
  } else {
    d.prepare('INSERT INTO online_auctions (id, payload_json, updated_at) VALUES (?, ?, ?)').run(
      'global',
      JSON.stringify(state),
      now
    );
  }
}

// =========================================================================
// AUTHORITATIVE LEAGUE RACES, COMMAND LOG & RESULTS (SQLite fallback)
// =========================================================================

interface RawLeagueRaceRow {
  id: string;
  league_id: string;
  season_number: number;
  round_number: number;
  circuit_id: string;
  discipline: string;
  timezone: string;
  lobby_opens_at_utc: number;
  scheduled_start_at_utc: number;
  actual_started_at_utc: number | null;
  finished_at_utc: number | null;
  status: string;
  cancel_reason: string | null;
  rng_seed: string;
  sim_version: number;
  total_laps: number;
  tick_rate_hz: number;
  last_tick: number;
  sim_elapsed_ms: number;
  entrants_json: string;
  settled: number;
  updated_at: number;
}

function mapRawLeagueRace(row: RawLeagueRaceRow): LeagueRaceRecord {
  let entrants: LeagueRaceRecord['entrants'] = [];
  try {
    entrants = JSON.parse(row.entrants_json) as LeagueRaceRecord['entrants'];
  } catch {
    entrants = [];
  }
  return {
    id: row.id,
    league_id: row.league_id,
    season_number: row.season_number,
    round_number: row.round_number,
    circuit_id: row.circuit_id,
    discipline: row.discipline as LeagueRaceRecord['discipline'],
    timezone: row.timezone,
    lobby_opens_at_utc: row.lobby_opens_at_utc,
    scheduled_start_at_utc: row.scheduled_start_at_utc,
    actual_started_at_utc: row.actual_started_at_utc ?? null,
    finished_at_utc: row.finished_at_utc ?? null,
    status: row.status as LeagueRaceStatus,
    cancel_reason: (row.cancel_reason ?? null) as LeagueRaceRecord['cancel_reason'],
    rng_seed: row.rng_seed,
    sim_version: row.sim_version,
    total_laps: row.total_laps,
    tick_rate_hz: row.tick_rate_hz,
    last_tick: row.last_tick,
    sim_elapsed_ms: row.sim_elapsed_ms,
    entrants: Array.isArray(entrants) ? entrants : [],
    settled: Boolean(row.settled),
    updated_at: row.updated_at,
  };
}

export function sqliteUpsertLeagueRaceIfAbsent(rec: LeagueRaceRecord): boolean {
  const res = requireDb()
    .prepare(
      `INSERT OR IGNORE INTO league_races (
        id, league_id, season_number, round_number, circuit_id, discipline, timezone,
        lobby_opens_at_utc, scheduled_start_at_utc, actual_started_at_utc, finished_at_utc,
        status, cancel_reason, rng_seed, sim_version, total_laps, tick_rate_hz,
        last_tick, sim_elapsed_ms, entrants_json, settled, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      rec.id,
      rec.league_id,
      rec.season_number,
      rec.round_number,
      rec.circuit_id,
      rec.discipline,
      rec.timezone,
      rec.lobby_opens_at_utc,
      rec.scheduled_start_at_utc,
      rec.actual_started_at_utc,
      rec.finished_at_utc,
      rec.status,
      rec.cancel_reason,
      rec.rng_seed,
      rec.sim_version,
      rec.total_laps,
      rec.tick_rate_hz,
      rec.last_tick,
      rec.sim_elapsed_ms,
      JSON.stringify(rec.entrants),
      rec.settled ? 1 : 0,
      rec.updated_at
    );
  return Number(res.changes) > 0;
}

export function sqliteGetLeagueRaceById(raceId: string): LeagueRaceRecord | null {
  const row = requireDb()
    .prepare('SELECT * FROM league_races WHERE id = ?')
    .get(raceId) as RawLeagueRaceRow | undefined;
  return row ? mapRawLeagueRace(row) : null;
}

export function sqliteGetActiveLeagueRaceForLeague(leagueId: string): LeagueRaceRecord | null {
  const row = requireDb()
    .prepare(
      `SELECT * FROM league_races
       WHERE league_id = ? AND status IN ('scheduled', 'lobby', 'running')
       ORDER BY scheduled_start_at_utc ASC
       LIMIT 1`
    )
    .get(leagueId) as RawLeagueRaceRow | undefined;
  return row ? mapRawLeagueRace(row) : null;
}

export function sqliteListLeagueRacesByStatus(statuses: LeagueRaceStatus[]): LeagueRaceRecord[] {
  if (statuses.length === 0) return [];
  const placeholders = statuses.map(() => '?').join(', ');
  const rows = requireDb()
    .prepare(`SELECT * FROM league_races WHERE status IN (${placeholders}) ORDER BY scheduled_start_at_utc ASC`)
    .all(...statuses) as unknown as RawLeagueRaceRow[];
  return rows.map(mapRawLeagueRace);
}

export function sqliteListLeagueRacesForLeague(leagueId: string, limit = 20): LeagueRaceRecord[] {
  const rows = requireDb()
    .prepare(
      `SELECT * FROM league_races WHERE league_id = ? ORDER BY scheduled_start_at_utc DESC LIMIT ?`
    )
    .all(leagueId, Math.max(1, Math.min(100, limit))) as unknown as RawLeagueRaceRow[];
  return rows.map(mapRawLeagueRace);
}

export function sqliteTransitionLeagueRaceStatus(params: {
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
}): LeagueRaceRecord | null {
  const d = requireDb();
  const placeholders = params.expectedStatuses.map(() => '?').join(', ');
  const sets: string[] = ['status = ?', 'updated_at = ?'];
  const values: (string | number | null)[] = [params.nextStatus, Date.now()];
  const p = params.patch ?? {};
  if (p.actual_started_at_utc !== undefined) {
    sets.push('actual_started_at_utc = ?');
    values.push(p.actual_started_at_utc);
  }
  if (p.finished_at_utc !== undefined) {
    sets.push('finished_at_utc = ?');
    values.push(p.finished_at_utc);
  }
  if (p.cancel_reason !== undefined) {
    sets.push('cancel_reason = ?');
    values.push(p.cancel_reason);
  }
  if (p.rng_seed !== undefined) {
    sets.push('rng_seed = ?');
    values.push(p.rng_seed);
  }
  if (p.entrants !== undefined) {
    sets.push('entrants_json = ?');
    values.push(JSON.stringify(p.entrants));
  }
  if (p.last_tick !== undefined) {
    sets.push('last_tick = ?');
    values.push(p.last_tick);
  }
  if (p.sim_elapsed_ms !== undefined) {
    sets.push('sim_elapsed_ms = ?');
    values.push(p.sim_elapsed_ms);
  }
  if (p.settled !== undefined) {
    sets.push('settled = ?');
    values.push(p.settled ? 1 : 0);
  }
  values.push(params.raceId, ...params.expectedStatuses);
  const res = d
    .prepare(
      `UPDATE league_races SET ${sets.join(', ')} WHERE id = ? AND status IN (${placeholders})`
    )
    .run(...values);
  if (Number(res.changes) === 0) return null;
  return sqliteGetLeagueRaceById(params.raceId);
}

export function sqliteUpdateLeagueRaceCheckpoint(
  raceId: string,
  lastTick: number,
  simElapsedMs: number
): void {
  requireDb()
    .prepare(
      `UPDATE league_races SET last_tick = ?, sim_elapsed_ms = ?, updated_at = ? WHERE id = ? AND status = 'running'`
    )
    .run(lastTick, simElapsedMs, Date.now(), raceId);
}

export function sqliteAppendRaceCommand(cmd: Omit<LeagueRaceCommandRecord, 'seq'>): {
  command: LeagueRaceCommandRecord;
  inserted: boolean;
} {
  const d = requireDb();
  const existing = d
    .prepare(
      `SELECT id, race_id, user_id, seq, tick, kind, payload_json, accepted_at_utc
       FROM league_race_commands WHERE race_id = ? AND user_id = ? AND id = ?`
    )
    .get(cmd.race_id, cmd.user_id, cmd.id) as
    | {
        id: string;
        race_id: string;
        user_id: string;
        seq: number;
        tick: number;
        kind: string;
        payload_json: string;
        accepted_at_utc: number;
      }
    | undefined;
  if (existing) {
    return {
      inserted: false,
      command: {
        id: existing.id,
        race_id: existing.race_id,
        user_id: existing.user_id,
        seq: existing.seq,
        tick: existing.tick,
        kind: existing.kind as LeagueRaceCommandRecord['kind'],
        payload: JSON.parse(existing.payload_json) as LeagueRaceCommandRecord['payload'],
        accepted_at_utc: existing.accepted_at_utc,
      },
    };
  }
  const seqRow = d
    .prepare('SELECT COALESCE(MAX(seq), 0) + 1 as next_seq FROM league_race_commands WHERE race_id = ?')
    .get(cmd.race_id) as { next_seq: number };
  const seq = Number(seqRow.next_seq ?? 1);
  d.prepare(
    `INSERT INTO league_race_commands (id, race_id, user_id, seq, tick, kind, payload_json, accepted_at_utc)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    cmd.id,
    cmd.race_id,
    cmd.user_id,
    seq,
    cmd.tick,
    cmd.kind,
    JSON.stringify(cmd.payload),
    cmd.accepted_at_utc
  );
  return { inserted: true, command: { ...cmd, seq } };
}

export function sqliteListRaceCommands(raceId: string): LeagueRaceCommandRecord[] {
  const rows = requireDb()
    .prepare(
      `SELECT id, race_id, user_id, seq, tick, kind, payload_json, accepted_at_utc
       FROM league_race_commands WHERE race_id = ? ORDER BY seq ASC`
    )
    .all(raceId) as {
    id: string;
    race_id: string;
    user_id: string;
    seq: number;
    tick: number;
    kind: string;
    payload_json: string;
    accepted_at_utc: number;
  }[];
  return rows.map((r) => ({
    id: r.id,
    race_id: r.race_id,
    user_id: r.user_id,
    seq: r.seq,
    tick: r.tick,
    kind: r.kind as LeagueRaceCommandRecord['kind'],
    payload: JSON.parse(r.payload_json) as LeagueRaceCommandRecord['payload'],
    accepted_at_utc: r.accepted_at_utc,
  }));
}

export function sqliteInsertRaceResultOnce(result: LeagueRaceResult): boolean {
  const res = requireDb()
    .prepare(
      `INSERT OR IGNORE INTO league_race_results (
        race_id, league_id, season_number, round_number, circuit_id,
        finished_at_utc, sim_version, rng_seed, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      result.raceId,
      result.leagueId,
      result.seasonNumber,
      result.roundNumber,
      result.circuitId,
      result.finishedAtUtc,
      result.simVersion,
      result.rngSeed,
      JSON.stringify(result)
    );
  return Number(res.changes) > 0;
}

export function sqliteGetRaceResult(raceId: string): LeagueRaceResult | null {
  const row = requireDb()
    .prepare('SELECT payload_json FROM league_race_results WHERE race_id = ?')
    .get(raceId) as { payload_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as LeagueRaceResult;
  } catch {
    return null;
  }
}

export function sqliteListRecentRaceResults(leagueId: string, limit = 10): LeagueRaceResult[] {
  const rows = requireDb()
    .prepare(
      `SELECT payload_json FROM league_race_results WHERE league_id = ? ORDER BY finished_at_utc DESC LIMIT ?`
    )
    .all(leagueId, Math.max(1, Math.min(50, limit))) as { payload_json: string }[];
  const out: LeagueRaceResult[] = [];
  for (const r of rows) {
    try {
      out.push(JSON.parse(r.payload_json) as LeagueRaceResult);
    } catch {
      // ignore
    }
  }
  return out;
}

export function sqliteDeleteNonRunningRacesForLeague(leagueId: string): void {
  requireDb()
    .prepare(
      `UPDATE league_races
       SET status = 'cancelled', cancel_reason = 'league_deleted', updated_at = ?
       WHERE league_id = ? AND status IN ('scheduled', 'lobby')`
    )
    .run(Date.now(), leagueId);
}

