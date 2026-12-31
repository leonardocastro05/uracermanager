import type { LeagueRaceCarSnapshot } from '../types';
import type { RaceCarSnapshotEntry, RaceSimSnapshot } from '../components/RaceTrack3D';

export const ONLINE_INTERP_DELAY_MS = 750;
export const ONLINE_MAX_EXTRAPOLATION_MS = 350;
export const ONLINE_RESYNC_GAP_MS = 2500;
const MAX_BUFFER_SIZE = 14;

export interface BufferedRaceTick {
  raceId: string;
  tick: number;
  simElapsedMs: number;
  serverNowUtc: number;
  carsById: Record<string, RaceCarSnapshotEntry>;
}

export function shortestWrapDelta(from: number, to: number): number {
  let d = ((to - from) % 1 + 1.5) % 1 - 0.5;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

export function deterministicPitBoxT(gridPosition: number): number {
  const slot = Math.max(0, (gridPosition - 1) % 10);
  return Number((0.24 + slot * 0.055).toFixed(3));
}

function buildCarsMap(
  cars: LeagueRaceCarSnapshot[],
  prevSnap: BufferedRaceTick | null,
  dtSec: number
): Record<string, RaceCarSnapshotEntry> {
  const map: Record<string, RaceCarSnapshotEntry> = {};
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const prev = prevSnap?.carsById[c.userId];
    let speedNorm = c.finished ? 0.25 : 0.85;
    if (c.inPit && c.pitPhase === 'stopped') {
      speedNorm = 0;
    } else if (c.inPit) {
      speedNorm = 0.28;
    } else if (prev && !prev.inPit && dtSec > 0.05) {
      const dp = shortestWrapDelta(prev.progress, c.progress);
      // Online laps run ~21-24s wall-clock (~0.045 progress/s baseline)
      speedNorm = Math.max(0.15, Math.min(1.08, dp / dtSec / 0.046));
    }

    map[c.userId] = {
      progress: c.progress,
      lateralOffset: c.lateralOffset,
      pitProgress: c.pitProgress,
      inPit: c.inPit,
      pitPhase: c.inPit ? (c.pitPhase === 'none' ? 'entering' : c.pitPhase) : 'none',
      pitBoxT: typeof c.pitBoxT === 'number' ? c.pitBoxT : deterministicPitBoxT(c.gridPosition),
      pitStopDurationSec: c.pitStopDurationSec,
      pitStopElapsedSec: c.pitStopElapsedSec,
      pitDoubleStackWait: c.pitDoubleStackWait,
      pitFumbleSec: c.pitFumbleSec,
      pitFumbleWheel: c.pitFumbleWheel,
      drsActive: !c.inPit && !c.finished && c.paceMode === 'empujar',
      speedNorm,
      // NaN signals RaceTrack3D to derive crisp steering directly from track curvature
      steerTarget: Number.NaN,
      tyreCompound: c.compound,
      tyreWear: c.tyreWear,
    };
  }
  return map;
}

export class OnlineRaceSnapshotBuffer {
  private raceId: string | null = null;
  private buffer: BufferedRaceTick[] = [];
  private renderSimMs = 0;
  private initialized = false;
  private lastSamplePerfMs = 0;
  private forceResync = false;
  private hiddenAtPerfMs: number | null = null;
  private extrapPool: Record<string, RaceCarSnapshotEntry> = {};
  private outSnapshot: RaceSimSnapshot = {
    prev: {},
    curr: {},
    alpha: 1,
    simTimeSec: 0,
    speedMult: 1,
  };

  reset(raceId: string | null = null): void {
    this.raceId = raceId;
    this.buffer = [];
    this.renderSimMs = 0;
    this.initialized = false;
    this.lastSamplePerfMs = 0;
    this.forceResync = false;
    this.hiddenAtPerfMs = null;
    this.extrapPool = {};
    this.outSnapshot = {
      prev: {},
      curr: {},
      alpha: 1,
      simTimeSec: 0,
      speedMult: 1,
    };
  }

  onVisibilityChange(hidden: boolean, nowPerfMs: number): void {
    if (hidden) {
      this.hiddenAtPerfMs = nowPerfMs;
    } else if (this.hiddenAtPerfMs !== null) {
      if (nowPerfMs - this.hiddenAtPerfMs > 1200) {
        this.forceResync = true;
      }
      this.hiddenAtPerfMs = null;
      this.lastSamplePerfMs = nowPerfMs;
    }
  }

  push(
    raceId: string,
    tick: number,
    simElapsedMs: number,
    serverNowUtc: number,
    cars: LeagueRaceCarSnapshot[]
  ): void {
    if (this.raceId !== raceId) {
      this.reset(raceId);
    }
    if (cars.length === 0) return;

    // Deduplicate identical tick or discard stale snapshots far behind buffer
    const existingIdx = this.buffer.findIndex((b) => b.tick === tick);
    if (existingIdx >= 0) return;

    const latest = this.buffer[this.buffer.length - 1] ?? null;
    if (latest && simElapsedMs < latest.simElapsedMs - 5000) {
      // Server restarted or reset timeline -> resync cleanly
      this.reset(raceId);
    }

    const prevSnap =
      latest && simElapsedMs > latest.simElapsedMs
        ? latest
        : this.buffer.filter((b) => b.simElapsedMs < simElapsedMs).pop() ?? null;
    const dtSec = prevSnap ? Math.max(0.05, (simElapsedMs - prevSnap.simElapsedMs) / 1000) : 0.5;

    const entry: BufferedRaceTick = {
      raceId,
      tick,
      simElapsedMs,
      serverNowUtc,
      carsById: buildCarsMap(cars, prevSnap, dtSec),
    };

    this.buffer.push(entry);
    if (this.buffer.length > 1 && this.buffer[this.buffer.length - 2].simElapsedMs > simElapsedMs) {
      this.buffer.sort((a, b) => a.simElapsedMs - b.simElapsedMs || a.tick - b.tick);
    }
    if (this.buffer.length > MAX_BUFFER_SIZE) {
      this.buffer.splice(0, this.buffer.length - MAX_BUFFER_SIZE);
    }
  }

  getBufferDepth(): number {
    return this.buffer.length;
  }

  getRenderSimMs(): number {
    return this.renderSimMs;
  }

  sample(nowPerfMs: number): RaceSimSnapshot | null {
    const len = this.buffer.length;
    if (len === 0) return null;

    const dtMs =
      this.lastSamplePerfMs > 0
        ? Math.max(0, Math.min(100, nowPerfMs - this.lastSamplePerfMs))
        : 16.67;
    this.lastSamplePerfMs = nowPerfMs;

    const oldest = this.buffer[0];
    const latest = this.buffer[len - 1];

    if (len === 1) {
      this.renderSimMs = latest.simElapsedMs;
      this.initialized = true;
      this.forceResync = false;
      this.outSnapshot.prev = latest.carsById;
      this.outSnapshot.curr = latest.carsById;
      this.outSnapshot.alpha = 1;
      this.outSnapshot.simTimeSec = this.renderSimMs / 1000;
      this.outSnapshot.speedMult = 1;
      return this.outSnapshot;
    }

    const targetSimMs = Math.max(oldest.simElapsedMs, latest.simElapsedMs - ONLINE_INTERP_DELAY_MS);
    const gapToTarget = targetSimMs - this.renderSimMs;

    if (!this.initialized || this.forceResync || Math.abs(gapToTarget) > ONLINE_RESYNC_GAP_MS) {
      this.renderSimMs = targetSimMs;
      this.initialized = true;
      this.forceResync = false;
    } else {
      // Gentle playback rate steering keeps buffer cushion centered without rubber-banding
      const rate = Math.max(0.9, Math.min(1.1, 1 + gapToTarget * 0.00045));
      this.renderSimMs += dtMs * rate;
    }

    // Clamp cleanly to [oldest, latest + MAX_EXTRAPOLATION_MS]
    const hardMax = latest.simElapsedMs + ONLINE_MAX_EXTRAPOLATION_MS;
    if (this.renderSimMs > hardMax) {
      this.renderSimMs = hardMax;
    } else if (this.renderSimMs < oldest.simElapsedMs) {
      this.renderSimMs = oldest.simElapsedMs;
    }

    // Case A: Render time is within buffered range -> exact linear interpolation
    if (this.renderSimMs <= latest.simElapsedMs) {
      let prevIdx = 0;
      for (let i = 0; i < len - 1; i++) {
        if (this.buffer[i + 1].simElapsedMs >= this.renderSimMs) {
          prevIdx = i;
          break;
        }
      }
      const prevSnap = this.buffer[prevIdx];
      const nextSnap = this.buffer[prevIdx + 1];
      const span = Math.max(1, nextSnap.simElapsedMs - prevSnap.simElapsedMs);
      const alpha = Math.max(0, Math.min(1, (this.renderSimMs - prevSnap.simElapsedMs) / span));

      this.outSnapshot.prev = prevSnap.carsById;
      this.outSnapshot.curr = nextSnap.carsById;
      this.outSnapshot.alpha = alpha;
      this.outSnapshot.simTimeSec = this.renderSimMs / 1000;
      this.outSnapshot.speedMult = 1;
      return this.outSnapshot;
    }

    // Case B: Packet slightly delayed -> bounded smooth extrapolation from last two ticks
    const beforeLatest = this.buffer[len - 2];
    const span = Math.max(1, latest.simElapsedMs - beforeLatest.simElapsedMs);
    const overMs = Math.min(ONLINE_MAX_EXTRAPOLATION_MS, this.renderSimMs - latest.simElapsedMs);
    const extrapRatio = overMs / span;

    const currIds = Object.keys(latest.carsById);
    for (let i = 0; i < currIds.length; i++) {
      const id = currIds[i];
      const c = latest.carsById[id];
      const p = beforeLatest.carsById[id];
      let target = this.extrapPool[id];
      if (!target) {
        target = { ...c };
        this.extrapPool[id] = target;
      }

      if (p && !c.inPit && !p.inPit) {
        const dp = shortestWrapDelta(p.progress, c.progress);
        const safeDp = dp >= 0 && dp < 0.08 ? dp : 0;
        const nextP = ((c.progress + safeDp * extrapRatio) % 1 + 1) % 1;
        const dLat = c.lateralOffset - p.lateralOffset;
        target.progress = nextP;
        target.lateralOffset = c.lateralOffset + dLat * Math.min(0.6, extrapRatio);
        target.pitProgress = c.pitProgress;
        target.inPit = false;
        target.pitPhase = 'none';
        target.pitBoxT = c.pitBoxT;
        target.pitStopDurationSec = c.pitStopDurationSec;
        target.pitStopElapsedSec = c.pitStopElapsedSec;
        target.pitDoubleStackWait = c.pitDoubleStackWait;
        target.pitFumbleSec = c.pitFumbleSec;
        target.pitFumbleWheel = c.pitFumbleWheel;
        target.drsActive = c.drsActive;
        target.speedNorm = c.speedNorm;
        target.steerTarget = c.steerTarget;
        target.tyreCompound = c.tyreCompound;
        target.tyreWear = c.tyreWear;
      } else {
        target.progress = c.progress;
        target.lateralOffset = c.lateralOffset;
        target.pitProgress = c.pitProgress;
        target.inPit = c.inPit;
        target.pitPhase = c.pitPhase;
        target.pitBoxT = c.pitBoxT;
        target.pitStopDurationSec = c.pitStopDurationSec;
        target.pitStopElapsedSec = c.pitStopElapsedSec;
        target.pitDoubleStackWait = c.pitDoubleStackWait;
        target.pitFumbleSec = c.pitFumbleSec;
        target.pitFumbleWheel = c.pitFumbleWheel;
        target.drsActive = c.drsActive;
        target.speedNorm = c.speedNorm;
        target.steerTarget = c.steerTarget;
        target.tyreCompound = c.tyreCompound;
        target.tyreWear = c.tyreWear;
      }
    }

    this.outSnapshot.prev = latest.carsById;
    this.outSnapshot.curr = this.extrapPool;
    this.outSnapshot.alpha = 1;
    this.outSnapshot.simTimeSec = this.renderSimMs / 1000;
    this.outSnapshot.speedMult = 1;
    return this.outSnapshot;
  }

  sampleCarPose(carId: string): { progress: number; lateralOffset: number; pitProgress: number; inPit: boolean } | null {
    const snap = this.outSnapshot;
    const prev = snap.prev[carId];
    const curr = snap.curr[carId];
    if (!curr) return null;
    if (!prev) {
      return {
        progress: curr.progress,
        lateralOffset: curr.lateralOffset,
        pitProgress: curr.pitProgress,
        inPit: curr.inPit,
      };
    }
    if (curr.inPit && prev.inPit) {
      return {
        progress: curr.progress,
        lateralOffset: curr.lateralOffset,
        pitProgress: prev.pitProgress + (curr.pitProgress - prev.pitProgress) * snap.alpha,
        inPit: true,
      };
    }
    if (curr.inPit) {
      return {
        progress: curr.progress,
        lateralOffset: curr.lateralOffset,
        pitProgress: curr.pitProgress,
        inPit: true,
      };
    }
    const dp = shortestWrapDelta(prev.progress, curr.progress);
    return {
      progress: ((prev.progress + dp * snap.alpha) % 1 + 1) % 1,
      lateralOffset: prev.lateralOffset + (curr.lateralOffset - prev.lateralOffset) * snap.alpha,
      pitProgress: curr.pitProgress,
      inPit: false,
    };
  }
}
