import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  generateInitialRankedPlayers,
  generateOnlineMarketPool,
  INITIAL_ONLINE_HQ_MODULES,
  INITIAL_PUBLIC_LEAGUES,
  ONLINE_SPONSORS,
} from '../src/data/onlineData';
import type {
  AccountState,
  CarLivery,
  OnlineLeague,
  OnlineProfileState,
  RankedServerPlayer,
  StoryState,
} from '../src/types';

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
  password_salt: string;
  password_hash: string;
  created_at: number;
  updated_at: number;
}

export interface DbGameSaveRow {
  user_id: string;
  story_json: string | null;
  online_profile_json: string;
  online_livery_json: string;
  updated_at: number;
}

export const DEFAULT_ONLINE_LIVERY: CarLivery = {
  primaryColor: '#dc2626',
  secondaryColor: '#12141c',
  accentColor: '#fbbf24',
  number: '11',
  finish: 'brillo',
};

export function createInitialOnlineProfile(now = Date.now()): OnlineProfileState {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const starterPool = generateOnlineMarketPool(1, 12);
  return {
    onlineLevel: 1,
    onlineXp: 0,
    coins: 4,
    onlineBudgetM: 8.5,
    onlineFama: 25,
    leaguesCreatedCount: 0,
    activeLeagueId: null,
    joinedLeagueIds: [],
    ownedTrackSkins: ['default'],
    equippedTrackSkin: 'default',
    hqModules: INITIAL_ONLINE_HQ_MODULES.map((m) => ({ ...m })),
    drivers: starterPool.slice(0, 2),
    marketPool: starterPool.slice(2),
    activeSponsorId: ONLINE_SPONSORS[0].id,
    sponsorProgressRaces: 0,
    rankedTier: 'Learner',
    weeklyWins: 0,
    weeklyPoints: 0,
    weeklyRaces: 0,
    lastCycleClaimAt: now,
    cycleDurationDays: 7,
    rankedCycleEndsAt: now + sevenDaysMs,
  };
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
    const dbCandidate = path.join(resolved, 'ms_manager.db');
    if (fs.existsSync(dbCandidate)) {
      fs.accessSync(dbCandidate, fs.constants.R_OK | fs.constants.W_OK);
    }
    const keysCandidate = path.join(resolved, '.server_keys.json');
    if (fs.existsSync(keysCandidate)) {
      fs.accessSync(keysCandidate, fs.constants.R_OK | fs.constants.W_OK);
    }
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

  for (const candidate of candidates) {
    if (isWritableExternalDir(candidate)) {
      return path.resolve(candidate);
    }
  }

  throw new Error('Unable to initialize a writable external data directory.');
}

export const DATA_DIR = resolveExternalDataDir();
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}
try {
  fs.chmodSync(DATA_DIR, 0o700);
} catch {
  // ignore on filesystems without chmod support
}

const DB_PATH = path.join(DATA_DIR, 'ms_manager.db');
export const db = new DatabaseSync(DB_PATH);

try {
  if (fs.existsSync(DB_PATH)) {
    fs.chmodSync(DB_PATH, 0o600);
  }
} catch {
  // ignore
}

db.exec(`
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
`);

const userColumns = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
if (!userColumns.some((col) => col.name === 'is_admin')) {
  db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0');
}

function seedInitialSharedWorld(): void {
  const leagueCount = db.prepare('SELECT COUNT(*) as cnt FROM public_leagues').get() as { cnt: number };
  if (leagueCount.cnt === 0) {
    const insertLeague = db.prepare(`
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

  const botCount = db.prepare('SELECT COUNT(*) as cnt FROM ranked_bots').get() as { cnt: number };
  if (botCount.cnt === 0) {
    const insertBot = db.prepare(`
      INSERT INTO ranked_bots (id, tier, payload_json)
      VALUES (?, ?, ?)
    `);
    for (const bot of generateInitialRankedPlayers()) {
      insertBot.run(bot.id, bot.tier, JSON.stringify(bot));
    }
  }
}

seedInitialSharedWorld();

export function toPublicAccount(user: DbUserRow): AccountState {
  return {
    username: user.username,
    teamName: user.team_name,
    xp: user.xp,
    level: user.level,
    onlineWins: user.online_wins,
    onlineRaces: user.online_races,
    isAdmin: Boolean(user.is_admin),
  };
}

export function getUserByUsernameKey(usernameKey: string): DbUserRow | null {
  const row = db
    .prepare(
      `SELECT id, username, username_key, team_name, xp, level, online_wins, online_races, is_admin,
              password_salt, password_hash, created_at, updated_at
       FROM users WHERE username_key = ?`
    )
    .get(usernameKey) as DbUserRow | undefined;
  return row ?? null;
}

export function getUserById(userId: string): DbUserRow | null {
  const row = db
    .prepare(
      `SELECT id, username, username_key, team_name, xp, level, online_wins, online_races, is_admin,
              password_salt, password_hash, created_at, updated_at
       FROM users WHERE id = ?`
    )
    .get(userId) as DbUserRow | undefined;
  return row ?? null;
}

export function hasAnyAdmin(): boolean {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users WHERE is_admin = 1').get() as {
    cnt: number;
  };
  return row.cnt > 0;
}

export function promoteUserToAdmin(userId: string): DbUserRow {
  const now = Date.now();
  db.prepare(
    `UPDATE users
     SET is_admin = 1,
         level = CASE WHEN level < 15 THEN 15 ELSE level END,
         xp = CASE WHEN xp < 1400 THEN 1400 ELSE xp END,
         updated_at = ?
     WHERE id = ?`
  ).run(now, userId);
  return getUserById(userId)!;
}

export function createUserWithSave(params: {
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
  const now = Date.now();
  const id = `usr_${crypto.randomUUID()}`;
  const initialOnline = createInitialOnlineProfile(now);
  const isAdminFlag = params.isAdmin ? 1 : 0;
  const startLevel = params.initialLevel ?? (params.isAdmin ? 15 : 1);
  const startXp = params.initialXp ?? (params.isAdmin ? 1400 : 0);

  db.exec('BEGIN');
  try {
    db.prepare(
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

    db.prepare(
      `INSERT INTO game_saves (user_id, story_json, online_profile_json, online_livery_json, updated_at)
       VALUES (?, NULL, ?, ?, ?)`
    ).run(
      id,
      JSON.stringify(initialOnline),
      JSON.stringify(DEFAULT_ONLINE_LIVERY),
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getUserById(id)!;
}

export function upsertEnvAdminUser(params: {
  username: string;
  usernameKey: string;
  passwordSalt: string;
  passwordHash: string;
}): DbUserRow {
  const existing = getUserByUsernameKey(params.usernameKey);
  if (!existing) {
    return createUserWithSave({
      username: params.username,
      usernameKey: params.usernameKey,
      teamName: 'uRacer Factory Team',
      emailEnc: null,
      passwordSalt: params.passwordSalt,
      passwordHash: params.passwordHash,
      isAdmin: true,
      initialLevel: 15,
      initialXp: 1400,
    });
  }

  const now = Date.now();
  db.prepare(
    `UPDATE users
     SET is_admin = 1,
         password_salt = ?,
         password_hash = ?,
         level = CASE WHEN level < 15 THEN 15 ELSE level END,
         xp = CASE WHEN xp < 1400 THEN 1400 ELSE xp END,
         updated_at = ?
     WHERE id = ?`
  ).run(params.passwordSalt, params.passwordHash, now, existing.id);

  return getUserById(existing.id)!;
}

export function insertSession(tokenHash: string, userId: string, ttlMs = 24 * 60 * 60 * 1000): void {
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, now + ttlMs, now);
}

export function findUserBySessionHash(tokenHash: string): DbUserRow | null {
  const now = Date.now();
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.username_key, u.team_name, u.xp, u.level, u.online_wins, u.online_races, u.is_admin,
              u.password_salt, u.password_hash, u.created_at, u.updated_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .get(tokenHash, now) as DbUserRow | undefined;
  return row ?? null;
}

export function deleteSessionByHash(tokenHash: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function getUserSave(userId: string): {
  story: StoryState | null;
  onlineProfile: OnlineProfileState;
  onlineLivery: CarLivery;
} {
  const row = db
    .prepare(
      'SELECT user_id, story_json, online_profile_json, online_livery_json, updated_at FROM game_saves WHERE user_id = ?'
    )
    .get(userId) as DbGameSaveRow | undefined;

  if (!row) {
    const onlineProfile = createInitialOnlineProfile();
    db.prepare(
      'INSERT INTO game_saves (user_id, story_json, online_profile_json, online_livery_json, updated_at) VALUES (?, NULL, ?, ?, ?)'
    ).run(userId, JSON.stringify(onlineProfile), JSON.stringify(DEFAULT_ONLINE_LIVERY), Date.now());
    return { story: null, onlineProfile, onlineLivery: { ...DEFAULT_ONLINE_LIVERY } };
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
    onlineProfile = JSON.parse(row.online_profile_json) as OnlineProfileState;
  } catch {
    onlineProfile = createInitialOnlineProfile();
  }

  let onlineLivery: CarLivery;
  try {
    onlineLivery = JSON.parse(row.online_livery_json) as CarLivery;
  } catch {
    onlineLivery = { ...DEFAULT_ONLINE_LIVERY };
  }

  return { story, onlineProfile, onlineLivery };
}

export function saveUserOnlineProfile(userId: string, profile: OnlineProfileState): void {
  db.prepare('UPDATE game_saves SET online_profile_json = ?, updated_at = ? WHERE user_id = ?').run(
    JSON.stringify(profile),
    Date.now(),
    userId
  );
}

export function listPublicLeaguesForUser(userId: string | null): OnlineLeague[] {
  const rows = db
    .prepare('SELECT payload_json FROM public_leagues ORDER BY updated_at DESC')
    .all() as { payload_json: string }[];

  const leagues: OnlineLeague[] = [];
  for (const r of rows) {
    try {
      const lg = JSON.parse(r.payload_json) as OnlineLeague;
      const sanitizedMembers = lg.members.map((m) => ({
        ...m,
        isPlayer: userId !== null && m.id === userId,
      }));
      leagues.push({ ...lg, members: sanitizedMembers });
    } catch {
      // ignore corrupted entry
    }
  }
  return leagues;
}

export function getPublicLeagueById(leagueId: string): OnlineLeague | null {
  const row = db
    .prepare('SELECT payload_json FROM public_leagues WHERE id = ?')
    .get(leagueId) as { payload_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as OnlineLeague;
  } catch {
    return null;
  }
}

export function savePublicLeague(league: OnlineLeague, creatorUserId: string | null): void {
  const now = Date.now();
  const exists = db.prepare('SELECT id FROM public_leagues WHERE id = ?').get(league.id);
  const cleanPayload: OnlineLeague = {
    ...league,
    members: league.members.map((m) => ({ ...m, isPlayer: false })),
  };
  if (exists) {
    db.prepare(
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
    db.prepare(
      `INSERT INTO public_leagues (id, creator_user_id, name, country, schedule_time, discipline, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      cleanPayload.id,
      creatorUserId,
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

export function listRankedBoardForUser(userId: string): RankedServerPlayer[] {
  const botRows = db
    .prepare('SELECT payload_json FROM ranked_bots')
    .all() as { payload_json: string }[];

  const players: RankedServerPlayer[] = [];
  for (const r of botRows) {
    try {
      players.push(JSON.parse(r.payload_json) as RankedServerPlayer);
    } catch {
      // ignore
    }
  }

  // Also include other real registered managers (strictly non-PII: username, teamName, tier, stats only)
  const realRows = db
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
        teamName: r.team_name || 'Scuderia Privada',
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

export function resetRankedBots(): RankedServerPlayer[] {
  const fresh = generateInitialRankedPlayers();
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM ranked_bots').run();
    const stmt = db.prepare('INSERT INTO ranked_bots (id, tier, payload_json) VALUES (?, ?, ?)');
    for (const bot of fresh) {
      stmt.run(bot.id, bot.tier, JSON.stringify(bot));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return fresh;
}
