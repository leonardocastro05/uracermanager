import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { CIRCUITS_CALENDAR, DISCIPLINES_CONFIG } from '../data/gameData';
import {
  evaluateSetupProximity,
  isRosterComplete,
  RaceCompletionSummary,
  useGame,
} from '../context/GameContext';
import { CarSetup } from '../types';
import { CircuitTrack2D } from './CircuitTrack2D';
import { LiveRaceView } from './LiveRaceView';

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
}: {
  onGoMarket: () => void;
}) {
  const {
    story,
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
  const [previewCircuitIdx, setPreviewCircuitIdx] = useState<number>(
    (story?.weekend.roundIndex ?? 0) % CIRCUITS_CALENDAR.length
  );
  const [calendarViewMode, setCalendarViewMode] = useState<'2d' | '3d'>('2d');
  const [trackViewMode, setTrackViewMode] = useState<'3d' | '2d'>('3d');

  // Estado Qualy 60s
  const [qualyTimer, setQualyTimer] = useState(60);
  const [qualyRunning, setQualyRunning] = useState(false);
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

  useEffect(() => {
    if (story?.weekend.currentSetup) {
      setSetupDraft(story.weekend.currentSetup);
    }
  }, [story?.weekend.phase, story?.weekend.currentSetup]);

  useEffect(() => {
    if (typeof story?.weekend.roundIndex === 'number') {
      setPreviewCircuitIdx(story.weekend.roundIndex % CIRCUITS_CALENDAR.length);
    }
  }, [story?.weekend.roundIndex]);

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
    const activeCircuit =
      CIRCUITS_CALENDAR[activeStory.weekend.roundIndex % CIRCUITS_CALENDAR.length];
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
      return;
    }

    const livePos = Math.max(
      1,
      Math.min(20, Math.round(21 - (evalRes.score * 0.09 + (60 - qualyTimer) * 0.08)))
    );
    setQualyCurrentPos(livePos);
    setQualyGapRed(Number((0.12 + ((100 - evalRes.score) / 100) * 0.85).toFixed(3)));
  }, [qualyTimer, qualyRunning]);

  if (!story) return null;

  const rosterDone = isRosterComplete(story);
  const discMeta = DISCIPLINES_CONFIG[story.discipline];
  const tierMeta = discMeta.tiers[story.seriesTierIndex] ?? discMeta.tiers[0];
  const circuit = CIRCUITS_CALENDAR[story.weekend.roundIndex % CIRCUITS_CALENDAR.length];
  const evalSetup = evaluateSetupProximity(setupDraft, circuit.idealSetup);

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
          de {CIRCUITS_CALENDAR.length} Grandes Premios, clasificaciones y fines de semana de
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

  return (
    <div className="space-y-6">
      {/* Cabecera Liga / Temporada + Sub-vistas del Calendario */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 glass-panel p-5 border border-outline-variant/40">
        <div>
          <span className="font-label-caps text-[10px] text-primary-fixed-dim">
            TEMPORADA {story.seasonsCompleted + 1} · {discMeta.title} · {tierMeta.name.toUpperCase()}
          </span>
          <h2 className="font-display-lg text-2xl sm:text-3xl text-primary mt-0.5">
            Ronda {story.weekend.roundIndex + 1}/{CIRCUITS_CALENDAR.length} · {circuit.name}
          </h2>
        </div>

        {!showSetupUI && !qualyRunning && phase !== 'race' && (
          <div className="flex flex-wrap gap-1.5 bg-[#0b101c] p-1 border border-outline-variant/40">
            {(
              [
                { id: 'next_race', label: 'SIGUIENTE CARRERA' },
                { id: 'season', label: 'CALENDARIO (22)' },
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
        )}
      </div>

      {/* SUB-VISTA: TEMPORADA COMPLETA (22 GPs EN TABLA) */}
      {calTab === 'season' && !showSetupUI && !qualyRunning && phase !== 'race' && (
        <div className="glass-panel border border-outline-variant/40 overflow-hidden">
          <div className="bg-[#141c2f] px-5 py-3.5 border-b border-outline-variant/40 flex flex-wrap items-center justify-between gap-2">
            <span className="font-headline-md text-sm text-white">
              CALENDARIO OFICIAL · {tierMeta.name.toUpperCase()}
            </span>
            <span className="font-data-mono text-xs text-primary-fixed-dim">
              PROGRESO: {story.weekend.roundIndex} / {CIRCUITS_CALENDAR.length} CARRERAS DISPUTADAS
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#0c111d] border-b border-outline-variant/35 font-label-caps text-[10px] text-on-surface-variant">
                  <th className="py-3 px-4">Ronda</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Evento / País</th>
                  <th className="py-3 px-4 text-right">Vueltas</th>
                  <th className="py-3 px-4">Ganador</th>
                  <th className="py-3 px-4 text-right">Tus Pilotos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {CIRCUITS_CALENDAR.map((c, idx) => {
                  const historyEntry = story.roundHistory.find((h) => h.roundIndex === idx);
                  const isNext = idx === story.weekend.roundIndex;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => {
                        setPreviewCircuitIdx(idx);
                        setCalTab('next_race');
                      }}
                      className={`cursor-pointer transition-colors ${
                        isNext
                          ? 'bg-primary-fixed-dim/12'
                          : 'hover:bg-white/[0.04]'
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
                        {Math.round(c.laps * tierMeta.lapMultiplier)}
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
      {calTab === 'drivers' && !showSetupUI && !qualyRunning && phase !== 'race' && (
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
                    className={ds.isPlayer ? 'bg-primary-fixed-dim/15 font-bold' : 'hover:bg-white/[0.03]'}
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
      {calTab === 'teams' && !showSetupUI && !qualyRunning && phase !== 'race' && (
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
                    className={ts.isPlayer ? 'bg-primary-fixed-dim/15 font-bold' : 'hover:bg-white/[0.03]'}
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

      {/* SUB-VISTA: SIGUIENTE CARRERA (P1-P3 -> QUALY -> CARRERA) */}
      {(calTab === 'next_race' || showSetupUI || qualyRunning || phase === 'race') && (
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

            {practiceLabel && !showSetupUI && (
              <button
                type="button"
                onClick={() => {
                  setRaceFinishedInfo(null);
                  setShowSetupUI(true);
                }}
                className="px-6 py-3.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer shrink-0"
              >
                {practiceLabel}
              </button>
            )}

            {phase === 'qualy' && !qualyRunning && (
              <button
                type="button"
                onClick={() => {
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
          </div>

          {!showSetupUI && !qualyRunning && phase !== 'race' && (
            <div className="glass-panel p-5 sm:p-6 border border-outline-variant/40 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                    CIRCUITO SELECCIONADO · {CIRCUITS_CALENDAR[previewCircuitIdx].country.toUpperCase()}
                  </span>
                  <h3 className="font-headline-md text-xl text-primary mt-0.5">
                    {CIRCUITS_CALENDAR[previewCircuitIdx].name}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-data-mono">
                  <span className="px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/30 text-primary">
                    {Math.round(CIRCUITS_CALENDAR[previewCircuitIdx].laps * tierMeta.lapMultiplier)} VUELTAS
                  </span>
                  <span className="px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/30 text-primary-fixed-dim">
                    {CIRCUITS_CALENDAR[previewCircuitIdx].distanceKm}
                  </span>
                  <span className="px-3 py-1.5 bg-surface-container-lowest border border-outline-variant/30 text-tertiary-fixed-dim">
                    RÉCORD: {CIRCUITS_CALENDAR[previewCircuitIdx].recordLap}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                <div className="lg:col-span-7 bg-surface-container-lowest p-4 border border-outline-variant/30 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label-caps text-[10px] text-on-surface-variant">
                      {calendarViewMode === '3d' ? 'MAQUETA 3D SATÉLITE' : 'TRAZADO 2D'}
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
                        <div className="w-full h-[300px] bg-[#070913] border border-outline-variant/40 flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
                          CARGANDO MAQUETA 3D...
                        </div>
                      }
                    >
                      <RaceTrack3D
                        circuit={CIRCUITS_CALENDAR[previewCircuitIdx]}
                        discipline={story.discipline}
                        playerLivery={story.livery}
                        playerProgress={0.02}
                        rivalProgress={0.14}
                        className="w-full h-[300px]"
                      />
                    </Suspense>
                  ) : (
                    <CircuitTrack2D
                      circuit={CIRCUITS_CALENDAR[previewCircuitIdx]}
                      showDetails
                      className="w-full h-auto"
                    />
                  )}
                </div>

                <div className="lg:col-span-5 grid grid-cols-2 gap-2 max-h-[340px] overflow-y-auto custom-scrollbar pr-1">
                  {CIRCUITS_CALENDAR.map((c, idx) => {
                    const isSelected = previewCircuitIdx === idx;
                    const isCurrentRound =
                      story.weekend.roundIndex % CIRCUITS_CALENDAR.length === idx;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setPreviewCircuitIdx(idx)}
                        className={`p-2.5 text-left border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-primary-fixed-dim bg-primary-fixed-dim/12'
                            : 'border-outline-variant/25 bg-surface-container-lowest/70 hover:border-primary/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="font-data-mono text-[10px] text-primary-fixed-dim">
                            R{idx + 1} · {c.country}
                          </span>
                          {isCurrentRound && (
                            <span className="px-1 py-0.5 bg-secondary-container text-white font-label-caps text-[8px]">
                              ACTUAL
                            </span>
                          )}
                        </div>
                        <CircuitTrack2D circuit={c} compact showDetails={false} className="w-full h-14" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Setup Visual P1-P3 */}
          {(phase === 'p1' || phase === 'p2' || phase === 'p3') && showSetupUI && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 glass-panel p-6 border border-primary-fixed-dim/40 space-y-5">
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <div>
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      TALLER DE PISTA · {phase.toUpperCase()}
                    </span>
                    <h3 className="font-headline-md text-xl text-primary">
                      Configuración del Monoplaza
                    </h3>
                  </div>
                  <div className="px-4 py-2 border border-primary-fixed-dim text-primary-fixed-dim font-data-mono text-sm">
                    SETUP: {evalSetup.score}% · {evalSetup.label}
                  </div>
                </div>

                <div className="bg-surface-container-lowest p-4 border border-outline-variant/30">
                  <svg viewBox="0 0 600 220" className="w-full h-auto">
                    <rect
                      x="130"
                      y="32"
                      width="54"
                      height="26"
                      rx="4"
                      fill={evalSetup.pressureDiff < 10 ? '#10b981' : '#f59e0b'}
                    />
                    <rect
                      x="130"
                      y="162"
                      width="54"
                      height="26"
                      rx="4"
                      fill={evalSetup.pressureDiff < 10 ? '#10b981' : '#f59e0b'}
                    />
                    <rect
                      x="420"
                      y="28"
                      width="60"
                      height="30"
                      rx="4"
                      fill={evalSetup.pressureDiff < 10 ? '#10b981' : '#f59e0b'}
                    />
                    <rect
                      x="420"
                      y="162"
                      width="60"
                      height="30"
                      rx="4"
                      fill={evalSetup.pressureDiff < 10 ? '#10b981' : '#f59e0b'}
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
                      x="492"
                      y={62 - setupDraft.aero * 0.1}
                      width="22"
                      height={96 + setupDraft.aero * 0.2}
                      fill="#e00600"
                      opacity="0.85"
                    />
                  </svg>
                </div>
              </div>

              <div className="lg:col-span-5 glass-panel p-6 border border-outline-variant/40 space-y-5">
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

                <button
                  type="button"
                  onClick={() => {
                    submitPracticeSetup(phase, setupDraft);
                    setShowSetupUI(false);
                  }}
                  className="w-full py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
                >
                  GUARDAR SETUP Y COMPLETAR {phase.toUpperCase()}
                </button>
              </div>
            </div>
          )}

          {/* Qualy */}
          {(phase === 'qualy' || phase === 'qualy_done') && (
            <div className="glass-panel p-6 border border-primary-fixed-dim/40 space-y-5">
              <div className="flex flex-wrap justify-between items-center gap-4">
                <div>
                  <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                    CLASIFICACIÓN · SETUP P3 ({story.weekend.p3Score ?? 75}%)
                  </span>
                  <h3 className="font-headline-md text-2xl text-primary mt-1">
                    {phase === 'qualy_done'
                      ? `Parrilla Confirmada: P${story.weekend.gridPosition} y P${story.weekend.driver2GridPosition}`
                      : qualyRunning
                        ? `Sesión en Vivo · ${qualyTimer}s restantes`
                        : 'Listo para Clasificación de 60 segundos'}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex border border-outline-variant/40">
                    <button
                      type="button"
                      onClick={() => setTrackViewMode('3d')}
                      className={`px-3 py-1.5 font-label-caps text-[10px] cursor-pointer ${
                        trackViewMode === '3d'
                          ? 'bg-primary-fixed-dim text-on-primary'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      VISTA 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrackViewMode('2d')}
                      className={`px-3 py-1.5 font-label-caps text-[10px] cursor-pointer ${
                        trackViewMode === '2d'
                          ? 'bg-primary-fixed-dim text-on-primary'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      MAPA 2D
                    </button>
                  </div>
                  {qualyRunning && (
                    <>
                      <span className="font-data-mono text-sm text-[#ff4d4d] border border-secondary-container px-3 py-1.5">
                        +{qualyGapRed.toFixed(3)}s
                      </span>
                      <button
                        type="button"
                        onClick={() => setQualyFast((f) => !f)}
                        className="px-3 py-2 border border-outline-variant/40 font-label-caps text-[10px] cursor-pointer"
                      >
                        VELOCIDAD: {qualyFast ? '5X' : '1X'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="bg-surface-container-lowest p-4 border border-outline-variant/30 flex flex-col items-center gap-3">
                {trackViewMode === '3d' ? (
                  <Suspense
                    fallback={
                      <div className="w-full h-[340px] bg-[#070913] flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
                        CARGANDO PISTA 3D...
                      </div>
                    }
                  >
                    <RaceTrack3D
                      circuit={circuit}
                      discipline={story.discipline}
                      playerLivery={story.livery}
                      playerProgress={qualyAngle / 360}
                      rivalProgress={((qualyAngle + 28) % 360) / 360}
                      className="w-full h-[340px]"
                    />
                  </Suspense>
                ) : (
                  <CircuitTrack2D
                    circuit={circuit}
                    className="w-full max-w-2xl h-auto"
                    cars={[
                      {
                        id: 'rival-qualy',
                        progress: ((qualyAngle + 28) % 360) / 360,
                        color: '#e00600',
                        radius: 7,
                      },
                      {
                        id: 'player-qualy',
                        progress: qualyAngle / 360,
                        color: '#00f7ff',
                        radius: 8,
                        glow: true,
                        label: `P${qualyCurrentPos}`,
                      },
                    ]}
                  />
                )}
                <p className="font-data-mono text-sm text-primary-fixed-dim">
                  POSICIÓN EN QUALY: P{qualyCurrentPos}
                </p>
              </div>

              {phase === 'qualy_done' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <button
                    type="button"
                    onClick={saveAndExitStory}
                    className="py-4 border border-primary-fixed-dim/50 text-primary-fixed-dim font-headline-md text-xs tracking-widest cursor-pointer"
                  >
                    GUARDAR Y SALIR
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRaceFinishedInfo(null);
                      setWeekendPhase('race');
                    }}
                    className="py-4 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest cursor-pointer"
                  >
                    EMPEZAR CARRERA
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Carrera en vivo */}
          {phase === 'race' && (
            <LiveRaceView
              story={story}
              circuit={circuit}
              onRaceComplete={(p1Pos, p2Pos, classification) => {
                const rewards = completeStoryRace(p1Pos, p2Pos, classification);
                setRaceFinishedInfo({ p1Pos, p2Pos, ...rewards });
              }}
            />
          )}

          {/* Resumen Post-Carrera */}
          {raceFinishedInfo && (
            <div className="glass-panel p-6 border border-primary-fixed-dim/50 space-y-4">
              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                RESULTADO OFICIAL DE CARRERA Y DESGASTE DE PIEZAS
              </span>
              <h3 className="font-headline-md text-2xl text-white">
                Piloto 1: P{raceFinishedInfo.p1Pos} · Piloto 2: P{raceFinishedInfo.p2Pos}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs font-data-mono">
                <div className="p-3 bg-surface-container-lowest border border-outline-variant/30">
                  XP CUENTA: +{raceFinishedInfo.xpEarned}
                </div>
                <div className="p-3 bg-surface-container-lowest border border-outline-variant/30 text-emerald-400">
                  PREMIO: +€{raceFinishedInfo.prizeM}M
                </div>
                <div className="p-3 bg-surface-container-lowest border border-outline-variant/30 text-cyan-300">
                  PATROCINIOS: +€{raceFinishedInfo.sponsorM}M
                </div>
                <div className="p-3 bg-surface-container-lowest border border-outline-variant/30 text-red-300">
                  SALARIOS: -€{raceFinishedInfo.salariesM}M
                </div>
                <div className="p-3 bg-surface-container-lowest border border-outline-variant/30 text-amber-300">
                  DESGASTE PIEZAS: -{raceFinishedInfo.avgWearLoss}%
                </div>
                <div className="p-3 bg-surface-container-lowest border border-outline-variant/30">
                  MORAL {raceFinishedInfo.moralDelta >= 0 ? '+' : ''}
                  {raceFinishedInfo.moralDelta} / REP {raceFinishedInfo.repDelta >= 0 ? '+' : ''}
                  {raceFinishedInfo.repDelta}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
