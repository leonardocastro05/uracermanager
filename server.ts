import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { createServer as createViteServer } from 'vite';
import { getDisciplineCircuits } from './src/data/gameData';
import {
  computeFairnessScore,
  computeOnlineLevelProgress,
  generateOnlineMarketPool,
  getOnlineHqUpgradeCostM,
  getWeeklyRankedPrizeM,
  MONEY_PACKS,
  ONLINE_SPONSORS,
  TRACK_SKINS,
} from './src/data/onlineData';
import type {
  DisciplineId,
  OnlineHQModuleId,
  OnlineLeague,
  OnlineRankedTier,
  StoryState,
} from './src/types';
import {
  createUserWithSave,
  connectDatabase,
  DEFAULT_ONLINE_LIVERY,
  deleteSessionByHash,
  findUserBySessionHash,
  getPublicLeagueById,
  getUserById,
  getUserByUsernameKey,
  getUserSave,
  hasAnyAdmin,
  insertSession,
  listPublicLeaguesForUser,
  listRankedBoardForUser,
  promoteUserToAdmin,
  resetRankedBots,
  savePublicLeague,
  saveUserGameState,
  saveUserOnlineProfile,
  toPublicAccount,
  updateUserOnlineStats,
  upsertEnvAdminUser,
  withTransaction,
  type DbUserRow,
} from './server/db';
import {
  createSessionToken,
  encryptSensitiveField,
  getClientIp,
  hashPassword,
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
  verifyPassword,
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

function getEnvAdminConfig(): { username: string; usernameKey: string; passcode: string } | null {
  const rawUser = process.env.ADMIN_USERNAME?.trim() ?? '';
  const rawPass = process.env.ADMIN_PASSCODE ?? '';
  if (!rawPass || rawPass.length < 8) return null;
  return {
    username: rawUser,
    usernameKey: rawUser ? normalizeUserKey(rawUser) : '',
    passcode: rawPass,
  };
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

async function buildAuthPayload(user: DbUserRow) {
  const save = await getUserSave(user.id);
  const canAccessOnline = Boolean(user.is_admin);
  return {
    account: toPublicAccount(user),
    story: save.story,
    onlineProfile: save.onlineProfile,
    onlineLivery: save.onlineLivery,
    leagues: canAccessOnline ? await listPublicLeaguesForUser(user.id) : [],
    rankedPlayers: canAccessOnline ? await listRankedBoardForUser(user.id) : [],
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
  const [, viteDevServer] = await Promise.all([
    connectDatabase(),
    useProdStatic
      ? Promise.resolve(null)
      : createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
        }),
  ]);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeadersMiddleware);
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
  // HEALTH
  // -------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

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
      const envAdminCfg = getEnvAdminConfig();
      if (envAdminCfg?.usernameKey && usernameKey === envAdminCfg.usernameKey) {
        res.status(409).json({ error: 'Ese nombre de usuario está reservado.' });
        return;
      }
      if (await getUserByUsernameKey(usernameKey)) {
        res.status(409).json({ error: 'Ese nombre de usuario ya está registrado.' });
        return;
      }

      const { saltHex, hashHex } = hashPassword(pCheck.value);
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

      const envAdminCfg = getEnvAdminConfig();
      if (envAdminCfg?.usernameKey && usernameKey === envAdminCfg.usernameKey) {
        if (!timingSafeSecretMatch(passwordRaw, envAdminCfg.passcode)) {
          authFailLimiter.hit(failKey);
          res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
          return;
        }

        const { saltHex, hashHex } = hashPassword(passwordRaw);
        const adminUser = await upsertEnvAdminUser({
          username: envAdminCfg.username,
          usernameKey: envAdminCfg.usernameKey,
          passwordSalt: saltHex,
          passwordHash: hashHex,
        });
        authFailLimiter.reset(failKey);
        const { token, tokenHash } = createSessionToken();
        await insertSession(tokenHash, adminUser.id);
        const authPayload = await buildAuthPayload(adminUser);
        res.json({
          token,
          ...authPayload,
        });
        return;
      }

      const user = await getUserByUsernameKey(usernameKey);
      const valid = user
        ? verifyPassword(passwordRaw, user.password_salt, user.password_hash)
        : false;

      if (!user || !valid) {
        authFailLimiter.hit(failKey);
        res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
        return;
      }

      authFailLimiter.reset(failKey);
      const { token, tokenHash } = createSessionToken();
      await insertSession(tokenHash, user.id);

      const authPayload = await buildAuthPayload(user);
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
      !verifyPassword(currentPassword, freshUser.password_salt, freshUser.password_hash)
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
            ? sanitizeStoryState(bodyStory, user.team_name)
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
      const nextTeamName = cleanStory?.teamName
        ? sanitizePlainText(cleanStory.teamName, 40) || user.team_name
        : user.team_name;

      const updatedUser = await saveUserGameState({
        userId: user.id,
        teamName: nextTeamName,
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
  // ONLINE AUTHORITATIVE ENDPOINTS (LOCKED TO ADMIN ACCOUNT WHILE IN DEV)
  // -------------------------------------------------------------------------
  function requireOnlineUnlocked(user: DbUserRow, res: Response): boolean {
    if (!user.is_admin) {
      res.status(403).json({
        error: 'Modo Online bloqueado temporalmente en desarrollo. Solo disponible para Admin.',
      });
      return false;
    }
    return true;
  }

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

  app.post('/api/online/hq/upgrade', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const moduleId = req.body?.moduleId as OnlineHQModuleId;
    const save = await getUserSave(user.id);
    const mod = save.onlineProfile.hqModules.find((m) => m.id === moduleId);
    if (!mod) {
      res.status(400).json({ error: 'Módulo de HQ Online no válido.' });
      return;
    }

    const onlineLevel = computeOnlineLevelProgress(save.onlineProfile.onlineXp).level;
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
    res.json({ leagues: await listPublicLeaguesForUser(user.id) });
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
      'Liga abierta multijugador creada para competir con amigos y comunidad.';
    const cleanCountry = sanitizePlainText(req.body?.country, 32) || 'España';
    const rawTime = typeof req.body?.scheduleTime === 'string' ? req.body.scheduleTime.trim() : '21:00';
    const cleanSchedule = /^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime) ? rawTime : '21:00';
    const disc: DisciplineId = VALID_DISCIPLINES.has(req.body?.discipline)
      ? req.body.discipline
      : 'monoplazas';
    const safeLogo = validateSafeLogoUrl(req.body?.logoUrl);

    const save = await getUserSave(user.id);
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
    const circuits = getDisciplineCircuits(disc);

    const newLeague: OnlineLeague = {
      id: newId,
      name: cleanName,
      description: cleanDesc,
      country: cleanCountry,
      scheduleTime: cleanSchedule,
      discipline: disc,
      logoUrl: safeLogo,
      creatorName: user.username,
      inviteCode: code,
      isPublic: true,
      roundNumber: 1,
      totalRounds: circuits.length,
      nextCircuitId: circuits[0]?.id ?? 'espana',
      members: [
        {
          id: user.id,
          managerName: user.username,
          teamName: user.team_name || 'Scuderia Apex',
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
      joinedLeagueIds: Array.from(new Set([...save.onlineProfile.joinedLeagueIds, newId])),
    };

    await withTransaction(async (session) => {
      await savePublicLeague(newLeague, user.id, session);
      await saveUserOnlineProfile(user.id, nextProfile, session);
    });

    res.status(201).json({
      onlineProfile: nextProfile,
      leagues: await listPublicLeaguesForUser(user.id),
      createdLeague: newLeague,
      feeM,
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
    const updatedLeague: OnlineLeague = alreadyIn
      ? league
      : {
          ...league,
          members: [
            ...league.members,
            {
              id: user.id,
              managerName: user.username,
              teamName: user.team_name || 'Scuderia Apex',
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

    const nextProfile = {
      ...save.onlineProfile,
      activeLeagueId: league.id,
      joinedLeagueIds: save.onlineProfile.joinedLeagueIds.includes(league.id)
        ? save.onlineProfile.joinedLeagueIds
        : [...save.onlineProfile.joinedLeagueIds, league.id],
    };

    await withTransaction(async (session) => {
      if (!alreadyIn) await savePublicLeague(updatedLeague, null, session);
      await saveUserOnlineProfile(user.id, nextProfile, session);
    });

    res.json({
      onlineProfile: nextProfile,
      leagues: await listPublicLeaguesForUser(user.id),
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

  app.post('/api/online/leagues/:id/race', requireAuth, asyncRoute(async (req: AuthedRequest, res) => {
    const user = (await getUserById(req.authUser!.id))!;
    if (!requireOnlineUnlocked(user, res)) return;

    const leagueId = sanitizePlainText(req.params.id, 64);
    const league = await getPublicLeagueById(leagueId);
    if (!league) {
      res.status(404).json({ error: 'Liga no encontrada.' });
      return;
    }
    if (!league.members.some((m) => m.id === user.id)) {
      res.status(403).json({ error: 'Debes unirte a esta liga antes de puntuar en sus carreras.' });
      return;
    }

    const clampPos = (v: unknown, def: number) => {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n)) return def;
      return Math.max(1, Math.min(20, n));
    };
    const p1Pos = clampPos(req.body?.p1Pos, 10);
    const p2Pos = clampPos(req.body?.p2Pos, 14);
    const raceClassification = Array.isArray(req.body?.raceClassification)
      ? (req.body.raceClassification as { teamName?: string; position?: number }[])
      : [];

    const save = await getUserSave(user.id);
    const bestPos = Math.min(p1Pos, p2Pos);
    const ptsEarned = (PTS_TABLE[p1Pos] ?? 0) + (PTS_TABLE[p2Pos] ?? 0);
    const wonRace = bestPos === 1;
    const podiumCount = (p1Pos <= 3 ? 1 : 0) + (p2Pos <= 3 ? 1 : 0);

    const activeSp = ONLINE_SPONSORS.find((s) => s.id === save.onlineProfile.activeSponsorId);
    const sponsorMet = activeSp ? bestPos <= activeSp.targetPos : false;
    const coinsEarned = sponsorMet && activeSp ? activeSp.rewardCoins : 0;
    const sponsorMoneyM = sponsorMet && activeSp ? activeSp.rewardMoneyM : 0;
    const racePrizeM = Number(Math.max(0.5, (21 - bestPos) * 0.22).toFixed(2));
    const totalPrizeM = Number((racePrizeM + sponsorMoneyM).toFixed(2));

    const xpEarned = Math.round(68 + (21 - bestPos) * 7 + (wonRace ? 45 : 0));
    const newTotalXp = save.onlineProfile.onlineXp + xpEarned;
    const levelState = computeOnlineLevelProgress(newTotalXp);

    const leagueCircuitIds = getDisciplineCircuits(league.discipline).map((c) => c.id);
    const nextRound = league.roundNumber >= league.totalRounds ? 1 : league.roundNumber + 1;
    const nextCircuitId = leagueCircuitIds[league.roundNumber % leagueCircuitIds.length] ?? 'espana';

    const updatedMembers = league.members
      .map((m, idx) => {
        if (m.id === user.id) {
          return {
            ...m,
            points: m.points + ptsEarned,
            wins: m.wins + (wonRace ? 1 : 0),
            podiums: m.podiums + podiumCount,
            fastestLaps: m.fastestLaps + (bestPos <= 2 ? 1 : 0),
            racesCompleted: m.racesCompleted + 1,
          };
        }
        const rivalMatch = raceClassification.find((rc) => rc?.teamName === m.teamName);
        const rivalPos = clampPos(rivalMatch?.position, Math.min(18, 3 + idx * 2));
        const rPts = PTS_TABLE[rivalPos] ?? 2;
        return {
          ...m,
          points: m.points + rPts,
          wins: m.wins + (rivalPos === 1 ? 1 : 0),
          podiums: m.podiums + (rivalPos <= 3 ? 1 : 0),
          racesCompleted: m.racesCompleted + 1,
        };
      })
      .sort((a, b) => b.points - a.points || b.wins - a.wins);

    const updatedLeague: OnlineLeague = {
      ...league,
      roundNumber: nextRound,
      nextCircuitId,
      members: updatedMembers,
    };

    const nextProfile = {
      ...save.onlineProfile,
      onlineXp: newTotalXp,
      onlineLevel: levelState.level,
      coins: save.onlineProfile.coins + coinsEarned,
      onlineBudgetM: Number((save.onlineProfile.onlineBudgetM + totalPrizeM).toFixed(2)),
      onlineFama: Math.min(200, save.onlineProfile.onlineFama + (wonRace ? 4 : 1)),
      weeklyWins: save.onlineProfile.weeklyWins + (wonRace ? 1 : 0),
      weeklyPoints: save.onlineProfile.weeklyPoints + ptsEarned,
      weeklyRaces: save.onlineProfile.weeklyRaces + 1,
      sponsorProgressRaces: save.onlineProfile.sponsorProgressRaces + 1,
    };

    const nextAccountXp = user.xp + 28;
    const nextAccountLevel = Math.floor(nextAccountXp / 100) + 1;

    await withTransaction(async (session) => {
      await savePublicLeague(updatedLeague, null, session);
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

    const updatedUser = (await getUserById(user.id))!;
    res.json({
      account: toPublicAccount(updatedUser),
      onlineProfile: nextProfile,
      leagues: await listPublicLeaguesForUser(user.id),
      rankedPlayers: await listRankedBoardForUser(user.id),
      reward: {
        xpEarned,
        newOnlineLevel: levelState.level,
        coinsEarned,
        prizeM: totalPrizeM,
      },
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
        teamName: user.team_name || 'Scuderia Apex',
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
    app.use(viteDevServer.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});
