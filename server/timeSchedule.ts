// Pure UTC <-> IANA timezone schedule helpers (DST-safe, zero external deps).

export const DEFAULT_LEAGUE_TIMEZONE = 'Europe/Madrid';
export const DEFAULT_RACE_DAYS: number[] = [1, 2, 3, 4, 5]; // ISO Mon..Fri
export const DEFAULT_LOBBY_LEAD_SEC = 600; // 10 minutes before start (e.g. 20:50 for 21:00)

export function isValidIanaTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string') return false;
  const trimmed = tz.trim();
  if (!trimmed || trimmed.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function sanitizeTimeZone(tz: unknown, fallback = DEFAULT_LEAGUE_TIMEZONE): string {
  return isValidIanaTimeZone(tz) ? tz.trim() : fallback;
}

export function sanitizeScheduleTimeLocal(raw: unknown, fallback = '21:00'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed) ? trimmed : fallback;
}

export function sanitizeRaceDays(raw: unknown, fallback = DEFAULT_RACE_DAYS): number[] {
  if (!Array.isArray(raw)) return [...fallback];
  const unique = new Set<number>();
  for (const item of raw) {
    const n = Math.round(Number(item));
    if (n >= 1 && n <= 7) unique.add(n);
  }
  const sorted = Array.from(unique).sort((a, b) => a - b);
  return sorted.length > 0 ? sorted : [...fallback];
}

const WEEKDAY_MAP: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export interface ZonedDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  isoWeekday: number; // 1=Mon .. 7=Sun
  dateStamp: string; // YYYY-MM-DD
}

export function getZonedParts(utcMs: number, timeZone: string): ZonedDateParts {
  const safeTz = sanitizeTimeZone(timeZone);
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const map: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(utcMs))) {
    map[part.type] = part.value;
  }
  const year = Number(map.year ?? 1970);
  const month = Number(map.month ?? 1);
  const day = Number(map.day ?? 1);
  const hour = Number(map.hour ?? 0) % 24;
  const minute = Number(map.minute ?? 0);
  const second = Number(map.second ?? 0);
  const isoWeekday = WEEKDAY_MAP[String(map.weekday ?? 'Mon')] ?? 1;
  const dateStamp = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, hour, minute, second, isoWeekday, dateStamp };
}

/**
 * Compute UTC epoch ms corresponding to a wall-clock local date/time in an IANA time zone.
 * Uses a two-pass offset adjustment to remain accurate across DST transitions.
 */
export function localDateTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): number {
  const safeTz = sanitizeTimeZone(timeZone);
  const naiveUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  const offsetMsAt = (probeUtc: number): number => {
    const p = getZonedParts(probeUtc, safeTz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    return asUtc - probeUtc;
  };

  const pass1 = naiveUtc - offsetMsAt(naiveUtc);
  const pass2 = naiveUtc - offsetMsAt(pass1);
  return pass2;
}

/**
 * Add calendar days in UTC to a YYYY-MM-DD triple cleanly.
 */
function addCalendarDays(year: number, month: number, day: number, delta: number) {
  const dt = new Date(Date.UTC(year, month - 1, day + delta, 12, 0, 0));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

/**
 * Compute the next authoritative race start instant (UTC ms) strictly >= afterUtcMs
 * matching the league's local HH:MM, IANA timezone, and ISO race days.
 */
export function computeNextRaceStartUtc(params: {
  afterUtcMs: number;
  scheduleTimeLocal: string;
  timeZone: string;
  raceDays: number[];
  skipSameDayIfAfterMs?: number;
}): number {
  const safeTz = sanitizeTimeZone(params.timeZone);
  const safeTime = sanitizeScheduleTimeLocal(params.scheduleTimeLocal);
  const validDays = new Set(sanitizeRaceDays(params.raceDays));
  const [hhStr, mmStr] = safeTime.split(':');
  const targetH = Number(hhStr);
  const targetM = Number(mmStr);

  const baseParts = getZonedParts(params.afterUtcMs, safeTz);
  const minDayOffset =
    params.skipSameDayIfAfterMs !== undefined &&
    getZonedParts(params.skipSameDayIfAfterMs, safeTz).dateStamp === baseParts.dateStamp
      ? 1
      : 0;

  for (let offset = minDayOffset; offset <= 14; offset++) {
    const d = addCalendarDays(baseParts.year, baseParts.month, baseParts.day, offset);
    const candidateUtc = localDateTimeToUtcMs(d.year, d.month, d.day, targetH, targetM, safeTz);
    const candidateParts = getZonedParts(candidateUtc, safeTz);
    if (!validDays.has(candidateParts.isoWeekday)) continue;
    if (candidateUtc > params.afterUtcMs) {
      return candidateUtc;
    }
  }

  // Fallback (unreachable with validDays non-empty): +24h rounded to minute
  return params.afterUtcMs + 24 * 60 * 60 * 1000;
}

export function buildRaceScheduleWindow(params: {
  afterUtcMs: number;
  scheduleTimeLocal: string;
  timeZone: string;
  raceDays: number[];
  lobbyLeadSec?: number;
  skipSameDayIfAfterMs?: number;
}): {
  scheduledStartAtUtc: number;
  lobbyOpensAtUtc: number;
} {
  const leadSec = Math.max(60, Math.min(3600, Math.round(params.lobbyLeadSec ?? DEFAULT_LOBBY_LEAD_SEC)));
  const scheduledStartAtUtc = computeNextRaceStartUtc(params);
  return {
    scheduledStartAtUtc,
    lobbyOpensAtUtc: scheduledStartAtUtc - leadSec * 1000,
  };
}
