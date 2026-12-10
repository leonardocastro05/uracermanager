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

const TIER_LAP_MULTIPLIERS: Record<DisciplineId, number[]> = {
  monoplazas: [0.9, 1.0, 1.15],
  gt: [1.0, 1.1, 1.2, 1.3],
  resistencia: [1.15, 1.3, 1.5],
};

/**
 * Fuente única de verdad para el número real de vueltas de cada carrera
 * (usada tanto en el Calendario como en la Simulación en vivo).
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
  const baseSimLaps = Math.min(14, Math.max(8, Math.round(circuit.laps * 0.24)));
  const multList = TIER_LAP_MULTIPLIERS[discipline] ?? TIER_LAP_MULTIPLIERS.monoplazas;
  const clampedIdx = Math.max(0, Math.min(multList.length - 1, seriesTierIndex));
  const lapMult = multList[clampedIdx] ?? 1.0;
  const minLaps = discipline === 'resistencia' ? 12 : discipline === 'gt' ? 10 : 8;
  return Math.max(minLaps, Math.round(baseSimLaps * lapMult));
}

export function getDisciplineWearMult(discipline: DisciplineId): number {
  return discipline === 'gt' ? 1.12 : discipline === 'resistencia' ? 0.84 : 1.0;
}

export function getTyreWearMitigation(reliabilityLvl: number, tyresLvl: number): number {
  return Math.max(0.62, 1 - (reliabilityLvl - 1) * 0.045 - tyresLvl * 0.04);
}

/**
 * Calculador aproximado de durabilidad de neumático en vueltas útiles (hasta el cliff del 24%)
 * y vueltas máximas totales (hasta el 10%).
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

  const usableLaps = Math.max(2, Math.round(((100 - 24) / lossPerLap) * 10) / 10);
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
