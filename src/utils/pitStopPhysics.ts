import { DEFAULT_PIT_LANE_SPEC, type PitLaneSpec } from '../three/pitLanePath';

export type PitPhase = 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
export type PitWheelId = 'FL' | 'FR' | 'RL' | 'RR';

export const PIT_DOUBLE_STACK_WAIT_GAP = 0.068;
export const PIT_BRAKING_WINDOW = 0.11;
export const PIT_TYRE_FIT_FRACTION = 0.58;
export const PIT_SPEED_LIMIT_FACTOR = 0.54;

export interface PitStopPlanInput {
  crewLevel: number; // 1..5 (offline: strategist stars, online: team crew rating)
  reliabilityLevel: number; // 1..5+
  refuelExtraSec?: number;
  swapExtraSec?: number;
  disciplineExtraSec?: number;
  rng: () => number;
}

export interface PitStopPlan {
  durationSec: number;
  baseStopSec: number;
  fumbleSec: number;
  fumbleWheel: PitWheelId | null;
}

const WHEELS: PitWheelId[] = ['FL', 'FR', 'RL', 'RR'];

/**
 * Computes deterministic stationary pit stop time:
 * - Tyre-only base stop strictly within [2.0s, 4.0s], improved by crew level.
 * - Rare stuck-wheel-nut mistake (fumble) whose probability decreases with crew & reliability level.
 * - Refuel/swap extras apply on top for GT/Endurance/online refuelling rules.
 */
export function computeStationaryStopPlan(input: PitStopPlanInput): PitStopPlan {
  const crew = Math.max(1, Math.min(5, input.crewLevel));
  const rel = Math.max(1, Math.min(5, input.reliabilityLevel));

  // Level 5 crew ~2.19s | Level 3 crew ~2.87s | Level 1 crew ~3.55s
  const baseCrewSec = 3.55 - (crew - 1) * 0.34;
  const variance = (input.rng() - 0.5) * 0.34;
  const baseTyreSec = Math.max(2.0, Math.min(4.0, baseCrewSec + variance));

  const fumbleChance =
    crew >= 4.5
      ? 0.015
      : crew >= 3.5
        ? 0.028
        : rel >= 4
          ? 0.035
          : rel >= 2
            ? 0.055
            : 0.085;

  let fumbleSec = 0;
  let fumbleWheel: PitWheelId | null = null;
  if (input.rng() < fumbleChance) {
    fumbleSec = Number((0.9 + input.rng() * 0.55).toFixed(2));
    fumbleWheel = WHEELS[Math.floor(input.rng() * WHEELS.length) % WHEELS.length];
  }

  const extras =
    Math.max(0, input.disciplineExtraSec ?? 0) +
    Math.max(0, input.refuelExtraSec ?? 0) +
    Math.max(0, input.swapExtraSec ?? 0);

  const durationSec = Number((baseTyreSec + fumbleSec + extras).toFixed(2));
  return {
    durationSec,
    baseStopSec: Number((baseTyreSec + extras).toFixed(2)),
    fumbleSec,
    fumbleWheel,
  };
}

export interface PitStepState {
  pitPhase: PitPhase;
  pitProgress: number;
  pitBoxT: number;
  pitStopDurationSec: number;
  pitStopElapsedSec: number;
  pitTyresFitted: boolean;
  pitDoubleStackWait: boolean;
}

export interface PitStepParams {
  dtSec: number;
  baseLapRate: number;
  pitSpanDist: number;
  teammateInBox: boolean;
  pitSpec?: PitLaneSpec;
}

export interface PitStepOutcome {
  fitTyresNow: boolean;
  completedStopNow: boolean;
  exitedPitNow: boolean;
  speedNorm: number; // Normalized lane speed for cockpit/audio feel (0 = stationary)
}

/**
 * Advances one car through the shared pit lane state machine (used identically offline & online):
 * - entering: brakes smoothly down into the 80 km/h speed limit line
 * - braking: holds 80 km/h limiter, checks teammate double-stack wait, decelerates smoothly into box
 * - stopped: stationary in the box until pitStopDurationSec elapses (fits tyres at 58%)
 * - exiting: accelerates out of the box, holds 80 km/h past END 80 line, merges smoothly onto track
 */
export function stepPitLanePhase(
  state: PitStepState,
  params: PitStepParams
): PitStepOutcome {
  const spec = params.pitSpec ?? DEFAULT_PIT_LANE_SPEC;
  const pitFastRate =
    (params.baseLapRate / Math.max(0.06, params.pitSpanDist)) * PIT_SPEED_LIMIT_FACTOR;

  let fitTyresNow = false;
  let completedStopNow = false;
  let exitedPitNow = false;
  let speedNorm = 0.28;

  if (state.pitPhase === 'entering') {
    const enterLimit = Math.max(0.04, Math.min(spec.speedLimitStartT, state.pitBoxT - PIT_BRAKING_WINDOW));
    // Slightly faster before crossing the 80 km/h limiter line, smoothly decelerating to 1.0x limiter speed
    const preLimiterBoost =
      state.pitProgress < spec.speedLimitStartT
        ? 1.0 + 0.35 * (1 - state.pitProgress / Math.max(0.01, spec.speedLimitStartT))
        : 1.0;
    state.pitProgress += pitFastRate * preLimiterBoost * params.dtSec;
    speedNorm = 0.28 * preLimiterBoost;
    if (state.pitProgress >= enterLimit) {
      state.pitPhase = 'braking';
    }
  } else if (state.pitPhase === 'braking') {
    if (params.teammateInBox && state.pitProgress >= state.pitBoxT - PIT_DOUBLE_STACK_WAIT_GAP) {
      state.pitDoubleStackWait = true;
      speedNorm = 0;
    } else {
      state.pitDoubleStackWait = false;
      const distToBox = Math.max(0.001, state.pitBoxT - state.pitProgress);
      const decelFactor = Math.max(0.18, Math.min(1, distToBox / PIT_BRAKING_WINDOW));
      state.pitProgress += pitFastRate * decelFactor * params.dtSec;
      speedNorm = 0.28 * decelFactor;
      if (state.pitProgress >= state.pitBoxT - 0.002) {
        state.pitProgress = state.pitBoxT;
        state.pitPhase = 'stopped';
        state.pitStopElapsedSec = 0;
        speedNorm = 0;
      }
    }
  } else if (state.pitPhase === 'stopped') {
    state.pitProgress = state.pitBoxT;
    state.pitStopElapsedSec += params.dtSec;
    speedNorm = 0;

    if (!state.pitTyresFitted && state.pitStopElapsedSec >= state.pitStopDurationSec * PIT_TYRE_FIT_FRACTION) {
      state.pitTyresFitted = true;
      fitTyresNow = true;
    }
    if (state.pitStopElapsedSec >= state.pitStopDurationSec) {
      state.pitPhase = 'exiting';
      completedStopNow = true;
      speedNorm = 0.08;
    }
  } else if (state.pitPhase === 'exiting') {
    const distFromBox = Math.max(0.01, state.pitProgress - state.pitBoxT);
    const accelFactor = Math.max(0.28, Math.min(1.0, 0.28 + distFromBox / 0.12));
    // Past the END 80 line, smoothly accelerate back toward racing speed while merging onto track
    const postLimiterBoost =
      state.pitProgress > spec.speedLimitEndT
        ? 1.0 +
          0.42 *
            ((state.pitProgress - spec.speedLimitEndT) /
              Math.max(0.01, 1 - spec.speedLimitEndT))
        : 1.0;
    state.pitProgress += pitFastRate * accelFactor * postLimiterBoost * params.dtSec;
    speedNorm = 0.28 * accelFactor * postLimiterBoost;
    if (state.pitProgress >= 1.0) {
      state.pitPhase = 'none';
      state.pitProgress = 0;
      exitedPitNow = true;
      speedNorm = 0.55;
    }
  }

  return { fitTyresNow, completedStopNow, exitedPitNow, speedNorm };
}

export interface JackLiftState {
  frontLift: number; // 0..1 normalized front jack height
  rearLift: number; // 0..1 normalized rear jack height
  liftY: number; // World-space vertical lift applied to car container
  pitchRad: number; // Nose pitch angle in radians (positive = nose up)
}

function smooth01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Computes front/rear jack elevation and chassis pitch during a stationary pit stop.
 * Shared between car/cockpit animation now (Step 3) and mechanic jack rigs (Step 4).
 */
export function computeJackLiftAndPitch(
  pitPhase: PitPhase | undefined,
  elapsedSec: number,
  durationSec: number
): JackLiftState {
  if (pitPhase !== 'stopped' || !Number.isFinite(durationSec) || durationSec <= 0.45) {
    return { frontLift: 0, rearLift: 0, liftY: 0, pitchRad: 0 };
  }

  const t = Math.max(0, Math.min(durationSec, elapsedSec));
  const dropStartF = Math.max(0.5, durationSec - 0.44);
  const dropEndF = Math.max(dropStartF + 0.14, durationSec - 0.24);
  const dropStartR = Math.max(0.56, durationSec - 0.34);
  const dropEndR = Math.max(dropStartR + 0.12, durationSec - 0.14);

  const frontUp = smooth01((t - 0.08) / 0.22);
  const frontDown = t >= dropStartF ? 1 - smooth01((t - dropStartF) / (dropEndF - dropStartF)) : 1;
  const frontLift = Math.max(0, Math.min(1, frontUp * frontDown));

  const rearUp = smooth01((t - 0.18) / 0.24);
  const rearDown = t >= dropStartR ? 1 - smooth01((t - dropStartR) / (dropEndR - dropStartR)) : 1;
  const rearLift = Math.max(0, Math.min(1, rearUp * rearDown));

  // Subtle suspension compression bounce right after the tyres hit the asphalt, settling to 0 at release
  let bounceY = 0;
  const bounceDur = Math.max(0.08, durationSec - dropEndR);
  const afterDrop = t - dropEndR;
  if (afterDrop > 0 && afterDrop < bounceDur) {
    const u = afterDrop / bounceDur;
    bounceY = -Math.sin(u * Math.PI) * 0.024 * (1 - u);
  }

  const avgLift = (frontLift + rearLift) * 0.5;
  const liftY = avgLift * 0.16 + bounceY;
  // Front higher than rear -> positive nose-up pitch
  const pitchRad = (frontLift - rearLift) * 0.024;

  return { frontLift, rearLift, liftY, pitchRad };
}

