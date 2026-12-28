import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { raceAudioEngine } from '../audio/raceAudioEngine';
import {
  ALL_COMPOUNDS,
  ASSETS,
  DISCIPLINES_CONFIG,
  EXTRA_CLASS_RIVAL_TEAM,
  formatCountdownSec,
  formatLapTimeSec,
  getActualRaceLaps,
  getEnduranceRaceDurationSec,
  getRequiredDriverCount,
  getSeasonCalendar,
  getTierAiSkillBoost,
  isMulticlassRace,
  isSharedCarDiscipline,
  MULTICLASS_GT_TEAMS,
  MULTICLASS_HYP_TEAMS,
  RIVAL_TEAMS_DATA,
  TYRE_COMPOUND_META,
} from '../data/gameData';
import {
  evaluateSetupProximity,
  isRosterComplete,
  RaceCompletionSummary,
  useGame,
} from '../context/GameContext';
import {
  CarSetup,
  DisciplineId,
  PracticeSessionReport,
  SessionTimesheetRow,
  TyreCompoundId,
} from '../types';
import {
  buildCircuitCurvatureProfile,
  computePitLaneAnchor,
  getCircuitLateralLimit,
  sampleTrackCurvature,
} from '../utils/racePhysics';
import { BroadcastGridBoard } from './BroadcastGridBoard';
import { CircuitTrack2D } from './CircuitTrack2D';
import { LiveRaceView } from './LiveRaceView';
import { PersonPortrait } from './PersonPortrait';
import { PostRaceSummaryView } from './PostRaceSummaryView';
import type { CameraMode3D, RaceCar3DInput } from './RaceTrack3D';

const RaceTrack3D = lazy(() =>
  import('./RaceTrack3D').then((m) => ({ default: m.RaceTrack3D }))
);

type CalendarSubTab = 'next_race' | 'season' | 'drivers' | 'teams';

const CALENDAR_DATES = [
  '14 Dic, 21:00',
  '15 Dic, 21:00',
  '16 Dic, 21:00',
  '17 Dic, 21:00',
  '18 Dic, 21:00',
  '21 Dic, 21:00',
  '22 Dic, 21:00',
  '23 Dic, 21:00',
  '28 Dic, 21:00',
  '29 Dic, 21:00',
  '30 Dic, 21:00',
  '01 Ene, 21:00',
  '04 Ene, 21:00',
  '05 Ene, 21:00',
  '06 Ene, 21:00',
  '07 Ene, 21:00',
  '08 Ene, 21:00',
  '11 Ene, 21:00',
  '12 Ene, 21:00',
  '13 Ene, 21:00',
  '14 Ene, 21:00',
  '15 Ene, 21:00',
];

export function WeekendManagerView({
  onGoMarket,
  onTrackFullscreenChange,
}: {
  onGoMarket: () => void;
  onTrackFullscreenChange?: (active: boolean) => void;
}) {
  const {
    story,
    settings,
    acknowledgeCalendarUnlock,
    setWeekendPhase,
    consumeWeekendTyre,
    submitPracticeSetup,
    completeQualy,
    completeStoryRace,
    saveAndExitStory,
  } = useGame();

  const [calTab, setCalTab] = useState<CalendarSubTab>('next_race');
  const [setupDraft, setSetupDraft] = useState<CarSetup>(
    story?.weekend.currentSetup ?? {
      aero: 50,
      tyrePressure: 21.5,
      suspension: 50,
      gearRatio: 50,
    }
  );
  const [showSetupUI, setShowSetupUI] = useState(false);
  const [practiceDriverSlot, setPracticeDriverSlot] = useState<1 | 2 | 3>(1);
  const [practiceScope, setPracticeScope] = useState<'both' | 'p1' | 'p2'>('both');
  const [practiceCompound, setPracticeCompound] = useState<TyreCompoundId | null>(null);
  const [practiceLapRunning, setPracticeLapRunning] = useState(false);
  const [practiceLapProgress, setPracticeLapProgress] = useState(0);
  const [practiceFast, setPracticeFast] = useState(false);
  const [practiceViewMode, setPracticeViewMode] = useState<'3d' | '2d'>('3d');
  const [lastPracticeReport, setLastPracticeReport] = useState<PracticeSessionReport | null>(null);
  const [calendarViewMode, setCalendarViewMode] = useState<'2d' | '3d'>('2d');
  const [trackViewMode, setTrackViewMode] = useState<'3d' | '2d'>('3d');

  // Estado Qualy 3 minutos (180s) con coches saliendo desde pitlane
  const QUALY_DURATION_SEC = 180;
  const [qualyTimer, setQualyTimer] = useState(QUALY_DURATION_SEC);
  const [qualyRunning, setQualyRunning] = useState(false);
  const [qualyPaused, setQualyPaused] = useState(false);
  const [qualyReturningToPits, setQualyReturningToPits] = useState(false);
  const [qualyResultOpen, setQualyResultOpen] = useState(false);
  const [qualySpeed, setQualySpeed] = useState<1 | 2 | 4>(2);
  const [qualyCamMode, setQualyCamMode] = useState<CameraMode3D>(settings.defaultRaceCamera);
  const [qualyFocusDriver, setQualyFocusDriver] = useState<'ambos' | 1 | 2>('ambos');
  const [qualyStartPickerOpen, setQualyStartPickerOpen] = useState(false);
  const [qualyStartSlot, setQualyStartSlot] = useState<1 | 2 | 3>(1);
  const wasQualyRunningBeforePhotoRef = useRef(false);

  const handleQualyCamModeChange = (next: CameraMode3D) => {
    const enteringPhoto = next === 'camara' || next === 'libre';
    const leavingPhoto =
      (qualyCamMode === 'camara' || qualyCamMode === 'libre') && !enteringPhoto;

    if (enteringPhoto && qualyRunning && !qualyPaused) {
      wasQualyRunningBeforePhotoRef.current = true;
      setQualyPaused(true);
    } else if (leavingPhoto && wasQualyRunningBeforePhotoRef.current) {
      wasQualyRunningBeforePhotoRef.current = false;
      setQualyPaused(false);
    }

    setQualyCamMode(next);
    if (next === 'satelite') {
      setQualyFocusDriver(isSharedCar ? 1 : 'ambos');
    }
  };
  const [qualyShowTower, setQualyShowTower] = useState(true);
  const [qualyShowMobileTower, setQualyShowMobileTower] = useState(false);
  const qualySpeedRef = useRef<1 | 2 | 4>(2);
  qualySpeedRef.current = qualySpeed;
  const qualyPausedRef = useRef(false);
  qualyPausedRef.current = qualyPaused;
  const qualyReturningToPitsRef = useRef(false);
  const qualyReturnElapsedRef = useRef(0);
  const qualyElapsedRef = useRef(0);
  const qualyCompletedRef = useRef(false);

  interface QualyCarState {
    id: string;
    driverIndex?: 1 | 2;
    activeSlot?: 1 | 2 | 3;
    fullName: string;
    shortName: string;
    teamName: string;
    teamColor: string;
    secondaryColor: string;
    accentColor: string;
    number: string;
    skill: number;
    pitSlotIndex: number;
    pitBoxT: number;
    inPit: boolean;
    pitPhase: 'none' | 'entering' | 'braking' | 'stopped' | 'exiting';
    pitProgress: number;
    pitRequested?: boolean;
    pitPendingSwapSlot?: 1 | 2 | 3;
    pitStopTimerSec?: number;
    freshTyresLaps?: number;
    compound: TyreCompoundId;
    nextCompound: TyreCompoundId;
    tyreWear: number;
    tyreChargedForStint?: boolean;
    progress: number;
    lateralOffset: number;
    releaseSec: number;
    lapsCompleted: number;
    bestLapSec: number | null;
    position: number;
    carClass?: 'HYP' | 'GT';
    vehicleDiscipline?: DisciplineId;
    vehicleTierIndex?: number;
  }

  const [qualyCarsState, setQualyCarsState] = useState<QualyCarState[]>([]);
  const qualyCarsRef = useRef<QualyCarState[]>([]);

  const [raceFinishedInfo, setRaceFinishedInfo] = useState<
    ({ p1Pos: number; p2Pos: number } & RaceCompletionSummary) | null
  >(null);

  const storyRef = useRef(story);
  storyRef.current = story;
  const consumeWeekendTyreRef = useRef(consumeWeekendTyre);
  consumeWeekendTyreRef.current = consumeWeekendTyre;
  const qualyStockMirrorRef = useRef<Record<TyreCompoundId, number> | null>(null);
  useEffect(() => {
    qualyStockMirrorRef.current = story?.weekend.tyreStock
      ? { ...story.weekend.tyreStock }
      : null;
  }, [story?.weekend.tyreStock]);
  const completeQualyRef = useRef(completeQualy);
  completeQualyRef.current = completeQualy;
  const submitPracticeRef = useRef(submitPracticeSetup);
  submitPracticeRef.current = submitPracticeSetup;
  const setupDraftRef = useRef(setupDraft);
  setupDraftRef.current = setupDraft;
  const practiceCompoundRef = useRef<TyreCompoundId | null>(practiceCompound);
  practiceCompoundRef.current = practiceCompound;
  const practiceDriverSlotRef = useRef<1 | 2 | 3>(practiceDriverSlot);
  practiceDriverSlotRef.current = practiceDriverSlot;
  const practiceScopeRef = useRef<'both' | 'p1' | 'p2'>(practiceScope);
  practiceScopeRef.current = practiceScope;
  const practiceProgressRef = useRef(0);
  const practiceCompletedRef = useRef(false);

  const rosterDone = story ? isRosterComplete(story) : false;
  const currentPhase = story?.weekend.phase;
  const isTrackFullscreen = Boolean(
    story &&
      rosterDone &&
      story.rosterUnlockedNotified &&
      (showSetupUI ||
        practiceLapRunning ||
        lastPracticeReport ||
        qualyRunning ||
        qualyResultOpen ||
        currentPhase === 'race' ||
        raceFinishedInfo)
  );

  useEffect(() => {
    onTrackFullscreenChange?.(isTrackFullscreen);
  }, [isTrackFullscreen, onTrackFullscreenChange]);

  useEffect(() => {
    return () => {
      onTrackFullscreenChange?.(false);
    };
  }, [onTrackFullscreenChange]);

  useEffect(() => {
    if (story?.weekend.currentSetup) {
      setSetupDraft(story.weekend.currentSetup);
    }
  }, [story?.weekend.phase, story?.weekend.currentSetup]);

  // Simulación de 1 vuelta completa de telemetría durante Práctica 1 / 2 / 3
  useEffect(() => {
    if (!practiceLapRunning) return;
    const timer = window.setInterval(() => {
      const dt = 0.04;
      const lapSeconds = practiceFast ? 4.8 : 22.0;
      const next = Math.min(1, practiceProgressRef.current + dt / lapSeconds);
      practiceProgressRef.current = next;
      setPracticeLapProgress(next);

      if (next >= 1 && !practiceCompletedRef.current) {
        practiceCompletedRef.current = true;
        window.clearInterval(timer);
        setPracticeLapRunning(false);
        const activeStory = storyRef.current;
        if (activeStory) {
          const wp = activeStory.weekend.phase;
          if (wp === 'p1' || wp === 'p2' || wp === 'p3') {
            const isGTD1 = activeStory.discipline === 'gt' && activeStory.seriesTierIndex === 0;
            const picked = practiceCompoundRef.current;
            const finalComp: TyreCompoundId = isGTD1
              ? picked === 'W'
                ? 'W'
                : 'H'
              : (picked ?? 'M');
            const report = submitPracticeRef.current(
              wp,
              setupDraftRef.current,
              finalComp,
              practiceDriverSlotRef.current,
              practiceScopeRef.current
            );
            setLastPracticeReport(report);
          }
        }
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [practiceLapRunning, practiceFast]);

  const discMeta = story ? DISCIPLINES_CONFIG[story.discipline] : DISCIPLINES_CONFIG.monoplazas;
  const tierMeta = story
    ? discMeta.tiers[story.seriesTierIndex] ?? discMeta.tiers[0]
    : discMeta.tiers[0];
  const seasonCalendar = story
    ? getSeasonCalendar(story.discipline, story.seriesTierIndex)
    : [];
  const circuit =
    seasonCalendar.length > 0 && story
      ? seasonCalendar[story.weekend.roundIndex % seasonCalendar.length]
      : null;

  const qualyPitAnchor = useMemo(
    () =>
      circuit
        ? computePitLaneAnchor(circuit.svg.trackPath, circuit.svg.pitPath)
        : { entryTrackT: 0.86, exitTrackT: 0.04, trackSpan: 0.18 },
    [circuit]
  );

  const qualyCurvatureProfile = useMemo(
    () => (circuit ? buildCircuitCurvatureProfile(circuit.svg.trackPath) : null),
    [circuit]
  );
  const isWideWeekendTrack = Boolean(
    story &&
      (story.discipline === 'resistencia' ||
        isMulticlassRace(story.discipline, story.seriesTierIndex))
  );
  const qualyLateralLimit = useMemo(
    () =>
      circuit
        ? getCircuitLateralLimit(circuit.id, circuit.characteristics, isWideWeekendTrack)
        : 3.4,
    [circuit, isWideWeekendTrack]
  );

  const pickAvailableQualyCompound = (
    preferred: TyreCompoundId,
    stock: Record<TyreCompoundId, number> | null,
    isGTD1: boolean
  ): TyreCompoundId | null => {
    if (isGTD1) return preferred === 'W' ? 'W' : 'H';
    if (!stock) return preferred;
    if ((stock[preferred] ?? 0) > 0) return preferred;
    const order: TyreCompoundId[] = ['S', 'M', 'H', 'W'];
    return order.find((c) => (stock[c] ?? 0) > 0) ?? null;
  };

  const handleRequestStartQualy = () => {
    const activeStory = storyRef.current;
    if (!activeStory) return;
    if (isSharedCarDiscipline(activeStory.discipline) && activeStory.drivers.length > 1) {
      setQualyStartSlot(1);
      setQualyStartPickerOpen(true);
      return;
    }
    startQualySession(1);
  };

  const startQualySession = (initialSlot: 1 | 2 | 3 = 1) => {
    const activeStory = storyRef.current;
    if (!activeStory) return;
    setQualyStartPickerOpen(false);
    const isSharedCar = isSharedCarDiscipline(activeStory.discipline);
    const isGTMode = activeStory.discipline === 'gt';
    const isGTD1Mode = isGTMode && activeStory.seriesTierIndex === 0;
    const isMultiQualy = isMulticlassRace(activeStory.discipline, activeStory.seriesTierIndex);
    const playerClass: 'HYP' | 'GT' | undefined = isMultiQualy
      ? activeStory.discipline === 'gt'
        ? 'GT'
        : 'HYP'
      : undefined;

    setLastPracticeReport(null);
    setQualyResultOpen(false);
    setQualyShowMobileTower(false);
    setQualyPaused(false);
    setQualyReturningToPits(false);
    setQualyShowTower(true);
    setQualyCamMode(settings.defaultRaceCamera);
    setQualyFocusDriver(isSharedCar ? 1 : 'ambos');
    qualyCompletedRef.current = false;
    qualyReturningToPitsRef.current = false;
    qualyReturnElapsedRef.current = 0;
    qualyElapsedRef.current = 0;
    setQualyTimer(QUALY_DURATION_SEC);

    const stockSnapshot = activeStory.weekend.tyreStock
      ? { ...activeStory.weekend.tyreStock }
      : null;
    qualyStockMirrorRef.current = stockSnapshot;

    const diffMod =
      activeStory.customConfig != null
        ? activeStory.customConfig.aiSkillOffset
        : activeStory.difficulty === 'simple'
          ? -3.5
          : activeStory.difficulty === 'estresante'
            ? 3.5
            : 2.8;
    const p1Skill = activeStory.drivers[0]?.pace ?? 72;
    const p2Skill = activeStory.drivers[1]?.pace ?? 69;

    const initialCars: QualyCarState[] = [];
    const pBoxT = 0.22 + (2 / 9) * 0.56;
    const p1SurnameLocal = (activeStory.drivers[0]?.name ?? 'Piloto 1').trim().split(/\s+/).slice(-1)[0];
    const p2SurnameLocal = (activeStory.drivers[1]?.name ?? 'Piloto 2').trim().split(/\s+/).slice(-1)[0];

    const p1StartComp: TyreCompoundId = isGTD1Mode
      ? 'H'
      : pickAvailableQualyCompound('S', stockSnapshot, false) ?? 'S';
    const p2StartComp: TyreCompoundId = isGTD1Mode
      ? 'H'
      : stockSnapshot && p1StartComp === 'S' && (stockSnapshot.S ?? 0) < 2
        ? pickAvailableQualyCompound('M', stockSnapshot, false) ?? 'M'
        : p1StartComp;

    if (isSharedCar) {
      const safeStartIdx = Math.max(
        0,
        Math.min(Math.max(0, activeStory.drivers.length - 1), initialSlot - 1)
      );
      const startSlot = (safeStartIdx + 1) as 1 | 2 | 3;
      const startDrv = activeStory.drivers[safeStartIdx];
      const startFullName = startDrv?.name ?? `Piloto ${startSlot}`;
      const startSurname = startFullName.trim().split(/\s+/).slice(-1)[0];
      initialCars.push({
        id: startDrv?.id ?? 'p1',
        driverIndex: 1,
        activeSlot: startSlot,
        fullName: startFullName,
        shortName: startSurname,
        teamName: activeStory.teamName,
        teamColor: activeStory.livery.primaryColor,
        secondaryColor: activeStory.livery.secondaryColor,
        accentColor: activeStory.livery.accentColor,
        number: activeStory.livery.number || '21',
        skill: startDrv?.pace ?? p1Skill,
        pitSlotIndex: 2,
        pitBoxT: pBoxT,
        inPit: true,
        pitPhase: 'stopped',
        pitProgress: pBoxT,
        freshTyresLaps: 2,
        compound: p1StartComp,
        nextCompound: p1StartComp,
        tyreWear: 100,
        tyreChargedForStint: false,
        progress: qualyPitAnchor.exitTrackT,
        lateralOffset: -0.95,
        releaseSec: 6 + Math.random() * 5,
        lapsCompleted: 0,
        bestLapSec: null,
        position: 1,
        carClass: playerClass,
        vehicleDiscipline: activeStory.discipline,
        vehicleTierIndex: activeStory.seriesTierIndex,
      });
    } else {
      initialCars.push({
        id: activeStory.drivers[0]?.id ?? 'p1',
        driverIndex: 1,
        fullName: activeStory.drivers[0]?.name ?? 'Piloto 1',
        shortName: p1SurnameLocal,
        teamName: activeStory.teamName,
        teamColor: activeStory.livery.primaryColor,
        secondaryColor: activeStory.livery.secondaryColor,
        accentColor: activeStory.livery.accentColor,
        number: activeStory.livery.number || '21',
        skill: p1Skill,
        pitSlotIndex: 2,
        pitBoxT: pBoxT,
        inPit: true,
        pitPhase: 'stopped',
        pitProgress: pBoxT,
        freshTyresLaps: 2,
        compound: p1StartComp,
        nextCompound: p1StartComp,
        tyreWear: 100,
        tyreChargedForStint: false,
        progress: qualyPitAnchor.exitTrackT,
        lateralOffset: -0.95,
        releaseSec: 5 + Math.random() * 5,
        lapsCompleted: 0,
        bestLapSec: null,
        position: 1,
      });
      initialCars.push({
        id: activeStory.drivers[1]?.id ?? 'p2',
        driverIndex: 2,
        fullName: activeStory.drivers[1]?.name ?? 'Piloto 2',
        shortName: p2SurnameLocal,
        teamName: activeStory.teamName,
        teamColor: activeStory.livery.primaryColor,
        secondaryColor: activeStory.livery.secondaryColor,
        accentColor: '#facc15',
        number: String((Number(activeStory.livery.number) || 21) + 1),
        skill: p2Skill,
        pitSlotIndex: 2,
        pitBoxT: pBoxT,
        inPit: true,
        pitPhase: 'stopped',
        pitProgress: Math.min(0.95, pBoxT + 0.045),
        freshTyresLaps: 2,
        compound: p2StartComp,
        nextCompound: p2StartComp,
        tyreWear: 100,
        tyreChargedForStint: false,
        progress: qualyPitAnchor.exitTrackT,
        lateralOffset: 0.95,
        releaseSec: 9 + Math.random() * 7,
        lapsCompleted: 0,
        bestLapSec: null,
        position: 2,
      });
    }

    const rivalBoxSlots = [0, 1, 3, 4, 5, 6, 7, 8, 9];
    let idxCounter = isSharedCar ? 1 : 2;
    const tierAiBoost = getTierAiSkillBoost(activeStory.seriesTierIndex);
    RIVAL_TEAMS_DATA.forEach((rt, tIdx) => {
      const slotIdx = rivalBoxSlots[tIdx % rivalBoxSlots.length];
      const boxT = 0.22 + (slotIdx / 9) * 0.56;
      rt.drivers.forEach((drv, dIdx) => {
        const idx = idxCounter++;
        const waveBase = (idx % 4) * 15 + Math.random() * 18;
        const aiCmp: TyreCompoundId = isGTD1Mode ? 'H' : idx % 5 === 0 ? 'M' : 'S';
        initialCars.push({
          id: drv.id,
          fullName: drv.name,
          shortName: drv.short,
          teamName: rt.team,
          teamColor: rt.primary,
          secondaryColor: rt.secondary,
          accentColor: rt.accent,
          number: drv.num,
          skill: drv.skill + diffMod + tierAiBoost,
          pitSlotIndex: slotIdx,
          pitBoxT: boxT,
          inPit: true,
          pitPhase: 'stopped',
          pitProgress: Math.min(0.96, boxT + dIdx * 0.032),
          freshTyresLaps: 2,
          compound: aiCmp,
          nextCompound: aiCmp,
          tyreWear: 100,
          progress: qualyPitAnchor.exitTrackT,
          lateralOffset: (idx % 2 === 0 ? 1 : -1) * (0.4 + (idx % 5) * 0.38),
          releaseSec: 2 + waveBase,
          lapsCompleted: 0,
          bestLapSec: null,
          position: idx + 1,
          carClass: playerClass,
          vehicleDiscipline: activeStory.discipline,
          vehicleTierIndex: activeStory.seriesTierIndex,
        });
      });
    });

    if (isMultiQualy) {
      // 20º coche en la categoría del jugador
      const extraDrv = EXTRA_CLASS_RIVAL_TEAM.drivers[0];
      const extraSlot = 5;
      const extraBoxT = 0.22 + (extraSlot / 9) * 0.56;
      const extraIdx = idxCounter++;
      initialCars.push({
        id: extraDrv.id,
        fullName: extraDrv.name,
        shortName: extraDrv.short,
        teamName: EXTRA_CLASS_RIVAL_TEAM.team,
        teamColor: EXTRA_CLASS_RIVAL_TEAM.primary,
        secondaryColor: EXTRA_CLASS_RIVAL_TEAM.secondary,
        accentColor: EXTRA_CLASS_RIVAL_TEAM.accent,
        number: extraDrv.num,
        skill: extraDrv.skill + diffMod + tierAiBoost,
        pitSlotIndex: extraSlot,
        pitBoxT: extraBoxT,
        inPit: true,
        pitPhase: 'stopped',
        pitProgress: extraBoxT + 0.025,
        freshTyresLaps: 2,
        compound: 'S',
        nextCompound: 'S',
        tyreWear: 100,
        progress: qualyPitAnchor.exitTrackT,
        lateralOffset: 0.65,
        releaseSec: 8 + Math.random() * 10,
        lapsCompleted: 0,
        bestLapSec: null,
        position: extraIdx + 1,
        carClass: playerClass,
        vehicleDiscipline: activeStory.discipline,
        vehicleTierIndex: activeStory.seriesTierIndex,
      });

      // 20 coches de la categoría opuesta (HYP si corres en GT, GT si corres en Hypercar)
      const oppIsHyp = playerClass === 'GT';
      const oppTeams = oppIsHyp ? MULTICLASS_HYP_TEAMS : MULTICLASS_GT_TEAMS;
      const oppClass: 'HYP' | 'GT' = oppIsHyp ? 'HYP' : 'GT';
      const oppDisc: DisciplineId = oppIsHyp ? 'resistencia' : 'gt';
      const oppTierIdx = 2;

      oppTeams.forEach((rt, tIdx) => {
        const slotIdx = rivalBoxSlots[tIdx % rivalBoxSlots.length];
        const boxT = 0.22 + (slotIdx / 9) * 0.56;
        rt.drivers.forEach((drv, dIdx) => {
          const idx = idxCounter++;
          const waveBase = (idx % 4) * 13 + Math.random() * 20;
          const aiCmp: TyreCompoundId = idx % 4 === 0 ? 'M' : 'S';
          initialCars.push({
            id: drv.id,
            fullName: drv.name,
            shortName: drv.short,
            teamName: rt.team,
            teamColor: rt.primary,
            secondaryColor: rt.secondary,
            accentColor: rt.accent,
            number: drv.num,
            skill: drv.skill + diffMod + tierAiBoost + (oppIsHyp ? 14 : -14),
            pitSlotIndex: slotIdx,
            pitBoxT: boxT,
            inPit: true,
            pitPhase: 'stopped',
            pitProgress: Math.min(0.96, boxT + dIdx * 0.032),
            freshTyresLaps: 2,
            compound: aiCmp,
            nextCompound: aiCmp,
            tyreWear: 100,
            progress: qualyPitAnchor.exitTrackT,
            lateralOffset: (idx % 2 === 0 ? 1 : -1) * (0.5 + (idx % 5) * 0.42),
            releaseSec: 4 + waveBase,
            lapsCompleted: 0,
            bestLapSec: null,
            position: idx + 1,
            carClass: oppClass,
            vehicleDiscipline: oppDisc,
            vehicleTierIndex: oppTierIdx,
          });
        });
      });
    }

    qualyCarsRef.current = initialCars;
    setQualyCarsState(initialCars);
    setQualyRunning(true);
  };

  const selectQualyCarCompound = (driverIdx: 1 | 2, cmp: TyreCompoundId) => {
    const activeStory = storyRef.current;
    if (!activeStory) return;
    const isGTD1 = activeStory.discipline === 'gt' && activeStory.seriesTierIndex === 0;
    if (isGTD1 && cmp !== 'H' && cmp !== 'W') return;

    const stock = qualyStockMirrorRef.current;
    if (stock && (stock[cmp] ?? 0) <= 0) return;

    const updated = qualyCarsRef.current.map((car) => {
      if (car.driverIndex !== driverIdx) return car;
      const isInitialWaitingInBox =
        car.inPit && car.pitPhase === 'stopped' && !car.tyreChargedForStint;
      if (isInitialWaitingInBox && stock) {
        const otherHoldingSame = qualyCarsRef.current.some(
          (o) =>
            o.id !== car.id &&
            o.driverIndex &&
            o.inPit &&
            o.pitPhase === 'stopped' &&
            !o.tyreChargedForStint &&
            o.nextCompound === cmp
        );
        if (otherHoldingSame && (stock[cmp] ?? 0) < 2) {
          return car;
        }
      }
      return {
        ...car,
        nextCompound: cmp,
        compound: isInitialWaitingInBox ? cmp : car.compound,
      };
    });

    qualyCarsRef.current = updated;
    setQualyCarsState(updated);
  };

  const selectQualyBoxDriver = (driverIdx: 1 | 2, targetSlot: 1 | 2 | 3) => {
    const activeStory = storyRef.current;
    if (!activeStory || !isSharedCarDiscipline(activeStory.discipline)) return;
    const targetDrv = activeStory.drivers[targetSlot - 1];
    if (!targetDrv) return;
    const targetName = targetDrv.name;
    const updated = qualyCarsRef.current.map((car) => {
      if (car.driverIndex !== driverIdx || !car.inPit || car.pitPhase !== 'stopped') return car;
      return {
        ...car,
        activeSlot: targetSlot,
        fullName: targetName,
        shortName: targetName.trim().split(/\s+/).slice(-1)[0],
        skill: targetDrv.pace ?? car.skill,
        pitPendingSwapSlot: undefined,
      };
    });
    qualyCarsRef.current = updated;
    setQualyCarsState(updated);
  };

  const requestQualyPitStop = (driverIdx: 1 | 2, swapToSlot?: 1 | 2 | 3) => {
    const activeStory = storyRef.current;
    if (!activeStory) return;
    const isGTD1 = activeStory.discipline === 'gt' && activeStory.seriesTierIndex === 0;
    const isSharedCar = isSharedCarDiscipline(activeStory.discipline);
    const consumedCounts: Partial<Record<TyreCompoundId, number>> = {};

    const updated = qualyCarsRef.current.map((car) => {
      if (car.driverIndex !== driverIdx) return car;
      const nextCar = { ...car };

      // Si ya está detenido en boxes: montar goma elegida, descontar stock y salir
      if (nextCar.inPit && nextCar.pitPhase === 'stopped') {
        if (!nextCar.tyreChargedForStint) {
          const stock = qualyStockMirrorRef.current;
          const fitted = pickAvailableQualyCompound(nextCar.nextCompound, stock, isGTD1);
          if (!fitted) return nextCar;
          if (stock) {
            stock[fitted] = Math.max(0, (stock[fitted] ?? 0) - 1);
            consumedCounts[fitted] = (consumedCounts[fitted] ?? 0) + 1;
          }
          nextCar.compound = fitted;
          nextCar.nextCompound = fitted;
          nextCar.tyreWear = 100;
          nextCar.tyreChargedForStint = true;
        }
        if (swapToSlot && isSharedCar && swapToSlot !== nextCar.activeSlot) {
          const targetDrv = activeStory.drivers[swapToSlot - 1];
          const targetName = targetDrv?.name ?? `Piloto ${swapToSlot}`;
          nextCar.activeSlot = swapToSlot;
          nextCar.fullName = targetName;
          nextCar.shortName = targetName.trim().split(/\s+/).slice(-1)[0];
          nextCar.skill = targetDrv?.pace ?? nextCar.skill;
          nextCar.pitPendingSwapSlot = undefined;
        } else {
          nextCar.pitPendingSwapSlot = undefined;
        }
        nextCar.freshTyresLaps = 2;
        nextCar.pitStopTimerSec = 0;
        nextCar.releaseSec = qualyElapsedRef.current;
        nextCar.pitPhase = 'exiting';
        nextCar.pitRequested = false;
        return nextCar;
      }

      // Si está en pista: pedir o cancelar parada en boxes
      if (!nextCar.inPit && nextCar.pitPhase === 'none') {
        if (nextCar.pitRequested && nextCar.pitPendingSwapSlot === swapToSlot) {
          nextCar.pitRequested = false;
          nextCar.pitPendingSwapSlot = undefined;
        } else {
          nextCar.pitRequested = true;
          nextCar.pitPendingSwapSlot = swapToSlot;
        }
      }
      return nextCar;
    });

    if (Object.keys(consumedCounts).length > 0) {
      consumeWeekendTyreRef.current(consumedCounts);
    }
    qualyCarsRef.current = updated;
    setQualyCarsState(updated);
  };

  // Bucle de simulación en tiempo real de Qualy 3 minutos (coches saliendo y parando en pitlane)
  useEffect(() => {
    if (!qualyRunning || !circuit) return;
    const baseTrackSec = circuit.baseLapSec ?? 82.4;

    const intervalId = window.setInterval(() => {
      if (qualyPausedRef.current) return;
      const activeStory = storyRef.current;
      if (!activeStory) return;
      const isGTD1 = activeStory.discipline === 'gt' && activeStory.seriesTierIndex === 0;

      const dtSim = 0.05 * qualySpeedRef.current;
      const nextElapsed = Math.min(QUALY_DURATION_SEC, qualyElapsedRef.current + dtSim);
      qualyElapsedRef.current = nextElapsed;
      const remaining = Math.max(0, Math.ceil(QUALY_DURATION_SEC - nextElapsed));
      setQualyTimer(remaining);

      if (nextElapsed >= QUALY_DURATION_SEC && !qualyReturningToPitsRef.current && !qualyCompletedRef.current) {
        qualyReturningToPitsRef.current = true;
        qualyReturnElapsedRef.current = 0;
        setQualyReturningToPits(true);
      }
      const isReturningToPits = qualyReturningToPitsRef.current;
      if (isReturningToPits) {
        qualyReturnElapsedRef.current += dtSim;
      }

      const evalRes = evaluateSetupProximity(
        activeStory.weekend.currentSetup,
        circuit.idealSetup
      );
      const setupDeltaSec = ((74 - evalRes.score) / 100) * 1.45;
      const hqBonusSec =
        ((activeStory.hqModules.find((m) => m.id === 'engine')?.level ?? 1) - 1) * 0.1;
      const trackEvolutionSec = (nextElapsed / QUALY_DURATION_SEC) * 0.42;

      const consumedThisTick: Partial<Record<TyreCompoundId, number>> = {};

      const updated = qualyCarsRef.current.map((car) => {
        const nextCar = { ...car };
        if (isReturningToPits && !nextCar.inPit) {
          nextCar.pitRequested = true;
          nextCar.pitPendingSwapSlot = undefined;
        }
        if (nextCar.inPit) {
          if (nextCar.pitPhase === 'entering') {
            nextCar.pitProgress = Math.min(nextCar.pitBoxT - 0.06, nextCar.pitProgress + 0.18 * dtSim);
            if (nextCar.pitProgress >= nextCar.pitBoxT - 0.075) {
              nextCar.pitPhase = 'braking';
            }
          } else if (nextCar.pitPhase === 'braking') {
            nextCar.pitProgress = Math.min(nextCar.pitBoxT, nextCar.pitProgress + 0.08 * dtSim);
            if (nextCar.pitProgress >= nextCar.pitBoxT - 0.004) {
              nextCar.pitProgress = nextCar.pitBoxT;
              nextCar.pitPhase = 'stopped';
            }
          } else if (nextCar.pitPhase === 'stopped') {
            const tryExitWithTyres = (): boolean => {
              if (nextCar.driverIndex && !nextCar.tyreChargedForStint) {
                const stock = qualyStockMirrorRef.current;
                const fitted = pickAvailableQualyCompound(nextCar.nextCompound, stock, isGTD1);
                if (!fitted) {
                  return false;
                }
                if (stock) {
                  stock[fitted] = Math.max(0, (stock[fitted] ?? 0) - 1);
                  consumedThisTick[fitted] = (consumedThisTick[fitted] ?? 0) + 1;
                }
                nextCar.compound = fitted;
                nextCar.nextCompound = fitted;
                nextCar.tyreWear = 100;
                nextCar.tyreChargedForStint = true;
              }
              nextCar.freshTyresLaps = 2;
              nextCar.pitPhase = 'exiting';
              return true;
            };

            if (isReturningToPits) {
              // Tras el banderazo final, cualquier monoplaza detenido queda aparcado en su garaje
              nextCar.pitStopTimerSec = undefined;
              nextCar.pitPendingSwapSlot = undefined;
              nextCar.releaseSec = QUALY_DURATION_SEC + 9999;
            } else if (nextCar.pitStopTimerSec !== undefined) {
              nextCar.pitStopTimerSec = Math.max(0, nextCar.pitStopTimerSec - dtSim);
              if (nextCar.pitStopTimerSec <= 0) {
                if (nextCar.pitPendingSwapSlot && isSharedCarDiscipline(activeStory.discipline)) {
                  const targetDrv = activeStory.drivers[nextCar.pitPendingSwapSlot - 1];
                  const targetName = targetDrv?.name ?? `Piloto ${nextCar.pitPendingSwapSlot}`;
                  nextCar.activeSlot = nextCar.pitPendingSwapSlot;
                  nextCar.fullName = targetName;
                  nextCar.shortName = targetName.trim().split(/\s+/).slice(-1)[0];
                  nextCar.skill = targetDrv?.pace ?? nextCar.skill;
                  nextCar.pitPendingSwapSlot = undefined;
                }
                nextCar.pitStopTimerSec = undefined;
                tryExitWithTyres();
              }
            } else if (nextElapsed >= nextCar.releaseSec) {
              if (!tryExitWithTyres()) {
                nextCar.releaseSec = QUALY_DURATION_SEC + 99;
              }
            }
          } else if (nextCar.pitPhase === 'exiting') {
            nextCar.pitProgress = Math.min(1, nextCar.pitProgress + 0.14 * dtSim);
            if (nextCar.pitProgress >= 0.992) {
              nextCar.inPit = false;
              nextCar.pitPhase = 'none';
              nextCar.progress = qualyPitAnchor.exitTrackT;
              nextCar.lapsCompleted = 0; // vuelta de lanzamiento tras salir de boxes
            }
          }
          return nextCar;
        }

        // En pista dando vueltas continuas siguiendo trazada real y frenadas en curva
        const curv = qualyCurvatureProfile
          ? sampleTrackCurvature(qualyCurvatureProfile, nextCar.progress)
          : null;
        const skillFactor = (nextCar.skill - 75) * 0.0022;
        const compoundPaceMult = 1 + TYRE_COMPOUND_META[nextCar.compound].paceBonus * 0.8;
        const classSpeedMult = nextCar.carClass === 'HYP' ? 1.07 : nextCar.carClass === 'GT' ? 0.95 : 1.0;
        const paceMod =
          (curv ? curv.paceSpeedMult : 1.0) *
          compoundPaceMult *
          classSpeedMult *
          (isReturningToPits ? 1.24 : 1);
        const lapRate = (0.044 + skillFactor * 0.12) * paceMod * dtSim;
        const prevProg = nextCar.progress;
        const rawNextProg = prevProg + lapRate;

        // Desgaste progresivo de goma en vuelta lanzada de clasificación
        nextCar.tyreWear = Math.max(
          25,
          nextCar.tyreWear - lapRate * TYRE_COMPOUND_META[nextCar.compound].wearPerLap * 0.72
        );

        if (curv) {
          let desiredQualyLat = curv.racingLineNorm * qualyLateralLimit;
          for (let qj = 0; qj < qualyCarsRef.current.length; qj++) {
            const other = qualyCarsRef.current[qj];
            if (other.id === nextCar.id || other.inPit) continue;
            let dWrap = other.progress - nextCar.progress;
            if (dWrap > 0.5) dWrap -= 1;
            if (dWrap < -0.5) dWrap += 1;
            if (Math.abs(dWrap) < 0.008 && Math.abs(desiredQualyLat - other.lateralOffset) < 2.25) {
              desiredQualyLat += desiredQualyLat >= other.lateralOffset ? 1.25 : -1.25;
              desiredQualyLat = Math.max(
                -qualyLateralLimit,
                Math.min(qualyLateralLimit, desiredQualyLat)
              );
              break;
            }
          }
          const qBlend = Math.min(0.65, 1 - Math.exp(-5.0 * dtSim));
          nextCar.lateralOffset =
            nextCar.lateralOffset * (1 - qBlend) + desiredQualyLat * qBlend;
        }

        // Comprobar entrada a boxes solicitada
        const entryT = qualyPitAnchor.entryTrackT;
        const crossedEntry =
          (prevProg <= entryT && rawNextProg >= entryT) ||
          (rawNextProg >= 1 && rawNextProg - 1 >= entryT);
        if (nextCar.pitRequested && crossedEntry) {
          nextCar.inPit = true;
          nextCar.pitPhase = 'entering';
          nextCar.pitProgress = 0;
          nextCar.pitRequested = false;
          nextCar.tyreChargedForStint = false;
          nextCar.pitStopTimerSec = nextCar.pitPendingSwapSlot ? 3.2 : 2.2;
          return nextCar;
        }

        let nextProg = rawNextProg;
        if (nextProg >= 1) {
          nextProg -= 1;
          nextCar.lapsCompleted += 1;
          // La 1ª pasada tras salir de pitlane es vuelta de lanzamiento; desde la 2ª marca crono oficial
          if (nextCar.lapsCompleted >= 1) {
            const playerAdj = nextCar.driverIndex ? setupDeltaSec - hqBonusSec : 0;
            const compoundBonusSec = TYRE_COMPOUND_META[nextCar.compound].paceBonus * 38;
            const wearPenaltySec = Math.max(0, 96 - nextCar.tyreWear) * 0.014;
            const freshBonusSec = (nextCar.freshTyresLaps ?? 0) > 0 ? 0.22 : 0;
            const classLapDelta =
              nextCar.carClass === 'HYP' ? -4.2 : nextCar.carClass === 'GT' ? 4.2 : 0;
            const variance = (Math.random() - 0.5) * 0.34;
            const lapTime = Number(
              Math.max(
                52,
                baseTrackSec -
                  0.32 -
                  compoundBonusSec +
                  wearPenaltySec -
                  (nextCar.skill - 76) * 0.095 +
                  classLapDelta +
                  playerAdj -
                  trackEvolutionSec -
                  freshBonusSec +
                  variance
              ).toFixed(3)
            );
            if (nextCar.bestLapSec === null || lapTime < nextCar.bestLapSec) {
              nextCar.bestLapSec = lapTime;
            }
            if ((nextCar.freshTyresLaps ?? 0) > 0) {
              nextCar.freshTyresLaps = (nextCar.freshTyresLaps ?? 1) - 1;
            }
          }
        }
        nextCar.progress = nextProg;
        return nextCar;
      });

      if (Object.keys(consumedThisTick).length > 0) {
        consumeWeekendTyreRef.current(consumedThisTick);
      }

      // Ordenar clasificación en vivo: primero los que ya tienen tiempo, luego los que están en pista/boxes
      updated.sort((a, b) => {
        if (a.bestLapSec !== null && b.bestLapSec !== null) return a.bestLapSec - b.bestLapSec;
        if (a.bestLapSec !== null) return -1;
        if (b.bestLapSec !== null) return 1;
        if (a.inPit !== b.inPit) return a.inPit ? 1 : -1;
        return b.skill - a.skill;
      });
      updated.forEach((c, i) => {
        c.position = i + 1;
      });

      qualyCarsRef.current = updated;
      setQualyCarsState(updated);

      const allCarsParkedInPits = updated.every((c) => c.inPit && c.pitPhase === 'stopped');
      if (
        isReturningToPits &&
        !qualyCompletedRef.current &&
        (allCarsParkedInPits || qualyReturnElapsedRef.current >= 28)
      ) {
        const parkedFinal = allCarsParkedInPits
          ? updated
          : updated.map((c) => ({
              ...c,
              inPit: true,
              pitPhase: 'stopped' as const,
              pitProgress: c.pitBoxT,
              pitRequested: false,
            }));
        qualyCarsRef.current = parkedFinal;
        setQualyCarsState(parkedFinal);

        qualyCompletedRef.current = true;
        qualyReturningToPitsRef.current = false;
        setQualyReturningToPits(false);
        setQualyRunning(false);

        const finalized = parkedFinal.map((c) => {
          if (c.bestLapSec !== null) return c;
          const playerAdj = c.driverIndex ? setupDeltaSec - hqBonusSec : 0;
          const classLapDelta = c.carClass === 'HYP' ? -4.2 : c.carClass === 'GT' ? 4.2 : 0;
          const lapTime = Number(
            Math.max(
              52,
              baseTrackSec +
                1.4 -
                (c.skill - 76) * 0.08 +
                classLapDelta +
                playerAdj +
                (Math.random() - 0.5) * 0.25
            ).toFixed(3)
          );
          return { ...c, bestLapSec: lapTime };
        });

        finalized.sort((a, b) => (a.bestLapSec ?? 999) - (b.bestLapSec ?? 999));
        const poleSec = finalized[0]?.bestLapSec ?? baseTrackSec - 1.2;
        const isShared = isSharedCarDiscipline(activeStory.discipline);
        const isMultiQualyDone = isMulticlassRace(activeStory.discipline, activeStory.seriesTierIndex);
        const playerCls: 'HYP' | 'GT' = activeStory.discipline === 'gt' ? 'GT' : 'HYP';
        const sharedCrewName = activeStory.drivers.map((d) => d.name).join(' / ');
        const rows: SessionTimesheetRow[] = finalized.map((c, idx) => ({
          position: idx + 1,
          id: c.id,
          name: isShared && c.driverIndex ? sharedCrewName : c.fullName,
          teamName: c.teamName,
          teamColor: c.teamColor,
          compound: c.compound,
          lapTimeSec: c.bestLapSec ?? poleSec + idx * 0.12,
          gapSec: idx === 0 ? 0 : Number(((c.bestLapSec ?? poleSec) - poleSec).toFixed(3)),
          isPlayer: Boolean(c.driverIndex),
          carClass: c.carClass,
        }));

        const p1Row = rows.find((r) => r.id === (activeStory.drivers[0]?.id ?? 'p1')) ?? rows[9];
        const p2Row = isShared
          ? p1Row
          : rows.find((r) => r.id === (activeStory.drivers[1]?.id ?? 'p2')) ?? rows[11];
        const p1ClassRank = isMultiQualyDone
          ? Math.max(
              1,
              rows.filter((r) => r.carClass === playerCls).findIndex((r) => r.id === p1Row?.id) + 1
            )
          : p1Row?.position ?? 10;
        const p1Pos = p1ClassRank;
        const p2Pos = isShared ? p1Pos : p2Row?.position ?? 12;

        completeQualyRef.current(p1Pos, p2Pos, rows);
        setQualyResultOpen(true);
      }
    }, 50);

    return () => window.clearInterval(intervalId);
  }, [qualyRunning, circuit, qualyPitAnchor, qualyCurvatureProfile, qualyLateralLimit]);

  // Motor de audio procedural activo también en Prácticas y Qualy
  useEffect(() => {
    const activeOnTrack = practiceLapRunning || (qualyRunning && !qualyPaused);
    if (!activeOnTrack || !story || story.weekend.phase === 'race') {
      if (story?.weekend.phase !== 'race') {
        raceAudioEngine.stop();
      }
      return;
    }

    const activeCarsOnTrack = qualyCarsRef.current.filter((c) => !c.inPit).length;
    const speedWave = practiceLapRunning
      ? 0.5 + 0.5 * Math.sin(practiceLapProgress * Math.PI * 6 + 0.4)
      : activeCarsOnTrack > 0
        ? 0.55 + 0.45 * Math.sin(qualyElapsedRef.current * 1.4)
        : 0.15;
    const load = 0.42 + speedWave * 0.56;
    const spd = practiceLapRunning ? (practiceFast ? 4 : 1) : qualySpeed;

    raceAudioEngine.update({
      discipline: story.discipline,
      seriesTierIndex: story.seriesTierIndex,
      isRacing: true,
      muted: !settings.audioEnabled,
      volumePct: settings.sfxVolume,
      speedMult: spd,
      throttleLoad: load,
      boostActive: (qualyRunning && activeCarsOnTrack > 0) || speedWave > 0.82,
      inPit: qualyRunning && activeCarsOnTrack === 0,
      battling: false,
      isRaining: false,
    });
  }, [
    practiceLapRunning,
    practiceLapProgress,
    practiceFast,
    qualyRunning,
    qualyPaused,
    qualyTimer,
    qualySpeed,
    story,
    settings.audioEnabled,
    settings.sfxVolume,
  ]);

  useEffect(() => {
    return () => {
      raceAudioEngine.stop();
    };
  }, []);

  const qualyTimesheet: SessionTimesheetRow[] = useMemo(() => {
    if (story?.weekend.gridResults && story.weekend.gridResults.length > 0) {
      return story.weekend.gridResults;
    }
    if (!story || !circuit) return [];
    const isGTGrid = isSharedCarDiscipline(story.discipline);
    const isGTD1 = story.discipline === 'gt' && story.seriesTierIndex === 0;
    const totalCars = isGTGrid ? 19 : 20;
    const p1Grid = Math.max(1, Math.min(totalCars, story.weekend.gridPosition ?? 10));
    const rawP2 = Math.max(1, Math.min(totalCars, story.weekend.driver2GridPosition ?? p1Grid + 3));
    const p2Grid = rawP2 === p1Grid ? (p1Grid < totalCars ? p1Grid + 1 : totalCars - 1) : rawP2;
    const poleSec = Number(((circuit.baseLapSec ?? 82.4) - 1.15).toFixed(3));
    const cmp: TyreCompoundId = isGTD1 ? 'H' : 'S';

    const tierAiBoost = getTierAiSkillBoost(story.seriesTierIndex);
    const aiList = RIVAL_TEAMS_DATA.flatMap((rt) =>
      rt.drivers.map((drv) => ({
        id: drv.id,
        name: drv.name,
        teamName: rt.team,
        teamColor: rt.primary,
        skill: drv.skill + tierAiBoost,
      }))
    ).sort((a, b) => b.skill - a.skill);

    const rows: SessionTimesheetRow[] = [];
    let aiIdx = 0;
    for (let pos = 1; pos <= totalCars; pos++) {
      const gap = pos === 1 ? 0 : Number(((pos - 1) * 0.118 + ((pos % 3) * 0.021)).toFixed(3));
      const lapSec = Number((poleSec + gap).toFixed(3));
      if (pos === p1Grid) {
        rows.push({
          position: pos,
          id: story.drivers[0]?.id ?? 'p1',
          name: isGTGrid
            ? story.drivers.map((d) => d.name).join(' / ')
            : story.drivers[0]?.name ?? 'Piloto 1',
          teamName: story.teamName,
          teamColor: story.livery.primaryColor,
          compound: cmp,
          lapTimeSec: lapSec,
          gapSec: gap,
          isPlayer: true,
        });
      } else if (!isGTGrid && pos === p2Grid) {
        rows.push({
          position: pos,
          id: story.drivers[1]?.id ?? 'p2',
          name: story.drivers[1]?.name ?? 'Piloto 2',
          teamName: story.teamName,
          teamColor: story.livery.primaryColor,
          compound: cmp,
          lapTimeSec: lapSec,
          gapSec: gap,
          isPlayer: true,
        });
      } else {
        const ai = aiList[aiIdx] ?? aiList[0];
        aiIdx++;
        rows.push({
          position: pos,
          id: ai.id,
          name: ai.name,
          teamName: ai.teamName,
          teamColor: ai.teamColor,
          compound: cmp,
          lapTimeSec: lapSec,
          gapSec: gap,
          isPlayer: false,
        });
      }
    }
    return rows;
  }, [circuit, story]);

  if (!story || !circuit) return null;

  const practiceReports = story.weekend.practiceReports ?? [];
  const latestSavedReport =
    practiceReports.length > 0 ? practiceReports[practiceReports.length - 1] : null;

  const reqDrivers = getRequiredDriverCount(story.discipline);

  if (!rosterDone) {
    return (
      <div className="glass-panel p-5 sm:p-10 short:p-3.5 border border-secondary/45 text-center space-y-4 short:space-y-2 max-w-2xl mx-auto my-3 sm:my-6 short:my-1">
        <span className="material-symbols-outlined text-5xl sm:text-6xl short:text-3xl text-secondary">lock</span>
        <h2 className="font-display-lg text-xl sm:text-3xl short:text-lg text-primary leading-tight">
          CALENDARIO BLOQUEADO
        </h2>
        <p className="text-xs sm:text-base short:text-xs text-on-surface-variant leading-snug">
          Completa tu plantilla oficial antes de competir en{' '}
          <strong className="text-white">{tierMeta.name}</strong>:{' '}
          <strong>{reqDrivers} Pilotos</strong>, <strong>1 Ingeniero de Carrera</strong>,{' '}
          <strong>1 Ingeniero Técnico</strong> y <strong>1 Estratega</strong>.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-[11px] sm:text-xs font-data-mono pt-1">
          <div className="p-2 sm:p-3 bg-surface-container-lowest border border-outline-variant/30">
            PILOTOS: {story.drivers.length}/{reqDrivers}
          </div>
          <div className="p-2 sm:p-3 bg-surface-container-lowest border border-outline-variant/30">
            ING. CARRERA: {story.staff.race_engineer ? 'OK' : '0/1'}
          </div>
          <div className="p-2 sm:p-3 bg-surface-container-lowest border border-outline-variant/30">
            ING. TÉCNICO: {story.staff.tech_engineer ? 'OK' : '0/1'}
          </div>
          <div className="p-2 sm:p-3 bg-surface-container-lowest border border-outline-variant/30">
            ESTRATEGA: {story.staff.strategist ? 'OK' : '0/1'}
          </div>
        </div>
        <button
          type="button"
          onClick={onGoMarket}
          className="px-6 sm:px-8 py-2.5 sm:py-3.5 short:py-2 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
        >
          COMPLETAR PLANTILLA EN EL MERCADO
        </button>
      </div>
    );
  }

  if (!story.rosterUnlockedNotified) {
    return (
      <div className="glass-panel p-5 sm:p-10 short:p-3.5 border border-primary-fixed-dim/60 text-center space-y-4 short:space-y-2 max-w-2xl mx-auto my-3 sm:my-6 short:my-1 shadow-[0_0_45px_rgba(0,247,255,0.22)]">
        <span className="material-symbols-outlined text-5xl sm:text-6xl short:text-3xl text-primary-fixed-dim">lock_open</span>
        <span className="font-label-caps text-[10px] sm:text-xs text-primary-fixed-dim block tracking-[2px] sm:tracking-[3px]">
          PLANTILLA COMPLETA · {tierMeta.name.toUpperCase()}
        </span>
        <h2 className="font-display-lg text-xl sm:text-3xl short:text-lg text-white leading-tight">
          ¡CALENDARIO DESBLOQUEADO!
        </h2>
        <p className="text-xs sm:text-base short:text-xs text-on-surface-variant leading-snug">
          Tu escudería ya cuenta con sus {reqDrivers} pilotos y especialistas técnicos. Accede al
          calendario de {seasonCalendar.length} carreras oficiales, clasificaciones y fines de
          semana de carrera.
        </p>
        <button
          type="button"
          onClick={acknowledgeCalendarUnlock}
          className="px-6 sm:px-8 py-2.5 sm:py-3.5 short:py-2 bg-primary-fixed-dim text-on-primary font-headline-md text-xs sm:text-sm tracking-widest hover:brightness-110 cursor-pointer"
        >
          ABRIR CALENDARIO OFICIAL
        </button>
      </div>
    );
  }

  const isGT = story.discipline === 'gt';
  const isResistencia = story.discipline === 'resistencia';
  const isSharedCar = isSharedCarDiscipline(story.discipline);
  const isMulticlassWeekend = isMulticlassRace(story.discipline, story.seriesTierIndex);
  const isSinglePracticeDriver = isSharedCar;
  const isGTDiv1 = isGT && story.seriesTierIndex === 0;
  const phase = story.weekend.phase;
  const practiceLabel =
    isGTDiv1 && phase === 'p1'
      ? 'EMPEZAR PRÁCTICA'
      : phase === 'p1'
        ? 'EMPEZAR PRÁCTICA 1'
        : phase === 'p2'
          ? 'EMPEZAR PRÁCTICA 2'
          : phase === 'p3'
            ? 'EMPEZAR PRÁCTICA 3'
            : null;

  const p1Driver = story.drivers[0];
  const p2Driver = story.drivers[1];
  const p3Driver = story.drivers[2];
  const p1Surname = p1Driver
    ? p1Driver.name.trim().split(/\s+/).slice(-1)[0].toUpperCase()
    : 'PILOTO 1';
  const p2Surname = p2Driver
    ? p2Driver.name.trim().split(/\s+/).slice(-1)[0].toUpperCase()
    : 'PILOTO 2';
  const p3Surname = p3Driver
    ? p3Driver.name.trim().split(/\s+/).slice(-1)[0].toUpperCase()
    : 'PILOTO 3';
  const selectedPracticeDriver =
    practiceDriverSlot === 3
      ? (p3Driver ?? p1Driver)
      : practiceDriverSlot === 2
        ? (p2Driver ?? p1Driver)
        : (p1Driver ?? p2Driver);
  const selectedPracticeSurname =
    practiceDriverSlot === 3
      ? p3Surname
      : practiceDriverSlot === 2
        ? p2Surname
        : p1Surname;

  // MODO PANTALLA COMPLETA (FUERA DE LA TABLET): PRÁCTICAS (TALLER -> VUELTA -> INFORME), QUALY Y CARRERA
  if (isTrackFullscreen) {
    // 1. CARRERA EN VIVO (100% PANTALLA)
    if (phase === 'race') {
      return (
        <LiveRaceView
          story={story}
          circuit={circuit}
          fullscreen
          onExitPaddock={() => setWeekendPhase('qualy_done')}
          onRaceComplete={(p1Pos, p2Pos, classification) => {
            const rewards = completeStoryRace(p1Pos, p2Pos, classification);
            setRaceFinishedInfo({ p1Pos, p2Pos, ...rewards });
          }}
        />
      );
    }

    // 2. RESUMEN POST-CARRERA EN 4 PANTALLAS (CARRERA -> PILOTOS -> CONSTRUCTORES -> PATROCINADORES Y PRENSA)
    if (raceFinishedInfo) {
      return (
        <PostRaceSummaryView
          story={story}
          summary={raceFinishedInfo}
          onClose={() => setRaceFinishedInfo(null)}
        />
      );
    }

    // 3. PRÁCTICA EN PISTA: 1 VUELTA CON TELEMETRÍA EN VIVO PARA AMBOS MONOPLAZAS
    if (practiceLapRunning) {
      const p2LapProgress = ((practiceLapProgress * 0.96 + 0.91) % 1 + 1) % 1;
      const sector =
        practiceLapProgress < 0.333
          ? 'SECTOR 1'
          : practiceLapProgress < 0.666
            ? 'SECTOR 2'
            : 'SECTOR 3';
      const sector2 =
        p2LapProgress < 0.333
          ? 'SECTOR 1'
          : p2LapProgress < 0.666
            ? 'SECTOR 2'
            : 'SECTOR 3';
      const speedWave = 0.5 + 0.5 * Math.sin(practiceLapProgress * Math.PI * 6 + 0.4);
      const speedKmh = Math.round(166 + 132 * speedWave + (100 - setupDraft.aero) * 0.2);
      const gear = Math.max(2, Math.min(8, Math.round(2 + (speedKmh - 135) / 33)));
      const rpm = Math.round(9400 + ((speedKmh % 45) / 45) * 3200);
      const lapPct = Math.round(practiceLapProgress * 100);
      const lapElapsedSec = (practiceLapProgress * 84.6).toFixed(1);

      return (
        <div className="relative w-full h-screen bg-[#070913] overflow-hidden">
          {practiceViewMode === '3d' ? (
            <Suspense fallback={<div className="w-full h-full bg-[#070913]" />}>
              <RaceTrack3D
                circuit={circuit}
                discipline={story.discipline}
                seriesTierIndex={story.seriesTierIndex}
                isWideTrack={isWideWeekendTrack}
                playerLivery={story.livery}
                playerTeamName={story.teamName}
                playerProgress={practiceLapProgress}
                rivalProgress={p2LapProgress}
                drsActive={speedKmh > 272}
                camModeOverride="satelite"
                focusDriver={
                  isSinglePracticeDriver
                    ? practiceDriverSlot === 2
                      ? 2
                      : 1
                    : practiceScope === 'p2'
                      ? 2
                      : practiceScope === 'p1'
                        ? 1
                        : 'ambos'
                }
                hideCameraDock
                hideTopBadge
                zoomHudClassName="bottom-32 sm:bottom-24 lg:bottom-4 right-3"
                raceCars={
                  isSinglePracticeDriver || practiceScope !== 'both'
                    ? [
                        {
                          id: `practice-solo-${
                            isSinglePracticeDriver
                              ? practiceDriverSlot
                              : practiceScope === 'p2'
                                ? 2
                                : 1
                          }`,
                          driverIndex: isSinglePracticeDriver
                            ? practiceDriverSlot === 2
                              ? 2
                              : 1
                            : practiceScope === 'p2'
                              ? 2
                              : 1,
                          shortName: isSinglePracticeDriver
                            ? selectedPracticeSurname
                            : practiceScope === 'p2'
                              ? p2Surname
                              : p1Surname,
                          position: 1,
                          teamColor: story.livery.primaryColor,
                          secondaryColor: story.livery.secondaryColor,
                          accentColor:
                            (isSinglePracticeDriver
                              ? practiceDriverSlot
                              : practiceScope === 'p2'
                                ? 2
                                : 1) === 2
                              ? '#facc15'
                              : story.livery.accentColor,
                          number:
                            (isSinglePracticeDriver
                              ? practiceDriverSlot
                              : practiceScope === 'p2'
                                ? 2
                                : 1) === 2
                              ? String((Number(story.livery.number) || 21) + 1)
                              : story.livery.number || '1',
                          progress: practiceLapProgress,
                          lateralOffset:
                            (isSinglePracticeDriver
                              ? practiceDriverSlot
                              : practiceScope === 'p2'
                                ? 2
                                : 1) === 2
                              ? 0.9
                              : -0.9,
                          drsActive: speedKmh > 272,
                          tyreCompound: practiceCompound ?? (isGTDiv1 ? 'H' : 'M'),
                          tyreWear: 100 - Math.round(practiceLapProgress * 4),
                          gapText: sector,
                        },
                      ]
                    : [
                        {
                          id: 'practice-solo-p1',
                          driverIndex: 1,
                          shortName: p1Surname,
                          position: 1,
                          teamColor: story.livery.primaryColor,
                          secondaryColor: story.livery.secondaryColor,
                          accentColor: story.livery.accentColor,
                          number: story.livery.number || '1',
                          progress: practiceLapProgress,
                          lateralOffset: -0.9,
                          drsActive: speedKmh > 272,
                          tyreCompound: practiceCompound ?? 'M',
                          tyreWear: 100 - Math.round(practiceLapProgress * 4),
                          gapText: sector,
                        },
                        {
                          id: 'practice-solo-p2',
                          driverIndex: 2,
                          shortName: p2Surname,
                          position: 2,
                          teamColor: story.livery.primaryColor,
                          secondaryColor: story.livery.secondaryColor,
                          accentColor: '#facc15',
                          number: String((Number(story.livery.number) || 21) + 1),
                          progress: p2LapProgress,
                          lateralOffset: 0.9,
                          drsActive: speedKmh > 276,
                          tyreCompound: practiceCompound ?? 'M',
                          tyreWear: 100 - Math.round(p2LapProgress * 4),
                          gapText: sector2,
                        },
                      ]
                }
                className="w-full h-full"
              />
            </Suspense>
          ) : (
            <div className="w-full h-full flex items-center justify-center p-6 sm:p-16 bg-[#070b14]">
              <CircuitTrack2D
                circuit={circuit}
                className="w-full max-w-4xl h-auto max-h-[76vh]"
                cars={
                  isSinglePracticeDriver || practiceScope !== 'both'
                    ? [
                        {
                          id: `practice-2d-${
                            isSinglePracticeDriver
                              ? practiceDriverSlot
                              : practiceScope === 'p2'
                                ? 2
                                : 1
                          }`,
                          progress: practiceLapProgress,
                          color:
                            (isSinglePracticeDriver
                              ? practiceDriverSlot
                              : practiceScope === 'p2'
                                ? 2
                                : 1) === 2
                              ? '#facc15'
                              : '#00f7ff',
                          radius: 8,
                          glow: true,
                          label: isSinglePracticeDriver
                            ? selectedPracticeSurname
                            : practiceScope === 'p2'
                              ? p2Surname
                              : p1Surname,
                        },
                      ]
                    : [
                        {
                          id: 'practice-2d-p2',
                          progress: p2LapProgress,
                          color: '#facc15',
                          radius: 7,
                          glow: true,
                          label: p2Surname,
                        },
                        {
                          id: 'practice-2d-p1',
                          progress: practiceLapProgress,
                          color: '#00f7ff',
                          radius: 8,
                          glow: true,
                          label: p1Surname,
                        },
                      ]
                }
              />
            </div>
          )}

          {/* HUD Superior Izquierdo: Sesión, Vuelta y Monoplazas */}
          <div className="absolute top-3 left-3 z-20 bg-[#080d1a]/92 border border-primary-fixed-dim/45 px-4 py-3 space-y-1.5 min-w-[260px]">
            <div className="flex items-center justify-between gap-4">
              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                {isGTDiv1 ? 'PRÁCTICA' : phase.toUpperCase()} · {circuit.name.toUpperCase()}
              </span>
              <span className="font-data-mono text-xs text-white tabular-nums">{lapPct}%</span>
            </div>
            <div className="h-1.5 bg-white/10 overflow-hidden">
              <div
                className="h-full bg-primary-fixed-dim transition-all duration-75"
                style={{ width: `${lapPct}%` }}
              />
            </div>
            {isSinglePracticeDriver || practiceScope !== 'both' ? (
              <div className="flex items-center justify-between text-[11px] font-data-mono text-on-surface-variant">
                <span
                  className={
                    (isSinglePracticeDriver
                      ? practiceDriverSlot
                      : practiceScope === 'p2'
                        ? 2
                        : 1) === 2
                      ? 'text-amber-300'
                      : 'text-cyan-300'
                  }
                >
                  {isSinglePracticeDriver
                    ? selectedPracticeDriver?.name ?? `Piloto ${practiceDriverSlot}`
                    : practiceScope === 'p2'
                      ? p2Driver?.name ?? 'Piloto 2'
                      : p1Driver?.name ?? 'Piloto 1'}
                </span>
                <span className="text-primary-fixed-dim">
                  {sector} · {lapElapsedSec}s
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-[11px] font-data-mono text-on-surface-variant">
                  <span className="text-cyan-300">{p1Driver?.name ?? 'Piloto 1'}</span>
                  <span className="text-primary-fixed-dim">
                    {sector} · {lapElapsedSec}s
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-data-mono text-on-surface-variant">
                  <span className="text-amber-300">{p2Driver?.name ?? 'Piloto 2'}</span>
                  <span className="text-amber-300">{sector2}</span>
                </div>
              </>
            )}
          </div>

          {/* Controles Superiores Derechos */}
          <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center gap-2">
            <div className="flex bg-[#080d1a]/92 border border-outline-variant/45">
              <button
                type="button"
                onClick={() => setPracticeViewMode('3d')}
                className={`px-3 py-2 font-label-caps text-[10px] cursor-pointer ${
                  practiceViewMode === '3d'
                    ? 'bg-primary-fixed-dim text-on-primary'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                3D SATÉLITE
              </button>
              <button
                type="button"
                onClick={() => setPracticeViewMode('2d')}
                className={`px-3 py-2 font-label-caps text-[10px] cursor-pointer ${
                  practiceViewMode === '2d'
                    ? 'bg-primary-fixed-dim text-on-primary'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                MAPA 2D
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPracticeFast((f) => !f)}
              className="px-3.5 py-2 bg-[#080d1a]/92 border border-outline-variant/45 font-label-caps text-[10px] text-white hover:border-primary-fixed-dim cursor-pointer"
            >
              VELOCIDAD: {practiceFast ? '4X' : '1X'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPracticeLapRunning(false);
                setShowSetupUI(true);
              }}
              className="px-3.5 py-2 bg-[#080d1a]/92 border border-red-500/50 font-label-caps text-[10px] text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              VOLVER A BOXES
            </button>
          </div>

          {/* Strip Inferior de Telemetría Física (cero spoilers de idealSetup) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-4xl bg-[#080d1a]/94 border border-outline-variant/50 px-4 py-3 grid grid-cols-3 sm:grid-cols-7 gap-3 text-center font-data-mono">
            <div>
              <span className="text-[9px] text-on-surface-variant block">VELOCIDAD</span>
              <span className="text-sm sm:text-base text-primary-fixed-dim font-bold tabular-nums">
                {speedKmh} km/h
              </span>
            </div>
            <div>
              <span className="text-[9px] text-on-surface-variant block">MARCHA</span>
              <span className="text-sm sm:text-base text-white font-bold tabular-nums">
                M{gear}
              </span>
            </div>
            <div>
              <span className="text-[9px] text-on-surface-variant block">MOTOR RPM</span>
              <span className="text-sm sm:text-base text-cyan-300 font-bold tabular-nums">
                {rpm}
              </span>
            </div>
            <div>
              <span className="text-[9px] text-on-surface-variant block">AERO</span>
              <span className="text-xs sm:text-sm text-white tabular-nums">{setupDraft.aero}%</span>
            </div>
            <div>
              <span className="text-[9px] text-on-surface-variant block">PRESIÓN</span>
              <span className="text-xs sm:text-sm text-white tabular-nums">
                {setupDraft.tyrePressure.toFixed(1)} PSI
              </span>
            </div>
            <div>
              <span className="text-[9px] text-on-surface-variant block">SUSPENSIÓN</span>
              <span className="text-xs sm:text-sm text-white tabular-nums">
                {setupDraft.suspension}%
              </span>
            </div>
            <div className="col-span-3 sm:col-span-1">
              <span className="text-[9px] text-on-surface-variant block">CAJA</span>
              <span className="text-xs sm:text-sm text-white tabular-nums">
                {setupDraft.gearRatio}%
              </span>
            </div>
          </div>
        </div>
      );
    }

    // 4. INFORME DE TELEMETRÍA TRAS COMPLETAR LA VUELTA DE PRÁCTICA + TABLA DE 20 PILOTOS
    if (lastPracticeReport && !showSetupUI) {
      const compMeta = TYRE_COMPOUND_META[lastPracticeReport.compound ?? 'M'];
      return (
        <div className="min-h-screen w-full bg-[#06080f] flex items-center justify-center p-4 sm:p-8">
          <div className="glass-panel p-6 sm:p-8 border border-primary-fixed-dim/55 max-w-6xl w-full space-y-5 shadow-[0_0_40px_rgba(0,220,227,0.16)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                    TELEMETRÍA DE PISTA ·{' '}
                    {isGTDiv1 ? 'PRÁCTICA ÚNICA' : lastPracticeReport.phase.toUpperCase()}
                    {lastPracticeReport.testedDriverLabel
                      ? ` · ${lastPracticeReport.testedDriverLabel.toUpperCase()}`
                      : ''}
                  </span>
                  <span
                    className="px-2 py-0.5 font-data-mono text-[10px] font-bold"
                    style={{ backgroundColor: compMeta.color, color: compMeta.textColor }}
                  >
                    {lastPracticeReport.compound} · {compMeta.label}
                  </span>
                </div>
                <h2 className="font-display-lg text-2xl sm:text-3xl text-white mt-0.5">
                  Resultado del Reglaje y Tiempos de Parrilla
                </h2>
              </div>
              <div
                className={`px-4 py-2 border font-data-mono text-sm font-bold ${
                  lastPracticeReport.label === 'ÓPTIMO'
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                    : lastPracticeReport.label === 'CERCA'
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300'
                      : lastPracticeReport.label === 'LEJOS'
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                        : 'border-red-500/60 bg-red-500/15 text-red-300'
                }`}
              >
                {lastPracticeReport.score}% · {lastPracticeReport.label}
              </div>
            </div>

            {(lastPracticeReport.simulatorXpGainPct || lastPracticeReport.driverXpGainPct) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#090d18] border border-primary-fixed-dim/35 p-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-data-mono tabular-nums">
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      XP SIMULADOR (NVL {story.simulatorLevel}/5)
                    </span>
                    <span className="text-emerald-300 font-bold">
                      +{lastPracticeReport.simulatorXpGainPct ?? 0}% ·{' '}
                      {story.simulatorLevel >= 5
                        ? 'MÁX'
                        : `${story.simulatorXpPct ?? 0}%`}
                    </span>
                  </div>
                  <div className="h-1.5 bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-primary-fixed-dim transition-all"
                      style={{
                        width: `${story.simulatorLevel >= 5 ? 100 : story.simulatorXpPct ?? 0}%`,
                      }}
                    />
                  </div>
                  {lastPracticeReport.simulatorLeveledUp && (
                    <p className="text-[11px] font-data-mono text-emerald-300">
                      ¡Simulador mejorado a Nivel {story.simulatorLevel}!
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-data-mono tabular-nums">
                    <span className="font-label-caps text-[10px] text-amber-300">
                      XP POTENCIAL EN PISTA
                    </span>
                    <span className="text-amber-300 font-bold">
                      +{lastPracticeReport.driverXpGainPct ?? 0}%
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Piloto{isSinglePracticeDriver ? '' : 's'}:{' '}
                    <strong className="text-white">
                      {lastPracticeReport.testedDriverLabel ?? 'Titulares'}
                    </strong>
                    {lastPracticeReport.potentialLeveledNames &&
                    lastPracticeReport.potentialLeveledNames.length > 0 ? (
                      <span className="text-emerald-300 font-semibold ml-1.5">
                        (¡+1 POT para {lastPracticeReport.potentialLeveledNames.join(' y ')}!)
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 space-y-3">
                <p className="text-sm text-on-surface-variant bg-[#090d18] border border-outline-variant/30 p-3.5">
                  {lastPracticeReport.engineerNote}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {lastPracticeReport.params.map((p) => {
                    const badgeCls =
                      p.status === 'ÓPTIMO'
                        ? 'text-emerald-300 border-emerald-400/50 bg-emerald-500/10'
                        : p.status === 'CERCA'
                          ? 'text-cyan-300 border-cyan-400/50 bg-cyan-500/10'
                          : p.status === 'LEJOS'
                            ? 'text-amber-300 border-amber-400/50 bg-amber-500/10'
                            : 'text-red-300 border-red-500/50 bg-red-500/10';
                    return (
                      <div
                        key={p.key}
                        className="p-3.5 bg-surface-container-lowest border border-outline-variant/35 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label-caps text-[10px] text-white">
                            {p.label} ({p.testedValue})
                          </span>
                          <span className={`px-2 py-0.5 border font-data-mono text-[10px] ${badgeCls}`}>
                            {p.status}
                          </span>
                        </div>
                        <p className="text-xs text-on-surface-variant">{p.hint}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {lastPracticeReport.timesheet && lastPracticeReport.timesheet.length > 0 && (
                <div className="lg:col-span-6 bg-[#090d18] border border-outline-variant/40 overflow-hidden">
                  <div className="bg-[#12192b] px-4 py-2.5 border-b border-outline-variant/35 flex items-center justify-between">
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      TABLA DE TIEMPOS {lastPracticeReport.phase.toUpperCase()} (
                      {lastPracticeReport.timesheet.length} COCHES)
                    </span>
                    <span className="font-data-mono text-[10px] text-on-surface-variant">
                      {circuit.name}
                    </span>
                  </div>
                  <div className="max-h-[340px] overflow-y-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#0b101d] z-10">
                        <tr className="border-b border-outline-variant/30 font-label-caps text-[9px] text-on-surface-variant">
                          <th className="py-2 px-3">Pos</th>
                          <th className="py-2 px-3">Piloto</th>
                          <th className="py-2 px-3 text-center">Neu</th>
                          <th className="py-2 px-3 text-right">Tiempo</th>
                          <th className="py-2 px-3 text-right">Dif</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] tabular-nums">
                        {lastPracticeReport.timesheet.map((row) => {
                          const cm = TYRE_COMPOUND_META[row.compound];
                          return (
                            <tr
                              key={`${row.position}-${row.id}`}
                              className={
                                row.isPlayer
                                  ? 'bg-primary-fixed-dim/14 font-bold'
                                  : 'hover:bg-white/[0.03]'
                              }
                            >
                              <td className="py-1.5 px-3 font-data-mono text-primary-fixed-dim">
                                {row.position}º
                              </td>
                              <td className="py-1.5 px-3 text-white truncate max-w-[170px]">
                                <div className="flex items-center gap-2">
                                  <span
                                    className="w-1 h-3.5 shrink-0"
                                    style={{ backgroundColor: row.teamColor }}
                                  />
                                  <span className="truncate">{row.name}</span>
                                </div>
                              </td>
                              <td className="py-1.5 px-3 text-center">
                                <span
                                  className="inline-flex w-4 h-4 rounded-full items-center justify-center font-data-mono text-[9px] font-bold"
                                  style={{ backgroundColor: cm.color, color: cm.textColor }}
                                >
                                  {row.compound}
                                </span>
                              </td>
                              <td className="py-1.5 px-3 text-right font-data-mono text-white">
                                {formatLapTimeSec(row.lapTimeSec)}
                              </td>
                              <td className="py-1.5 px-3 text-right font-data-mono text-on-surface-variant">
                                {row.position === 1 ? 'LÍDER' : `+${row.gapSec.toFixed(3)}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-between items-center gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setLastPracticeReport(null)}
                className="px-5 py-3 border border-outline-variant/45 font-label-caps text-[10px] text-on-surface-variant hover:text-white cursor-pointer"
              >
                VOLVER AL PADDOCK (TABLET)
              </button>
              <div className="flex flex-wrap gap-3">
                {(phase === 'p2' || phase === 'p3') && (
                  <button
                    type="button"
                    onClick={() => {
                      setLastPracticeReport(null);
                      if (isGTDiv1) setSetupDraft({ ...circuit.idealSetup });
                      setPracticeScope('both');
                      setPracticeCompound(isGTDiv1 ? 'H' : null);
                      setShowSetupUI(true);
                    }}
                    className="px-6 py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-wider hover:brightness-110 cursor-pointer"
                  >
                    CONTINUAR A {phase === 'p2' ? 'PRÁCTICA 2' : 'PRÁCTICA 3'}
                  </button>
                )}
                {phase === 'qualy' && (
                  <button
                    type="button"
                    onClick={handleRequestStartQualy}
                    className="px-6 py-3 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-wider hover:brightness-110 cursor-pointer"
                  >
                    SALIR A CLASIFICACIÓN (3:00)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 5. QUALY REAL DE 3 MINUTOS EN PANTALLA COMPLETA (INTERFAZ ESTILO CARRERA + SELECTOR DE NEUMÁTICOS)
    if (qualyRunning || qualyResultOpen) {
      const qualyMinutes = Math.floor(qualyTimer / 60);
      const qualySeconds = qualyTimer % 60;
      const qualyClockStr = `${String(qualyMinutes).padStart(2, '0')}:${String(qualySeconds).padStart(2, '0')}`;

      const poleBest = qualyCarsState.find((c) => c.bestLapSec !== null)?.bestLapSec ?? null;
      const p1Qualy = qualyCarsState.find((c) => c.driverIndex === 1) ?? qualyCarsState[0];
      const p2Qualy = isSharedCar
        ? undefined
        : qualyCarsState.find((c) => c.driverIndex === 2) ??
          qualyCarsState.find((c) => c.id !== p1Qualy?.id);
      const gtActiveSlot: 1 | 2 | 3 = p1Qualy?.activeSlot ?? 1;
      const maxCrewSlots = isResistencia ? 3 : 2;
      const gtOtherSlot = ((gtActiveSlot % maxCrewSlots) + 1) as 1 | 2 | 3;
      const getSlotDriver = (slot: 1 | 2 | 3) =>
        slot === 3 ? p3Driver : slot === 2 ? p2Driver : p1Driver;
      const getSlotSurname = (slot: 1 | 2 | 3) =>
        slot === 3 ? p3Surname : slot === 2 ? p2Surname : p1Surname;
      const gtActiveDrv = getSlotDriver(gtActiveSlot);
      const gtOtherSurname = getSlotSurname(gtOtherSlot);
      const weekendStock = story.weekend.tyreStock;

      const qualyCars3D: RaceCar3DInput[] = qualyCarsState.map((c) => ({
        id: c.id,
        driverIndex: c.driverIndex,
        shortName: c.shortName,
        position: c.position,
        teamColor: c.teamColor,
        secondaryColor: c.secondaryColor,
        accentColor: c.accentColor,
        number: c.number,
        progress: c.progress,
        lateralOffset: c.lateralOffset,
        inPit: c.inPit,
        pitPhase: c.pitPhase,
        pitProgress: c.pitProgress,
        pitBoxT: c.pitBoxT,
        drsActive: !c.inPit && c.lapsCompleted >= 1,
        tyreCompound: c.compound,
        tyreWear: Math.round(c.tyreWear),
        vehicleDiscipline: c.vehicleDiscipline,
        vehicleTierIndex: c.vehicleTierIndex,
        carClass: c.carClass,
        gapText: c.inPit
          ? c.pitPhase === 'exiting'
            ? 'SALIENDO'
            : 'EN BOX'
          : c.bestLapSec
            ? formatLapTimeSec(c.bestLapSec)
            : 'VUELTA',
      }));

      const qualyCars2D = qualyCarsState.map((c) => ({
        id: `q2d-${c.id}`,
        progress: c.progress,
        lateralOffset: c.lateralOffset,
        pitProgress: c.inPit ? c.pitProgress : undefined,
        inPit: c.inPit,
        color:
          c.driverIndex === 1 ? '#00f7ff' : c.driverIndex === 2 ? '#facc15' : c.teamColor,
        radius: c.driverIndex ? 6.5 : 4.2,
        glow: Boolean(c.driverIndex),
        label: c.driverIndex ? `P${c.position} · ${c.shortName}` : undefined,
      }));

      const renderQualyCompoundSelector = (qc: QualyCarState, slot: 1 | 2) => {
        const otherCar = slot === 1 ? p2Qualy : p1Qualy;
        const isWaitingUncharged =
          qc.inPit && qc.pitPhase === 'stopped' && !qc.tyreChargedForStint;
        const otherWaitingSameUncharged =
          isWaitingUncharged &&
          Boolean(
            otherCar &&
              otherCar.inPit &&
              otherCar.pitPhase === 'stopped' &&
              !otherCar.tyreChargedForStint
          );

        return (
          <div className="flex border border-outline-variant/40 bg-[#090d18]">
            {ALL_COMPOUNDS.map((cmp) => {
              const cm = TYRE_COMPOUND_META[cmp];
              const lockedInDiv1 = isGTDiv1 && cmp !== 'H' && cmp !== 'W';
              const rawStock = weekendStock ? weekendStock[cmp] ?? 0 : null;
              const reservedByMate =
                otherWaitingSameUncharged && otherCar?.nextCompound === cmp ? 1 : 0;
              const effectiveStock = rawStock !== null ? Math.max(0, rawStock - reservedByMate) : null;
              const outOfStock = effectiveStock !== null && effectiveStock <= 0;
              const disabled = lockedInDiv1 || outOfStock;
              const active = qc.nextCompound === cmp;
              return (
                <button
                  key={cmp}
                  type="button"
                  disabled={disabled || qualyReturningToPits}
                  title={
                    lockedInDiv1
                      ? 'Bloqueado en División 1'
                      : outOfStock
                        ? `${cm.label} sin stock`
                        : `${cm.label}${rawStock !== null ? ` (Stock: ${rawStock})` : ''}`
                  }
                  onClick={() => selectQualyCarCompound(slot, cmp)}
                  className={`relative w-8 h-9 sm:w-7 sm:h-8 font-data-mono text-[10px] font-bold flex flex-col items-center justify-center leading-none ${
                    disabled || qualyReturningToPits
                      ? 'opacity-25 cursor-not-allowed text-slate-600'
                      : active
                        ? 'text-white ring-1 ring-inset ring-white/80 cursor-pointer'
                        : 'text-on-surface-variant opacity-75 hover:opacity-100 cursor-pointer'
                  }`}
                  style={{
                    backgroundColor: !disabled && active ? cm.color : 'transparent',
                    color: !disabled && active ? cm.textColor : undefined,
                  }}
                >
                  <span>{cmp}</span>
                  {rawStock !== null && (
                    <span className="text-[7px] font-bold opacity-90 leading-none mt-0.5 tabular-nums">
                      {rawStock}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      };

      const renderQualyDriverCard = (qc: QualyCarState, slot: 1 | 2) => {
        const comp = TYRE_COMPOUND_META[qc.compound];
        const isFocused =
          (qualyCamMode === 'satelite' && qualyFocusDriver === slot) ||
          (slot === 1 && qualyCamMode === 'seguir') ||
          (slot === 2 && qualyCamMode === 'seguir2');
        const stockForNext = weekendStock ? weekendStock[qc.nextCompound] ?? 0 : null;
        const canExitFromStock =
          !qc.inPit ||
          qc.pitPhase !== 'stopped' ||
          qc.tyreChargedForStint ||
          stockForNext === null ||
          stockForNext > 0 ||
          Boolean(
            weekendStock &&
              ALL_COMPOUNDS.some((c) => (!isGTDiv1 || c === 'H' || c === 'W') && (weekendStock[c] ?? 0) > 0)
          );

        return (
          <div
            key={qc.id}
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
                setQualyFocusDriver(slot);
                if (qualyCamMode !== 'satelite' && qualyCamMode !== 'libre') {
                  setQualyCamMode(slot === 1 ? 'seguir' : 'seguir2');
                }
              }}
              className="w-full flex items-center gap-2.5 text-left cursor-pointer group min-h-[44px]"
            >
              <PersonPortrait
                seedKey={qc.fullName}
                role="driver"
                teamColor={slot === 1 ? story.livery.primaryColor : '#facc15'}
                size={42}
                className="w-10 h-10 border border-outline-variant/60 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-headline-md text-lg text-white tabular-nums">
                    {qc.position}º
                  </span>
                  <span
                    className={`font-label-caps text-[9px] ${
                      qc.inPit
                        ? qc.pitPhase === 'exiting'
                          ? 'text-cyan-300'
                          : 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {qc.inPit
                      ? qc.pitPhase === 'stopped'
                        ? 'EN BOX'
                        : qc.pitPhase === 'exiting'
                          ? 'SALIENDO'
                          : 'ENTRANDO'
                      : qc.lapsCompleted >= 1
                        ? `VUELTA ${qc.lapsCompleted}`
                        : 'OUTLAP'}
                  </span>
                </div>
                <p className="font-headline-md text-xs text-primary truncate group-hover:text-primary-fixed-dim">
                  {qc.shortName} · #{qc.number}
                </p>
              </div>
            </button>

            <div className="flex items-center justify-between bg-[#090d18] border border-outline-variant/30 px-2.5 py-1.5">
              <div className="flex items-center gap-2">
                <span
                  className="w-6 h-6 rounded-full font-data-mono text-xs font-extrabold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: comp.color, color: comp.textColor }}
                >
                  {qc.compound}
                </span>
                <div>
                  <span className="font-data-mono text-sm font-bold text-white block tabular-nums">
                    {Math.round(qc.tyreWear)}%
                  </span>
                  <span className="font-label-caps text-[8px] text-on-surface-variant">
                    {comp.label}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className="font-data-mono text-xs text-primary-fixed-dim font-bold block tabular-nums">
                  {qc.bestLapSec ? formatLapTimeSec(qc.bestLapSec) : 'SIN CRONO'}
                </span>
                <span className="font-label-caps text-[8px] text-on-surface-variant">
                  MEJOR VUELTA
                </span>
              </div>
            </div>

            {isSharedCar && (
              <div className="space-y-1.5 bg-[#090d18] border border-outline-variant/30 px-2.5 py-1.5 text-[10px]">
                <div className="flex items-center justify-between">
                  <span className="font-label-caps text-on-surface-variant">
                    VOLANTE: <strong className="text-white">{gtActiveDrv?.name ?? qc.fullName}</strong>
                  </span>
                  <span className="font-data-mono text-amber-300">RIT {gtActiveDrv?.pace ?? 72}</span>
                </div>
                <div
                  className={`grid ${isResistencia ? 'grid-cols-3' : 'grid-cols-2'} gap-1`}
                >
                  {(isResistencia ? ([1, 2, 3] as const) : ([1, 2] as const)).map((s) => {
                    const d = getSlotDriver(s);
                    const isCur = gtActiveSlot === s;
                    const isNext = qc.pitPendingSwapSlot === s;
                    const stoppedInBox = qc.inPit && qc.pitPhase === 'stopped';
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={
                          (isCur && !stoppedInBox) || !qualyRunning || qualyReturningToPits
                        }
                        onClick={() => {
                          if (stoppedInBox) {
                            selectQualyBoxDriver(slot, s);
                          } else {
                            requestQualyPitStop(slot, s);
                          }
                        }}
                        className={`py-1 px-1 border font-data-mono text-[9px] truncate ${
                          isCur
                            ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim font-bold'
                            : isNext
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 font-bold'
                              : 'border-white/10 text-on-surface-variant hover:border-white/40 cursor-pointer'
                        }`}
                      >
                        {s}. {getSlotSurname(s)} {d ? `(${d.pace})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {renderQualyCompoundSelector(qc, slot)}

              <button
                type="button"
                disabled={
                  !qualyRunning ||
                  qualyReturningToPits ||
                  (qc.inPit && qc.pitPhase !== 'stopped') ||
                  !canExitFromStock
                }
                onClick={() =>
                  requestQualyPitStop(
                    slot,
                    isSharedCar && !(qc.inPit && qc.pitPhase === 'stopped')
                      ? gtOtherSlot
                      : undefined
                  )
                }
                className={`flex-1 h-9 sm:h-8 font-headline-md text-[10px] tracking-wider cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                  qc.inPit
                    ? qc.pitPhase === 'stopped'
                      ? 'bg-primary-fixed-dim text-on-primary'
                      : 'bg-amber-500 text-slate-950'
                    : qc.pitRequested
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#94b828] hover:bg-[#a6ce2e] text-slate-950'
                }`}
              >
                {qualyReturningToPits
                  ? qc.inPit && qc.pitPhase === 'stopped'
                    ? 'EN GARAGE ✓'
                    : 'A BOXES...'
                  : qc.inPit
                    ? qc.pitPhase === 'stopped'
                      ? isSharedCar
                        ? `SALIR (${getSlotSurname(gtActiveSlot)})`
                        : !canExitFromStock
                          ? 'SIN STOCK'
                          : 'SOLTAR'
                      : qc.pitPhase === 'exiting'
                        ? 'SALIENDO...'
                        : 'EN BOX...'
                    : qc.pitRequested
                      ? 'BOXES LISTO ✓'
                      : isSharedCar
                        ? `BOX → ${gtOtherSurname}`
                        : 'BOXES'}
              </button>
            </div>
          </div>
        );
      };

      return (
        <div className="relative w-full min-h-screen md:h-screen bg-[#070913] overflow-x-hidden md:overflow-hidden flex flex-col md:block">
          <div className="w-full h-[38vh] min-h-[220px] md:h-full relative shrink-0">
            {trackViewMode === '3d' ? (
              <Suspense fallback={<div className="w-full h-full bg-[#070913]" />}>
                <RaceTrack3D
                  circuit={circuit}
                  discipline={story.discipline}
                  seriesTierIndex={story.seriesTierIndex}
                  isWideTrack={isWideWeekendTrack}
                  playerLivery={story.livery}
                  playerTeamName={story.teamName}
                  playerProgress={p1Qualy?.progress ?? 0.04}
                  rivalProgress={p2Qualy?.progress ?? 0.08}
                  camModeOverride={qualyCamMode}
                  onCamModeChange={handleQualyCamModeChange}
                  focusDriver={qualyFocusDriver}
                  onFocusDriverChange={setQualyFocusDriver}
                  hideCameraDock
                  hideTopBadge
                  raceCars={qualyCars3D}
                  className="w-full h-full border-0"
                />
              </Suspense>
            ) : (
              <div className="w-full h-full bg-[#090d17] flex items-center justify-center p-4 lg:px-[280px]">
                <CircuitTrack2D
                  circuit={circuit}
                  showDetails
                  className="w-full max-w-4xl h-auto"
                  cars={qualyCars2D}
                />
              </div>
            )}
          </div>

          {qualyReturningToPits && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-[#0a0f1d]/95 border border-amber-400/70 px-3.5 py-1.5 shadow-xl flex items-center gap-2 whitespace-nowrap">
              <span className="material-symbols-outlined text-sm text-amber-300">flag</span>
              <span className="font-headline-md text-[10px] sm:text-xs tracking-wider text-white">
                BANDERA A CUADROS · REGRESANDO A BOXES (
                {qualyCarsState.filter((c) => c.inPit && c.pitPhase === 'stopped').length}/
                {qualyCarsState.length})
              </span>
            </div>
          )}

          {/* Torre de Tiempos en vivo estilo Carrera */}
          {qualyShowTower && (
            <aside className="absolute top-3 left-3 z-20 w-[238px] sm:w-[252px] bg-[#0e1320]/92 border border-outline-variant/45 shadow-2xl hidden md:flex flex-col max-h-[calc(100%-82px)]">
              <div className="grid grid-cols-2 border-b border-outline-variant/40 text-center bg-[#141b2d]">
                <div className="py-2 px-2 border-r border-outline-variant/30">
                  <span className="font-headline-md text-[11px] text-white block">
                    CLASIFICACIÓN
                  </span>
                  <span className="font-data-mono text-[10px] text-primary-fixed-dim tabular-nums">
                    {qualyRunning ? (qualyReturningToPits ? 'A BOXES' : qualyClockStr) : 'FIN'}
                  </span>
                </div>
                <div className="py-2 px-2">
                  <span className="font-headline-md text-[11px] text-white block">EN PISTA</span>
                  <span className="font-data-mono text-[10px] text-on-surface-variant tabular-nums">
                    {qualyCarsState.filter((c) => !c.inPit).length}/{qualyCarsState.length}
                  </span>
                </div>
              </div>

              <div className="overflow-y-auto custom-scrollbar divide-y divide-white/[0.05]">
                {qualyCarsState.map((c) => {
                  const isPlayer = Boolean(c.driverIndex);
                  const comp = TYRE_COMPOUND_META[c.compound];
                  const gap =
                    c.bestLapSec !== null && poleBest !== null
                      ? c.bestLapSec - poleBest
                      : null;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        if (c.driverIndex) {
                          setQualyFocusDriver(c.driverIndex);
                          setQualyCamMode('satelite');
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
                        className={`flex-1 truncate font-medium flex items-center gap-1 ${
                          isPlayer ? 'text-white font-bold' : 'text-on-surface'
                        }`}
                      >
                        {c.carClass && (
                          <span
                            className={`text-[8px] font-data-mono font-bold px-0.5 ${
                              c.carClass === 'HYP' ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            {c.carClass}
                          </span>
                        )}
                        <span className="truncate">{c.shortName}</span>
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
                        className={`w-14 text-right font-data-mono text-[10px] shrink-0 ${
                          c.inPit
                            ? 'text-amber-400 font-bold'
                            : c.bestLapSec
                              ? c.position === 1
                                ? 'text-primary-fixed-dim'
                                : 'text-white/90'
                              : 'text-emerald-300'
                        }`}
                      >
                        {c.inPit
                          ? c.pitPhase === 'exiting'
                            ? 'OUT'
                            : 'BOX'
                          : c.bestLapSec
                            ? c.position === 1
                              ? formatLapTimeSec(c.bestLapSec)
                              : `+${(gap ?? 0).toFixed(2)}`
                            : 'PISTA'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Barra de control unificada (idéntica a Carrera: 3D/2D, Cámaras, Clima, Play/Pause, Reloj, 1X/2X/4X) */}
          <div className="relative md:absolute md:bottom-3 md:left-1/2 md:-translate-x-1/2 z-20 w-full md:w-auto md:max-w-[96vw] bg-[#101524]/95 border-y md:border border-outline-variant/50 px-2 py-1.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 shadow-2xl">
            <button
              type="button"
              onClick={() => setQualyShowTower((v) => !v)}
              className="hidden md:flex items-center justify-center w-8 h-8 border border-outline-variant/40 text-on-surface hover:text-primary-fixed-dim cursor-pointer"
              title="Mostrar u ocultar torre de tiempos"
            >
              <span className="material-symbols-outlined text-base">menu</span>
            </button>

            <button
              type="button"
              onClick={() => setQualyShowMobileTower((v) => !v)}
              className={`flex md:hidden items-center gap-1 px-2.5 h-9 border font-label-caps text-[9px] cursor-pointer ${
                qualyShowMobileTower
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
                onClick={() => setTrackViewMode('3d')}
                className={`px-2.5 h-9 sm:h-8 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
                  trackViewMode === '3d'
                    ? 'bg-primary-fixed-dim text-on-primary'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                3D
              </button>
              <button
                type="button"
                onClick={() => setTrackViewMode('2d')}
                className={`px-2.5 h-9 sm:h-8 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
                  trackViewMode === '2d'
                    ? 'bg-primary-fixed-dim text-on-primary'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                2D
              </button>
            </div>

            {trackViewMode === '3d' && (
              <div className="flex items-center gap-0.5 sm:gap-1 border border-outline-variant/35 bg-[#090d18] px-1 py-0.5 overflow-x-auto max-w-full">
                {(
                  [
                    { id: 'satelite', label: 'SAT' },
                    { id: 'seguir', label: isSharedCar ? 'COCHE' : 'P1' },
                    ...(!isSharedCar ? ([{ id: 'seguir2', label: 'P2' }] as const) : []),
                    { id: 'camara', label: 'CÁMARA' },
                  ] as const
                ).map((m) => {
                  const active =
                    qualyCamMode === m.id || (m.id === 'camara' && qualyCamMode === 'libre');
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleQualyCamModeChange(m.id)}
                      className={`px-2 h-8 sm:h-7 font-label-caps text-[9px] cursor-pointer whitespace-nowrap ${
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

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-[#090d18] border border-outline-variant/30 text-[10px] font-data-mono text-on-surface-variant whitespace-nowrap">
              <span className="material-symbols-outlined text-sm text-amber-300">wb_sunny</span>
              <span>Seco</span>
            </div>

            <div className="flex items-center gap-1 border border-outline-variant/40 bg-[#151c2f] px-1.5 py-0.5">
              <button
                type="button"
                disabled={!qualyRunning}
                onClick={() => setQualyPaused((p) => !p)}
                className="w-8 h-8 flex items-center justify-center bg-primary-fixed-dim/20 text-primary-fixed-dim hover:bg-primary-fixed-dim/30 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-base">
                  {qualyPaused ? 'play_arrow' : 'pause'}
                </span>
              </button>

              <span className="font-headline-md text-[11px] text-white px-1.5 whitespace-nowrap tabular-nums">
                {qualyRunning ? (qualyReturningToPits ? 'A BOXES' : qualyClockStr) : 'FIN'}
              </span>

              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setQualySpeed(spd)}
                  className={`px-2 h-8 sm:h-7 font-data-mono text-[10px] font-bold cursor-pointer ${
                    qualySpeed === spd
                      ? 'bg-secondary-container text-white'
                      : 'text-on-surface-variant hover:text-white'
                  }`}
                >
                  {spd}X
                </button>
              ))}
            </div>
          </div>

          {/* Torre de tiempos móvil desplegable */}
          {qualyShowMobileTower && (
            <div className="md:hidden bg-[#0c1120] border-b border-outline-variant/40 px-2.5 py-2">
              <div className="grid grid-cols-2 gap-1 max-h-44 overflow-y-auto custom-scrollbar">
                {qualyCarsState.map((c) => {
                  const isPlayer = Boolean(c.driverIndex);
                  const comp = TYRE_COMPOUND_META[c.compound];
                  const gap =
                    c.bestLapSec !== null && poleBest !== null
                      ? c.bestLapSec - poleBest
                      : null;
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
                        {c.inPit
                          ? 'BOX'
                          : c.bestLapSec
                            ? c.position === 1
                              ? formatLapTimeSec(c.bestLapSec)
                              : `+${(gap ?? 0).toFixed(1)}`
                            : 'PISTA'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Paneles laterales derechos estilo Carrera (con stock semanal y selector de compuestos) */}
          <aside
            className={`md:absolute md:top-3 md:right-3 z-20 w-full ${
              isSharedCar
                ? 'md:w-[292px] grid grid-cols-1 md:flex md:flex-col'
                : 'md:w-[268px] grid grid-cols-1 sm:grid-cols-2 md:flex md:flex-col'
            } gap-2.5 p-2.5 md:p-0`}
          >
            {weekendStock && (
              <div className="sm:col-span-2 md:col-span-1 bg-[#101524]/95 border border-primary-fixed-dim/45 px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="font-label-caps text-[8px] text-primary-fixed-dim">
                  STOCK FINDE
                </span>
                <div className="flex items-center gap-1.5 font-data-mono text-[10px]">
                  {ALL_COMPOUNDS.map((cmp) => (
                    <span
                      key={cmp}
                      className={`px-1.5 py-0.5 border border-white/10 ${
                        (weekendStock[cmp] ?? 0) === 0 ? 'opacity-40 text-red-300' : 'text-white'
                      }`}
                    >
                      {cmp}:{weekendStock[cmp] ?? 0}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {p1Qualy && renderQualyDriverCard(p1Qualy, 1)}
            {!isSharedCar && p2Qualy && renderQualyDriverCard(p2Qualy, 2)}
          </aside>

          {/* Parrilla de Salida estilo Broadcast TV al concluir los 3 minutos */}
          {qualyResultOpen && phase === 'qualy_done' && (
            <div className="fixed md:absolute inset-0 z-30 bg-[#050812]/90 overflow-y-auto p-3 sm:p-6 flex items-start sm:items-center justify-center">
              <div className="max-w-4xl w-full space-y-4 my-auto animate-broadcast-slide">
                <BroadcastGridBoard
                  title="PARRILLA DE SALIDA"
                  subtitle={`GP ${circuit.country.toUpperCase()} · ${
                    isGTDiv1
                      ? 'COMPUESTO DURO (H)'
                      : isMulticlassWeekend
                        ? 'MULTICLASE 40 COCHES (HYP + GT)'
                        : 'CLASIFICACIÓN OFICIAL'
                  }`}
                  mode="grid"
                  entries={qualyTimesheet.map((row) => ({
                    id: row.id,
                    position: row.position,
                    name: row.name,
                    teamName: row.teamName,
                    teamColor: row.teamColor,
                    isPlayer: row.isPlayer,
                    carClass: row.carClass,
                    metricPrimary:
                      row.position === 1
                        ? formatLapTimeSec(row.lapTimeSec)
                        : `+${row.gapSec.toFixed(3)}s`,
                    metricSecondary: row.position === 1 ? 'POLE' : row.compound,
                  }))}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-[#090e1a] border border-outline-variant/45 p-3">
                  <button
                    type="button"
                    onClick={() => setQualyResultOpen(false)}
                    className="py-3 border border-outline-variant/45 text-on-surface-variant hover:text-white font-label-caps text-[10px] cursor-pointer"
                  >
                    VOLVER AL PADDOCK
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQualyResultOpen(false);
                      saveAndExitStory();
                    }}
                    className="py-3 border border-primary-fixed-dim/50 text-primary-fixed-dim font-headline-md text-xs tracking-wider hover:bg-primary-fixed-dim/10 cursor-pointer"
                  >
                    GUARDAR Y SALIR
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQualyResultOpen(false);
                      setRaceFinishedInfo(null);
                      setWeekendPhase('race');
                    }}
                    className="py-3 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
                  >
                    IR A CARRERA (P{story.weekend.gridPosition})
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    // 6. TALLER DE CONFIGURACIÓN P1-P3 A PANTALLA COMPLETA (SIN CALENDARIO NI SPOILERS)
    return (
      <div className="relative min-h-screen w-full overflow-x-hidden p-4 sm:p-8 flex flex-col justify-center font-store text-slate-900">
        <img
          src={ASSETS.onlineCardBg}
          alt=""
          className="fixed inset-0 h-full w-full object-cover brightness-110 saturate-125 pointer-events-none select-none"
        />
        <div className="fixed inset-0 bg-gradient-to-b from-sky-100/55 via-white/35 to-amber-100/55 pointer-events-none" />
        <div className="relative z-10 max-w-6xl mx-auto w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white/88 backdrop-blur-md border border-white/95 rounded-2xl shadow-[0_10px_28px_rgba(14,116,144,0.14)] px-5 py-4">
            <div>
              <span className="font-label-caps text-[10px] font-bold text-sky-700">
                BOX DE PISTA · RONDA {story.weekend.roundIndex + 1} · {circuit.name.toUpperCase()}
              </span>
              <h2 className="font-display-lg text-2xl text-slate-900 mt-0.5">
                {isGTDiv1
                  ? 'Práctica Única · Reglaje Homologado'
                  : `Preparación de ${phase.toUpperCase()} de 3`}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowSetupUI(false)}
              className="px-4 py-2.5 rounded-xl bg-white/90 border border-slate-300 font-label-caps text-[10px] font-bold text-slate-700 hover:bg-sky-50 hover:border-sky-400 hover:text-sky-700 transition-colors cursor-pointer"
            >
              ← VOLVER AL PADDOCK (TABLET)
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white/88 backdrop-blur-md rounded-2xl p-6 border border-white/95 shadow-[0_12px_32px_rgba(14,116,144,0.12)] space-y-5">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <span className="font-label-caps text-[10px] font-bold text-sky-700">
                    {isGTDiv1
                      ? 'TALLER DE PISTA · PRÁCTICA ÚNICA'
                      : `TALLER DE PISTA · ${phase.toUpperCase()} DE 3`}
                  </span>
                  <h3 className="font-headline-md text-xl text-slate-900">
                    Configuración del Vehículo
                  </h3>
                </div>
                <div className="px-4 py-2 rounded-xl border border-sky-200 bg-sky-50/90 text-sky-800 font-data-mono text-xs font-semibold">
                  {latestSavedReport
                    ? `ÚLTIMO TEST (${latestSavedReport.phase.toUpperCase()}): ${latestSavedReport.score}% · ${latestSavedReport.label}`
                    : 'SIN TELEMETRÍA EN PISTA TODAVÍA'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/80 text-xs text-slate-700 leading-relaxed">
                <strong className="text-sky-700 font-label-caps text-[10px] font-bold mr-2">
                  BRIEFING DEL CIRCUITO:
                </strong>
                {circuit.characteristics}
              </div>

              <div className="rounded-xl bg-slate-900/95 p-4 border border-slate-700/60 shadow-inner">
                <svg viewBox="0 0 600 220" className="w-full h-auto">
                  <rect
                    x="130"
                    y="32"
                    width="54"
                    height={22 + (setupDraft.tyrePressure - 18.5) * 1.4}
                    rx="4"
                    fill="#1e293b"
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                  <rect
                    x="130"
                    y="162"
                    width="54"
                    height={22 + (setupDraft.tyrePressure - 18.5) * 1.4}
                    rx="4"
                    fill="#1e293b"
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                  <rect
                    x="420"
                    y="28"
                    width="60"
                    height={26 + (setupDraft.tyrePressure - 18.5) * 1.4}
                    rx="4"
                    fill="#1e293b"
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                  <rect
                    x="420"
                    y="162"
                    width="60"
                    height={26 + (setupDraft.tyrePressure - 18.5) * 1.4}
                    rx="4"
                    fill="#1e293b"
                    stroke="#38bdf8"
                    strokeWidth="2"
                  />
                  <line
                    x1="157"
                    y1="62"
                    x2="157"
                    y2="158"
                    stroke="#64748b"
                    strokeWidth={2 + setupDraft.suspension * 0.05}
                  />
                  <line
                    x1="450"
                    y1="62"
                    x2="450"
                    y2="158"
                    stroke="#64748b"
                    strokeWidth={2 + setupDraft.suspension * 0.05}
                  />
                  <rect
                    x="62"
                    y={50 - setupDraft.aero * 0.12}
                    width="24"
                    height={120 + setupDraft.aero * 0.24}
                    fill="#00dce3"
                    opacity="0.75"
                  />
                  <polygon
                    points="86,102 220,86 435,84 480,104 480,116 435,136 220,134 86,118"
                    fill="#1f1f29"
                    stroke="#00f7ff"
                    strokeWidth="2.5"
                  />
                  <rect
                    x="325"
                    y="102"
                    width={34 + setupDraft.gearRatio * 0.45}
                    height="16"
                    rx="2"
                    fill="#38bdf8"
                    opacity="0.45"
                  />
                  <rect
                    x="492"
                    y={62 - setupDraft.aero * 0.1}
                    width="22"
                    height={96 + setupDraft.aero * 0.2}
                    fill="#e00600"
                    opacity="0.85"
                  />
                </svg>
              </div>

              {latestSavedReport && (
                <div className="rounded-xl bg-slate-50/90 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label-caps text-[10px] font-bold text-sky-700">
                      REFERENCIA ÚLTIMA SALIDA ({latestSavedReport.phase.toUpperCase()})
                    </span>
                    <span className="font-data-mono text-xs font-bold text-slate-900">
                      {latestSavedReport.score}% · {latestSavedReport.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {latestSavedReport.params.map((p) => (
                      <div
                        key={p.key}
                        className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs space-y-1 shadow-xs"
                      >
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-900 font-semibold">
                            {p.label}: {p.testedValue}
                          </span>
                          <span
                            className={`font-data-mono text-[10px] font-bold ${
                              p.status === 'ÓPTIMO'
                                ? 'text-emerald-600'
                                : p.status === 'CERCA'
                                  ? 'text-sky-600'
                                  : p.status === 'LEJOS'
                                    ? 'text-amber-600'
                                    : 'text-rose-600'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">{p.hint}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white/88 backdrop-blur-md rounded-2xl p-6 border border-white/95 shadow-[0_12px_32px_rgba(14,116,144,0.12)] space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-headline-md text-lg text-slate-900">
                    Parámetros ({phase.toUpperCase()})
                  </h3>
                  {isGTDiv1 && (
                    <span className="px-2.5 py-1 rounded-md bg-amber-100 border border-amber-300 font-label-caps text-[9px] font-bold text-amber-800">
                      SETUP FIJO · DIV 1
                    </span>
                  )}
                </div>

                {isGTDiv1 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 leading-relaxed">
                    <strong>Reglamento Turismos (División 1):</strong> todos los vehículos compiten
                    con reglajes cerrados y homologados. Céntrate en el ritmo, la salud de tus dos
                    pilotos y las paradas para gasolina y relevo.
                  </div>
                )}

                <div className={`space-y-4 ${isGTDiv1 ? 'opacity-60 pointer-events-none' : ''}`}>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px] font-bold text-slate-700">CARGA AERODINÁMICA</span>
                      <span className="font-data-mono font-bold text-sky-700 tabular-nums">
                        {(isGTDiv1 ? circuit.idealSetup.aero : setupDraft.aero)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      disabled={isGTDiv1}
                      value={isGTDiv1 ? circuit.idealSetup.aero : setupDraft.aero}
                      onChange={(e) => setSetupDraft((s) => ({ ...s, aero: Number(e.target.value) }))}
                      className="w-full h-2 rounded-lg bg-slate-200 accent-sky-600 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px] font-bold text-slate-700">PRESIÓN NEUMÁTICOS</span>
                      <span className="font-data-mono font-bold text-sky-700 tabular-nums">
                        {(isGTDiv1 ? circuit.idealSetup.tyrePressure : setupDraft.tyrePressure).toFixed(1)} PSI
                      </span>
                    </div>
                    <input
                      type="range"
                      min={18.5}
                      max={24.5}
                      step={0.1}
                      disabled={isGTDiv1}
                      value={isGTDiv1 ? circuit.idealSetup.tyrePressure : setupDraft.tyrePressure}
                      onChange={(e) =>
                        setSetupDraft((s) => ({ ...s, tyrePressure: Number(e.target.value) }))
                      }
                      className="w-full h-2 rounded-lg bg-slate-200 accent-sky-600 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px] font-bold text-slate-700">SUSPENSIÓN</span>
                      <span className="font-data-mono font-bold text-sky-700 tabular-nums">
                        {(isGTDiv1 ? circuit.idealSetup.suspension : setupDraft.suspension)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      disabled={isGTDiv1}
                      value={isGTDiv1 ? circuit.idealSetup.suspension : setupDraft.suspension}
                      onChange={(e) =>
                        setSetupDraft((s) => ({ ...s, suspension: Number(e.target.value) }))
                      }
                      className="w-full h-2 rounded-lg bg-slate-200 accent-sky-600 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px] font-bold text-slate-700">RELACIÓN MARCHAS</span>
                      <span className="font-data-mono font-bold text-sky-700 tabular-nums">
                        {(isGTDiv1 ? circuit.idealSetup.gearRatio : setupDraft.gearRatio)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      disabled={isGTDiv1}
                      value={isGTDiv1 ? circuit.idealSetup.gearRatio : setupDraft.gearRatio}
                      onChange={(e) =>
                        setSetupDraft((s) => ({ ...s, gearRatio: Number(e.target.value) }))
                      }
                      className="w-full h-2 rounded-lg bg-slate-200 accent-sky-600 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-200">
                {isSinglePracticeDriver ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-label-caps text-[10px] font-bold text-sky-700">
                        PILOTO PARA ESTA PRÁCTICA
                      </span>
                      <span className="font-data-mono text-[10px] font-bold text-emerald-700">
                        +XP SIMULADOR Y POTENCIAL
                      </span>
                    </div>
                    <div
                      className={`grid grid-cols-1 ${
                        isResistencia ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                      } gap-2`}
                    >
                      {(isResistencia ? ([1, 2, 3] as const) : ([1, 2] as const)).map((slot) => {
                        const drv =
                          slot === 3 ? p3Driver : slot === 2 ? p2Driver : p1Driver;
                        if (!drv) return null;
                        const active = practiceDriverSlot === slot;
                        return (
                          <button
                            key={drv.id}
                            type="button"
                            onClick={() => setPracticeDriverSlot(slot)}
                            className={`p-2.5 min-h-[44px] rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                              active
                                ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-400/60 shadow-sm'
                                : 'border-slate-200 bg-white/90 hover:border-sky-300'
                            }`}
                          >
                            <PersonPortrait
                              seedKey={drv.name}
                              role="driver"
                              teamColor={
                                slot === 3
                                  ? '#10b981'
                                  : slot === 2
                                    ? '#f59e0b'
                                    : story.livery.primaryColor
                              }
                              size={36}
                              className="shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-bold text-slate-900 block truncate">
                                {drv.name}
                              </span>
                              <span className="font-data-mono text-[10px] text-slate-600 tabular-nums block">
                                NVL {drv.level} · POT {drv.potential} · XP {drv.practiceXpPct ?? 0}%
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-label-caps text-[10px] font-bold text-sky-700">
                        SALIDA DE PRÁCTICA EN PISTA
                      </span>
                      {story.weekend.tyreStock && (
                        <span className="font-data-mono text-[10px] font-bold text-amber-700">
                          CONSUMO: {practiceScope === 'both' ? '2 JUEGOS' : '1 JUEGO'}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'both', label: 'AMBOS', tag: story.weekend.tyreStock ? '2 JUEGOS' : 'P1 + P2' },
                          { id: 'p1', label: p1Surname, tag: story.weekend.tyreStock ? '1 JUEGO' : 'SOLO P1' },
                          { id: 'p2', label: p2Surname, tag: story.weekend.tyreStock ? '1 JUEGO' : 'SOLO P2' },
                        ] as const
                      ).map((opt) => {
                        const active = practiceScope === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPracticeScope(opt.id);
                              if (
                                opt.id === 'both' &&
                                practiceCompound &&
                                story.weekend.tyreStock &&
                                (story.weekend.tyreStock[practiceCompound] ?? 0) < 2
                              ) {
                                setPracticeCompound(null);
                              }
                            }}
                            className={`py-2 px-1.5 rounded-xl border text-center cursor-pointer transition-all ${
                              active
                                ? 'border-sky-500 bg-sky-600 text-white shadow-sm'
                                : 'border-slate-200 bg-white/90 text-slate-700 hover:border-sky-300'
                            }`}
                          >
                            <span className="font-label-caps text-[9px] font-bold block truncate">
                              {opt.label}
                            </span>
                            <span className="font-data-mono text-[9px] opacity-85 block">
                              {opt.tag}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-label-caps text-[10px] font-bold text-sky-700">
                      {isGTDiv1 ? 'NEUMÁTICO HOMOLOGADO (DIV 1)' : 'ELEGIR NEUMÁTICO DE PRÁCTICA'}
                    </span>
                    <span className="font-data-mono text-[10px] text-slate-600">
                      {practiceCompound
                        ? `${practiceCompound} · ${TYRE_COMPOUND_META[practiceCompound].label}`
                        : story.weekend.tyreStock
                          ? 'STOCK FIN DE SEMANA'
                          : 'SELECCIÓN OBLIGATORIA'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {ALL_COMPOUNDS.map((cmp) => {
                      const cm = TYRE_COMPOUND_META[cmp];
                      const lockedInDiv1 = isGTDiv1 && cmp !== 'H' && cmp !== 'W';
                      const neededSets = !isSinglePracticeDriver && practiceScope === 'both' ? 2 : 1;
                      const stockLeft = story.weekend.tyreStock
                        ? story.weekend.tyreStock[cmp] ?? 0
                        : null;
                      const lackStock = stockLeft !== null && stockLeft < neededSets;
                      const disabled = lockedInDiv1 || lackStock;
                      const selected = practiceCompound === cmp && !disabled;
                      return (
                        <button
                          key={cmp}
                          type="button"
                          disabled={disabled}
                          onClick={() => setPracticeCompound(cmp)}
                          title={
                            lockedInDiv1
                              ? 'Disponible a partir de GT4 (División 2)'
                              : lackStock
                                ? `Necesitas ${neededSets} juego(s) y quedan ${stockLeft}`
                                : cm.label
                          }
                          className={`py-2.5 px-2 min-h-[44px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                            disabled
                              ? 'border-slate-200 bg-slate-100 opacity-45 cursor-not-allowed'
                              : selected
                                ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-400/70 shadow-sm cursor-pointer'
                                : 'border-slate-200 bg-white/95 hover:border-sky-300 cursor-pointer'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full font-data-mono text-xs font-extrabold flex items-center justify-center shadow-xs"
                            style={{ backgroundColor: cm.color, color: cm.textColor }}
                          >
                            {cmp}
                          </span>
                          <span className="font-label-caps text-[9px] font-bold text-slate-800">
                            {lockedInDiv1 ? 'BLOQ.' : cm.label}
                          </span>
                          {stockLeft !== null && (
                            <span
                              className={`font-data-mono text-[9px] font-bold tabular-nums ${
                                lackStock ? 'text-rose-600' : 'text-sky-700'
                              }`}
                            >
                              {stockLeft} DISP.
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(() => {
                  const neededSets = !isSinglePracticeDriver && practiceScope === 'both' ? 2 : 1;
                  const chosenStock =
                    practiceCompound && story.weekend.tyreStock
                      ? story.weekend.tyreStock[practiceCompound] ?? 0
                      : null;
                  const canExit =
                    Boolean(practiceCompound) &&
                    !(isGTDiv1 && practiceCompound !== 'H' && practiceCompound !== 'W') &&
                    (chosenStock === null || chosenStock >= neededSets);

                  return (
                    <button
                      type="button"
                      disabled={!canExit}
                      onClick={() => {
                        if (!practiceCompound || !canExit) return;
                        if (isGTDiv1) setSetupDraft({ ...circuit.idealSetup });
                        practiceProgressRef.current = 0;
                        practiceCompletedRef.current = false;
                        setPracticeLapProgress(0);
                        setShowSetupUI(false);
                        setPracticeLapRunning(true);
                      }}
                      className="w-full py-3.5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_8px_20px_rgba(5,150,105,0.28)] font-headline-md text-xs font-bold tracking-widest transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {practiceCompound
                        ? isSinglePracticeDriver
                          ? `SALIR CON ${selectedPracticeSurname} (${TYRE_COMPOUND_META[practiceCompound].label})`
                          : practiceScope === 'both'
                            ? `SALIR A PISTA CON ${TYRE_COMPOUND_META[practiceCompound].label}`
                            : `SALIR CON ${practiceScope === 'p1' ? p1Surname : p2Surname} (${TYRE_COMPOUND_META[practiceCompound].label})`
                        : 'ELIGE UN NEUMÁTICO PARA SALIR'}
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const effectiveCalTab: CalendarSubTab = isSharedCar && calTab === 'drivers' ? 'teams' : calTab;
  const calendarTabs = (
    [
      { id: 'next_race', label: 'SIGUIENTE CARRERA' },
      { id: 'season', label: `CALENDARIO (${seasonCalendar.length})` },
      ...(!isSharedCar ? [{ id: 'drivers', label: 'CLASIF. PILOTOS' } as const] : []),
      { id: 'teams', label: 'ESCUDERÍAS' },
    ] as { id: CalendarSubTab; label: string }[]
  );

  const enduranceDurationSec = isResistencia
    ? getEnduranceRaceDurationSec(story.seriesTierIndex)
    : 0;
  const enduranceDurationLabel = `${Math.round(enduranceDurationSec / 60)} MIN (${formatCountdownSec(
    enduranceDurationSec
  )})`;

  // VISTA DENTRO DE LA TABLET (APP CALENDARIO)
  return (
    <div className="space-y-3.5 font-store text-slate-900">
      {/* Cabecera Liga / Temporada + Sub-vistas del Calendario */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white/85 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)]">
        <div>
          <span className="font-label-caps text-[10px] font-bold text-sky-700">
            TEMPORADA {story.seasonsCompleted + 1} · {discMeta.title} · {tierMeta.name.toUpperCase()}
          </span>
          <h2 className="font-display-lg text-xl sm:text-2xl text-slate-900 mt-0.5">
            Ronda {story.weekend.roundIndex + 1}/{seasonCalendar.length} · {circuit.name}
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100/90 rounded-xl p-1 border border-slate-200/80">
          {calendarTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCalTab(t.id)}
              className={`px-3 py-2 rounded-lg font-label-caps text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                effectiveCalTab === t.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUB-VISTA: TEMPORADA COMPLETA EN TABLA */}
      {effectiveCalTab === 'season' && (
        <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)] overflow-hidden">
          <div className="bg-gradient-to-r from-sky-600 to-cyan-500 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-white">
            <span className="font-headline-md text-sm font-bold tracking-wide">
              CALENDARIO OFICIAL · {tierMeta.name.toUpperCase()}
            </span>
            <span className="font-data-mono text-xs font-semibold bg-white/20 px-2.5 py-1 rounded-lg">
              PROGRESO: {story.weekend.roundIndex} / {seasonCalendar.length} CARRERAS DISPUTADAS
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 font-label-caps text-[10px] font-bold text-slate-500">
                  <th className="py-3 px-4">Ronda</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Sede / País</th>
                  <th className="py-3 px-4 text-right">
                    {isResistencia ? 'Duración' : 'Vueltas'}
                  </th>
                  <th className="py-3 px-4">Ganador</th>
                  <th className="py-3 px-4 text-right">
                    {isSharedCar ? 'Resultado' : 'Tus Pilotos'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {seasonCalendar.map((c, idx) => {
                  const historyEntry = story.roundHistory.find((h) => h.roundIndex === idx);
                  const isNext = idx === story.weekend.roundIndex;
                  return (
                    <tr
                      key={c.id}
                      className={`transition-colors ${
                        isNext ? 'bg-sky-50/95 font-semibold' : 'hover:bg-slate-50/75'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-data-mono font-bold text-sky-700">
                        R{idx + 1}
                      </td>
                      <td className="py-2.5 px-4 font-data-mono text-slate-600 whitespace-nowrap">
                        {CALENDAR_DATES[idx % CALENDAR_DATES.length]}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {c.country} · <span className="text-slate-600 font-normal">{c.name}</span>
                        {isNext && (
                          <span className="ml-2 px-2 py-0.5 rounded-md bg-emerald-600 text-white font-label-caps text-[9px] font-bold">
                            SIGUIENTE
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-data-mono text-slate-700">
                        {isResistencia
                          ? formatCountdownSec(enduranceDurationSec)
                          : getActualRaceLaps(c, story.discipline, story.seriesTierIndex)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">
                        {historyEntry ? `${historyEntry.winnerName} (${historyEntry.winnerTeam})` : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-data-mono font-bold text-sky-700">
                        {historyEntry
                          ? isSharedCar
                            ? `P${historyEntry.p1Pos}`
                            : `P${historyEntry.p1Pos} / P${historyEntry.p2Pos}`
                          : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VISTA: CLASIFICACIÓN DE PILOTOS (no aplica en GT/Resistencia de coche compartido) */}
      {!isSharedCar && effectiveCalTab === 'drivers' && (
        <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)] overflow-hidden">
          <div className="bg-gradient-to-r from-sky-600 to-indigo-600 px-5 py-3.5 flex items-center justify-between text-white">
            <span className="font-headline-md text-sm font-bold tracking-wide">
              MUNDIAL DE PILOTOS · {tierMeta.name.toUpperCase()}
            </span>
            <span className="font-data-mono text-xs font-semibold bg-white/20 px-2.5 py-1 rounded-lg">
              {story.driverStandings.length} PILOTOS
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 font-label-caps text-[10px] font-bold text-slate-500">
                  <th className="py-3 px-4">Pos</th>
                  <th className="py-3 px-4">Piloto</th>
                  <th className="py-3 px-4">Escudería</th>
                  <th className="py-3 px-4 text-right">Victorias</th>
                  <th className="py-3 px-4 text-right">Podios</th>
                  <th className="py-3 px-4 text-right">Puntos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 tabular-nums">
                {story.driverStandings.map((ds, idx) => (
                  <tr
                    key={`${ds.id}-${idx}`}
                    className={
                      ds.isPlayer ? 'bg-sky-50/95 font-bold' : 'hover:bg-slate-50/75'
                    }
                  >
                    <td className="py-2 px-3 sm:px-4 font-data-mono font-bold text-sky-700">{idx + 1}º</td>
                    <td className="py-2 px-3 sm:px-4 text-slate-900 flex items-center gap-2">
                      <span className="w-1.5 h-5 rounded-full shrink-0" style={{ backgroundColor: ds.teamColor }} />
                      <PersonPortrait
                        seedKey={ds.name}
                        role={ds.isPlayer ? 'driver' : 'rival'}
                        teamColor={ds.teamColor}
                        size={26}
                      />
                      <span className="truncate">{ds.name}</span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{ds.teamName}</td>
                    <td className="py-2.5 px-4 text-right font-data-mono text-slate-900">{ds.wins}</td>
                    <td className="py-2.5 px-4 text-right font-data-mono text-slate-600">
                      {ds.podiums}
                    </td>
                    <td className="py-2.5 px-4 text-right font-data-mono text-emerald-700 font-bold">
                      {ds.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VISTA: CLASIFICACIÓN DE ESCUDERÍAS */}
      {effectiveCalTab === 'teams' && (
        <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)] overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-600 to-teal-500 px-5 py-3.5 flex items-center justify-between text-white">
            <span className="font-headline-md text-sm font-bold tracking-wide">
              MUNDIAL DE ESCUDERÍAS · {tierMeta.name.toUpperCase()}
            </span>
            <span className="font-data-mono text-xs font-semibold bg-white/20 px-2.5 py-1 rounded-lg">
              {story.teamStandings.length} CONSTRUCTORES
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 font-label-caps text-[10px] font-bold text-slate-500">
                  <th className="py-3 px-4">Pos</th>
                  <th className="py-3 px-4">Escudería</th>
                  <th className="py-3 px-4 text-right">Victorias</th>
                  <th className="py-3 px-4 text-right">Puntos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 tabular-nums">
                {story.teamStandings.map((ts, idx) => (
                  <tr
                    key={ts.teamName}
                    className={
                      ts.isPlayer ? 'bg-emerald-50/90 font-bold' : 'hover:bg-slate-50/75'
                    }
                  >
                    <td className="py-3 px-4 font-data-mono font-bold text-emerald-700">{idx + 1}º</td>
                    <td className="py-3 px-4 text-slate-900 flex items-center gap-2.5">
                      <span className="w-2 h-4 rounded-sm shrink-0" style={{ backgroundColor: ts.teamColor }} />
                      <span>{ts.teamName}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-data-mono text-slate-900">{ts.wins}</td>
                    <td className="py-3 px-4 text-right font-data-mono text-emerald-700 font-bold">
                      {ts.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VISTA: SIGUIENTE CARRERA (Resumen + Botón de lanzamiento a Pantalla Completa) */}
      {effectiveCalTab === 'next_race' && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div
              className={`grid ${
                isGTDiv1 ? 'grid-cols-3' : 'grid-cols-5'
              } gap-1.5 sm:gap-2 text-center font-label-caps text-[8px] sm:text-[10px] flex-1`}
            >
              {(isGTDiv1
                ? [
                    { id: 'p1', label: 'PRÁCTICA', score: story.weekend.p1Score },
                    {
                      id: 'qualy',
                      label: 'QUALY (3:00)',
                      score: story.weekend.gridPosition ? `P${story.weekend.gridPosition}` : null,
                    },
                    { id: 'race', label: 'CARRERA', score: null },
                  ]
                : [
                    { id: 'p1', label: 'PRÁCT. 1', score: story.weekend.p1Score },
                    { id: 'p2', label: 'PRÁCT. 2', score: story.weekend.p2Score },
                    { id: 'p3', label: 'PRÁCT. 3', score: story.weekend.p3Score },
                    {
                      id: 'qualy',
                      label: 'QUALY (3:00)',
                      score: story.weekend.gridPosition ? `P${story.weekend.gridPosition}` : null,
                    },
                    { id: 'race', label: 'CARRERA', score: null },
                  ]
              ).map((step) => {
                const active =
                  phase === step.id || (step.id === 'qualy' && phase === 'qualy_done');
                return (
                  <div
                    key={step.id}
                    className={`p-2 sm:p-2.5 rounded-xl border backdrop-blur-md transition-colors ${
                      active
                        ? 'border-sky-500 bg-sky-600 text-white shadow-[0_6px_18px_rgba(2,132,199,0.28)]'
                        : 'border-white/90 bg-white/80 text-slate-600'
                    }`}
                  >
                    <span className="block truncate font-bold">{step.label}</span>
                    {step.score !== null && (
                      <span
                        className={`font-data-mono text-[11px] sm:text-xs font-bold mt-0.5 block ${
                          active ? 'text-white' : 'text-sky-700'
                        }`}
                      >
                        {typeof step.score === 'number' ? `${step.score}%` : step.score}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {practiceLabel && (
              <button
                type="button"
                onClick={() => {
                  setRaceFinishedInfo(null);
                  setLastPracticeReport(null);
                  if (isGTDiv1) setSetupDraft({ ...circuit.idealSetup });
                  setPracticeScope('both');
                  setPracticeCompound(isGTDiv1 ? 'H' : null);
                  setShowSetupUI(true);
                }}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white shadow-[0_8px_20px_rgba(2,132,199,0.3)] font-headline-md text-xs font-bold tracking-widest transition-all cursor-pointer shrink-0"
              >
                {practiceLabel}
              </button>
            )}

            {phase === 'qualy' && (
              <button
                type="button"
                onClick={handleRequestStartQualy}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_8px_20px_rgba(245,158,11,0.32)] font-headline-md text-xs font-bold tracking-widest transition-all cursor-pointer shrink-0"
              >
                EMPEZAR QUALY (3:00)
              </button>
            )}

            {phase === 'qualy_done' && (
              <button
                type="button"
                onClick={() => {
                  setRaceFinishedInfo(null);
                  setWeekendPhase('race');
                }}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_8px_20px_rgba(5,150,105,0.32)] font-headline-md text-xs font-bold tracking-widest transition-all cursor-pointer shrink-0"
              >
                EMPEZAR CARRERA (P{story.weekend.gridPosition})
              </button>
            )}
          </div>

          <div className="bg-white/85 backdrop-blur-md rounded-2xl p-4 border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.1)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-label-caps text-[10px] font-bold text-sky-700">
                  PRÓXIMO GRAN PREMIO · {circuit.country.toUpperCase()}
                </span>
                <h3 className="font-headline-md text-lg sm:text-xl text-slate-900 mt-0.5">
                  {circuit.name}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-data-mono">
                {isMulticlassWeekend && (
                  <span className="px-3 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-800 font-bold">
                    MULTICLASE 40 COCHES (HYP + GT)
                  </span>
                )}
                <span className="px-3 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 font-bold">
                  {isResistencia
                    ? `${Math.round(enduranceDurationSec / 60)} MIN · CRONOMETRADA`
                    : `${getActualRaceLaps(circuit, story.discipline, story.seriesTierIndex)} VUELTAS`}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-8 bg-slate-900/95 rounded-xl p-3 sm:p-4 border border-slate-700/50 flex flex-col justify-between gap-2.5 shadow-inner">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-caps text-[10px] font-bold text-sky-300">
                    {calendarViewMode === '3d' ? 'PANORÁMICA 3D DEL CIRCUITO' : 'TRAZADO 2D DEL CIRCUITO'}
                  </span>
                  <div className="flex rounded-lg overflow-hidden border border-white/20 bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setCalendarViewMode('2d')}
                      className={`px-3 py-1 font-label-caps text-[10px] font-bold cursor-pointer ${
                        calendarViewMode === '2d'
                          ? 'bg-sky-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      MAPA 2D
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarViewMode('3d')}
                      className={`px-3 py-1 font-label-caps text-[10px] font-bold cursor-pointer ${
                        calendarViewMode === '3d'
                          ? 'bg-sky-500 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      VISTA 3D
                    </button>
                  </div>
                </div>

                {calendarViewMode === '3d' ? (
                  <Suspense
                    fallback={
                      <div className="w-full h-[240px] sm:h-[265px] rounded-lg bg-[#070913] border border-white/10" />
                    }
                  >
                    <RaceTrack3D
                      circuit={circuit}
                      discipline={story.discipline}
                      seriesTierIndex={story.seriesTierIndex}
                      isWideTrack={isWideWeekendTrack}
                      playerLivery={story.livery}
                      playerTeamName={story.teamName}
                      playerProgress={0.02}
                      rivalProgress={0.14}
                      camModeOverride="panoramica"
                      hideCameraDock
                      hideTopBadge
                      className="w-full h-[240px] sm:h-[265px] rounded-lg overflow-hidden"
                    />
                  </Suspense>
                ) : (
                  <div className="flex items-center justify-center">
                    <CircuitTrack2D
                      circuit={circuit}
                      showDetails
                      className="w-full max-h-[265px] h-auto"
                    />
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 bg-white/92 rounded-xl p-4 border border-slate-200 flex flex-col justify-between gap-4 shadow-xs">
                <div className="space-y-3">
                  <div>
                    <span className="font-label-caps text-[10px] font-bold text-sky-700 block">
                      BRIEFING DEL CIRCUITO
                    </span>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed mt-1.5">
                      {circuit.characteristics}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 font-data-mono text-xs tabular-nums">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[9px] font-bold text-slate-500 block">
                        {isResistencia ? 'DURACIÓN' : 'DISTANCIA'}
                      </span>
                      <span className="text-slate-900 font-bold">
                        {isResistencia
                          ? enduranceDurationLabel
                          : `${getActualRaceLaps(circuit, story.discipline, story.seriesTierIndex)} Vueltas`}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200">
                      <span className="text-[9px] font-bold text-sky-700 block">PARRILLA</span>
                      <span className="text-sky-900 font-bold">
                        {story.weekend.gridPosition
                          ? isSharedCar
                            ? `P${story.weekend.gridPosition}${isMulticlassWeekend ? ' (CLASE)' : ''}`
                            : `P${story.weekend.gridPosition} / P${story.weekend.driver2GridPosition}`
                          : 'Por definir'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="font-label-caps text-[9px] font-bold text-slate-500 block">
                    PILOTOS TITULARES ({story.drivers.length})
                  </span>
                  {story.drivers.map((drv, dIdx) => (
                    <div
                      key={drv.id}
                      className="flex items-center justify-between gap-2 text-xs text-slate-900 font-semibold"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PersonPortrait
                          seedKey={drv.name}
                          role="driver"
                          teamColor={story.livery.primaryColor}
                          size={28}
                        />
                        <span className="truncate">{drv.name}</span>
                      </div>
                      <span
                        className={`font-data-mono font-bold tabular-nums shrink-0 ${
                          dIdx === 0
                            ? 'text-sky-700'
                            : dIdx === 1
                              ? 'text-amber-600'
                              : 'text-emerald-700'
                        }`}
                      >
                        RIT {drv.pace}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {qualyStartPickerOpen && story && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQualyStartPickerOpen(false);
          }}
        >
          <div className="w-full max-w-lg bg-white/95 backdrop-blur-xl border border-white shadow-2xl p-6 space-y-5 text-slate-900 font-store">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">
                  Clasificación · Coche compartido
                </span>
                <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">
                  ¿Con qué piloto quieres salir?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Elige el piloto titular que tomará primero el volante en los 3:00 de qualy. Podrás
                  relevar en boxes cuando quieras.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQualyStartPickerOpen(false)}
                className="text-slate-500 hover:text-slate-900 p-1 cursor-pointer"
                aria-label="Cerrar selector de piloto"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {story.drivers.map((drv, idx) => {
                const slotNum = (idx + 1) as 1 | 2 | 3;
                const active = qualyStartSlot === slotNum;
                return (
                  <button
                    key={drv.id}
                    type="button"
                    onClick={() => setQualyStartSlot(slotNum)}
                    className={`p-3 border flex items-center gap-3 text-left cursor-pointer transition-all ${
                      active
                        ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/50'
                        : 'bg-white border-slate-200 hover:border-amber-300'
                    }`}
                  >
                    <PersonPortrait
                      seedKey={drv.name}
                      role="driver"
                      teamColor={
                        slotNum === 3
                          ? '#10b981'
                          : slotNum === 2
                            ? '#f59e0b'
                            : story.livery.primaryColor
                      }
                      size={42}
                      className="shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-extrabold text-slate-900 block truncate">
                        Piloto {slotNum} · {drv.name}
                      </span>
                      <span className="text-xs text-slate-600 font-semibold tabular-nums">
                        Ritmo {drv.pace} · Ataque {drv.attack} · Defensa {drv.defense}
                      </span>
                    </div>
                    {active && (
                      <span className="material-symbols-outlined text-amber-600 text-xl shrink-0">
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setQualyStartPickerOpen(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => startQualySession(qualyStartSlot)}
                className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-base">flag</span>
                Salir a Qualy (3:00)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
