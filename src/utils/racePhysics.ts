// Motor de físicas Wheel-to-Wheel (W2W) y muestreo de curvatura del circuito
import { getTyreCliffEffects } from '../data/tyrePhysics';
import type { TyreCompoundId } from '../types';

export interface TrackCurvatureSample {
  curvature: number; // 0 = recta pura, 1 = horquilla cerrada
  turnSign: number; // -1 = izquierda, +1 = derecha, 0 = recto
}

export interface CircuitCurvatureProfile {
  samples: TrackCurvatureSample[];
  count: number;
}

const TRACK_LATERAL_LIMIT = 3.35; // Ancho seguro dentro de calzada (-4.9..+4.9)
const CAR_LATERAL_CLEARANCE = 1.98; // Separación mínima lateral coche con coche
const OVERLAP_LONGITUDINAL_WINDOW = 0.0072; // Ventana longitudinal donde dos coches van en paralelo
const BLOCKING_LONGITUDINAL_WINDOW = 0.0048; // Distancia mínima trasera antes de solapar parachoques

export function buildCircuitCurvatureProfile(trackPath: string): CircuitCurvatureProfile {
  const N = 180;
  const fallback: TrackCurvatureSample[] = Array.from({ length: N }, (_, i) => {
    const ph = (i / N) * Math.PI * 4;
    const c = Math.max(0, Math.sin(ph) * 0.45);
    return { curvature: c, turnSign: Math.cos(ph) >= 0 ? 1 : -1 };
  });

  if (typeof document === 'undefined' || !trackPath) {
    return { samples: fallback, count: N };
  }

  try {
    const svgNs = 'http://www.w3.org/2000/svg';
    const pathEl = document.createElementNS(svgNs, 'path');
    pathEl.setAttribute('d', trackPath);
    const totalLen = pathEl.getTotalLength();
    if (!Number.isFinite(totalLen) || totalLen <= 1) {
      return { samples: fallback, count: N };
    }

    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < N; i++) {
      const p = pathEl.getPointAtLength((i / N) * totalLen);
      pts.push({ x: p.x, y: p.y });
    }

    const raw: TrackCurvatureSample[] = [];
    for (let i = 0; i < N; i++) {
      const pPrev = pts[(i - 2 + N) % N];
      const pCurr = pts[i];
      const pNext = pts[(i + 2) % N];

      const v1x = pCurr.x - pPrev.x;
      const v1y = pCurr.y - pPrev.y;
      const v2x = pNext.x - pCurr.x;
      const v2y = pNext.y - pCurr.y;

      const l1 = Math.hypot(v1x, v1y) || 1;
      const l2 = Math.hypot(v2x, v2y) || 1;
      const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
      const angle = Math.acos(dot); // 0 en recta, ~1.8 rad en horquilla
      const cross = (v1x * v2y - v1y * v2x) / (l1 * l2);

      raw.push({
        curvature: Math.max(0, Math.min(1, angle / 1.15)),
        turnSign: Math.abs(cross) < 0.04 ? 0 : cross > 0 ? 1 : -1,
      });
    }

    // Suavizado ligero de ventana 3 para transiciones naturales de frenada y salida
    const smoothed: TrackCurvatureSample[] = raw.map((s, idx) => {
      const prev = raw[(idx - 1 + N) % N];
      const next = raw[(idx + 1) % N];
      return {
        curvature: prev.curvature * 0.25 + s.curvature * 0.5 + next.curvature * 0.25,
        turnSign: s.turnSign,
      };
    });

    return { samples: smoothed, count: N };
  } catch {
    return { samples: fallback, count: N };
  }
}

export function sampleTrackCurvature(
  profile: CircuitCurvatureProfile,
  progressNorm: number
): { curvature: number; upcomingCurvature: number; turnSign: number; throttleTarget: number } {
  const n = profile.count;
  const wrapped = ((progressNorm % 1) + 1) % 1;
  const idx = Math.floor(wrapped * n) % n;
  const aheadIdx = (idx + 3) % n;
  const cur = profile.samples[idx];
  const ahead = profile.samples[aheadIdx];

  // Carga estimada de acelerador (1.0 en rectas rápidas, ~0.42 en vértice de curva cerrada)
  const effectiveCurve = Math.max(cur.curvature, ahead.curvature * 0.72);
  const throttleTarget = Math.max(0.38, Math.min(1, 1 - effectiveCurve * 0.58));

  return {
    curvature: cur.curvature,
    upcomingCurvature: ahead.curvature,
    turnSign: cur.turnSign,
    throttleTarget,
  };
}

export interface W2WCarInput {
  id: string;
  driverIndex?: 1 | 2;
  totalDist: number;
  lateralOffset: number;
  inPit: boolean;
  startGrid: number;
  attack: number; // 50-99
  defense: number; // 50-99
  paceMode: 'conservar' | 'normal' | 'empujar';
  drsActive: boolean;
  ersEnabled: boolean;
  tyreCompound?: TyreCompoundId;
  tyreWear?: number;
  finished?: boolean;
  intendedSpeedFactor: number;
}

export interface W2WCarAdjustment {
  finalSpeedFactor: number;
  targetLateralOffset: number;
  isBattling: boolean;
  inSlipstream: boolean;
}

/**
 * Resuelve en un paso los duelos rueda a rueda (W2W) para toda la parrilla ordenada por totalDist descendente:
 * - Rebufo real en rectas detrás del predecesor
 * - Elección de carril interior/exterior en frenada o adelantamiento
 * - Prevención estricta de solapamiento lateral y longitudinal (sin coches fantasma atravesándose)
 * - Penalización de trazada al rodar en paralelo en curva
 */
export function resolveWheelToWheelStep(
  sortedCars: W2WCarInput[],
  profile: CircuitCurvatureProfile,
  discipline: 'monoplazas' | 'gt' | 'resistencia',
  baseLapRate: number,
  dtSim: number
): Map<string, W2WCarAdjustment> {
  const results = new Map<string, W2WCarAdjustment>();
  const isGT = discipline === 'gt';

  // Estado mutable temporal por índice (cars vienen ordenados 1º -> 20º)
  const targetLat = sortedCars.map((c) => c.lateralOffset);
  const adjSpeed = sortedCars.map((c) => c.intendedSpeedFactor);
  const battling = sortedCars.map(() => false);
  const slipstream = sortedCars.map(() => false);

  for (let i = 0; i < sortedCars.length; i++) {
    const car = sortedCars[i];
    if (car.inPit) continue;
    if (car.finished) {
      results.set(car.id, {
        finalSpeedFactor: Math.max(0.5, car.intendedSpeedFactor),
        targetLateralOffset: car.startGrid % 2 === 0 ? 1.85 : -1.85,
        isBattling: false,
        inSlipstream: false,
      });
      continue;
    }

    const { curvature, upcomingCurvature, turnSign } = sampleTrackCurvature(
      profile,
      car.totalDist
    );
    const inCorner = curvature > 0.24;
    const isBrakingZone = upcomingCurvature > 0.34 && curvature < 0.28;
    const isStraight = curvature < 0.16 && upcomingCurvature < 0.22;

    // 1. Rebufo en recta + ataque de frenada + posicionamiento de carril
    let ahead: W2WCarInput | null = null;
    for (let k = i - 1; k >= 0; k--) {
      if (!sortedCars[k].inPit && !sortedCars[k].finished) {
        ahead = sortedCars[k];
        break;
      }
    }
    let behind: W2WCarInput | null = null;
    for (let k = i + 1; k < sortedCars.length; k++) {
      if (!sortedCars[k].inPit && !sortedCars[k].finished) {
        behind = sortedCars[k];
        break;
      }
    }

    const distAhead = ahead ? ahead.totalDist - car.totalDist : 99;
    const distBehind = behind ? car.totalDist - behind.totalDist : 99;

    // Trazada ideal en solitario: se apoya suavemente hacia el interior de la curva
    const idealSoloLane =
      turnSign !== 0 && curvature > 0.15
        ? turnSign * 1.45 * Math.min(1, curvature * 1.35)
        : (car.startGrid % 2 === 0 ? 0.55 : -0.55) * 0.45;

    let desiredLane = idealSoloLane;

    // Defensa inteligente si un rival ataca muy cerca por detrás en recta o frenada
    if (behind && distBehind < 0.011 && !inCorner) {
      const defensePull = (car.defense - 60) / 40; // 0..1
      if (defensePull > 0.15) {
        const insideDir = turnSign !== 0 ? turnSign : car.lateralOffset >= 0 ? 1 : -1;
        desiredLane = insideDir * Math.min(1.55, 0.75 + defensePull * 0.65);
      }
    }

    if (ahead && distAhead < 0.034) {
      // Rebufo aerodinámico en recta
      if (isStraight && distAhead > 0.004) {
        const towFactor = Math.max(0, 1 - distAhead / 0.034);
        const towBonus = (isGT ? 0.024 : 0.019) * towFactor;
        adjSpeed[i] += towBonus;
        slipstream[i] = true;
      }

      // Intento de adelantamiento cuando hay velocidad o agresividad
      const wantsAttack =
        distAhead < 0.0165 &&
        (car.intendedSpeedFactor > ahead.intendedSpeedFactor - 0.008 ||
          car.paceMode === 'empujar' ||
          car.drsActive ||
          car.ersEnabled ||
          car.attack >= 74);

      if (wantsAttack) {
        battling[i] = true;
        // Elegir lado libre respecto al coche de delante (si defiende a un lado, abrirse al opuesto)
        const aheadLat = targetLat[i - 1];
        const passSide = aheadLat > 0.25 ? -1 : aheadLat < -0.25 ? 1 : car.driverIndex === 2 ? 1 : -1;
        desiredLane = passSide * (isGT ? 2.25 : 2.15);

        // Frenada tardía ("divebomb" limpio) al entrar en horquilla si ataque es alto
        if (isBrakingZone && Math.abs(car.lateralOffset - aheadLat) >= 1.55) {
          const diveGain = Math.max(0, (car.attack - 64) * 0.00045) + (car.paceMode === 'empujar' ? 0.011 : 0);
          adjSpeed[i] += diveGain;
        }
      }
    }

    // 2. Duelo paralelo con vecinos (sin traspasarse ni montarse)
    for (let j = Math.max(0, i - 3); j < Math.min(sortedCars.length, i + 3); j++) {
      if (i === j || sortedCars[j].inPit || sortedCars[j].finished) continue;
      const other = sortedCars[j];
      const dLong = Math.abs(car.totalDist - other.totalDist);
      if (dLong >= OVERLAP_LONGITUDINAL_WINDOW) continue;

      battling[i] = true;
      const dLat = desiredLane - targetLat[j];
      const absDLat = Math.abs(dLat);

      if (absDLat < CAR_LATERAL_CLEARANCE) {
        // Determinar dirección de separación para evitar colisión lateral
        let pushDir = dLat >= 0 ? 1 : -1;
        if (Math.abs(dLat) < 0.05) {
          pushDir = i % 2 === 0 ? 1 : -1;
        }
        const needed = CAR_LATERAL_CLEARANCE - absDLat;
        desiredLane += pushDir * needed * 0.72;
      }

      // Al rodar en paralelo en curva, ambos pierden algo de ritmo de vértice; ventaja sutil al interior
      if (inCorner) {
        const insideWeight = turnSign !== 0 ? (desiredLane * turnSign > targetLat[j] * turnSign ? 0.005 : -0.007) : 0;
        adjSpeed[i] -= 0.012 * curvature;
        adjSpeed[i] += insideWeight;
      }
    }

    // Pérdida física de tracción en curva y aceleración en recta al caer bajo el cliff (especialmente DURO < 50%)
    if (car.tyreCompound && typeof car.tyreWear === 'number') {
      const cliff = getTyreCliffEffects(car.tyreCompound, car.tyreWear, curvature, isStraight);
      if (cliff.inCliff) {
        adjSpeed[i] -= cliff.cornerTractionLoss + cliff.straightTractionLoss;
      }
    }

    // Limitar dentro del ancho útil de la pista
    targetLat[i] = Math.max(-TRACK_LATERAL_LIMIT, Math.min(TRACK_LATERAL_LIMIT, desiredLane));

    // 3. Antisolapamiento longitudinal si está pegado justo detrás sin haber abierto hueco lateral
    if (ahead && distAhead > 0 && distAhead < BLOCKING_LONGITUDINAL_WINDOW) {
      const latClear = Math.abs(car.lateralOffset - ahead.lateralOffset);
      if (latClear < CAR_LATERAL_CLEARANCE * 0.82) {
        // En GT se tolera mínimo roce bumper-to-bumper pero sin traspasar al rival
        const maxSafeSpeed =
          ahead.intendedSpeedFactor + (distAhead - 0.0022) / Math.max(0.0001, baseLapRate * dtSim * 3.5);
        adjSpeed[i] = Math.min(adjSpeed[i], Math.max(0.65, maxSafeSpeed));
      }
    }

    results.set(car.id, {
      finalSpeedFactor: Math.max(0.55, adjSpeed[i]),
      targetLateralOffset: targetLat[i],
      isBattling: battling[i],
      inSlipstream: slipstream[i],
    });
  }

  return results;
}

export interface PitLaneAnchor {
  entryTrackT: number;
  exitTrackT: number;
  trackSpan: number;
}

export function computePitLaneAnchor(
  trackPath: string,
  pitPath: string
): PitLaneAnchor {
  const fallback: PitLaneAnchor = {
    entryTrackT: 0.86,
    exitTrackT: 0.04,
    trackSpan: 0.18,
  };

  if (typeof document === 'undefined' || !trackPath || !pitPath) {
    return fallback;
  }

  try {
    const svgNs = 'http://www.w3.org/2000/svg';
    const trackEl = document.createElementNS(svgNs, 'path');
    trackEl.setAttribute('d', trackPath);
    const trackLen = trackEl.getTotalLength();

    const pitEl = document.createElementNS(svgNs, 'path');
    pitEl.setAttribute('d', pitPath);
    const pitLen = pitEl.getTotalLength();

    if (!Number.isFinite(trackLen) || trackLen <= 1 || !Number.isFinite(pitLen) || pitLen <= 1) {
      return fallback;
    }

    const pitStart = pitEl.getPointAtLength(0);
    const pitEnd = pitEl.getPointAtLength(pitLen);

    const N = 260;
    let entryTrackT = 0;
    let exitTrackT = 0;
    let bestEntryDist = Infinity;
    let bestExitDist = Infinity;

    for (let i = 0; i < N; i++) {
      const t = i / N;
      const p = trackEl.getPointAtLength(t * trackLen);
      const de = (p.x - pitStart.x) ** 2 + (p.y - pitStart.y) ** 2;
      if (de < bestEntryDist) {
        bestEntryDist = de;
        entryTrackT = t;
      }
      const dx = (p.x - pitEnd.x) ** 2 + (p.y - pitEnd.y) ** 2;
      if (dx < bestExitDist) {
        bestExitDist = dx;
        exitTrackT = t;
      }
    }

    let span = (exitTrackT - entryTrackT + 1) % 1;
    if (span < 0.05 || span > 0.45) {
      span = 0.16;
    }

    return {
      entryTrackT,
      exitTrackT,
      trackSpan: span,
    };
  } catch {
    return fallback;
  }
}

export function didCrossTrackProgress(
  prevTotalDist: number,
  nextTotalDist: number,
  targetT: number
): boolean {
  const step = nextTotalDist - prevTotalDist;
  if (step <= 0) return false;
  const prevFrac = ((prevTotalDist % 1) + 1) % 1;
  const distToTarget = (targetT - prevFrac + 1) % 1;
  return distToTarget <= step + 0.0025;
}

export interface DrsZoneRange {
  startT: number;
  endT: number;
}

export function computeDrsZoneRange(
  trackPath: string,
  drsPath?: string
): DrsZoneRange {
  const fallback: DrsZoneRange = { startT: 0.02, endT: 0.16 };
  if (typeof document === 'undefined' || !trackPath || !drsPath) {
    return fallback;
  }

  try {
    const svgNs = 'http://www.w3.org/2000/svg';
    const trackEl = document.createElementNS(svgNs, 'path');
    trackEl.setAttribute('d', trackPath);
    const trackLen = trackEl.getTotalLength();

    const drsEl = document.createElementNS(svgNs, 'path');
    drsEl.setAttribute('d', drsPath);
    const drsLen = drsEl.getTotalLength();

    if (!Number.isFinite(trackLen) || trackLen <= 1 || !Number.isFinite(drsLen) || drsLen <= 1) {
      return fallback;
    }

    const pStart = drsEl.getPointAtLength(0);
    const pEnd = drsEl.getPointAtLength(drsLen);
    const N = 260;

    let startT = 0;
    let endT = 0.14;
    let bestS = Infinity;
    let bestE = Infinity;

    for (let i = 0; i < N; i++) {
      const t = i / N;
      const p = trackEl.getPointAtLength(t * trackLen);
      const ds = (p.x - pStart.x) ** 2 + (p.y - pStart.y) ** 2;
      if (ds < bestS) {
        bestS = ds;
        startT = t;
      }
      const de = (p.x - pEnd.x) ** 2 + (p.y - pEnd.y) ** 2;
      if (de < bestE) {
        bestE = de;
        endT = t;
      }
    }

    const span = (endT - startT + 1) % 1;
    if (span > 0.45) {
      return { startT: endT, endT: startT };
    }
    return { startT, endT };
  } catch {
    return fallback;
  }
}

export function isProgressInDrsZone(
  progressNorm: number,
  zone: DrsZoneRange
): boolean {
  const t = ((progressNorm % 1) + 1) % 1;
  if (zone.startT <= zone.endT) {
    return t >= zone.startT && t <= zone.endT;
  }
  return t >= zone.startT || t <= zone.endT;
}
