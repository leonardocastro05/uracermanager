import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  generateInitialRankedPlayers,
  generateOnlineAuctionRound,
  hydrateOnlineProfile,
  INITIAL_ONLINE_CAR_STATS,
  INITIAL_PUBLIC_LEAGUES,
} from '../src/data/onlineData';
import type {
  CarLivery,
  CommunityRaceRoom,
  OnlineAuctionState,
  OnlineLeague,
  OnlineProfileState,
  RankedServerPlayer,
  RecentSignupEvent,
  StoryState,
} from '../src/types';
import type { DbUserRow } from './db';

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
  `);

  const userCols = sqliteDb.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  if (!userCols.some((c) => c.name === 'custom_story_unlocked')) {
    sqliteDb.exec('ALTER TABLE users ADD COLUMN custom_story_unlocked INTEGER NOT NULL DEFAULT 0');
  }

  const leagueCount = sqliteDb
    .prepare('SELECT COUNT(*) as cnt FROM public_leagues')
    .get() as { cnt: number };
  if (leagueCount.cnt === 0) {
    const insertLeague = sqliteDb.prepare(`
      INSERT INTO public_leagues (id, creator_user_id, name, country, schedule_time, discipline, payload_json, created_at, updated_at)
      VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = Date.now();
    for (const lg of INITIAL_PUBLIC_LEAGUES) {
      insertLeague.run(
        lg.id,
        lg.name,
        lg.country,
        lg.scheduleTime,
        lg.discipline,
        JSON.stringify(lg),
        now,
        now
      );
    }
  }

  const botCount = sqliteDb
    .prepare('SELECT COUNT(*) as cnt FROM ranked_bots')
    .get() as { cnt: number };
  if (botCount.cnt === 0) {
    const insertBot = sqliteDb.prepare(
      'INSERT INTO ranked_bots (id, tier, payload_json) VALUES (?, ?, ?)'
    );
    for (const bot of generateInitialRankedPlayers()) {
      insertBot.run(bot.id, bot.tier, JSON.stringify(bot));
    }
  }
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
  const botRows = d.prepare('SELECT payload_json FROM ranked_bots').all() as {
    payload_json: string;
  }[];
  const players: RankedServerPlayer[] = [];
  for (const r of botRows) {
    try {
      players.push(JSON.parse(r.payload_json) as RankedServerPlayer);
    } catch {
      // ignore
    }
  }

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
      // ignore
    }
  }
  return players;
}

export function sqliteResetRankedBots(): RankedServerPlayer[] {
  const d = requireDb();
  const fresh = generateInitialRankedPlayers();
  d.exec('BEGIN');
  try {
    d.prepare('DELETE FROM ranked_bots').run();
    const stmt = d.prepare('INSERT INTO ranked_bots (id, tier, payload_json) VALUES (?, ?, ?)');
    for (const bot of fresh) {
      stmt.run(bot.id, bot.tier, JSON.stringify(bot));
    }
    d.exec('COMMIT');
  } catch (err) {
    d.exec('ROLLBACK');
    throw err;
  }
  return fresh;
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
