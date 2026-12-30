import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { ONLINE_CIRCUITS, computeOnlineLevelProgress, computeOnlinePlacementXp, getIntelligencePointsPerRace } from '../src/data/onlineData';
import type {
  LeagueRaceCommandKind,
  LeagueRaceCommandPayload,
  LeagueRaceEntrantSnapshot,
  LeagueRaceResult,
  LeagueRaceSnapshot,
  OnlineChatMessage,
  OnlineLeague,
  OnlinePreRaceStrategy,
  TyreCompoundId,
} from '../src/types';
import {
  appendRaceCommand,
  getActiveLeagueRaceForLeague,
  getLeagueRaceById,
  getPublicLeagueById,
  getRaceResult,
  getUserById,
  getUserSave,
  insertRaceResultOnce,
  listLeagueRacesByStatus,
  listPublicLeaguesForUser,
  listRaceCommands,
  savePublicLeague,
  saveUserOnlineProfile,
  transitionLeagueRaceStatus,
  updateLeagueRaceCheckpoint,
  updateUserOnlineStats,
  upsertLeagueRaceIfAbsent,
  withTransaction,
} from './db';
import {
  toLeagueRaceSummary,
  type LeagueRaceCommandRecord,
  type LeagueRaceRecord,
} from './leagueTypes';
import {
  DEFAULT_TICK_RATE_HZ,
  DEFAULT_TOTAL_LAPS,
  DeterministicRaceSim,
  SIM_DT_MS,
  SIM_VERSION,
} from './raceSim';
import {
  buildRaceScheduleWindow,
  DEFAULT_LEAGUE_TIMEZONE,
  DEFAULT_LOBBY_LEAD_SEC,
  DEFAULT_RACE_DAYS,
  getZonedParts,
} from './timeSchedule';

export interface BroadcastRoomResult {
  recipientCount: number;
  payloadBytes: number;
}

export interface SchedulerBroadcastHooks {
  broadcastGlobal: (payload: Record<string, unknown>) => void;
  broadcastRoom: (roomKey: string, payload: Record<string, unknown>) => BroadcastRoomResult | void;
}

const DEFAULT_STRATEGY: OnlinePreRaceStrategy = {
  setup: { aero: 55, tyrePressure: 21.8, suspension: 55, gearRatio: 55 },
  startCompound: 'M',
  nextCompound: 'H',
  startFuelLiters: 75,
  refuelTargetLiters: 100,
  updatedAt: 0,
};

function makeRaceId(leagueId: string, seasonNumber: number, roundNumber: number): string {
  return `race_${leagueId}_s${seasonNumber}_r${roundNumber}`;
}

export class LeagueRaceScheduler {
  private readonly activeSims = new Map<string, DeterministicRaceSim>();
  private readonly pendingCmdsByRace = new Map<string, Map<number, LeagueRaceCommandRecord[]>>();
  private readonly hooks: SchedulerBroadcastHooks;
  private lifecycleTimer: ReturnType<typeof setInterval> | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private lifecycleBusy = false;
  private simBusy = false;
  private started = false;

  constructor(hooks: SchedulerBroadcastHooks) {
    this.hooks = hooks;
  }

  /**
   * Ensure a league always has a scheduled/lobby/running race instance persisted in UTC.
   */
  async ensureNextRaceForLeague(
    league: OnlineLeague,
    options?: { afterUtcMs?: number; skipSameDayIfAfterMs?: number }
  ): Promise<LeagueRaceRecord> {
    const existing = await getActiveLeagueRaceForLeague(league.id);
    if (existing) return existing;

    const now = options?.afterUtcMs ?? Date.now();
    const timezone = league.timezone || DEFAULT_LEAGUE_TIMEZONE;
    const raceDays = Array.isArray(league.raceDays) && league.raceDays.length > 0
      ? league.raceDays
      : DEFAULT_RACE_DAYS;
    const lobbyLeadSec = league.lobbyLeadSec ?? DEFAULT_LOBBY_LEAD_SEC;
    const seasonNumber = league.seasonNumber ?? 1;
    const roundNumber = league.roundNumber || 1;
    const circuitId =
      league.nextCircuitId ||
      (league.calendarCircuitIds && league.calendarCircuitIds[0]) ||
      ONLINE_CIRCUITS[0]?.id ||
      'barein';

    const { scheduledStartAtUtc, lobbyOpensAtUtc } = buildRaceScheduleWindow({
      afterUtcMs: now,
      scheduleTimeLocal: league.scheduleTime || '21:00',
      timeZone: timezone,
      raceDays,
      lobbyLeadSec,
      skipSameDayIfAfterMs: options?.skipSameDayIfAfterMs,
    });

    const raceId = makeRaceId(league.id, seasonNumber, roundNumber);
    const alreadyExistsById = await getLeagueRaceById(raceId);
    if (alreadyExistsById && !alreadyExistsById.settled && alreadyExistsById.status !== 'cancelled') {
      return alreadyExistsById;
    }

    const candidate: LeagueRaceRecord = {
      id: alreadyExistsById ? `${raceId}_${now}` : raceId,
      league_id: league.id,
      season_number: seasonNumber,
      round_number: roundNumber,
      circuit_id: circuitId,
      discipline: league.discipline,
      timezone,
      lobby_opens_at_utc: lobbyOpensAtUtc,
      scheduled_start_at_utc: scheduledStartAtUtc,
      actual_started_at_utc: null,
      finished_at_utc: null,
      status: 'scheduled',
      cancel_reason: null,
      rng_seed: crypto.randomBytes(16).toString('hex'),
      sim_version: SIM_VERSION,
      total_laps: DEFAULT_TOTAL_LAPS,
      tick_rate_hz: DEFAULT_TICK_RATE_HZ,
      last_tick: 0,
      sim_elapsed_ms: 0,
      entrants: [],
      settled: false,
      updated_at: now,
    };

    await upsertLeagueRaceIfAbsent(candidate);
    return (await getLeagueRaceById(candidate.id)) ?? candidate;
  }

  /**
   * Startup recovery: resume or settle every orphaned running race, open lobbies,
   * and start autonomous background polling.
   */
  async recoverAndStart(): Promise<void> {
    if (this.started) return;
    this.started = true;

    const allLeagues = await listPublicLeaguesForUser(null);
    for (const lg of allLeagues) {
      await this.ensureNextRaceForLeague(lg);
    }

    // Recover any mid-race runs left in status='running' across restart/deploy
    const orphanedRunning = await listLeagueRacesByStatus(['running']);
    const now = Date.now();
    for (const rec of orphanedRunning) {
      if (rec.settled) continue;
      if (rec.entrants.length < 2) {
        await this.cancelRaceRecord(rec, 'fewer_than_2_players');
        continue;
      }
      const sim = new DeterministicRaceSim(rec);
      const commands = await listRaceCommands(rec.id);
      const startedAt = rec.actual_started_at_utc ?? rec.scheduled_start_at_utc;
      const targetTick = Math.max(0, Math.floor((now - startedAt) / SIM_DT_MS));
      sim.replayToTick(targetTick, commands);

      if (sim.isFinished) {
        await this.settleRaceOnce(sim);
      } else {
        this.activeSims.set(rec.id, sim);
        await updateLeagueRaceCheckpoint(rec.id, sim.currentTick, sim.elapsedMs);
        console.log(
          `[Scheduler] Resumed race ${rec.id} at tick ${sim.currentTick} (${(sim.elapsedMs / 1000).toFixed(1)}s).`
        );
      }
    }

    // Immediate catch-up pass for scheduled/lobby windows that passed during downtime
    await this.runLifecycleTick();

    this.lifecycleTimer = setInterval(() => {
      void this.runLifecycleTick();
    }, 1000);
    this.simTimer = setInterval(() => {
      void this.runSimTick();
    }, SIM_DT_MS);
  }

  stop(): void {
    if (this.lifecycleTimer) {
      clearInterval(this.lifecycleTimer);
      this.lifecycleTimer = null;
    }
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
    this.started = false;
  }

  getActiveSim(raceId: string): DeterministicRaceSim | null {
    return this.activeSims.get(raceId) ?? null;
  }

  getActiveRaceIds(): string[] {
    return Array.from(this.activeSims.keys());
  }

  /**
   * Build an authoritative snapshot for late joiners, reconnects, or finished race views.
   */
  async buildRaceSnapshotForClient(
    raceId: string,
    userId: string | null
  ): Promise<LeagueRaceSnapshot | null> {
    const serverNowUtc = Date.now();
    const active = this.activeSims.get(raceId);
    if (active) {
      return active.buildSnapshot(userId, serverNowUtc);
    }

    const rec = await getLeagueRaceById(raceId);
    if (!rec) return null;

    if (rec.status === 'finished') {
      const result = await getRaceResult(raceId);
      const cars = result
        ? result.standings.map((s) => ({
            userId: s.userId,
            managerName: s.managerName,
            teamName: s.teamName,
            teamColor: s.teamColor,
            secondaryColor: '#111827',
            accentColor: '#fbbf24',
            number: String(s.gridPosition),
            driverName: s.managerName,
            position: s.position,
            gridPosition: s.gridPosition,
            lap: s.lapsCompleted,
            progress: 0,
            totalProgress: s.lapsCompleted,
            lateralOffset: 0,
            gapMs: s.gapMs,
            compound: 'M' as TyreCompoundId,
            nextCompound: 'H' as TyreCompoundId,
            tyreWear: 0,
            fuelLiters: 0,
            refuelTargetLiters: 0 as const,
            paceMode: 'normal' as const,
            inPit: false,
            pitPhase: 'none' as const,
            pitProgress: 0,
            pitRequested: false,
            pitStops: s.pitStops,
            bestLapMs: s.bestLapMs,
            lastLapMs: null,
            finished: true,
            finishTimeMs: s.totalTimeMs,
            dnf: s.dnf,
            wasAbsent: s.wasAbsent,
          }))
        : [];
      return {
        race: toLeagueRaceSummary(rec),
        weather: 'soleado',
        cars,
        events: result?.eventsSummary ?? [],
        yourLastCmdSeq: 0,
        serverNowUtc,
      };
    }

    // scheduled / lobby / cancelled: no cars racing yet
    const league = await getPublicLeagueById(rec.league_id);
    const previewCars = (league?.members ?? [])
      .filter((m) => m.id.startsWith('usr_'))
      .map((m, idx) => ({
        userId: m.id,
        managerName: m.managerName,
        teamName: m.teamName,
        teamColor: m.teamColor,
        secondaryColor: '#111827',
        accentColor: '#fbbf24',
        number: String(idx + 1),
        driverName: m.managerName,
        position: idx + 1,
        gridPosition: idx + 1,
        lap: 0,
        progress: 0,
        totalProgress: 0,
        lateralOffset: 0,
        gapMs: 0,
        compound: (league?.strategiesByUser?.[m.id]?.startCompound ?? 'M') as TyreCompoundId,
        nextCompound: (league?.strategiesByUser?.[m.id]?.nextCompound ?? 'H') as TyreCompoundId,
        tyreWear: 100,
        fuelLiters: league?.strategiesByUser?.[m.id]?.startFuelLiters ?? 75,
        refuelTargetLiters: (league?.strategiesByUser?.[m.id]?.refuelTargetLiters ?? 100) as 0 | 50 | 75 | 100,
        paceMode: 'normal' as const,
        inPit: true,
        pitPhase: 'stopped' as const,
        pitProgress: 0,
        pitRequested: false,
        pitStops: 0,
        bestLapMs: null,
        lastLapMs: null,
        finished: false,
        finishTimeMs: null,
        dnf: false,
        wasAbsent: false,
      }));

    return {
      race: toLeagueRaceSummary(rec),
      weather: 'soleado',
      cars: previewCars,
      events: [],
      yourLastCmdSeq: 0,
      serverNowUtc,
    };
  }

  /**
   * Accept and persist a real entrant's strategy command during an actively running race.
   * Never starts or restarts a race.
   */
  async submitRaceCommand(params: {
    raceId: string;
    userId: string;
    clientCmdId: string;
    kind: LeagueRaceCommandKind;
    payload: LeagueRaceCommandPayload;
  }): Promise<
    | { ok: true; command: LeagueRaceCommandRecord; duplicate: boolean }
    | { ok: false; code: string; message: string }
  > {
    const sim = this.activeSims.get(params.raceId);
    if (!sim) {
      const rec = await getLeagueRaceById(params.raceId);
      if (!rec) {
        return { ok: false, code: 'RACE_NOT_FOUND', message: 'Carrera no encontrada.' };
      }
      if (rec.status === 'scheduled' || rec.status === 'lobby') {
        return {
          ok: false,
          code: 'RACE_NOT_STARTED',
          message: 'La carrera aún no ha comenzado. Espera a la hora programada.',
        };
      }
      return {
        ok: false,
        code: 'RACE_NOT_RUNNING',
        message: 'Esta carrera ya ha finalizado o fue cancelada.',
      };
    }

    if (!sim.record.entrants.some((e) => e.userId === params.userId)) {
      return {
        ok: false,
        code: 'NOT_AN_ENTRANT',
        message: 'No estás inscrito en la parrilla de esta carrera.',
      };
    }

    const validKinds = new Set<LeagueRaceCommandKind>([
      'pace_mode',
      'pit_request',
      'pit_cancel',
      'set_next_compound',
      'set_refuel',
    ]);
    if (!validKinds.has(params.kind)) {
      return { ok: false, code: 'INVALID_COMMAND', message: 'Comando de estrategia inválido.' };
    }

    const safePayload: LeagueRaceCommandPayload = {};
    if (params.kind === 'pace_mode') {
      if (
        params.payload.paceMode !== 'conservar' &&
        params.payload.paceMode !== 'normal' &&
        params.payload.paceMode !== 'empujar'
      ) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'Modo de ritmo inválido.' };
      }
      safePayload.paceMode = params.payload.paceMode;
    } else if (params.kind === 'set_next_compound') {
      if (
        params.payload.compound !== 'S' &&
        params.payload.compound !== 'M' &&
        params.payload.compound !== 'H' &&
        params.payload.compound !== 'W'
      ) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'Compuesto de neumático inválido.' };
      }
      safePayload.compound = params.payload.compound;
    } else if (params.kind === 'set_refuel') {
      if (
        params.payload.refuelTargetLiters !== 0 &&
        params.payload.refuelTargetLiters !== 50 &&
        params.payload.refuelTargetLiters !== 75 &&
        params.payload.refuelTargetLiters !== 100
      ) {
        return { ok: false, code: 'INVALID_PAYLOAD', message: 'Objetivo de combustible inválido.' };
      }
      safePayload.refuelTargetLiters = params.payload.refuelTargetLiters;
    }

    const targetTick = sim.currentTick + 1;
    const { command, inserted } = await appendRaceCommand({
      id: params.clientCmdId.slice(0, 64),
      race_id: params.raceId,
      user_id: params.userId,
      tick: targetTick,
      kind: params.kind,
      payload: safePayload,
      accepted_at_utc: Date.now(),
    });

    if (inserted) {
      let raceQueue = this.pendingCmdsByRace.get(params.raceId);
      if (!raceQueue) {
        raceQueue = new Map();
        this.pendingCmdsByRace.set(params.raceId, raceQueue);
      }
      const list = raceQueue.get(command.tick) ?? [];
      list.push(command);
      raceQueue.set(command.tick, list);
    }

    return { ok: true, command, duplicate: !inserted };
  }

  /**
   * 1-second durable DB-backed lifecycle loop.
   * Safe even with zero connected WebSocket clients.
   */
  async runLifecycleTick(): Promise<void> {
    if (this.lifecycleBusy) return;
    this.lifecycleBusy = true;
    try {
      const now = Date.now();

      // 1. Transition scheduled -> lobby when now >= lobby_opens_at_utc
      const scheduled = await listLeagueRacesByStatus(['scheduled']);
      for (const rec of scheduled) {
        if (now >= rec.lobby_opens_at_utc) {
          const updated = await transitionLeagueRaceStatus({
            raceId: rec.id,
            expectedStatuses: ['scheduled'],
            nextStatus: 'lobby',
          });
          if (updated) {
            this.emitLifecycle(updated);
          }
        }
      }

      // 2. Transition lobby -> running (or cancelled if < 2 real players) when now >= scheduled_start_at_utc
      const lobbies = await listLeagueRacesByStatus(['lobby']);
      for (const rec of lobbies) {
        if (now < rec.scheduled_start_at_utc) continue;
        await this.tryStartOrCancelRace(rec, now);
      }
    } catch (err) {
      console.error('[Scheduler] Lifecycle tick error:', err instanceof Error ? err.message : err);
    } finally {
      this.lifecycleBusy = false;
    }
  }

  private async tryStartOrCancelRace(rec: LeagueRaceRecord, now: number): Promise<void> {
    const league = await getPublicLeagueById(rec.league_id);
    if (!league) {
      await this.cancelRaceRecord(rec, 'league_deleted');
      return;
    }

    // Hard Rule 1: ONLY real registered users (`usr_*` backed by real users table).
    const realEntrants: LeagueRaceEntrantSnapshot[] = [];
    const qualyPosByUser = new Map(
      (league.qualyGrid ?? []).map((q) => [q.userId, q.position])
    );

    const candidateMembers = league.members.filter((m) => m.id.startsWith('usr_'));
    const verified: { member: (typeof candidateMembers)[number]; user: NonNullable<Awaited<ReturnType<typeof getUserById>>>; save: Awaited<ReturnType<typeof getUserSave>> }[] = [];

    for (const member of candidateMembers) {
      const user = await getUserById(member.id);
      if (!user) continue;
      const save = await getUserSave(user.id);
      verified.push({ member, user, save });
    }

    // Hard Rule: Fewer than 2 registered players -> CANCEL, never fill with bots!
    if (verified.length < 2) {
      await this.cancelRaceRecord(rec, 'fewer_than_2_players');
      return;
    }

    // Deterministic grid ordering: recorded real qualy times first, then seeded hash order
    const ordered = [...verified].sort((a, b) => {
      const qa = qualyPosByUser.get(a.user.id);
      const qb = qualyPosByUser.get(b.user.id);
      if (qa !== undefined && qb !== undefined) return qa - qb;
      if (qa !== undefined) return -1;
      if (qb !== undefined) return 1;
      const ha = crypto.createHash('sha256').update(`${rec.rng_seed}:${a.user.id}`).digest('hex');
      const hb = crypto.createHash('sha256').update(`${rec.rng_seed}:${b.user.id}`).digest('hex');
      return ha.localeCompare(hb);
    });

    ordered.forEach(({ user, save }, idx) => {
      const strat = league.strategiesByUser?.[user.id] ?? {
        ...DEFAULT_STRATEGY,
        updatedAt: now,
      };
      const statVals = Object.values(save.onlineProfile.carStats) as number[];
      const avgCarStat = statVals.reduce((s, v) => s + v, 0) / Math.max(1, statVals.length);
      const avgHealth =
        save.onlineProfile.carParts.reduce((s, p) => s + p.health, 0) /
        Math.max(1, save.onlineProfile.carParts.length);
      const wearPenalty = avgHealth < 70 ? -((70 - avgHealth) * 0.08) : 0;
      const fiabLvl =
        save.onlineProfile.hqBuildings.find((b) => b.id === 'fiabilidad')?.level ?? 1;
      const reliabilityMitigation = Math.min(
        0.45,
        (fiabLvl - 1) * 0.015 + (save.onlineProfile.carStats.reliability / 100) * 0.22
      );

      realEntrants.push({
        userId: user.id,
        managerName: user.username,
        teamName: user.team_name || 'uRacer Racing Team',
        teamColor: save.onlineLivery.primaryColor || '#00dce3',
        secondaryColor: save.onlineLivery.secondaryColor || '#111827',
        accentColor: save.onlineLivery.accentColor || '#fbbf24',
        number: save.onlineLivery.number || String(idx + 1),
        gridPosition: idx + 1,
        driverName: save.onlineProfile.titularDriver.name || user.username,
        driverPace: Math.round(52 + save.onlineProfile.titularDriver.level * 0.92),
        driverPhysical: save.onlineProfile.titularDriver.physical,
        carBonusSec: Number(((avgCarStat - 20) * 0.14 + wearPenalty).toFixed(2)),
        reliabilityMitigation,
        strategy: strat,
      });
    });

    // Atomic CAS transition: only ONE caller can ever move lobby -> running
    const started = await transitionLeagueRaceStatus({
      raceId: rec.id,
      expectedStatuses: ['lobby'],
      nextStatus: 'running',
      patch: {
        actual_started_at_utc: rec.scheduled_start_at_utc,
        entrants: realEntrants,
        last_tick: 0,
        sim_elapsed_ms: 0,
      },
    });
    if (!started) return;

    const sim = new DeterministicRaceSim(started);
    // If server was late starting (e.g. downtime), catch up deterministically from scheduled_start_at_utc
    const targetTick = Math.max(0, Math.floor((now - rec.scheduled_start_at_utc) / SIM_DT_MS));
    if (targetTick > 0) {
      sim.replayToTick(targetTick, []);
    }

    if (sim.isFinished) {
      await this.settleRaceOnce(sim);
      return;
    }

    this.activeSims.set(started.id, sim);
    this.emitLifecycle(started);
  }

  private async cancelRaceRecord(
    rec: LeagueRaceRecord,
    reason: 'fewer_than_2_players' | 'admin_cancelled' | 'league_deleted'
  ): Promise<void> {
    const cancelled = await transitionLeagueRaceStatus({
      raceId: rec.id,
      expectedStatuses: ['scheduled', 'lobby', 'running'],
      nextStatus: 'cancelled',
      patch: {
        cancel_reason: reason,
        finished_at_utc: Date.now(),
        settled: true,
      },
    });
    if (!cancelled) return;
    this.activeSims.delete(rec.id);
    this.pendingCmdsByRace.delete(rec.id);

    let nextRace = null;
    if (reason !== 'league_deleted') {
      const league = await getPublicLeagueById(rec.league_id);
      if (league) {
        const msgText =
          reason === 'fewer_than_2_players'
            ? `Carrera Ronda ${rec.round_number} cancelada: se requieren al menos 2 mánagers reales registrados (sin bots ni rellenos).`
            : `Carrera Ronda ${rec.round_number} cancelada por dirección de liga.`;
        const sysMsg: OnlineChatMessage = {
          id: `msg-cancel-${rec.id}`,
          userId: 'system',
          username: 'Comisariado FIA Online',
          teamName: 'Dirección de Carrera',
          text: msgText,
          createdAt: Date.now(),
          isSystem: true,
        };
        const updatedLeague: OnlineLeague = {
          ...league,
          chatMessages: [...(league.chatMessages ?? []).slice(-95), sysMsg],
          practiceEntries: [],
          qualyGrid: [],
          strategiesByUser: {},
        };
        await savePublicLeague(updatedLeague, null);
        const createdNext = await this.ensureNextRaceForLeague(updatedLeague, {
          afterUtcMs: Math.max(Date.now(), rec.scheduled_start_at_utc + 1000),
          skipSameDayIfAfterMs: rec.scheduled_start_at_utc,
        });
        nextRace = toLeagueRaceSummary(createdNext);
      }
    }

    const payload = {
      type: 'race:cancelled',
      raceId: cancelled.id,
      leagueId: cancelled.league_id,
      reason,
      nextRace,
      serverNowUtc: Date.now(),
    };
    this.hooks.broadcastRoom(`race:${cancelled.id}`, payload);
    this.hooks.broadcastRoom(`league:${cancelled.league_id}`, payload);
    this.emitLifecycle(cancelled);
    this.hooks.broadcastGlobal({ type: 'league:updated', leagueId: cancelled.league_id });
  }

  /**
   * 500ms simulation heartbeat driven by wall-clock elapsed time (zero drift).
   */
  private async runSimTick(): Promise<void> {
    if (this.simBusy || this.activeSims.size === 0) return;
    this.simBusy = true;
    const beatStart = performance.now();
    let processedRaces = 0;
    let totalBytes = 0;
    let totalClients = 0;
    try {
      const now = Date.now();
      for (const [raceId, sim] of Array.from(this.activeSims.entries())) {
        const startedAt = sim.record.actual_started_at_utc ?? sim.record.scheduled_start_at_utc;
        const targetTick = Math.max(sim.currentTick, Math.floor((now - startedAt) / SIM_DT_MS));
        const maxStepsPerBeat = Math.min(8, Math.max(0, targetTick - sim.currentTick));
        if (maxStepsPerBeat === 0) continue;

        const raceStart = performance.now();
        const queue = this.pendingCmdsByRace.get(raceId);
        let newEvents: ReturnType<DeterministicRaceSim['step']> = [];
        for (let i = 0; i < maxStepsPerBeat && !sim.isFinished; i++) {
          const nextTick = sim.currentTick + 1;
          const tickCmds = queue?.get(nextTick) ?? [];
          if (queue && tickCmds.length > 0) queue.delete(nextTick);
          const emitted = sim.step(tickCmds);
          if (emitted.length > 0) newEvents = newEvents.concat(emitted);
        }

        // Broadcast tick snapshot to everyone watching this race room
        const tickPayload = {
          type: 'race:tick',
          raceId,
          leagueId: sim.record.league_id,
          tick: sim.currentTick,
          simElapsedMs: sim.elapsedMs,
          weather: sim.currentWeather,
          cars: sim.getPublicCars(),
          serverNowUtc: Date.now(),
        };
        const stats = this.hooks.broadcastRoom(`race:${raceId}`, tickPayload);
        const payloadBytes = stats?.payloadBytes ?? Buffer.byteLength(JSON.stringify(tickPayload), 'utf8');
        const recipientCount = stats?.recipientCount ?? 0;

        for (const ev of newEvents) {
          this.hooks.broadcastRoom(`race:${raceId}`, {
            type: 'race:event',
            raceId,
            event: ev,
          });
        }

        const raceDurationMs = performance.now() - raceStart;
        processedRaces += 1;
        totalBytes += payloadBytes;
        totalClients += recipientCount;
        console.info(
          `[RaceTick] race=${raceId} tick=${sim.currentTick} durationMs=${raceDurationMs.toFixed(2)} payloadBytes=${payloadBytes} clients=${recipientCount}`
        );

        // Checkpoint progress every 10 ticks (~5s)
        if (sim.currentTick % 10 === 0 && !sim.isFinished) {
          await updateLeagueRaceCheckpoint(raceId, sim.currentTick, sim.elapsedMs);
        }

        if (sim.isFinished) {
          await this.settleRaceOnce(sim);
        }
      }
      if (processedRaces > 1) {
        const beatDurationMs = performance.now() - beatStart;
        console.info(
          `[RaceTickSummary] activeRaces=${processedRaces} totalDurationMs=${beatDurationMs.toFixed(2)} totalBytes=${totalBytes} totalClients=${totalClients}`
        );
      }
    } catch (err) {
      console.error('[Scheduler] Sim tick error:', err instanceof Error ? err.message : err);
    } finally {
      this.simBusy = false;
    }
  }

  /**
   * Atomically persist race results ONCE, update real standings & member rewards,
   * handle season rollover, and schedule the next round in UTC.
   */
  private async settleRaceOnce(sim: DeterministicRaceSim): Promise<LeagueRaceResult | null> {
    const raceId = sim.record.id;
    const finishedAtUtc = Date.now();
    const result = sim.buildResult(finishedAtUtc);
    let nextRaceSummary = null;
    let settledLeagueId = sim.record.league_id;

    try {
      const committed = await withTransaction(async (session) => {
        const inserted = await insertRaceResultOnce(result, session);
        if (!inserted) return false;

        await transitionLeagueRaceStatus(
          {
            raceId,
            expectedStatuses: ['running', 'lobby'],
            nextStatus: 'finished',
            patch: {
              finished_at_utc: finishedAtUtc,
              last_tick: sim.currentTick,
              sim_elapsed_ms: sim.elapsedMs,
              settled: true,
            },
          },
          session
        );

        const league = await getPublicLeagueById(sim.record.league_id);
        if (league) {
          settledLeagueId = league.id;
          const byUser = new Map(result.standings.map((s) => [s.userId, s]));
          const circuitIds =
            Array.isArray(league.calendarCircuitIds) && league.calendarCircuitIds.length > 0
              ? league.calendarCircuitIds
              : ONLINE_CIRCUITS.map((c) => c.id);
          const totalRounds =
            Array.isArray(league.calendarCircuitIds) && league.calendarCircuitIds.length > 0
              ? league.calendarCircuitIds.length
              : league.totalRounds || 15;
          const isSeasonFinish = sim.record.round_number >= totalRounds;
          const nextRound = isSeasonFinish ? 1 : sim.record.round_number + 1;
          const nextCircuitId = circuitIds[(nextRound - 1) % circuitIds.length] ?? 'barein';
          const currentSeason = league.seasonNumber ?? 1;

          const scoredMembers = league.members
            .map((m) => {
              const st = byUser.get(m.id);
              if (!st) return m;
              return {
                ...m,
                points: m.points + st.pointsAwarded,
                wins: m.wins + (st.position === 1 ? 1 : 0),
                podiums: m.podiums + (st.position <= 3 ? 1 : 0),
                fastestLaps: m.fastestLaps + (st.fastestLap ? 1 : 0),
                racesCompleted: m.racesCompleted + 1,
              };
            })
            .sort((a, b) => b.points - a.points || b.wins - a.wins);

          const nextChat = [...(league.chatMessages ?? []).slice(-94)];
          const winner = result.standings[0];
          nextChat.push({
            id: `msg-finish-${raceId}`,
            userId: 'system',
            username: 'Comisariado FIA Online',
            teamName: 'Resultado Oficial',
            text: `Ronda ${sim.record.round_number} finalizada. Victoria de ${winner?.teamName ?? '—'} (${winner?.managerName ?? '—'}).`,
            createdAt: finishedAtUtc,
            isSystem: true,
          });

          let finalMembers = scoredMembers;
          let nextSeason = currentSeason;
          let lastChampionBanner = league.lastChampionBanner;
          if (isSeasonFinish && scoredMembers.length > 0) {
            const champ = scoredMembers[0];
            lastChampionBanner = `¡FIN DE TEMPORADA ${currentSeason}! ${champ.teamName} (${champ.managerName}) gana ${league.name} con ${champ.points} pts.`;
            nextChat.push({
              id: `msg-champ-${raceId}`,
              userId: 'system',
              username: 'Comisariado FIA Online',
              teamName: 'Ceremonia de Campeonato',
              text: lastChampionBanner,
              createdAt: finishedAtUtc,
              isSystem: true,
            });
            nextSeason = currentSeason + 1;
            finalMembers = scoredMembers.map((m) => ({
              ...m,
              points: 0,
              wins: 0,
              podiums: 0,
              fastestLaps: 0,
              racesCompleted: 0,
            }));
          }

          const todayStamp = getZonedParts(
            sim.record.scheduled_start_at_utc,
            league.timezone || DEFAULT_LEAGUE_TIMEZONE
          ).dateStamp;

          const updatedLeague: OnlineLeague = {
            ...league,
            seasonNumber: nextSeason,
            roundNumber: nextRound,
            totalRounds,
            nextCircuitId,
            lastRaceDayStamp: todayStamp,
            members: finalMembers,
            chatMessages: nextChat.slice(-100),
            practiceEntries: [],
            qualyGrid: [],
            strategiesByUser: {},
            lastChampionBanner,
          };
          await savePublicLeague(updatedLeague, null, session);

          // Reward every real entrant atomically inside the same transaction
          for (const st of result.standings) {
            const user = await getUserById(st.userId, session);
            if (!user) continue;
            const save = await getUserSave(st.userId);
            const xpEarned = computeOnlinePlacementXp(st.position);
            const nextOnlineXp = save.onlineProfile.onlineXp + xpEarned;
            const levelState = computeOnlineLevelProgress(nextOnlineXp);
            const prizeM = Number(Math.max(0.5, (21 - st.position) * 0.22).toFixed(2));
            const intelLvl =
              save.onlineProfile.hqBuildings.find((b) => b.id === 'inteligencia')?.level ?? 1;
            const intelligenceEarned = getIntelligencePointsPerRace(intelLvl);
            const won = st.position === 1;

            await saveUserOnlineProfile(
              st.userId,
              {
                ...save.onlineProfile,
                onlineXp: nextOnlineXp,
                onlineLevel: levelState.level,
                onlineBudgetM: Number((save.onlineProfile.onlineBudgetM + prizeM).toFixed(2)),
                intelligencePoints: isSeasonFinish
                  ? 0
                  : save.onlineProfile.intelligencePoints + intelligenceEarned,
                weeklyWins: save.onlineProfile.weeklyWins + (won ? 1 : 0),
                weeklyPoints: save.onlineProfile.weeklyPoints + st.pointsAwarded,
                weeklyRaces: save.onlineProfile.weeklyRaces + 1,
              },
              session
            );
            const nextAcctXp = user.xp + xpEarned;
            await updateUserOnlineStats(
              st.userId,
              nextAcctXp,
              Math.floor(nextAcctXp / 100) + 1,
              user.online_races + 1,
              user.online_wins + (won ? 1 : 0),
              session
            );
          }
        }
        return true;
      });

      this.activeSims.delete(raceId);
      this.pendingCmdsByRace.delete(raceId);
      if (!committed) return await getRaceResult(raceId);

      // Schedule next round immediately after committing finished race
      const refreshedLeague = await getPublicLeagueById(settledLeagueId);
      if (refreshedLeague) {
        const nextRec = await this.ensureNextRaceForLeague(refreshedLeague, {
          afterUtcMs: Math.max(Date.now(), sim.record.scheduled_start_at_utc + 1000),
          skipSameDayIfAfterMs: sim.record.scheduled_start_at_utc,
        });
        nextRaceSummary = toLeagueRaceSummary(nextRec);
      }

      const finalRecord = await getLeagueRaceById(raceId);
      if (finalRecord) this.emitLifecycle(finalRecord);

      const finishPayload = {
        type: 'race:finished',
        raceId,
        leagueId: settledLeagueId,
        result,
        nextRace: nextRaceSummary,
        serverNowUtc: Date.now(),
      };
      this.hooks.broadcastRoom(`race:${raceId}`, finishPayload);
      this.hooks.broadcastRoom(`league:${settledLeagueId}`, finishPayload);
      this.hooks.broadcastGlobal({ type: 'league:updated', leagueId: settledLeagueId });
      return result;
    } catch (err) {
      console.error(`[Scheduler] Failed to settle race ${raceId}:`, err);
      return null;
    }
  }

  private emitLifecycle(rec: LeagueRaceRecord): void {
    const payload = {
      type: 'race:lifecycle',
      raceId: rec.id,
      leagueId: rec.league_id,
      status: rec.status,
      cancelReason: rec.cancel_reason,
      lobbyOpensAtUtc: rec.lobby_opens_at_utc,
      scheduledStartAtUtc: rec.scheduled_start_at_utc,
      actualStartedAtUtc: rec.actual_started_at_utc,
      finishedAtUtc: rec.finished_at_utc,
      entrantCount: rec.entrants.length,
      settled: rec.settled,
      serverNowUtc: Date.now(),
    };
    this.hooks.broadcastRoom(`race:${rec.id}`, payload);
    this.hooks.broadcastRoom(`league:${rec.league_id}`, payload);
    this.hooks.broadcastGlobal(payload);
  }
}
