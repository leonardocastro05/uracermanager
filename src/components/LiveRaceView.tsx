import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { raceAudioEngine } from '../audio/raceAudioEngine';
import { audioEngine } from '../audio/rockAudioEngine';
import { useGame } from '../context/GameContext';
import {
  ALL_COMPOUNDS,
  estimateTyreStintLaps,
  EXTRA_CLASS_RIVAL_TEAM,
  getActualRaceLaps,
  getDisciplineWearMult,
  getTierAiSkillBoost,
  getTyreCliffEffects,
  getTyreCliffThreshold,
  getTyreWearMitigation,
  MULTICLASS_GT_TEAMS,
  MULTICLASS_HYP_TEAMS,
  RIVAL_TEAMS_DATA,
  TYRE_COMPOUND_META,
} from '../data/gameData';
import {
  formatCountdownSec,
  getEnduranceRaceDurationSec,
  isMulticlassRace,
  isSharedCarDiscipline,
} from '../data/tyrePhysics';
import { computeOnlineHealthLossPerRace } from '../data/onlineData';
import {
  CarLivery,
  CircuitSpec,
  DifficultyId,
  DisciplineId,
  HiredDriver,
  OnlineChatMessage,
  OnlineLeagueMember,
  OnlinePreRaceStrategy,
  StoryState,
  TrackSkinId,
  TyreCompoundId,
} from '../types';
import {
  buildCircuitCurvatureProfile,
  computeDrsZoneRange,
  computePitLaneAnchor,
  didCrossTrackProgress,
  enforceNoGhostSeparation,
  getCircuitLateralLimit,
  isProgressInDrsZone,
  resolveWheelToWheelStep,
  sampleTrackCurvature,
} from '../utils/racePhysics';
import { getPitLaneSpecForCircuit } from '../three/pitLanePath';
import {
  computeStationaryStopPlan,
  stepPitLanePhase,
  type PitWheelId,
} from '../utils/pitStopPhysics';
import { BroadcastBoardEntry, BroadcastGridBoard } from './BroadcastGridBoard';
import { CircuitTrack2D, TrackCarMarker } from './CircuitTrack2D';
import { PersonPortrait } from './PersonPortrait';
import type {
  CameraMode3D,
  RaceCar3DInput,
  RaceCarSnapshotEntry,
  RaceSimSnapshot,
} from './RaceTrack3D';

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
  tecnologiaLvl?: number;
  driverPhysical?: number;
  driverHealth?: number;
  carPerformanceBonus?: number;
  leagueMembers?: OnlineLeagueMember[];
  totalLapsOverride?: number;
  gridPosition?: number;
  preRaceStrategy?: OnlinePreRaceStrategy;
  chat?: {
    messages: OnlineChatMessage[];
    onSend: (text: string) => Promise<boolean>;
    title?: string;
  };
  isCommunity?: boolean;
}

interface GTCrewMember {
  slot: 1 | 2 | 3;
  id: string;
  fullName: string;
  shortName: string;
  baseSkill: number;
  attack: number;
  defense: number;
}

type EnduranceFuelOption = 0 | 20 | 40 | 60 | 80 | 100;

interface SimCarState {
  id: string;
  driverIndex?: 1 | 2;
  carClass?: 'HYP' | 'GT';
  vehicleDiscipline?: DisciplineId;
  vehicleTierIndex?: number;
  isSharedGTCar?: boolean;
  activeDriverSlot?: 1 | 2 | 3;
  crewDrivers?: GTCrewMember[];
  driverHealth?: { 1: number; 2: number; 3: number };
  driverDriveTimeSec?: { 1: number; 2: number; 3: number };
  driverSwapRequested?: boolean;
  driverSwapTargetSlot?: 1 | 2 | 3;
  fuelLiters: number;
  maxFuelLiters: number;
  refuelTargetLiters: number;
  fuelAddPct?: EnduranceFuelOption;
  dnf?: boolean;
  dnfReason?: string;
  dsqReason?: string;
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
  stintNumber: number; // Relevo de piloto en GT y Resistencia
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
  pitFumbleSec?: number;
  pitFumbleWheel?: PitWheelId | null;
  freshTyreBonusTimer: number; // Agarre extra al salir con gomas nuevas (undercut)
  pitTimerSec: number;
  pitStops: number;
  lastPitLap: number;
  position: number;
  finished?: boolean;
  finishTargetLap?: number;
  finishOrder?: number;
  finishTimeSec?: number;
}

function getSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : fullName;
}

function buildInitialGrid(
  story: StoryState | undefined,
  difficulty: DifficultyId,
  discipline: DisciplineId,
  onlineConfig?: OnlineRaceOverride,
  seriesTierIndex?: number
): SimCarState[] {
  const isGT = !onlineConfig && discipline === 'gt';
  const isEndurance = !onlineConfig && discipline === 'resistencia';
  const isSharedCar = !onlineConfig && isSharedCarDiscipline(discipline);
  const isSingleCar = Boolean(onlineConfig) || isSharedCar;
  const effectiveTier = seriesTierIndex ?? story?.seriesTierIndex ?? (onlineConfig ? 2 : 0);
  const isGTDiv1 = isGT && effectiveTier === 0;
  const isMulti = !onlineConfig && isMulticlassRace(discipline, effectiveTier);
  const playerClass: 'HYP' | 'GT' | undefined = isMulti ? (isGT ? 'GT' : 'HYP') : undefined;
  const classSize = isMulti ? 20 : isGT ? 19 : 20;

  const p1ClassGrid = onlineConfig
    ? onlineConfig.gridPosition
      ? Math.max(1, Math.min(20, onlineConfig.gridPosition))
      : Math.max(2, Math.min(14, 10 - Math.floor(onlineConfig.hqStats.engineLvl / 3)))
    : Math.max(1, Math.min(classSize, story?.weekend.gridPosition ?? 9));
  const p1Grid = isMulti && playerClass === 'GT' ? 20 + p1ClassGrid : p1ClassGrid;
  const rawP2Grid = onlineConfig
    ? Math.min(20, p1ClassGrid + 2)
    : Math.max(1, Math.min(20, story?.weekend.driver2GridPosition ?? p1ClassGrid + 3));
  const p2Grid = rawP2Grid === p1Grid ? (p1Grid < 20 ? p1Grid + 1 : 19) : rawP2Grid;

  let p1Name = 'Piloto 1';
  let p2Name = 'Piloto 2';
  let p3Name = 'Piloto 3';
  let p1BaseSkill = 74;
  let p2BaseSkill = 71;
  let p3BaseSkill = 70;
  const livery: CarLivery = onlineConfig
    ? onlineConfig.livery
    : story?.livery ?? {
        primaryColor: '#00dce3',
        secondaryColor: '#12121d',
        accentColor: '#e00600',
        number: '21',
        finish: 'carbono',
      };
  const teamName = onlineConfig ? onlineConfig.teamName : story?.teamName ?? 'uRacer Racing Team';

  if (onlineConfig) {
    const d1 = onlineConfig.drivers[0];
    const d2 = onlineConfig.drivers[1];
    const d3 = onlineConfig.drivers[2];
    p1Name = d1?.name ?? 'Piloto Titular #1';
    p2Name = d2?.name ?? 'Piloto Titular #2';
    p3Name = d3?.name ?? 'Piloto Titular #3';
    const hqBoost =
      (onlineConfig.hqStats.engineLvl - 1) * 0.45 +
      (onlineConfig.hqStats.aeroLvl - 1) * 0.38 +
      (onlineConfig.hqStats.chassisLvl - 1) * 0.25 +
      (onlineConfig.carPerformanceBonus ?? 0);
    p1BaseSkill = 58 + (d1?.pace ?? 55) * 0.36 + hqBoost;
    p2BaseSkill = 56 + (d2?.pace ?? 50) * 0.36 + hqBoost;
    p3BaseSkill = 55 + (d3?.pace ?? 50) * 0.36 + hqBoost;
  } else if (story) {
    const d1: HiredDriver | undefined = story.drivers[0];
    const d2: HiredDriver | undefined = story.drivers[1];
    const d3: HiredDriver | undefined = story.drivers[2];
    p1Name = d1?.name ?? 'Piloto 1';
    p2Name = d2?.name ?? 'Piloto 2';
    p3Name = d3?.name ?? 'Piloto 3';

    const getLvl = (id: string) => story.hqModules.find((m) => m.id === id)?.level ?? 1;
    const hqBoost =
      (getLvl('engine') - 1) * 0.72 +
      (getLvl('front_wing') - 1) * 0.46 +
      (getLvl('rear_wing') - 1) * 0.46;
    const avgPartHealth =
      story.carParts.reduce((s, p) => s + p.health, 0) / Math.max(1, story.carParts.length);
    const wearPenalty = avgPartHealth < 55 ? -((55 - avgPartHealth) * 0.12) : 0;
    const techBonus = story.staff.tech_engineer
      ? (story.staff.tech_engineer.rating - 55) * 0.09
      : 0;
    const d1PatienceMod = d1 && d1.patience < 40 ? -2.4 : d1 && d1.patience > 75 ? 1.0 : 0;
    const d2PatienceMod = d2 && d2.patience < 40 ? -2.4 : d2 && d2.patience > 75 ? 1.0 : 0;
    const d3PatienceMod = d3 && d3.patience < 40 ? -2.4 : d3 && d3.patience > 75 ? 1.0 : 0;
    const setupBoost = ((story.weekend.p3Score ?? story.weekend.p1Score ?? 72) - 70) * 0.14;

    p1BaseSkill = (d1?.pace ?? 74) + hqBoost + setupBoost + techBonus + wearPenalty + d1PatienceMod;
    p2BaseSkill = (d2?.pace ?? 71) + hqBoost + setupBoost + techBonus + wearPenalty + d2PatienceMod;
    p3BaseSkill = (d3?.pace ?? 70) + hqBoost + setupBoost + techBonus + wearPenalty + d3PatienceMod;
  }

  // En GT & Turismos aplicamos Balance of Performance (BoP): parrilla más igualada
  if (isGT) {
    p1BaseSkill = 76 + (p1BaseSkill - 76) * 0.6;
    p2BaseSkill = 75 + (p2BaseSkill - 75) * 0.6;
  }

  const diffOffset =
    story?.customConfig != null
      ? story.customConfig.aiSkillOffset
      : difficulty === 'simple'
        ? -4
        : difficulty === 'estresante'
          ? 4
          : 3.2;

  const gtCrew: GTCrewMember[] = [
    {
      slot: 1,
      id: onlineConfig?.drivers[0]?.id ?? story?.drivers[0]?.id ?? 'p1',
      fullName: p1Name,
      shortName: getSurname(p1Name),
      baseSkill: p1BaseSkill,
      attack: story?.drivers[0]?.attack ?? 76,
      defense: story?.drivers[0]?.defense ?? 74,
    },
    {
      slot: 2,
      id: onlineConfig?.drivers[1]?.id ?? story?.drivers[1]?.id ?? 'p2',
      fullName: p2Name,
      shortName: getSurname(p2Name),
      baseSkill: p2BaseSkill,
      attack: story?.drivers[1]?.attack ?? 72,
      defense: story?.drivers[1]?.defense ?? 72,
    },
  ];
  const hasThirdDriver = isEndurance && Boolean(story?.drivers[2]);
  if (hasThirdDriver || isEndurance) {
    gtCrew.push({
      slot: 3,
      id: story?.drivers[2]?.id ?? 'p3',
      fullName: p3Name,
      shortName: getSurname(p3Name),
      baseSkill: p3BaseSkill,
      attack: story?.drivers[2]?.attack ?? 71,
      defense: story?.drivers[2]?.defense ?? 73,
    });
  }

  const p1Car: SimCarState = {
    id: isSharedCar
      ? `${discipline}-shared`
      : onlineConfig?.drivers[0]?.id ?? story?.drivers[0]?.id ?? 'p1',
    driverIndex: 1,
    carClass: playerClass,
    vehicleDiscipline: discipline,
    vehicleTierIndex: effectiveTier,
    isSharedGTCar: isSharedCar,
    activeDriverSlot: 1,
    crewDrivers: isSharedCar ? gtCrew : undefined,
    driverHealth: { 1: onlineConfig?.driverHealth ?? 100, 2: 100, 3: 100 },
    driverDriveTimeSec: { 1: 0, 2: 0, 3: 0 },
    driverSwapRequested: false,
    driverSwapTargetSlot: 2,
    fuelLiters: onlineConfig?.preRaceStrategy
      ? onlineConfig.preRaceStrategy.startFuelLiters
      : isGT
        ? 75
        : onlineConfig
          ? 75
          : 100,
    maxFuelLiters: 100,
    refuelTargetLiters: onlineConfig?.preRaceStrategy?.refuelTargetLiters ?? 100,
    fuelAddPct: 100,
    dnf: false,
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
    totalDist: 1.0 - (p1Grid - 1) * 0.0072,
    lateralOffset: p1Grid % 2 === 1 ? -1.4 : 1.4,
    compound: onlineConfig?.preRaceStrategy
      ? onlineConfig.preRaceStrategy.startCompound
      : isGTDiv1
        ? 'H'
        : isEndurance
          ? 'M'
          : 'S',
    nextCompound: onlineConfig?.preRaceStrategy
      ? onlineConfig.preRaceStrategy.nextCompound
      : isGTDiv1
        ? 'H'
        : isEndurance
          ? 'H'
          : 'M',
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
    vehicleDiscipline: discipline,
    vehicleTierIndex: effectiveTier,
    isSharedGTCar: false,
    fuelLiters: onlineConfig?.preRaceStrategy
      ? onlineConfig.preRaceStrategy.startFuelLiters
      : onlineConfig
        ? 75
        : 100,
    maxFuelLiters: 100,
    refuelTargetLiters: onlineConfig?.preRaceStrategy?.refuelTargetLiters ?? 100,
    dnf: false,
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
    totalDist: 1.0 - (p2Grid - 1) * 0.0072,
    lateralOffset: p2Grid % 2 === 1 ? -1.4 : 1.4,
    compound: onlineConfig?.preRaceStrategy?.startCompound ?? 'M',
    nextCompound: onlineConfig?.preRaceStrategy?.nextCompound ?? 'H',
    tyreWear: 100,
    condition: 98,
    fuelPct: 100,
    stintNumber: 1,
    p2pCharges: 0,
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
  const classGridOffset = isMulti && playerClass === 'GT' ? 20 : 0;
  const freeClassSlots: number[] = [];
  for (let s = 1; s <= classSize; s++) {
    const absSlot = classGridOffset + s;
    if (absSlot !== p1Grid && (isSingleCar || absSlot !== p2Grid)) {
      freeClassSlots.push(absSlot);
    }
  }

  let aiIdx = 0;
  const leagueAiMembers = onlineConfig?.leagueMembers?.filter((m) => !m.isPlayer) ?? [];
  const classRivalTeams = isMulti ? [...RIVAL_TEAMS_DATA, EXTRA_CLASS_RIVAL_TEAM] : RIVAL_TEAMS_DATA;

  const makeAiCrew = (
    drvId: string,
    drvName: string,
    drvShort: string,
    balancedSkill: number,
    aggBoost: number,
    dIdx: number,
    carDiscipline: DisciplineId,
    threeDrivers: boolean
  ): GTCrewMember[] | undefined => {
    if (!isSharedCarDiscipline(carDiscipline)) return undefined;
    const crew: GTCrewMember[] = [
      {
        slot: 1,
        id: drvId,
        fullName: drvName,
        shortName: drvShort,
        baseSkill: balancedSkill,
        attack: Math.min(99, Math.max(58, Math.round(balancedSkill + 2 + aggBoost))),
        defense: Math.min(99, Math.max(58, Math.round(balancedSkill + aggBoost))),
      },
      {
        slot: 2,
        id: `${drvId}-co2`,
        fullName: `${drvShort} Relevista B`,
        shortName: `${drvShort.slice(0, 6)}·B`,
        baseSkill: balancedSkill - 0.8 + (dIdx % 2),
        attack: Math.min(99, Math.max(58, Math.round(balancedSkill + aggBoost))),
        defense: Math.min(99, Math.max(58, Math.round(balancedSkill + 1 + aggBoost))),
      },
    ];
    if (threeDrivers) {
      crew.push({
        slot: 3,
        id: `${drvId}-co3`,
        fullName: `${drvShort} Relevista C`,
        shortName: `${drvShort.slice(0, 6)}·C`,
        baseSkill: balancedSkill - 1.2 + ((dIdx + 1) % 2),
        attack: Math.min(99, Math.max(58, Math.round(balancedSkill - 1 + aggBoost))),
        defense: Math.min(99, Math.max(58, Math.round(balancedSkill + 1 + aggBoost))),
      });
    }
    return crew;
  };

  classRivalTeams.forEach((rt, tIdx) => {
    const customLeagueMember = leagueAiMembers[tIdx];
    rt.drivers.forEach((drv, dIdx) => {
      const grid = freeClassSlots[aiIdx] ?? classGridOffset + aiIdx + 1;
      const startComp: TyreCompoundId = isGTDiv1
        ? 'H'
        : isEndurance
          ? aiIdx % 2 === 0
            ? 'M'
            : 'H'
          : aiIdx % 3 === 0
            ? 'S'
            : aiIdx % 3 === 1
              ? 'M'
              : 'H';
      const tierAiBoost = onlineConfig ? 0 : getTierAiSkillBoost(effectiveTier);
      const aiAggressionBoost = onlineConfig ? 0 : effectiveTier * 2.5;
      const rawSkill = drv.skill + diffOffset + tierAiBoost;
      const balancedSkill = isGT ? 76 + (rawSkill - 76) * 0.55 : rawSkill;
      const aiName = customLeagueMember
        ? `${customLeagueMember.managerName.split(' ')[0]} ${drv.short}`
        : drv.name;
      const aiShort = customLeagueMember ? customLeagueMember.teamName.slice(0, 9) : drv.short;

      const rivalBoxSlots = [0, 1, 3, 4, 5, 6, 7, 8, 9];
      const slotIdx = rivalBoxSlots[tIdx % rivalBoxSlots.length];

      const aiCrew = makeAiCrew(
        drv.id,
        aiName,
        aiShort,
        balancedSkill,
        aiAggressionBoost,
        dIdx,
        discipline,
        isEndurance
      );

      cars.push({
        id: drv.id,
        carClass: playerClass,
        vehicleDiscipline: discipline,
        vehicleTierIndex: effectiveTier,
        isSharedGTCar: false,
        activeDriverSlot: 1,
        crewDrivers: aiCrew,
        driverHealth: { 1: 100, 2: 100, 3: 100 },
        driverDriveTimeSec: { 1: 0, 2: 0, 3: 0 },
        driverSwapRequested: false,
        driverSwapTargetSlot: 2,
        fuelLiters: isGT ? 72 + (aiIdx % 3) * 12 : 100,
        maxFuelLiters: 100,
        refuelTargetLiters: 100,
        fuelAddPct: 100,
        dnf: false,
        fullName: aiName,
        shortName: aiShort,
        teamName: customLeagueMember?.teamName ?? rt.team,
        teamColor: customLeagueMember?.teamColor ?? rt.primary,
        secondaryColor: rt.secondary,
        accentColor: rt.accent,
        number: drv.num,
        startGrid: grid,
        baseSkill: balancedSkill,
        attack: Math.min(99, Math.max(58, Math.round(balancedSkill + aiAggressionBoost + (aiIdx % 3 === 0 ? 4 : -2)))),
        defense: Math.min(99, Math.max(58, Math.round(balancedSkill + aiAggressionBoost + (aiIdx % 2 === 0 ? 3 : -3)))),
        totalDist: 1.0 - (grid - 1) * 0.0072,
        lateralOffset: grid % 2 === 1 ? -1.4 : 1.4,
        compound: startComp,
        nextCompound: isGTDiv1 ? 'H' : startComp === 'S' ? 'M' : 'H',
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

  // Segunda categoría en pista para carreras multiclase de 40 coches (20 HYP + 20 GT)
  if (isMulti) {
    const otherClass: 'HYP' | 'GT' = playerClass === 'GT' ? 'HYP' : 'GT';
    const otherTeams = otherClass === 'HYP' ? MULTICLASS_HYP_TEAMS : MULTICLASS_GT_TEAMS;
    const otherStartOffset = otherClass === 'HYP' ? 1 : 21;
    let mcIdx = 0;
    otherTeams.forEach((ot, tIdx) => {
      ot.drivers.forEach((drv, dIdx) => {
        const grid = otherStartOffset + mcIdx;
        const otherDisc: DisciplineId = otherClass === 'HYP' ? 'resistencia' : 'gt';
        const skillVal = drv.skill + diffOffset + getTierAiSkillBoost(effectiveTier) * 0.5;
        const slotIdx = [0, 1, 3, 4, 5, 6, 7, 8, 9][tIdx % 9];
        const mcCrew = makeAiCrew(
          drv.id,
          drv.name,
          drv.short,
          skillVal,
          4,
          dIdx,
          otherDisc,
          otherClass === 'HYP' && isEndurance
        );
        cars.push({
          id: drv.id,
          carClass: otherClass,
          vehicleDiscipline: otherDisc,
          vehicleTierIndex: 2,
          isSharedGTCar: false,
          activeDriverSlot: 1,
          crewDrivers: mcCrew,
          driverHealth: { 1: 100, 2: 100, 3: 100 },
          driverDriveTimeSec: { 1: 0, 2: 0, 3: 0 },
          driverSwapRequested: false,
          driverSwapTargetSlot: 2,
          fuelLiters: 84,
          maxFuelLiters: 100,
          refuelTargetLiters: 100,
          fuelAddPct: 100,
          dnf: false,
          fullName: drv.name,
          shortName: drv.short,
          teamName: ot.team,
          teamColor: ot.primary,
          secondaryColor: ot.secondary,
          accentColor: ot.accent,
          number: drv.num,
          startGrid: grid,
          baseSkill: skillVal,
          attack: Math.min(99, Math.max(60, Math.round(skillVal + 2))),
          defense: Math.min(99, Math.max(60, Math.round(skillVal + 1))),
          totalDist: 1.0 - (grid - 1) * 0.0072,
          lateralOffset: grid % 2 === 1 ? -1.4 : 1.4,
          compound: otherClass === 'HYP' ? 'M' : 'H',
          nextCompound: 'H',
          tyreWear: 100,
          condition: 99,
          fuelPct: 100,
          stintNumber: 1,
          p2pCharges: otherClass === 'GT' ? 6 : 0,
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
        mcIdx++;
      });
    });
  }

  if (isSingleCar) {
    cars.push(p1Car);
  } else {
    cars.push(p1Car, p2Car);
  }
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
      dnf?: boolean;
      carClass?: 'HYP' | 'GT';
      classPosition?: number;
      dsqReason?: string;
    }[]
  ) => void;
}) {
  const { settings, consumeWeekendTyre, ensureEmergencyRaceTyres, showToast } = useGame();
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

  const isOnlineRace = Boolean(onlineRaceConfig);
  const isGT = !isOnlineRace && activeDiscipline === 'gt';
  const isEndurance = !isOnlineRace && activeDiscipline === 'resistencia';
  const isSharedCar = !isOnlineRace && isSharedCarDiscipline(activeDiscipline);
  const isSingleCarRace = isSharedCar || isOnlineRace;
  const hasFuelLitersSystem = isOnlineRace || (!isEndurance && isGT);
  const gtTierIndex = onlineRaceConfig ? 2 : story?.seriesTierIndex ?? 0;
  const isGTDiv1 = isGT && gtTierIndex === 0;
  const isMulti = !onlineRaceConfig && isMulticlassRace(activeDiscipline, gtTierIndex);
  const isWideTrack = isEndurance || isMulti;
  const enduranceDurationSec = isEndurance ? getEnduranceRaceDurationSec(gtTierIndex) : 0;
  const allowedCompounds: TyreCompoundId[] = isGTDiv1 ? ['H', 'W'] : ALL_COMPOUNDS;
  const weekendTyreStock = !onlineRaceConfig ? story?.weekend.tyreStock : undefined;
  const totalWeekendTyresLeft = weekendTyreStock
    ? allowedCompounds.reduce((sum, cmp) => sum + Math.max(0, weekendTyreStock[cmp] ?? 0), 0)
    : null;

  const consumeWeekendTyreRef = useRef(consumeWeekendTyre);
  consumeWeekendTyreRef.current = consumeWeekendTyre;
  const ensureEmergencyRaceTyresRef = useRef(ensureEmergencyRaceTyres);
  ensureEmergencyRaceTyresRef.current = ensureEmergencyRaceTyres;
  const raceStockMirrorRef = useRef<Record<TyreCompoundId, number> | null>(null);
  useEffect(() => {
    raceStockMirrorRef.current = weekendTyreStock ? { ...weekendTyreStock } : null;
  }, [weekendTyreStock]);
  const chargedPitKeysRef = useRef<Set<string>>(new Set());
  const emergencyCheckedRef = useRef(false);

  const totalSimLaps = getActualRaceLaps(
    circuit,
    activeDiscipline,
    story?.seriesTierIndex ?? 0,
    onlineRaceConfig?.totalLapsOverride
  );

  const [cars, setCars] = useState<SimCarState[]>(() =>
    buildInitialGrid(
      story,
      story?.difficulty ?? 'desafiante',
      activeDiscipline,
      onlineRaceConfig,
      gtTierIndex
    )
  );
  const [startPhase, setStartPhase] = useState<'strategy' | 'lights' | 'go' | 'racing'>(() =>
    onlineRaceConfig?.preRaceStrategy ? 'lights' : 'strategy'
  );
  const [preRaceTab, setPreRaceTab] = useState<'strategy' | 'grid'>('strategy');
  const [startComp1, setStartComp1] = useState<TyreCompoundId | null>(() =>
    onlineRaceConfig?.preRaceStrategy?.startCompound ?? (isGTDiv1 ? 'H' : null)
  );
  const [startComp2, setStartComp2] = useState<TyreCompoundId | null>(() =>
    onlineRaceConfig?.preRaceStrategy?.startCompound ?? null
  );
  const [nextTargetComp1, setNextTargetComp1] = useState<TyreCompoundId>(() =>
    onlineRaceConfig?.preRaceStrategy?.nextCompound ?? (isGTDiv1 ? 'H' : 'M')
  );
  const [nextTargetComp2, setNextTargetComp2] = useState<TyreCompoundId>(() =>
    onlineRaceConfig?.preRaceStrategy?.nextCompound ?? 'H'
  );
  const [gtStartDriverSlot, setGtStartDriverSlot] = useState<1 | 2 | 3>(1);
  const [gtStartFuelLiters, setGtStartFuelLiters] = useState<number>(
    onlineRaceConfig?.preRaceStrategy?.startFuelLiters ?? 75
  );
  const [gtRefuelLiters, setGtRefuelLiters] = useState<number>(
    onlineRaceConfig?.preRaceStrategy?.refuelTargetLiters ?? 100
  );
  const [enduranceStartFuelPct, setEnduranceStartFuelPct] = useState<20 | 40 | 60 | 80 | 100>(100);
  const [enduranceRefuelPct, setEnduranceRefuelPct] = useState<EnduranceFuelOption>(100);
  const [litLights, setLitLights] = useState<number>(0);
  const [running, setRunning] = useState(false);
  const [speedMult, setSpeedMult] = useState<1 | 2 | 3 | 4>(1);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [camMode, setCamMode] = useState<CameraMode3D>(settings.defaultRaceCamera);
  const [focusDriver, setFocusDriver] = useState<'ambos' | 1 | 2>(isSingleCarRace ? 1 : 'ambos');
  const wasRunningBeforePhotoRef = useRef(false);
  const savedSpeedBeforePitRef = useRef<(1 | 2 | 3 | 4) | null>(null);
  const watchedPitLockActiveRef = useRef(false);

  const syncPitSpeedForSlot = (targetSlot: 1 | 2) => {
    if (isOnlineRace) return;
    const targetCar = carsRef.current.find((c) => c.driverIndex === targetSlot);
    if (targetCar?.inPit) {
      if (!watchedPitLockActiveRef.current) {
        savedSpeedBeforePitRef.current = speedRef.current;
        watchedPitLockActiveRef.current = true;
      }
      if (speedRef.current !== 1) {
        speedRef.current = 1;
        setSpeedMult(1);
      }
    } else if (watchedPitLockActiveRef.current) {
      const restore = savedSpeedBeforePitRef.current;
      savedSpeedBeforePitRef.current = null;
      watchedPitLockActiveRef.current = false;
      if (restore !== null && restore !== speedRef.current) {
        speedRef.current = restore;
        setSpeedMult(restore);
      }
    }
  };

  const handleSwitchWatchedDriver = (nextSlot: 1 | 2) => {
    if (isSingleCarRace) return;
    setFocusDriver(nextSlot);
    if (camMode === 'seguir' || camMode === 'seguir2') {
      setCamMode(nextSlot === 2 ? 'seguir2' : 'seguir');
    }
    syncPitSpeedForSlot(nextSlot);
  };

  const handleFocusDriverChange = (next: 'ambos' | 1 | 2) => {
    if (isSingleCarRace) {
      setFocusDriver(1);
      syncPitSpeedForSlot(1);
      return;
    }
    const resolved: 'ambos' | 1 | 2 =
      camMode === 'cockpit' && next === 'ambos' ? 1 : next;
    setFocusDriver(resolved);
    syncPitSpeedForSlot(resolved === 2 ? 2 : 1);
  };

  const handleManualSpeedChange = (spd: 1 | 2 | 3 | 4) => {
    if (isOnlineRace) return;
    const activeSlot: 1 | 2 = isSingleCarRace
      ? 1
      : camMode === 'seguir2' || focusDriver === 2
        ? 2
        : 1;
    const activeCar = carsRef.current.find((c) => c.driverIndex === activeSlot);
    if (activeCar?.inPit) {
      // Locked at 1X while watched driver is in the pit lane
      if (!watchedPitLockActiveRef.current) {
        savedSpeedBeforePitRef.current = spd;
        watchedPitLockActiveRef.current = true;
      }
      setSpeedMult(1);
      return;
    }
    savedSpeedBeforePitRef.current = null;
    watchedPitLockActiveRef.current = false;
    setSpeedMult(spd);
  };

  const handleCamModeChange = (next: CameraMode3D) => {
    const enteringPhoto = next === 'camara' || next === 'libre';
    const leavingPhoto =
      (camMode === 'camara' || camMode === 'libre') && !enteringPhoto;

    if (!isOnlineRace) {
      if (enteringPhoto && running) {
        wasRunningBeforePhotoRef.current = true;
        setRunning(false);
      } else if (leavingPhoto && wasRunningBeforePhotoRef.current) {
        wasRunningBeforePhotoRef.current = false;
        setRunning(true);
      }
    }

    setCamMode(next);
    if (next === 'satelite') {
      const nextFocus: 'ambos' | 1 | 2 = isSingleCarRace ? 1 : 'ambos';
      setFocusDriver(nextFocus);
      syncPitSpeedForSlot(1);
    } else if (next === 'seguir') {
      setFocusDriver(1);
      syncPitSpeedForSlot(1);
    } else if (next === 'seguir2' && !isSingleCarRace) {
      setFocusDriver(2);
      syncPitSpeedForSlot(2);
    } else if (next === 'cockpit') {
      // Cockpit is always locked to one driver (never 'ambos')
      const lockedSlot: 1 | 2 = isSingleCarRace
        ? 1
        : focusDriver === 2 || camMode === 'seguir2'
          ? 2
          : 1;
      setFocusDriver(lockedSlot);
      syncPitSpeedForSlot(lockedSlot);
    }
  };
  const [showTower, setShowTower] = useState(true);
  const [showMobileTower, setShowMobileTower] = useState(false);
  const [showStrategyHud, setShowStrategyHud] = useState(true);
  const [towerClassFilter, setTowerClassFilter] = useState<'all' | 'HYP' | 'GT'>('all');
  const [raceRemainingSec, setRaceRemainingSec] = useState<number>(enduranceDurationSec);
  const [liveChatOpen, setLiveChatOpen] = useState<boolean>(true);
  const [liveChatDraft, setLiveChatDraft] = useState<string>('');
  const [liveChatSending, setLiveChatSending] = useState<boolean>(false);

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
  const [raceFinishPhase, setRaceFinishPhase] = useState<'racing' | 'chequered' | 'outro'>('racing');
  const [outroFadeVeil, setOutroFadeVeil] = useState(false);

  const finishedRef = useRef(false);
  const chequeredFlagRef = useRef(false);
  const outroStartedRef = useRef(false);
  const finishOrderCounterRef = useRef(0);
  const raceElapsedSecRef = useRef(0);
  const raceRemainingSecRef = useRef(enduranceDurationSec);
  const leaderFinishSecRef = useRef<number | null>(null);
  const finalSnapshotRef = useRef<SimCarState[] | null>(null);
  const outroTimersRef = useRef<number[]>([]);
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const speedRef = useRef(speedMult);
  speedRef.current = speedMult;
  const carsRef = useRef<SimCarState[]>(cars);
  const simSnapshotRef = useRef<RaceSimSnapshot | null>(null);
  useEffect(() => {
    if (!running) {
      carsRef.current = cars;
    }
  }, [cars, running]);

  const reliabilityLvl = story
    ? story.hqModules.find((m) => m.id === 'reliability')?.level ?? 1
    : onlineRaceConfig?.hqStats.chassisLvl ?? 1;
  const batteryLvl = story
    ? story.hqModules.find((m) => m.id === 'battery')?.level ?? 1
    : onlineRaceConfig?.tecnologiaLvl ?? onlineRaceConfig?.hqStats.engineLvl ?? 1;
  const drsLvl = story
    ? story.hqModules.find((m) => m.id === 'drs')?.level ?? 1
    : onlineRaceConfig?.tecnologiaLvl ?? onlineRaceConfig?.hqStats.drsLvl ?? 1;
  const tyresLvl = story ? story.hqModules.find((m) => m.id === 'tyres')?.level ?? 0 : 0;
  const raceDifficulty = story?.difficulty ?? 'desafiante';

  // Parada más lenta en GT (ruedas cerradas) y Resistencia (repostaje + relevo de piloto)
  const strategistStars = story?.staff.strategist?.stars ?? 2.8;
  const basePitSec = Math.max(1.9, 4.9 - (strategistStars - 1) * 0.72);
  const playerPitTimeSec = Number(
    (isEndurance ? basePitSec + 1.4 : isGT ? basePitSec + 1.1 : basePitSec).toFixed(2)
  );

  const raceEngStars = story?.staff.race_engineer?.stars ?? 2.5;
  const rainLeadWarningLaps =
    raceEngStars >= 4.5 ? 4.2 : raceEngStars >= 3.5 ? 2.5 : raceEngStars >= 2.5 ? 1.3 : 0.25;

  const tyreWearMitigation = getTyreWearMitigation(reliabilityLvl, tyresLvl);
  const discWearMult = getDisciplineWearMult(activeDiscipline);
  // Batería no recuperable: descarga progresiva y ligada al nivel de Tecnología -> Batería en el HQ
  const batteryDrainRate = Math.max(0.65, 2.35 - (batteryLvl - 1) * 0.19);
  const drsExtraSpeed = isGT ? 0.016 : 0.012 + (drsLvl - 1) * 0.0016;

  const onRaceCompleteRef = useRef(onRaceComplete);
  onRaceCompleteRef.current = onRaceComplete;

  const curvatureProfile = useMemo(
    () => buildCircuitCurvatureProfile(circuit.svg.trackPath),
    [circuit.svg.trackPath]
  );
  const trackLateralLimit = useMemo(
    () => getCircuitLateralLimit(circuit.id, circuit.characteristics, isWideTrack),
    [circuit.id, circuit.characteristics, isWideTrack]
  );
  const pitAnchor = useMemo(
    () => computePitLaneAnchor(circuit.svg.trackPath, circuit.svg.pitPath),
    [circuit.svg.trackPath, circuit.svg.pitPath]
  );
  const pitLaneSpec = useMemo(
    () => getPitLaneSpecForCircuit(circuit.id),
    [circuit.id]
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
    if (startPhase !== 'strategy' || emergencyCheckedRef.current) return;
    if (!weekendTyreStock) return;
    emergencyCheckedRef.current = true;
    const neededSets = isSingleCarRace ? 1 : 2;
    const totalDry =
      (weekendTyreStock.S ?? 0) + (weekendTyreStock.M ?? 0) + (weekendTyreStock.H ?? 0);
    if (totalDry < neededSets) {
      ensureEmergencyRaceTyresRef.current(neededSets);
      showToast('FIA asignó juegos Duros (H) de emergencia para poder disputar la carrera.');
    }
  }, [startPhase, weekendTyreStock, isSingleCarRace, showToast]);

  useEffect(() => {
    if (!weekendTyreStock) return;
    const availableOrder: TyreCompoundId[] =
      weather === 'lluvia' ? ['W', 'M', 'H', 'S'] : ['M', 'H', 'S', 'W'];
    const fallback = availableOrder.find(
      (cmp) => allowedCompounds.includes(cmp) && (weekendTyreStock[cmp] ?? 0) > 0
    );
    if (!fallback) return;

    if (startPhase === 'strategy') {
      if ((weekendTyreStock[nextTargetComp1] ?? 0) <= 0) {
        setNextTargetComp1(fallback);
      }
      if ((weekendTyreStock[nextTargetComp2] ?? 0) <= 0) {
        setNextTargetComp2(fallback);
      }
      return;
    }

    setCars((prev) => {
      let changed = false;
      const mapped = prev.map((c) => {
        if (!c.driverIndex) return c;
        if ((weekendTyreStock[c.nextCompound] ?? 0) <= 0) {
          changed = true;
          return { ...c, nextCompound: fallback };
        }
        return c;
      });
      return changed ? mapped : prev;
    });
  }, [weekendTyreStock, startPhase, weather, allowedCompounds, nextTargetComp1, nextTargetComp2]);

  const gtFuelBurnPerLapBase = useMemo(
    () => Math.max(5.2, Math.min(9.6, 122 / Math.max(10, totalSimLaps))),
    [totalSimLaps]
  );
  const gtHealthLossPerLapBase = useMemo(
    () => Math.max(5.8, Math.min(11.2, 132 / Math.max(10, totalSimLaps))),
    [totalSimLaps]
  );

  const sortCarsForStandings = (list: SimCarState[]): SimCarState[] => {
    const getRankDist = (c: SimCarState) =>
      c.finished && c.finishTargetLap !== undefined ? c.finishTargetLap : c.totalDist;
    return [...list].sort((a, b) => {
      if (Boolean(a.dsqReason) !== Boolean(b.dsqReason)) return a.dsqReason ? 1 : -1;
      if (Boolean(a.dnf) !== Boolean(b.dnf)) return a.dnf ? 1 : -1;
      const da = getRankDist(a);
      const db = getRankDist(b);
      if (Math.abs(db - da) > 1e-6) return db - da;
      if (a.finished && b.finished) {
        return (a.finishOrder ?? 999) - (b.finishOrder ?? 999);
      }
      return b.totalDist - a.totalDist;
    });
  };

  const finalizeRace = (snapshot: SimCarState[]) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const evaluated = snapshot.map((c) => {
      const copy: SimCarState = {
        ...c,
        driverHealth: c.driverHealth ? { ...c.driverHealth } : undefined,
        driverDriveTimeSec: c.driverDriveTimeSec ? { ...c.driverDriveTimeSec } : undefined,
      };
      if (copy.crewDrivers && copy.crewDrivers.length >= 3) {
        const t = copy.driverDriveTimeSec ?? { 1: 0, 2: 0, 3: 0 };
        if (t[1] <= 0.1 || t[2] <= 0.1 || t[3] <= 0.1) {
          copy.dnf = true;
          copy.dsqReason = 'DSQ · RELEVO OBLIGATORIO INCUMPLIDO';
          copy.dnfReason = 'DSQ · RELEVO OBLIGATORIO';
        }
      }
      return copy;
    });
    const sorted = sortCarsForStandings(evaluated);
    const finishLineDist = totalSimLaps + 1;
    const leaderRankDist =
      sorted[0]?.finished && sorted[0]?.finishTargetLap !== undefined
        ? sorted[0].finishTargetLap
        : sorted[0]?.totalDist ?? 1;
    const leaderTime = leaderFinishSecRef.current;

    let hypPos = 0;
    let gtPos = 0;
    const classPosById = new Map<string, number>();

    sorted.forEach((c, idx) => {
      c.position = idx + 1;
      if (c.carClass === 'HYP') {
        hypPos += 1;
        classPosById.set(c.id, hypPos);
      } else if (c.carClass === 'GT') {
        gtPos += 1;
        classPosById.set(c.id, gtPos);
      }
      if (c.dnf) {
        c.gapToLeaderSec = 0;
      } else if (idx === 0) {
        c.gapToLeaderSec = 0;
      } else if (c.finished && leaderTime !== null) {
        const timeDelta = Math.max(0.05, (c.finishTimeSec ?? leaderTime) - leaderTime);
        const targetLap = c.finishTargetLap ?? finishLineDist;
        c.gapToLeaderSec =
          targetLap < finishLineDist
            ? Number(((finishLineDist - targetLap) * 88 + timeDelta).toFixed(3))
            : Number(timeDelta.toFixed(3));
      } else {
        const cRankDist = c.finished && c.finishTargetLap !== undefined ? c.finishTargetLap : c.totalDist;
        c.gapToLeaderSec = Number(Math.max(0.05, (leaderRankDist - cRankDist) * 92).toFixed(3));
      }
    });
    const p1CarObj = sorted.find((c) => c.driverIndex === 1);
    const p1Final = (isMulti && p1CarObj ? classPosById.get(p1CarObj.id) : undefined) ?? p1CarObj?.position ?? 10;
    const p2Final = isSingleCarRace
      ? p1Final
      : sorted.find((c) => c.driverIndex === 2)?.position ?? 14;
    const classification = sorted.map((c) => ({
      id: c.id,
      name:
        c.isSharedGTCar && c.crewDrivers && c.crewDrivers.length >= 2
          ? c.crewDrivers.map((d) => d.shortName).join(' / ')
          : c.fullName,
      teamName: c.teamName,
      position: c.position,
      teamColor: c.teamColor,
      gapSec: c.gapToLeaderSec,
      pitStops: c.pitStops,
      isPlayer: Boolean(c.driverIndex),
      dnf: Boolean(c.dnf),
      carClass: c.carClass,
      classPosition: classPosById.get(c.id),
      dsqReason: c.dsqReason,
    }));
    window.setTimeout(() => {
      setRunning(false);
      raceAudioEngine.stop();
      onRaceCompleteRef.current(p1Final, p2Final, classification);
    }, 0);
  };

  const beginPostRaceOutro = (snapshot: SimCarState[]) => {
    if (outroStartedRef.current || finishedRef.current) return;
    outroStartedRef.current = true;
    finalSnapshotRef.current = sortCarsForStandings(snapshot);
    setRaceFinishPhase('outro');

    const is3D = viewModeRef.current === '3d';
    const totalMs = is3D ? 3200 : 1650;
    const veilMs = is3D ? 2350 : 950;

    const veilTimer = window.setTimeout(() => {
      setOutroFadeVeil(true);
    }, veilMs);
    const doneTimer = window.setTimeout(() => {
      finalizeRace(finalSnapshotRef.current ?? snapshot);
    }, totalMs);
    outroTimersRef.current.push(veilTimer, doneTimer);
  };

  useEffect(() => {
    if (!running) return;
    const baseLapRate = isEndurance ? 0.042 : isGT ? 0.044 : 0.041;
    const FIXED_DT = 1 / 60;
    const MAX_STEPS_PER_FRAME = 16;
    const UI_SYNC_INTERVAL_MS = 66; // ~15 Hz React timing tower updates while 3D runs full 60/144 FPS

    const buildSnapshotMap = (
      list: SimCarState[],
      speedMap?: Map<string, number>
    ): Record<string, RaceCarSnapshotEntry> => {
      const map: Record<string, RaceCarSnapshotEntry> = {};
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const curv = sampleTrackCurvature(curvatureProfile, c.totalDist);
        const curvAhead = sampleTrackCurvature(curvatureProfile, c.totalDist + 0.014);
        const combinedTurn =
          curv.turnSign * curv.curvature * 0.62 +
          curvAhead.turnSign * curvAhead.curvature * 0.38;
        map[c.id] = {
          progress: ((c.totalDist % 1) + 1) % 1,
          lateralOffset: c.lateralOffset,
          pitProgress: c.pitProgress,
          inPit: c.inPit,
          pitPhase: c.pitPhase,
          pitBoxT: c.pitBoxT,
          pitStopDurationSec: c.pitStopDurationSec,
          pitStopElapsedSec: c.pitStopElapsedSec,
          pitDoubleStackWait: c.pitDoubleStackWait,
          pitFumbleSec: c.pitFumbleSec,
          pitFumbleWheel: c.pitFumbleWheel,
          drsActive: c.drsActive,
          speedNorm: speedMap?.get(c.id) ?? (c.inPit ? 0.32 : c.finished ? 0.56 : 0.92),
          steerTarget: Math.max(-1, Math.min(1, combinedTurn * 1.42)),
          tyreCompound: c.compound,
          tyreWear: c.tyreWear,
        };
      }
      return map;
    };

    const runFixedStep = (dtSim: number): { next: SimCarState[]; speedMap: Map<string, number> } => {
      const prev = carsRef.current;
      const speedMap = new Map<string, number>();
      raceElapsedSecRef.current += dtSim;
      if (isEndurance && !chequeredFlagRef.current) {
        const prevWhole = Math.ceil(raceRemainingSecRef.current);
        raceRemainingSecRef.current = Math.max(0, raceRemainingSecRef.current - dtSim);
        const nextWhole = Math.ceil(raceRemainingSecRef.current);
        if (nextWhole !== prevWhole || raceRemainingSecRef.current <= 0) {
          setRaceRemainingSec(raceRemainingSecRef.current);
        }
      }
      const finishLineDist = totalSimLaps + 1;

      const next: SimCarState[] = prev.map((c) => ({
        ...c,
        driverHealth: c.driverHealth ? { ...c.driverHealth } : undefined,
        driverDriveTimeSec: c.driverDriveTimeSec ? { ...c.driverDriveTimeSec } : undefined,
      }));
      const sortedOrder = sortCarsForStandings(next);
      next.splice(0, next.length, ...sortedOrder);

      const leaderDist = next[0].totalDist;
      const leaderLapExact = leaderDist;
      const isRainingNow =
        rainStartLap !== null &&
        leaderLapExact >= rainStartLap &&
        leaderLapExact <= rainStartLap + 3.8;

        const intendedInputs = next.map((car, i) => {
          if (car.dnf) {
            return {
              id: car.id,
              driverIndex: car.driverIndex,
              carClass: car.carClass,
              totalDist: car.totalDist,
              lateralOffset: car.lateralOffset,
              inPit: false,
              startGrid: car.startGrid,
              attack: car.attack,
              defense: car.defense,
              paceMode: car.paceMode,
              drsActive: false,
              ersEnabled: false,
              finished: false,
              intendedSpeedFactor: 0,
            };
          }

          if (car.finished) {
            car.drsActive = false;
            car.ersEnabled = false;
            car.isBattling = false;
            car.pitRequested = false;
            return {
              id: car.id,
              driverIndex: car.driverIndex,
              carClass: car.carClass,
              totalDist: car.totalDist,
              lateralOffset: car.lateralOffset,
              inPit: false,
              startGrid: car.startGrid,
              attack: car.attack,
              defense: car.defense,
              paceMode: 'conservar' as const,
              drsActive: false,
              ersEnabled: false,
              finished: true,
              intendedSpeedFactor: 0.56,
            };
          }

          const carAhead = i > 0 && !next[i - 1].dnf && !next[i - 1].finished ? next[i - 1] : null;
          const currentLap = Math.max(1, Math.floor(car.totalDist));
          const carIsGTType = car.carClass === 'GT' || (!car.carClass && isGT);
          const carIsHypType = car.carClass === 'HYP' || (!car.carClass && isEndurance);
          const carHas3Drivers = Boolean(car.crewDrivers && car.crewDrivers.length >= 3);

          // Estrategia automática de IA: desgaste, lluvia, combustible, salud (>=20%) y relevos obligatorios (3 pilotos)
          if (
            !chequeredFlagRef.current &&
            !car.driverIndex &&
            car.pitPhase === 'none' &&
            !car.pitRequested
          ) {
            const lapsLeft = isEndurance
              ? Math.max(1, raceRemainingSecRef.current / 22)
              : totalSimLaps - currentLap;
            const timeLeftSec = isEndurance ? raceRemainingSecRef.current : lapsLeft * 22;
            const activeAiSlot = car.activeDriverSlot ?? 1;
            const aiActiveHealth = car.driverHealth?.[activeAiSlot] ?? 100;
            const pendingEnduranceDriver = carHas3Drivers
              ? car.crewDrivers!.find(
                  (d) =>
                    d.slot !== activeAiSlot &&
                    (car.driverDriveTimeSec?.[d.slot] ?? 0) <= 1.0
                )
              : undefined;
            const mandatoryEnduranceSwapWindow =
              Boolean(pendingEnduranceDriver) &&
              ((pendingEnduranceDriver!.slot === 2 &&
                timeLeftSec <= enduranceDurationSec * 0.68) ||
                (pendingEnduranceDriver!.slot === 3 &&
                  timeLeftSec <= enduranceDurationSec * 0.36) ||
                timeLeftSec <= 85);

            const needRainPit = isRainingNow && car.compound !== 'W' && timeLeftSec > 45;
            const needDryPit = !isRainingNow && car.compound === 'W' && timeLeftSec > 45;
            const needEnduranceFuel =
              carIsHypType &&
              isEndurance &&
              car.fuelPct < 22 &&
              (timeLeftSec > 28 || car.fuelPct < 8);
            const needGTFuel = hasFuelLitersSystem && car.fuelLiters < 19 && lapsLeft >= 1.5;
            const needCrewHealthSwap =
              (carIsGTType || isEndurance) && aiActiveHealth < 28 && timeLeftSec > 38;
            const undercutUpper = car.compound === 'H' ? 56 : 43;
            const undercutLower = car.compound === 'H' ? 44 : 26;
            const aiCliffTrigger = car.compound === 'H' ? 48 : 30;
            const undercutWindow =
              !isGTDiv1 &&
              !isEndurance &&
              Boolean(carAhead) &&
              car.gapAheadSec < 1.8 &&
              car.tyreWear < undercutUpper &&
              car.tyreWear > undercutLower &&
              lapsLeft >= 4 &&
              !carAhead?.inPit &&
              car.lastPitLap + 3 < currentLap;
            const needTyrePit = car.tyreWear < aiCliffTrigger && timeLeftSec > 45;

            if (
              (needRainPit ||
                needDryPit ||
                needEnduranceFuel ||
                needGTFuel ||
                needCrewHealthSwap ||
                mandatoryEnduranceSwapWindow ||
                needTyrePit ||
                undercutWindow) &&
              car.pitStops < 8
            ) {
              car.pitRequested = true;
              if (car.crewDrivers && car.crewDrivers.length >= 2) {
                if (mandatoryEnduranceSwapWindow && pendingEnduranceDriver) {
                  car.driverSwapRequested = true;
                  car.driverSwapTargetSlot = pendingEnduranceDriver.slot;
                } else if (needCrewHealthSwap || aiActiveHealth < 46) {
                  const healthiest = [...car.crewDrivers]
                    .filter((d) => d.slot !== activeAiSlot)
                    .sort(
                      (a, b) =>
                        (car.driverHealth?.[b.slot] ?? 100) -
                        (car.driverHealth?.[a.slot] ?? 100)
                    )[0];
                  car.driverSwapRequested = true;
                  car.driverSwapTargetSlot = healthiest?.slot;
                }
              }
              if (hasFuelLitersSystem) {
                const fuelNeededToFinish = Math.ceil((lapsLeft + 1.5) * gtFuelBurnPerLapBase);
                if (car.fuelLiters >= fuelNeededToFinish) {
                  car.refuelTargetLiters = 0;
                } else {
                  car.refuelTargetLiters = Math.min(100, Math.max(55, fuelNeededToFinish));
                }
              }
              if (isEndurance) {
                const neededFuelPct = Math.ceil((timeLeftSec / 220) * 100) + 12 - car.fuelPct;
                car.fuelAddPct =
                  neededFuelPct <= 5
                    ? 0
                    : neededFuelPct <= 20
                      ? 20
                      : neededFuelPct <= 40
                        ? 40
                        : neededFuelPct <= 60
                          ? 60
                          : neededFuelPct <= 80
                            ? 80
                            : 100;
              }
              car.nextCompound = needRainPit
                ? 'W'
                : isGTDiv1
                  ? 'H'
                  : undercutWindow
                    ? 'S'
                    : lapsLeft > 8.5
                      ? 'H'
                      : lapsLeft > 5.2
                        ? 'M'
                        : 'S';
            }
          }

          if (car.pitPhase !== 'none') {
            return {
              id: car.id,
              driverIndex: car.driverIndex,
              carClass: car.carClass,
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
            approxGapAheadSec < (carIsGTType ? 1.25 : 1.0) &&
            currentLap >= 2 &&
            !isRainingNow &&
            (carIsGTType || insideDrsStraight);

          // En GT: Push-to-Pass (P2P); en Monoplazas/Resistencia: Batería no recargable
          let wantBoost = false;
          if (carIsGTType) {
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
            const aiErsThreshold =
              raceDifficulty === 'desafiante' || raceDifficulty === 'estresante' ? 12 : 18;
            const autoAiBoost =
              !car.driverIndex && inDrsRange && car.ersCharge > aiErsThreshold;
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

          car.drsActive = carIsGTType
            ? wantBoost
            : inDrsRange && (car.driverIndex ? car.ersEnabled || car.paceMode !== 'conservar' : true);

          const compMeta = TYRE_COMPOUND_META[car.compound];
          const skillNorm = (car.baseSkill - 75) * (carIsGTType ? 0.0014 : 0.0022);
          const classPaceOffset = isMulti ? (carIsHypType ? 0.13 : -0.06) : 0;
          const paceBonus =
            car.paceMode === 'empujar' ? 0.017 : car.paceMode === 'conservar' ? -0.013 : 0;
          const boostBonus =
            (wantBoost && car.ersCharge > 0.1 ? (carIsGTType ? 0.022 : 0.018) : 0) +
            (!carIsGTType && car.drsActive ? (car.driverIndex ? drsExtraSpeed : 0.012) : 0);
          const freshTyreBoost =
            car.freshTyreBonusTimer > 0 && (!isRainingNow || car.compound === 'W') ? 0.013 : 0;
          const cliffPenalty = getTyreCliffEffects(car.compound, car.tyreWear).speedPenalty;
          const fuelLimpPenalty = isEndurance && car.fuelPct < 5 ? -0.085 : 0;

          // Salud mínima 20% compartida entre GT & Resistencia: sin accidente automático, pérdida de ritmo bajo 30%
          let crewHealthPenalty = 0;
          let gtFuelWeightMod = 0;
          if (carIsGTType || isEndurance) {
            const activeSlot = car.activeDriverSlot ?? 1;
            const activeHealth = car.driverHealth?.[activeSlot] ?? 100;
            if (activeHealth < 30) {
              crewHealthPenalty = -0.018 - ((30 - activeHealth) / 10) * 0.065;
            } else if (activeHealth < 60) {
              crewHealthPenalty = -0.018 * ((60 - activeHealth) / 30);
            }
            if (hasFuelLitersSystem) {
              gtFuelWeightMod = (55 - car.fuelLiters) * 0.00018;
            }
          }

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
            !carIsGTType && approxGapAheadSec < 0.32 && !car.drsActive ? -0.005 : 0;

          const intendedSpeed = Math.max(
            0.52,
            1.0 +
              classPaceOffset +
              skillNorm +
              compMeta.paceBonus +
              paceBonus +
              boostBonus +
              freshTyreBoost +
              cliffPenalty +
              fuelLimpPenalty +
              crewHealthPenalty +
              gtFuelWeightMod +
              rainEffect +
              trafficDrag
          );

          return {
            id: car.id,
            driverIndex: car.driverIndex,
            carClass: car.carClass,
            totalDist: car.totalDist,
            lateralOffset: car.lateralOffset,
            inPit: false,
            startGrid: car.startGrid,
            attack: car.attack,
            defense: car.defense,
            paceMode: car.paceMode,
            drsActive: car.drsActive,
            ersEnabled: car.ersEnabled,
            tyreCompound: car.compound,
            tyreWear: car.tyreWear,
            intendedSpeedFactor: intendedSpeed,
          };
        });

        // Resolver físicas Wheel-to-Wheel para toda la parrilla
        const w2wMap = resolveWheelToWheelStep(
          intendedInputs,
          curvatureProfile,
          activeDiscipline,
          baseLapRate,
          dtSim,
          trackLateralLimit
        );

        for (let i = 0; i < next.length; i++) {
          const car = next[i];
          if (car.dnf) {
            car.inPit = false;
            car.drsActive = false;
            car.isBattling = false;
            continue;
          }

          if (car.finished) {
            const w2wCool = w2wMap.get(car.id);
            const coolRate = baseLapRate * 0.56 * dtSim;
            car.totalDist += coolRate;
            car.inPit = false;
            car.drsActive = false;
            car.ersEnabled = false;
            car.isBattling = false;
            if (w2wCool) {
              car.lateralOffset = car.lateralOffset * 0.85 + w2wCool.targetLateralOffset * 0.15;
            }
            continue;
          }

          const currentLap = Math.max(1, Math.floor(car.totalDist));

          // Recuperación continua de todos los pilotos que descansan en el box (GT y Resistencia)
          if ((isGT || isEndurance) && car.driverHealth) {
            const activeSlot = car.activeDriverSlot ?? 1;
            const recoveryInc = isEndurance ? dtSim * 0.65 : baseLapRate * 10.2 * dtSim;
            const slots: (1 | 2 | 3)[] = car.crewDrivers?.length === 3 ? [1, 2, 3] : [1, 2];
            slots.forEach((slotKey) => {
              if (slotKey !== activeSlot) {
                car.driverHealth![slotKey] = Math.min(100, car.driverHealth![slotKey] + recoveryInc);
              }
            });
          }

          if (car.pitPhase !== 'none') {
            car.inPit = true;
            car.drsActive = false;
            car.isBattling = false;

            const teammateInBox = next.some(
              (other) =>
                other.id !== car.id &&
                !other.dnf &&
                other.pitSlotIndex === car.pitSlotIndex &&
                (other.pitPhase === 'stopped' ||
                  (other.pitPhase === 'braking' && other.pitProgress > car.pitProgress))
            );

            const pitOutcome = stepPitLanePhase(car, {
              dtSec: dtSim,
              baseLapRate,
              pitSpanDist: car.pitSpanDist,
              teammateInBox,
              pitSpec: pitLaneSpec,
            });
            car.pitTimerSec =
              car.pitPhase === 'stopped'
                ? Math.max(0, car.pitStopDurationSec - car.pitStopElapsedSec)
                : 0;
            speedMap.set(car.id, pitOutcome.speedNorm);

            if (pitOutcome.fitTyresNow) {
              let targetComp: TyreCompoundId =
                isGTDiv1 && car.nextCompound !== 'W' ? 'H' : car.nextCompound;
              let noFreshTyreAvailable = false;

              if (car.driverIndex && raceStockMirrorRef.current) {
                const pitChargeKey = `${car.id}-stop-${car.pitStops}`;
                if (!chargedPitKeysRef.current.has(pitChargeKey)) {
                  const mirror = raceStockMirrorRef.current;
                  if ((mirror[targetComp] ?? 0) <= 0) {
                    const fallbackOrder: TyreCompoundId[] = isRainingNow
                      ? ['W', 'M', 'H', 'S']
                      : ['M', 'H', 'S', 'W'];
                    const available = fallbackOrder.find(
                      (cmp) => allowedCompounds.includes(cmp) && (mirror[cmp] ?? 0) > 0
                    );
                    if (available) {
                      targetComp = available;
                    } else {
                      targetComp = car.compound;
                      chargedPitKeysRef.current.add(pitChargeKey);
                      noFreshTyreAvailable = true;
                    }
                  }
                  if (!noFreshTyreAvailable && (mirror[targetComp] ?? 0) > 0) {
                    chargedPitKeysRef.current.add(pitChargeKey);
                    mirror[targetComp] = Math.max(0, (mirror[targetComp] ?? 0) - 1);
                    const fittedCmp = targetComp;
                    window.setTimeout(() => {
                      consumeWeekendTyreRef.current({ [fittedCmp]: 1 });
                    }, 0);
                  }
                }
              }

              car.compound = targetComp;
              if (!noFreshTyreAvailable) {
                car.tyreWear = 100;
              }

              if (isEndurance) {
                const addPct = car.fuelAddPct ?? 100;
                if (addPct === 100) {
                  car.fuelPct = 100;
                } else if (addPct > 0) {
                  car.fuelPct = Math.min(100, car.fuelPct + addPct);
                }
              } else {
                car.fuelPct = 100;
              }

              if (hasFuelLitersSystem && car.refuelTargetLiters > 0) {
                car.fuelLiters = Math.min(
                  car.maxFuelLiters,
                  Math.max(car.fuelLiters, car.refuelTargetLiters)
                );
              }

              // Relevo de piloto compartido (2 pilotos en GT / 3 pilotos en Resistencia)
              if ((isGT || isEndurance) && car.driverSwapRequested && car.crewDrivers && car.crewDrivers.length >= 2) {
                const currSlot = car.activeDriverSlot ?? 1;
                const crewLen = car.crewDrivers.length;
                const targetSlot: 1 | 2 | 3 =
                  car.driverSwapTargetSlot &&
                  car.driverSwapTargetSlot !== currSlot &&
                  car.crewDrivers.some((d) => d.slot === car.driverSwapTargetSlot)
                    ? car.driverSwapTargetSlot
                    : ((((currSlot % crewLen) + 1) as 1 | 2 | 3));
                const incoming =
                  car.crewDrivers.find((d) => d.slot === targetSlot) ?? car.crewDrivers[0];
                car.activeDriverSlot = incoming.slot;
                car.fullName = incoming.fullName;
                car.shortName = incoming.shortName;
                car.baseSkill = incoming.baseSkill;
                car.attack = incoming.attack;
                car.defense = incoming.defense;
                car.stintNumber += 1;
                car.driverSwapRequested = false;
                const nextSuggest = car.crewDrivers.find((d) => d.slot !== incoming.slot);
                car.driverSwapTargetSlot = nextSuggest?.slot ?? 1;
              }
            }

            if (pitOutcome.completedStopNow) {
              car.pitTimerSec = 0;
              car.pitStops += 1;
              car.lastPitLap = currentLap;
              car.condition = Math.min(100, car.condition + (isEndurance ? 25 : 8));
              car.freshTyreBonusTimer = 26;
              car.pitFumbleSec = 0;
              car.pitFumbleWheel = null;
            }

            if (pitOutcome.exitedPitNow) {
              car.inPit = false;
              car.totalDist = car.pitStartTotalDist + car.pitSpanDist;
              continue;
            }

            car.totalDist =
              car.pitStartTotalDist + Math.min(1, car.pitProgress) * car.pitSpanDist;
            continue;
          }

          // Contador individual en pista por piloto (obligatorio > 0s en los 3 pilotos de Resistencia)
          if (car.driverDriveTimeSec && car.crewDrivers) {
            const activeSlot = car.activeDriverSlot ?? 1;
            car.driverDriveTimeSec[activeSlot] =
              (car.driverDriveTimeSec[activeSlot] ?? 0) + dtSim;
          }

          const prevDist = car.totalDist;
          const w2w = w2wMap.get(car.id);
          const finalSpeed = w2w ? w2w.finalSpeedFactor : intendedInputs[i].intendedSpeedFactor;
          speedMap.set(car.id, finalSpeed);
          const lapInc = baseLapRate * finalSpeed * dtSim;
          car.totalDist += lapInc;
          car.isBattling = Boolean(w2w?.isBattling);
          car.freshTyreBonusTimer = Math.max(0, car.freshTyreBonusTimer - dtSim);

          const compMeta = TYRE_COMPOUND_META[car.compound];
          const wetSurfaceWearMult =
            car.compound === 'W' ? (isRainingNow ? 0.72 : 1.65) : 1.0;
          const cliffWearMult = getTyreCliffEffects(car.compound, car.tyreWear).wearMultiplier;
          const dirtyAirWearMult = w2w?.inDirtyAir ? 1.16 : 1.0;
          const wearFactor =
            (car.paceMode === 'empujar' ? 1.32 : car.paceMode === 'conservar' ? 0.72 : 1.0) *
            discWearMult *
            wetSurfaceWearMult *
            cliffWearMult *
            dirtyAirWearMult *
            (car.driverIndex ? tyreWearMitigation : 1.0);
          car.tyreWear = Math.max(8, car.tyreWear - lapInc * compMeta.wearPerLap * wearFactor);

          // Resistencia: consumo de combustible % calibrado por tiempo y retiro si llega a 0%
          if (isEndurance) {
            const fuelMult =
              car.paceMode === 'empujar' ? 1.18 : car.paceMode === 'conservar' ? 0.82 : 1.0;
            const minPct = chequeredFlagRef.current ? 0.5 : 0;
            car.fuelPct = Math.max(minPct, car.fuelPct - dtSim * 0.41 * fuelMult);
            if (!chequeredFlagRef.current && car.fuelPct <= 0) {
              car.dnf = true;
              car.dnfReason = 'SIN COMBUSTIBLE (0%)';
              car.inPit = false;
              car.pitPhase = 'none';
              car.drsActive = false;
              car.isBattling = false;
              continue;
            }
          }

          // GT y Online (Monoplazas/GT): Consumo de combustible en litros y retiro si llega a 0.0 L
          if (hasFuelLitersSystem) {
            const fuelMult =
              car.paceMode === 'empujar' ? 1.16 : car.paceMode === 'conservar' ? 0.82 : 1.0;
            const minFuel = chequeredFlagRef.current ? 0.5 : 0;
            car.fuelLiters = Math.max(minFuel, car.fuelLiters - lapInc * gtFuelBurnPerLapBase * fuelMult);
            if (!chequeredFlagRef.current && car.fuelLiters <= 0) {
              car.dnf = true;
              car.dnfReason = 'SIN COMBUSTIBLE (0.0 L)';
              car.inPit = false;
              car.pitPhase = 'none';
              car.drsActive = false;
              car.isBattling = false;
              continue;
            }
          }

          // Salud física compartida GT & Resistencia: límite mínimo absoluto de 20%
          if ((isGT || isEndurance) && car.driverHealth) {
            const activeSlot = car.activeDriverSlot ?? 1;
            const healthMult =
              car.paceMode === 'empujar' ? 1.32 : car.paceMode === 'conservar' ? 0.74 : 1.0;
            const drain = isEndurance
              ? dtSim * 0.42 * healthMult
              : lapInc * gtHealthLossPerLapBase * healthMult;
            car.driverHealth[activeSlot] = Math.max(20, car.driverHealth[activeSlot] - drain);
          } else if (isOnlineRace && car.driverIndex === 1 && car.driverHealth) {
            // En Online hay 1 solo piloto sin relevos: su salud cae muy lentamente según su Físico (1-50)
            const healthMult =
              car.paceMode === 'empujar' ? 1.25 : car.paceMode === 'conservar' ? 0.78 : 1.0;
            const onlineLossPerLap =
              computeOnlineHealthLossPerRace(onlineRaceConfig?.driverPhysical ?? 20) /
              Math.max(10, totalSimLaps);
            car.driverHealth[1] = Math.max(
              20,
              car.driverHealth[1] - lapInc * onlineLossPerLap * healthMult
            );
          }

          const staminaLoss =
            lapInc * (car.paceMode === 'empujar' ? 1.85 : car.paceMode === 'conservar' ? 0.8 : 1.2);
          car.condition = Math.max(25, car.condition - staminaLoss);

          if (w2w) {
            const steerSpeed =
              w2w.isYieldingBlueFlag || w2w.isPassingLappedGT ? 9.2 : 5.6;
            const latBlend = Math.min(0.82, 1 - Math.exp(-steerSpeed * dtSim));
            car.lateralOffset =
              car.lateralOffset * (1 - latBlend) + w2w.targetLateralOffset * latBlend;
          }

          // Cruce real de la entrada del pitlane en el trazado actual
          if (
            !chequeredFlagRef.current &&
            car.pitRequested &&
            car.totalDist > 1.25 &&
            didCrossTrackProgress(prevDist, car.totalDist, pitAnchor.entryTrackT)
          ) {
            const swapExtra = (isGT || isEndurance) && car.driverSwapRequested ? 1.8 : 0;
            const enduranceAddedPct = isEndurance
              ? (car.fuelAddPct ?? 100) === 100
                ? Math.max(0, 100 - car.fuelPct)
                : Math.min(100 - car.fuelPct, car.fuelAddPct ?? 0)
              : 0;
            const enduranceRefuelExtra = isEndurance ? (enduranceAddedPct / 100) * 3.8 : 0;
            const gtLitersToAdd =
              hasFuelLitersSystem && car.refuelTargetLiters > car.fuelLiters
                ? Math.min(car.maxFuelLiters, car.refuelTargetLiters) - car.fuelLiters
                : 0;
            const gtRefuelExtra = hasFuelLitersSystem ? (gtLitersToAdd / 100) * 3.2 : 0;
            const crewLvl = car.driverIndex
              ? strategistStars
              : raceDifficulty === 'desafiante'
                ? 3.4
                : 2.6;
            const plan = computeStationaryStopPlan({
              crewLevel: crewLvl,
              reliabilityLevel: car.driverIndex ? reliabilityLvl : 2.5,
              disciplineExtraSec: isEndurance ? 0.65 : isGT ? 0.55 : 0,
              refuelExtraSec: enduranceRefuelExtra + gtRefuelExtra,
              swapExtraSec: swapExtra,
              rng: Math.random,
            });

            car.pitRequested = false;
            car.inPit = true;
            car.pitPhase = 'entering';
            car.pitProgress = 0;
            car.pitStartTotalDist = car.totalDist;
            car.pitSpanDist = pitAnchor.trackSpan;
            car.pitStopDurationSec = plan.durationSec;
            car.pitStopElapsedSec = 0;
            car.pitTimerSec = plan.durationSec;
            car.pitTyresFitted = false;
            car.pitDoubleStackWait = false;
            car.pitFumbleSec = plan.fumbleSec;
            car.pitFumbleWheel = plan.fumbleWheel;
            car.drsActive = false;
            car.isBattling = false;
          }
        }

        // Red de seguridad anti-fantasma post-paso (también en 2x/4x y doblajes multiclase HYP vs GT)
        enforceNoGhostSeparation(next, trackLateralLimit, curvatureProfile.worldLength);

        // Bandera a cuadros: en Resistencia al llegar el reloj a 00:00; en GT/F1 por vueltas
        const chequeredTriggered = isEndurance
          ? raceRemainingSecRef.current <= 0
          : next.some((c) => !c.dnf && c.totalDist >= finishLineDist);
        if (!chequeredFlagRef.current && chequeredTriggered) {
          chequeredFlagRef.current = true;
          leaderFinishSecRef.current = raceElapsedSecRef.current;
          next.forEach((c) => {
            if (!c.dnf) {
              c.finishTargetLap = isEndurance
                ? Math.max(2, Math.floor(c.totalDist) + 1)
                : c.totalDist >= finishLineDist
                  ? finishLineDist
                  : Math.min(finishLineDist, Math.floor(c.totalDist) + 1);
              c.pitRequested = false;
            }
          });
          window.setTimeout(() => setRaceFinishPhase((p) => (p === 'racing' ? 'chequered' : p)), 0);
        }

        // Registrar cada coche en el instante exacto en que cruza la línea de meta
        if (chequeredFlagRef.current) {
          const newlyFinished = next
            .filter(
              (c) =>
                !c.dnf &&
                !c.finished &&
                c.pitPhase === 'none' &&
                c.finishTargetLap !== undefined &&
                c.totalDist >= c.finishTargetLap
            )
            .sort((a, b) => {
              const lapDiff = (b.finishTargetLap ?? 0) - (a.finishTargetLap ?? 0);
              if (lapDiff !== 0) return lapDiff;
              return b.totalDist - a.totalDist;
            });

          newlyFinished.forEach((c) => {
            c.finished = true;
            c.finishOrder = ++finishOrderCounterRef.current;
            c.finishTimeSec = raceElapsedSecRef.current;
            c.drsActive = false;
            c.ersEnabled = false;
            c.isBattling = false;
            c.pitRequested = false;
          });
        }

        const ranked = sortCarsForStandings(next);
        next.splice(0, next.length, ...ranked);

        const newLeaderRankDist =
          next[0]?.finished && next[0]?.finishTargetLap !== undefined
            ? next[0].finishTargetLap
            : next[0]?.totalDist ?? 1;
        const leaderTimeNow = leaderFinishSecRef.current;

        next.forEach((c, idx) => {
          c.position = idx + 1;
          if (c.dnf) {
            c.gapToLeaderSec = 0;
          } else if (idx === 0) {
            c.gapToLeaderSec = 0;
          } else if (c.finished && leaderTimeNow !== null) {
            const timeDelta = Math.max(0.05, (c.finishTimeSec ?? leaderTimeNow) - leaderTimeNow);
            const targetLap = c.finishTargetLap ?? finishLineDist;
            c.gapToLeaderSec =
              targetLap < finishLineDist
                ? Number(((finishLineDist - targetLap) * 88 + timeDelta).toFixed(3))
                : Number(timeDelta.toFixed(3));
          } else {
            const cRank =
              c.finished && c.finishTargetLap !== undefined ? c.finishTargetLap : c.totalDist;
            c.gapToLeaderSec = Number(Math.max(0.05, (newLeaderRankDist - cRank) * 92).toFixed(3));
          }
        });

        // Cuando todos los coches activos han cruzado la meta, iniciar el alejamiento suave de cámara
        if (
          chequeredFlagRef.current &&
          !outroStartedRef.current &&
          !finishedRef.current &&
          next.every((c) => c.dnf || c.finished)
        ) {
          const frozenSnapshot = next.map((c) => ({ ...c }));
          const t = window.setTimeout(() => beginPostRaceOutro(frozenSnapshot), 280);
          outroTimersRef.current.push(t);
        }

        return { next, speedMap };
      };

    let prevSnap = buildSnapshotMap(carsRef.current);
    let currSnap = prevSnap;
    simSnapshotRef.current = {
      prev: prevSnap,
      curr: currSnap,
      alpha: 1,
      simTimeSec: raceElapsedSecRef.current,
      speedMult: speedRef.current,
    };

    let accumulator = 0;
    let lastWallMs = performance.now();
    let lastUiSyncMs = lastWallMs;
    let rafId = 0;
    let stopped = false;

    const tickSim = (nowMs: number) => {
      if (stopped) return;
      const wallDt = Math.min(0.1, Math.max(0, (nowMs - lastWallMs) / 1000));
      lastWallMs = nowMs;

      // Fixed 60 Hz timestep: x2/x3/x4 runs more 1/60s steps, NEVER bigger dtSim
      accumulator += wallDt * speedRef.current;
      let steps = 0;
      let latestNext: SimCarState[] | null = null;
      while (accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
        prevSnap = currSnap;
        const stepOut = runFixedStep(FIXED_DT);
        carsRef.current = stepOut.next;
        latestNext = stepOut.next;
        currSnap = buildSnapshotMap(stepOut.next, stepOut.speedMap);
        accumulator -= FIXED_DT;
        steps++;
      }
      if (steps >= MAX_STEPS_PER_FRAME) {
        accumulator = 0;
      }

      simSnapshotRef.current = {
        prev: prevSnap,
        curr: currSnap,
        alpha: Math.max(0, Math.min(1, accumulator / FIXED_DT)),
        simTimeSec: raceElapsedSecRef.current,
        speedMult: speedRef.current,
      };

      if (latestNext && nowMs - lastUiSyncMs >= UI_SYNC_INTERVAL_MS) {
        lastUiSyncMs = nowMs;
        setCars(latestNext);
      }

      rafId = requestAnimationFrame(tickSim);
    };

    rafId = requestAnimationFrame(tickSim);

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
    };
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
    isGTDiv1,
    isEndurance,
    isMulti,
    hasFuelLitersSystem,
    enduranceDurationSec,
    gtFuelBurnPerLapBase,
    gtHealthLossPerLapBase,
    activeDiscipline,
    curvatureProfile,
    pitAnchor,
    drsZoneRange,
    trackLateralLimit,
  ]);

  const leaderDist = cars[0]?.totalDist ?? 1;
  const leaderLap = Math.max(1, Math.floor(leaderDist));
  const p1Car = cars.find((c) => c.driverIndex === 1) ?? cars[0];
  const p2Car = isSingleCarRace ? null : cars.find((c) => c.driverIndex === 2) ?? cars[1];
  const watchedDriverSlot: 1 | 2 = isSingleCarRace
    ? 1
    : camMode === 'seguir2' || focusDriver === 2
      ? 2
      : 1;
  const watchedCar = watchedDriverSlot === 2 && p2Car ? p2Car : p1Car;
  const otherDriverSlot: 1 | 2 = watchedDriverSlot === 1 ? 2 : 1;
  const otherCar = isSingleCarRace ? null : otherDriverSlot === 2 ? p2Car : p1Car;
  const watchedCarInPit = Boolean(watchedCar?.inPit);
  const otherCarInPit = Boolean(otherCar?.inPit);

  // Offline auto-1x while watched driver is in pit lane (restores previous speed on exit or driver switch)
  useEffect(() => {
    if (isOnlineRace) return;
    if (raceFinishPhase === 'outro') {
      watchedPitLockActiveRef.current = false;
      savedSpeedBeforePitRef.current = null;
      return;
    }
    if (!running) return;
    if (watchedCarInPit) {
      if (!watchedPitLockActiveRef.current) {
        savedSpeedBeforePitRef.current = speedRef.current;
        watchedPitLockActiveRef.current = true;
      }
      if (speedRef.current !== 1) {
        speedRef.current = 1;
        setSpeedMult(1);
      }
    } else if (watchedPitLockActiveRef.current) {
      const restore = savedSpeedBeforePitRef.current;
      savedSpeedBeforePitRef.current = null;
      watchedPitLockActiveRef.current = false;
      if (restore !== null && restore !== speedRef.current) {
        speedRef.current = restore;
        setSpeedMult(restore);
      }
    }
  }, [isOnlineRace, running, raceFinishPhase, watchedDriverSlot, watchedCarInPit]);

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
    const focusCar = watchedCar;
    const curSample = sampleTrackCurvature(curvatureProfile, focusCar?.totalDist ?? 0);
    const activeRaceAudio =
      running &&
      raceFinishPhase !== 'outro' &&
      (startPhase === 'go' || startPhase === 'racing');

    raceAudioEngine.update({
      discipline: activeDiscipline,
      seriesTierIndex: story?.seriesTierIndex ?? 0,
      isRacing: activeRaceAudio,
      muted: !settings.audioEnabled,
      volumePct: settings.sfxVolume,
      speedMult,
      throttleLoad: focusCar?.finished ? 0.36 : curSample.throttleTarget,
      boostActive: Boolean(focusCar?.drsActive || focusCar?.ersEnabled),
      inPit: Boolean(focusCar?.inPit),
      pitPhase: focusCar?.pitPhase,
      pitStopElapsedSec: focusCar?.pitStopElapsedSec,
      pitStopDurationSec: focusCar?.pitStopDurationSec,
      pitFumbleWheel: focusCar?.pitFumbleWheel,
      pitDoubleStackWait: focusCar?.pitDoubleStackWait,
      watchedCarId: focusCar?.id,
      battling: Boolean(focusCar?.isBattling),
      isRaining: weather === 'lluvia',
    });
  }, [
    activeDiscipline,
    running,
    raceFinishPhase,
    startPhase,
    settings.audioEnabled,
    settings.sfxVolume,
    speedMult,
    watchedCar,
    curvatureProfile,
    weather,
  ]);

  useEffect(() => {
    return () => {
      watchedPitLockActiveRef.current = false;
      savedSpeedBeforePitRef.current = null;
      raceAudioEngine.stop();
      outroTimersRef.current.forEach((id) => window.clearTimeout(id));
      outroTimersRef.current = [];
    };
  }, []);

  // Ciclo Día -> Atardecer -> Noche en Prototipos & Resistencia según reloj de carrera
  const enduranceProgress =
    isEndurance && enduranceDurationSec > 0
      ? Math.max(0, Math.min(1, (enduranceDurationSec - raceRemainingSec) / enduranceDurationSec))
      : Math.max(0, Math.min(1, (leaderDist - 1) / Math.max(1, totalSimLaps)));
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
    carsRef.current = carsRef.current.map((c) => (c.driverIndex === driverIdx ? updater(c) : c));
    setCars(carsRef.current);
  };

  const raceCars3D: RaceCar3DInput[] = useMemo(
    () =>
      cars.map((c) => ({
        id: c.id,
        driverIndex: c.driverIndex,
        vehicleDiscipline: c.vehicleDiscipline,
        vehicleTierIndex: c.vehicleTierIndex,
        carClass: c.carClass,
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
        pitStopDurationSec: c.pitStopDurationSec,
        pitStopElapsedSec: c.pitStopElapsedSec,
        pitDoubleStackWait: c.pitDoubleStackWait,
        pitFumbleSec: c.pitFumbleSec,
        pitFumbleWheel: c.pitFumbleWheel,
        drsActive: c.drsActive,
        tyreCompound: c.compound,
        tyreWear: c.tyreWear,
        gapText: c.dnf
          ? c.dsqReason
            ? 'DSQ'
            : 'DNF'
          : c.finished
            ? c.position === 1
              ? 'META · 1º'
              : `META +${c.gapToLeaderSec.toFixed(2)}`
            : c.position === 1
              ? 'LÍDER'
              : `+${c.gapToLeaderSec.toFixed(3)}`,
      })),
    [cars]
  );

  const cars2D: TrackCarMarker[] = useMemo(
    () =>
      cars.map((c) => ({
        id: c.id,
        progress: ((c.totalDist % 1) + 1) % 1,
        lateralOffset: c.lateralOffset,
        pitProgress: c.pitProgress,
        color: c.dnf
          ? '#ef4444'
          : c.driverIndex === 1
            ? '#00f7ff'
            : c.driverIndex === 2
              ? '#facc15'
              : c.teamColor,
        positionNumber: c.position,
        isPlayer: Boolean(c.driverIndex),
        inPit: c.inPit,
        glow: !c.dnf && (c.drsActive || Boolean(c.driverIndex)),
        label: c.driverIndex ? `${c.position}·${c.shortName}` : undefined,
      })),
    [cars]
  );

  const renderSharedCarPanel = (car: SimCarState) => {
    const comp = TYRE_COMPOUND_META[car.compound];
    const driverLap = Math.max(1, Math.floor(car.totalDist));
    const actualLossPerLap =
      comp.wearPerLap *
      discWearMult *
      tyreWearMitigation *
      (car.compound === 'W' ? (weather === 'lluvia' ? 0.72 : 1.65) : 1.0) *
      (car.paceMode === 'empujar' ? 1.32 : car.paceMode === 'conservar' ? 0.72 : 1.0);
    const gtCliffPct = getTyreCliffThreshold(car.compound);
    const tyreLapsLeft = Math.max(
      0,
      Math.max(0, car.tyreWear - gtCliffPct) / Math.max(1.5, actualLossPerLap)
    );
    const isGtTyreCritical = car.tyreWear <= gtCliffPct + 2;
    const gtFuelMult =
      car.paceMode === 'empujar' ? 1.16 : car.paceMode === 'conservar' ? 0.82 : 1.0;
    const fuelLapsLeft = Math.max(
      0,
      car.fuelLiters / Math.max(1, gtFuelBurnPerLapBase * gtFuelMult)
    );
    const enduFuelRatePerSec =
      0.41 * (car.paceMode === 'empujar' ? 1.18 : car.paceMode === 'conservar' ? 0.82 : 1.0);
    const enduFuelSecLeft = Math.max(0, car.fuelPct / Math.max(0.1, enduFuelRatePerSec));

    const activeSlot = car.activeDriverSlot ?? 1;
    const crew = car.crewDrivers ?? [];
    const activeHealth = car.driverHealth?.[activeSlot] ?? 100;
    const getHealthPalette = (health: number) => {
      if (health <= 25) {
        return {
          card: 'bg-red-950/45 border-red-500',
          text: 'text-red-400',
          bar: 'bg-red-500',
        };
      }
      if (health < 55) {
        return {
          card: 'bg-orange-950/25 border-orange-500/70',
          text: 'text-orange-400',
          bar: 'bg-orange-400',
        };
      }
      return {
        card: 'bg-[#090d18] border-emerald-500/45',
        text: 'text-emerald-400',
        bar: 'bg-emerald-400',
      };
    };
    const paceIdx = car.paceMode === 'conservar' ? 0 : car.paceMode === 'normal' ? 1 : 2;
    const paceLabel =
      car.paceMode === 'conservar' ? 'Conservar' : car.paceMode === 'normal' ? 'Normal' : 'Empujar';
    const estAddedPct = isEndurance
      ? (car.fuelAddPct ?? 100) === 100
        ? Math.max(0, 100 - car.fuelPct)
        : Math.min(100 - car.fuelPct, car.fuelAddPct ?? 0)
      : 0;
    const estLitersToAdd =
      hasFuelLitersSystem && car.refuelTargetLiters > car.fuelLiters
        ? Math.min(car.maxFuelLiters, car.refuelTargetLiters) - car.fuelLiters
        : 0;
    const estBoxSec =
      playerPitTimeSec +
      (car.driverSwapRequested ? 1.8 : 0) +
      (isEndurance ? (estAddedPct / 100) * 3.8 : 0) +
      (hasFuelLitersSystem ? (estLitersToAdd / 100) * 3.2 : 0);

    return (
      <div className="bg-[#101524]/95 border border-primary-fixed-dim/70 p-2.5 sm:p-3 space-y-2 shadow-xl">
        {/* Cabecera del coche compartido */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-headline-md text-xl text-white tabular-nums shrink-0">
              {car.dnf ? (car.dsqReason ? 'DSQ' : 'DNF') : `${car.position}º`}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {car.carClass && (
                  <span
                    className={`px-1 py-0.5 text-[8px] font-data-mono font-bold border ${
                      car.carClass === 'HYP'
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                        : 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {car.carClass}
                  </span>
                )}
                <span className="font-headline-md text-xs text-primary truncate block">
                  {car.teamName} · #{car.number}
                </span>
              </div>
              <span className="font-label-caps text-[9px] text-on-surface-variant block">
                {isEndurance
                  ? `PROTOTIPO · STINT ${car.stintNumber} · V${driverLap}`
                  : `${isGTDiv1 ? 'DIV. 1 TURISMO' : 'COCHE GT'} · STINT ${car.stintNumber} · V${driverLap}`}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCamMode('seguir')}
            className={`px-2 py-1 min-h-[32px] border font-label-caps text-[9px] cursor-pointer shrink-0 ${
              camMode === 'seguir'
                ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                : 'border-outline-variant/40 text-on-surface-variant hover:text-white'
            }`}
          >
            CÁMARA
          </button>
        </div>

        {activeHealth <= 22 && !car.dnf && (
          <div className="px-2 py-1 bg-red-950/70 border border-red-500/80 font-label-caps text-[9px] text-red-200">
            SALUD MÍNIMA 20% · RELEVO URGENTE EN BOX
          </div>
        )}

        {car.dnf && (
          <div className="p-2.5 bg-red-950/85 border border-red-500 space-y-2">
            <span className="font-label-caps text-[10px] text-red-200 block">
              {car.dsqReason ?? car.dnfReason ?? 'ABANDONO EN PISTA'}
            </span>
            <button
              type="button"
              onClick={() => finalizeRace(cars)}
              className="w-full py-2 min-h-[40px] bg-red-500 text-white font-headline-md text-[11px] tracking-wider hover:brightness-110 cursor-pointer"
            >
              FINALIZAR Y VER RESULTADOS
            </button>
          </div>
        )}

        {/* Pilotos compartiendo el mismo coche (2 en GT, 3 en Resistencia) */}
        <div className="space-y-1.5">
          {crew.map((member) => {
            const isActive = member.slot === activeSlot;
            const health = car.driverHealth?.[member.slot] ?? 100;
            const hStyle = getHealthPalette(health);
            const driveSec = car.driverDriveTimeSec?.[member.slot] ?? 0;
            const hasDriven = driveSec > 0.1;
            const isSelectedSwap =
              !isActive && car.driverSwapRequested && car.driverSwapTargetSlot === member.slot;

            if (isActive) {
              return (
                <div
                  key={member.slot}
                  className={`p-2 border ${hStyle.card} space-y-1 transition-colors`}
                >
                  <div className="flex items-center gap-2">
                    <PersonPortrait
                      seedKey={member.fullName}
                      role="driver"
                      teamColor={activeLivery.primaryColor}
                      size={32}
                      className="w-8 h-8 border border-white/20 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-label-caps text-[8px] text-primary-fixed-dim">
                          EN PISTA {isEndurance ? `· ${formatCountdownSec(driveSec)}` : ''}
                        </span>
                        <span className={`font-data-mono text-xs font-bold tabular-nums ${hStyle.text}`}>
                          {Math.round(health)}%
                        </span>
                      </div>
                      <p className="font-headline-md text-xs text-white truncate">
                        {member.fullName}
                      </p>
                    </div>
                  </div>
                  <div className="h-1.5 bg-white/10">
                    <div
                      className={`h-full transition-all ${hStyle.bar}`}
                      style={{ width: `${health}%` }}
                    />
                  </div>
                </div>
              );
            }

            return (
              <button
                key={member.slot}
                type="button"
                disabled={Boolean(car.dnf)}
                onClick={() =>
                  updatePlayerCar(1, (c) => {
                    const toggleOff =
                      c.driverSwapRequested && c.driverSwapTargetSlot === member.slot;
                    return {
                      ...c,
                      driverSwapRequested: !toggleOff,
                      driverSwapTargetSlot: member.slot,
                    };
                  })
                }
                className={`w-full text-left p-2 border transition-colors cursor-pointer disabled:opacity-50 ${
                  isSelectedSwap
                    ? 'bg-emerald-950/45 border-emerald-400'
                    : 'bg-[#090d18] border-outline-variant/40 hover:border-primary-fixed-dim/70'
                } space-y-1`}
              >
                <div className="flex items-center gap-2">
                  <PersonPortrait
                    seedKey={member.fullName}
                    role="driver"
                    teamColor={member.slot === 2 ? '#facc15' : '#a855f7'}
                    size={30}
                    className="w-7 h-7 border border-white/20 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-label-caps text-[8px] ${
                          isEndurance
                            ? hasDriven
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {isEndurance
                          ? `${hasDriven ? '✓ APTO' : 'PENDIENTE'} · ${formatCountdownSec(driveSec)}`
                          : 'EN BOX'}
                      </span>
                      <span className={`font-data-mono text-[11px] font-bold tabular-nums ${hStyle.text}`}>
                        {Math.round(health)}%
                      </span>
                    </div>
                    <p className="font-headline-md text-[11px] text-white truncate">
                      {member.fullName}
                    </p>
                  </div>
                </div>
                <div className="h-1 bg-white/10">
                  <div
                    className={`h-full transition-all ${hStyle.bar}`}
                    style={{ width: `${health}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[8px]">
                  <span
                    className={`font-label-caps ${
                      isSelectedSwap ? 'text-emerald-300' : 'text-on-surface-variant'
                    }`}
                  >
                    {isSelectedSwap ? 'RELEVO SELECCIONADO ✓' : 'ELEGIR PARA RELEVO'}
                  </span>
                  <span className="font-data-mono text-white/65">+1.8s</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Gestión de Combustible: Discreto (% + NO) en Resistencia vs Litros en GT */}
        {isEndurance ? (
          <div className="bg-[#090d18] border border-outline-variant/35 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-label-caps text-on-surface-variant">COMBUSTIBLE 24H</span>
              <span
                className={`font-data-mono font-bold tabular-nums ${
                  car.fuelPct < 20 ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {Math.round(car.fuelPct)}% · ~{formatCountdownSec(enduFuelSecLeft)}
              </span>
            </div>
            <div className="h-1.5 bg-white/10">
              <div
                className={`h-full transition-all ${
                  car.fuelPct < 20 ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{ width: `${Math.min(100, car.fuelPct)}%` }}
              />
            </div>
            <div className="space-y-1 pt-0.5">
              <span className="font-label-caps text-[8px] text-on-surface-variant block">
                REPOSTAR EN BOX
              </span>
              <div className="grid grid-cols-6 gap-1">
                {([100, 80, 60, 40, 20, 0] as const).map((pctOpt) => (
                  <button
                    key={pctOpt}
                    type="button"
                    onClick={() => updatePlayerCar(1, (c) => ({ ...c, fuelAddPct: pctOpt }))}
                    className={`py-1 min-h-[26px] font-data-mono text-[9px] font-bold border cursor-pointer ${
                      (car.fuelAddPct ?? 100) === pctOpt
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/5 text-on-surface-variant border-outline-variant/40 hover:text-white'
                    }`}
                  >
                    {pctOpt === 0 ? 'NO' : `${pctOpt}%`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#090d18] border border-outline-variant/35 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-label-caps text-on-surface-variant">COMBUSTIBLE</span>
              <span
                className={`font-data-mono font-bold tabular-nums ${
                  car.fuelLiters < 18 ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {car.fuelLiters.toFixed(1)} L / 100 L · ~{fuelLapsLeft.toFixed(1)}v
              </span>
            </div>
            <div className="h-1.5 bg-white/10">
              <div
                className={`h-full transition-all ${
                  car.fuelLiters < 18 ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{ width: `${Math.min(100, car.fuelLiters)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 pt-0.5">
              <span className="font-label-caps text-[8px] text-on-surface-variant">
                REPOSTAR
              </span>
              <div className="flex gap-1">
                {[0, 50, 75, 100].map((liters) => (
                  <button
                    key={liters}
                    type="button"
                    onClick={() =>
                      updatePlayerCar(1, (c) => ({ ...c, refuelTargetLiters: liters }))
                    }
                    className={`px-2 py-1 min-h-[26px] font-data-mono text-[9px] font-bold border cursor-pointer ${
                      car.refuelTargetLiters === liters
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/5 text-on-surface-variant border-outline-variant/40 hover:text-white'
                    }`}
                  >
                    {liters === 0 ? 'NO' : `${liters}L`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Neumático actual */}
        <div
          className={`flex items-center justify-between bg-[#090d18] border px-2.5 py-1.5 ${
            isGtTyreCritical ? 'border-red-500/80 bg-red-950/20' : 'border-outline-variant/30'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className="w-6 h-6 rounded-full font-data-mono text-xs font-extrabold flex items-center justify-center shrink-0"
              style={{ backgroundColor: comp.color, color: comp.textColor }}
            >
              {car.compound}
            </span>
            <div>
              <span
                className={`font-data-mono text-sm font-bold block tabular-nums ${
                  isGtTyreCritical ? 'text-red-400' : 'text-white'
                }`}
              >
                {Math.round(car.tyreWear)}%
              </span>
              <span className="font-label-caps text-[8px] text-on-surface-variant">
                {comp.label}
                {car.compound === 'H' && car.tyreWear < 50 ? ' · CLIFF' : ''}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span
              className={`font-data-mono text-xs block tabular-nums ${
                isGtTyreCritical ? 'text-amber-300 font-bold' : 'text-primary-fixed-dim'
              }`}
            >
              {tyreLapsLeft.toFixed(1)} VUELTAS
            </span>
            <span className="font-data-mono text-[10px] text-on-surface-variant tabular-nums">
              BOX ~{estBoxSec.toFixed(1)}s · {car.pitStops}P
            </span>
          </div>
        </div>

        {/* Ritmo y P2P / Batería ERS */}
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
                  updatePlayerCar(1, (c) => ({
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
                  updatePlayerCar(1, (c) => ({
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
            disabled={isEndurance ? car.ersCharge <= 0.1 : car.p2pCharges === 0 && !car.ersEnabled}
            onClick={() =>
              updatePlayerCar(1, (c) => ({
                ...c,
                ersEnabled: isEndurance && c.ersCharge <= 0.1 ? false : !c.ersEnabled,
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
              {isEndurance ? `ERS ${Math.round(car.ersCharge)}%` : `P2P x${car.p2pCharges}`}
            </span>
          </button>
        </div>

        {/* Selector compuesto box + Botón BOX */}
        <div className="flex items-center gap-1.5">
          <div className="flex border border-outline-variant/40 bg-[#090d18]">
            {ALL_COMPOUNDS.map((cmp) => {
              const allowed = allowedCompounds.includes(cmp);
              return (
                <button
                  key={cmp}
                  type="button"
                  disabled={!allowed}
                  title={
                    allowed
                      ? TYRE_COMPOUND_META[cmp].label
                      : `${TYRE_COMPOUND_META[cmp].label} bloqueado en División 1`
                  }
                  onClick={() => {
                    if (allowed) updatePlayerCar(1, (c) => ({ ...c, nextCompound: cmp }));
                  }}
                  className={`w-7 h-9 sm:w-6 sm:h-8 font-data-mono text-[10px] font-bold ${
                    !allowed
                      ? 'opacity-25 cursor-not-allowed text-slate-600'
                      : car.nextCompound === cmp
                        ? 'text-white ring-1 ring-inset ring-white/80 cursor-pointer'
                        : cmp === 'W' && weather === 'lluvia'
                          ? 'text-sky-300 opacity-95 hover:opacity-100 cursor-pointer'
                          : 'text-on-surface-variant opacity-65 hover:opacity-100 cursor-pointer'
                  }`}
                  style={{
                    backgroundColor:
                      allowed && car.nextCompound === cmp
                        ? TYRE_COMPOUND_META[cmp].color
                        : 'transparent',
                    color:
                      allowed && car.nextCompound === cmp
                        ? TYRE_COMPOUND_META[cmp].textColor
                        : undefined,
                  }}
                >
                  {cmp}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={Boolean(car.dnf) || raceFinishPhase !== 'racing'}
            onClick={() =>
              updatePlayerCar(1, (c) => ({
                ...c,
                pitRequested: c.inPit ? false : !c.pitRequested,
              }))
            }
            className={`flex-1 h-9 sm:h-8 font-headline-md text-[10px] tracking-wider cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
              car.finished
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                : car.inPit
                  ? 'bg-amber-500 text-slate-950'
                  : car.pitRequested
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#94b828] hover:bg-[#a6ce2e] text-slate-950'
            }`}
          >
            {car.finished
              ? 'META CRUZADA ✓'
              : car.inPit
                ? car.pitPhase === 'stopped'
                  ? `EN BOX · ${car.pitTimerSec.toFixed(1)}s`
                  : car.pitDoubleStackWait
                    ? 'ESPERA BOX...'
                    : car.pitPhase === 'braking'
                      ? 'FRENANDO AL BOX'
                      : car.pitPhase === 'exiting'
                        ? 'SALIENDO A PISTA'
                        : 'POR PITLANE...'
                : car.pitRequested
                  ? car.driverSwapRequested
                    ? 'BOX + RELEVO ✓'
                    : 'BOXES LISTO ✓'
                  : car.driverSwapRequested
                    ? 'BOX + RELEVO'
                    : isEndurance
                      ? (car.fuelAddPct ?? 100) === 0
                        ? 'BOX (SIN FUEL)'
                        : `BOX +${car.fuelAddPct ?? 100}%`
                      : car.refuelTargetLiters > 0
                        ? `BOX +${car.refuelTargetLiters}L`
                        : 'BOX (SIN FUEL)'}
          </button>
        </div>
      </div>
    );
  };

  const renderDriverPanel = (car: SimCarState, slot: 1 | 2) => {
    const comp = TYRE_COMPOUND_META[car.compound];
    const driverLap = Math.min(totalSimLaps, Math.max(1, Math.floor(car.totalDist)));
    const actualLossPerLap =
      comp.wearPerLap *
      discWearMult *
      tyreWearMitigation *
      (car.compound === 'W' ? (weather === 'lluvia' ? 0.72 : 1.65) : 1.0) *
      (car.paceMode === 'empujar' ? 1.32 : car.paceMode === 'conservar' ? 0.72 : 1.0);
    const cliffPct = getTyreCliffThreshold(car.compound);
    const lapsRemaining = Math.max(
      0,
      Math.max(0, car.tyreWear - cliffPct) / Math.max(1.5, actualLossPerLap)
    );
    const isTyreCritical = car.tyreWear <= cliffPct + 2;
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

        {isOnlineRace && car.driverHealth && (
          <div className="bg-[#090d18] border border-outline-variant/35 p-2 space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-label-caps text-on-surface-variant">
                SALUD PILOTO (FÍS. {onlineRaceConfig?.driverPhysical ?? 20})
              </span>
              <span className="font-data-mono font-bold text-emerald-400 tabular-nums">
                {Math.round(car.driverHealth[1])}%
              </span>
            </div>
            <div className="h-1.5 bg-white/10">
              <div
                className={`h-full transition-all ${
                  car.driverHealth[1] < 40 ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, car.driverHealth[1])}%` }}
              />
            </div>
          </div>
        )}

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
        ) : hasFuelLitersSystem ? (
          <div className="bg-[#090d18] border border-outline-variant/35 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-label-caps text-on-surface-variant">COMBUSTIBLE</span>
              <span
                className={`font-data-mono font-bold tabular-nums ${
                  car.fuelLiters < 18 ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {car.fuelLiters.toFixed(1)} L / 100 L
              </span>
            </div>
            <div className="h-1.5 bg-white/10">
              <div
                className={`h-full transition-all ${
                  car.fuelLiters < 18 ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{ width: `${Math.min(100, car.fuelLiters)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-1 pt-0.5">
              <span className="font-label-caps text-[8px] text-on-surface-variant">
                REPOSTAR BOX
              </span>
              <div className="flex gap-1">
                {[0, 50, 75, 100].map((liters) => (
                  <button
                    key={liters}
                    type="button"
                    onClick={() =>
                      updatePlayerCar(slot, (c) => ({ ...c, refuelTargetLiters: liters }))
                    }
                    className={`px-1.5 py-0.5 min-h-[24px] font-data-mono text-[9px] font-bold border cursor-pointer ${
                      car.refuelTargetLiters === liters
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/5 text-on-surface-variant border-outline-variant/40 hover:text-white'
                    }`}
                  >
                    {liters === 0 ? 'NO' : `${liters}L`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-label-caps text-on-surface-variant">CONDICIÓN</span>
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

        <div
          className={`flex items-center justify-between bg-[#090d18] border px-2.5 py-1.5 ${
            isTyreCritical ? 'border-red-500/80 bg-red-950/20' : 'border-outline-variant/30'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className="w-6 h-6 rounded-full font-data-mono text-xs font-extrabold flex items-center justify-center shrink-0"
              style={{ backgroundColor: comp.color, color: comp.textColor }}
            >
              {car.compound}
            </span>
            <div>
              <span
                className={`font-data-mono text-sm font-bold block tabular-nums ${
                  isTyreCritical ? 'text-red-400' : 'text-white'
                }`}
              >
                {Math.round(car.tyreWear)}%
              </span>
              <span className="font-label-caps text-[8px] text-on-surface-variant">
                {comp.label}
                {car.compound === 'H' && car.tyreWear < 50 ? ' · CLIFF' : ''}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span
              className={`font-data-mono text-xs block tabular-nums ${
                isTyreCritical ? 'text-amber-300 font-bold' : 'text-primary-fixed-dim'
              }`}
            >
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
            disabled={car.ersCharge <= 0.1}
            onClick={() =>
              updatePlayerCar(slot, (c) => ({
                ...c,
                ersEnabled: c.ersCharge <= 0.1 ? false : !c.ersEnabled,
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
              {car.ersCharge <= 0.1 ? '0%' : `${Math.round(car.ersCharge)}%`}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex border border-outline-variant/40 bg-[#090d18]">
            {ALL_COMPOUNDS.map((cmp) => {
              const stockLeft = weekendTyreStock?.[cmp];
              const hasStock = stockLeft === undefined || stockLeft > 0;
              return (
                <button
                  key={cmp}
                  type="button"
                  disabled={!hasStock}
                  title={
                    hasStock
                      ? `${TYRE_COMPOUND_META[cmp].label}${
                          stockLeft !== undefined ? ` (${stockLeft} disp.)` : ''
                        }`
                      : `${TYRE_COMPOUND_META[cmp].label} agotado`
                  }
                  onClick={() => hasStock && updatePlayerCar(slot, (c) => ({ ...c, nextCompound: cmp }))}
                  className={`w-7 ${
                    stockLeft !== undefined ? 'h-10 sm:h-9' : 'h-9 sm:h-8'
                  } font-data-mono text-[10px] font-bold flex flex-col items-center justify-center leading-none ${
                    !hasStock
                      ? 'opacity-25 cursor-not-allowed text-slate-600'
                      : car.nextCompound === cmp
                        ? 'text-white ring-1 ring-inset ring-white/80 cursor-pointer'
                        : cmp === 'W' && weather === 'lluvia'
                          ? 'text-sky-300 opacity-95 hover:opacity-100 cursor-pointer'
                          : 'text-on-surface-variant opacity-65 hover:opacity-100 cursor-pointer'
                  }`}
                  style={{
                    backgroundColor:
                      hasStock && car.nextCompound === cmp
                        ? TYRE_COMPOUND_META[cmp].color
                        : 'transparent',
                    color:
                      hasStock && car.nextCompound === cmp
                        ? TYRE_COMPOUND_META[cmp].textColor
                        : undefined,
                  }}
                >
                  <span>{cmp}</span>
                  {stockLeft !== undefined && (
                    <span className="text-[8px] font-bold opacity-85 mt-0.5 tabular-nums">
                      {stockLeft}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={
              Boolean(car.dnf) ||
              raceFinishPhase !== 'racing' ||
              (!car.pitRequested && !car.inPit && totalWeekendTyresLeft === 0 && !isEndurance)
            }
            onClick={() =>
              updatePlayerCar(slot, (c) => ({
                ...c,
                pitRequested: c.inPit ? false : !c.pitRequested,
              }))
            }
            className={`flex-1 ${
              weekendTyreStock ? 'h-10 sm:h-9' : 'h-9 sm:h-8'
            } font-headline-md text-[10px] tracking-wider cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
              car.finished
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                : car.inPit
                  ? 'bg-amber-500 text-slate-950'
                  : car.pitRequested
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#94b828] hover:bg-[#a6ce2e] text-slate-950'
            }`}
          >
            {car.finished
              ? 'META CRUZADA ✓'
              : car.inPit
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
                  : totalWeekendTyresLeft === 0 && !isEndurance
                    ? 'SIN STOCK'
                    : isEndurance
                      ? 'BOX + REPOSTAR'
                      : hasFuelLitersSystem
                        ? car.refuelTargetLiters > 0
                          ? `BOX +${car.refuelTargetLiters}L`
                          : 'BOX (SIN FUEL)'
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
            carClass: r.carClass,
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
        carClass: c.carClass,
        metricPrimary: `#${c.number}`,
        showPortrait: true,
      }));
  }, [story?.weekend.gridResults, cars]);

  const visibleTowerCars = useMemo(() => {
    if (!isMulti || towerClassFilter === 'all') return cars;
    return cars.filter((c) => c.carClass === towerClassFilter);
  }, [cars, isMulti, towerClassFilter]);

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
                  {isEndurance ? `${formatCountdownSec(enduranceDurationSec)} RELOJ` : `${totalSimLaps} VUELTAS`}
                  {isMulti ? ' · 40 COCHES' : ''}
                </span>
              </div>
            </div>

            {preRaceTab === 'grid' ? (
              <div className="animate-broadcast-slide max-h-[56vh] overflow-y-auto custom-scrollbar pr-1">
                <BroadcastGridBoard
                  title={isMulti ? 'PARRILLA MULTICLASE (40 COCHES)' : 'PARRILLA DE SALIDA'}
                  subtitle={`GP ${circuit.name.toUpperCase()} · ${isEndurance ? formatCountdownSec(enduranceDurationSec) : `${totalSimLaps} VUELTAS`}`}
                  entries={preRaceGridEntries}
                  mode="grid"
                  compact
                />
              </div>
            ) : (
              <div className="animate-broadcast-slide space-y-4">
                {weekendTyreStock && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#070b15] border border-amber-400/45 px-3 py-2">
                    <span className="font-label-caps text-[9px] text-amber-300">
                      STOCK RESTANTE DEL FINDE (ASIGNACIÓN OFICIAL FIA)
                    </span>
                    <div className="flex items-center gap-2 font-data-mono text-[10px]">
                      {ALL_COMPOUNDS.map((cmp) => (
                        <span key={cmp} className="inline-flex items-center gap-1 text-white">
                          <span
                            className="w-4 h-4 rounded-full text-[9px] font-extrabold inline-flex items-center justify-center"
                            style={{
                              backgroundColor: TYRE_COMPOUND_META[cmp].color,
                              color: TYRE_COMPOUND_META[cmp].textColor,
                            }}
                          >
                            {cmp}
                          </span>
                          <span className="tabular-nums font-bold">
                            {weekendTyreStock[cmp] ?? 0}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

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
                      const allowed = allowedCompounds.includes(cmp);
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
                          className={`p-2.5 bg-[#070b15] border border-outline-variant/35 space-y-1.5 ${
                            !allowed ? 'opacity-45' : ''
                          }`}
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
                              {allowed ? `~${est.usableLaps.toFixed(1)}v` : 'BLOQ.'}
                            </span>
                          </div>
                          <div className="h-1.5 bg-white/10 overflow-hidden">
                            <div
                              className="h-full transition-all"
                              style={{ width: `${allowed ? pctBar : 0}%`, backgroundColor: cm.color }}
                            />
                          </div>
                          <span
                            className={`block font-label-caps text-[8px] ${
                              !allowed
                                ? 'text-slate-400'
                                : est.coversRace
                                  ? 'text-emerald-400'
                                  : 'text-amber-300'
                            }`}
                          >
                            {!allowed
                              ? 'BLOQUEADO DIV. 1'
                              : est.coversRace
                                ? 'CUBRE CARRERA'
                                : '1+ PARADA'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Selección de Estrategia: Coche Compartido (GT / Resistencia) vs 2 Coches (Monoplazas) */}
                {isSharedCar ? (
                  <div className="p-3.5 sm:p-4 bg-[#070b15] border border-outline-variant/45 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                      <div>
                        <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                          {isEndurance
                            ? `PROTOTIPO COMPARTIDO (3 PILOTOS) · SALIDA P${p1Car.startGrid}`
                            : `COCHE COMPARTIDO GT · SALIDA P${p1Car.startGrid}`}
                        </span>
                        <span className="font-headline-md text-base text-white">
                          {p1Car.teamName} #{p1Car.number} · {isEndurance ? 'Relevos Obligatorios y Combustible' : 'Gestión de Relevo y Litros'}
                        </span>
                      </div>
                      {isGTDiv1 && (
                        <span className="font-label-caps text-[9px] text-amber-300">
                          DIV. 1: SOLO DUROS (H) Y LLUVIA (W)
                        </span>
                      )}
                      {isEndurance && (
                        <span className="font-label-caps text-[9px] text-amber-300">
                          OBLIGATORIO: LOS 3 PILOTOS EN PISTA (&gt;00:00) O DSQ · SALUD MÍN. 20%
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <span className="font-label-caps text-[9px] text-on-surface-variant block">
                          PILOTO TITULAR DE SALIDA
                        </span>
                        <div className={`grid gap-2 ${isEndurance ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
                          {(p1Car.crewDrivers ?? []).map((crewMember) => {
                            const active = gtStartDriverSlot === crewMember.slot;
                            return (
                              <button
                                key={crewMember.slot}
                                type="button"
                                onClick={() => setGtStartDriverSlot(crewMember.slot)}
                                className={`p-2 border text-left flex items-center gap-2 cursor-pointer transition-colors min-h-[54px] ${
                                  active
                                    ? 'border-primary-fixed-dim bg-primary-fixed-dim/18'
                                    : 'border-outline-variant/40 bg-[#0b101d] hover:border-white/50'
                                }`}
                              >
                                <PersonPortrait
                                  seedKey={crewMember.fullName}
                                  role="driver"
                                  teamColor={
                                    crewMember.slot === 1
                                      ? activeLivery.primaryColor
                                      : crewMember.slot === 2
                                        ? '#facc15'
                                        : '#a855f7'
                                  }
                                  size={32}
                                  className="w-8 h-8 border border-white/15 shrink-0"
                                />
                                <div className="min-w-0">
                                  <span className="font-label-caps text-[8px] text-primary-fixed-dim block">
                                    PILOTO {crewMember.slot}
                                  </span>
                                  <span className="font-headline-md text-xs text-white truncate block">
                                    {crewMember.fullName}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {isEndurance ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[9px]">
                            <span className="font-label-caps text-on-surface-variant">
                              COMBUSTIBLE INICIAL (%)
                            </span>
                            <span className="font-data-mono text-amber-300 tabular-nums">
                              ~{formatCountdownSec((enduranceStartFuelPct / 0.41))} AUTONOMÍA
                            </span>
                          </div>
                          <div className="grid grid-cols-5 gap-1.5">
                            {([100, 80, 60, 40, 20] as const).map((pctVal) => (
                              <button
                                key={pctVal}
                                type="button"
                                onClick={() => setEnduranceStartFuelPct(pctVal)}
                                className={`p-2 min-h-[54px] border text-center cursor-pointer transition-colors ${
                                  enduranceStartFuelPct === pctVal
                                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                    : 'border-outline-variant/40 bg-[#0b101d] text-on-surface-variant hover:text-white'
                                }`}
                              >
                                <span className="font-data-mono text-xs sm:text-sm font-bold block tabular-nums">
                                  {pctVal}%
                                </span>
                                <span className="font-label-caps text-[7px] block">
                                  {pctVal === 100 ? 'LLENO' : 'CARGA'}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[9px]">
                            <span className="font-label-caps text-on-surface-variant">
                              COMBUSTIBLE INICIAL (LITROS)
                            </span>
                            <span className="font-data-mono text-amber-300 tabular-nums">
                              ~{(gtStartFuelLiters / gtFuelBurnPerLapBase).toFixed(1)} VUELTAS
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { l: 55, tag: 'LIGERO' },
                              { l: 75, tag: 'EQUILIBRADO' },
                              { l: 100, tag: 'DEPÓSITO LLENO' },
                            ].map((opt) => (
                              <button
                                key={opt.l}
                                type="button"
                                onClick={() => setGtStartFuelLiters(opt.l)}
                                className={`p-2 min-h-[54px] border text-center cursor-pointer transition-colors ${
                                  gtStartFuelLiters === opt.l
                                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                    : 'border-outline-variant/40 bg-[#0b101d] text-on-surface-variant hover:text-white'
                                }`}
                              >
                                <span className="font-data-mono text-sm font-bold block tabular-nums">
                                  {opt.l} L
                                </span>
                                <span className="font-label-caps text-[8px] block">{opt.tag}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 border-t border-white/10">
                      <div>
                        <span className="font-label-caps text-[9px] text-on-surface-variant block mb-1.5">
                          NEUMÁTICO DE SALIDA
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {ALL_COMPOUNDS.map((cmp) => {
                            const cm = TYRE_COMPOUND_META[cmp];
                            const allowed = allowedCompounds.includes(cmp);
                            const active = startComp1 === cmp;
                            return (
                              <button
                                key={cmp}
                                type="button"
                                disabled={!allowed}
                                onClick={() => allowed && setStartComp1(cmp)}
                                className={`py-2 min-h-[48px] border flex flex-col items-center justify-center gap-1 transition-all ${
                                  !allowed
                                    ? 'opacity-30 cursor-not-allowed border-outline-variant/20 bg-[#070a12]'
                                    : active
                                      ? 'border-primary-fixed-dim bg-primary-fixed-dim/18 ring-1 ring-primary-fixed-dim cursor-pointer'
                                      : 'border-outline-variant/35 bg-[#0b101d] hover:border-white/60 cursor-pointer'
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

                      <div className="flex flex-col justify-between gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label-caps text-[9px] text-on-surface-variant">
                            NEUMÁTICO SIGUIENTE BOX
                          </span>
                          <div className="flex gap-1.5">
                            {ALL_COMPOUNDS.map((cmp) => {
                              const cm = TYRE_COMPOUND_META[cmp];
                              const allowed = allowedCompounds.includes(cmp);
                              const active = nextTargetComp1 === cmp;
                              return (
                                <button
                                  key={cmp}
                                  type="button"
                                  disabled={!allowed}
                                  onClick={() => allowed && setNextTargetComp1(cmp)}
                                  className={`w-8 h-8 font-data-mono text-[10px] font-bold border ${
                                    !allowed
                                      ? 'opacity-25 cursor-not-allowed border-outline-variant/20'
                                      : active
                                        ? 'border-white cursor-pointer'
                                        : 'border-outline-variant/40 opacity-60 hover:opacity-100 cursor-pointer'
                                  }`}
                                  style={{
                                    backgroundColor: allowed && active ? cm.color : 'transparent',
                                    color: allowed && active ? cm.textColor : '#cbd5e1',
                                  }}
                                >
                                  {cmp}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {isEndurance ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label-caps text-[9px] text-on-surface-variant">
                              REPOSTAJE PLAN EN BOX
                            </span>
                            <div className="flex gap-1">
                              {([100, 80, 60, 40, 20, 0] as const).map((pctOpt) => (
                                <button
                                  key={pctOpt}
                                  type="button"
                                  onClick={() => setEnduranceRefuelPct(pctOpt)}
                                  className={`px-2 h-8 font-data-mono text-[9px] font-bold border cursor-pointer ${
                                    enduranceRefuelPct === pctOpt
                                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                                      : 'border-outline-variant/40 text-on-surface-variant hover:text-white'
                                  }`}
                                >
                                  {pctOpt === 0 ? 'NO' : `${pctOpt}%`}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-label-caps text-[9px] text-on-surface-variant">
                                REPOSTAJE OBJETIVO EN BOX
                              </span>
                              <div className="flex gap-1.5">
                                {[0, 50, 75, 100].map((l) => (
                                  <button
                                    key={l}
                                    type="button"
                                    onClick={() => setGtRefuelLiters(l)}
                                    className={`px-2.5 h-8 font-data-mono text-[10px] font-bold border cursor-pointer ${
                                      gtRefuelLiters === l
                                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                                        : 'border-outline-variant/40 text-on-surface-variant hover:text-white'
                                    }`}
                                  >
                                    {l === 0 ? 'NO' : `${l}L`}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <p className="font-data-mono text-[9px] text-right text-on-surface-variant">
                              {gtRefuelLiters === 0
                                ? 'Solo cambio de neumáticos · parada rápida sin repostar (+0.0s)'
                                : gtRefuelLiters <= gtStartFuelLiters
                                  ? `Mantiene combustible actual al entrar con más de ${gtRefuelLiters} L`
                                  : `Relleno hasta ${gtRefuelLiters} L · +${(((gtRefuelLiters - gtStartFuelLiters) / 100) * 3.2).toFixed(1)}s aprox. en box`}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      {
                        slot: 1 as const,
                        car: p1Car,
                        selectedComp: startComp1,
                        otherSelectedComp: startComp2,
                        onPickStart: setStartComp1,
                        targetNext: nextTargetComp1,
                        onPickNext: setNextTargetComp1,
                      },
                      ...(p2Car
                        ? [
                            {
                              slot: 2 as const,
                              car: p2Car,
                              selectedComp: startComp2,
                              otherSelectedComp: startComp1,
                              onPickStart: setStartComp2,
                              targetNext: nextTargetComp2,
                              onPickNext: setNextTargetComp2,
                            },
                          ]
                        : []),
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
                              const stockCount = weekendTyreStock?.[cmp];
                              const availableForSlot =
                                stockCount === undefined
                                  ? Infinity
                                  : stockCount - (cfg.otherSelectedComp === cmp ? 1 : 0);
                              const canPick = availableForSlot > 0;
                              return (
                                <button
                                  key={cmp}
                                  type="button"
                                  disabled={!canPick}
                                  onClick={() => canPick && cfg.onPickStart(cmp)}
                                  className={`py-2 min-h-[48px] border flex flex-col items-center justify-center gap-1 transition-all ${
                                    !canPick
                                      ? 'opacity-30 cursor-not-allowed border-outline-variant/20 bg-[#070a12]'
                                      : active
                                        ? 'border-primary-fixed-dim bg-primary-fixed-dim/18 ring-1 ring-primary-fixed-dim cursor-pointer'
                                        : 'border-outline-variant/35 bg-[#0b101d] hover:border-white/60 cursor-pointer'
                                  }`}
                                >
                                  <span
                                    className="w-5 h-5 rounded-full font-data-mono text-[10px] font-extrabold flex items-center justify-center"
                                    style={{ backgroundColor: cm.color, color: cm.textColor }}
                                  >
                                    {cmp}
                                  </span>
                                  <span className="font-label-caps text-[8px] text-white">
                                    {cm.label}
                                  </span>
                                  {stockCount !== undefined && (
                                    <span
                                      className={`font-data-mono text-[8px] tabular-nums ${
                                        availableForSlot <= 0 ? 'text-red-400' : 'text-amber-300'
                                      }`}
                                    >
                                      {Math.max(0, availableForSlot)} DISP.
                                    </span>
                                  )}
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
                              const stockCount = weekendTyreStock?.[cmp];
                              const usedAtStart =
                                (startComp1 === cmp ? 1 : 0) + (startComp2 === cmp ? 1 : 0);
                              const postStartAvail =
                                stockCount === undefined
                                  ? Infinity
                                  : Math.max(0, stockCount - usedAtStart);
                              const canPlan = stockCount === undefined || postStartAvail > 0;
                              return (
                                <button
                                  key={cmp}
                                  type="button"
                                  disabled={!canPlan}
                                  onClick={() => canPlan && cfg.onPickNext(cmp)}
                                  className={`w-7 ${
                                    stockCount !== undefined ? 'h-8' : 'h-7'
                                  } font-data-mono text-[10px] font-bold border flex flex-col items-center justify-center leading-none ${
                                    !canPlan
                                      ? 'opacity-25 cursor-not-allowed border-outline-variant/20'
                                      : active
                                        ? 'border-white cursor-pointer'
                                        : 'border-outline-variant/40 opacity-65 hover:opacity-100 cursor-pointer'
                                  }`}
                                  style={{
                                    backgroundColor: canPlan && active ? cm.color : 'transparent',
                                    color: canPlan && active ? cm.textColor : '#cbd5e1',
                                  }}
                                >
                                  <span>{cmp}</span>
                                  {stockCount !== undefined && (
                                    <span className="text-[7px] opacity-85 mt-0.5 tabular-nums">
                                      {postStartAvail}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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
                disabled={isSingleCarRace ? !startComp1 : !startComp1 || !startComp2}
                onClick={() => {
                  if (isSingleCarRace) {
                    if (!startComp1) return;
                  } else if (!startComp1 || !startComp2) {
                    return;
                  }

                  const startCounts: Partial<Record<TyreCompoundId, number>> = {
                    [startComp1!]: 1,
                  };
                  if (!isSingleCarRace && startComp2) {
                    startCounts[startComp2] = (startCounts[startComp2] ?? 0) + 1;
                  }

                  let resolvedNext1 = nextTargetComp1;
                  let resolvedNext2 = nextTargetComp2;
                  if (weekendTyreStock) {
                    for (const cmp of ALL_COMPOUNDS) {
                      if ((startCounts[cmp] ?? 0) > (weekendTyreStock[cmp] ?? 0)) {
                        showToast(
                          `No hay suficientes juegos ${TYRE_COMPOUND_META[cmp].label} en el stock del finde.`
                        );
                        return;
                      }
                    }
                    const nextMirror = { ...weekendTyreStock };
                    (Object.keys(startCounts) as TyreCompoundId[]).forEach((cmp) => {
                      nextMirror[cmp] = Math.max(0, (nextMirror[cmp] ?? 0) - (startCounts[cmp] ?? 0));
                    });
                    raceStockMirrorRef.current = nextMirror;
                    consumeWeekendTyre(startCounts);

                    const fallbackOrder: TyreCompoundId[] =
                      weather === 'lluvia' ? ['W', 'M', 'H', 'S'] : ['M', 'H', 'S', 'W'];
                    const firstAvail = fallbackOrder.find(
                      (cmp) => allowedCompounds.includes(cmp) && (nextMirror[cmp] ?? 0) > 0
                    );
                    if (firstAvail) {
                      if ((nextMirror[resolvedNext1] ?? 0) <= 0) resolvedNext1 = firstAvail;
                      if ((nextMirror[resolvedNext2] ?? 0) <= 0) resolvedNext2 = firstAvail;
                    }
                  }

                  audioEngine.unlock().catch(() => {});
                  raceAudioEngine.unlock().catch(() => {});
                  setCars((prev) =>
                    prev.map((c) => {
                      if (c.driverIndex === 1) {
                        if (isSharedCar && c.isSharedGTCar && c.crewDrivers) {
                          const starter =
                            c.crewDrivers.find((d) => d.slot === gtStartDriverSlot) ??
                            c.crewDrivers[0];
                          const nextDefault =
                            c.crewDrivers.find((d) => d.slot !== starter.slot)?.slot ?? 2;
                          return {
                            ...c,
                            compound: startComp1!,
                            nextCompound: resolvedNext1,
                            activeDriverSlot: starter.slot,
                            driverSwapTargetSlot: nextDefault,
                            fullName: starter.fullName,
                            shortName: starter.shortName,
                            baseSkill: starter.baseSkill,
                            attack: starter.attack,
                            defense: starter.defense,
                            fuelLiters: isGT ? gtStartFuelLiters : 100,
                            refuelTargetLiters: isGT ? gtRefuelLiters : 100,
                            fuelPct: isEndurance ? enduranceStartFuelPct : 100,
                            fuelAddPct: isEndurance ? enduranceRefuelPct : 100,
                          };
                        }
                        return { ...c, compound: startComp1!, nextCompound: resolvedNext1 };
                      }
                      if (c.driverIndex === 2 && startComp2) {
                        return { ...c, compound: startComp2, nextCompound: resolvedNext2 };
                      }
                      return c;
                    })
                  );
                  setStartPhase('lights');
                }}
                className="flex-1 sm:flex-none px-6 py-3 min-h-[44px] bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {(isSingleCarRace ? Boolean(startComp1) : Boolean(startComp1 && startComp2))
                  ? 'CONFIRMAR E IR AL SEMÁFORO'
                  : isSingleCarRace
                    ? 'ELIGE NEUMÁTICO DE SALIDA'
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

      {/* Banner de Bandera a Cuadros mientras el resto de pilotos cruza la meta */}
      {raceFinishPhase === 'chequered' && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex items-center gap-3 bg-[#090d16]/95 border border-primary-fixed-dim/75 px-3.5 py-2 shadow-2xl max-w-[94vw]">
          <span className="material-symbols-outlined text-lg text-primary-fixed-dim shrink-0">
            sports_score
          </span>
          <div className="min-w-0">
            <span className="font-headline-md text-xs text-white tracking-wider block truncate">
              BANDERA A CUADROS · {cars[0]?.shortName?.toUpperCase() ?? 'LÍDER'} GANA
            </span>
            <span className="font-data-mono text-[10px] text-primary-fixed-dim tabular-nums block">
              Cruzando meta:{' '}
              {cars.filter((c) => !c.dnf && c.finished).length}/
              {cars.filter((c) => !c.dnf).length} pilotos
            </span>
          </div>
          <button
            type="button"
            onClick={() => beginPostRaceOutro(cars)}
            className="px-2.5 py-1.5 border border-outline-variant/50 text-on-surface-variant hover:text-primary-fixed-dim hover:border-primary-fixed-dim font-label-caps text-[9px] cursor-pointer shrink-0"
          >
            SALTAR →
          </button>
        </div>
      )}

      {/* Aviso discreto cuando el otro piloto entra en boxes (no cambia cámara ni velocidad automáticamente) */}
      {!isSingleCarRace &&
        otherCar &&
        otherCarInPit &&
        !watchedCarInPit &&
        startPhase === 'racing' &&
        raceFinishPhase !== 'outro' && (
          <div className="fixed md:absolute top-14 md:top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex items-center gap-2.5 bg-[#090d16]/95 border border-amber-400/75 px-3 py-1.5 shadow-2xl max-w-[92vw]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                otherDriverSlot === 2 ? 'bg-amber-400' : 'bg-cyan-400'
              }`}
            />
            <span className="font-data-mono text-[10px] sm:text-[11px] text-white whitespace-nowrap truncate">
              <strong className={otherDriverSlot === 2 ? 'text-amber-300' : 'text-cyan-300'}>
                P{otherDriverSlot} {otherCar.shortName}
              </strong>{' '}
              EN BOX ·{' '}
              {otherCar.pitPhase === 'stopped'
                ? 'Parado'
                : otherCar.pitDoubleStackWait
                  ? 'Esperando'
                  : otherCar.pitPhase === 'braking'
                    ? 'Frenando'
                    : otherCar.pitPhase === 'exiting'
                      ? 'Saliendo'
                      : 'Entrando'}
            </span>
            <button
              type="button"
              onClick={() => handleSwitchWatchedDriver(otherDriverSlot)}
              className="px-2.5 py-1 min-h-[28px] bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/70 font-label-caps text-[9px] text-amber-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              VER P{otherDriverSlot}
            </button>
          </div>
        )}

      {/* Velo suave de transición al final del alejamiento de cámara hacia el post-carrera */}
      <div
        aria-hidden="true"
        className={`fixed md:absolute inset-0 z-40 bg-[#06080f] pointer-events-none transition-opacity duration-700 ${
          outroFadeVeil ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div className={fullscreen ? 'w-full h-[38vh] min-h-[220px] md:h-full relative shrink-0' : 'w-full h-[38vh] min-h-[220px] md:h-[640px] lg:h-[700px] relative shrink-0'}>
        {viewMode === '3d' ? (
          <Suspense

          >
            <RaceTrack3D
              circuit={circuit}
              discipline={activeDiscipline}
              seriesTierIndex={gtTierIndex}
              isWideTrack={isWideTrack}
              trackSkin={activeTrackSkin}
              enduranceNightFactor={enduranceNightFactor}
              playerLivery={activeLivery}
              playerTeamName={onlineRaceConfig?.teamName ?? story?.teamName ?? 'uRacer Racing Team'}
              playerProgress={((p1Car.totalDist % 1) + 1) % 1}
              rivalProgress={(((p2Car ?? p1Car).totalDist % 1) + 1) % 1}
              drsActive={p1Car.drsActive || Boolean(p2Car?.drsActive)}
              raceCars={raceCars3D}
              defaultCamMode="satelite"
              camModeOverride={camMode}
              onCamModeChange={handleCamModeChange}
              focusDriver={focusDriver}
              onFocusDriverChange={handleFocusDriverChange}
              weather={weather}
              finishOutroActive={raceFinishPhase === 'outro'}
              quality3D={settings.quality3D}
              simSnapshotRef={simSnapshotRef}
              hideCameraDock
              hideTopBadge
              className="w-full h-full border-0"
            />
          </Suspense>
        ) : (
          <div
            className={`w-full h-full bg-[#090d17] flex items-center justify-center p-4 lg:px-[280px] transition-all duration-[1500ms] ease-out ${
              raceFinishPhase === 'outro' ? 'scale-90 opacity-0' : 'scale-100 opacity-100'
            }`}
          >
            <CircuitTrack2D
              circuit={circuit}
              cars={cars2D}
              showDetails
              className="w-full max-w-4xl h-auto"
            />
          </div>
        )}
      </div>

      {/* Columna Superior Izquierda: Chat En Vivo Online + Torre de Tiempos */}
      <div
        className={`md:absolute md:top-3 md:left-3 z-20 flex flex-col gap-2 md:max-h-[calc(100%-82px)] transition-opacity duration-700 ${
          raceFinishPhase === 'outro' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {onlineRaceConfig?.chat && (
          <section className="w-full md:w-[274px] bg-[#0b101d]/94 border border-primary-fixed-dim/55 shadow-2xl flex flex-col shrink-0">
            <div className="px-2.5 py-1.5 bg-[#12192b] border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-sm text-primary-fixed-dim">forum</span>
                <span className="font-label-caps text-[9px] text-primary-fixed-dim truncate">
                  {onlineRaceConfig.chat.title ?? 'CHAT EN VIVO'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLiveChatOpen((v) => !v)}
                className="font-data-mono text-[9px] text-on-surface-variant hover:text-white cursor-pointer px-1"
              >
                {liveChatOpen ? 'MINIMIZAR' : 'ABRIR'}
              </button>
            </div>
            {liveChatOpen && (
              <>
                <div className="h-28 overflow-y-auto custom-scrollbar p-2 space-y-1.5 text-[11px]">
                  {onlineRaceConfig.chat.messages.length === 0 ? (
                    <p className="text-[10px] text-on-surface-variant">
                      Sin mensajes todavía. Saluda al resto de escuderías.
                    </p>
                  ) : (
                    onlineRaceConfig.chat.messages.slice(-25).map((m) => (
                      <div key={m.id} className="leading-snug">
                        <span
                          className={`font-bold mr-1 ${
                            m.isSystem ? 'text-amber-300' : 'text-primary-fixed-dim'
                          }`}
                        >
                          {m.isSystem ? 'FIA' : m.username}:
                        </span>
                        <span className="text-white/90 break-words">{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const clean = liveChatDraft.trim();
                    if (!clean || liveChatSending || !onlineRaceConfig.chat) return;
                    setLiveChatSending(true);
                    try {
                      const ok = await onlineRaceConfig.chat.onSend(clean);
                      if (ok) setLiveChatDraft('');
                    } finally {
                      setLiveChatSending(false);
                    }
                  }}
                  className="flex border-t border-white/10 bg-[#080c17]"
                >
                  <input
                    type="text"
                    value={liveChatDraft}
                    onChange={(e) => setLiveChatDraft(e.target.value)}
                    maxLength={240}
                    placeholder="Habla en carrera..."
                    className="flex-1 bg-transparent px-2.5 py-1.5 text-[11px] text-white outline-none placeholder:text-white/35"
                  />
                  <button
                    type="submit"
                    disabled={liveChatSending || !liveChatDraft.trim()}
                    className="px-2.5 py-1.5 bg-primary-fixed-dim text-on-primary font-label-caps text-[9px] disabled:opacity-40 cursor-pointer"
                  >
                    ENV
                  </button>
                </form>
              </>
            )}
          </section>
        )}

        {showTower && (
          <aside className="w-[244px] sm:w-[260px] bg-[#0e1320]/92 border border-outline-variant/45 shadow-2xl hidden md:flex flex-col min-h-0 flex-1 overflow-hidden">
            <div className="grid grid-cols-2 border-b border-outline-variant/40 text-center bg-[#141b2d]">
              <div className="py-2 px-2 border-r border-outline-variant/30">
                <span className="font-headline-md text-[11px] text-white block">
                  {isEndurance ? 'RESISTENCIA' : isGT ? 'GT · BoP' : 'CARRERA'}
                </span>
                <span className="font-data-mono text-[10px] text-primary-fixed-dim tabular-nums">
                  {isEndurance
                    ? `${formatCountdownSec(raceRemainingSec)} · V${leaderLap}`
                    : `Vuelta ${leaderLap}/${totalSimLaps}`}
                </span>
              </div>
              <div className="py-2 px-2">
                <span className="font-headline-md text-[11px] text-white block">
                  {onlineRaceConfig
                    ? onlineRaceConfig.isCommunity
                      ? 'COMUNIDAD'
                      : 'LIGA ONLINE'
                    : isMulti
                      ? 'MULTICLASE'
                      : 'PUNTOS'}
                </span>
                <span className="font-data-mono text-[10px] text-on-surface-variant">
                  {isEndurance ? enduranceTimeLabel : isMulti ? 'HYP + GT (40)' : 'Top 10'}
                </span>
              </div>
            </div>

            {isMulti && (
              <div className="grid grid-cols-3 border-b border-outline-variant/35 bg-[#0a0f1d]">
                {(
                  [
                    { id: 'all', label: `TODOS (${cars.length})` },
                    { id: 'HYP', label: 'HYP (20)' },
                    { id: 'GT', label: 'GT (20)' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTowerClassFilter(tab.id)}
                    className={`py-1.5 font-label-caps text-[9px] cursor-pointer transition-colors ${
                      towerClassFilter === tab.id
                        ? 'bg-primary-fixed-dim/20 text-primary-fixed-dim border-b-2 border-primary-fixed-dim'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-y-auto custom-scrollbar divide-y divide-white/[0.05]">
              {visibleTowerCars.map((c, idx) => {
                const displayPos =
                  isMulti && towerClassFilter !== 'all' ? idx + 1 : c.position;
                const delta = c.startGrid - c.position;
                const isPlayer = Boolean(c.driverIndex);
                const comp = TYRE_COMPOUND_META[c.compound];
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      if (c.driverIndex) {
                        handleSwitchWatchedDriver(c.driverIndex);
                        if (camMode !== 'cockpit') {
                          setCamMode('satelite');
                        }
                      }
                    }}
                    className={`w-full px-2 py-1 flex items-center gap-1.5 text-left text-[11px] tabular-nums transition-colors ${
                      isPlayer
                        ? 'bg-white/[0.15] hover:bg-white/[0.22] cursor-pointer'
                        : 'hover:bg-white/[0.04]'
                    } ${displayPos === 10 ? 'border-b border-emerald-400/50' : ''}`}
                  >
                    <span className="w-4 text-right font-data-mono text-[10px] text-on-surface-variant shrink-0">
                      {displayPos}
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
                    {isMulti && c.carClass && (
                      <span
                        className={`px-1 py-0.5 text-[7px] font-data-mono font-bold shrink-0 ${
                          c.carClass === 'HYP'
                            ? 'bg-cyan-500/20 text-cyan-200'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {c.carClass}
                      </span>
                    )}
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
                        c.dnf
                          ? 'text-red-400 font-bold'
                          : c.finished
                            ? 'text-emerald-300 font-bold'
                            : c.inPit
                              ? 'text-amber-400 font-bold'
                              : c.position === 1
                                ? 'text-primary-fixed-dim'
                                : 'text-white/90'
                      }`}
                    >
                      {c.dnf
                        ? c.dsqReason
                          ? 'DSQ'
                          : 'DNF'
                        : c.finished
                          ? c.position === 1
                            ? 'META'
                            : `+${c.gapToLeaderSec.toFixed(2)}`
                          : c.inPit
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
      </div>

      {/* Barra de control unificada */}
      <div
        className={`relative md:absolute md:bottom-3 md:left-1/2 md:-translate-x-1/2 z-20 w-full md:w-auto md:max-w-[96vw] bg-[#101524]/95 border-y md:border border-outline-variant/50 px-2 px-safe py-1.5 pb-safe flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 shadow-2xl transition-opacity duration-700 ${
          raceFinishPhase === 'outro' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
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
          className={`flex md:hidden items-center gap-1 px-3 h-11 border font-label-caps text-[9px] cursor-pointer ${
            showMobileTower
              ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
              : 'border-outline-variant/40 text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-base">format_list_numbered</span>
          <span>POS</span>
        </button>

        <button
          type="button"
          onClick={() => setShowStrategyHud((v) => !v)}
          className={`flex items-center gap-1 px-3 md:px-2.5 h-11 md:h-8 border font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
            showStrategyHud
              ? 'border-primary-fixed-dim/70 bg-primary-fixed-dim/15 text-primary-fixed-dim'
              : 'border-outline-variant/40 text-on-surface-variant hover:text-white'
          }`}
          title="Mostrar u ocultar panel de boxes y estrategia"
        >
          <span className="material-symbols-outlined text-base md:text-sm">tune</span>
          <span>BOX</span>
        </button>

        <div className="flex border border-outline-variant/40 bg-[#090d18]">
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`px-3 md:px-2.5 h-11 md:h-8 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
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
            className={`px-3 md:px-2.5 h-11 md:h-8 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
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
                { id: 'seguir', label: isSingleCarRace ? 'COCHE' : 'P1' },
                ...(!isSingleCarRace ? ([{ id: 'seguir2', label: 'P2' }] as const) : []),
                { id: 'cockpit', label: 'COCKPIT' },
                { id: 'camara', label: 'CÁMARA' },
              ] as const
            ).map((m) => {
              const active =
                camMode === m.id || (m.id === 'camara' && camMode === 'libre');
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleCamModeChange(m.id)}
                  className={`px-3 md:px-2 h-11 md:h-7 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-primary-fixed-dim/25 text-primary-fixed-dim'
                      : 'text-on-surface-variant hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        )}

        {viewMode === '3d' && !isSingleCarRace && (camMode === 'cockpit' || camMode === 'seguir' || camMode === 'seguir2') && (
          <button
            type="button"
            onClick={() => handleSwitchWatchedDriver(otherDriverSlot)}
            title={`Cambiar a P${otherDriverSlot} ${otherCar?.shortName ?? ''}`}
            className="flex items-center gap-1.5 px-3 md:px-2.5 h-11 md:h-8 border border-outline-variant/45 bg-[#090d18] hover:border-primary-fixed-dim/70 font-data-mono text-[10px] font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                watchedDriverSlot === 2 ? 'bg-amber-400' : 'bg-cyan-400'
              }`}
            />
            <span>
              P{watchedDriverSlot} {watchedCar?.shortName ?? ''}
            </span>
            <span className="material-symbols-outlined text-sm text-primary-fixed-dim">
              swap_horiz
            </span>
            <span className="text-on-surface-variant">P{otherDriverSlot}</span>
          </button>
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
          {!isOnlineRace && (
            <button
              type="button"
              disabled={startPhase === 'strategy' || startPhase === 'lights'}
              onClick={() => setRunning((r) => !r)}
              className="w-11 h-11 md:w-8 md:h-8 flex items-center justify-center bg-primary-fixed-dim/20 text-primary-fixed-dim hover:bg-primary-fixed-dim/30 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-lg md:text-base">
                {running ? 'pause' : 'play_arrow'}
              </span>
            </button>
          )}

          <span className="font-headline-md text-[11px] text-white px-1.5 whitespace-nowrap tabular-nums">
            {isEndurance
              ? `${formatCountdownSec(raceRemainingSec)} · V${leaderLap}`
              : `V${leaderLap}/${totalSimLaps}`}
          </span>

          {isOnlineRace ? (
            <span className="px-2 h-9 md:h-7 flex items-center bg-emerald-500/20 border border-emerald-400/50 font-data-mono text-[10px] font-bold text-emerald-300">
              EN VIVO · 1X
            </span>
          ) : watchedCarInPit ? (
            <span
              className="px-2 h-9 md:h-7 flex items-center gap-1 bg-amber-500/20 border border-amber-400/60 font-data-mono text-[10px] font-bold text-amber-300 whitespace-nowrap"
              title="Velocidad bloqueada a 1X durante la parada en boxes"
            >
              BOX · 1X
            </span>
          ) : (
            (isEndurance ? ([1, 2, 4] as const) : ([1, 3] as const)).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => handleManualSpeedChange(spd)}
                className={`px-3 md:px-2 h-11 md:h-7 font-data-mono text-[10px] font-bold cursor-pointer ${
                  speedMult === spd
                    ? 'bg-secondary-container text-white'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                {spd}X
              </button>
            ))
          )}
        </div>
      </div>

      {/* Torre de tiempos móvil desplegable */}
      {showMobileTower && (
        <div className="md:hidden bg-[#0c1120] border-b border-outline-variant/40 px-2.5 py-2 space-y-2">
          {isMulti && (
            <div className="grid grid-cols-3 border border-outline-variant/40 bg-[#080c17]">
              {(
                [
                  { id: 'all', label: `TODOS (${cars.length})` },
                  { id: 'HYP', label: 'HYP (20)' },
                  { id: 'GT', label: 'GT (20)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTowerClassFilter(tab.id)}
                  className={`py-1.5 font-label-caps text-[9px] cursor-pointer ${
                    towerClassFilter === tab.id
                      ? 'bg-primary-fixed-dim/25 text-primary-fixed-dim'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-1 max-h-44 overflow-y-auto custom-scrollbar">
            {visibleTowerCars.map((c, idx) => {
              const displayPos =
                isMulti && towerClassFilter !== 'all' ? idx + 1 : c.position;
              const isPlayer = Boolean(c.driverIndex);
              const comp = TYRE_COMPOUND_META[c.compound];
              return (
                <div
                  key={c.id}
                  className={`flex items-center gap-1.5 px-2 py-1 text-[10px] tabular-nums border ${
                    isPlayer ? 'bg-cyan-500/15 border-cyan-400/50' : 'bg-[#080c17] border-white/5'
                  }`}
                >
                  <span className="w-4 font-data-mono text-white/75">{displayPos}</span>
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
                  {isMulti && c.carClass && (
                    <span
                      className={`px-1 py-0.5 text-[7px] font-data-mono font-bold shrink-0 ${
                        c.carClass === 'HYP'
                          ? 'bg-cyan-500/20 text-cyan-200'
                          : 'bg-amber-500/20 text-amber-200'
                      }`}
                    >
                      {c.carClass}
                    </span>
                  )}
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
                    {c.dnf
                      ? c.dsqReason
                        ? 'DSQ'
                        : 'DNF'
                      : c.inPit
                        ? 'PIT'
                        : c.position === 1
                          ? 'LÍD'
                          : `+${c.gapToLeaderSec.toFixed(1)}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <aside
        className={`${showStrategyHud ? '' : 'hidden '}md:absolute md:top-3 md:right-3 z-20 w-full ${
          isSharedCar
            ? 'md:w-[306px] grid grid-cols-1 md:flex md:flex-col'
            : 'md:w-[268px] grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-col'
        } gap-2.5 p-2.5 md:p-0 px-safe transition-opacity duration-700 ${
          raceFinishPhase === 'outro' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {weekendTyreStock && (
          <div className="sm:col-span-2 md:col-span-1 bg-[#101524]/95 border border-outline-variant/45 px-2.5 py-1.5 flex items-center justify-between gap-2 shadow-lg">
            <span className="font-label-caps text-[8px] text-amber-300">STOCK FINDE</span>
            <div className="flex items-center gap-1.5 font-data-mono text-[10px]">
              {ALL_COMPOUNDS.map((cmp) => (
                <span key={cmp} className="inline-flex items-center gap-0.5 text-white">
                  <span
                    className="w-3.5 h-3.5 rounded-full text-[8px] font-extrabold inline-flex items-center justify-center"
                    style={{
                      backgroundColor: TYRE_COMPOUND_META[cmp].color,
                      color: TYRE_COMPOUND_META[cmp].textColor,
                    }}
                  >
                    {cmp}
                  </span>
                  <span className="tabular-nums font-bold">{weekendTyreStock[cmp] ?? 0}</span>
                </span>
              ))}
            </div>
          </div>
        )}
        {isSharedCar ? (
          renderSharedCarPanel(p1Car)
        ) : (
          <>
            {renderDriverPanel(p1Car, 1)}
            {p2Car && renderDriverPanel(p2Car, 2)}
          </>
        )}
      </aside>
    </div>
  );
}
