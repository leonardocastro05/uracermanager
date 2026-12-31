import crypto from 'node:crypto';
import { CIRCUITS_CALENDAR } from '../src/data/circuitsCalendar';
import type {
  LeagueRaceCarSnapshot,
  LeagueRaceEntrantSnapshot,
  LeagueRaceEvent,
  LeagueRacePaceMode,
  LeagueRaceResult,
  LeagueRaceSnapshot,
  LeagueRaceStandingResult,
  TyreCompoundId,
} from '../src/types';
import {
  toLeagueRaceSummary,
  type LeagueRaceCommandRecord,
  type LeagueRaceRecord,
} from './leagueTypes';
import {
  getPitBoxTForSlot,
  getPitLaneSpecForCircuit,
  type PitLaneSpec,
} from '../src/three/pitLanePath';
import {
  computeStationaryStopPlan,
  stepPitLanePhase,
  type PitWheelId,
} from '../src/utils/pitStopPhysics';

export const SIM_VERSION = 1;
export const DEFAULT_TICK_RATE_HZ = 2;
export const DEFAULT_TOTAL_LAPS = 15;
export const SIM_DT_MS = Math.round(1000 / DEFAULT_TICK_RATE_HZ); // 500ms

export const RACE_PTS_TABLE: Record<number, number> = {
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

function createSeededRng(seedStr: string): () => number {
  const hash = crypto.createHash('sha256').update(seedStr, 'utf8').digest();
  let state = hash.readUInt32LE(0) || 0x9e3779b9;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface InternalCar extends LeagueRaceCarSnapshot {
  driverPace: number;
  driverPhysical: number;
  carBonusSec: number;
  reliabilityMitigation: number;
  setupPenaltyFactor: number;
  lapStartMs: number;
  pitTimerMs: number;
  pitSlotIndex: number;
  pitBoxT: number;
  pitStartTotalDist: number;
  pitSpanDist: number;
  pitStopDurationSec: number;
  pitStopElapsedSec: number;
  pitTyresFitted: boolean;
  pitDoubleStackWait: boolean;
  pitFumbleSec: number;
  pitFumbleWheel: PitWheelId | null;
  pitLaneBaseOffset: number;
  receivedCommand: boolean;
  lastCommandSeq: number;
}

const COMPOUND_PARAMS: Record<
  TyreCompoundId,
  { paceMult: number; wearPerLap: number; cliffWear: number }
> = {
  S: { paceMult: 1.055, wearPerLap: 14.5, cliffWear: 26 },
  M: { paceMult: 1.022, wearPerLap: 9.8, cliffWear: 22 },
  H: { paceMult: 0.99, wearPerLap: 6.4, cliffWear: 18 },
  W: { paceMult: 0.935, wearPerLap: 7.5, cliffWear: 20 },
};

const PACE_MODE_PARAMS: Record<
  LeagueRacePaceMode,
  { speedMult: number; wearMult: number; fuelMult: number }
> = {
  conservar: { speedMult: 0.968, wearMult: 0.72, fuelMult: 0.8 },
  normal: { speedMult: 1.0, wearMult: 1.0, fuelMult: 1.0 },
  empujar: { speedMult: 1.036, wearMult: 1.38, fuelMult: 1.24 },
};

export class DeterministicRaceSim {
  readonly record: LeagueRaceRecord;
  readonly circuitName: string;
  readonly baseLapSec: number;
  private readonly simLapSecondsBase: number;
  private readonly pitLaneSpec: PitLaneSpec;
  private readonly pitEntryTrackT: number;
  private readonly pitSpanDist: number;
  private readonly rng: () => number;
  private readonly cars: InternalCar[] = [];
  private readonly events: LeagueRaceEvent[] = [];
  private readonly weatherSchedule: { tick: number; weather: 'soleado' | 'nublado' | 'lluvia' }[] = [];
  private weather: 'soleado' | 'nublado' | 'lluvia' = 'soleado';
  private tick = 0;
  private simElapsedMs = 0;
  private eventSeq = 0;
  private prevOrderIds: string[] = [];
  private fastestLapMsOverall: number | null = null;
  private fastestLapUserId: string | null = null;
  private finishedAll = false;
  private lastCmdSeqByUser = new Map<string, number>();

  constructor(record: LeagueRaceRecord) {
    this.record = record;
    const circuit =
      CIRCUITS_CALENDAR.find((c) => c.id === record.circuit_id) ?? CIRCUITS_CALENDAR[0];
    this.circuitName = circuit.name;
    this.baseLapSec = circuit.baseLapSec;
    // Scale wall-clock lap time to ~21-24s so a 15-lap live race runs ~5.5-6.5 real minutes.
    this.simLapSecondsBase = Math.max(19.5, Math.min(24.5, 22 + (circuit.baseLapSec - 85) * 0.06));
    this.pitLaneSpec = getPitLaneSpecForCircuit(record.circuit_id);
    // Pure server-side pit entry & span anchor (all circuits run the upgraded pit lane spec)
    this.pitEntryTrackT = record.circuit_id === 'estados_unidos' ? 0.975 : 0.92;
    this.pitSpanDist = record.circuit_id === 'estados_unidos' ? 0.085 : 0.11;
    this.rng = createSeededRng(`${record.rng_seed}:v${record.sim_version}:${record.id}`);

    // Pre-generate deterministic weather schedule for the race
    const rRoll = this.rng();
    if (rRoll < 0.24) {
      this.weatherSchedule.push({
        tick: Math.round(140 + this.rng() * 160),
        weather: 'nublado',
      });
      this.weatherSchedule.push({
        tick: Math.round(310 + this.rng() * 160),
        weather: 'lluvia',
      });
    } else if (rRoll < 0.55) {
      this.weatherSchedule.push({
        tick: Math.round(180 + this.rng() * 180),
        weather: 'nublado',
      });
    }

    const ideal = circuit.idealSetup;
    const sortedEntrants = [...record.entrants].sort((a, b) => a.gridPosition - b.gridPosition);
    const teamSlotMap = new Map<string, number>();
    sortedEntrants.forEach((ent: LeagueRaceEntrantSnapshot, idx: number) => {
      const s = ent.strategy;
      const teamKey = (ent.teamName || ent.userId).trim().toLowerCase();
      let pitSlotIndex = teamSlotMap.get(teamKey);
      if (pitSlotIndex === undefined) {
        pitSlotIndex = teamSlotMap.size % 10;
        teamSlotMap.set(teamKey, pitSlotIndex);
      }
      const aeroDiff = Math.abs(s.setup.aero - ideal.aero);
      const pressDiff = Math.abs(s.setup.tyrePressure - ideal.tyrePressure) * 12;
      const suspDiff = Math.abs(s.setup.suspension - ideal.suspension);
      const gearDiff = Math.abs(s.setup.gearRatio - ideal.gearRatio);
      const avgDiff = (aeroDiff + pressDiff + suspDiff + gearDiff) / 4;
      const setupPenaltyFactor = Math.max(0.94, 1 - avgDiff * 0.0011);

      // Staggered grid launch offset (0..~0.04 laps behind pole)
      const gridLag = idx * 0.0075;
      const startCompound: TyreCompoundId = s.startCompound ?? 'M';
      const nextCompound: TyreCompoundId = s.nextCompound ?? (startCompound === 'S' ? 'H' : 'M');
      const startFuel = Math.max(45, Math.min(110, Number(s.startFuelLiters) || 75));
      const refuelTarget = ([0, 50, 75, 100].includes(Number(s.refuelTargetLiters))
        ? Number(s.refuelTargetLiters)
        : 100) as 0 | 50 | 75 | 100;

      this.cars.push({
        userId: ent.userId,
        managerName: ent.managerName,
        teamName: ent.teamName,
        teamColor: ent.teamColor,
        secondaryColor: ent.secondaryColor,
        accentColor: ent.accentColor,
        number: ent.number,
        driverName: ent.driverName,
        position: idx + 1,
        gridPosition: idx + 1,
        lap: 0,
        progress: Math.max(0, 0.992 - gridLag),
        totalProgress: -gridLag,
        lateralOffset: idx % 2 === 0 ? -1.15 : 1.15,
        gapMs: idx * 250,
        compound: startCompound,
        nextCompound,
        tyreWear: 100,
        fuelLiters: startFuel,
        refuelTargetLiters: refuelTarget,
        paceMode: 'normal',
        inPit: false,
        pitPhase: 'none',
        pitProgress: 0,
        pitRequested: false,
        pitStops: 0,
        bestLapMs: null,
        lastLapMs: null,
        finished: false,
        finishTimeMs: null,
        dnf: false,
        wasAbsent: true,
        driverPace: ent.driverPace,
        driverPhysical: ent.driverPhysical,
        carBonusSec: ent.carBonusSec,
        reliabilityMitigation: ent.reliabilityMitigation,
        setupPenaltyFactor,
        lapStartMs: 0,
        pitTimerMs: 0,
        pitSlotIndex,
        pitBoxT: getPitBoxTForSlot(pitSlotIndex, this.pitLaneSpec),
        pitStartTotalDist: 0,
        pitSpanDist: this.pitSpanDist,
        pitStopDurationSec: 0,
        pitStopElapsedSec: 0,
        pitTyresFitted: false,
        pitDoubleStackWait: false,
        pitFumbleSec: 0,
        pitFumbleWheel: null,
        pitLaneBaseOffset: idx % 2 === 0 ? -1.1 : 1.1,
        receivedCommand: false,
        lastCommandSeq: 0,
      });
    });

    this.prevOrderIds = this.cars.map((c) => c.userId);
    this.pushEvent('race_start', undefined, `¡Semáforo en verde en ${this.circuitName}! (${record.total_laps} vueltas)`);
  }

  get currentTick(): number {
    return this.tick;
  }

  get elapsedMs(): number {
    return this.simElapsedMs;
  }

  get isFinished(): boolean {
    return this.finishedAll;
  }

  get currentWeather(): 'soleado' | 'nublado' | 'lluvia' {
    return this.weather;
  }

  private pushEvent(kind: LeagueRaceEvent['kind'], userId: string | undefined, message: string): LeagueRaceEvent {
    const evt: LeagueRaceEvent = {
      id: `evt_${this.record.id}_${++this.eventSeq}`,
      tick: this.tick,
      simElapsedMs: this.simElapsedMs,
      kind,
      userId,
      message,
    };
    this.events.push(evt);
    if (this.events.length > 80) {
      this.events.splice(0, this.events.length - 80);
    }
    return evt;
  }

  applyCommand(cmd: LeagueRaceCommandRecord): void {
    const car = this.cars.find((c) => c.userId === cmd.user_id);
    if (!car || car.finished) return;
    car.receivedCommand = true;
    car.wasAbsent = false;
    car.lastCommandSeq = Math.max(car.lastCommandSeq, cmd.seq);
    this.lastCmdSeqByUser.set(cmd.user_id, Math.max(this.lastCmdSeqByUser.get(cmd.user_id) ?? 0, cmd.seq));

    switch (cmd.kind) {
      case 'pace_mode':
        if (
          cmd.payload.paceMode === 'conservar' ||
          cmd.payload.paceMode === 'normal' ||
          cmd.payload.paceMode === 'empujar'
        ) {
          car.paceMode = cmd.payload.paceMode;
        }
        break;
      case 'pit_request':
        if (!car.inPit) car.pitRequested = true;
        break;
      case 'pit_cancel':
        if (!car.inPit) car.pitRequested = false;
        break;
      case 'set_next_compound':
        if (
          cmd.payload.compound === 'S' ||
          cmd.payload.compound === 'M' ||
          cmd.payload.compound === 'H' ||
          cmd.payload.compound === 'W'
        ) {
          car.nextCompound = cmd.payload.compound;
        }
        break;
      case 'set_refuel':
        if (
          cmd.payload.refuelTargetLiters === 0 ||
          cmd.payload.refuelTargetLiters === 50 ||
          cmd.payload.refuelTargetLiters === 75 ||
          cmd.payload.refuelTargetLiters === 100
        ) {
          car.refuelTargetLiters = cmd.payload.refuelTargetLiters;
        }
        break;
    }
  }

  /**
   * Advance the authoritative simulation by exactly 1 fixed tick (SIM_DT_MS).
   * Returns newly emitted events during this tick.
   */
  step(commandsForTick: LeagueRaceCommandRecord[] = []): LeagueRaceEvent[] {
    if (this.finishedAll) return [];
    const emitted: LeagueRaceEvent[] = [];
    const prevEventCount = this.events.length;
    const prevLastId = this.events[this.events.length - 1]?.id;

    this.tick += 1;
    this.simElapsedMs = this.tick * SIM_DT_MS;
    const dtSec = SIM_DT_MS / 1000;

    // 1. Apply accepted player commands for this exact tick ordered by seq
    const orderedCmds = [...commandsForTick].sort((a, b) => a.seq - b.seq);
    for (const cmd of orderedCmds) {
      this.applyCommand(cmd);
    }

    // 2. Deterministic weather transitions
    for (const wStep of this.weatherSchedule) {
      if (wStep.tick === this.tick && wStep.weather !== this.weather) {
        this.weather = wStep.weather;
        const label =
          wStep.weather === 'lluvia'
            ? '¡Empieza a llover en el circuito! Los neumáticos de lluvia (W) son decisivos.'
            : 'Nubes densas cubren el trazado. Temperatura de pista bajando.';
        this.pushEvent('weather_change', undefined, label);
      }
    }

    const totalLaps = this.record.total_laps;
    const maxSafetyMs = totalLaps * this.simLapSecondsBase * 1000 * 1.9 + 60_000;

    // 3. Step each car
    for (const car of this.cars) {
      if (car.finished || car.dnf) continue;

      // Default strategy autopilot for absent players (or un-commanded cars)
      if (!car.receivedCommand && !car.inPit && !car.pitRequested) {
        const compInfo = COMPOUND_PARAMS[car.compound];
        const wrongTyreForRain = this.weather === 'lluvia' && car.compound !== 'W';
        const wrongTyreForDry = this.weather !== 'lluvia' && car.compound === 'W';
        const lapsLeft = Math.max(0, totalLaps - car.lap);
        if (lapsLeft >= 2 && (car.tyreWear <= compInfo.cliffWear + 4 || car.fuelLiters <= 12 || wrongTyreForRain || wrongTyreForDry)) {
          car.nextCompound = this.weather === 'lluvia' ? 'W' : lapsLeft <= 5 ? 'S' : lapsLeft <= 9 ? 'M' : 'H';
          car.refuelTargetLiters = lapsLeft <= 5 ? 50 : lapsLeft <= 9 ? 75 : 100;
          car.pitRequested = true;
        }
        car.paceMode = car.tyreWear < 38 ? 'conservar' : 'normal';
      }

      // Handle authoritative pit lane states via shared pitStopPhysics
      if (car.inPit && car.pitPhase !== 'none') {
        const teammateInBox = this.cars.some(
          (other) =>
            other.userId !== car.userId &&
            !other.dnf &&
            !other.finished &&
            other.pitSlotIndex === car.pitSlotIndex &&
            (other.pitPhase === 'stopped' ||
              (other.pitPhase === 'braking' && other.pitProgress > car.pitProgress))
        );
        const outcome = stepPitLanePhase(car, {
          dtSec,
          baseLapRate: 1 / this.simLapSecondsBase,
          pitSpanDist: car.pitSpanDist,
          teammateInBox,
          pitSpec: this.pitLaneSpec,
        });
        car.pitTimerMs = Math.max(0, Math.round((car.pitStopDurationSec - car.pitStopElapsedSec) * 1000));

        if (outcome.fitTyresNow) {
          car.compound = car.nextCompound;
          car.tyreWear = 100;
          if (car.refuelTargetLiters > car.fuelLiters) {
            car.fuelLiters = car.refuelTargetLiters;
          }
        }
        if (outcome.completedStopNow) {
          car.pitStops += 1;
          car.pitFumbleSec = 0;
          car.pitFumbleWheel = null;
          this.pushEvent(
            'pit_out',
            car.userId,
            `${car.teamName} sale de boxes con compuesto ${car.compound}.`
          );
        }
        if (outcome.exitedPitNow) {
          car.inPit = false;
          car.totalProgress = Number((car.pitStartTotalDist + car.pitSpanDist).toFixed(5));
        } else {
          car.totalProgress = Number(
            (car.pitStartTotalDist + Math.min(1, car.pitProgress) * car.pitSpanDist).toFixed(5)
          );
        }
        const nextLap = Math.floor(car.totalProgress);
        if (nextLap > car.lap) {
          car.lap = nextLap;
          car.lapStartMs = this.simElapsedMs;
        }
        car.progress = Number((car.totalProgress - Math.floor(car.totalProgress)).toFixed(4));
        continue;
      }

      // Compute deterministic lap pace
      const comp = COMPOUND_PARAMS[car.compound];
      const pace = PACE_MODE_PARAMS[car.paceMode];
      const skillMult = 0.94 + (Math.max(40, Math.min(100, car.driverPace)) - 50) * 0.0022;
      const carBonusMult = 1 + Math.max(-0.04, Math.min(0.05, car.carBonusSec * 0.014));
      const wearPenaltyMult =
        car.tyreWear >= comp.cliffWear
          ? 0.94 + (car.tyreWear / 100) * 0.06
          : 0.78 + (car.tyreWear / comp.cliffWear) * 0.16;
      const fuelPenaltyMult = 1 - Math.max(0, car.fuelLiters - 20) * 0.00055;
      const weatherMult =
        this.weather === 'lluvia'
          ? car.compound === 'W'
            ? 0.95
            : 0.78
          : car.compound === 'W'
            ? 0.87
            : this.weather === 'nublado'
              ? 0.992
              : 1.0;
      const emptyFuelMult = car.fuelLiters <= 0.1 ? 0.58 : 1.0;
      // Subtle deterministic micro-variance per tick (no client randomness)
      const jitter = 0.985 + this.rng() * 0.03;

      const totalSpeedMult =
        comp.paceMult *
        pace.speedMult *
        skillMult *
        carBonusMult *
        car.setupPenaltyFactor *
        wearPenaltyMult *
        fuelPenaltyMult *
        weatherMult *
        emptyFuelMult *
        jitter;

      const dProgress = (dtSec / this.simLapSecondsBase) * totalSpeedMult;
      const prevProgress = car.progress;
      const rawNextProgress = prevProgress + dProgress;

      // Wear & fuel burn scaled smoothly per tick
      const wearRate = comp.wearPerLap * pace.wearMult * (1 - Math.min(0.3, car.reliabilityMitigation * 0.3));
      car.tyreWear = Math.max(5, Number((car.tyreWear - dProgress * wearRate).toFixed(2)));
      car.fuelLiters = Math.max(0, Number((car.fuelLiters - dProgress * 7.8 * pace.fuelMult).toFixed(2)));

      // Smooth deterministic lateral weaving line
      car.lateralOffset = Number(
        (car.pitLaneBaseOffset * 0.65 + Math.sin(this.tick * 0.08 + car.gridPosition * 1.3) * 0.55).toFixed(2)
      );

      // Enter pit lane smoothly at track entry line if requested
      const crossedPitEntry = prevProgress < this.pitEntryTrackT && rawNextProgress >= this.pitEntryTrackT;
      if (car.pitRequested && crossedPitEntry && car.lap >= 1 && car.lap < totalLaps) {
        const crewLevel = Math.max(1, Math.min(5, 2.2 + car.reliabilityMitigation * 4.5));
        const refuelAdd = Math.max(0, car.refuelTargetLiters - car.fuelLiters);
        const plan = computeStationaryStopPlan({
          crewLevel,
          reliabilityLevel: Math.max(1, Math.min(5, Math.round(1 + car.reliabilityMitigation * 6))),
          refuelExtraSec: refuelAdd > 0 ? Math.min(1.8, (refuelAdd / 100) * 1.6) : 0,
          rng: this.rng,
        });
        car.pitRequested = false;
        car.inPit = true;
        car.pitPhase = 'entering';
        car.pitProgress = 0;
        car.pitStartTotalDist = car.lap + this.pitEntryTrackT;
        car.pitSpanDist = this.pitSpanDist;
        car.pitStopDurationSec = plan.durationSec;
        car.pitStopElapsedSec = 0;
        car.pitTyresFitted = false;
        car.pitDoubleStackWait = false;
        car.pitFumbleSec = plan.fumbleSec;
        car.pitFumbleWheel = plan.fumbleWheel;
        car.pitTimerMs = Math.round(plan.durationSec * 1000);
        car.progress = this.pitEntryTrackT;
        car.totalProgress = Number(car.pitStartTotalDist.toFixed(5));
        this.pushEvent('pit_in', car.userId, `${car.teamName} entra a boxes.`);
        continue;
      }

      if (rawNextProgress >= 1.0) {
        const crossed = prevProgress < 1.0;
        car.progress = rawNextProgress - 1.0;
        if (crossed) {
          if (car.lap >= 1) {
            const lapMs = Math.max(12_000, this.simElapsedMs - car.lapStartMs);
            car.lastLapMs = lapMs;
            if (car.bestLapMs === null || lapMs < car.bestLapMs) {
              car.bestLapMs = lapMs;
            }
            if (this.fastestLapMsOverall === null || lapMs < this.fastestLapMsOverall) {
              this.fastestLapMsOverall = lapMs;
              this.fastestLapUserId = car.userId;
              this.pushEvent(
                'fastest_lap',
                car.userId,
                `Vuelta rápida: ${car.teamName} (${(lapMs / 1000).toFixed(3)}s)`
              );
            }
          }
          car.lapStartMs = this.simElapsedMs;
          car.lap += 1;
        }
      } else {
        car.progress = rawNextProgress;
      }

      car.totalProgress = Number((car.lap + car.progress).toFixed(5));

      if (car.lap > totalLaps || (car.lap === totalLaps && car.progress >= 0.02)) {
        car.finished = true;
        car.finishTimeMs = this.simElapsedMs;
        car.lap = totalLaps;
        car.progress = 0;
        car.totalProgress = totalLaps + (10_000_000 - this.simElapsedMs) / 10_000_000;
        this.pushEvent(
          'finish',
          car.userId,
          `${car.teamName} cruza la bandera a cuadros.`
        );
      }
    }

    // Safety finish guard if somehow stuck
    if (this.simElapsedMs >= maxSafetyMs) {
      for (const car of this.cars) {
        if (!car.finished && !car.dnf) {
          car.finished = true;
          car.finishTimeMs = this.simElapsedMs;
        }
      }
    }

    // 4. Sort standings deterministically
    this.cars.sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity);
      }
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
      return b.totalProgress - a.totalProgress || a.gridPosition - b.gridPosition;
    });

    const leader = this.cars[0];
    this.cars.forEach((car, idx) => {
      const nextPos = idx + 1;
      car.position = nextPos;
      if (idx === 0 || !leader) {
        car.gapMs = 0;
      } else if (car.finished && leader.finished) {
        car.gapMs = Math.max(0, (car.finishTimeMs ?? 0) - (leader.finishTimeMs ?? 0));
      } else {
        const distDiff = Math.max(0, leader.totalProgress - car.totalProgress);
        car.gapMs = Math.round(distDiff * this.simLapSecondsBase * 1000);
      }
    });

    // Emit overtake event when lead or top battle changes (throttled)
    const nextOrderIds = this.cars.map((c) => c.userId);
    if (this.tick > 6) {
      for (let i = 0; i < Math.min(3, nextOrderIds.length); i++) {
        const id = nextOrderIds[i];
        const prevIdx = this.prevOrderIds.indexOf(id);
        if (prevIdx > i) {
          const overtaker = this.cars[i];
          const passed = this.cars[i + 1];
          if (overtaker && passed && !passed.inPit && !overtaker.inPit) {
            this.pushEvent(
              'overtake',
              overtaker.userId,
              `${overtaker.teamName} adelanta a ${passed.teamName} por P${i + 1}.`
            );
            break;
          }
        }
      }
    }
    this.prevOrderIds = nextOrderIds;

    // 5. Check completion
    if (this.cars.length > 0 && this.cars.every((c) => c.finished || c.dnf)) {
      this.finishedAll = true;
      const winner = this.cars[0];
      this.pushEvent(
        'race_finished',
        winner?.userId,
        `¡Bandera a cuadros! Victoria de ${winner?.teamName ?? '—'} (${winner?.managerName ?? '—'}).`
      );
    }

    // Collect newly emitted events
    if (this.events.length > 0 && this.events[this.events.length - 1].id !== prevLastId) {
      if (prevLastId) {
        const idx = this.events.findIndex((e) => e.id === prevLastId);
        if (idx >= 0) {
          for (let i = idx + 1; i < this.events.length; i++) emitted.push(this.events[i]);
        }
      } else if (prevEventCount === 0) {
        emitted.push(...this.events);
      }
    }
    return emitted;
  }

  /**
   * Fast-forward deterministically up to targetTick using persisted command log.
   */
  replayToTick(targetTick: number, commands: LeagueRaceCommandRecord[]): void {
    const byTick = new Map<number, LeagueRaceCommandRecord[]>();
    for (const cmd of commands) {
      const safeTick = Math.max(1, cmd.tick);
      const bucket = byTick.get(safeTick) ?? [];
      bucket.push(cmd);
      byTick.set(safeTick, bucket);
    }
    while (this.tick < targetTick && !this.finishedAll) {
      const nextTick = this.tick + 1;
      this.step(byTick.get(nextTick));
    }
  }

  getPublicCars(): LeagueRaceCarSnapshot[] {
    return this.cars.map((c) => ({
      userId: c.userId,
      managerName: c.managerName,
      teamName: c.teamName,
      teamColor: c.teamColor,
      secondaryColor: c.secondaryColor,
      accentColor: c.accentColor,
      number: c.number,
      driverName: c.driverName,
      position: c.position,
      gridPosition: c.gridPosition,
      lap: c.lap,
      progress: Number(c.progress.toFixed(4)),
      totalProgress: Number(c.totalProgress.toFixed(5)),
      lateralOffset: c.lateralOffset,
      gapMs: c.gapMs,
      compound: c.compound,
      nextCompound: c.nextCompound,
      tyreWear: Math.round(c.tyreWear),
      fuelLiters: Number(c.fuelLiters.toFixed(1)),
      refuelTargetLiters: c.refuelTargetLiters,
      paceMode: c.paceMode,
      inPit: c.inPit,
      pitPhase: c.pitPhase,
      pitProgress: Number(c.pitProgress.toFixed(3)),
      pitBoxT: Number(c.pitBoxT.toFixed(3)),
      pitStopDurationSec: c.pitStopDurationSec,
      pitStopElapsedSec: Number(c.pitStopElapsedSec.toFixed(2)),
      pitDoubleStackWait: c.pitDoubleStackWait,
      pitFumbleSec: c.pitFumbleSec,
      pitFumbleWheel: c.pitFumbleWheel,
      pitRequested: c.pitRequested,
      pitStops: c.pitStops,
      bestLapMs: c.bestLapMs,
      lastLapMs: c.lastLapMs,
      finished: c.finished,
      finishTimeMs: c.finishTimeMs,
      dnf: c.dnf,
      wasAbsent: c.wasAbsent,
    }));
  }

  buildSnapshot(forUserId: string | null, serverNowUtc = Date.now()): LeagueRaceSnapshot {
    const summary = toLeagueRaceSummary({
      ...this.record,
      last_tick: this.tick,
      sim_elapsed_ms: this.simElapsedMs,
      status: this.finishedAll ? 'finished' : this.record.status,
    });
    return {
      race: summary,
      weather: this.weather,
      cars: this.getPublicCars(),
      events: this.events.slice(-25),
      yourLastCmdSeq: forUserId ? this.lastCmdSeqByUser.get(forUserId) ?? 0 : 0,
      serverNowUtc,
    };
  }

  buildResult(finishedAtUtc = Date.now()): LeagueRaceResult {
    const standings: LeagueRaceStandingResult[] = this.cars.map((car) => ({
      userId: car.userId,
      managerName: car.managerName,
      teamName: car.teamName,
      teamColor: car.teamColor,
      position: car.position,
      gridPosition: car.gridPosition,
      lapsCompleted: car.lap,
      totalTimeMs: car.finishTimeMs ?? this.simElapsedMs,
      gapMs: car.gapMs,
      bestLapMs: car.bestLapMs,
      pitStops: car.pitStops,
      pointsAwarded: RACE_PTS_TABLE[car.position] ?? 0,
      fastestLap: this.fastestLapUserId === car.userId,
      wasAbsent: car.wasAbsent,
      dnf: car.dnf,
    }));

    return {
      raceId: this.record.id,
      leagueId: this.record.league_id,
      seasonNumber: this.record.season_number,
      roundNumber: this.record.round_number,
      circuitId: this.record.circuit_id,
      finishedAtUtc,
      simVersion: this.record.sim_version,
      rngSeed: this.record.rng_seed,
      standings,
      fastestLapUserId: this.fastestLapUserId,
      eventsSummary: this.events.slice(-40),
    };
  }
}
