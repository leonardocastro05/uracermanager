import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ASSETS, CIRCUITS_CALENDAR, DISCIPLINES_CONFIG } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { CarLivery } from '../types';
import { CircuitTrack2D, TrackCarMarker } from './CircuitTrack2D';
import { PrologueCrash3D } from './PrologueCrash3D';
import type { CameraMode3D, RaceCar3DInput } from './RaceTrack3D';

const RaceTrack3D = lazy(() =>
  import('./RaceTrack3D').then((m) => ({ default: m.RaceTrack3D }))
);

type PrologueStage = 'race_80s' | 'safety_car_black' | 'crash_animation' | 'jump_2026';
type CompoundId = 'S' | 'M' | 'H';
type PaceMode = 'conservar' | 'normal' | 'empujar';

const PROLOGUE_1986_LIVERY: CarLivery = {
  primaryColor: '#d90400',
  secondaryColor: '#14141c',
  accentColor: '#ffdd50',
  number: '27',
  finish: 'brillo',
};

const COMPOUND_META: Record<
  CompoundId,
  { label: string; color: string; textColor: string; paceBonus: number; wearPerLap: number }
> = {
  S: { label: 'BLANDO', color: '#ef4444', textColor: '#ffffff', paceBonus: 0.02, wearPerLap: 9.0 },
  M: { label: 'MEDIO', color: '#f59e0b', textColor: '#0f172a', paceBonus: 0.008, wearPerLap: 6.0 },
  H: { label: 'DURO', color: '#e2e8f0', textColor: '#0f172a', paceBonus: -0.005, wearPerLap: 4.0 },
};

interface RetroCar {
  id: string;
  isPlayer?: boolean;
  shortName: string;
  color: string;
  secondary: string;
  accent: string;
  number: string;
  totalDist: number;
  baseSkill: number;
  compound: CompoundId;
  nextCompound: CompoundId;
  tyreWear: number;
  condition: number;
  paceMode: PaceMode;
  batteryActive: boolean;
  batteryCharge: number;
  inPit: boolean;
  pitRequested: boolean;
  pitTimer: number;
  pitStops: number;
  position: number;
}

function buildRetro1986Grid(): RetroCar[] {
  const rivals = [
    { name: 'Prost', num: '1', color: '#f8fafc', skill: 90, dist: 1.18 },
    { name: 'Senna', num: '12', color: '#111827', skill: 92, dist: 1.15 },
    { name: 'Piquet', num: '6', color: '#facc15', skill: 89, dist: 1.11 },
    { name: 'Mansell', num: '5', color: '#2563eb', skill: 88, dist: 1.07 },
    { name: 'Alboreto', num: '28', color: '#b91c1c', skill: 85, dist: 1.01 },
    { name: 'Berger', num: '20', color: '#10b981', skill: 84, dist: 0.96 },
    { name: 'Rosberg', num: '2', color: '#cbd5e1', skill: 83, dist: 0.92 },
    { name: 'Patrese', num: '7', color: '#0284c7', skill: 81, dist: 0.88 },
  ];

  const list: RetroCar[] = rivals.map((r, i) => ({
    id: `r86-${i}`,
    shortName: r.name,
    color: r.color,
    secondary: '#171720',
    accent: '#facc15',
    number: r.num,
    totalDist: r.dist,
    baseSkill: r.skill,
    compound: i % 2 === 0 ? 'S' : 'M',
    nextCompound: 'M',
    tyreWear: 88 - i * 2,
    condition: 96,
    paceMode: 'normal',
    batteryActive: false,
    batteryCharge: 85,
    inPit: false,
    pitRequested: false,
    pitTimer: 0,
    pitStops: 0,
    position: i + 1,
  }));

  list.push({
    id: 'p1',
    isPlayer: true,
    shortName: 'TÚ (1986)',
    color: PROLOGUE_1986_LIVERY.primaryColor,
    secondary: PROLOGUE_1986_LIVERY.secondaryColor,
    accent: PROLOGUE_1986_LIVERY.accentColor,
    number: '27',
    totalDist: 1.09,
    baseSkill: 88,
    compound: 'S',
    nextCompound: 'M',
    tyreWear: 90,
    condition: 96,
    paceMode: 'normal',
    batteryActive: false,
    batteryCharge: 100,
    inPit: false,
    pitRequested: false,
    pitTimer: 0,
    pitStops: 0,
    position: 4,
  });

  list.sort((a, b) => b.totalDist - a.totalDist);
  list.forEach((c, idx) => {
    c.position = idx + 1;
  });
  return list;
}

export function Prologue1986Screen() {
  const { open2026TabletOffer, setView, selectedDiscipline, account } = useGame();
  const [stage, setStage] = useState<PrologueStage>('race_80s');
  const [cars, setCars] = useState<RetroCar[]>(() => buildRetro1986Grid());
  const [speedMult, setSpeedMult] = useState<1 | 2 | 4>(1);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [camMode, setCamMode] = useState<CameraMode3D>('satelite');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [crashStageSec, setCrashStageSec] = useState(0);

  const speedRef = useRef(speedMult);
  speedRef.current = speedMult;

  const monzaCircuit = CIRCUITS_CALENDAR[0];
  const disciplineInfo = DISCIPLINES_CONFIG[selectedDiscipline];

  // Bucle de carrera real de 1986 con interfaz moderna (hasta los ~36s -> Safety Car)
  useEffect(() => {
    if (stage !== 'race_80s') return;
    const baseLapRate = 0.145;

    const timer = window.setInterval(() => {
      const dtSim = 0.06 * speedRef.current;
      setElapsedSec((prev) => prev + 0.06 * speedRef.current);

      setCars((prev) => {
        const next = prev.map((c) => ({ ...c }));
        next.sort((a, b) => b.totalDist - a.totalDist);

        for (let i = 0; i < next.length; i++) {
          const car = next[i];
          const lapFrac = ((car.totalDist % 1) + 1) % 1;

          if (car.pitRequested && !car.inPit && lapFrac > 0.78) {
            car.inPit = true;
            car.pitRequested = false;
            car.pitTimer = 2.4;
          }

          if (car.inPit) {
            car.pitTimer -= dtSim;
            car.totalDist += baseLapRate * 0.42 * dtSim;
            car.batteryActive = false;
            if (car.pitTimer <= 0) {
              car.inPit = false;
              car.compound = car.nextCompound;
              car.tyreWear = 100;
              car.pitStops += 1;
            }
            continue;
          }

          if (car.isPlayer && car.batteryActive && car.batteryCharge > 3) {
            car.batteryCharge = Math.max(0, car.batteryCharge - dtSim * 8);
          } else {
            car.batteryCharge = Math.min(100, car.batteryCharge + dtSim * 4);
            if (car.isPlayer && car.batteryCharge <= 3) car.batteryActive = false;
          }

          const comp = COMPOUND_META[car.compound];
          const skillFactor = (car.baseSkill - 80) * 0.002;
          const paceBonus =
            car.paceMode === 'empujar' ? 0.016 : car.paceMode === 'conservar' ? -0.012 : 0;
          const boostBonus = car.isPlayer && car.batteryActive && car.batteryCharge > 3 ? 0.02 : 0;

          const lapInc = baseLapRate * (1 + skillFactor + comp.paceBonus + paceBonus + boostBonus) * dtSim;
          car.totalDist += lapInc;
          car.tyreWear = Math.max(12, car.tyreWear - lapInc * comp.wearPerLap);
          car.condition = Math.max(40, car.condition - lapInc * 1.1);
        }

        next.sort((a, b) => b.totalDist - a.totalDist);
        next.forEach((c, idx) => {
          c.position = idx + 1;
        });
        return next;
      });
    }, 60);

    return () => clearInterval(timer);
  }, [stage]);

  // Disparar Safety Car automático tras ~35s de prólogo
  useEffect(() => {
    if (stage === 'race_80s' && elapsedSec >= 35) {
      setStage('safety_car_black');
    }
  }, [stage, elapsedSec]);

  // Secuencia: Negro "SAFETY CAR" (2.0s) -> Animación 3D Accidente + Incendio + Rescate (6.4s) -> Salto a 2026 (2.2s) -> Tablet Lockscreen
  useEffect(() => {
    if (stage === 'safety_car_black') {
      const t = window.setTimeout(() => {
        setCrashStageSec(0);
        setStage('crash_animation');
      }, 2100);
      return () => clearTimeout(t);
    }

    if (stage === 'crash_animation') {
      const interval = window.setInterval(() => {
        setCrashStageSec((s) => s + 0.25);
      }, 250);
      const t = window.setTimeout(() => {
        setStage('jump_2026');
      }, 6500);
      return () => {
        clearInterval(interval);
        clearTimeout(t);
      };
    }

    if (stage === 'jump_2026') {
      const t = window.setTimeout(() => {
        open2026TabletOffer();
      }, 2200);
      return () => clearTimeout(t);
    }
  }, [stage, open2026TabletOffer]);

  const playerCar = cars.find((c) => c.isPlayer) ?? cars[0];
  const leaderDist = cars[0]?.totalDist ?? 1;
  const leaderLap = Math.min(8, Math.max(1, Math.floor(leaderDist)));

  const raceCars3D: RaceCar3DInput[] = useMemo(
    () =>
      cars.map((c) => ({
        id: c.id,
        driverIndex: c.isPlayer ? 1 : undefined,
        shortName: c.shortName,
        position: c.position,
        teamColor: c.color,
        secondaryColor: c.secondary,
        accentColor: c.accent,
        number: c.number,
        progress: ((c.totalDist % 1) + 1) % 1,
        lateralOffset: c.position % 2 === 0 ? 1.2 : -1.2,
        inPit: c.inPit,
        drsActive: Boolean(c.isPlayer && c.batteryActive),
        tyreCompound: c.compound,
        tyreWear: c.tyreWear,
        gapText:
          c.position === 1
            ? 'LÍDER'
            : `+${Math.max(0.05, (leaderDist - c.totalDist) * 68).toFixed(2)}s`,
      })),
    [cars, leaderDist]
  );

  const cars2D: TrackCarMarker[] = useMemo(
    () =>
      cars.map((c) => ({
        id: c.id,
        progress: ((c.totalDist % 1) + 1) % 1,
        color: c.isPlayer ? '#00f7ff' : c.color,
        positionNumber: c.position,
        isPlayer: Boolean(c.isPlayer),
        inPit: c.inPit,
        glow: Boolean(c.isPlayer),
        label: c.isPlayer ? `${c.position}·TÚ #27` : undefined,
      })),
    [cars]
  );

  const updatePlayer = (updater: (c: RetroCar) => RetroCar) => {
    setCars((prev) => prev.map((c) => (c.isPlayer ? updater(c) : c)));
  };

  if (stage === 'safety_car_black') {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="border-2 border-amber-400 bg-amber-500/10 px-10 py-6 space-y-2 shadow-[0_0_50px_rgba(245,158,11,0.3)]">
          <span className="font-label-caps text-xs tracking-[4px] text-amber-300 block">
            MONZA 1986 · BANDERA AMARILLA TOTAL
          </span>
          <h1 className="font-display-lg text-4xl sm:text-6xl text-amber-400 tracking-[6px]">
            SAFETY CAR
          </h1>
          <p className="font-data-mono text-xs text-white/70">
            FALLO CRÍTICO REPORTADO EN CURVA PARABÓLICA...
          </p>
        </div>
      </div>
    );
  }

  if (stage === 'crash_animation') {
    const rescueSubtitle =
      crashStageSec < 1.5
        ? '¡Fallo súbito de suspensión trasera al entrar en la Parabólica! El coche pierde el control hacia el muro...'
        : crashStageSec < 3.6
          ? '¡IMPACTO BRUTAL CONTRA LAS PROTECCIONES! El interior del cockpit y el motor estallan en llamas.'
          : 'El fuego devora el monoplaza #27 mientras el equipo de rescate interviene entre las llamas y extrae al piloto con vida.';

    return (
      <div className="min-h-screen bg-[#05060a] text-white flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-[1200px] w-full mx-auto flex items-center justify-between border-b border-red-500/40 pb-3">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-red-600 text-white font-label-caps text-[10px]">
              BANDERA ROJA · MONZA 1986
            </span>
            <span className="font-headline-md text-sm text-red-300">
              INCIDENTE E INCENDIO EN PARABÓLICA
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStage('jump_2026')}
            className="px-4 py-2 border border-white/25 hover:border-primary-fixed-dim font-label-caps text-[10px] text-white cursor-pointer"
          >
            SALTAR A 2026 →
          </button>
        </div>

        <div className="max-w-[1200px] w-full mx-auto my-auto space-y-4 py-4">
          <div className="relative border border-red-500/50 overflow-hidden shadow-[0_0_50px_rgba(224,6,0,0.28)]">
            <PrologueCrash3D />
            <div className="absolute top-3 left-3 bg-black/80 border border-red-500/50 px-3 py-1.5 font-data-mono text-[11px] text-red-300">
              CÁMARA DE RESCATE · SECTOR 3 · {crashStageSec < 3.5 ? 'FUEGO ACTIVO EN COCKPIT' : 'PILOTO EVACUADO'}
            </div>
          </div>

          <div className="bg-[#0e1017] border border-red-500/40 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="font-label-caps text-[10px] text-amber-400 block">
                RADIO DE EMERGENCIA · CONTROL DE CARRERA
              </span>
              <p className="text-sm sm:text-base text-white mt-1">{rescueSubtitle}</p>
            </div>
            <div className="font-data-mono text-xs text-emerald-400 shrink-0">
              {crashStageSec >= 3.6 ? 'ESTADO: RESCATE COMPLETADO ✓' : 'RESCATE EN CURSO...'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'jump_2026') {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-8 text-center space-y-5">
        <span className="font-label-caps text-xs tracking-[5px] text-primary-fixed-dim">
          MONZA 1986 → PADDOCK 2026
        </span>
        <h1 className="font-display-lg text-5xl sm:text-7xl text-white">AÑO 2026</h1>
        <p className="text-base text-on-surface-variant max-w-xl leading-relaxed">
          Aquel incendio puso fin a tu etapa al volante, pero 40 años después una nueva notificación
          acaba de iluminar tu tablet oficial en {disciplineInfo.title}...
        </p>
        <button
          type="button"
          onClick={open2026TabletOffer}
          className="px-6 py-3 bg-primary-fixed-dim text-on-primary font-label-caps text-xs cursor-pointer"
        >
          ABRIR TABLET DEL MÁNAGER →
        </button>
      </div>
    );
  }

  // ETAPA 1: CARRERA DEL 86 CON LA INTERFAZ ACTUAL DE CARRERA (BOXES, BATERÍA/TURBO, RITMO, 3D SATÉLITE)
  const comp = COMPOUND_META[playerCar.compound];
  const paceIdx = playerCar.paceMode === 'conservar' ? 0 : playerCar.paceMode === 'normal' ? 1 : 2;

  return (
    <div className="min-h-screen bg-[#070913] text-on-surface flex flex-col">
      <header className="h-14 border-b border-outline-variant/35 px-4 sm:px-6 flex items-center justify-between bg-[#0d1220]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="bg-secondary-container text-on-secondary-container px-2.5 py-0.5 font-label-caps text-[10px] shrink-0">
            PRÓLOGO · MONZA 1986
          </span>
          <span className="font-headline-md text-xs sm:text-sm text-primary truncate">
            {account.teamName || 'Monoplaza #27'} · {disciplineInfo.title} · Trazado Histórico
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setStage('safety_car_black')}
            className="px-3 py-1.5 bg-amber-500/20 border border-amber-400 text-amber-300 font-label-caps text-[10px] hover:bg-amber-500/30 cursor-pointer whitespace-nowrap"
          >
            SALTAR AL SAFETY CAR →
          </button>
          <button
            type="button"
            onClick={() => setView('category_select')}
            className="px-3 py-1.5 border border-outline-variant/40 font-label-caps text-[10px] text-on-surface-variant hover:text-primary cursor-pointer"
          >
            VOLVER
          </button>
        </div>
      </header>

      <div className="relative flex-1 w-full bg-[#070913] overflow-hidden">
        {/* Vista 3D Satélite / 2D idéntica a LiveRaceView */}
        <div className="w-full h-[640px] lg:h-[calc(100vh-56px)] relative">
          {viewMode === '3d' ? (
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
                  CARGANDO MONZA 1986 EN 3D SATÉLITE...
                </div>
              }
            >
              <RaceTrack3D
                circuit={monzaCircuit}
                playerLivery={PROLOGUE_1986_LIVERY}
                playerProgress={((playerCar.totalDist % 1) + 1) % 1}
                rivalProgress={((cars[0].totalDist % 1) + 1) % 1}
                drsActive={playerCar.batteryActive}
                raceCars={raceCars3D}
                defaultCamMode="satelite"
                camModeOverride={camMode}
                onCamModeChange={setCamMode}
                focusDriver={1}
                hideCameraDock
                hideTopBadge
                className="w-full h-full border-0"
              />
            </Suspense>
          ) : (
            <div className="w-full h-full bg-[#090d17] flex items-center justify-center p-4 lg:px-[280px]">
              <CircuitTrack2D
                circuit={monzaCircuit}
                cars={cars2D}
                showDetails
                className="w-full max-w-4xl h-auto"
              />
            </div>
          )}
        </div>

        {/* Torre de clasificación izquierda 1986 */}
        <aside className="absolute top-3 left-3 z-20 w-[238px] bg-[#0e1320]/92 border border-outline-variant/45 shadow-2xl hidden md:flex flex-col">
          <div className="grid grid-cols-2 border-b border-outline-variant/40 text-center bg-[#141b2d]">
            <div className="py-2 px-2 border-r border-outline-variant/30">
              <span className="font-headline-md text-[11px] text-white block">MONZA 86</span>
              <span className="font-data-mono text-[10px] text-primary-fixed-dim tabular-nums">
                Vuelta {leaderLap}/8
              </span>
            </div>
            <div className="py-2 px-2">
              <span className="font-headline-md text-[11px] text-white block">PRÓLOGO</span>
              <span className="font-data-mono text-[10px] text-amber-300 tabular-nums">
                {Math.min(35, Math.floor(elapsedSec))}s / 35s
              </span>
            </div>
          </div>

          <div className="divide-y divide-white/[0.05]">
            {cars.map((c) => {
              const cm = COMPOUND_META[c.compound];
              const gap = Math.max(0.05, (leaderDist - c.totalDist) * 68);
              return (
                <div
                  key={c.id}
                  className={`px-2 py-1.5 flex items-center gap-1.5 text-[11px] tabular-nums ${
                    c.isPlayer ? 'bg-white/[0.16] font-bold text-white' : 'text-on-surface'
                  }`}
                >
                  <span className="w-4 text-right font-data-mono text-[10px] text-on-surface-variant">
                    {c.position}
                  </span>
                  <span className="w-1 h-3.5 shrink-0" style={{ backgroundColor: c.color }} />
                  <span className="flex-1 truncate">{c.shortName}</span>
                  <span
                    className="w-3.5 h-3.5 rounded-full text-[8px] font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: cm.color, color: cm.textColor }}
                  >
                    {c.compound}
                  </span>
                  <span className="w-11 text-right font-data-mono text-[10px]">
                    {c.inPit ? 'BOX' : c.position === 1 ? 'Líder' : `+${gap.toFixed(2)}`}
                  </span>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Tarjeta derecha de control de piloto (Boxes, Batería/Turbo, Compuestos, Ritmo) */}
        <aside className="mt-3 md:mt-0 md:absolute md:top-3 md:right-3 z-20 w-full md:w-[272px] px-3 md:px-0 pb-20 md:pb-0">
          <div className="bg-[#101524]/95 border border-primary-fixed-dim p-3.5 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2.5">
              <img
                src={ASSETS.driverMarcus}
                alt="Piloto 1986"
                className="w-10 h-10 object-cover border border-outline-variant/60 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-headline-md text-lg text-white tabular-nums">
                    {playerCar.position}º
                  </span>
                  <span className="font-label-caps text-[9px] text-primary-fixed-dim">
                    VUELTA {Math.max(1, Math.floor(playerCar.totalDist))}
                  </span>
                </div>
                <p className="font-headline-md text-xs text-primary truncate">
                  {playerCar.shortName} · #{playerCar.number}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-label-caps text-on-surface-variant">CONDICIÓN</span>
                <span className="font-data-mono font-bold text-emerald-400 tabular-nums">
                  {Math.round(playerCar.condition)}%
                </span>
              </div>
              <div className="h-1.5 bg-white/10">
                <div className="h-full bg-emerald-400" style={{ width: `${playerCar.condition}%` }} />
              </div>
            </div>

            <div className="flex items-center justify-between bg-[#090d18] border border-outline-variant/30 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-6 h-6 rounded-full font-data-mono text-xs font-extrabold flex items-center justify-center"
                  style={{ backgroundColor: comp.color, color: comp.textColor }}
                >
                  {playerCar.compound}
                </span>
                <div>
                  <span className="font-data-mono text-sm font-bold text-white block tabular-nums">
                    {Math.round(playerCar.tyreWear)}%
                  </span>
                  <span className="font-label-caps text-[8px] text-on-surface-variant">
                    {comp.label}
                  </span>
                </div>
              </div>
              <span className="font-data-mono text-[10px] text-on-surface-variant">
                {playerCar.pitStops} PARADAS
              </span>
            </div>

            {/* Ritmo + Batería */}
            <div className="grid grid-cols-12 gap-1.5 items-center">
              <div className="col-span-7 bg-[#090d18] border border-outline-variant/30 p-1.5">
                <div className="flex items-center justify-between text-[9px] mb-1">
                  <span className="font-label-caps text-on-surface-variant">RITMO</span>
                  <span className="font-label-caps text-primary-fixed-dim">
                    {playerCar.paceMode.toUpperCase()}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayer((c) => ({
                        ...c,
                        paceMode: c.paceMode === 'empujar' ? 'normal' : 'conservar',
                      }))
                    }
                    className="w-7 h-7 bg-white/5 hover:bg-white/15 border border-outline-variant/40 text-white font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <div className="flex-1 flex items-center justify-center gap-1">
                    {[0, 1, 2].map((step) => (
                      <span
                        key={step}
                        className={`w-2 h-2 rounded-full ${
                          step <= paceIdx ? 'bg-amber-400' : 'bg-white/15'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayer((c) => ({
                        ...c,
                        paceMode: c.paceMode === 'conservar' ? 'normal' : 'empujar',
                      }))
                    }
                    className="w-7 h-7 bg-white/5 hover:bg-white/15 border border-outline-variant/40 text-white font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  updatePlayer((c) => ({ ...c, batteryActive: !c.batteryActive }))
                }
                className={`col-span-5 h-full min-h-[50px] border flex flex-col items-center justify-center cursor-pointer transition-colors ${
                  playerCar.batteryActive
                    ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                    : 'bg-[#090d18] border-outline-variant/35 text-on-surface-variant hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-lg leading-none">bolt</span>
                <span className="font-data-mono text-[9px] font-bold mt-0.5 tabular-nums">
                  BATERÍA {Math.round(playerCar.batteryCharge)}%
                </span>
              </button>
            </div>

            {/* Selector de goma + Botón BOXES */}
            <div className="flex items-center gap-1.5">
              <div className="flex border border-outline-variant/40 bg-[#090d18]">
                {(['S', 'M', 'H'] as CompoundId[]).map((cmp) => (
                  <button
                    key={cmp}
                    type="button"
                    onClick={() => updatePlayer((c) => ({ ...c, nextCompound: cmp }))}
                    className={`w-7 h-8 font-data-mono text-[11px] font-bold cursor-pointer ${
                      playerCar.nextCompound === cmp ? 'ring-1 ring-inset ring-white' : 'opacity-60'
                    }`}
                    style={{
                      backgroundColor:
                        playerCar.nextCompound === cmp ? COMPOUND_META[cmp].color : 'transparent',
                      color:
                        playerCar.nextCompound === cmp ? COMPOUND_META[cmp].textColor : '#9ca3af',
                    }}
                  >
                    {cmp}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  updatePlayer((c) => ({
                    ...c,
                    pitRequested: c.inPit ? false : !c.pitRequested,
                  }))
                }
                className={`flex-1 h-8 font-headline-md text-[11px] tracking-wider cursor-pointer ${
                  playerCar.inPit
                    ? 'bg-amber-500 text-slate-950'
                    : playerCar.pitRequested
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#94b828] hover:bg-[#a6ce2e] text-slate-950'
                }`}
              >
                {playerCar.inPit ? 'EN BOXES...' : playerCar.pitRequested ? 'BOXES LISTO ✓' : 'BOXES'}
              </button>
            </div>
          </div>
        </aside>

        {/* Dock inferior estilo broadcast */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 bg-[#101524]/95 border border-outline-variant/50 px-3 py-1.5 flex items-center gap-2 shadow-2xl">
          <div className="flex border border-outline-variant/40 bg-[#090d18]">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-2.5 py-1.5 font-label-caps text-[9px] cursor-pointer ${
                viewMode === '3d' ? 'bg-primary-fixed-dim text-on-primary' : 'text-on-surface-variant'
              }`}
            >
              3D SATÉLITE
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1.5 font-label-caps text-[9px] cursor-pointer ${
                viewMode === '2d' ? 'bg-primary-fixed-dim text-on-primary' : 'text-on-surface-variant'
              }`}
            >
              MAPA 2D
            </button>
          </div>

          {viewMode === '3d' && (
            <div className="flex items-center gap-1 border border-outline-variant/35 bg-[#090d18] px-1 py-0.5">
              {(
                [
                  { id: 'satelite', label: 'SATÉLITE' },
                  { id: 'seguir', label: 'SEGUIR' },
                  { id: 'helicoptero', label: 'HELI' },
                  { id: 'libre', label: 'LIBRE' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCamMode(m.id)}
                  className={`px-2 py-1 font-label-caps text-[9px] cursor-pointer ${
                    camMode === m.id
                      ? 'bg-primary-fixed-dim/25 text-primary-fixed-dim'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1 border border-outline-variant/40 bg-[#151c2f] px-2 py-1">
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeedMult(spd)}
                className={`px-2 py-1 font-data-mono text-[10px] font-bold cursor-pointer ${
                  speedMult === spd ? 'bg-secondary-container text-white' : 'text-on-surface-variant'
                }`}
              >
                {spd}X
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
