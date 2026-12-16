import { CircuitSpec, DisciplineId, TyreCompoundId } from '../types';

export interface TyreCompoundMeta {
  id: TyreCompoundId;
  label: string;
  color: string;
  textColor: string;
  paceBonus: number;
  wearPerLap: number;
}

export const TYRE_COMPOUND_META: Record<TyreCompoundId, TyreCompoundMeta> = {
  S: {
    id: 'S',
    label: 'BLANDO',
    color: '#ef4444',
    textColor: '#ffffff',
    paceBonus: 0.025,
    wearPerLap: 14.8,
  },
  M: {
    id: 'M',
    label: 'MEDIO',
    color: '#f59e0b',
    textColor: '#0f172a',
    paceBonus: 0.008,
    wearPerLap: 9.6,
  },
  H: {
    id: 'H',
    label: 'DURO',
    color: '#e2e8f0',
    textColor: '#0f172a',
    paceBonus: -0.007,
    wearPerLap: 6.2,
  },
  W: {
    id: 'W',
    label: 'LLUVIA',
    color: '#0ea5e9',
    textColor: '#ffffff',
    paceBonus: -0.022,
    wearPerLap: 10.4,
  },
};

export const ALL_COMPOUNDS: TyreCompoundId[] = ['S', 'M', 'H', 'W'];

export const HARD_TYRE_CLIFF_PCT = 50;
export const DEFAULT_TYRE_CLIFF_PCT = 24;

export function getTyreCliffThreshold(compound: TyreCompoundId): number {
  return compound === 'H' ? HARD_TYRE_CLIFF_PCT : DEFAULT_TYRE_CLIFF_PCT;
}

/**
 * Penalizaciones progresivas cuando el neumático entra en zona de caída ("cliff"):
 * - DURO (H): por debajo del 50% pierde velocidad punta, tracción en curvas y aceleración en rectas rápidamente,
 *   además de acelerar su desgaste para obligar a pasar por boxes.
 * - Resto (S/M/W): cliff clásico por debajo del 24%.
 */
export function getTyreCliffEffects(
  compound: TyreCompoundId,
  tyreWear: number,
  curvature = 0,
  isStraight = false
): {
  inCliff: boolean;
  speedPenalty: number;
  cornerTractionLoss: number;
  straightTractionLoss: number;
  wearMultiplier: number;
} {
  const threshold = getTyreCliffThreshold(compound);
  if (tyreWear >= threshold) {
    return {
      inCliff: false,
      speedPenalty: 0,
      cornerTractionLoss: 0,
      straightTractionLoss: 0,
      wearMultiplier: 1,
    };
  }

  if (compound === 'H') {
    const cliffDepth = Math.max(0, Math.min(1, (HARD_TYRE_CLIFF_PCT - tyreWear) / 42));
    const speedPenalty = -(0.022 * cliffDepth + 0.068 * Math.pow(cliffDepth, 1.35));
    const cornerTractionLoss =
      curvature > 0.12
        ? curvature * (0.045 * cliffDepth + 0.085 * Math.pow(cliffDepth, 1.25))
        : 0;
    const straightTractionLoss =
      (0.032 * cliffDepth + 0.052 * Math.pow(cliffDepth, 1.2)) * (isStraight ? 1.0 : 0.65);
    const wearMultiplier = 1 + cliffDepth * 0.65;
    return {
      inCliff: true,
      speedPenalty,
      cornerTractionLoss,
      straightTractionLoss,
      wearMultiplier,
    };
  }

  const ratio = Math.max(0, Math.min(1, 1 - tyreWear / DEFAULT_TYRE_CLIFF_PCT));
  return {
    inCliff: true,
    speedPenalty: -0.028 * ratio,
    cornerTractionLoss: curvature > 0.2 ? curvature * 0.025 * ratio : 0,
    straightTractionLoss: isStraight ? 0.014 * ratio : 0,
    wearMultiplier: 1 + ratio * 0.2,
  };
}

const TIER_LAP_MULTIPLIERS: Record<DisciplineId, number[]> = {
  monoplazas: [1.0, 1.42, 2.05],
  gt: [1.0, 1.38, 1.92, 2.65],
  resistencia: [1.18, 1.68, 2.42],
};

/**
 * Fuente única de verdad para el número real de vueltas de cada carrera:
 * - Categoría base (Tier 0): 11–13 vueltas según longitud del circuito.
 * - Ascensos de categoría: escalado exponencial de vueltas.
 */
export function getActualRaceLaps(
  circuit: CircuitSpec,
  discipline: DisciplineId,
  seriesTierIndex: number,
  totalLapsOverride?: number
): number {
  if (typeof totalLapsOverride === 'number' && totalLapsOverride > 0) {
    return totalLapsOverride;
  }
  const clampedCircuitLaps = Math.max(30, Math.min(59, circuit.laps));
  const baseSimLaps = Math.round(11 + ((clampedCircuitLaps - 30) / 29) * 2);
  const multList = TIER_LAP_MULTIPLIERS[discipline] ?? TIER_LAP_MULTIPLIERS.monoplazas;
  const clampedIdx = Math.max(0, Math.min(multList.length - 1, seriesTierIndex));
  const lapMult = multList[clampedIdx] ?? 1.0;
  const minLaps = discipline === 'resistencia' ? 13 : 11;
  return Math.max(minLaps, Math.round(baseSimLaps * lapMult));
}

/**
 * Escalado exponencial de competitividad de la IA al ascender de categoría/tier.
 */
export function getTierAiSkillBoost(seriesTierIndex: number): number {
  if (seriesTierIndex <= 0) return 0;
  return Number(((Math.pow(1.95, seriesTierIndex) - 1) * 3.2).toFixed(1));
}

export function getDisciplineWearMult(discipline: DisciplineId): number {
  return discipline === 'gt' ? 1.12 : discipline === 'resistencia' ? 0.84 : 1.0;
}

export function getTyreWearMitigation(reliabilityLvl: number, tyresLvl: number): number {
  return Math.max(0.58, 1 - (reliabilityLvl - 1) * 0.026 - tyresLvl * 0.022);
}

/**
 * Calculador aproximado de durabilidad de neumático en vueltas útiles
 * (hasta el cliff: 50% en DURO 'H', 24% en el resto) y vueltas máximas totales.
 */
export function estimateTyreStintLaps(
  compound: TyreCompoundId,
  opts: {
    discipline: DisciplineId;
    reliabilityLvl: number;
    tyresLvl: number;
    totalRaceLaps: number;
    isRaining?: boolean;
  }
): {
  usableLaps: number;
  maxLaps: number;
  coversRace: boolean;
} {
  const meta = TYRE_COMPOUND_META[compound];
  const discMult = getDisciplineWearMult(opts.discipline);
  const hqMitigation = getTyreWearMitigation(opts.reliabilityLvl, opts.tyresLvl);
  const surfaceMult =
    compound === 'W' ? (opts.isRaining ? 0.72 : 1.65) : 1.0;
  const lossPerLap = Math.max(2.0, meta.wearPerLap * discMult * hqMitigation * surfaceMult);
  const cliffPct = getTyreCliffThreshold(compound);

  const usableLaps = Math.max(2, Math.round(((100 - cliffPct) / lossPerLap) * 10) / 10);
  const maxLaps = Math.max(3, Math.round(((100 - 10) / lossPerLap) * 10) / 10);
  return {
    usableLaps,
    maxLaps,
    coversRace: usableLaps >= opts.totalRaceLaps,
  };
}

export function formatLapTimeSec(sec: number): string {
  const safe = Math.max(10, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSec = Math.floor(rem);
  const ms = Math.round((rem - wholeSec) * 1000);
  const paddedSec = String(wholeSec).padStart(2, '0');
  const paddedMs = String(Math.min(999, ms)).padStart(3, '0');
  return `${mins}:${paddedSec}.${paddedMs}`;
}

export const WEEKEND_TYRE_ALLOCATION: Partial<
  Record<DisciplineId, Record<number, Record<TyreCompoundId, number>>>
> = {
  monoplazas: {
    1: { S: 5, M: 6, H: 5, W: 4 }, // Continental F2 Series
    2: { S: 7, M: 6, H: 5, W: 4 }, // Mundial Open Wheel Élite (F1)
  },
};

export function getWeekendTyreAllocation(
  discipline: DisciplineId,
  seriesTierIndex: number
): Record<TyreCompoundId, number> | undefined {
  const template = WEEKEND_TYRE_ALLOCATION[discipline]?.[seriesTierIndex];
  return template ? { ...template } : undefined;
}

export function getRequiredDriverCount(discipline: DisciplineId): number {
  return discipline === 'resistencia' ? 3 : 2;
}

export function isSharedCarDiscipline(discipline: DisciplineId): boolean {
  return discipline === 'gt' || discipline === 'resistencia';
}

export function getEnduranceRaceDurationSec(seriesTierIndex: number): number {
  // Tier 1 (LMP3): 10 min, Tier 2 (LMP2): 12 min, Tier 3 (Hypercar 24H): 15 min
  const durations = [600, 720, 900];
  const clamped = Math.max(0, Math.min(durations.length - 1, seriesTierIndex));
  return durations[clamped];
}

export function formatCountdownSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function isMulticlassRace(
  discipline: DisciplineId,
  seriesTierIndex: number
): boolean {
  return (
    (discipline === 'gt' && seriesTierIndex >= 2) ||
    (discipline === 'resistencia' && seriesTierIndex === 2)
  );
}

