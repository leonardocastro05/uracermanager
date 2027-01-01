import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { PRESET_LEAGUE_LOGOS } from '../src/data/onlineData';
import { DATA_DIR } from './db';

interface PersistedServerKeys {
  sessionSecretHex: string;
  dataEncryptionKeyHex: string;
}

function loadOrCreatePersistedKeys(): PersistedServerKeys {
  const keysPath = path.join(DATA_DIR, '.server_keys.json');
  try {
    if (fs.existsSync(keysPath)) {
      const raw = JSON.parse(fs.readFileSync(keysPath, 'utf8')) as Partial<PersistedServerKeys>;
      if (
        typeof raw.sessionSecretHex === 'string' &&
        /^[0-9a-fA-F]{64}$/.test(raw.sessionSecretHex) &&
        typeof raw.dataEncryptionKeyHex === 'string' &&
        /^[0-9a-fA-F]{64}$/.test(raw.dataEncryptionKeyHex)
      ) {
        try {
          fs.chmodSync(keysPath, 0o600);
        } catch {
          // ignore on filesystems without chmod support
        }
        return {
          sessionSecretHex: raw.sessionSecretHex,
          dataEncryptionKeyHex: raw.dataEncryptionKeyHex,
        };
      }
    }
  } catch {
    // regenerate if corrupt
  }

  const generated: PersistedServerKeys = {
    sessionSecretHex: crypto.randomBytes(32).toString('hex'),
    dataEncryptionKeyHex: crypto.randomBytes(32).toString('hex'),
  };
  try {
    fs.writeFileSync(keysPath, JSON.stringify(generated), { encoding: 'utf8', mode: 0o600 });
    fs.chmodSync(keysPath, 0o600);
  } catch {
    // non-fatal if filesystem is read-only
  }
  return generated;
}

const FALLBACK_KEYS = loadOrCreatePersistedKeys();

const SESSION_SECRET: Buffer = (() => {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 32) {
    return crypto.createHash('sha256').update(fromEnv, 'utf8').digest();
  }
  return Buffer.from(FALLBACK_KEYS.sessionSecretHex, 'hex');
})();

const PII_ENCRYPTION_KEY: Buffer = (() => {
  const hex = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (hex) {
    if (/^[0-9a-fA-F]{64}$/.test(hex)) {
      return Buffer.from(hex, 'hex');
    }
    if (hex.length >= 32) {
      return crypto.createHash('sha256').update(hex, 'utf8').digest();
    }
  }
  return Buffer.from(FALLBACK_KEYS.dataEncryptionKeyHex, 'hex');
})();

const PRESET_LOGO_ALLOWLIST = new Set(PRESET_LEAGUE_LOGOS.map((p) => p.url));

export function normalizeUserKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function sanitizePlainText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function validateUsername(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const clean = sanitizePlainText(value, 28);
  if (clean.length < 3) {
    return { ok: false, error: 'El nombre de usuario necesita al menos 3 caracteres válidos.' };
  }
  if (!/^[\p{L}\p{N}_\-. ]+$/u.test(clean)) {
    return {
      ok: false,
      error: 'El usuario solo puede contener letras, números, espacios, guiones o puntos.',
    };
  }
  return { ok: true, value: clean };
}

export function validateTeamName(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const clean = sanitizePlainText(value, 40);
  if (clean.length < 2) {
    return { ok: false, error: 'El nombre de la escudería necesita al menos 2 caracteres.' };
  }
  return { ok: true, value: clean };
}

export function validatePassword(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== 'string') {
    return { ok: false, error: 'Contraseña inválida.' };
  }
  if (value.length < 8 || value.length > 128) {
    return { ok: false, error: 'La contraseña debe tener entre 8 y 128 caracteres.' };
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return {
      ok: false,
      error: 'La contraseña debe combinar al menos una letra y un número.',
    };
  }
  return { ok: true, value };
}

export function validateOptionalEmail(
  value: unknown
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { ok: true, value: null };
  }
  const clean = String(value).trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
    return { ok: false, error: 'El formato del correo electrónico no es válido.' };
  }
  return { ok: true, value: clean.toLowerCase() };
}

export function validateSafeLogoUrl(url: unknown): string {
  if (typeof url !== 'string') return PRESET_LEAGUE_LOGOS[0].url;
  const trimmed = url.trim();
  if (PRESET_LOGO_ALLOWLIST.has(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/png;base64,[A-Za-z0-9+/=]{16,240000}$/.test(trimmed)) {
    return trimmed;
  }
  return PRESET_LEAGUE_LOGOS[0].url;
}

export function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, SCRYPT_PARAMS, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export function hashPassword(password: string): { saltHex: string; hashHex: string } {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, SCRYPT_PARAMS);
  return {
    saltHex: salt.toString('hex'),
    hashHex: hash.toString('hex'),
  };
}

export async function hashPasswordAsync(
  password: string
): Promise<{ saltHex: string; hashHex: string }> {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return {
    saltHex: salt.toString('hex'),
    hashHex: hash.toString('hex'),
  };
}

export function verifyPassword(password: string, saltHex: string, storedHashHex: string): boolean {
  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(storedHashHex, 'hex');
    if (salt.length !== 16 || expected.length !== 64) return false;
    const derived = crypto.scryptSync(password, salt, 64, SCRYPT_PARAMS);
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function verifyPasswordAsync(
  password: string,
  saltHex: string,
  storedHashHex: string
): Promise<boolean> {
  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(storedHashHex, 'hex');
    if (salt.length !== 16 || expected.length !== 64) return false;
    const derived = await scryptAsync(password, salt, 64);
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function encryptSensitiveField(plaintext: string | null): string | null {
  if (!plaintext) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', PII_ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `gcm:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function createSessionToken(): { token: string; tokenHash: string } {
  const payload = crypto.randomBytes(32).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const token = `${payload}.${sig}`;
  const tokenHash = hashSessionToken(token);
  return { token, tokenHash };
}

export function verifySignedSessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, providedSig] = parts;
  if (!payload || !providedSig || payload.length < 20 || providedSig.length < 20) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function stripPrototypePollution<T>(input: T, depth = 0): T {
  if (depth > 12 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripPrototypePollution(item, depth + 1)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = stripPrototypePollution(v, depth + 1);
  }
  return out as T;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

export class SlidingRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();

  constructor(
    private readonly windowMs: number,
    private readonly maxAttempts: number
  ) {}

  check(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      return { allowed: true, retryAfterSec: 0 };
    }
    if (existing.count >= this.maxAttempts) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  hit(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      if (this.buckets.size > 5000) {
        for (const [k, v] of this.buckets.entries()) {
          if (v.resetAt <= now) this.buckets.delete(k);
        }
      }
      return { allowed: true, retryAfterSec: 0 };
    }
    existing.count += 1;
    if (existing.count > this.maxAttempts) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

export function getClientIp(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return String(ip).slice(0, 64);
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
}

export function sameOriginMutationGuard(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      const parsedOrigin = new URL(origin);
      const allowedHosts = new Set<string>([host]);
      const appUrl = process.env.APP_URL?.trim();
      if (appUrl && /^https?:\/\//.test(appUrl)) {
        try {
          allowedHosts.add(new URL(appUrl).host);
        } catch {
          // ignore malformed APP_URL
        }
      }
      if (!allowedHosts.has(parsedOrigin.host)) {
        res.status(403).json({ error: 'Origen no autorizado para modificar datos.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Cabecera Origin inválida.' });
      return;
    }
  }
  next();
}
