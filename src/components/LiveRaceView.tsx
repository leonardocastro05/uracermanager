import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { raceAudioEngine } from '../audio/raceAudioEngine';
import { audioEngine } from '../audio/rockAudioEngine';
import { useGame } from '../context/GameContext';
import {
  ALL_COMPOUNDS,
  estimateTyreStintLaps,
  getActualRaceLaps,
  getDisciplineWearMult,
  getTyreWearMitigation,
  RIVAL_TEAMS_DATA,
  TYRE_COMPOUND_META,
} from '../data/gameData';
import {
  CarLivery,
  CircuitSpec,
  DifficultyId,
  DisciplineId,
  HiredDriver,
  OnlineLeagueMember,
  StoryState,
  TrackSkinId,
  TyreCompoundId,
} from '../types';
import {
  buildCircuitCurvatureProfile,
  computeDrsZoneRange,
  computePitLaneAnchor,
  didCrossTrackProgress,
  isProgressInDrsZone,
  resolveWheelToWheelStep,
  sampleTrackCurvature,
} from '../utils/racePhysics';
import { BroadcastBoardEntry, BroadcastGridBoard } from './BroadcastGridBoard';
import { CircuitTrack2D, TrackCarMarker } from './CircuitTrack2D';
import { PersonPortrait } from './PersonPortrait';
import type { CameraMode3D, RaceCar3DInput } from './RaceTrack3D';

const RaceTrack3D = lazy(() =>
  import('./RaceTrack3D').then((m) => ({ default: m.RaceTrack3D }))
);

type PaceMode = 'conservar' | 'normal' | 'empujar';
type WeatherId = 'soleado' | 'nublado' | 'lluvia';

export interface OnlineRaceOverride {
  teamName: string;
  livery: CarLivery;
  discipline: DisciplineId;
  trackSkin: TrackSkinId;
  drivers: { id: string; name: string; pace: number }[];
  hqStats: {
    engineLvl: number;
    aeroLvl: number;
    drsLvl: number;
    chassisLvl: number;
  };
  leagueMembers?: OnlineLeagueMember[];
  totalLapsOverride?: number;
}

interface SimCarState {
  id: string;
  driverIndex?: 1 | 2;
  fullName: string;
  shortName: string;
  teamName: string;
  teamColor: string;
  secondaryColor: string;
  accentColor: string;
  number: string;
  startGrid: number;
  baseSkill: number;
  attack: number;
  defense: number;
  totalDist: number;
  lateralOffset: number;
  isBattling?: boolean;
  compound: TyreCompoundId;
  nextCompound: TyreCompoundId;
  tyreWear: number;
  condition: number;
  fuelPct: number; // Específico Resistencia (0-100%)
  stintNumber: number; // Relevo de piloto en Resistencia
  p2pCharges: number; // Push-to-Pass limitado en GT & Turismos
  paceMode: PaceMode;
  ersEnabled: boolean;
  ersCharge: number;
  drsActive: boolean;
  gapAheadSec: number;
  gapToLeaderSec: number;
  pitRequested: boolean;
  inPit: boolean;
  pitPhase: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
  pitProgress: number; // 0..1 por el carril real del pitlane
  pitSlotIndex: number; // 0..9 cajón asignado a la escudería
  pitBoxT: number; // Posición del cajón dentro del pitlane
  pitStartTotalDist: number;
  pitSpanDist: number;
  pitStopDurationSec: number;
  pitStopElapsedSec: number;
  pitTyresFitted: boolean;
  pitDoubleStackWait: boolean;
  freshTyreBonusTimer: number; // Agarre extra al salir con gomas nuevas (undercut)
  pitTimerSec: number;
  pitStops: number;
  lastPitLap: number;
  position: number;
}

function getSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : fullName;
}

function buildInitialGrid(
  story: StoryState | undefined,
  difficulty: DifficultyId,
  discipline: DisciplineId,
  onlineConfig?: OnlineRaceOverride
): SimCarState[] {
  const p1Grid = onlineConfig
    ? Math.max(2, Math.min(14, 10 - Math.floor(onlineConfig.hqStats.engineLvl / 3)))
    : Math.max(1, Math.min(20, story?.weekend.gridPosition ?? 9));
  const rawP2Grid = onlineConfig
    ? Math.min(20, p1Grid + 2)
    : Math.max(1, Math.min(20, story?.weekend.driver2GridPosition ?? p1Grid + 3));
  const p2Grid = rawP2Grid === p1Grid ? (p1Grid < 20 ? p1Grid + 1 : 19) : rawP2Grid;

  const isGT = discipline === 'gt';
  const isEndurance = discipline === 'resistencia';

  let p1Name = 'Piloto 1';
  let p2Name = 'Piloto 2';
  let p1BaseSkill = 74;
  let p2BaseSkill = 71;
  let livery: CarLivery = onlineConfig
    ? onlineConfig.livery
    : story?.livery ?? {
        primaryColor: '#00dce3',
        secondaryColor: '#12121d',
        accentColor: '#e00600',
        number: '21',
        finish: 'carbono',
      };
  let teamName = onlineConfig ? onlineConfig.teamName : story?.teamName ?? 'Escudería';

  if (onlineConfig) {
    const d1 = onlineConfig.drivers[0];
    const d2 = onlineConfig.drivers[1];
    p1Name = d1?.name ?? 'Piloto Titular #1';
    p2Name = d2?.name ?? 'Piloto Titular #2';
    const hqBoost =
      (onlineConfig.hqStats.engineLvl - 1) * 0.45 +
      (onlineConfig.hqStats.aeroLvl - 1) * 0.38 +
      (onlineConfig.hqStats.chassisLvl - 1) * 0.25;
    p1BaseSkill = 58 + (d1?.pace ?? 55) * 0.36 + hqBoost;
    p2BaseSkill = 56 + (d2?.pace ?? 50) * 0.36 + hqBoost;
  } else if (story) {
    const d1: HiredDriver | undefined = story.drivers[0];
    const d2: HiredDriver | undefined = story.drivers[1];
    p1Name = d1?.name ?? 'Piloto 1';
    p2Name = d2?.name ?? 'Piloto 2';

    const getLvl = (id: string) => story.hqModules.find((m) => m.id === id)?.level ?? 1;
    const hqBoost =
      (getLvl('engine') - 1) * 1.15 +
      (getLvl('front_wing') - 1) * 0.75 +
      (getLvl('rear_wing') - 1) * 0.75;
    const avgPartHealth =
      story.carParts.reduce((s, p) => s + p.health, 0) / Math.max(1, story.carParts.length);
    const wearPenalty = avgPartHealth < 55 ? -((55 - avgPartHealth) * 0.12) : 0;
    const techBonus = story.staff.tech_engineer
      ? (story.staff.tech_engineer.rating - 55) * 0.09
      : 0;
    const d1PatienceMod = d1 && d1.patience < 40 ? -2.4 : d1 && d1.patience > 75 ? 1.0 : 0;
    const d2PatienceMod = d2 && d2.patience < 40 ? -2.4 : d2 && d2.patience > 75 ? 1.0 : 0;
    const setupBoost = ((story.weekend.p3Score ?? 72) - 70) * 0.14;

    p1BaseSkill = (d1?.pace ?? 74) + hqBoost + setupBoost + techBonus + wearPenalty + d1PatienceMod;
    p2BaseSkill = (d2?.pace ?? 71) + hqBoost + setupBoost + techBonus + wearPenalty + d2PatienceMod;
  }

  // En GT & Turismos aplicamos Balance of Performance (BoP): parrilla más igualada
  if (isGT) {
    p1BaseSkill = 76 + (p1BaseSkill - 76) * 0.6;
    p2BaseSkill = 75 + (p2BaseSkill - 75) * 0.6;
  }

  const diffOffset = difficulty === 'simple' ? -4 : difficulty === 'estresante' ? 4 : 0;

  const p1Car: SimCarState = {
    id: onlineConfig?.drivers[0]?.id ?? story?.drivers[0]?.id ?? 'p1',
    driverIndex: 1,
    fullName: p1Name,
    shortName: getSurname(p1Name),
    teamName,
    teamColor: livery.primaryColor,
    secondaryColor: livery.secondaryColor,
    accentColor: livery.accentColor,
    number: livery.number || '21',
    startGrid: p1Grid,
    baseSkill: p1BaseSkill,
    attack: story?.drivers[0]?.attack ?? 76,
    defense: story?.drivers[0]?.defense ?? 74,
    totalDist: 1.0 - (p1Grid - 1) * 0.0085,
    lateralOffset: p1Grid % 2 === 1 ? -1.4 : 1.4,
    compound: isEndurance ? 'M' : 'S',
    nextCompound: isEndurance ? 'H' : 'M',
    tyreWear: 100,
    condition: 98,
    fuelPct: 100,
    stintNumber: 1,
    p2pCharges: isGT ? 6 : 0,
    paceMode: 'normal',
    ersEnabled: false,
    ersCharge: 100,
    drsActive: false,
    gapAheadSec: p1Grid === 1 ? 0 : 0.45,
    gapToLeaderSec: (p1Grid - 1) * 0.35,
    pitRequested: false,
    inPit: false,
    pitPhase: 'none',
    pitProgress: 0,
    pitSlotIndex: 2,
    pitBoxT: 0.22 + (2 / 9) * 0.56,
    pitStartTotalDist: 0,
    pitSpanDist: 0.16,
    pitStopDurationSec: 0,
    pitStopElapsedSec: 0,
    pitTyresFitted: false,
    pitDoubleStackWait: false,
    freshTyreBonusTimer: 0,
    pitTimerSec: 0,
    pitStops: 0,
    lastPitLap: 0,
    position: p1Grid,
  };

  const p2Car: SimCarState = {
    id: onlineConfig?.drivers[1]?.id ?? story?.drivers[1]?.id ?? 'p2',
    driverIndex: 2,
    fullName: p2Name,
    shortName: getSurname(p2Name),
    teamName,
    teamColor: livery.primaryColor,
    secondaryColor: livery.secondaryColor,
    accentColor: '#facc15',
    number: String((Number(livery.number) || 21) + 1),
    startGrid: p2Grid,
    baseSkill: p2BaseSkill,
    attack: story?.drivers[1]?.attack ?? 72,
    defense: story?.drivers[1]?.defense ?? 72,
    totalDist: 1.0 - (p2Grid - 1) * 0.0085,
    lateralOffset: p2Grid % 2 === 1 ? -1.4 : 1.4,
    compound: 'M',
    nextCompound: 'H',
    tyreWear: 100,
    condition: 98,
    fuelPct: 100,
    stintNumber: 1,
    p2pCharges: isGT ? 6 : 0,
    paceMode: 'normal',
    ersEnabled: false,
    ersCharge: 100,
    drsActive: false,
    gapAheadSec: 0.45,
    gapToLeaderSec: (p2Grid - 1) * 0.35,
    pitRequested: false,
    inPit: false,
    pitPhase: 'none',
    pitProgress: 0,
    pitSlotIndex: 2,
    pitBoxT: 0.22 + (2 / 9) * 0.56,
    pitStartTotalDist: 0,
    pitSpanDist: 0.16,
    pitStopDurationSec: 0,
    pitStopElapsedSec: 0,
    pitTyresFitted: false,
    pitDoubleStackWait: false,
    freshTyreBonusTimer: 0,
    pitTimerSec: 0,
    pitStops: 0,
    lastPitLap: 0,
    position: p2Grid,
  };

  const cars: SimCarState[] = [];
  const freeSlots: number[] = [];
  for (let s = 1; s <= 20; s++) {
    if (s !== p1Grid && s !== p2Grid) freeSlots.push(s);
  }

  let aiIdx = 0;
  const leagueAiMembers = onlineConfig?.leagueMembers?.filter((m) => !m.isPlayer) ?? [];

  RIVAL_TEAMS_DATA.forEach((rt, tIdx) => {
    const customLeagueMember = leagueAiMembers[tIdx];
    rt.drivers.forEach((drv) => {
      const grid = freeSlots[aiIdx] ?? aiIdx + 1;
      const startComp: TyreCompoundId =
        isEndurance ? (aiIdx % 2 === 0 ? 'M' : 'H') : aiIdx % 3 === 0 ? 'S' : aiIdx % 3 === 1 ? 'M' : 'H';
      const rawSkill = drv.skill + diffOffset;
      const balancedSkill = isGT ? 76 + (rawSkill - 76) * 0.55 : rawSkill;
      const aiName = customLeagueMember
        ? `${customLeagueMember.managerName.split(' ')[0]} ${drv.short}`
        : drv.name;

      const rivalBoxSlots = [0, 1, 3, 4, 5, 6, 7, 8, 9];
      const slotIdx = rivalBoxSlots[tIdx % rivalBoxSlots.length];

      cars.push({
        id: drv.id,
        fullName: aiName,
        shortName: customLeagueMember ? customLeagueMember.teamName.slice(0, 9) : drv.short,
        teamName: customLeagueMember?.teamName ?? rt.team,
        teamColor: customLeagueMember?.teamColor ?? rt.primary,
        secondaryColor: rt.secondary,
        accentColor: rt.accent,
        number: drv.num,
        startGrid: grid,
        baseSkill: balancedSkill,
        attack: Math.min(96, Math.max(58, Math.round(balancedSkill + (aiIdx % 3 === 0 ? 4 : -2)))),
        defense: Math.min(96, Math.max(58, Math.round(balancedSkill + (aiIdx % 2 === 0 ? 3 : -3)))),
        totalDist: 1.0 - (grid - 1) * 0.0085,
        lateralOffset: grid % 2 === 1 ? -1.4 : 1.4,
        compound: startComp,
        nextCompound: startComp === 'S' ? 'M' : 'H',
        tyreWear: 100,
        condition: 99,
        fuelPct: 100,
        stintNumber: 1,
        p2pCharges: isGT ? 6 : 0,
        paceMode: 'normal',
        ersEnabled: false,
        ersCharge: 90,
        drsActive: false,
        gapAheadSec: grid === 1 ? 0 : 0.45,
        gapToLeaderSec: (grid - 1) * 0.35,
        pitRequested: false,
        inPit: false,
        pitPhase: 'none',
        pitProgress: 0,
        pitSlotIndex: slotIdx,
        pitBoxT: 0.22 + (slotIdx / 9) * 0.56,
        pitStartTotalDist: 0,
        pitSpanDist: 0.16,
        pitStopDurationSec: 0,
        pitStopElapsedSec: 0,
        pitTyresFitted: false,
        pitDoubleStackWait: false,
        freshTyreBonusTimer: 0,
        pitTimerSec: 0,
        pitStops: 0,
        lastPitLap: 0,
        position: grid,
      });
      aiIdx++;
    });
  });

  cars.push(p1Car, p2Car);
  cars.sort((a, b) => a.startGrid - b.startGrid);
  return cars;
}

export function LiveRaceView({
  story,
  circuit,
  onlineRaceConfig,
  fullscreen = false,
  onExitPaddock,
  onRaceComplete,
}: {
  story?: StoryState;
  circuit: CircuitSpec;
  onlineRaceConfig?: OnlineRaceOverride;
  fullscreen?: boolean;
  onExitPaddock?: () => void;
  onRaceComplete: (
    p1Pos: number,
    p2Pos: number,
    classification: {
      id: string;
      name: string;
      teamName: string;
      position: number;
      teamColor?: string;
      gapSec?: number;
      pitStops?: number;
      isPlayer?: boolean;
    }[]
  ) => void;
}) {
  const { settings } = useGame();
  const activeDiscipline: DisciplineId =
    onlineRaceConfig?.discipline ?? story?.discipline ?? 'monoplazas';
  const activeLivery: CarLivery =
    onlineRaceConfig?.livery ??
    story?.livery ?? {
      primaryColor: '#00dce3',
      secondaryColor: '#12121d',
      accentColor: '#e00600',
      number: '21',
      finish: 'carbono',
    };
  const activeTrackSkin: TrackSkinId = onlineRaceConfig?.trackSkin ?? 'default';

  const isGT = activeDiscipline === 'gt';
  const isEndurance = activeDiscipline === 'resistencia';

  const totalSimLaps = getActualRaceLaps(
    circuit,
    activeDiscipline,
    story?.seriesTierIndex ?? 0,
    onlineRaceConfig?.totalLapsOverride
  );

  const [cars, setCars] = useState<SimCarState[]>(() =>
    buildInitialGrid(story, story?.difficulty ?? 'desafiante', activeDiscipline, onlineRaceConfig)
  );
  const [startPhase, setStartPhase] = useState<'strategy' | 'lights' | 'go' | 'racing'>('strategy');
  const [preRaceTab, setPreRaceTab] = useState<'strategy' | 'grid'>('strategy');
  const [startComp1, setStartComp1] = useState<TyreCompoundId | null>(null);
  const [startComp2, setStartComp2] = useState<TyreCompoundId | null>(null);
  const [nextTargetComp1, setNextTargetComp1] = useState<TyreCompoundId>('M');
  const [nextTargetComp2, setNextTargetComp2] = useState<TyreCompoundId>('H');
  const [litLights, setLitLights] = useState<number>(0);
  const [running, setRunning] = useState(false);
  const [speedMult, setSpeedMult] = useState<1 | 2 | 4>(1);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [camMode, setCamMode] = useState<CameraMode3D>(settings.defaultRaceCamera);
  const [focusDriver, setFocusDriver] = useState<'ambos' | 1 | 2>('ambos');
  const [showTower, setShowTower] = useState(true);
  const [showMobileTower, setShowMobileTower] = useState(false);

  const rainStartLap = useMemo(() => {
    const rainProne = [
      'belgica',
      'reino_unido',
      'gran_bretana',
      'paises_bajos',
      'japon',
      'brasil',
      'portugal_sur',
    ].includes(circuit.id);
    const seed = story ? story.racesCompleted : 1;
    return rainProne || seed % 2 === 1 ? Math.max(3, Math.floor(totalSimLaps * 0.42)) : null;
  }, [circuit.id, story, totalSimLaps]);

  const [weather, setWeather] = useState<WeatherId>(() =>
    rainStartLap ? 'nublado' : 'soleado'
  );

  const finishedRef = useRef(false);
  const speedRef = useRef(speedMult);
  speedRef.current = speedMult;

  const reliabilityLvl = story
    ? story.hqModules.find((m) => m.id === 'reliability')?.level ?? 1
    : onlineRaceConfig?.hqStats.chassisLvl ?? 1;
  const batteryLvl = story
    ? story.hqModules.find((m) => m.id === 'battery')?.level ?? 1
    : onlineRaceConfig?.hqStats.engineLvl ?? 1;
  const drsLvl = story
    ? story.hqModules.find((m) => m.id === 'drs')?.level ?? 1
    : onlineRaceConfig?.hqStats.drsLvl ?? 1;
  const tyresLvl = story ? story.hqModules.find((m) => m.id === 'tyres')?.level ?? 0 : 0;

  // Parada más lenta en GT (ruedas cerradas) y Resistencia (repostaje + relevo de piloto)
  const strategistStars = story?.staff.strategist?.stars ?? 2.8;
  const basePitSec = Math.max(1.9, 4.9 - (strategistStars - 1) * 0.72);
  const playerPitTimeSec = Number(
    (isEndurance ? basePitSec + 2.4 : isGT ? basePitSec + 1.1 : basePitSec).toFixed(2)
  );

  const raceEngStars = story?.staff.race_engineer?.stars ?? 2.5;
  const rainLeadWarningLaps =
    raceEngStars >= 4.5 ? 4.2 : raceEngStars >= 3.5 ? 2.5 : raceEngStars >= 2.5 ? 1.3 : 0.25;

  const tyreWearMitigation = getTyreWearMitigation(reliabilityLvl, tyresLvl);
  const discWearMult = getDisciplineWearMult(activeDiscipline);
  // Batería no recuperable: descarga progresiva y ligada al nivel de Tecnología -> Batería en el HQ
  const batteryDrainRate = Math.max(0.75, 2.35 - (batteryLvl - 1) * 0.35);
  const drsExtraSpeed = isGT ? 0.016 : 0.012 + (drsLvl - 1) * 0.0025;

  const onRaceCompleteRef = useRef(onRaceComplete);
  onRaceCompleteRef.current = onRaceComplete;

  const curvatureProfile = useMemo(
    () => buildCircuitCurvatureProfile(circuit.svg.trackPath),
    [circuit.svg.trackPath]
  );
  const pitAnchor = useMemo(
    () => computePitLaneAnchor(circuit.svg.trackPath, circuit.svg.pitPath),
    [circuit.svg.trackPath, circuit.svg.pitPath]
  );
  const drsZoneRange = useMemo(
    () => computeDrsZoneRange(circuit.svg.trackPath, circuit.svg.drsPaths[0]),
    [circuit.svg.trackPath, circuit.svg.drsPaths]
  );

  // Cuenta atrás oficial con semáforo de salida (5 luces rojas -> apagado -> racing)
  useEffect(() => {
    if (startPhase !== 'lights') return;
    setLitLights(0);
    const timers: number[] = [];
    for (let k = 1; k <= 5; k++) {
      timers.push(
        window.setTimeout(() => {
          setLitLights(k);
          audioEngine.playStartLightBeep(settings.audioEnabled, false);
        }, k * 650)
      );
    }
    timers.push(
      window.setTimeout(() => {
        setLitLights(0);
        audioEngine.playStartLightBeep(settings.audioEnabled, true);
        audioEngine.playEngineLaunch(settings.audioEnabled);
        setStartPhase('go');
        setRunning(true);
      }, 5 * 650 + 620)
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [startPhase, settings.audioEnabled]);

  useEffect(() => {
    if (startPhase !== 'go') return;
    const t = window.setTimeout(() => setStartPhase('racing'), 950);
    return () => window.clearTimeout(t);
  }, [startPhase]);

  useEffect(() => {
    if (!running) return;
    const baseLapRate = isEndurance ? 0.038 : isGT ? 0.044 : 0.041;

    const timer = window.setInterval(() => {
      const dtSim = 0.06 * speedRef.current;

      setCars((prev) => {
        const next = prev.map((c) => ({ ...c }));
        next.sort((a, b) => b.totalDist - a.totalDist);

        const leaderDist = next[0].totalDist;
        const leaderLapExact = leaderDist;
        const isRainingNow =
          rainStartLap !== null &&
          leaderLapExact >= rainStartLap &&
          leaderLapExact <= rainStartLap + 3.8;

        const intendedInputs = next.map((car, i) => {
          const carAhead = i > 0 ? next[i - 1] : null;
          const currentLap = Math.max(1, Math.floor(car.totalDist));

          // Estrategia automática de IA: desgaste, lluvia, combustible y ventana agresiva de undercut
          if (!car.driverIndex && car.pitPhase === 'none' && !car.pitRequested) {
            const lapsLeft = totalSimLaps - currentLap;
            const needRainPit = isRainingNow && car.compound !== 'W' && lapsLeft >= 2;
            const needDryPit = !isRainingNow && car.compound === 'W' && lapsLeft >= 2;
            const needFuelPit = isEndurance && car.fuelPct < 22 && lapsLeft >= 2;
            const undercutWindow =
              Boolean(carAhead) &&
              car.gapAheadSec < 1.8 &&
              car.tyreWear < 43 &&
              car.tyreWear > 26 &&
              lapsLeft >= 4 &&
              !carAhead?.inPit &&
              car.lastPitLap + 3 < currentLap;
            const needTyrePit = car.tyreWear < 30 && lapsLeft >= 2;
            if ((needRainPit || needDryPit || needFuelPit || needTyrePit || undercutWindow) && car.pitStops < 4) {
              car.pitRequested = true;
              car.nextCompound = needRainPit ? 'W' : undercutWindow ? 'S' : lapsLeft > 7 ? 'H' : 'M';
            }
          }

          if (car.pitPhase !== 'none') {
            return {
              id: car.id,
              driverIndex: car.driverIndex,
              totalDist: car.totalDist,
              lateralOffset: car.lateralOffset,
              inPit: true,
              startGrid: car.startGrid,
              attack: car.attack,
              defense: car.defense,
              paceMode: car.paceMode,
              drsActive: false,
              ersEnabled: false,
              intendedSpeedFactor: 0.45,
            };
          }

          const distAhead = carAhead ? carAhead.totalDist - car.totalDist : 99;
          const approxGapAheadSec = carAhead ? Math.max(0.05, distAhead * 92) : 0;
          car.gapAheadSec = Number(approxGapAheadSec.toFixed(3));
          car.gapToLeaderSec =
            i === 0 ? 0 : Number(Math.max(0.08, (leaderDist - car.totalDist) * 92).toFixed(3));

          const insideDrsStraight = isProgressInDrsZone(car.totalDist, drsZoneRange);
          const inDrsRange =
            Boolean(carAhead) &&
            approxGapAheadSec < (isGT ? 1.25 : 1.0) &&
            currentLap >= 2 &&
            !isRainingNow &&
            (isGT || insideDrsStraight);

          // En GT: Push-to-Pass (P2P); en F1/Resistencia: Batería no recargable (cada % gastado se pierde)
          let wantBoost = false;
          if (isGT) {
            wantBoost = car.driverIndex ? car.ersEnabled && car.p2pCharges > 0 : false;
            if (car.driverIndex && car.ersEnabled) {
              car.ersCharge = Math.max(0, car.ersCharge - dtSim * 18);
              if (car.ersCharge <= 1) {
                car.ersEnabled = false;
                car.p2pCharges = Math.max(0, car.p2pCharges - 1);
                car.ersCharge = car.p2pCharges > 0 ? 100 : 0;
              }
            }
          } else {
            const autoAiBoost = !car.driverIndex && inDrsRange && car.ersCharge > 18;
            wantBoost = (car.driverIndex ? car.ersEnabled : autoAiBoost) && car.ersCharge > 0.1;
            if (wantBoost) {
              car.ersCharge = Math.max(
                0,
                car.ersCharge - dtSim * (car.driverIndex ? batteryDrainRate : 2.0)
              );
              if (car.ersCharge <= 0.1) {
                car.ersCharge = 0;
                car.ersEnabled = false;
              }
            } else if (car.driverIndex && car.ersCharge <= 0.1) {
              car.ersEnabled = false;
            }
          }

          // DRS activo solo en Monoplazas/Resistencia, P2P en GT
          car.drsActive = isGT
            ? wantBoost
            : inDrsRange && (car.driverIndex ? car.ersEnabled || car.paceMode !== 'conservar' : true);

          const compMeta = TYRE_COMPOUND_META[car.compound];
          const skillNorm = (car.baseSkill - 75) * (isGT ? 0.0014 : 0.0022);
          const paceBonus =
            car.paceMode === 'empujar' ? 0.017 : car.paceMode === 'conservar' ? -0.013 : 0;
          const boostBonus =
            (wantBoost && car.ersCharge > 0.1 ? (isGT ? 0.022 : 0.018) : 0) +
            (!isGT && car.drsActive ? (car.driverIndex ? drsExtraSpeed : 0.012) : 0);
          const freshTyreBoost =
            car.freshTyreBonusTimer > 0 && (!isRainingNow || car.compound === 'W') ? 0.013 : 0;
          const cliffPenalty = car.tyreWear < 24 ? -0.025 * (1 - car.tyreWear / 24) : 0;
          const fuelLimpPenalty = isEndurance && car.fuelPct < 5 ? -0.085 : 0;
          const rainEffect = isRainingNow
            ? car.compound === 'W'
              ? 0.044
              : car.compound === 'H'
                ? -0.068
                : car.compound === 'M'
                  ? -0.052
                  : -0.045
            : car.compound === 'W'
              ? -0.024
              : 0;
          const trafficDrag =
            !isGT && approxGapAheadSec < 0.32 && !car.drsActive ? -0.005 : 0;

          const intendedSpeed = Math.max(
            0.7,
            1.0 +
              skillNorm +
              compMeta.paceBonus +
              paceBonus +
              boostBonus +
              freshTyreBoost +
              cliffPenalty +
              fuelLimpPenalty +
              rainEffect +
              trafficDrag
          );

          return {
            id: car.id,
            driverIndex: car.driverIndex,
            totalDist: car.totalDist,
            lateralOffset: car.lateralOffset,
            inPit: false,
            startGrid: car.startGrid,
            attack: car.attack,
            defense: car.defense,
            paceMode: car.paceMode,
            drsActive: car.drsActive,
            ersEnabled: car.ersEnabled,
            intendedSpeedFactor: intendedSpeed,
          };
        });

        // Resolver físicas Wheel-to-Wheel para toda la parrilla
        const w2wMap = resolveWheelToWheelStep(
          intendedInputs,
          curvatureProfile,
          activeDiscipline,
          baseLapRate,
          dtSim
        );

        for (let i = 0; i < next.length; i++) {
          const car = next[i];
          const currentLap = Math.max(1, Math.floor(car.totalDist));

          if (car.pitPhase !== 'none') {
            const pitFastRate = (baseLapRate / Math.max(0.06, car.pitSpanDist)) * 0.54;
            car.inPit = true;
            car.drsActive = false;
            car.isBattling = false;

            if (car.pitPhase === 'entering') {
              car.pitProgress += pitFastRate * dtSim;
              if (car.pitProgress >= car.pitBoxT - 0.11) {
                car.pitPhase = 'braking';
              }
            } else if (car.pitPhase === 'braking') {
              const teammateInBox = next.some(
                (other) =>
                  other.id !== car.id &&
                  other.pitSlotIndex === car.pitSlotIndex &&
                  (other.pitPhase === 'stopped' ||
                    (other.pitPhase === 'braking' && other.pitProgress > car.pitProgress))
              );

              if (teammateInBox && car.pitProgress >= car.pitBoxT - 0.068) {
                car.pitDoubleStackWait = true;
              } else {
                car.pitDoubleStackWait = false;
                const distToBox = Math.max(0.001, car.pitBoxT - car.pitProgress);
                const decelFactor = Math.max(0.18, Math.min(1, distToBox / 0.11));
                car.pitProgress += pitFastRate * decelFactor * dtSim;
                if (car.pitProgress >= car.pitBoxT - 0.002) {
                  car.pitProgress = car.pitBoxT;
                  car.pitPhase = 'stopped';
                  car.pitStopElapsedSec = 0;
                }
              }
            } else if (car.pitPhase === 'stopped') {
              car.pitProgress = car.pitBoxT;
              car.pitStopElapsedSec += dtSim;
              car.pitTimerSec = Math.max(0, car.pitStopDurationSec - car.pitStopElapsedSec);

              if (!car.pitTyresFitted && car.pitStopElapsedSec >= car.pitStopDurationSec * 0.58) {
                car.pitTyresFitted = true;
                car.compound = car.nextCompound;
                car.tyreWear = 100;
                car.fuelPct = 100;
              }

              if (car.pitStopElapsedSec >= car.pitStopDurationSec) {
                car.pitPhase = 'exiting';
                car.pitTimerSec = 0;
                car.pitStops += 1;
                car.lastPitLap = currentLap;
                car.condition = Math.min(100, car.condition + (isEndurance ? 25 : 8));
                if (isEndurance) car.stintNumber += 1;
                car.freshTyreBonusTimer = 26;
              }
            } else if (car.pitPhase === 'exiting') {
              const distFromBox = Math.max(0.01, car.pitProgress - car.pitBoxT);
              const accelFactor = Math.max(0.28, Math.min(1.08, 0.28 + distFromBox / 0.12));
              car.pitProgress += pitFastRate * accelFactor * dtSim;
              if (car.pitProgress >= 1.0) {
                car.pitPhase = 'none';
                car.inPit = false;
                car.pitProgress = 0;
                car.totalDist = car.pitStartTotalDist + car.pitSpanDist;
                continue;
              }
            }

            car.totalDist =
              car.pitStartTotalDist + Math.min(1, car.pitProgress) * car.pitSpanDist;
            continue;
          }

          const prevDist = car.totalDist;
          const w2w = w2wMap.get(car.id);
          const finalSpeed = w2w ? w2w.finalSpeedFactor : intendedInputs[i].intendedSpeedFactor;
          const lapInc = baseLapRate * finalSpeed * dtSim;
          car.totalDist += lapInc;
          car.isBattling = Boolean(w2w?.isBattling);
          car.freshTyreBonusTimer = Math.max(0, car.freshTyreBonusTimer - dtSim);

          const compMeta = TYRE_COMPOUND_META[car.compound];
          const wetSurfaceWearMult =
            car.compound === 'W' ? (isRainingNow ? 0.72 : 1.65) : 1.0;
          const wearFactor =
            (car.paceMode === 'empujar' ? 1.32 : car.paceMode === 'conservar' ? 0.72 : 1.0) *
            discWearMult *
            wetSurfaceWearMult *
            (car.driverIndex ? tyreWearMitigation : 1.0);
          car.tyreWear = Math.max(8, car.tyreWear - lapInc * compMeta.wearPerLap * wearFactor);

          if (isEndurance) {
            const fuelBurnPerLap =
              car.paceMode === 'empujar' ? 9.4 : car.paceMode === 'conservar' ? 5.9 : 7.6;
            car.fuelPct = Math.max(0, car.fuelPct - lapInc * fuelBurnPerLap);
          }

          const staminaLoss =
            lapInc * (car.paceMode === 'empujar' ? 1.85 : car.paceMode === 'conservar' ? 0.8 : 1.2);
          car.condition = Math.max(25, car.condition - staminaLoss);

          if (w2w) {
            car.lateralOffset = car.lateralOffset * 0.76 + w2w.targetLateralOffset * 0.24;
          }

          // Cruce real de la entrada del pitlane en el trazado actual
          if (
            car.pitRequested &&
            car.totalDist > 1.25 &&
            didCrossTrackProgress(prevDist, car.totalDist, pitAnchor.entryTrackT)
          ) {
            const baseStop = car.driverIndex
              ? playerPitTimeSec
              : isEndurance
                ? 5.0
                : isGT
                  ? 3.75
                  : 2.55;
            const fumble =
              (car.driverIndex && reliabilityLvl < 3 && Math.random() < 0.08) ||
              (!car.driverIndex && Math.random() < 0.06)
                ? 1.15
                : 0;
            const variance = (Math.random() - 0.45) * 0.55;

            car.pitRequested = false;
            car.inPit = true;
            car.pitPhase = 'entering';
            car.pitProgress = 0;
            car.pitStartTotalDist = car.totalDist;
            car.pitSpanDist = pitAnchor.trackSpan;
            car.pitStopDurationSec = Number(Math.max(1.9, baseStop + variance + fumble).toFixed(2));
            car.pitStopElapsedSec = 0;
            car.pitTimerSec = car.pitStopDurationSec;
            car.pitTyresFitted = false;
            car.pitDoubleStackWait = false;
            car.drsActive = false;
            car.isBattling = false;
          }
        }

        next.sort((a, b) => b.totalDist - a.totalDist);
        const newLeaderDist = next[0].totalDist;
        next.forEach((c, idx) => {
          c.position = idx + 1;
          c.gapToLeaderSec =
            idx === 0 ? 0 : Number(Math.max(0.05, (newLeaderDist - c.totalDist) * 92).toFixed(3));
        });

        if (newLeaderDist >= totalSimLaps + 1 && !finishedRef.current) {
          finishedRef.current = true;
          const p1Final = next.find((c) => c.driverIndex === 1)?.position ?? 10;
          const p2Final = next.find((c) => c.driverIndex === 2)?.position ?? 14;
          const classification = next.map((c) => ({
            id: c.id,
            name: c.fullName,
            teamName: c.teamName,
            position: c.position,
            teamColor: c.teamColor,
            gapSec: c.gapToLeaderSec,
            pitStops: c.pitStops,
            isPlayer: Boolean(c.driverIndex),
          }));
          window.setTimeout(() => {
            setRunning(false);
            raceAudioEngine.stop();
            onRaceCompleteRef.current(p1Final, p2Final, classification);
          }, 0);
        }

        return next;
      });
    }, 60);

    return () => clearInterval(timer);
  }, [
    running,
    totalSimLaps,
    playerPitTimeSec,
    reliabilityLvl,
    tyreWearMitigation,
    discWearMult,
    batteryDrainRate,
    drsExtraSpeed,
    rainStartLap,
    isGT,
    isEndurance,
    activeDiscipline,
    curvatureProfile,
    pitAnchor,
    drsZoneRange,
  ]);

  const leaderDist = cars[0]?.totalDist ?? 1;
  const leaderLap = Math.min(totalSimLaps, Math.max(1, Math.floor(leaderDist)));
  const p1Car = cars.find((c) => c.driverIndex === 1) ?? cars[0];
  const p2Car = cars.find((c) => c.driverIndex === 2) ?? cars[1];

  // Sincronización limpia del clima (sin mutar estado dentro de setCars)
  useEffect(() => {
    const isRainingNow =
      rainStartLap !== null &&
      leaderDist >= rainStartLap &&
      leaderDist <= rainStartLap + 3.8;
    const nextWeather: WeatherId = isRainingNow
      ? 'lluvia'
      : rainStartLap !== null
        ? 'nublado'
        : 'soleado';
    setWeather((prev) => (prev === nextWeather ? prev : nextWeather));
  }, [leaderDist, rainStartLap]);

  // Motor de audio procedural en tiempo real según disciplina, trazado, DRS/P2P y boxes
  useEffect(() => {
    const focusCar =
      camMode === 'seguir2' || (camMode === 'satelite' && focusDriver === 2) ? p2Car : p1Car;
    const curSample = sampleTrackCurvature(curvatureProfile, focusCar?.totalDist ?? 0);
    const activeRaceAudio = running && (startPhase === 'go' || startPhase === 'racing');

    raceAudioEngine.update({
      discipline: activeDiscipline,
      isRacing: activeRaceAudio,
      muted: !settings.audioEnabled,
      volumePct: settings.sfxVolume,
      speedMult,
      throttleLoad: curSample.throttleTarget,
      boostActive: Boolean(focusCar?.drsActive || focusCar?.ersEnabled),
      inPit: Boolean(focusCar?.inPit),
      battling: Boolean(focusCar?.isBattling),
      isRaining: weather === 'lluvia',
    });
  }, [
    activeDiscipline,
    running,
    startPhase,
    settings.audioEnabled,
    settings.sfxVolume,
    speedMult,
    camMode,
    focusDriver,
    p1Car,
    p2Car,
    curvatureProfile,
    weather,
  ]);

  useEffect(() => {
    return () => {
      raceAudioEngine.stop();
    };
  }, []);

  // Ciclo Día -> Atardecer -> Noche en Prototipos & Resistencia
  const enduranceProgress = Math.max(0, Math.min(1, (leaderDist - 1) / Math.max(1, totalSimLaps)));
  const enduranceNightFactor = isEndurance
    ? Math.sin(enduranceProgress * Math.PI) // sube hacia noche a mitad de carrera y amanece al cierre
    : 0;
  const enduranceTimeLabel =
    enduranceNightFactor > 0.65
      ? 'NOCHE 24H'
      : enduranceNightFactor > 0.25
        ? 'ATARDECER'
        : 'LUZ DÍA';

  const rainForecastMsg = useMemo(() => {
    if (rainStartLap === null) return null;
    const lapsToRain = rainStartLap - leaderDist;
    if (weather === 'lluvia') {
      return `LLUVIA ACTIVA EN PISTA · Ing. Carrera (${raceEngStars.toFixed(1)}★): pista resbaladiza, conserva ritmo o entra a boxes.`;
    }
    if (lapsToRain > 0 && lapsToRain <= rainLeadWarningLaps) {
      return `ALERTA METEO · Ing. Carrera (${raceEngStars.toFixed(1)}★): lluvia prevista en ~${Math.max(0.2, lapsToRain).toFixed(1)} vueltas.`;
    }
    return null;
  }, [rainStartLap, leaderDist, weather, rainLeadWarningLaps, raceEngStars]);

  const updatePlayerCar = (driverIdx: 1 | 2, updater: (c: SimCarState) => SimCarState) => {
    setCars((prev) => prev.map((c) => (c.driverIndex === driverIdx ? updater(c) : c)));
  };

  const raceCars3D: RaceCar3DInput[] = useMemo(
    () =>
      cars.map((c) => ({
        id: c.id,
        driverIndex: c.driverIndex,
        shortName: c.shortName,
        position: c.position,
        teamColor: c.teamColor,
        secondaryColor: c.secondaryColor,
        accentColor: c.accentColor,
        number: c.number,
        progress: ((c.totalDist % 1) + 1) % 1,
        lateralOffset: c.lateralOffset,
        inPit: c.inPit,
        pitPhase: c.pitPhase,
        pitProgress: c.pitProgress,
        pitBoxT: c.pitBoxT,
        drsActive: c.drsActive,
        tyreCompound: c.compound,
        tyreWear: c.tyreWear,
        gapText: c.position === 1 ? 'LÍDER' : `+${c.gapToLeaderSec.toFixed(3)}`,
      })),
    [cars]
  );

  const cars2D: TrackCarMarker[] = useMemo(
    () =>
      cars.map((c) => ({
        id: c.id,
        progress: ((c.totalDist % 1) + 1) % 1,
        pitProgress: c.pitProgress,
        color: c.driverIndex === 1 ? '#00f7ff' : c.driverIndex === 2 ? '#facc15' : c.teamColor,
        positionNumber: c.position,
        isPlayer: Boolean(c.driverIndex),
        inPit: c.inPit,
        glow: c.drsActive || Boolean(c.driverIndex),
        label: c.driverIndex ? `${c.position}·${c.shortName}` : undefined,
      })),
    [cars]
  );

  const renderDriverPanel = (car: SimCarState, slot: 1 | 2) => {
    const comp = TYRE_COMPOUND_META[car.compound];
    const driverLap = Math.min(totalSimLaps, Math.max(1, Math.floor(car.totalDist)));
    const actualLossPerLap =
      comp.wearPerLap *
      discWearMult *
      tyreWearMitigation *
      (car.compound === 'W' ? (weather === 'lluvia' ? 0.72 : 1.65) : 1.0) *
      (car.paceMode === 'empujar' ? 1.32 : car.paceMode === 'conservar' ? 0.72 : 1.0);
    const lapsRemaining = Math.max(
      0,
      Math.max(0, car.tyreWear - 24) / Math.max(1.5, actualLossPerLap)
    );
    const isFocused =
      (camMode === 'satelite' && focusDriver === slot) ||
      (slot === 1 && camMode === 'seguir') ||
      (slot === 2 && camMode === 'seguir2');

    const paceIdx = car.paceMode === 'conservar' ? 0 : car.paceMode === 'normal' ? 1 : 2;
    const paceLabel =
      car.paceMode === 'conservar' ? 'Conservar' : car.paceMode === 'normal' ? 'Normal' : 'Empujar';

    return (
      <div
        key={car.id}
        className={`bg-[#101524]/95 border ${
          isFocused
            ? slot === 1
              ? 'border-primary-fixed-dim'
              : 'border-amber-400'
            : 'border-outline-variant/45'
        } p-2.5 sm:p-3 space-y-2 shadow-xl`}
      >
        <button
          type="button"
          onClick={() => {
            setFocusDriver(slot);
            if (camMode !== 'satelite' && camMode !== 'libre') {
              setCamMode(slot === 1 ? 'seguir' : 'seguir2');
            }
          }}
          className="w-full flex items-center gap-2.5 text-left cursor-pointer group min-h-[44px]"
        >
          <PersonPortrait
            seedKey={car.fullName}
            role="driver"
            teamColor={slot === 1 ? activeLivery.primaryColor : '#facc15'}
            size={42}
            className="w-10 h-10 border border-outline-variant/60 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5">
                <span className="font-headline-md text-lg text-white tabular-nums">
                  {car.position}º
                </span>
                {!isGT && car.drsActive && (
                  <span className="px-1.5 py-0.5 bg-emerald-500/20 border border-emerald-400/60 font-data-mono text-[8px] font-bold text-emerald-300">
                    DRS
                  </span>
                )}
              </div>
              <span className="font-label-caps text-[9px] text-primary-fixed-dim">
                {isEndurance ? `STINT ${car.stintNumber} · V${driverLap}` : `VUELTA ${driverLap}`}
              </span>
            </div>
            <p className="font-headline-md text-xs text-primary truncate group-hover:text-primary-fixed-dim">
              {car.shortName} · #{car.number}
            </p>
          </div>
        </button>

        {isEndurance ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-label-caps text-on-surface-variant">COMBUSTIBLE 24H</span>
              <span
                className={`font-data-mono font-bold tabular-nums ${
                  car.fuelPct < 20 ? 'text-secondary' : 'text-amber-300'
                }`}
              >
                {Math.round(car.fuelPct)}%
              </span>
            </div>
            <div className="h-1.5 bg-white/10">
              <div
                className={`h-full ${car.fuelPct < 20 ? 'bg-secondary' : 'bg-amber-400'}`}
                style={{ width: `${car.fuelPct}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-label-caps text-on-surface-variant">
                {isGT ? 'FRENOS / CHASIS GT' : 'CONDICIÓN'}
              </span>
              <span className="font-data-mono font-bold text-emerald-400 tabular-nums">
                {Math.round(car.condition)}%
              </span>
            </div>
            <div className="h-1.5 bg-white/10">
              <div
                className={`h-full ${car.condition < 45 ? 'bg-secondary' : 'bg-emerald-400'}`}
                style={{ width: `${car.condition}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between bg-[#090d18] border border-outline-variant/30 px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <span
              className="w-6 h-6 rounded-full font-data-mono text-xs font-extrabold flex items-center justify-center shrink-0"
              style={{ backgroundColor: comp.color, color: comp.textColor }}
            >
              {car.compound}
            </span>
            <div>
              <span className="font-data-mono text-sm font-bold text-white block tabular-nums">
                {Math.round(car.tyreWear)}%
              </span>
              <span className="font-label-caps text-[8px] text-on-surface-variant">
                {comp.label}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span className="font-data-mono text-xs text-primary-fixed-dim block tabular-nums">
              {lapsRemaining.toFixed(1)} VUELTAS
            </span>
            <span className="font-data-mono text-[10px] text-on-surface-variant tabular-nums">
              BOX ~{playerPitTimeSec}s · {car.pitStops}P
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-1.5 items-center">
          <div className="col-span-8 bg-[#090d18] border border-outline-variant/30 p-1.5">
            <div className="flex items-center justify-between text-[9px] mb-1 px-0.5">
              <span className="font-label-caps text-on-surface-variant">
                {isEndurance ? 'MAPA' : 'RITMO'}
              </span>
              <span className="font-label-caps text-primary-fixed-dim">{paceLabel}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  updatePlayerCar(slot, (c) => ({
                    ...c,
                    paceMode:
                      c.paceMode === 'empujar'
                        ? 'normal'
                        : c.paceMode === 'normal'
                          ? 'conservar'
                          : 'conservar',
                  }))
                }
                className="w-7 h-7 bg-white/5 hover:bg-white/15 border border-outline-variant/40 text-white font-bold cursor-pointer"
                aria-label="Reducir ritmo"
              >
                -
              </button>
              <div className="flex-1 flex items-center justify-center gap-1.5">
                {[0, 1, 2].map((step) => (
                  <span
                    key={step}
                    className={`w-2.5 h-2.5 rounded-full ${
                      step <= paceIdx
                        ? paceIdx === 2
                          ? 'bg-secondary'
                          : paceIdx === 1
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                        : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  updatePlayerCar(slot, (c) => ({
                    ...c,
                    paceMode:
                      c.paceMode === 'conservar'
                        ? 'normal'
                        : c.paceMode === 'normal'
                          ? 'empujar'
                          : 'empujar',
                  }))
                }
                className="w-7 h-7 bg-white/5 hover:bg-white/15 border border-outline-variant/40 text-white font-bold cursor-pointer"
                aria-label="Subir ritmo"
              >
                +
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={
              isGT
                ? car.p2pCharges === 0 && !car.ersEnabled
                : car.ersCharge <= 0.1
            }
            onClick={() =>
              updatePlayerCar(slot, (c) => ({
                ...c,
                ersEnabled:
                  !isGT && c.ersCharge <= 0.1 ? false : !c.ersEnabled,
              }))
            }
            className={`col-span-4 h-full min-h-[48px] border flex flex-col items-center justify-center cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
              car.ersEnabled
                ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                : 'bg-[#090d18] border-outline-variant/35 text-on-surface-variant hover:text-white'
            }`}
          >
            <span className="material-symbols-outlined text-lg leading-none">bolt</span>
            <span className="font-data-mono text-[9px] font-bold mt-0.5 tabular-nums">
              {isGT
                ? `P2P x${car.p2pCharges}`
                : car.ersCharge <= 0.1
                  ? '0%'
                  : `${Math.round(car.ersCharge)}%`}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex border border-outline-variant/40 bg-[#090d18]">
            {ALL_COMPOUNDS.map((cmp) => (
              <button
                key={cmp}
                type="button"
                title={TYRE_COMPOUND_META[cmp].label}
                onClick={() => updatePlayerCar(slot, (c) => ({ ...c, nextCompound: cmp }))}
                className={`w-7 h-9 sm:w-6 sm:h-8 font-data-mono text-[10px] font-bold cursor-pointer ${
                  car.nextCompound === cmp
                    ? 'text-white ring-1 ring-inset ring-white/80'
                    : cmp === 'W' && weather === 'lluvia'
                      ? 'text-sky-300 opacity-95 hover:opacity-100'
                      : 'text-on-surface-variant opacity-65 hover:opacity-100'
                }`}
                style={{
                  backgroundColor:
                    car.nextCompound === cmp ? TYRE_COMPOUND_META[cmp].color : 'transparent',
                  color: car.nextCompound === cmp ? TYRE_COMPOUND_META[cmp].textColor : undefined,
                }}
              >
                {cmp}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              updatePlayerCar(slot, (c) => ({
                ...c,
                pitRequested: c.inPit ? false : !c.pitRequested,
              }))
            }
            className={`flex-1 h-9 sm:h-8 font-headline-md text-[10px] tracking-wider cursor-pointer transition-colors ${
              car.inPit
                ? 'bg-amber-500 text-slate-950'
                : car.pitRequested
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#94b828] hover:bg-[#a6ce2e] text-slate-950'
            }`}
          >
            {car.inPit
              ? car.pitPhase === 'stopped'
                ? `EN BOX · ${car.pitTimerSec.toFixed(1)}s`
                : car.pitDoubleStackWait
                  ? 'DOBLE PARADA...'
                  : car.pitPhase === 'braking'
                    ? 'FRENANDO AL BOX'
                    : car.pitPhase === 'exiting'
                      ? 'SALIENDO A PISTA'
                      : 'POR PITLANE...'
              : car.pitRequested
                ? 'BOXES LISTO ✓'
                : isEndurance
                  ? 'BOX + REPOSTAR'
                  : 'BOXES'}
          </button>
        </div>
      </div>
    );
  };

  const preRaceGridEntries: BroadcastBoardEntry[] = useMemo(() => {
    const savedGrid = story?.weekend.gridResults;
    if (savedGrid && savedGrid.length >= 10) {
      return [...savedGrid]
        .sort((a, b) => a.position - b.position)
        .map((r) => {
          const mins = Math.floor(r.lapTimeSec / 60);
          const secs = (r.lapTimeSec % 60).toFixed(3).padStart(6, '0');
          return {
            id: r.id,
            position: r.position,
            name: r.name,
            teamName: r.teamName,
            teamColor: r.teamColor,
            isPlayer: r.isPlayer,
            metricPrimary: r.position === 1 ? `${mins}:${secs}` : `+${r.gapSec.toFixed(2)}s`,
            showPortrait: true,
          };
        });
    }
    return [...cars]
      .sort((a, b) => a.startGrid - b.startGrid)
      .map((c) => ({
        id: c.id,
        position: c.startGrid,
        name: c.fullName,
        teamName: c.teamName,
        teamColor: c.teamColor,
        isPlayer: Boolean(c.driverIndex),
        metricPrimary: `#${c.number}`,
        showPortrait: true,
      }));
  }, [story?.weekend.gridResults, cars]);

  return (
    <div
      className={
        fullscreen
          ? 'relative w-full min-h-screen md:h-screen bg-[#070913] overflow-x-hidden md:overflow-hidden flex flex-col md:block'
          : 'relative w-full bg-[#070913] border border-outline-variant/45 overflow-hidden flex flex-col md:block'
      }
    >
      {rainForecastMsg && (
        <div className="bg-amber-950/90 border-b border-amber-400/60 px-3 py-1.5 text-center font-data-mono text-[11px] sm:text-xs text-amber-200 relative z-30">
          {rainForecastMsg}
        </div>
      )}

      {/* Selector Obligatorio de Neumáticos y Parrilla TV antes del Semáforo */}
      {startPhase === 'strategy' && (
        <div className="fixed md:absolute inset-0 z-50 bg-[#050812]/94 flex items-start sm:items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
          <div className="bg-[#0a1020] border border-primary-fixed-dim/60 max-w-4xl w-full p-4 sm:p-6 space-y-4 shadow-[0_0_60px_rgba(0,220,227,0.22)] my-auto">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
              <div>
                <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                  PREVIA DE CARRERA · {circuit.name.toUpperCase()}
                </span>
                <h2 className="font-display-lg text-xl sm:text-3xl text-white mt-0.5">
                  {preRaceTab === 'strategy' ? 'Neumáticos y Stints' : 'Parrilla de Salida'}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex border border-outline-variant/45 bg-[#070b15] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreRaceTab('strategy')}
                    className={`px-3 py-2 min-h-[38px] font-label-caps text-[10px] cursor-pointer ${
                      preRaceTab === 'strategy'
                        ? 'bg-primary-fixed-dim text-on-primary'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    ESTRATEGIA
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreRaceTab('grid')}
                    className={`px-3 py-2 min-h-[38px] font-label-caps text-[10px] cursor-pointer ${
                      preRaceTab === 'grid'
                        ? 'bg-primary-fixed-dim text-on-primary'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    PARRILLA TV
                  </button>
                </div>
                <span className="px-2.5 py-2 bg-[#070b15] border border-primary-fixed-dim/45 font-data-mono text-[11px] text-primary-fixed-dim">
                  {totalSimLaps} VUELTAS
                </span>
              </div>
            </div>

            {preRaceTab === 'grid' ? (
              <div className="animate-broadcast-slide max-h-[56vh] overflow-y-auto custom-scrollbar pr-1">
                <BroadcastGridBoard
                  title="PARRILLA DE SALIDA"
                  subtitle={`GP ${circuit.name.toUpperCase()} · ${totalSimLaps} VUELTAS`}
                  entries={preRaceGridEntries}
                  mode="grid"
                  compact
                />
              </div>
            ) : (
              <div className="animate-broadcast-slide space-y-4">
                {/* Calculador de Vueltas por Compuesto */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                    <span className="font-label-caps text-on-surface-variant">
                      ESTIMACIÓN DE DURACIÓN POR COMPUESTO
                    </span>
                    <span className="font-data-mono text-primary-fixed-dim">
                      {weather === 'nublado' ? 'NUBLADO' : 'SECO'} · {totalSimLaps} V
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ALL_COMPOUNDS.map((cmp) => {
                      const cm = TYRE_COMPOUND_META[cmp];
                      const est = estimateTyreStintLaps(cmp, {
                        discipline: activeDiscipline,
                        reliabilityLvl,
                        tyresLvl,
                        totalRaceLaps: totalSimLaps,
                        isRaining: weather === 'lluvia',
                      });
                      const pctBar = Math.min(100, Math.round((est.usableLaps / totalSimLaps) * 100));
                      return (
                        <div
                          key={cmp}
                          className="p-2.5 bg-[#070b15] border border-outline-variant/35 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-5 h-5 rounded-full font-data-mono text-[10px] font-extrabold flex items-center justify-center shrink-0"
                                style={{ backgroundColor: cm.color, color: cm.textColor }}
                              >
                                {cmp}
                              </span>
                              <span className="font-label-caps text-[9px] text-white truncate">
                                {cm.label}
                              </span>
                            </div>
                            <span className="font-data-mono text-[11px] text-primary-fixed-dim font-bold tabular-nums shrink-0">
                              ~{est.usableLaps.toFixed(1)}v
                            </span>
                          </div>
                          <div className="h-1.5 bg-white/10 overflow-hidden">
                            <div
                              className="h-full transition-all"
                              style={{ width: `${pctBar}%`, backgroundColor: cm.color }}
                            />
                          </div>
                          <span
                            className={`block font-label-caps text-[8px] ${
                              est.coversRace ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {est.coversRace ? 'CUBRE CARRERA' : '1+ PARADA'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Selección obligatoria de compuesto para Piloto 1 y Piloto 2 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    {
                      slot: 1 as const,
                      car: p1Car,
                      selectedComp: startComp1,
                      onPickStart: setStartComp1,
                      targetNext: nextTargetComp1,
                      onPickNext: setNextTargetComp1,
                    },
                    {
                      slot: 2 as const,
                      car: p2Car,
                      selectedComp: startComp2,
                      onPickStart: setStartComp2,
                      targetNext: nextTargetComp2,
                      onPickNext: setNextTargetComp2,
                    },
                  ].map((cfg) => (
                    <div
                      key={cfg.slot}
                      className="p-3.5 bg-[#070b15] border border-outline-variant/45 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PersonPortrait
                            seedKey={cfg.car.fullName}
                            role="driver"
                            teamColor={cfg.slot === 1 ? activeLivery.primaryColor : '#facc15'}
                            size={36}
                            className="w-9 h-9 border border-white/15 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                              PILOTO {cfg.slot} · SALIDA P{cfg.car.startGrid}
                            </span>
                            <span className="font-headline-md text-sm sm:text-base text-white truncate block">
                              {cfg.car.fullName}
                            </span>
                          </div>
                        </div>
                        <span className="font-data-mono text-[10px] text-on-surface-variant shrink-0">
                          {cfg.selectedComp
                            ? TYRE_COMPOUND_META[cfg.selectedComp].label
                            : 'SIN ELEGIR'}
                        </span>
                      </div>

                      <div>
                        <span className="font-label-caps text-[9px] text-on-surface-variant block mb-1.5">
                          NEUMÁTICO DE SALIDA
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {ALL_COMPOUNDS.map((cmp) => {
                            const cm = TYRE_COMPOUND_META[cmp];
                            const active = cfg.selectedComp === cmp;
                            return (
                              <button
                                key={cmp}
                                type="button"
                                onClick={() => cfg.onPickStart(cmp)}
                                className={`py-2 min-h-[48px] border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                                  active
                                    ? 'border-primary-fixed-dim bg-primary-fixed-dim/18 ring-1 ring-primary-fixed-dim'
                                    : 'border-outline-variant/35 bg-[#0b101d] hover:border-white/60'
                                }`}
                              >
                                <span
                                  className="w-5 h-5 rounded-full font-data-mono text-[10px] font-extrabold flex items-center justify-center"
                                  style={{ backgroundColor: cm.color, color: cm.textColor }}
                                >
                                  {cmp}
                                </span>
                                <span className="font-label-caps text-[8px] text-white">{cm.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/5">
                        <span className="font-label-caps text-[9px] text-on-surface-variant">
                          SIGUIENTE STINT
                        </span>
                        <div className="flex gap-1.5">
                          {ALL_COMPOUNDS.map((cmp) => {
                            const cm = TYRE_COMPOUND_META[cmp];
                            const active = cfg.targetNext === cmp;
                            return (
                              <button
                                key={cmp}
                                type="button"
                                onClick={() => cfg.onPickNext(cmp)}
                                className={`w-7 h-7 font-data-mono text-[10px] font-bold border cursor-pointer ${
                                  active ? 'border-white' : 'border-outline-variant/40 opacity-55 hover:opacity-100'
                                }`}
                                style={{
                                  backgroundColor: active ? cm.color : 'transparent',
                                  color: active ? cm.textColor : '#cbd5e1',
                                }}
                              >
                                {cmp}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-white/10">
              {onExitPaddock ? (
                <button
                  type="button"
                  onClick={onExitPaddock}
                  className="px-4 py-3 min-h-[44px] border border-outline-variant/45 font-label-caps text-[10px] text-on-surface-variant hover:text-white cursor-pointer"
                >
                  PADDOCK
                </button>
              ) : (
                <div />
              )}

              <button
                type="button"
                disabled={!startComp1 || !startComp2}
                onClick={() => {
                  if (!startComp1 || !startComp2) return;
                  audioEngine.unlock().catch(() => {});
                  raceAudioEngine.unlock().catch(() => {});
                  setCars((prev) =>
                    prev.map((c) => {
                      if (c.driverIndex === 1) {
                        return { ...c, compound: startComp1, nextCompound: nextTargetComp1 };
                      }
                      if (c.driverIndex === 2) {
                        return { ...c, compound: startComp2, nextCompound: nextTargetComp2 };
                      }
                      return c;
                    })
                  );
                  setStartPhase('lights');
                }}
                className="flex-1 sm:flex-none px-6 py-3 min-h-[44px] bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {startComp1 && startComp2
                  ? 'CONFIRMAR E IR AL SEMÁFORO'
                  : 'ELIGE NEUMÁTICOS PARA AMBOS PILOTOS'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Semáforo oficial de salida */}
      {(startPhase === 'lights' || startPhase === 'go') && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center gap-2">
          <div className="bg-[#090d16]/95 border-2 border-outline-variant/60 px-5 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex items-center gap-3">
            {[1, 2, 3, 4, 5].map((lightIdx) => {
              const isOn = startPhase === 'lights' && litLights >= lightIdx;
              return (
                <div
                  key={lightIdx}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 border-slate-700 bg-[#12090d] flex items-center justify-center"
                >
                  <div
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full transition-all duration-100 ${
                      isOn
                        ? 'bg-red-500 shadow-[0_0_20px_rgba(239,68,68,0.95)]'
                        : 'bg-[#2a0f14]'
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="px-4 py-1 bg-[#090d16]/90 border border-outline-variant/50 font-headline-md text-xs tracking-widest text-white">
            {startPhase === 'go'
              ? '¡APAGADO DE SEMÁFORO · SALIDA!'
              : `PARRILLA LISTA · ${circuit.name.toUpperCase()}`}
          </div>
        </div>
      )}

      <div className={fullscreen ? 'w-full h-[38vh] min-h-[220px] md:h-full relative shrink-0' : 'w-full h-[38vh] min-h-[220px] md:h-[640px] lg:h-[700px] relative shrink-0'}>
        {viewMode === '3d' ? (
          <Suspense
            fallback={
              <div className="w-full h-full bg-[#070913] flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
                INICIALIZANDO CÁMARA SATÉLITE 3D...
              </div>
            }
          >
            <RaceTrack3D
              circuit={circuit}
              discipline={activeDiscipline}
              trackSkin={activeTrackSkin}
              enduranceNightFactor={enduranceNightFactor}
              playerLivery={activeLivery}
              playerProgress={((p1Car.totalDist % 1) + 1) % 1}
              rivalProgress={((p2Car.totalDist % 1) + 1) % 1}
              drsActive={p1Car.drsActive || p2Car.drsActive}
              raceCars={raceCars3D}
              defaultCamMode="satelite"
              camModeOverride={camMode}
              onCamModeChange={setCamMode}
              focusDriver={focusDriver}
              onFocusDriverChange={setFocusDriver}
              weather={weather}
              hideCameraDock
              hideTopBadge
              className="w-full h-full border-0"
            />
          </Suspense>
        ) : (
          <div className="w-full h-full bg-[#090d17] flex items-center justify-center p-4 lg:px-[280px]">
            <CircuitTrack2D
              circuit={circuit}
              cars={cars2D}
              showDetails
              className="w-full max-w-4xl h-auto"
            />
          </div>
        )}
      </div>

      {showTower && (
        <aside className="absolute top-3 left-3 z-20 w-[238px] sm:w-[252px] bg-[#0e1320]/92 border border-outline-variant/45 shadow-2xl hidden md:flex flex-col max-h-[calc(100%-82px)]">
          <div className="grid grid-cols-2 border-b border-outline-variant/40 text-center bg-[#141b2d]">
            <div className="py-2 px-2 border-r border-outline-variant/30">
              <span className="font-headline-md text-[11px] text-white block">
                {isEndurance ? 'RESISTENCIA' : isGT ? 'GT · BoP' : 'CARRERA'}
              </span>
              <span className="font-data-mono text-[10px] text-primary-fixed-dim tabular-nums">
                Vuelta {leaderLap}/{totalSimLaps}
              </span>
            </div>
            <div className="py-2 px-2">
              <span className="font-headline-md text-[11px] text-white block">
                {onlineRaceConfig ? 'LIGA ONLINE' : 'PUNTOS'}
              </span>
              <span className="font-data-mono text-[10px] text-on-surface-variant">
                {isEndurance ? enduranceTimeLabel : 'Top 10'}
              </span>
            </div>
          </div>

          <div className="overflow-y-auto custom-scrollbar divide-y divide-white/[0.05]">
            {cars.map((c) => {
              const delta = c.startGrid - c.position;
              const isPlayer = Boolean(c.driverIndex);
              const comp = TYRE_COMPOUND_META[c.compound];
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    if (c.driverIndex) {
                      setFocusDriver(c.driverIndex);
                      setCamMode('satelite');
                    }
                  }}
                  className={`w-full px-2 py-1 flex items-center gap-1.5 text-left text-[11px] tabular-nums transition-colors ${
                    isPlayer
                      ? 'bg-white/[0.15] hover:bg-white/[0.22] cursor-pointer'
                      : 'hover:bg-white/[0.04]'
                  } ${c.position === 10 ? 'border-b border-emerald-400/50' : ''}`}
                >
                  <span className="w-4 text-right font-data-mono text-[10px] text-on-surface-variant shrink-0">
                    {c.position}
                  </span>
                  <span
                    className="w-1 h-3.5 shrink-0"
                    style={{
                      backgroundColor:
                        c.driverIndex === 1
                          ? '#00f7ff'
                          : c.driverIndex === 2
                            ? '#facc15'
                            : c.teamColor,
                    }}
                  />
                  <span
                    className={`flex-1 truncate font-medium ${
                      isPlayer ? 'text-white font-bold' : 'text-on-surface'
                    }`}
                  >
                    {c.shortName}
                  </span>
                  <span
                    className="w-3.5 h-3.5 rounded-full text-[8px] font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: comp.color, color: comp.textColor }}
                  >
                    {c.compound}
                  </span>
                  <span className="w-7 text-right font-data-mono text-[10px] text-on-surface-variant shrink-0">
                    {Math.round(c.tyreWear)}%
                  </span>
                  <span
                    className={`w-12 text-right font-data-mono text-[10px] shrink-0 ${
                      c.inPit
                        ? 'text-amber-400 font-bold'
                        : c.position === 1
                          ? 'text-primary-fixed-dim'
                          : 'text-white/90'
                    }`}
                  >
                    {c.inPit
                      ? c.pitPhase === 'stopped'
                        ? `BOX ${c.pitTimerSec.toFixed(1)}s`
                        : 'PIT'
                      : c.position === 1
                        ? 'Líder'
                        : `+${c.gapToLeaderSec.toFixed(2)}`}
                  </span>
                  <span
                    className={`w-5 text-right font-data-mono text-[9px] shrink-0 ${
                      delta > 0
                        ? 'text-emerald-400'
                        : delta < 0
                          ? 'text-secondary'
                          : 'text-transparent'
                    }`}
                  >
                    {delta > 0 ? `▲${delta}` : delta < 0 ? `▼${Math.abs(delta)}` : '·'}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {/* Barra de control unificada (en móvil va pegada bajo el trazado; en desktop flota abajo) */}
      <div className="relative md:absolute md:bottom-3 md:left-1/2 md:-translate-x-1/2 z-20 w-full md:w-auto md:max-w-[96vw] bg-[#101524]/95 border-y md:border border-outline-variant/50 px-2 py-1.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 shadow-2xl">
        <button
          type="button"
          onClick={() => setShowTower((v) => !v)}
          className="hidden md:flex items-center justify-center w-8 h-8 border border-outline-variant/40 text-on-surface hover:text-primary-fixed-dim cursor-pointer"
          title="Mostrar u ocultar torre de tiempos"
        >
          <span className="material-symbols-outlined text-base">menu</span>
        </button>

        <button
          type="button"
          onClick={() => setShowMobileTower((v) => !v)}
          className={`flex md:hidden items-center gap-1 px-2.5 h-9 border font-label-caps text-[9px] cursor-pointer ${
            showMobileTower
              ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
              : 'border-outline-variant/40 text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-sm">format_list_numbered</span>
          <span>POS</span>
        </button>

        <div className="flex border border-outline-variant/40 bg-[#090d18]">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`px-2.5 h-9 sm:h-8 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
              viewMode === '3d'
                ? 'bg-primary-fixed-dim text-on-primary'
                : 'text-on-surface-variant hover:text-white'
            }`}
          >
            3D
          </button>
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className={`px-2.5 h-9 sm:h-8 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
              viewMode === '2d'
                ? 'bg-primary-fixed-dim text-on-primary'
                : 'text-on-surface-variant hover:text-white'
            }`}
          >
            2D
          </button>
        </div>

        {viewMode === '3d' && (
          <div className="flex items-center gap-0.5 sm:gap-1 border border-outline-variant/35 bg-[#090d18] px-1 py-0.5 overflow-x-auto max-w-full">
            {(
              [
                { id: 'satelite', label: 'SAT' },
                { id: 'seguir', label: 'P1' },
                { id: 'seguir2', label: 'P2' },
                { id: 'helicoptero', label: 'HELI' },
                { id: 'libre', label: 'LIBRE' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setCamMode(m.id);
                  if (m.id === 'satelite') setFocusDriver('ambos');
                }}
                className={`px-2 h-8 sm:h-7 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
                  camMode === m.id
                    ? 'bg-primary-fixed-dim/25 text-primary-fixed-dim'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-[#090d18] border border-outline-variant/30 text-[10px] font-data-mono text-on-surface-variant whitespace-nowrap">
          <span className="material-symbols-outlined text-sm text-amber-300">
            {weather === 'lluvia' ? 'rainy' : weather === 'nublado' ? 'partly_cloudy_day' : 'wb_sunny'}
          </span>
          <span>
            {weather === 'soleado' ? 'Seco' : weather === 'nublado' ? 'Nublado' : 'Lluvia'}
          </span>
        </div>

        <div className="flex items-center gap-1 border border-outline-variant/40 bg-[#151c2f] px-1.5 py-0.5">
          <button
            type="button"
            disabled={startPhase === 'strategy' || startPhase === 'lights'}
            onClick={() => setRunning((r) => !r)}
            className="w-8 h-8 flex items-center justify-center bg-primary-fixed-dim/20 text-primary-fixed-dim hover:bg-primary-fixed-dim/30 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-base">
              {running ? 'pause' : 'play_arrow'}
            </span>
          </button>

          <span className="font-headline-md text-[11px] text-white px-1.5 whitespace-nowrap tabular-nums">
            V{leaderLap}/{totalSimLaps}
          </span>

          {([1, 2, 4] as const).map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setSpeedMult(spd)}
              className={`px-2 h-8 sm:h-7 font-data-mono text-[10px] font-bold cursor-pointer ${
                speedMult === spd
                  ? 'bg-secondary-container text-white'
                  : 'text-on-surface-variant hover:text-white'
              }`}
            >
              {spd}X
            </button>
          ))}
        </div>

        {onExitPaddock && (
          <button
            type="button"
            onClick={onExitPaddock}
            className="px-2.5 h-9 sm:h-8 border border-outline-variant/40 text-on-surface-variant hover:text-white font-label-caps text-[9px] cursor-pointer whitespace-nowrap"
            title="Volver al paddock en la tablet"
          >
            PADDOCK
          </button>
        )}
      </div>

      {/* Torre de tiempos móvil desplegable */}
      {showMobileTower && (
        <div className="md:hidden bg-[#0c1120] border-b border-outline-variant/40 px-2.5 py-2">
          <div className="grid grid-cols-2 gap-1 max-h-44 overflow-y-auto custom-scrollbar">
            {cars.map((c) => {
              const isPlayer = Boolean(c.driverIndex);
              const comp = TYRE_COMPOUND_META[c.compound];
              return (
                <div
                  key={c.id}
                  className={`flex items-center gap-1.5 px-2 py-1 text-[10px] tabular-nums border ${
                    isPlayer ? 'bg-cyan-500/15 border-cyan-400/50' : 'bg-[#080c17] border-white/5'
                  }`}
                >
                  <span className="w-4 font-data-mono text-white/75">{c.position}</span>
                  <span
                    className="w-1 h-3 shrink-0"
                    style={{
                      backgroundColor:
                        c.driverIndex === 1
                          ? '#00f7ff'
                          : c.driverIndex === 2
                            ? '#facc15'
                            : c.teamColor,
                    }}
                  />
                  <span className={`flex-1 truncate ${isPlayer ? 'text-white font-bold' : 'text-on-surface'}`}>
                    {c.shortName}
                  </span>
                  <span
                    className="w-3.5 h-3.5 rounded-full text-[8px] font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: comp.color, color: comp.textColor }}
                  >
                    {c.compound}
                  </span>
                  <span className="font-data-mono text-[9px] text-white/75">
                    {c.inPit ? 'PIT' : c.position === 1 ? 'LÍD' : `+${c.gapToLeaderSec.toFixed(1)}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <aside className="md:absolute md:top-3 md:right-3 z-20 w-full md:w-[268px] grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-col gap-2.5 p-2.5 md:p-0">
        {renderDriverPanel(p1Car, 1)}
        {renderDriverPanel(p2Car, 2)}
      </aside>
    </div>
  );
}
