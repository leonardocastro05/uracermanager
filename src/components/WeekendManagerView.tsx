import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { raceAudioEngine } from '../audio/raceAudioEngine';
import {
  ALL_COMPOUNDS,
  DISCIPLINES_CONFIG,
  formatLapTimeSec,
  getActualRaceLaps,
  getSeasonCalendar,
  RIVAL_TEAMS_DATA,
  TYRE_COMPOUND_META,
} from '../data/gameData';
import {
  evaluateSetupProximity,
  isRosterComplete,
  RaceCompletionSummary,
  useGame,
} from '../context/GameContext';
import { CarSetup, PracticeSessionReport, SessionTimesheetRow, TyreCompoundId } from '../types';
import { CircuitTrack2D } from './CircuitTrack2D';
import { LiveRaceView } from './LiveRaceView';
import { PostRaceSummaryView } from './PostRaceSummaryView';
import type { RaceCar3DInput } from './RaceTrack3D';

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
  const [practiceCompound, setPracticeCompound] = useState<TyreCompoundId | null>(null);
  const [practiceLapRunning, setPracticeLapRunning] = useState(false);
  const [practiceLapProgress, setPracticeLapProgress] = useState(0);
  const [practiceFast, setPracticeFast] = useState(false);
  const [practiceViewMode, setPracticeViewMode] = useState<'3d' | '2d'>('3d');
  const [lastPracticeReport, setLastPracticeReport] = useState<PracticeSessionReport | null>(null);
  const [calendarViewMode, setCalendarViewMode] = useState<'2d' | '3d'>('2d');
  const [trackViewMode, setTrackViewMode] = useState<'3d' | '2d'>('3d');

  // Estado Qualy 60s
  const [qualyTimer, setQualyTimer] = useState(60);
  const [qualyRunning, setQualyRunning] = useState(false);
  const [qualyResultOpen, setQualyResultOpen] = useState(false);
  const [qualyFast, setQualyFast] = useState(false);
  const [qualyAngle, setQualyAngle] = useState(0);
  const [qualyGapRed, setQualyGapRed] = useState(0.68);
  const [qualyCurrentPos, setQualyCurrentPos] = useState(12);
  const qualyCompletedRef = useRef(false);

  const [raceFinishedInfo, setRaceFinishedInfo] = useState<
    ({ p1Pos: number; p2Pos: number } & RaceCompletionSummary) | null
  >(null);

  const storyRef = useRef(story);
  storyRef.current = story;
  const completeQualyRef = useRef(completeQualy);
  completeQualyRef.current = completeQualy;
  const submitPracticeRef = useRef(submitPracticeSetup);
  submitPracticeRef.current = submitPracticeSetup;
  const setupDraftRef = useRef(setupDraft);
  setupDraftRef.current = setupDraft;
  const practiceCompoundRef = useRef<TyreCompoundId | null>(practiceCompound);
  practiceCompoundRef.current = practiceCompound;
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
            const report = submitPracticeRef.current(
              wp,
              setupDraftRef.current,
              practiceCompoundRef.current ?? 'M'
            );
            setLastPracticeReport(report);
          }
        }
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [practiceLapRunning, practiceFast]);

  useEffect(() => {
    if (!qualyRunning) return;
    const stepMs = qualyFast ? 120 : 1000;
    const timer = setInterval(() => {
      setQualyTimer((prev) => Math.max(0, prev - 1));
    }, stepMs);
    return () => clearInterval(timer);
  }, [qualyRunning, qualyFast]);

  useEffect(() => {
    if (!qualyRunning) return;
    const stepDeg = qualyFast ? 6.2 : 1.5;
    const motionTimer = setInterval(() => {
      setQualyAngle((a) => (a + stepDeg) % 360);
    }, 80);
    return () => clearInterval(motionTimer);
  }, [qualyRunning, qualyFast]);

  useEffect(() => {
    const activeStory = storyRef.current;
    if (!qualyRunning || !activeStory) return;
    const activeCal = getSeasonCalendar(activeStory.discipline, activeStory.seriesTierIndex);
    const activeCircuit = activeCal[activeStory.weekend.roundIndex % activeCal.length];
    const evalRes = evaluateSetupProximity(
      activeStory.weekend.currentSetup,
      activeCircuit.idealSetup
    );

    if (qualyTimer <= 0) {
      if (qualyCompletedRef.current) return;
      qualyCompletedRef.current = true;
      setQualyRunning(false);
      const driverPace = activeStory.drivers[0]?.pace ?? 72;
      const computedPos = Math.max(
        1,
        Math.min(20, Math.round(21 - (evalRes.score * 0.11 + driverPace * 0.1)))
      );
      const p2Pos = Math.min(20, computedPos + 3);
      setQualyCurrentPos(computedPos);
      completeQualyRef.current(computedPos, p2Pos);
      setQualyResultOpen(true);
      return;
    }

    const livePos = Math.max(
      1,
      Math.min(20, Math.round(21 - (evalRes.score * 0.09 + (60 - qualyTimer) * 0.08)))
    );
    setQualyCurrentPos(livePos);
    setQualyGapRed(Number((0.12 + ((100 - evalRes.score) / 100) * 0.85).toFixed(3)));
  }, [qualyTimer, qualyRunning]);

  // Motor de audio procedural activo también en Prácticas y Qualy
  useEffect(() => {
    const activeOnTrack = practiceLapRunning || qualyRunning;
    if (!activeOnTrack || !story || story.weekend.phase === 'race') {
      if (story?.weekend.phase !== 'race') {
        raceAudioEngine.stop();
      }
      return;
    }

    const speedWave = practiceLapRunning
      ? 0.5 + 0.5 * Math.sin(practiceLapProgress * Math.PI * 6 + 0.4)
      : 0.5 + 0.5 * Math.sin((qualyAngle / 360) * Math.PI * 6 + 0.4);
    const load = 0.46 + speedWave * 0.54;
    const isFast = practiceLapRunning ? practiceFast : qualyFast;

    raceAudioEngine.update({
      discipline: story.discipline,
      isRacing: true,
      muted: !settings.audioEnabled,
      volumePct: settings.sfxVolume,
      speedMult: isFast ? 4 : 1,
      throttleLoad: load,
      boostActive: qualyRunning || speedWave > 0.82,
      inPit: false,
      battling: false,
      isRaining: false,
    });
  }, [
    practiceLapRunning,
    practiceLapProgress,
    practiceFast,
    qualyRunning,
    qualyAngle,
    qualyFast,
    story,
    settings.audioEnabled,
    settings.sfxVolume,
  ]);

  useEffect(() => {
    return () => {
      raceAudioEngine.stop();
    };
  }, []);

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

  const qualyTimesheet: SessionTimesheetRow[] = useMemo(() => {
    if (!story || !circuit) return [];
    const p1Grid = Math.max(1, Math.min(20, story.weekend.gridPosition ?? 10));
    const rawP2 = Math.max(1, Math.min(20, story.weekend.driver2GridPosition ?? p1Grid + 3));
    const p2Grid = rawP2 === p1Grid ? (p1Grid < 20 ? p1Grid + 1 : 19) : rawP2;
    const poleSec = Number(((circuit.baseLapSec ?? 82.4) - 1.15).toFixed(3));

    const aiList = RIVAL_TEAMS_DATA.flatMap((rt) =>
      rt.drivers.map((drv) => ({
        id: drv.id,
        name: drv.name,
        teamName: rt.team,
        teamColor: rt.primary,
        skill: drv.skill,
      }))
    ).sort((a, b) => b.skill - a.skill);

    const rows: SessionTimesheetRow[] = [];
    let aiIdx = 0;
    for (let pos = 1; pos <= 20; pos++) {
      const gap = pos === 1 ? 0 : Number(((pos - 1) * 0.118 + ((pos % 3) * 0.021)).toFixed(3));
      const lapSec = Number((poleSec + gap).toFixed(3));
      if (pos === p1Grid) {
        rows.push({
          position: pos,
          id: story.drivers[0]?.id ?? 'p1',
          name: story.drivers[0]?.name ?? 'Piloto 1',
          teamName: story.teamName,
          teamColor: story.livery.primaryColor,
          compound: 'S',
          lapTimeSec: lapSec,
          gapSec: gap,
          isPlayer: true,
        });
      } else if (pos === p2Grid) {
        rows.push({
          position: pos,
          id: story.drivers[1]?.id ?? 'p2',
          name: story.drivers[1]?.name ?? 'Piloto 2',
          teamName: story.teamName,
          teamColor: story.livery.primaryColor,
          compound: 'S',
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
          compound: 'S',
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

  if (!rosterDone) {
    return (
      <div className="glass-panel p-8 sm:p-12 border border-secondary/45 text-center space-y-5 max-w-2xl mx-auto my-8">
        <span className="material-symbols-outlined text-6xl text-secondary">lock</span>
        <h2 className="font-display-lg text-2xl sm:text-3xl text-primary">
          CALENDARIO BLOQUEADO
        </h2>
        <p className="text-base text-on-surface-variant leading-relaxed">
          Completa tu plantilla oficial antes de competir en{' '}
          <strong className="text-white">{tierMeta.name}</strong>: <strong>2 Pilotos</strong>,{' '}
          <strong>1 Ingeniero de Carrera</strong>, <strong>1 Ingeniero Técnico</strong> y{' '}
          <strong>1 Estratega</strong>.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-data-mono pt-2">
          <div className="p-3 bg-surface-container-lowest border border-outline-variant/30">
            PILOTOS: {story.drivers.length}/2
          </div>
          <div className="p-3 bg-surface-container-lowest border border-outline-variant/30">
            ING. CARRERA: {story.staff.race_engineer ? 'OK' : '0/1'}
          </div>
          <div className="p-3 bg-surface-container-lowest border border-outline-variant/30">
            ING. TÉCNICO: {story.staff.tech_engineer ? 'OK' : '0/1'}
          </div>
          <div className="p-3 bg-surface-container-lowest border border-outline-variant/30">
            ESTRATEGA: {story.staff.strategist ? 'OK' : '0/1'}
          </div>
        </div>
        <button
          type="button"
          onClick={onGoMarket}
          className="px-8 py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
        >
          COMPLETAR PLANTILLA EN EL MERCADO
        </button>
      </div>
    );
  }

  if (!story.rosterUnlockedNotified) {
    return (
      <div className="glass-panel p-8 sm:p-12 border border-primary-fixed-dim/60 text-center space-y-6 max-w-2xl mx-auto my-8 shadow-[0_0_45px_rgba(0,247,255,0.22)]">
        <span className="material-symbols-outlined text-6xl text-primary-fixed-dim">lock_open</span>
        <span className="font-label-caps text-primary-fixed-dim block tracking-[3px]">
          PLANTILLA COMPLETA · {tierMeta.name.toUpperCase()}
        </span>
        <h2 className="font-display-lg text-3xl text-white">¡CALENDARIO DESBLOQUEADO!</h2>
        <p className="text-base text-on-surface-variant">
          Tu escudería ya cuenta con sus dos pilotos y especialistas técnicos. Accede al calendario
          de {seasonCalendar.length} carreras oficiales, clasificaciones y fines de semana de
          carrera.
        </p>
        <button
          type="button"
          onClick={acknowledgeCalendarUnlock}
          className="px-8 py-4 bg-primary-fixed-dim text-on-primary font-headline-md text-sm tracking-widest hover:brightness-110 cursor-pointer"
        >
          ABRIR CALENDARIO OFICIAL
        </button>
      </div>
    );
  }

  const phase = story.weekend.phase;
  const practiceLabel =
    phase === 'p1'
      ? 'EMPEZAR PRÁCTICA 1'
      : phase === 'p2'
        ? 'EMPEZAR PRÁCTICA 2'
        : phase === 'p3'
          ? 'EMPEZAR PRÁCTICA 3'
          : null;

  const p1Driver = story.drivers[0];
  const p2Driver = story.drivers[1];
  const p1Surname = p1Driver
    ? p1Driver.name.trim().split(/\s+/).slice(-1)[0].toUpperCase()
    : 'PILOTO 1';
  const p2Surname = p2Driver
    ? p2Driver.name.trim().split(/\s+/).slice(-1)[0].toUpperCase()
    : 'PILOTO 2';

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
            <Suspense
              fallback={
                <div className="w-full h-full bg-[#070913] flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
                  CARGANDO TELEMETRÍA 3D SATÉLITE...
                </div>
              }
            >
              <RaceTrack3D
                circuit={circuit}
                discipline={story.discipline}
                playerLivery={story.livery}
                playerProgress={practiceLapProgress}
                rivalProgress={p2LapProgress}
                drsActive={speedKmh > 272}
                camModeOverride="satelite"
                hideCameraDock
                hideTopBadge
                raceCars={[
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
                ]}
                className="w-full h-full"
              />
            </Suspense>
          ) : (
            <div className="w-full h-full flex items-center justify-center p-6 sm:p-16 bg-[#070b14]">
              <CircuitTrack2D
                circuit={circuit}
                className="w-full max-w-4xl h-auto max-h-[76vh]"
                cars={[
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
                ]}
              />
            </div>
          )}

          {/* HUD Superior Izquierdo: Sesión, Vuelta y Ambos Monoplazas */}
          <div className="absolute top-3 left-3 z-20 bg-[#080d1a]/92 border border-primary-fixed-dim/45 px-4 py-3 space-y-1.5 min-w-[260px]">
            <div className="flex items-center justify-between gap-4">
              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                {phase.toUpperCase()} · {circuit.name.toUpperCase()}
              </span>
              <span className="font-data-mono text-xs text-white tabular-nums">{lapPct}%</span>
            </div>
            <div className="h-1.5 bg-white/10 overflow-hidden">
              <div
                className="h-full bg-primary-fixed-dim transition-all duration-75"
                style={{ width: `${lapPct}%` }}
              />
            </div>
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
                    TELEMETRÍA DE PISTA · {lastPracticeReport.phase.toUpperCase()}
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
                      TABLA DE TIEMPOS {lastPracticeReport.phase.toUpperCase()} (20 PILOTOS)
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
                      setPracticeCompound(null);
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
                    onClick={() => {
                      setLastPracticeReport(null);
                      setQualyResultOpen(false);
                      qualyCompletedRef.current = false;
                      setQualyCurrentPos(12);
                      setQualyGapRed(0.68);
                      setQualyTimer(60);
                      setQualyRunning(true);
                    }}
                    className="px-6 py-3 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-wider hover:brightness-110 cursor-pointer"
                  >
                    SALIR A CLASIFICACIÓN (QUALY)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 5. QUALY MINIMALISTA EN PANTALLA COMPLETA (3D SATÉLITE ELEVADO O 2D)
    if (qualyRunning || qualyResultOpen) {
      const qualyCars: RaceCar3DInput[] = [
        {
          id: 'qualy-p1',
          driverIndex: 1,
          shortName: p1Surname,
          position: qualyCurrentPos,
          teamColor: story.livery.primaryColor,
          secondaryColor: story.livery.secondaryColor,
          accentColor: story.livery.accentColor,
          number: story.livery.number || '1',
          progress: qualyAngle / 360,
          lateralOffset: -0.45,
          drsActive: true,
          tyreCompound: 'S',
          tyreWear: 98,
          gapText: `+${qualyGapRed.toFixed(3)}s`,
        },
        {
          id: 'qualy-p2',
          driverIndex: 2,
          shortName: p2Surname,
          position: Math.min(20, qualyCurrentPos + 3),
          teamColor: story.livery.primaryColor,
          secondaryColor: story.livery.secondaryColor,
          accentColor: story.livery.accentColor,
          number: String(Number(story.livery.number || '1') + 1),
          progress: ((qualyAngle + 28) % 360) / 360,
          lateralOffset: 0.45,
          drsActive: true,
          tyreCompound: 'S',
          tyreWear: 98,
          gapText: `+${(qualyGapRed + 0.24).toFixed(3)}s`,
        },
      ];

      return (
        <div className="relative w-full h-screen bg-[#070913] overflow-hidden">
          {trackViewMode === '3d' ? (
            <Suspense
              fallback={
                <div className="w-full h-full bg-[#070913] flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
                  CARGANDO CLASIFICACIÓN 3D SATÉLITE...
                </div>
              }
            >
              <RaceTrack3D
                circuit={circuit}
                discipline={story.discipline}
                playerLivery={story.livery}
                playerProgress={qualyAngle / 360}
                rivalProgress={((qualyAngle + 28) % 360) / 360}
                camModeOverride="satelite"
                hideCameraDock
                hideTopBadge
                raceCars={qualyCars}
                className="w-full h-full"
              />
            </Suspense>
          ) : (
            <div className="w-full h-full flex items-center justify-center p-6 sm:p-16 bg-[#070b14]">
              <CircuitTrack2D
                circuit={circuit}
                className="w-full max-w-4xl h-auto max-h-[78vh]"
                cars={[
                  {
                    id: 'qualy-2d-p2',
                    progress: ((qualyAngle + 28) % 360) / 360,
                    color: '#e00600',
                    radius: 7,
                    label: p2Surname,
                  },
                  {
                    id: 'qualy-2d-p1',
                    progress: qualyAngle / 360,
                    color: '#00f7ff',
                    radius: 8,
                    glow: true,
                    label: `P${qualyCurrentPos} · ${p1Surname}`,
                  },
                ]}
              />
            </div>
          )}

          {/* Overlay mínimo superior izquierdo */}
          <div className="absolute top-3 left-3 z-20 bg-[#080d1a]/92 border border-primary-fixed-dim/45 px-4 py-3 space-y-1">
            <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
              CLASIFICACIÓN · {circuit.name.toUpperCase()}
            </span>
            <div className="flex items-baseline gap-4 font-data-mono">
              <span className="text-xl text-white font-bold tabular-nums">
                {qualyRunning ? `${qualyTimer}s` : 'FIN'}
              </span>
              <span className="text-sm text-primary-fixed-dim font-bold tabular-nums">
                P{qualyCurrentPos}
              </span>
              <span className="text-xs text-[#ff6b6b] tabular-nums">
                +{qualyGapRed.toFixed(3)}s
              </span>
            </div>
          </div>

          {/* Controles mínimos superior derecho */}
          <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center gap-2">
            <div className="flex bg-[#080d1a]/92 border border-outline-variant/45">
              <button
                type="button"
                onClick={() => setTrackViewMode('3d')}
                className={`px-3 py-2 font-label-caps text-[10px] cursor-pointer ${
                  trackViewMode === '3d'
                    ? 'bg-primary-fixed-dim text-on-primary'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                3D SATÉLITE
              </button>
              <button
                type="button"
                onClick={() => setTrackViewMode('2d')}
                className={`px-3 py-2 font-label-caps text-[10px] cursor-pointer ${
                  trackViewMode === '2d'
                    ? 'bg-primary-fixed-dim text-on-primary'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                MAPA 2D
              </button>
            </div>
            {qualyRunning && (
              <button
                type="button"
                onClick={() => setQualyFast((f) => !f)}
                className="px-3.5 py-2 bg-[#080d1a]/92 border border-outline-variant/45 font-label-caps text-[10px] text-white hover:border-primary-fixed-dim cursor-pointer"
              >
                VELOCIDAD: {qualyFast ? '5X' : '1X'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setQualyRunning(false);
                setQualyResultOpen(false);
              }}
              className="px-3.5 py-2 bg-[#080d1a]/92 border border-outline-variant/45 font-label-caps text-[10px] text-on-surface-variant hover:text-white cursor-pointer"
            >
              PADDOCK
            </button>
          </div>

          {/* Resultado Final de Parrilla al concluir los 60s + Tiempos de toda la parrilla en Blandos */}
          {qualyResultOpen && phase === 'qualy_done' && (
            <div className="absolute inset-0 z-30 bg-[#050812]/85 flex items-center justify-center p-4">
              <div className="bg-[#0a1020] border border-primary-fixed-dim/60 max-w-3xl w-full p-5 sm:p-7 space-y-4 shadow-[0_0_50px_rgba(0,220,227,0.2)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      CLASIFICACIÓN FINALIZADA · {circuit.name.toUpperCase()}
                    </span>
                    <h2 className="font-display-lg text-2xl sm:text-3xl text-white">
                      Parrilla: P{story.weekend.gridPosition} y P{story.weekend.driver2GridPosition}
                    </h2>
                  </div>
                  <span className="px-3 py-1.5 bg-[#080d1a] border border-red-500/45 font-data-mono text-[11px] text-red-300">
                    COMPUESTO QUALY: S (BLANDO)
                  </span>
                </div>

                <div className="bg-[#070b15] border border-outline-variant/40 max-h-[42vh] overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#0d1425] z-10">
                      <tr className="border-b border-outline-variant/35 font-label-caps text-[9px] text-on-surface-variant">
                        <th className="py-2 px-3">Pos</th>
                        <th className="py-2 px-3">Piloto</th>
                        <th className="py-2 px-3 hidden sm:table-cell">Escudería</th>
                        <th className="py-2 px-3 text-center">Neu</th>
                        <th className="py-2 px-3 text-right">Tiempo</th>
                        <th className="py-2 px-3 text-right">Dif</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] tabular-nums">
                      {qualyTimesheet.map((row) => (
                        <tr
                          key={`${row.position}-${row.id}`}
                          className={
                            row.isPlayer ? 'bg-primary-fixed-dim/14 font-bold' : 'hover:bg-white/[0.03]'
                          }
                        >
                          <td className="py-1.5 px-3 font-data-mono text-primary-fixed-dim">
                            {row.position}º
                          </td>
                          <td className="py-1.5 px-3 text-white">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-1 h-3.5 shrink-0"
                                style={{ backgroundColor: row.teamColor }}
                              />
                              <span>{row.name}</span>
                            </div>
                          </td>
                          <td className="py-1.5 px-3 text-on-surface-variant hidden sm:table-cell">
                            {row.teamName}
                          </td>
                          <td className="py-1.5 px-3 text-center">
                            <span className="inline-flex w-4 h-4 rounded-full items-center justify-center font-data-mono text-[9px] font-bold bg-[#ef4444] text-white">
                              S
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-right font-data-mono text-white">
                            {formatLapTimeSec(row.lapTimeSec)}
                          </td>
                          <td className="py-1.5 px-3 text-right font-data-mono text-on-surface-variant">
                            {row.position === 1 ? 'POLE' : `+${row.gapSec.toFixed(3)}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setQualyResultOpen(false);
                      saveAndExitStory();
                    }}
                    className="py-3.5 border border-primary-fixed-dim/50 text-primary-fixed-dim font-headline-md text-xs tracking-widest hover:bg-primary-fixed-dim/10 cursor-pointer"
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
                    className="py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
                  >
                    CONTINUAR A CARRERA
                  </button>
                </div>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setQualyResultOpen(false)}
                    className="text-[10px] font-label-caps text-on-surface-variant hover:text-white cursor-pointer"
                  >
                    VOLVER AL PADDOCK (TABLET)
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
      <div className="min-h-screen w-full bg-[#06080f] p-4 sm:p-8 flex flex-col justify-center">
        <div className="max-w-6xl mx-auto w-full space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0c1220] border border-primary-fixed-dim/40 px-5 py-4">
            <div>
              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                BOX DE PISTA · RONDA {story.weekend.roundIndex + 1} · {circuit.name.toUpperCase()}
              </span>
              <h2 className="font-display-lg text-2xl text-white mt-0.5">
                Preparación de {phase.toUpperCase()} de 3
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowSetupUI(false)}
              className="px-4 py-2.5 border border-outline-variant/50 font-label-caps text-[10px] text-on-surface-variant hover:text-white cursor-pointer"
            >
              ← VOLVER AL PADDOCK (TABLET)
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 glass-panel p-6 border border-primary-fixed-dim/40 space-y-5">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                    TALLER DE PISTA · {phase.toUpperCase()} DE 3
                  </span>
                  <h3 className="font-headline-md text-xl text-primary">
                    Configuración del Monoplaza
                  </h3>
                </div>
                <div className="px-4 py-2 border border-outline-variant/50 bg-[#090d18] text-on-surface-variant font-data-mono text-xs">
                  {latestSavedReport
                    ? `ÚLTIMO TEST (${latestSavedReport.phase.toUpperCase()}): ${latestSavedReport.score}% · ${latestSavedReport.label}`
                    : 'SIN TELEMETRÍA EN PISTA TODAVÍA'}
                </div>
              </div>

              <div className="p-3 bg-[#090d18] border border-outline-variant/30 text-xs text-on-surface-variant">
                <strong className="text-primary-fixed-dim font-label-caps text-[10px] mr-2">
                  BRIEFING DEL CIRCUITO:
                </strong>
                {circuit.characteristics}
              </div>

              <div className="bg-surface-container-lowest p-4 border border-outline-variant/30">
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
                <div className="bg-[#090d18] border border-outline-variant/35 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      REFERENCIA ÚLTIMA SALIDA ({latestSavedReport.phase.toUpperCase()})
                    </span>
                    <span className="font-data-mono text-xs text-white">
                      {latestSavedReport.score}% · {latestSavedReport.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {latestSavedReport.params.map((p) => (
                      <div
                        key={p.key}
                        className="p-2.5 bg-surface-container-lowest border border-outline-variant/25 text-xs space-y-1"
                      >
                        <div className="flex justify-between gap-2">
                          <span className="text-white font-medium">
                            {p.label}: {p.testedValue}
                          </span>
                          <span
                            className={`font-data-mono text-[10px] ${
                              p.status === 'ÓPTIMO'
                                ? 'text-emerald-400'
                                : p.status === 'CERCA'
                                  ? 'text-cyan-300'
                                  : p.status === 'LEJOS'
                                    ? 'text-amber-300'
                                    : 'text-red-400'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-on-surface-variant">{p.hint}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 glass-panel p-6 border border-outline-variant/40 space-y-5 flex flex-col justify-between">
              <div className="space-y-5">
                <h3 className="font-headline-md text-lg text-primary">
                  Parámetros ({phase.toUpperCase()})
                </h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px]">CARGA AERODINÁMICA</span>
                      <span className="font-data-mono text-primary-fixed-dim">
                        {setupDraft.aero}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={setupDraft.aero}
                      onChange={(e) => setSetupDraft((s) => ({ ...s, aero: Number(e.target.value) }))}
                      className="w-full telemetry-range"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px]">PRESIÓN NEUMÁTICOS</span>
                      <span className="font-data-mono text-primary-fixed-dim">
                        {setupDraft.tyrePressure.toFixed(1)} PSI
                      </span>
                    </div>
                    <input
                      type="range"
                      min={18.5}
                      max={24.5}
                      step={0.1}
                      value={setupDraft.tyrePressure}
                      onChange={(e) =>
                        setSetupDraft((s) => ({ ...s, tyrePressure: Number(e.target.value) }))
                      }
                      className="w-full telemetry-range"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px]">SUSPENSIÓN</span>
                      <span className="font-data-mono text-primary-fixed-dim">
                        {setupDraft.suspension}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      value={setupDraft.suspension}
                      onChange={(e) =>
                        setSetupDraft((s) => ({ ...s, suspension: Number(e.target.value) }))
                      }
                      className="w-full telemetry-range"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-label-caps text-[10px]">RELACIÓN MARCHAS</span>
                      <span className="font-data-mono text-primary-fixed-dim">
                        {setupDraft.gearRatio}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={95}
                      value={setupDraft.gearRatio}
                      onChange={(e) =>
                        setSetupDraft((s) => ({ ...s, gearRatio: Number(e.target.value) }))
                      }
                      className="w-full telemetry-range"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      ELEGIR NEUMÁTICO DE PRÁCTICA
                    </span>
                    <span className="font-data-mono text-[10px] text-on-surface-variant">
                      {practiceCompound
                        ? `${practiceCompound} · ${TYRE_COMPOUND_META[practiceCompound].label}`
                        : 'SELECCIÓN OBLIGATORIA'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {ALL_COMPOUNDS.map((cmp) => {
                      const cm = TYRE_COMPOUND_META[cmp];
                      const selected = practiceCompound === cmp;
                      return (
                        <button
                          key={cmp}
                          type="button"
                          onClick={() => setPracticeCompound(cmp)}
                          className={`py-2.5 px-2 border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                            selected
                              ? 'border-primary-fixed-dim bg-primary-fixed-dim/15 ring-1 ring-primary-fixed-dim'
                              : 'border-outline-variant/40 bg-[#090d18] hover:border-white/60'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full font-data-mono text-xs font-extrabold flex items-center justify-center"
                            style={{ backgroundColor: cm.color, color: cm.textColor }}
                          >
                            {cmp}
                          </span>
                          <span className="font-label-caps text-[9px] text-white">{cm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!practiceCompound}
                  onClick={() => {
                    if (!practiceCompound) return;
                    practiceProgressRef.current = 0;
                    practiceCompletedRef.current = false;
                    setPracticeLapProgress(0);
                    setShowSetupUI(false);
                    setPracticeLapRunning(true);
                  }}
                  className="w-full py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {practiceCompound
                    ? `SALIR A PISTA CON ${TYRE_COMPOUND_META[practiceCompound].label}`
                    : 'ELIGE UN NEUMÁTICO PARA SALIR'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // VISTA DENTRO DE LA TABLET (APP CALENDARIO)
  return (
    <div className="space-y-3.5">
      {/* Cabecera Liga / Temporada + Sub-vistas del Calendario */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 glass-panel p-3.5 sm:p-4 border border-outline-variant/40">
        <div>
          <span className="font-label-caps text-[10px] text-primary-fixed-dim">
            TEMPORADA {story.seasonsCompleted + 1} · {discMeta.title} · {tierMeta.name.toUpperCase()}
          </span>
          <h2 className="font-display-lg text-xl sm:text-2xl text-primary mt-0.5">
            Ronda {story.weekend.roundIndex + 1}/{seasonCalendar.length} · {circuit.name}
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-[#0b101c] p-1 border border-outline-variant/40">
          {(
            [
              { id: 'next_race', label: 'SIGUIENTE CARRERA' },
              { id: 'season', label: `CALENDARIO (${seasonCalendar.length})` },
              { id: 'drivers', label: 'CLASIF. PILOTOS' },
              { id: 'teams', label: 'ESCUDERÍAS' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCalTab(t.id)}
              className={`px-3 py-2 font-label-caps text-[10px] cursor-pointer whitespace-nowrap ${
                calTab === t.id
                  ? 'bg-primary-fixed-dim text-on-primary'
                  : 'text-on-surface-variant hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUB-VISTA: TEMPORADA COMPLETA EN TABLA */}
      {calTab === 'season' && (
        <div className="glass-panel border border-outline-variant/40 overflow-hidden">
          <div className="bg-[#141c2f] px-5 py-3.5 border-b border-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
            <span className="font-headline-md text-sm text-white">
              CALENDARIO OFICIAL · {tierMeta.name.toUpperCase()}
            </span>
            <span className="font-data-mono text-xs text-primary-fixed-dim">
              PROGRESO: {story.weekend.roundIndex} / {seasonCalendar.length} CARRERAS DISPUTADAS
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0c111d] border-b border-outline-variant/35 font-label-caps text-[10px] text-on-surface-variant">
                  <th className="py-3 px-4">Ronda</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Sede / País</th>
                  <th className="py-3 px-4 text-right">Vueltas</th>
                  <th className="py-3 px-4">Ganador</th>
                  <th className="py-3 px-4 text-right">Tus Pilotos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {seasonCalendar.map((c, idx) => {
                  const historyEntry = story.roundHistory.find((h) => h.roundIndex === idx);
                  const isNext = idx === story.weekend.roundIndex;
                  return (
                    <tr
                      key={c.id}
                      className={`transition-colors ${
                        isNext ? 'bg-primary-fixed-dim/12' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-data-mono text-primary-fixed-dim">
                        R{idx + 1}
                      </td>
                      <td className="py-2.5 px-4 font-data-mono text-on-surface-variant whitespace-nowrap">
                        {CALENDAR_DATES[idx % CALENDAR_DATES.length]}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-white">
                        {c.country} · <span className="text-on-surface-variant">{c.name}</span>
                        {isNext && (
                          <span className="ml-2 px-1.5 py-0.5 bg-secondary-container text-white font-label-caps text-[9px]">
                            SIGUIENTE
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-data-mono text-on-surface-variant">
                        {getActualRaceLaps(c, story.discipline, story.seriesTierIndex)}
                      </td>
                      <td className="py-2.5 px-4 text-on-surface">
                        {historyEntry ? `${historyEntry.winnerName} (${historyEntry.winnerTeam})` : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-data-mono text-primary-fixed-dim">
                        {historyEntry ? `P${historyEntry.p1Pos} / P${historyEntry.p2Pos}` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VISTA: CLASIFICACIÓN DE PILOTOS */}
      {calTab === 'drivers' && (
        <div className="glass-panel border border-outline-variant/40 overflow-hidden">
          <div className="bg-[#141c2f] px-5 py-3.5 border-b border-outline-variant/40 flex items-center justify-between">
            <span className="font-headline-md text-sm text-white">
              MUNDIAL DE PILOTOS · {tierMeta.name.toUpperCase()}
            </span>
            <span className="font-data-mono text-xs text-primary-fixed-dim">
              {story.driverStandings.length} PILOTOS
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0c111d] border-b border-outline-variant/35 font-label-caps text-[10px] text-on-surface-variant">
                  <th className="py-3 px-4">Pos</th>
                  <th className="py-3 px-4">Piloto</th>
                  <th className="py-3 px-4">Escudería</th>
                  <th className="py-3 px-4 text-right">Victorias</th>
                  <th className="py-3 px-4 text-right">Podios</th>
                  <th className="py-3 px-4 text-right">Puntos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {story.driverStandings.map((ds, idx) => (
                  <tr
                    key={ds.id}
                    className={
                      ds.isPlayer ? 'bg-primary-fixed-dim/15 font-bold' : 'hover:bg-white/[0.03]'
                    }
                  >
                    <td className="py-2.5 px-4 font-data-mono text-primary-fixed-dim">{idx + 1}º</td>
                    <td className="py-2.5 px-4 text-white flex items-center gap-2">
                      <span className="w-1.5 h-4 shrink-0" style={{ backgroundColor: ds.teamColor }} />
                      <span>{ds.name}</span>
                      {ds.isPlayer && (
                        <span className="text-[9px] font-label-caps text-primary-fixed-dim">
                          (TU EQUIPO)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-on-surface-variant">{ds.teamName}</td>
                    <td className="py-2.5 px-4 text-right font-data-mono text-white">{ds.wins}</td>
                    <td className="py-2.5 px-4 text-right font-data-mono text-on-surface-variant">
                      {ds.podiums}
                    </td>
                    <td className="py-2.5 px-4 text-right font-data-mono text-emerald-400 font-bold">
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
      {calTab === 'teams' && (
        <div className="glass-panel border border-outline-variant/40 overflow-hidden">
          <div className="bg-[#141c2f] px-5 py-3.5 border-b border-outline-variant/40 flex items-center justify-between">
            <span className="font-headline-md text-sm text-white">
              MUNDIAL DE ESCUDERÍAS · {tierMeta.name.toUpperCase()}
            </span>
            <span className="font-data-mono text-xs text-primary-fixed-dim">
              {story.teamStandings.length} CONSTRUCTORES
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0c111d] border-b border-outline-variant/35 font-label-caps text-[10px] text-on-surface-variant">
                  <th className="py-3 px-4">Pos</th>
                  <th className="py-3 px-4">Escudería</th>
                  <th className="py-3 px-4 text-right">Victorias</th>
                  <th className="py-3 px-4 text-right">Puntos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {story.teamStandings.map((ts, idx) => (
                  <tr
                    key={ts.teamName}
                    className={
                      ts.isPlayer ? 'bg-primary-fixed-dim/15 font-bold' : 'hover:bg-white/[0.03]'
                    }
                  >
                    <td className="py-3 px-4 font-data-mono text-primary-fixed-dim">{idx + 1}º</td>
                    <td className="py-3 px-4 text-white flex items-center gap-2.5">
                      <span className="w-2 h-4 shrink-0" style={{ backgroundColor: ts.teamColor }} />
                      <span>{ts.teamName}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-data-mono text-white">{ts.wins}</td>
                    <td className="py-3 px-4 text-right font-data-mono text-emerald-400 font-bold">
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
      {calTab === 'next_race' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid grid-cols-5 gap-2 text-center font-label-caps text-[10px] flex-1 min-w-[300px]">
              {[
                { id: 'p1', label: 'PRÁCTICA 1', score: story.weekend.p1Score },
                { id: 'p2', label: 'PRÁCTICA 2', score: story.weekend.p2Score },
                { id: 'p3', label: 'PRÁCTICA 3', score: story.weekend.p3Score },
                {
                  id: 'qualy',
                  label: 'QUALY (60s)',
                  score: story.weekend.gridPosition ? `P${story.weekend.gridPosition}` : null,
                },
                { id: 'race', label: 'CARRERA', score: null },
              ].map((step) => {
                const active =
                  phase === step.id || (step.id === 'qualy' && phase === 'qualy_done');
                return (
                  <div
                    key={step.id}
                    className={`p-2.5 border ${
                      active
                        ? 'border-primary-fixed-dim bg-primary-fixed-dim/15 text-primary-fixed-dim'
                        : 'border-outline-variant/25 bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    <span className="block truncate">{step.label}</span>
                    {step.score !== null && (
                      <span className="font-data-mono text-xs text-primary mt-0.5 block">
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
                  setPracticeCompound(null);
                  setShowSetupUI(true);
                }}
                className="px-6 py-3.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer shrink-0"
              >
                {practiceLabel}
              </button>
            )}

            {phase === 'qualy' && (
              <button
                type="button"
                onClick={() => {
                  setLastPracticeReport(null);
                  setQualyResultOpen(false);
                  qualyCompletedRef.current = false;
                  setQualyCurrentPos(12);
                  setQualyGapRed(0.68);
                  setQualyTimer(60);
                  setQualyRunning(true);
                }}
                className="px-6 py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer shrink-0"
              >
                EMPEZAR QUALY (60s)
              </button>
            )}

            {phase === 'qualy_done' && (
              <button
                type="button"
                onClick={() => {
                  setRaceFinishedInfo(null);
                  setWeekendPhase('race');
                }}
                className="px-6 py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer shrink-0"
              >
                EMPEZAR CARRERA (P{story.weekend.gridPosition})
              </button>
            )}
          </div>

          <div className="glass-panel p-4 border border-outline-variant/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                  PRÓXIMO GRAN PREMIO · {circuit.country.toUpperCase()}
                </span>
                <h3 className="font-headline-md text-lg sm:text-xl text-primary mt-0.5">
                  {circuit.name}
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs font-data-mono">
                <span className="px-3 py-1 bg-surface-container-lowest border border-outline-variant/30 text-primary">
                  {getActualRaceLaps(circuit, story.discipline, story.seriesTierIndex)} VUELTAS
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-8 bg-surface-container-lowest p-3 sm:p-4 border border-outline-variant/30 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-caps text-[10px] text-on-surface-variant">
                    {calendarViewMode === '3d' ? 'MAQUETA 3D SATÉLITE' : 'TRAZADO 2D DEL CIRCUITO'}
                  </span>
                  <div className="flex border border-outline-variant/40">
                    <button
                      type="button"
                      onClick={() => setCalendarViewMode('2d')}
                      className={`px-3 py-1 font-label-caps text-[10px] cursor-pointer ${
                        calendarViewMode === '2d'
                          ? 'bg-primary-fixed-dim text-on-primary'
                          : 'text-on-surface-variant hover:text-primary'
                      }`}
                    >
                      MAPA 2D
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarViewMode('3d')}
                      className={`px-3 py-1 font-label-caps text-[10px] cursor-pointer ${
                        calendarViewMode === '3d'
                          ? 'bg-primary-fixed-dim text-on-primary'
                          : 'text-on-surface-variant hover:text-primary'
                      }`}
                    >
                      VISTA 3D
                    </button>
                  </div>
                </div>

                {calendarViewMode === '3d' ? (
                  <Suspense
                    fallback={
                      <div className="w-full h-[240px] sm:h-[265px] bg-[#070913] border border-outline-variant/40 flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
                        CARGANDO MAQUETA 3D...
                      </div>
                    }
                  >
                    <RaceTrack3D
                      circuit={circuit}
                      discipline={story.discipline}
                      playerLivery={story.livery}
                      playerProgress={0.02}
                      rivalProgress={0.14}
                      camModeOverride="satelite"
                      hideCameraDock
                      hideTopBadge
                      className="w-full h-[240px] sm:h-[265px]"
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

              <div className="lg:col-span-4 bg-surface-container-lowest p-4 border border-outline-variant/30 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div>
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
                      BRIEFING DEL CIRCUITO
                    </span>
                    <p className="text-xs sm:text-sm text-on-surface leading-relaxed mt-1.5">
                      {circuit.characteristics}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 font-data-mono text-xs tabular-nums">
                    <div className="p-2.5 bg-[#090d18] border border-outline-variant/25">
                      <span className="text-[9px] text-on-surface-variant block">DISTANCIA</span>
                      <span className="text-white font-bold">
                        {getActualRaceLaps(circuit, story.discipline, story.seriesTierIndex)} Vueltas
                      </span>
                    </div>
                    <div className="p-2.5 bg-[#090d18] border border-outline-variant/25">
                      <span className="text-[9px] text-on-surface-variant block">PARRILLA</span>
                      <span className="text-primary-fixed-dim font-bold">
                        {story.weekend.gridPosition
                          ? `P${story.weekend.gridPosition} / P${story.weekend.driver2GridPosition}`
                          : 'Por definir'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-[#090d18] border border-outline-variant/25 space-y-1.5">
                  <span className="font-label-caps text-[9px] text-on-surface-variant block">
                    PILOTOS TITULARES
                  </span>
                  <div className="flex items-center justify-between text-xs text-white">
                    <span className="truncate">{p1Driver?.name ?? 'Piloto 1'}</span>
                    <span className="font-data-mono text-primary-fixed-dim tabular-nums">
                      RIT {p1Driver?.pace ?? 70}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-white">
                    <span className="truncate">{p2Driver?.name ?? 'Piloto 2'}</span>
                    <span className="font-data-mono text-amber-300 tabular-nums">
                      RIT {p2Driver?.pace ?? 70}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
