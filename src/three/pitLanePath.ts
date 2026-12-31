export const PILOT_PIT_LANE_CIRCUITS = new Set<string>(['estados_unidos']);

export interface PitLaneSpec {
  upgraded: boolean;
  speedLimitKmh: number;
  entryTaperEndT: number;
  speedLimitStartT: number;
  boxStartT: number;
  boxEndT: number;
  boxLateralOffset: number;
  boxPullInSpan: number;
  boxPullOutSpan: number;
  boxHoldHalfSpan: number;
  speedLimitEndT: number;
  exitMergeStartT: number;
}

export const DEFAULT_PIT_LANE_SPEC: PitLaneSpec = {
  upgraded: false,
  speedLimitKmh: 80,
  entryTaperEndT: 0.12,
  speedLimitStartT: 0.14,
  boxStartT: 0.22,
  boxEndT: 0.78,
  boxLateralOffset: 3.15,
  boxPullInSpan: 0.095,
  boxPullOutSpan: 0.095,
  boxHoldHalfSpan: 0.0,
  speedLimitEndT: 0.86,
  exitMergeStartT: 0.88,
};

export const UPGRADED_PIT_LANE_SPEC: PitLaneSpec = {
  upgraded: true,
  speedLimitKmh: 80,
  entryTaperEndT: 0.13,
  speedLimitStartT: 0.14,
  boxStartT: 0.22,
  boxEndT: 0.78,
  // Clear lateral offset from fast lane so cars can pass safely while a car is stopped
  boxLateralOffset: 3.35,
  // Asymmetric turn-in/pull-out with flat straight plateau inside the box marks
  boxPullInSpan: 0.088,
  boxPullOutSpan: 0.082,
  boxHoldHalfSpan: 0.008,
  speedLimitEndT: 0.86,
  exitMergeStartT: 0.87,
};

export const ALL_UPGRADED_PIT_LANE_ENABLED = true;

export function getPitLaneSpecForCircuit(circuitId: string): PitLaneSpec {
  if (ALL_UPGRADED_PIT_LANE_ENABLED || PILOT_PIT_LANE_CIRCUITS.has(circuitId)) {
    return UPGRADED_PIT_LANE_SPEC;
  }
  return DEFAULT_PIT_LANE_SPEC;
}

export function getPitBoxTForSlot(slotIndex: number, spec: PitLaneSpec): number {
  const clamped = Math.max(0, Math.min(9, slotIndex));
  return spec.boxStartT + (clamped / 9) * (spec.boxEndT - spec.boxStartT);
}

function smootherStep(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Computes signed lateral offset (multiplied by pitAwaySign) for a car following
 * the pit lane curve toward/from its assigned pit box.
 * Guarantees:
 * - 0 offset on fast lane (entry, speed limit line, pass-through, exit merge)
 * - Smooth C2 S-curve angling into the box while braking
 * - Flat zero-yaw plateau while aligned squarely on the stop marks inside the box
 * - Smooth C2 S-curve angling back out into the fast lane while accelerating
 */
export function computePitBoxLateralOffset(
  tPit: number,
  boxT: number,
  pitAwaySign: 1 | -1,
  spec: PitLaneSpec
): number {
  const dt = tPit - boxT;
  const hold = spec.boxHoldHalfSpan;
  if (Math.abs(dt) <= hold) {
    return pitAwaySign * spec.boxLateralOffset;
  }

  if (dt < 0) {
    const startDelta = -hold - spec.boxPullInSpan;
    if (dt <= startDelta) return 0;
    const u = (dt - startDelta) / Math.max(0.001, spec.boxPullInSpan);
    return pitAwaySign * spec.boxLateralOffset * smootherStep(u);
  }

  const endDelta = hold + spec.boxPullOutSpan;
  if (dt >= endDelta) return 0;
  const u = 1 - (dt - hold) / Math.max(0.001, spec.boxPullOutSpan);
  return pitAwaySign * spec.boxLateralOffset * smootherStep(u);
}
