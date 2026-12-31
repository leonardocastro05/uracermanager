import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { OnlineMusicMode } from '../audio/onlineBattlefieldAudio';
import { raceAudioEngine } from '../audio/raceAudioEngine';
import { useGame } from '../context/GameContext';
import { CIRCUITS_CALENDAR } from '../data/circuitsCalendar';
import { getDisciplineCircuits } from '../data/gameData';
import {
  CarLivery,
  LeagueRacePaceMode,
  LeagueRaceResult,
  LeagueRaceSnapshot,
  OnlineLeague,
  TyreCompoundId,
} from '../types';
import {
  deterministicPitBoxT,
  OnlineRaceSnapshotBuffer,
} from '../utils/raceSnapshotBuffer';
import { CircuitTrack2D, TrackCarMarker } from './CircuitTrack2D';
import { OnlineMusicControl } from './OnlineMusicControl';
import type { RaceCar3DInput, RaceSimSnapshot } from './RaceTrack3D';

const RaceTrack3D = React.lazy(() =>
  import('./RaceTrack3D').then((m) => ({ default: m.RaceTrack3D }))
);

function formatCountdownMs(ms: number): string {
  const safe = Math.max(0, ms);
  const h = Math.floor(safe / (1000 * 60 * 60));
  const m = Math.floor((safe / (1000 * 60)) % 60);
  const s = Math.floor((safe / 1000) % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatLapMs(ms: number | null): string {
  if (!ms || ms <= 0) return '—';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toFixed(3).padStart(6, '0')}`;
}

function formatGapMs(gapMs: number, pos: number): string {
  if (pos === 1) return 'LÍDER';
  if (gapMs <= 0) return '+0.000s';
  return `+${(gapMs / 1000).toFixed(3)}s`;
}

function formatLocalDateTime(utcMs: number, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(new Date(utcMs));
  } catch {
    return new Date(utcMs).toLocaleString();
  }
}

const COMPOUND_COLORS: Record<TyreCompoundId, string> = {
  S: '#ef4444',
  M: '#f59e0b',
  H: '#e2e8f0',
  W: '#38bdf8',
};

const WEATHER_META: Record<'soleado' | 'nublado' | 'lluvia', { icon: string; label: string; cls: string }> = {
  soleado: { icon: 'wb_sunny', label: 'Soleado', cls: 'text-amber-300' },
  nublado: { icon: 'cloud', label: 'Nublado', cls: 'text-slate-300' },
  lluvia: { icon: 'rainy', label: 'Lluvia', cls: 'text-sky-300' },
};

const DEFAULT_FALLBACK_LIVERY: CarLivery = {
  primaryColor: '#0284c7',
  secondaryColor: '#0f172a',
  accentColor: '#38bdf8',
  number: '1',
  finish: 'brillo',
};

export function OnlineLiveRaceView({
  league,
  raceId,
  onExit,
  onMusicModeChange,
}: {
  league: OnlineLeague;
  raceId: string;
  onExit: () => void;
  onMusicModeChange?: (mode: OnlineMusicMode) => void;
}) {
  const {
    account,
    settings,
    onlineLeagues,
    serverClockOffsetMs,
    wsConnected,
    liveRaceSnapshot,
    liveRaceEvents,
    lastRaceCommandAck,
    lastRaceFinished,
    lastRaceCancelled,
    joinRaceRoom,
    sendRaceCommand,
    sendLeagueChat,
    subscribeLeagueWs,
    fetchLeagueRaceDetail,
    clearLiveRaceState,
  } = useGame();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [chatDraft, setChatDraft] = useState('');
  const [restSnapshot, setRestSnapshot] = useState<LeagueRaceSnapshot | null>(null);
  const [restResult, setRestResult] = useState<LeagueRaceResult | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [smooth2DPoses, setSmooth2DPoses] = useState<
    Record<string, { progress: number; lateralOffset: number; pitProgress: number; inPit: boolean }>
  >({});

  const bufferRef = useRef<OnlineRaceSnapshotBuffer>(new OnlineRaceSnapshotBuffer());
  const simSnapshotRef = useRef<RaceSimSnapshot | null>(null);
  const viewModeRef = useRef<'3d' | '2d'>(viewMode);
  viewModeRef.current = viewMode;
  const carsRef = useRef<LeagueRaceSnapshot['cars']>([]);

  const liveLeague = onlineLeagues.find((l) => l.id === league.id) ?? league;

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    bufferRef.current.reset(raceId);
    simSnapshotRef.current = null;
    setSmooth2DPoses({});
    const unsubLeague = subscribeLeagueWs(league.id);
    const unsubRace = joinRaceRoom(raceId);
    return () => {
      unsubRace();
      unsubLeague();
    };
  }, [league.id, raceId]);

  useEffect(() => {
    let active = true;
    setLoadingInitial(true);
    setRestSnapshot(null);
    setRestResult(null);
    void fetchLeagueRaceDetail(league.id, raceId)
      .then((data) => {
        if (!active || !data) return;
        if (data.snapshot) setRestSnapshot(data.snapshot);
        if (data.result) setRestResult(data.result);
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, [league.id, raceId]);

  const snapshot =
    liveRaceSnapshot?.race.id === raceId
      ? liveRaceSnapshot
      : restSnapshot?.race.id === raceId
        ? restSnapshot
        : null;

  const race = snapshot?.race ?? liveLeague.nextRace ?? null;
  const status =
    lastRaceFinished?.raceId === raceId
      ? 'finished'
      : lastRaceCancelled?.raceId === raceId
        ? 'cancelled'
        : race?.status ?? 'scheduled';

  const discipline = race?.discipline ?? liveLeague.discipline;
  const circuitId = race?.circuitId ?? liveLeague.nextCircuitId;
  const circuit = useMemo(() => {
    const list = getDisciplineCircuits(discipline);
    return (
      list.find((c) => c.id === circuitId) ??
      CIRCUITS_CALENDAR.find((c) => c.id === circuitId) ??
      list[0]
    );
  }, [discipline, circuitId]);

  const serverNowUtc = nowMs + serverClockOffsetMs;
  const msToStart = race ? Math.max(0, race.scheduledStartAtUtc - serverNowUtc) : 0;

  const musicMode: OnlineMusicMode =
    status === 'running'
      ? 'race'
      : status === 'lobby' && msToStart > 0 && msToStart <= 10_000
        ? 'countdown'
        : 'lobby';

  useEffect(() => {
    onMusicModeChange?.(musicMode);
  }, [musicMode, onMusicModeChange]);

  const cars = snapshot?.cars ?? [];
  carsRef.current = cars;

  // Feed authoritative 2 Hz server snapshots into the client interpolation ring buffer
  useEffect(() => {
    if (!snapshot || snapshot.race.id !== raceId || snapshot.cars.length === 0) return;
    bufferRef.current.push(
      raceId,
      snapshot.race.lastTick ?? 0,
      snapshot.race.simElapsedMs ?? 0,
      snapshot.serverNowUtc ?? Date.now(),
      snapshot.cars
    );
    if (!simSnapshotRef.current) {
      simSnapshotRef.current = bufferRef.current.sample(performance.now());
    }
  }, [
    raceId,
    snapshot?.race.lastTick,
    snapshot?.race.simElapsedMs,
    snapshot?.serverNowUtc,
    snapshot?.cars,
  ]);

  // Handle background tab visibility & reconnect recovery without rubber-banding
  useEffect(() => {
    const onVis = () => {
      bufferRef.current.onVisibilityChange(document.hidden, performance.now());
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (wsConnected) {
      bufferRef.current.onVisibilityChange(false, performance.now());
    }
  }, [wsConnected]);

  // Smooth 60 FPS interpolation loop (zero React re-renders while in 3D mode)
  useEffect(() => {
    if (status !== 'running') return;
    let rafId = 0;
    let last2DUpdate = 0;
    const loop = (nowPerfMs: number) => {
      simSnapshotRef.current = bufferRef.current.sample(nowPerfMs);
      if (viewModeRef.current === '2d' && nowPerfMs - last2DUpdate >= 50) {
        last2DUpdate = nowPerfMs;
        const list = carsRef.current;
        if (list.length > 0) {
          const next: Record<
            string,
            { progress: number; lateralOffset: number; pitProgress: number; inPit: boolean }
          > = {};
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            const pose = bufferRef.current.sampleCarPose(c.userId);
            if (pose) next[c.userId] = pose;
          }
          setSmooth2DPoses(next);
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [status, raceId]);

  const sortedCars = useMemo(
    () => [...cars].sort((a, b) => a.position - b.position),
    [cars]
  );

  const myCar = useMemo(
    () =>
      cars.find(
        (c) =>
          c.managerName.toLowerCase() === account.username.toLowerCase()
      ) ?? null,
    [cars, account.username]
  );

  // Follow the local player's car; spectators follow P1 leader
  const heroCar = myCar ?? sortedCars[0] ?? null;

  // Sync pit stop audio cues (jack lift, 4 stereo wheel guns, fumble retry, drop, green release beep)
  useEffect(() => {
    if (!heroCar || status !== 'running') return;
    raceAudioEngine.syncPitCuesOnly({
      watchedCarId: heroCar.userId,
      muted: !settings.audioEnabled,
      volumePct: settings.sfxVolume,
      inPit: heroCar.inPit,
      pitPhase: heroCar.inPit ? (heroCar.pitPhase === 'none' ? 'entering' : heroCar.pitPhase) : 'none',
      pitStopElapsedSec: heroCar.pitStopElapsedSec,
      pitStopDurationSec: heroCar.pitStopDurationSec,
      pitFumbleWheel: heroCar.pitFumbleWheel,
    });
  }, [
    status,
    settings.audioEnabled,
    settings.sfxVolume,
    heroCar?.userId,
    heroCar?.inPit,
    heroCar?.pitPhase,
    heroCar?.pitStopElapsedSec,
    heroCar?.pitStopDurationSec,
    heroCar?.pitFumbleWheel,
  ]);

  const heroLivery: CarLivery = useMemo(() => {
    if (!heroCar) return DEFAULT_FALLBACK_LIVERY;
    return {
      primaryColor: heroCar.teamColor || '#0284c7',
      secondaryColor: heroCar.secondaryColor || '#0f172a',
      accentColor: heroCar.accentColor || '#f8fafc',
      number: heroCar.number || '1',
      finish: 'brillo',
    };
  }, [
    heroCar?.teamColor,
    heroCar?.secondaryColor,
    heroCar?.accentColor,
    heroCar?.number,
  ]);

  const raceCars3D: RaceCar3DInput[] = useMemo(
    () =>
      sortedCars.map((car) => ({
        id: car.userId,
        driverIndex: heroCar && car.userId === heroCar.userId ? 1 : undefined,
        vehicleDiscipline: discipline,
        shortName: car.teamName.slice(0, 3).toUpperCase(),
        position: car.position,
        teamColor: car.teamColor || '#0284c7',
        secondaryColor: car.secondaryColor || '#181824',
        accentColor: car.accentColor || '#f8fafc',
        number: car.number || String(car.gridPosition),
        progress: car.progress,
        lateralOffset: car.lateralOffset,
        inPit: car.inPit,
        pitPhase: car.inPit ? (car.pitPhase === 'none' ? 'entering' : car.pitPhase) : 'none',
        pitProgress: car.pitProgress,
        pitBoxT: typeof car.pitBoxT === 'number' ? car.pitBoxT : deterministicPitBoxT(car.gridPosition),
        pitStopDurationSec: car.pitStopDurationSec,
        pitStopElapsedSec: car.pitStopElapsedSec,
        pitDoubleStackWait: car.pitDoubleStackWait,
        pitFumbleSec: car.pitFumbleSec,
        pitFumbleWheel: car.pitFumbleWheel,
        drsActive: !car.inPit && !car.finished && car.paceMode === 'empujar',
        tyreCompound: car.compound,
        tyreWear: car.tyreWear,
        gapText: car.finished
          ? 'META'
          : car.inPit
            ? 'BOX'
            : car.position === 1
              ? 'LÍDER'
              : `+${(car.gapMs / 1000).toFixed(1)}s`,
      })),
    [sortedCars, heroCar?.userId, discipline]
  );

  const trackMarkers: TrackCarMarker[] = useMemo(
    () =>
      cars.map((car) => {
        const interp = smooth2DPoses[car.userId];
        return {
          id: car.userId,
          progress: interp?.progress ?? car.progress,
          lateralOffset: interp?.lateralOffset ?? car.lateralOffset,
          pitProgress: interp?.pitProgress ?? car.pitProgress,
          inPit: interp?.inPit ?? car.inPit,
          color: car.teamColor || '#0284c7',
          positionNumber: car.position,
          label: car.number,
          subLabel: car.teamName.slice(0, 3).toUpperCase(),
          isPlayer: car.managerName.toLowerCase() === account.username.toLowerCase(),
          glow: car.managerName.toLowerCase() === account.username.toLowerCase(),
        };
      }),
    [cars, smooth2DPoses, account.username]
  );

  const finishedResult =
    lastRaceFinished?.raceId === raceId
      ? lastRaceFinished.result
      : restResult?.raceId === raceId
        ? restResult
        : liveLeague.recentResults?.find((r) => r.raceId === raceId) ?? null;

  const cancelledReason =
    lastRaceCancelled?.raceId === raceId
      ? lastRaceCancelled.reason
      : race?.cancelReason ?? null;

  const currentWeather = snapshot?.weather ?? 'soleado';
  const weatherMeta = WEATHER_META[currentWeather];
  const currentLeaderLap = sortedCars[0]?.lap ?? 1;
  const totalLaps = race?.totalLaps ?? 15;
  const ack =
    lastRaceCommandAck && lastRaceCommandAck.raceId === raceId
      ? lastRaceCommandAck
      : null;

  const handleExit = () => {
    clearLiveRaceState();
    onExit();
  };

  return (
    <div className="min-h-screen bg-[#070b15] text-slate-100 flex flex-col font-store">
      {/* Cabecera compacta (desktop & móvil) */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <img
            src={liveLeague.logoUrl}
            alt={liveLeague.name}
            className="w-8 h-8 sm:w-10 sm:h-10 object-cover border border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-bold leading-tight">
              <span className="text-sky-400 truncate max-w-[140px] sm:max-w-none">{liveLeague.name}</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-300 whitespace-nowrap">
                R{race?.roundNumber ?? liveLeague.roundNumber}/{liveLeague.totalRounds}
              </span>
              <span className="text-slate-600">·</span>
              <span className={`inline-flex items-center gap-0.5 whitespace-nowrap ${weatherMeta.cls}`}>
                <span className="material-symbols-outlined text-[13px] sm:text-sm">{weatherMeta.icon}</span>
                <span className="hidden sm:inline">{weatherMeta.label}</span>
              </span>
            </div>
            <h1 className="text-sm sm:text-lg font-extrabold text-white truncate leading-tight mt-0.5">
              {circuit.name}
              <span className="hidden sm:inline"> · </span>
              <span className="block sm:inline text-[11px] sm:text-lg font-bold sm:font-extrabold text-slate-300 sm:text-white">
                {status === 'lobby'
                  ? 'Lobby Oficial'
                  : status === 'running'
                    ? `En Vivo · V${Math.min(currentLeaderLap, totalLaps)}/${totalLaps}`
                    : status === 'finished'
                      ? 'Resultados Oficiales'
                      : status === 'cancelled'
                        ? 'Carrera Cancelada'
                        : 'Carrera Programada'}
              </span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <OnlineMusicControl variant="dark" />

          <span
            className={`px-2 py-1 text-[10px] sm:text-[11px] font-bold border whitespace-nowrap ${
              wsConnected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
            }`}
            title={wsConnected ? 'Sincronizado con el servidor' : 'Reconectando...'}
          >
            <span className="sm:hidden">{wsConnected ? 'LIVE' : '...'}</span>
            <span className="hidden sm:inline">{wsConnected ? 'Sincronizado' : 'Reconectando...'}</span>
          </span>

          <button
            type="button"
            onClick={handleExit}
            className="px-2.5 sm:px-4 py-1.5 sm:py-2 min-h-[36px] sm:min-h-[38px] bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] sm:text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <span className="sm:hidden">Salir</span>
            <span className="hidden sm:inline">Volver a la Liga</span>
          </button>
        </div>
      </header>

      {/* Contenido según estado exacto del servidor */}
      <main className="flex-1 p-2.5 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
        {loadingInitial && !snapshot && !finishedResult && !cancelledReason && (
          <div className="py-20 text-center text-slate-400 text-sm">
            Conectando con el servidor oficial de la liga...
          </div>
        )}

        {/* ESTADO: LOBBY O PROGRAMADA (NO SE PUEDE ARRANCAR ANTES DE HORA) */}
        {(status === 'lobby' || status === 'scheduled') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
            <section className="lg:col-span-8 bg-slate-900/90 border border-slate-800 p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-800 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400 block">
                    {status === 'lobby'
                      ? 'Lobby Abierto · Parrilla Sincronizada'
                      : 'Pendiente de apertura de Lobby'}
                  </span>
                  <h2 className="text-lg sm:text-2xl font-extrabold text-white mt-1">
                    Salida Oficial:{' '}
                    {race ? formatLocalDateTime(race.scheduledStartAtUtc) : liveLeague.scheduleTime}
                  </h2>
                  {race && (
                    <p className="text-xs text-slate-400 mt-1">
                      Horario configurado en liga: {liveLeague.scheduleTime} ({race.timezone})
                    </p>
                  )}
                </div>

                <div className="px-4 sm:px-5 py-2.5 sm:py-3 bg-slate-950 border border-amber-500/40 text-center shrink-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
                    Salida en
                  </span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                    {formatCountdownMs(msToStart)}
                  </span>
                </div>
              </div>

              <div className="p-3 sm:p-4 bg-slate-950/70 border border-slate-800 text-xs text-slate-300 space-y-1">
                <p className="font-bold text-slate-100">
                  El servidor arrancará esta carrera automáticamente en el segundo exacto.
                </p>
                <p>
                  No existe botón de inicio anticipado. Si un mánager real no está conectado a la
                  hora fijada, su coche competirá igualmente con su estrategia base.
                </p>
                <p className={liveLeague.members.length < 2 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                  {liveLeague.members.length < 2
                    ? `Aviso: actualmente hay ${liveLeague.members.length} mánager real inscrito. Se requieren al menos 2 jugadores reales; si no, la carrera se cancelará automáticamente (sin bots).`
                    : `${liveLeague.members.length} mánagers reales confirmados en parrilla.`}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-white">
                  Parrilla Real Confirmada ({liveLeague.members.length})
                </h3>
                {liveLeague.members.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">No hay mánagers inscritos aún.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {liveLeague.members.map((m) => {
                      const qEntry = liveLeague.qualyGrid?.find((q) => q.managerName === m.managerName);
                      return (
                        <div
                          key={m.id}
                          className="p-3 bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-2 h-8 shrink-0"
                              style={{ backgroundColor: m.teamColor || '#0284c7' }}
                            />
                            <div className="min-w-0">
                              <span className="text-sm font-bold text-white block truncate">
                                {m.teamName}
                              </span>
                              <span className="text-xs text-slate-400 block truncate">
                                {m.managerName}
                              </span>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-sky-400 tabular-nums shrink-0">
                            {qEntry ? `P${qEntry.position}` : 'Sin qualy'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border border-slate-800 bg-slate-950/60 p-3 sm:p-4">
                <CircuitTrack2D circuit={circuit} cars={[]} className="w-full h-auto max-h-[260px]" />
              </div>
            </section>

            {/* Chat de Lobby */}
            <aside className="lg:col-span-4 bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 flex flex-col gap-3 h-[380px] sm:h-[520px] lg:h-[560px]">
              <div className="border-b border-slate-800 pb-2">
                <h3 className="text-sm font-extrabold text-white">Chat del Lobby</h3>
                <span className="text-[11px] text-slate-400">
                  Mismos mensajes para todos los inscritos
                </span>
              </div>
              <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
                {(liveLeague.chatMessages ?? []).length === 0 ? (
                  <p className="text-slate-500 text-center py-8">
                    Aún no hay mensajes en el lobby.
                  </p>
                ) : (
                  (liveLeague.chatMessages ?? []).map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-2.5 border ${
                        msg.isSystem
                          ? 'bg-amber-950/40 border-amber-800/60 text-amber-200'
                          : 'bg-slate-950 border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <strong className="text-white">{msg.username}</strong>
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p>{msg.text}</p>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const t = chatDraft.trim();
                  if (!t) return;
                  setChatDraft('');
                  await sendLeagueChat(liveLeague.id, t);
                }}
                className="flex gap-2 border-t border-slate-800 pt-2"
              >
                <input
                  type="text"
                  maxLength={240}
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Mensaje al lobby..."
                  className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 text-sm sm:text-xs text-white focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 min-h-[38px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
                >
                  Enviar
                </button>
              </form>
            </aside>
          </div>
        )}

        {/* ESTADO: CARRERA EN VIVO (SERVIDOR AUTORITATIVO + MOTOR 3D COMPARTIDO) */}
        {status === 'running' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 sm:gap-4 items-start">
            {/* Centro (Móvil primero!): Visor 3D/2D + Panel de Órdenes */}
            <section className="order-1 xl:order-2 xl:col-span-6 space-y-3 sm:space-y-4">
              <div className="bg-slate-900/95 border border-slate-800 overflow-hidden">
                {/* Barra superior del visor: estado rápido en móvil + selector 3D / 2D */}
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-slate-950/90">
                  <div className="flex items-center gap-2 min-w-0">
                    {myCar ? (
                      <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] font-bold tabular-nums truncate">
                        <span className="px-1.5 py-0.5 bg-sky-600/30 border border-sky-500/60 text-sky-200">
                          P{myCar.position}
                        </span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: COMPOUND_COLORS[myCar.compound] }}
                        />
                        <span className="text-slate-200">
                          {myCar.compound} {Math.round(myCar.tyreWear)}%
                        </span>
                        <span className="text-amber-300">{Math.round(myCar.fuelLiters)}L</span>
                      </div>
                    ) : (
                      <span className="text-[11px] font-bold text-slate-300 truncate">
                        Modo Espectador · {sortedCars.length} coches
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Modo de vista">
                    <button
                      type="button"
                      onClick={() => setViewMode('3d')}
                      className={`px-2.5 sm:px-3 py-1 min-h-[30px] text-[11px] font-extrabold border cursor-pointer transition-colors ${
                        viewMode === '3d'
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      3D
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('2d')}
                      className={`px-2.5 sm:px-3 py-1 min-h-[30px] text-[11px] font-extrabold border cursor-pointer transition-colors ${
                        viewMode === '2d'
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      Mapa 2D
                    </button>
                  </div>
                </div>

                {/* Lienzo 3D (por defecto) o Mapa 2D interpolado */}
                <div className="relative w-full h-[46vh] min-h-[280px] max-h-[420px] sm:h-[420px] sm:max-h-none xl:h-[500px] bg-[#070913]">
                  {viewMode === '3d' ? (
                    <Suspense
                      fallback={
                        <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                          Cargando circuito 3D...
                        </div>
                      }
                    >
                      <RaceTrack3D
                        circuit={circuit}
                        discipline={discipline}
                        playerLivery={heroLivery}
                        playerTeamName={heroCar?.teamName ?? liveLeague.name}
                        playerProgress={heroCar?.progress ?? 0}
                        drsActive={Boolean(heroCar && !heroCar.inPit && heroCar.paceMode === 'empujar')}
                        raceCars={raceCars3D}
                        defaultCamMode="seguir"
                        weather={currentWeather}
                        quality3D={settings.quality3D}
                        simSnapshotRef={simSnapshotRef}
                        useExactCarLiveries
                        hideTopBadge
                        zoomHudClassName="top-2.5 right-2.5"
                        className="w-full h-full border-0"
                      />
                    </Suspense>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center p-3 sm:p-5 bg-[#090d17]">
                      <CircuitTrack2D
                        circuit={circuit}
                        cars={trackMarkers}
                        className="w-full h-full max-h-full"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Panel de Órdenes al Servidor (cómodo para pulgares en móvil) */}
              {myCar ? (
                <div className="bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 space-y-3.5 sm:space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <div>
                      <span className="text-[10px] sm:text-[11px] font-bold text-sky-400 block">
                        Órdenes de Estrategia (Servidor Autoritativo)
                      </span>
                      <h3 className="text-xs sm:text-sm font-extrabold text-white">
                        Tu coche: P{myCar.position} · Goma {myCar.compound} ({Math.round(myCar.tyreWear)}%) ·{' '}
                        {Math.round(myCar.fuelLiters)}L
                      </h3>
                    </div>
                    {myCar.pitRequested && !myCar.inPit && (
                      <span className="px-2 py-1 text-[10px] sm:text-[11px] font-bold bg-amber-500/20 border border-amber-500/50 text-amber-300">
                        Box solicitado
                      </span>
                    )}
                  </div>

                  <div className="space-y-3 text-xs">
                    {/* Ritmo */}
                    <div>
                      <span className="text-slate-400 font-bold block mb-1.5">Ritmo de carrera</span>
                      <div className="grid grid-cols-3 gap-2">
                        {(['conservar', 'normal', 'empujar'] as LeagueRacePaceMode[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            disabled={myCar.finished}
                            onClick={() => sendRaceCommand(raceId, 'pace_mode', { paceMode: mode })}
                            className={`py-2.5 sm:py-2 min-h-[42px] sm:min-h-[38px] font-bold uppercase border cursor-pointer disabled:opacity-40 text-[11px] sm:text-xs ${
                              myCar.paceMode === mode
                                ? mode === 'empujar'
                                  ? 'bg-rose-600 border-rose-400 text-white'
                                  : mode === 'conservar'
                                    ? 'bg-emerald-600 border-emerald-400 text-white'
                                    : 'bg-sky-600 border-sky-400 text-white'
                                : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Próximo compuesto y combustible (apilado en móvil para botones grandes) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-slate-400 font-bold block mb-1.5">
                          Compuesto próximo Box
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['S', 'M', 'H', 'W'] as TyreCompoundId[]).map((cmp) => (
                            <button
                              key={cmp}
                              type="button"
                              disabled={myCar.finished}
                              onClick={() =>
                                sendRaceCommand(raceId, 'set_next_compound', { compound: cmp })
                              }
                              className={`py-2 min-h-[42px] sm:min-h-[38px] font-extrabold border cursor-pointer disabled:opacity-40 ${
                                myCar.nextCompound === cmp
                                  ? 'bg-white text-slate-950 border-white'
                                  : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'
                              }`}
                            >
                              {cmp}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-400 font-bold block mb-1.5">
                          Repostaje objetivo
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          {([0, 50, 75, 100] as const).map((liters) => (
                            <button
                              key={liters}
                              type="button"
                              disabled={myCar.finished}
                              onClick={() =>
                                sendRaceCommand(raceId, 'set_refuel', {
                                  refuelTargetLiters: liters,
                                })
                              }
                              className={`py-2 min-h-[42px] sm:min-h-[38px] font-bold border cursor-pointer tabular-nums disabled:opacity-40 ${
                                myCar.refuelTargetLiters === liters
                                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                                  : 'bg-slate-950 text-slate-300 border-slate-700 hover:bg-slate-800'
                              }`}
                            >
                              {liters}L
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Pit Request */}
                    <div className="flex items-center gap-2">
                      {!myCar.pitRequested ? (
                        <button
                          type="button"
                          disabled={myCar.finished || myCar.inPit}
                          onClick={() => sendRaceCommand(raceId, 'pit_request')}
                          className="flex-1 py-3 sm:py-2.5 min-h-[44px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold cursor-pointer disabled:opacity-40"
                        >
                          Llamar a Boxes en esta vuelta
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={myCar.finished || myCar.inPit}
                          onClick={() => sendRaceCommand(raceId, 'pit_cancel')}
                          className="flex-1 py-3 sm:py-2.5 min-h-[44px] bg-rose-600 hover:bg-rose-500 text-white font-extrabold cursor-pointer disabled:opacity-40"
                        >
                          Cancelar parada en Boxes
                        </button>
                      )}
                    </div>

                    {ack && (
                      <p
                        className={`text-[11px] font-bold px-2.5 py-1.5 border ${
                          ack.accepted
                            ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300'
                            : 'bg-rose-950/60 border-rose-700 text-rose-300'
                        }`}
                      >
                        {ack.accepted
                          ? `Orden confirmada por servidor (tick ${ack.tick ?? '?'})`
                          : `Rechazada: ${ack.reason ?? ack.code ?? 'error'}`}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 text-xs text-slate-400">
                  Estás viendo esta carrera como espectador. Tu escudería no figura en la parrilla de salida.
                </div>
              )}
            </section>

            {/* Columna izquierda en desktop: Clasificación sincronizada */}
            <section className="order-2 xl:order-1 xl:col-span-3 bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h2 className="text-sm font-extrabold text-white">Clasificación en Vivo</h2>
                <span className="text-[11px] font-bold text-emerald-400 tabular-nums">
                  Tick #{race?.lastTick ?? 0}
                </span>
              </div>

              <div className="space-y-1.5 max-h-[380px] xl:max-h-[680px] overflow-y-auto pr-0.5">
                {sortedCars.map((car) => {
                  const isMe = car.managerName.toLowerCase() === account.username.toLowerCase();
                  return (
                    <div
                      key={car.userId}
                      className={`p-2.5 border text-xs ${
                        isMe
                          ? 'bg-sky-950/60 border-sky-500/70'
                          : 'bg-slate-950/70 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-extrabold text-white tabular-nums w-6 shrink-0">
                            P{car.position}
                          </span>
                          <span
                            className="w-1.5 h-6 shrink-0"
                            style={{ backgroundColor: car.teamColor || '#0284c7' }}
                          />
                          <div className="min-w-0">
                            <span className="font-bold text-white block truncate">
                              {car.teamName} {isMe ? '(TÚ)' : ''}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate">
                              {car.managerName} · V{car.lap}/{totalLaps}
                              {car.wasAbsent ? ' · AUTO' : ''}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <span className="font-bold text-slate-100 block">
                            {car.finished
                              ? 'META'
                              : car.inPit
                                ? 'BOX'
                                : formatGapMs(car.gapMs, car.position)}
                          </span>
                          <div className="flex items-center justify-end gap-1.5 mt-0.5">
                            <span
                              className="w-3 h-3 rounded-full inline-block border border-slate-900"
                              style={{ backgroundColor: COMPOUND_COLORS[car.compound] }}
                              title={`Neumático ${car.compound}`}
                            />
                            <span className="text-[10px] text-slate-300">
                              {Math.round(car.tyreWear)}%
                            </span>
                            <span className="text-[10px] text-amber-300">
                              {Math.round(car.fuelLiters)}L
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Derecha en desktop: Eventos oficiales y chat */}
            <aside className="order-3 xl:order-3 xl:col-span-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-3 sm:gap-4">
              <div className="bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 space-y-2 h-[220px] xl:h-[310px] flex flex-col">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-400 border-b border-slate-800 pb-2">
                  Eventos de Carrera
                </h3>
                <div className="flex-1 overflow-y-auto space-y-1.5 text-xs pr-1">
                  {liveRaceEvents.length === 0 ? (
                    <p className="text-slate-500 py-4 text-center">Sin eventos registrados aún.</p>
                  ) : (
                    [...liveRaceEvents].reverse().map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2 bg-slate-950/80 border border-slate-800 text-slate-200"
                      >
                        <span className="text-[10px] font-bold text-slate-500 block tabular-nums">
                          {Math.floor(ev.simElapsedMs / 1000)}s
                        </span>
                        <p>{ev.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 flex flex-col gap-2 h-[250px] xl:h-[360px]">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 border-b border-slate-800 pb-2">
                  Radio de Liga
                </h3>
                <div className="flex-1 overflow-y-auto space-y-1.5 text-xs pr-1">
                  {(liveLeague.chatMessages ?? []).slice(-30).map((m) => (
                    <div key={m.id}>
                      <strong className="text-white">{m.username}:</strong>{' '}
                      <span className="text-slate-300">{m.text}</span>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const t = chatDraft.trim();
                    if (!t) return;
                    setChatDraft('');
                    await sendLeagueChat(liveLeague.id, t);
                  }}
                  className="flex gap-1.5 border-t border-slate-800 pt-2"
                >
                  <input
                    type="text"
                    maxLength={240}
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Chat en vivo..."
                    className="flex-1 px-2.5 py-2 sm:py-1.5 bg-slate-950 border border-slate-700 text-sm sm:text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-3.5 sm:px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
                  >
                    OK
                  </button>
                </form>
              </div>
            </aside>
          </div>
        )}

        {/* ESTADO: FINALIZADA */}
        {status === 'finished' && (
          <div className="max-w-4xl mx-auto bg-slate-900/95 border border-slate-800 p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 block">
                  Resultados Guardados en Servidor (Una sola vez)
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  Clasificación Oficial · {circuit.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleExit}
                className="px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs cursor-pointer"
              >
                Volver a la Liga
              </button>
            </div>

            {finishedResult ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 px-2">POS</th>
                      <th className="py-2 px-3">ESCUDERÍA / MÁNAGER</th>
                      <th className="py-2 px-2 text-center">BOXES</th>
                      <th className="py-2 px-2 text-right">MEJOR VUELTA</th>
                      <th className="py-2 px-2 text-right">DIF</th>
                      <th className="py-2 px-2 text-right">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {finishedResult.standings.map((st) => (
                      <tr
                        key={st.userId}
                        className={
                          st.managerName.toLowerCase() === account.username.toLowerCase()
                            ? 'bg-sky-950/50'
                            : ''
                        }
                      >
                        <td className="py-2.5 px-2 font-extrabold text-white tabular-nums">
                          #{st.position}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-bold text-white block">
                            {st.teamName}
                            {st.fastestLap ? ' · VR' : ''}
                            {st.wasAbsent ? ' · AUTO' : ''}
                          </span>
                          <span className="text-[11px] text-slate-400">{st.managerName}</span>
                        </td>
                        <td className="py-2.5 px-2 text-center tabular-nums">{st.pitStops}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-sky-300">
                          {formatLapMs(st.bestLapMs)}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          {formatGapMs(st.gapMs, st.position)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-amber-300 tabular-nums">
                          +{st.pointsAwarded}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-300">
                La carrera ha finalizado y los resultados oficiales ya están consolidados en la tabla
                de la liga.
              </p>
            )}
          </div>
        )}

        {/* ESTADO: CANCELADA */}
        {status === 'cancelled' && (
          <div className="max-w-xl mx-auto bg-slate-900/95 border border-rose-500/40 p-5 sm:p-6 space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-400 block">
              Sin bots ni relleno
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">Carrera Cancelada</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {cancelledReason === 'fewer_than_2_players'
                ? 'A la hora oficial de salida había menos de 2 mánagers reales registrados en la liga. Para mantener una competición justa sin bots, la carrera se canceló automáticamente.'
                : cancelledReason === 'league_deleted'
                  ? 'La liga fue eliminada por su creador.'
                  : 'La carrera fue cancelada por el servidor.'}
            </p>
            <button
              type="button"
              onClick={handleExit}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer"
            >
              Volver a la Liga
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
