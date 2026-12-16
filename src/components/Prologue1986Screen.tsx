import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ASSETS, CIRCUITS_CALENDAR, DISCIPLINES_CONFIG } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { CarLivery, DisciplineId } from '../types';
import { CircuitTrack2D, TrackCarMarker } from './CircuitTrack2D';
import { PrologueCrash3D } from './PrologueCrash3D';
import type { CameraMode3D, RaceCar3DInput } from './RaceTrack3D';

const RaceTrack3D = lazy(() =>
  import('./RaceTrack3D').then((m) => ({ default: m.RaceTrack3D }))
);

type PrologueStage = 'race_80s' | 'safety_car_black' | 'crash_animation' | 'jump_2026';
type CompoundId = 'S' | 'M' | 'H' | 'W';
type PaceMode = 'conservar' | 'normal' | 'empujar';

const COMPOUND_META: Record<
  CompoundId,
  { label: string; color: string; textColor: string; paceBonus: number; wearPerLap: number }
> = {
  S: { label: 'BLANDO', color: '#ef4444', textColor: '#ffffff', paceBonus: 0.02, wearPerLap: 9.0 },
  M: { label: 'MEDIO', color: '#f59e0b', textColor: '#0f172a', paceBonus: 0.008, wearPerLap: 6.0 },
  H: { label: 'DURO', color: '#e2e8f0', textColor: '#0f172a', paceBonus: -0.005, wearPerLap: 4.0 },
  W: { label: 'LLUVIA', color: '#0ea5e9', textColor: '#ffffff', paceBonus: 0.015, wearPerLap: 3.6 },
};

interface PrologueProfile {
  circuitId: string;
  eraTag: string;
  shortTag: string;
  yearLabel: string;
  trackLabel: string;
  weather: 'soleado' | 'nublado' | 'lluvia';
  nightFactor: number;
  livery: CarLivery;
  blackHeader: string;
  blackTitle: string;
  blackSub: string;
  redFlagBadge: string;
  redFlagTitle: string;
  camStatusActive: string;
  camStatusDone: string;
  subStage1: string;
  subStage2: string;
  subStage3: string;
  jumpLabel: string;
  jumpBody: string;
  rivals: { name: string; num: string; color: string; skill: number; dist: number }[];
  defaultCompound: CompoundId;
  allowedCompounds: CompoundId[];
}

const PROLOGUE_PROFILES: Record<DisciplineId, PrologueProfile> = {
  monoplazas: {
    circuitId: 'italia',
    eraTag: 'PRÓLOGO · ITALIA 1986',
    shortTag: 'ITALIA 86',
    yearLabel: '1986',
    trackLabel: 'Trazado Clásico de Velocidad',
    weather: 'soleado',
    nightFactor: 0,
    livery: {
      primaryColor: '#d90400',
      secondaryColor: '#14141c',
      accentColor: '#ffdd50',
      number: '27',
      finish: 'brillo',
    },
    blackHeader: 'ITALIA 1986 · BANDERA AMARILLA TOTAL',
    blackTitle: 'SAFETY CAR',
    blackSub: 'FALLO CRÍTICO REPORTADO EN CURVA PARABÓLICA...',
    redFlagBadge: 'BANDERA ROJA · ITALIA 1986',
    redFlagTitle: 'INCIDENTE E INCENDIO EN PARABÓLICA',
    camStatusActive: 'FUEGO ACTIVO EN COCKPIT',
    camStatusDone: 'PILOTO EVACUADO',
    subStage1:
      '¡Fallo súbito de suspensión trasera al entrar en la Parabólica! El coche pierde el control hacia el muro...',
    subStage2:
      '¡IMPACTO BRUTAL CONTRA LAS PROTECCIONES! El interior del cockpit y el motor estallan en llamas.',
    subStage3:
      'El fuego devora el monoplaza #27 mientras el equipo de rescate interviene entre las llamas y extrae al piloto con vida.',
    jumpLabel: 'ITALIA 1986 → PADDOCK 2026',
    jumpBody:
      'Aquel incendio puso fin a tu etapa al volante, pero 40 años después una nueva notificación acaba de iluminar tu tablet oficial en Monoplazas...',
    rivals: [
      { name: 'Prost', num: '1', color: '#f8fafc', skill: 90, dist: 1.18 },
      { name: 'Senna', num: '12', color: '#111827', skill: 92, dist: 1.15 },
      { name: 'Piquet', num: '6', color: '#facc15', skill: 89, dist: 1.11 },
      { name: 'Mansell', num: '5', color: '#2563eb', skill: 88, dist: 1.07 },
      { name: 'Alboreto', num: '28', color: '#b91c1c', skill: 85, dist: 1.01 },
      { name: 'Berger', num: '20', color: '#10b981', skill: 84, dist: 0.96 },
      { name: 'Rosberg', num: '2', color: '#cbd5e1', skill: 83, dist: 0.92 },
      { name: 'Patrese', num: '7', color: '#0284c7', skill: 81, dist: 0.88 },
    ],
    defaultCompound: 'S',
    allowedCompounds: ['S', 'M', 'H'],
  },
  gt: {
    circuitId: 'alemania_estadio',
    eraTag: 'PRÓLOGO · ALEMANIA 1994',
    shortTag: 'ALEMANIA 94',
    yearLabel: '1994',
    trackLabel: 'Copa Clásica Turismos · Lluvia',
    weather: 'lluvia',
    nightFactor: 0,
    livery: {
      primaryColor: '#1d4ed8',
      secondaryColor: '#f8fafc',
      accentColor: '#facc15',
      number: '94',
      finish: 'brillo',
    },
    blackHeader: 'ALEMANIA 1994 · DILUVIO EN PISTA',
    blackTitle: 'BANDERA ROJA GT',
    blackSub: 'AQUAPLANING MÚLTIPLE EN EL ARCO DEL ESTADIO...',
    redFlagBadge: 'BANDERA ROJA GT · ALEMANIA 1994',
    redFlagTitle: 'AQUAPLANING BAJO TORMENTA · TURISMO #94',
    camStatusActive: 'ASISTENCIA GT EN CAMINO',
    camStatusDone: 'PILOTO RESCATADO DEL TURISMO',
    subStage1:
      '¡La tormenta inunda la trazada! El Turismo #94 pierde adherencia total sobre un charco en plena frenada...',
    subStage2:
      '¡IMPACTO LATERAL CONTRA LAS BARRERAS! Las asistencias y el coche de rescate salen bajo la lluvia.',
    subStage3:
      'Los comisarios abren la puerta del turismo accidentado y ponen a salvo al piloto entre la densa cortina de agua.',
    jumpLabel: 'ALEMANIA 1994 → BOXES GT 2026',
    jumpBody:
      'Aquel golpe bajo el diluvio cerró tu ciclo al volante, pero en 2026 recibes una oferta urgente para dirigir tu propio equipo de GT & Turismos.',
    rivals: [
      { name: 'Larini', num: '8', color: '#dc2626', skill: 90, dist: 1.18 },
      { name: 'Ludwig', num: '1', color: '#111827', skill: 91, dist: 1.15 },
      { name: 'Schneider', num: '14', color: '#cbd5e1', skill: 89, dist: 1.11 },
      { name: 'Nannini', num: '7', color: '#b91c1c', skill: 88, dist: 1.07 },
      { name: 'Cecotto', num: '4', color: '#f8fafc', skill: 86, dist: 1.01 },
      { name: 'Winkelhock', num: '9', color: '#2563eb', skill: 84, dist: 0.96 },
      { name: 'Soper', num: '15', color: '#0284c7', skill: 83, dist: 0.92 },
      { name: 'Asch', num: '18', color: '#facc15', skill: 81, dist: 0.88 },
    ],
    defaultCompound: 'W',
    allowedCompounds: ['H', 'W'],
  },
  resistencia: {
    circuitId: 'francia_24h',
    eraTag: 'PRÓLOGO · 24H 1999',
    shortTag: '24H · 1999',
    yearLabel: '1999',
    trackLabel: 'Clásico Nocturno de Resistencia',
    weather: 'nublado',
    nightFactor: 1,
    livery: {
      primaryColor: '#e2e8f0',
      secondaryColor: '#0f172a',
      accentColor: '#00f7ff',
      number: '99',
      finish: 'brillo',
    },
    blackHeader: '24H DE FRANCIA 1999 · SESIÓN NOCTURNA',
    blackTitle: 'INCIDENTE 24H',
    blackSub: 'PÉRDIDA DE CARGA AERODINÁMICA EN RECTA DE MADRUGADA...',
    redFlagBadge: 'SAFETY CAR NOCTURNO · 24H 1999',
    redFlagTitle: 'SALIDA DE PISTA A ALTA VELOCIDAD · PROTOTIPO #99',
    camStatusActive: 'RESCATE NOCTURNO EN SECTOR 2',
    camStatusDone: 'PILOTO EXTRAÍDO DEL PROTOTIPO',
    subStage1:
      '03:40 de la madrugada: el prototipo #99 despega levemente en el rasante de la recta larga bajo los focos...',
    subStage2:
      '¡COLISIÓN CONTRA LAS PROTECCIONES EN LA CHICANE! El equipo médico acude de inmediato en la oscuridad.',
    subStage3:
      'Los comisarios iluminan la cabina cerrada del prototipo y extraen ileso al piloto tras el impacto.',
    jumpLabel: 'FRANCIA 1999 → MURO 24H 2026',
    jumpBody:
      'La noche de 1999 te apartó del cockpit, pero hoy en 2026 una escudería histórica de Resistencia reclama tu liderazgo desde el muro.',
    rivals: [
      { name: 'Kristensen', num: '17', color: '#111827', skill: 92, dist: 1.18 },
      { name: 'Brundle', num: '2', color: '#dc2626', skill: 90, dist: 1.15 },
      { name: 'Pirro', num: '8', color: '#cbd5e1', skill: 89, dist: 1.11 },
      { name: 'Alboreto', num: '7', color: '#94a3b8', skill: 88, dist: 1.07 },
      { name: 'Dalmas', num: '15', color: '#2563eb', skill: 86, dist: 1.01 },
      { name: 'Soper', num: '16', color: '#f8fafc', skill: 84, dist: 0.96 },
      { name: 'Martini', num: '10', color: '#10b981', skill: 83, dist: 0.92 },
      { name: 'Katayama', num: '3', color: '#b91c1c', skill: 81, dist: 0.88 },
    ],
    defaultCompound: 'M',
    allowedCompounds: ['S', 'M', 'H'],
  },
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

function buildRetroGrid(profile: PrologueProfile): RetroCar[] {
  const list: RetroCar[] = profile.rivals.map((r, i) => ({
    id: `r86-${i}`,
    shortName: r.name,
    color: r.color,
    secondary: '#171720',
    accent: '#facc15',
    number: r.num,
    totalDist: r.dist,
    baseSkill: r.skill,
    compound:
      profile.weather === 'lluvia'
        ? 'W'
        : i % 2 === 0
          ? profile.allowedCompounds[0]
          : profile.allowedCompounds[Math.min(1, profile.allowedCompounds.length - 1)],
    nextCompound: profile.defaultCompound,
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
    shortName: `TÚ (${profile.yearLabel})`,
    color: profile.livery.primaryColor,
    secondary: profile.livery.secondaryColor,
    accent: profile.livery.accentColor,
    number: profile.livery.number,
    totalDist: 1.09,
    baseSkill: 88,
    compound: profile.defaultCompound,
    nextCompound: profile.defaultCompound,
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
  const { open2026TabletOffer, setView, selectedDiscipline, account, settings } = useGame();
  const profile = PROLOGUE_PROFILES[selectedDiscipline] ?? PROLOGUE_PROFILES.monoplazas;

  const [stage, setStage] = useState<PrologueStage>('race_80s');
  const [cars, setCars] = useState<RetroCar[]>(() => buildRetroGrid(profile));
  const [speedMult, setSpeedMult] = useState<1 | 2 | 3 | 4>(1);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [camMode, setCamMode] = useState<CameraMode3D>(settings.defaultRaceCamera);
  const [showTower, setShowTower] = useState(true);
  const [showMobileTower, setShowMobileTower] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [crashStageSec, setCrashStageSec] = useState(0);

  const speedRef = useRef(speedMult);
  speedRef.current = speedMult;

  const prologueCircuit = useMemo(
    () => CIRCUITS_CALENDAR.find((c) => c.id === profile.circuitId) ?? CIRCUITS_CALENDAR[0],
    [profile.circuitId]
  );
  const disciplineInfo = DISCIPLINES_CONFIG[selectedDiscipline];

  // Bucle de carrera prólogo (hasta los ~35s -> Incidente)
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
          const hardCliffPenalty =
            car.compound === 'H' && car.tyreWear < 50
              ? -0.055 * ((50 - car.tyreWear) / 40)
              : 0;

          const lapInc =
            baseLapRate *
            Math.max(0.65, 1 + skillFactor + comp.paceBonus + paceBonus + boostBonus + hardCliffPenalty) *
            dtSim;
          car.totalDist += lapInc;
          const hardCliffWearMult =
            car.compound === 'H' && car.tyreWear < 50 ? 1.45 : 1.0;
          car.tyreWear = Math.max(12, car.tyreWear - lapInc * comp.wearPerLap * hardCliffWearMult);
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

  // Disparar Incidente automático tras ~35s de prólogo
  useEffect(() => {
    if (stage === 'race_80s' && elapsedSec >= 35) {
      setStage('safety_car_black');
    }
  }, [stage, elapsedSec]);

  // Secuencia: Negro -> Animación 3D Accidente & Rescate (6.5s) -> Salto a 2026 (2.2s) -> Tablet Lockscreen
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
        vehicleDiscipline: selectedDiscipline,
        vehicleTierIndex: selectedDiscipline === 'resistencia' ? 2 : 0,
        gapText:
          c.position === 1
            ? 'LÍDER'
            : `+${Math.max(0.05, (leaderDist - c.totalDist) * 68).toFixed(2)}s`,
      })),
    [cars, leaderDist, selectedDiscipline]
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
        label: c.isPlayer ? `${c.position}·TÚ #${c.number}` : undefined,
      })),
    [cars]
  );

  const updatePlayer = (updater: (c: RetroCar) => RetroCar) => {
    setCars((prev) => prev.map((c) => (c.isPlayer ? updater(c) : c)));
  };

  if (stage === 'safety_car_black') {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6 text-center select-none">
        <div
          className={`border-2 px-10 py-6 space-y-2 ${
            selectedDiscipline === 'gt'
              ? 'border-red-500 bg-red-600/15 shadow-[0_0_50px_rgba(239,68,68,0.35)]'
              : selectedDiscipline === 'resistencia'
                ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_50px_rgba(6,182,212,0.3)]'
                : 'border-amber-400 bg-amber-500/10 shadow-[0_0_50px_rgba(245,158,11,0.3)]'
          }`}
        >
          <span
            className={`font-label-caps text-xs tracking-[4px] block ${
              selectedDiscipline === 'gt'
                ? 'text-red-300'
                : selectedDiscipline === 'resistencia'
                  ? 'text-cyan-300'
                  : 'text-amber-300'
            }`}
          >
            {profile.blackHeader}
          </span>
          <h1
            className={`font-display-lg text-4xl sm:text-6xl tracking-[6px] ${
              selectedDiscipline === 'gt'
                ? 'text-red-400'
                : selectedDiscipline === 'resistencia'
                  ? 'text-cyan-300'
                  : 'text-amber-400'
            }`}
          >
            {profile.blackTitle}
          </h1>
          <p className="font-data-mono text-xs text-white/70">{profile.blackSub}</p>
        </div>
      </div>
    );
  }

  if (stage === 'crash_animation') {
    const rescueSubtitle =
      crashStageSec < 1.5
        ? profile.subStage1
        : crashStageSec < 3.6
          ? profile.subStage2
          : profile.subStage3;

    return (
      <div className="min-h-screen bg-[#05060a] text-white flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-[1200px] w-full mx-auto flex items-center justify-between border-b border-red-500/40 pb-3">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-red-600 text-white font-label-caps text-[10px]">
              {profile.redFlagBadge}
            </span>
            <span className="font-headline-md text-sm text-red-300">{profile.redFlagTitle}</span>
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
            <PrologueCrash3D discipline={selectedDiscipline} />
            <div className="absolute top-3 left-3 bg-black/80 border border-red-500/50 px-3 py-1.5 font-data-mono text-[11px] text-red-300">
              CÁMARA DE RESCATE · SECTOR 3 ·{' '}
              {crashStageSec < 3.5 ? profile.camStatusActive : profile.camStatusDone}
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
          {profile.jumpLabel}
        </span>
        <h1 className="font-display-lg text-5xl sm:text-7xl text-white">AÑO 2026</h1>
        <p className="text-base text-on-surface-variant max-w-xl leading-relaxed">
          {profile.jumpBody}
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

  const comp = COMPOUND_META[playerCar.compound];
  const paceIdx = playerCar.paceMode === 'conservar' ? 0 : playerCar.paceMode === 'normal' ? 1 : 2;

  return (
    <div className="min-h-screen bg-[#070913] text-on-surface flex flex-col">
      <header className="h-14 border-b border-outline-variant/35 px-4 sm:px-6 flex items-center justify-between bg-[#0d1220]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="bg-secondary-container text-on-secondary-container px-2.5 py-0.5 font-label-caps text-[10px] shrink-0">
            {profile.eraTag}
          </span>
          <span className="font-headline-md text-xs sm:text-sm text-primary truncate">
            uRacer Racing Team · Dorsal #{profile.livery.number} · {disciplineInfo.title} ·{' '}
            {profile.trackLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setStage('safety_car_black')}
            className="px-3 py-1.5 bg-amber-500/20 border border-amber-400 text-amber-300 font-label-caps text-[10px] hover:bg-amber-500/30 cursor-pointer whitespace-nowrap"
          >
            SALTAR AL INCIDENTE →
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

      <div className="relative flex-1 w-full bg-[#070913] md:overflow-hidden flex flex-col">
        <div className="w-full h-[38vh] min-h-[220px] md:h-[calc(100vh-56px)] relative shrink-0">
          {viewMode === '3d' ? (
            <Suspense fallback={<div className="w-full h-full bg-[#070913]" />}>
              <RaceTrack3D
                circuit={prologueCircuit}
                discipline={selectedDiscipline}
                seriesTierIndex={0}
                isWideTrack={selectedDiscipline === 'resistencia'}
                weather={profile.weather}
                flashbackMode
                enduranceNightFactor={profile.nightFactor}
                playerLivery={profile.livery}
                playerProgress={((playerCar.totalDist % 1) + 1) % 1}
                rivalProgress={((cars[0].totalDist % 1) + 1) % 1}
                drsActive={playerCar.batteryActive}
                raceCars={raceCars3D}
                defaultCamMode={settings.defaultRaceCamera}
                camModeOverride={camMode}
                onCamModeChange={setCamMode}
                focusDriver={1}
                hideCameraDock
                hideTopBadge
                className="w-full h-full border-0"
              />
            </Suspense>
          ) : (
            <div className="w-full h-full bg-[#130b06] flex items-center justify-center p-4 lg:px-[280px]">
              <CircuitTrack2D
                circuit={prologueCircuit}
                cars={cars2D}
                showDetails
                className="w-full max-w-4xl h-auto"
              />
            </div>
          )}
          {/* Veladura cálida naranja de flashback temporal */}
          <div
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                'radial-gradient(ellipse at 50% 45%, rgba(251,146,60,0.06) 35%, rgba(194,65,12,0.22) 100%), linear-gradient(180deg, rgba(249,115,22,0.18) 0%, rgba(245,158,11,0.04) 42%, rgba(67,20,7,0.14) 100%)',
            }}
          />

          {/* HUD móvil compacto sobre el 3D */}
          <div className="md:hidden absolute top-2 left-2 right-2 z-20 flex items-center justify-between pointer-events-none">
            <div className="bg-[#0e1320]/90 border border-outline-variant/50 px-2.5 py-1 flex items-center gap-2 pointer-events-auto">
              <span className="font-headline-md text-[11px] text-white">{profile.shortTag}</span>
              <span className="font-data-mono text-[10px] text-primary-fixed-dim tabular-nums">
                V{leaderLap}/8
              </span>
              <span className="font-data-mono text-[10px] text-amber-300 tabular-nums">
                {Math.min(35, Math.floor(elapsedSec))}s
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowMobileTower((v) => !v)}
              className="pointer-events-auto bg-[#0e1320]/92 border border-primary-fixed-dim/60 px-2.5 py-1 font-label-caps text-[10px] text-primary-fixed-dim cursor-pointer"
            >
              {showMobileTower ? 'CERRAR POS' : 'POSICIONES'}
            </button>
          </div>
        </div>

        {/* Botón restaurar torre en escritorio */}
        {!showTower && (
          <button
            type="button"
            onClick={() => setShowTower(true)}
            className="hidden md:flex items-center gap-1.5 absolute top-3 left-3 z-20 px-3 py-1.5 bg-[#0e1320]/92 border border-primary-fixed-dim/60 text-primary-fixed-dim font-label-caps text-[10px] cursor-pointer shadow-lg"
          >
            <span className="material-symbols-outlined text-sm">format_list_numbered</span>
            MOSTRAR TORRE
          </button>
        )}

        {/* Torre de clasificación izquierda (escritorio + desplegable móvil) */}
        <aside
          className={`bg-[#0e1320]/95 border border-outline-variant/45 shadow-2xl flex-col z-30 ${
            showMobileTower
              ? 'flex fixed top-16 left-2 right-2 max-h-[65vh] overflow-y-auto md:hidden'
              : showTower
                ? 'hidden md:flex md:absolute md:top-3 md:left-3 md:w-[238px]'
                : 'hidden'
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1 border-b border-outline-variant/35 bg-[#0b101b]">
            <span className="font-label-caps text-[9px] text-primary-fixed-dim">
              TORRE DE TIEMPOS
            </span>
            <button
              type="button"
              onClick={() => {
                setShowTower(false);
                setShowMobileTower(false);
              }}
              className="font-label-caps text-[9px] text-on-surface-variant hover:text-white cursor-pointer"
            >
              OCULTAR ✕
            </button>
          </div>
          <div className="grid grid-cols-2 border-b border-outline-variant/40 text-center bg-[#141b2d]">
            <div className="py-2 px-2 border-r border-outline-variant/30">
              <span className="font-headline-md text-[11px] text-white block">
                {profile.shortTag}
              </span>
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

        {/* Tarjeta derecha de control */}
        <aside className="mt-2 md:mt-0 md:absolute md:top-3 md:right-3 z-20 w-full md:w-[272px] px-2.5 md:px-0 pb-4 md:pb-0">
          <div className="bg-[#101524]/95 border border-primary-fixed-dim p-3.5 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2.5">
              <img
                src={ASSETS.driverMarcus}
                alt="Piloto Prólogo"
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
                  {selectedDiscipline === 'monoplazas' ? 'TURBO' : 'PUSH'} {Math.round(playerCar.batteryCharge)}%
                </span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex border border-outline-variant/40 bg-[#090d18]">
                {profile.allowedCompounds.map((cmp) => (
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
        <div className="relative md:absolute md:bottom-3 md:left-1/2 md:-translate-x-1/2 z-20 mx-2.5 mb-3 md:m-0 bg-[#101524]/95 border border-outline-variant/50 px-2 sm:px-3 py-1.5 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 shadow-2xl">
          <div className="flex border border-outline-variant/40 bg-[#090d18]">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`px-2.5 py-1.5 font-label-caps text-[9px] cursor-pointer ${
                viewMode === '3d' ? 'bg-primary-fixed-dim text-on-primary' : 'text-on-surface-variant'
              }`}
            >
              3D
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`px-2.5 py-1.5 font-label-caps text-[9px] cursor-pointer ${
                viewMode === '2d' ? 'bg-primary-fixed-dim text-on-primary' : 'text-on-surface-variant'
              }`}
            >
              2D
            </button>
          </div>

          {viewMode === '3d' && (
            <div className="flex items-center gap-1 border border-outline-variant/35 bg-[#090d18] px-1 py-0.5">
              {(
                [
                  { id: 'satelite', label: 'SAT' },
                  { id: 'seguir', label: 'COCHE' },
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

          <div className="flex items-center gap-1 border border-outline-variant/40 bg-[#151c2f] px-1.5 py-1">
            {(selectedDiscipline === 'resistencia' ? ([1, 2, 4] as const) : ([1, 3] as const)).map(
              (spd) => (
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
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
