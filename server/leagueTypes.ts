import type {
  DisciplineId,
  LeagueRaceCancelReason,
  LeagueRaceCommandKind,
  LeagueRaceCommandPayload,
  LeagueRaceEntrantSnapshot,
  LeagueRaceStatus,
  LeagueRaceSummary,
} from '../src/types';

export const SEEDED_FAKE_LEAGUE_IDS = [
  'lg-iberian-gp',
  'lg-gt-eurocup',
  'lg-24h-world',
  'lg-latam-pro',
] as const;

export interface LeagueRaceRecord {
  id: string;
  league_id: string;
  season_number: number;
  round_number: number;
  circuit_id: string;
  discipline: DisciplineId;
  timezone: string;
  lobby_opens_at_utc: number;
  scheduled_start_at_utc: number;
  actual_started_at_utc: number | null;
  finished_at_utc: number | null;
  status: LeagueRaceStatus;
  cancel_reason: LeagueRaceCancelReason;
  rng_seed: string;
  sim_version: number;
  total_laps: number;
  tick_rate_hz: number;
  last_tick: number;
  sim_elapsed_ms: number;
  entrants: LeagueRaceEntrantSnapshot[];
  settled: boolean;
  updated_at: number;
}

export interface LeagueRaceCommandRecord {
  id: string;
  race_id: string;
  user_id: string;
  seq: number;
  tick: number;
  kind: LeagueRaceCommandKind;
  payload: LeagueRaceCommandPayload;
  accepted_at_utc: number;
}

export function toLeagueRaceSummary(rec: LeagueRaceRecord): LeagueRaceSummary {
  return {
    id: rec.id,
    leagueId: rec.league_id,
    seasonNumber: rec.season_number,
    roundNumber: rec.round_number,
    circuitId: rec.circuit_id,
    discipline: rec.discipline,
    timezone: rec.timezone,
    lobbyOpensAtUtc: rec.lobby_opens_at_utc,
    scheduledStartAtUtc: rec.scheduled_start_at_utc,
    actualStartedAtUtc: rec.actual_started_at_utc,
    finishedAtUtc: rec.finished_at_utc,
    status: rec.status,
    cancelReason: rec.cancel_reason,
    totalLaps: rec.total_laps,
    tickRateHz: rec.tick_rate_hz,
    lastTick: rec.last_tick,
    simElapsedMs: rec.sim_elapsed_ms,
    entrantCount: rec.entrants.length,
    settled: rec.settled,
  };
}
