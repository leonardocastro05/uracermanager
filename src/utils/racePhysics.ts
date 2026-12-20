// Motor de físicas Wheel-to-Wheel (W2W), trazadas reales y muestreo de curvatura del circuito
import { getTyreCliffEffects } from '../data/tyrePhysics';
import type { TyreCompoundId } from '../types';

export const CIRCUIT_WORLD_SCALE = 1.48; // Circuitos ~2.4x más largos y amplios para trazadas reales y duelos W2W
export const CAR_LENGTH_WORLD = 4.85;
export const CAR_WIDTH_WORLD = 2.0;
export const CAR_LATERAL_CLEARANCE = 2.4; // Separación mínima lateral realista (coche 2.0m + margen espejos/aero)

const TIGHT_STREET_CIRCUIT_IDS = new Set(['monaco', 'singapur', 'europa']);
const WIDE_ENDURANCE_CIRCUIT_IDS = new Set([
  'francia_24h',
  'italia',
  'belgica',
  'eeuu_este',
  'reino_unido',
  'abudabi',
  'barein',
  'alemania_eifel',
  'malasia',
  'japon',
  'portugal_sur',
  'brasil',
]);

export function getCircuitTrackHalfWidth(
  circuitId: string,
  characteristics?: string,
  wideTrack = false
): number {
  if (wideTrack || WIDE_ENDURANCE_CIRCUIT_IDS.has(circuitId)) {
    return 5.65; // 11.3m de asfalto útil para tráfico multiclase de 40 coches y resistencia
  }
  if (
    TIGHT_STREET_CIRCUIT_IDS.has(circuitId) ||
    (characteristics && /estrecho|amurallado|callejero cerrado/i.test(characteristics))
  ) {
    return 3.75; // 7.5m de asfalto útil: máximo 2 coches en paralelo
  }
  return 4.55; // 9.1m de asfalto útil: máximo 2-3 coches en paralelo
}

export function getCircuitLateralLimit(
  circuitId: string,
  characteristics?: string,
  wideTrack = false
): number {
  // Margen de centro de coche respecto al borde de la calzada (~1.15m hasta el piano)
  return Number((getCircuitTrackHalfWidth(circuitId, characteristics, wideTrack) - 1.15).toFixed(2));
}

export interface TrackCurvatureSample {
  curvature: number; // 0 = recta pura, 1 = horquilla cerrada
  turnSign: number; // -1 = izquierda, +1 = derecha, 0 = recto
  racingLineNorm: number; // -1..+1 trazada ideal (exterior entrada -> vértice interior -> exterior salida)
  paceSpeedMult: number; // Factor normalizado de velocidad en curva vs recta (media anual ~1.0)
}

export interface CircuitCurvatureProfile {
  samples: TrackCurvatureSample[];
  count: number;
  worldLength: number; // Longitud estimada de una vuelta en unidades 3D reales
}

export function buildCircuitCurvatureProfile(trackPath: string): CircuitCurvatureProfile {
  const N = 240;
  const fallbackWorldLen = 1760;
  const fallback: TrackCurvatureSample[] = Array.from({ length: N }, (_, i) => {
    const ph = (i / N) * Math.PI * 4;
    const c = Math.max(0, Math.sin(ph) * 0.45);
    const sign = Math.cos(ph) >= 0 ? 1 : -1;
    return {
      curvature: c,
      turnSign: sign,
      racingLineNorm: Math.sin(ph) * 0.72 * sign,
      paceSpeedMult: 1.0,
    };
  });

  if (typeof document === 'undefined' || !trackPath) {
    return { samples: fallback, count: N, worldLength: fallbackWorldLen };
  }

  try {
    const svgNs = 'http://www.w3.org/2000/svg';
    const pathEl = document.createElementNS(svgNs, 'path');
    pathEl.setAttribute('d', trackPath);
    const totalLen = pathEl.getTotalLength();
    if (!Number.isFinite(totalLen) || totalLen <= 1) {
      return { samples: fallback, count: N, worldLength: fallbackWorldLen };
    }

    const worldLength = Math.max(920, totalLen * CIRCUIT_WORLD_SCALE);
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < N; i++) {
      const p = pathEl.getPointAtLength((i / N) * totalLen);
      pts.push({ x: p.x, y: p.y });
    }

    const raw: { curvature: number; turnSign: number }[] = [];
    for (let i = 0; i < N; i++) {
      const pPrev = pts[(i - 3 + N) % N];
      const pCurr = pts[i];
      const pNext = pts[(i + 3) % N];

      const v1x = pCurr.x - pPrev.x;
      const v1y = pCurr.y - pPrev.y;
      const v2x = pNext.x - pCurr.x;
      const v2y = pNext.y - pCurr.y;

      const l1 = Math.hypot(v1x, v1y) || 1;
      const l2 = Math.hypot(v2x, v2y) || 1;
      const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
      const angle = Math.acos(dot);
      const cross = (v1x * v2y - v1y * v2x) / (l1 * l2);

      raw.push({
        curvature: Math.max(0, Math.min(1, angle / 1.12)),
        turnSign: Math.abs(cross) < 0.035 ? 0 : cross > 0 ? 1 : -1,
      });
    }

    // Suavizado de curvatura para detectar vértices reales sin picos artificiales
    const smoothCurv = raw.map((s, idx) => {
      const p2 = raw[(idx - 2 + N) % N].curvature;
      const p1 = raw[(idx - 1 + N) % N].curvature;
      const n1 = raw[(idx + 1) % N].curvature;
      const n2 = raw[(idx + 2) % N].curvature;
      return {
        curvature: p2 * 0.12 + p1 * 0.22 + s.curvature * 0.32 + n1 * 0.22 + n2 * 0.12,
        turnSign: s.turnSign,
      };
    });

    // Trazada ideal real (Out -> Apex -> Out):
    // 1) Al acercarse a una curva (ahead 3..10), abrirse al exterior (-turnSign)
    // 2) En el vértice (-2..+2), ceñirse al piano interior (+turnSign)
    // 3) Al salir de la curva (behind 3..10), dejar correr hacia el piano exterior (-turnSign)
    let rawLine = smoothCurv.map((_, idx) => {
      let acc = 0;
      let weightSum = 0.001;

      for (let k = 3; k <= 10; k++) {
        const ahead = smoothCurv[(idx + k) % N];
        if (ahead.curvature > 0.12 && ahead.turnSign !== 0) {
          const w = Math.exp(-((k - 5.2) ** 2) / 7.5);
          acc += -ahead.turnSign * ahead.curvature * 1.12 * w;
          weightSum += w * 0.72;
        }
      }

      for (let k = -2; k <= 2; k++) {
        const loc = smoothCurv[(idx + k + N) % N];
        if (loc.curvature > 0.1 && loc.turnSign !== 0) {
          const w = k === 0 ? 1.0 : Math.abs(k) === 1 ? 0.84 : 0.48;
          acc += loc.turnSign * loc.curvature * 1.38 * w;
          weightSum += w;
        }
      }

      for (let k = 3; k <= 10; k++) {
        const past = smoothCurv[(idx - k + N) % N];
        if (past.curvature > 0.12 && past.turnSign !== 0) {
          const w = Math.exp(-((k - 5.0) ** 2) / 8.0);
          acc += -past.turnSign * past.curvature * 1.02 * w;
          weightSum += w * 0.68;
        }
      }

      return acc / weightSum;
    });

    // 4 pasadas de suavizado cíclico para enlaces fluidos en chicanes y enlazadas
    for (let pass = 0; pass < 4; pass++) {
      rawLine = rawLine.map((_, idx) => {
        const a = rawLine[(idx - 2 + N) % N];
        const b = rawLine[(idx - 1 + N) % N];
        const c = rawLine[idx];
        const d = rawLine[(idx + 1) % N];
        const e = rawLine[(idx + 2) % N];
        return a * 0.12 + b * 0.22 + c * 0.32 + d * 0.22 + e * 0.12;
      });
    }

    const racingLineNorm = rawLine.map((v) => Math.tanh(v * 1.55) * 0.93);

    // Curva realista de frenada / vértice / aceleración normalizada a media 1.0 por vuelta
    let rawPace = smoothCurv.map((s, idx) => {
      const a1 = smoothCurv[(idx + 1) % N].curvature;
      const a2 = smoothCurv[(idx + 2) % N].curvature;
      const a3 = smoothCurv[(idx + 3) % N].curvature;
      const p1 = smoothCurv[(idx - 1 + N) % N].curvature;
      const eff = Math.max(s.curvature, a1 * 0.92, a2 * 0.78, a3 * 0.6, p1 * 0.72);
      return Math.max(0.58, 1.0 - eff * 0.42);
    });

    for (let pass = 0; pass < 3; pass++) {
      rawPace = rawPace.map((_, idx) => {
        const p1 = rawPace[(idx - 1 + N) % N];
        const c = rawPace[idx];
        const n1 = rawPace[(idx + 1) % N];
        return p1 * 0.25 + c * 0.5 + n1 * 0.25;
      });
    }

    const meanPace =
      rawPace.reduce((acc, val) => acc + val, 0) / Math.max(1, rawPace.length) || 1;

    const samples: TrackCurvatureSample[] = smoothCurv.map((s, idx) => ({
      curvature: s.curvature,
      turnSign: s.turnSign,
      racingLineNorm: racingLineNorm[idx],
      paceSpeedMult: rawPace[idx] / meanPace,
    }));

    return { samples, count: N, worldLength };
  } catch {
    return { samples: fallback, count: N, worldLength: fallbackWorldLen };
  }
}

export function sampleTrackCurvature(
  profile: CircuitCurvatureProfile,
  progressNorm: number
): {
  curvature: number;
  upcomingCurvature: number;
  turnSign: number;
  upcomingTurnSign: number;
  racingLineNorm: number;
  paceSpeedMult: number;
  throttleTarget: number;
} {
  const n = profile.count;
  const wrapped = ((progressNorm % 1) + 1) % 1;
  const exactIdx = wrapped * n;
  const idx = Math.floor(exactIdx) % n;
  const nextIdx = (idx + 1) % n;
  const frac = exactIdx - Math.floor(exactIdx);
  const aheadIdx = (idx + 5) % n;

  const cur = profile.samples[idx];
  const next = profile.samples[nextIdx];
  const ahead = profile.samples[aheadIdx];

  const curvature = cur.curvature * (1 - frac) + next.curvature * frac;
  const racingLineNorm = cur.racingLineNorm * (1 - frac) + next.racingLineNorm * frac;
  const paceSpeedMult = cur.paceSpeedMult * (1 - frac) + next.paceSpeedMult * frac;

  const effectiveCurve = Math.max(curvature, ahead.curvature * 0.74);
  const throttleTarget = Math.max(0.36, Math.min(1, 1 - effectiveCurve * 0.58));

  return {
    curvature,
    upcomingCurvature: ahead.curvature,
    turnSign: cur.turnSign,
    upcomingTurnSign: ahead.turnSign,
    racingLineNorm,
    paceSpeedMult,
    throttleTarget,
  };
}

export interface W2WCarInput {
  id: string;
  driverIndex?: 1 | 2;
  carClass?: 'HYP' | 'GT';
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
  inDirtyAir: boolean;
  blockedByAhead: boolean;
  isYieldingBlueFlag: boolean;
  isPassingLappedGT: boolean;
}

/**
 * Distancia longitudinal firmada sobre el circuito cerrado [-0.5, +0.5):
 * > 0 si `toDist` está físicamente DELANTE de `fromDist` (funciona al doblar coches y cruzar meta).
 * < 0 si `toDist` está físicamente DETRÁS de `fromDist`.
 */
export function signedTrackDelta(fromDist: number, toDist: number): number {
  let d = (toDist - fromDist) % 1;
  if (d >= 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

/**
 * Motor Wheel-to-Wheel (W2W) realista:
 * - Usa distancia circular real del trazado para detectar tráfico doblado y multiclase (HYP vs GT).
 * - Los GT detectan con antelación a los Hypercars que se acercan por detrás y se apartan con claridad.
 * - Los Hypercars eligen el lado opuesto al del GT que cede paso y nunca los atraviesan como fantasmas.
 * - Calzada dimensionada para 2-3 coches máximo (2 máximo en urbanos estrechos).
 * - Si no hay hueco lateral real, el perseguidor queda bloqueado sufriendo atrás en aire sucio.
 */
export function resolveWheelToWheelStep(
  sortedCars: W2WCarInput[],
  profile: CircuitCurvatureProfile,
  discipline: 'monoplazas' | 'gt' | 'resistencia',
  baseLapRate: number,
  dtSim: number,
  trackLateralLimit = 3.4
): Map<string, W2WCarAdjustment> {
  const results = new Map<string, W2WCarAdjustment>();
  const isGT = discipline === 'gt';
  const worldLen = Math.max(920, profile.worldLength);

  // Ventanas físicas convertidas a fracción de vuelta exacta según la longitud real del circuito
  const minBumperDist = 6.35 / worldLen; // ~1.5m entre morro y difusor al ir pegado atrás
  const overlapDist = 7.1 / worldLen; // Solapamiento paralelo rueda con rueda
  const attackDist = (trackLateralLimit > 4.0 ? 31.0 : 26.0) / worldLen;
  const hypYieldLookahead = 72.0 / worldLen; // El GT vigila espejos desde ~72m antes de ser alcanzado
  const hypYieldLiftDist = 36.0 / worldLen; // El GT levanta ligeramente al estar el HYP a <36m
  const hypPassLookahead = 54.0 / worldLen; // El HYP prepara la maniobra con antelación
  const hypClearance = CAR_LATERAL_CLEARANCE * 1.14; // Margen limpio extra entre prototipo y GT
  const slipstreamDist = 46.0 / worldLen;
  const dirtyAirDist = 21.0 / worldLen;

  const n = sortedCars.length;
  const activeMask = sortedCars.map((c) => !c.inPit && !c.finished && !isCarDeadDNF(c));
  const targetLat = sortedCars.map((c) => c.lateralOffset);
  const adjSpeed = sortedCars.map((c) => c.intendedSpeedFactor);
  const battling = sortedCars.map(() => false);
  const slipstream = sortedCars.map(() => false);
  const dirtyAir = sortedCars.map(() => false);
  const blocked = sortedCars.map(() => false);
  const yielding = sortedCars.map(() => false);
  const passingGT = sortedCars.map(() => false);

  // Pre-paso cooperativo multiclase: decidir hacia qué lado se aparta cada GT ante un Hypercar
  const gtYieldTarget = new Array<number | null>(n).fill(null);
  const gtYieldUrgency = new Array<number>(n).fill(0);
  const gtYieldSide = new Array<number>(n).fill(0);

  if (discipline === 'resistencia') {
    const yieldEdge = Math.min(trackLateralLimit * 0.94, trackLateralLimit - 0.12);
    for (let i = 0; i < n; i++) {
      if (!activeMask[i]) continue;
      const gt = sortedCars[i];
      if (gt.carClass !== 'GT') continue;

      let closestHypIdx = -1;
      let closestHypGap = 99; // positivo = distancia por detrás del GT

      for (let k = 0; k < n; k++) {
        if (!activeMask[k] || k === i) continue;
        const other = sortedCars[k];
        if (other.carClass !== 'HYP') continue;
        // dBack > 0 significa que el HYP está físicamente detrás del GT acercándose
        const dBack = signedTrackDelta(other.totalDist, gt.totalDist);
        if (dBack >= -overlapDist * 0.95 && dBack < hypYieldLookahead) {
          if (dBack < closestHypGap) {
            closestHypGap = dBack;
            closestHypIdx = k;
          }
        }
      }

      if (closestHypIdx >= 0) {
        const hyp = sortedCars[closestHypIdx];
        const latDiff = gt.lateralOffset - hyp.lateralOffset;

        // Si el GT ya está desplazado a un lado respecto al HYP, mantenerse en ese lado (no cruzarse!)
        let preferredSide: number;
        if (Math.abs(latDiff) > 0.55) {
          preferredSide = latDiff > 0 ? 1 : -1;
        } else {
          // Si van en línea, apartarse hacia el borde opuesto al lado actual/ideal del HYP
          const gtCurv = sampleTrackCurvature(profile, gt.totalDist);
          const idealNorm = gtCurv.racingLineNorm;
          if (Math.abs(idealNorm) > 0.25) {
            preferredSide = idealNorm > 0 ? -1 : 1; // dejar libre la trazada ideal
          } else {
            preferredSide = hyp.lateralOffset >= 0 ? -1 : 1;
          }
        }

        const isEdgeClear = (sideSign: number): boolean => {
          const edgeX = sideSign * yieldEdge;
          for (let j = 0; j < n; j++) {
            if (!activeMask[j] || j === i || j === closestHypIdx) continue;
            const other = sortedCars[j];
            if (other.carClass !== 'GT') continue;
            const dLong = Math.abs(signedTrackDelta(gt.totalDist, other.totalDist));
            if (dLong < overlapDist * 1.65 && Math.abs(other.lateralOffset - edgeX) < CAR_LATERAL_CLEARANCE * 0.9) {
              return false;
            }
          }
          return true;
        };

        const chosenSide = isEdgeClear(preferredSide)
          ? preferredSide
          : isEdgeClear(-preferredSide)
            ? -preferredSide
            : preferredSide;

        gtYieldSide[i] = chosenSide;
        gtYieldTarget[i] = chosenSide * yieldEdge;
        gtYieldUrgency[i] =
          closestHypGap <= 0
            ? 1
            : Math.max(0.35, Math.min(1, 1 - closestHypGap / hypYieldLookahead));
        yielding[i] = true;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const car = sortedCars[i];
    if (car.inPit) continue;

    if (car.finished) {
      results.set(car.id, {
        finalSpeedFactor: Math.max(0.48, car.intendedSpeedFactor),
        targetLateralOffset:
          (car.startGrid % 2 === 0 ? 1 : -1) * Math.min(trackLateralLimit * 0.65, 1.9),
        isBattling: false,
        inSlipstream: false,
        inDirtyAir: false,
        blockedByAhead: false,
        isYieldingBlueFlag: false,
        isPassingLappedGT: false,
      });
      continue;
    }

    const curvSample = sampleTrackCurvature(profile, car.totalDist);
    const { curvature, upcomingCurvature, turnSign, upcomingTurnSign, racingLineNorm, paceSpeedMult } =
      curvSample;

    const inCorner = curvature > 0.22;
    const isBrakingZone = upcomingCurvature > 0.3 && curvature < 0.28;
    const isStraight = curvature < 0.16 && upcomingCurvature < 0.22;

    // Aplicar ritmo físico real en curva vs recta (media anual = 1.0)
    adjSpeed[i] *= paceSpeedMult;

    // Pérdida física de tracción en curva y aceleración en recta al caer bajo el cliff (DURO < 50%)
    if (car.tyreCompound && typeof car.tyreWear === 'number') {
      const cliff = getTyreCliffEffects(car.tyreCompound, car.tyreWear, curvature, isStraight);
      if (cliff.inCliff) {
        adjSpeed[i] -= cliff.cornerTractionLoss + cliff.straightTractionLoss;
      }
    }

    // Buscar coche activo físicamente delante y detrás usando distancia circular real
    let aheadIdx = -1;
    let distAhead = 99;
    let behindIdx = -1;
    let distBehind = 99;

    for (let k = 0; k < n; k++) {
      if (!activeMask[k] || k === i) continue;
      const d = signedTrackDelta(car.totalDist, sortedCars[k].totalDist);
      if (d > 0 && d < distAhead) {
        distAhead = d;
        aheadIdx = k;
      } else if (d < 0 && -d < distBehind) {
        distBehind = -d;
        behindIdx = k;
      }
    }

    const ahead = aheadIdx >= 0 ? sortedCars[aheadIdx] : null;
    const behind = behindIdx >= 0 ? sortedCars[behindIdx] : null;

    // 1. Trazada ideal real en solitario (exterior -> vértice -> exterior)
    const subtlePilotTrim = ((car.startGrid % 3) - 1) * 0.08;
    const idealSoloLane = Math.max(
      -trackLateralLimit,
      Math.min(trackLateralLimit, racingLineNorm * trackLateralLimit + subtlePilotTrim)
    );

    let desiredLane = idealSoloLane;

    // 2. Bandera azul multiclase (GT se aparta decisivamente) vs defensa táctica en misma clase
    if (yielding[i] && gtYieldTarget[i] !== null) {
      const yTarget = gtYieldTarget[i] as number;
      const urgency = gtYieldUrgency[i];
      // Desplazamiento claro hacia el borde exterior/interior para dejar pasillo total al HYP
      desiredLane = yTarget * (0.78 + 0.22 * urgency) + idealSoloLane * (0.22 * (1 - urgency));

      // Buscar la distancia real al HYP más cercano por detrás para levantar ligeramente
      if (behind && behind.carClass === 'HYP' && distBehind < hypYieldLiftDist) {
        const liftIntensity = Math.max(0, 1 - distBehind / hypYieldLiftDist);
        adjSpeed[i] -= 0.022 + liftIntensity * 0.028;
      } else if (urgency >= 0.72) {
        adjSpeed[i] -= 0.018;
      }
    } else if (behind && distBehind < 24 / worldLen && distBehind > overlapDist * 1.12 && !inCorner) {
      const defPull = Math.max(0, Math.min(1, (car.defense - 58) / 38));
      if (defPull > 0.12 || car.paceMode === 'empujar') {
        const insideDir =
          upcomingTurnSign !== 0 ? upcomingTurnSign : idealSoloLane >= 0 ? -1 : 1;
        const defenseOffset = Math.min(
          trackLateralLimit * 0.76,
          1.15 + defPull * 1.15 + (car.paceMode === 'empujar' ? 0.35 : 0)
        );
        const defensiveTarget = insideDir * defenseOffset;
        desiredLane = desiredLane * 0.32 + defensiveTarget * 0.68;
      }
    }

    // 3. Rebufo, aire sucio y detección estricta de hueco para adelantar (incl. HYP doblando GT)
    if (ahead && aheadIdx >= 0) {
      const aheadIsGtBeingYielded =
        car.carClass === 'HYP' && ahead.carClass === 'GT' && gtYieldTarget[aheadIdx] !== null;
      const aheadRefLat = aheadIsGtBeingYielded
        ? (gtYieldTarget[aheadIdx] as number)
        : targetLat[aheadIdx];
      const latGapToAhead = Math.abs(car.lateralOffset - targetLat[aheadIdx]);

      // Rebufo aerodinámico real al alinearse detrás en recta
      if (
        isStraight &&
        distAhead < slipstreamDist &&
        distAhead > minBumperDist * 0.85 &&
        latGapToAhead < 1.95
      ) {
        const distFactor = Math.max(0, 1 - distAhead / slipstreamDist);
        const alignFactor = Math.max(0, 1 - latGapToAhead / 2.2);
        const towBonus = (isGT ? 0.025 : 0.022) * distFactor * alignFactor;
        adjSpeed[i] += towBonus;
        slipstream[i] = true;
      }

      // Aire sucio al ir pegado atrás sin aire limpio (pierde agarre en curva y sufre atrás)
      if (distAhead < dirtyAirDist && latGapToAhead < CAR_LATERAL_CLEARANCE * 0.94) {
        if (distAhead < 14.5 / worldLen) {
          dirtyAir[i] = true;
        }
        if (inCorner) {
          adjSpeed[i] -= (isGT ? 0.008 : 0.02) * curvature;
        }
      }

      // Evaluar si quiere atacar / rebasar tráfico y si existe hueco lateral REAL
      const paceAdvantage = adjSpeed[i] - adjSpeed[aheadIdx];
      const hypLappingGt = car.carClass === 'HYP' && ahead.carClass === 'GT';
      const wantsAttack =
        distAhead < (hypLappingGt ? hypPassLookahead : attackDist) &&
        (hypLappingGt ||
          paceAdvantage > -0.003 ||
          car.drsActive ||
          car.ersEnabled ||
          car.paceMode === 'empujar' ||
          distAhead < overlapDist);

      if (wantsAttack) {
        const reqClearance = hypLappingGt ? hypClearance : CAR_LATERAL_CLEARANCE;
        const nearbyBlockers: number[] = [];
        for (let j = 0; j < n; j++) {
          if (!activeMask[j] || j === i) continue;
          const dForward = signedTrackDelta(car.totalDist, sortedCars[j].totalDist);
          if (
            Math.abs(dForward) < overlapDist * 1.3 ||
            (dForward >= 0 && dForward < (hypLappingGt ? minBumperDist * 2.6 : minBumperDist * 1.95))
          ) {
            nearbyBlockers.push(j);
          }
        }

        const isLaneOpen = (candLat: number, clearanceMult = 0.96): boolean => {
          if (Math.abs(candLat) > trackLateralLimit) return false;
          for (let b = 0; b < nearbyBlockers.length; b++) {
            const bIdx = nearbyBlockers[b];
            const bLat =
              car.carClass === 'HYP' && sortedCars[bIdx].carClass === 'GT' && gtYieldTarget[bIdx] !== null
                ? (gtYieldTarget[bIdx] as number) * 0.65 + sortedCars[bIdx].lateralOffset * 0.35
                : targetLat[bIdx];
            if (Math.abs(candLat - bLat) < reqClearance * clearanceMult) {
              return false;
            }
          }
          return true;
        };

        const leftLane = aheadRefLat - reqClearance;
        const leftWide = Math.max(-trackLateralLimit, aheadRefLat - reqClearance * 1.15);
        const rightLane = aheadRefLat + reqClearance;
        const rightWide = Math.min(trackLateralLimit, aheadRefLat + reqClearance * 1.15);

        const leftCandidates = [leftLane, leftWide, -trackLateralLimit * 0.88];
        const rightCandidates = [rightLane, rightWide, trackLateralLimit * 0.88];

        // Si el GT ya está cediendo hacia un lado, el Hypercar toma SIEMPRE el carril opuesto
        let orderedCandidates: number[];
        if (aheadIsGtBeingYielded && gtYieldSide[aheadIdx] !== 0) {
          orderedCandidates =
            gtYieldSide[aheadIdx] > 0
              ? [...leftCandidates, ...rightCandidates]
              : [...rightCandidates, ...leftCandidates];
        } else {
          const alreadyLeft = car.lateralOffset <= aheadRefLat - 0.85;
          const alreadyRight = car.lateralOffset >= aheadRefLat + 0.85;
          if (alreadyLeft) {
            orderedCandidates = [...leftCandidates, ...rightCandidates];
          } else if (alreadyRight) {
            orderedCandidates = [...rightCandidates, ...leftCandidates];
          } else if (upcomingTurnSign !== 0 && (isBrakingZone || upcomingCurvature > 0.24)) {
            orderedCandidates =
              upcomingTurnSign > 0
                ? [...rightCandidates, ...leftCandidates]
                : [...leftCandidates, ...rightCandidates];
          } else {
            orderedCandidates =
              aheadRefLat >= 0
                ? [...leftCandidates, ...rightCandidates]
                : [...rightCandidates, ...leftCandidates];
          }
        }

        let openPassLat: number | null = null;
        for (let c = 0; c < orderedCandidates.length; c++) {
          const cand = orderedCandidates[c];
          if (isLaneOpen(cand, hypLappingGt ? 0.92 : 0.96)) {
            openPassLat = cand;
            break;
          }
        }

        if (openPassLat !== null) {
          desiredLane = openPassLat;
          battling[i] = true;
          if (hypLappingGt) passingGT[i] = true;

          // Apurada de frenada ("divebomb") solo si ya abrió el hueco y va en paralelo
          if (
            !hypLappingGt &&
            isBrakingZone &&
            Math.abs(car.lateralOffset - targetLat[aheadIdx]) >= CAR_LATERAL_CLEARANCE * 0.84
          ) {
            const diveGain =
              Math.max(0, (car.attack - 64) * 0.00045) +
              (car.paceMode === 'empujar' ? 0.009 : 0);
            adjSpeed[i] += diveGain;
          }
        } else {
          // No hay hueco real: se alinea esperando sin traspasar al coche de delante
          const peekSign = aheadRefLat >= 0 ? -1 : 1;
          const peekTarget = Math.max(
            -trackLateralLimit,
            Math.min(trackLateralLimit, aheadRefLat + peekSign * 0.55)
          );
          desiredLane = aheadRefLat * 0.4 + peekTarget * 0.6;
          battling[i] = distAhead < minBumperDist * 1.9;
          dirtyAir[i] = true;
          blocked[i] = true;
          if (hypLappingGt) passingGT[i] = true;
        }
      }
    }

    // 4. Duelo paralelo con coches emparejados (circular, sin solapamiento)
    for (let j = 0; j < n; j++) {
      if (!activeMask[j] || i === j) continue;
      const other = sortedCars[j];
      const dLong = Math.abs(signedTrackDelta(car.totalDist, other.totalDist));
      if (dLong >= overlapDist * 1.05) continue;

      const isHypGtPair =
        (car.carClass === 'HYP' && other.carClass === 'GT') ||
        (car.carClass === 'GT' && other.carClass === 'HYP');
      const pairClearance = isHypGtPair ? hypClearance * 0.96 : CAR_LATERAL_CLEARANCE;

      battling[i] = true;
      const dLat = desiredLane - targetLat[j];
      const absDLat = Math.abs(dLat);

      if (absDLat < pairClearance) {
        let pushDir = dLat >= 0 ? 1 : -1;
        if (Math.abs(dLat) < 0.06) {
          pushDir = targetLat[j] >= 0 ? -1 : 1;
        }
        const needed = pairClearance - absDLat;
        const pushShare =
          car.carClass === 'GT' && other.carClass === 'HYP'
            ? 0.95
            : car.carClass === 'HYP' && other.carClass === 'GT'
              ? 0.55
              : 0.82;
        desiredLane += pushDir * needed * pushShare;
      }

      // Penalización en curva al rodar en paralelo
      if (inCorner && !yielding[i]) {
        const insideWeight =
          turnSign !== 0
            ? desiredLane * turnSign > targetLat[j] * turnSign
              ? 0.0055
              : -0.0065
            : 0;
        adjSpeed[i] -= 0.015 * curvature;
        adjSpeed[i] += insideWeight;
      }
    }

    // Limitar estrictamente dentro de la calzada real (2-3 coches máx)
    targetLat[i] = Math.max(-trackLateralLimit, Math.min(trackLateralLimit, desiredLane));

    // 5. Bloqueo longitudinal estricto circular: si delante hay cualquier coche tapando el carril
    //    (incluido un GT doblado delante de un Hypercar), NO se puede atravesar hasta abrir hueco real.
    for (let k = 0; k < n; k++) {
      if (!activeMask[k] || k === i) continue;
      const blocker = sortedCars[k];
      const gap = signedTrackDelta(car.totalDist, blocker.totalDist);
      if (gap <= 0 || gap > minBumperDist * 1.6) continue;

      const latClearReq =
        car.carClass === 'HYP' && blocker.carClass === 'GT'
          ? CAR_LATERAL_CLEARANCE * 0.95
          : CAR_LATERAL_CLEARANCE * 0.88;

      const curLatBlocked = Math.abs(car.lateralOffset - blocker.lateralOffset) < latClearReq;
      const targetLatBlocked = Math.abs(targetLat[i] - targetLat[k]) < latClearReq * 0.94;

      if (curLatBlocked || (targetLatBlocked && gap < minBumperDist * 1.25)) {
        if (gap <= minBumperDist * 1.28) {
          const catchRate =
            (gap - minBumperDist) / Math.max(0.0001, baseLapRate * dtSim * 1.8);
          const maxSafeSpeed = adjSpeed[k] + catchRate;
          if (adjSpeed[i] > maxSafeSpeed) {
            adjSpeed[i] = Math.max(0.28, maxSafeSpeed);
          }
          blocked[i] = true;
          dirtyAir[i] = true;
        }
      }
    }

    results.set(car.id, {
      finalSpeedFactor: Math.max(0.32, adjSpeed[i]),
      targetLateralOffset: targetLat[i],
      isBattling: battling[i],
      inSlipstream: slipstream[i],
      inDirtyAir: dirtyAir[i],
      blockedByAhead: blocked[i],
      isYieldingBlueFlag: yielding[i],
      isPassingLappedGT: passingGT[i],
    });
  }

  return results;
}

export interface NoGhostCarRef {
  totalDist: number;
  lateralOffset: number;
  carClass?: 'HYP' | 'GT';
  inPit: boolean;
  finished?: boolean;
  dnf?: boolean;
}

/**
 * Red de seguridad física post-paso (inmune a saltos de dtSim en velocidad 2x y 4x):
 * Garantiza que dos coches activos en pista NUNCA se superpongan ni se atraviesen como fantasmas,
 * ni en la misma vuelta ni al doblar tráfico multiclase (HYP vs GT).
 */
export function enforceNoGhostSeparation(
  cars: NoGhostCarRef[],
  trackLateralLimit: number,
  worldLength: number
): void {
  const worldLen = Math.max(920, worldLength);
  const minLongGap = 5.45 / worldLen; // ~4.85m coche + ~0.6m margen físico
  const minLatClear = CAR_LATERAL_CLEARANCE * 0.92;
  const hardLatOverlap = CAR_LATERAL_CLEARANCE * 0.85;

  const active: NoGhostCarRef[] = [];
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (!c.inPit && !c.finished && !c.dnf) {
      active.push(c);
    }
  }

  // Dos pasadas cortas para resolver trenes de 3 coches sin solapamientos residuales
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      for (let j = i + 1; j < active.length; j++) {
        const b = active[j];
        const dForward = signedTrackDelta(a.totalDist, b.totalDist); // >0 => b está delante de a
        if (Math.abs(dForward) >= minLongGap) continue;

        const dLat = a.lateralOffset - b.lateralOffset;
        if (Math.abs(dLat) >= minLatClear) continue;

        const aIsGt = a.carClass === 'GT';
        const bIsGt = b.carClass === 'GT';
        const aIsHyp = a.carClass === 'HYP';
        const bIsHyp = b.carClass === 'HYP';

        // 1. Separar lateralmente primero (si es par HYP/GT, el GT cede el 82% del desplazamiento)
        const needLat = minLatClear - Math.abs(dLat);
        let pushSign = dLat >= 0 ? 1 : -1;
        if (Math.abs(dLat) < 0.05) {
          pushSign = aIsGt && bIsHyp
            ? b.lateralOffset >= 0 ? -1 : 1
            : aIsHyp && bIsGt
              ? a.lateralOffset >= 0 ? 1 : -1
              : b.lateralOffset >= 0 ? -1 : 1;
        }

        const shareA = aIsGt && bIsHyp ? 0.82 : aIsHyp && bIsGt ? 0.18 : 0.5;
        const shareB = 1 - shareA;

        a.lateralOffset = Math.max(
          -trackLateralLimit,
          Math.min(trackLateralLimit, a.lateralOffset + pushSign * needLat * shareA)
        );
        b.lateralOffset = Math.max(
          -trackLateralLimit,
          Math.min(trackLateralLimit, b.lateralOffset - pushSign * needLat * shareB)
        );

        // 2. Si aún tras pegar al borde de la pista siguen solapados lateralmente,
        //    frenar/retrasar físicamente al coche perseguidor (cero atravesar fantasmas).
        if (Math.abs(a.lateralOffset - b.lateralOffset) < hardLatOverlap) {
          if (dForward >= 0) {
            // b va delante, a va detrás: atrasar a respecto a b manteniendo la vuelta real de a
            a.totalDist -= minLongGap - dForward;
          } else {
            // a va delante, b va detrás: atrasar b respecto a a manteniendo la vuelta real de b
            b.totalDist -= minLongGap - (-dForward);
          }
        }
      }
    }
  }
}

function isCarDeadDNF(car: W2WCarInput): boolean {
  return !car.inPit && !car.finished && car.intendedSpeedFactor <= 0.001;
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
