import React, { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import {
  ONLINE_CIRCUITS,
  PRESET_LEAGUE_LOGOS,
} from '../data/onlineData';
import {
  CommunityRaceRoom,
  DisciplineId,
  OnlineLeague,
  OnlinePreRaceStrategy,
  TyreCompoundId,
} from '../types';
import { OnlineRankedPanel } from './OnlineRankedPanel';

type LeagueSubTab = 'liga' | 'descripcion' | 'comunidad' | 'ranked';

const COMMON_TIMEZONES = [
  'Europe/Madrid',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Mexico_City',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Sao_Paulo',
  'Asia/Tokyo',
  'UTC',
];

const WEEKDAY_OPTIONS: { iso: number; short: string; label: string }[] = [
  { iso: 1, short: 'L', label: 'Lunes' },
  { iso: 2, short: 'M', label: 'Martes' },
  { iso: 3, short: 'X', label: 'Miércoles' },
  { iso: 4, short: 'J', label: 'Jueves' },
  { iso: 5, short: 'V', label: 'Viernes' },
  { iso: 6, short: 'S', label: 'Sábado' },
  { iso: 7, short: 'D', label: 'Domingo' },
];

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid';
  } catch {
    return 'Europe/Madrid';
  }
}

function formatUtcLocalDateTime(utcMs: number, timeZone?: string): string {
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

function formatRaceDaysLabel(days?: number[]): string {
  const list = days && days.length > 0 ? [...days].sort((a, b) => a - b) : [1, 2, 3, 4, 5];
  if (list.length === 5 && list.join(',') === '1,2,3,4,5') return 'L–V';
  if (list.length === 7) return 'Todos los días';
  return list
    .map((d) => WEEKDAY_OPTIONS.find((w) => w.iso === d)?.short ?? '')
    .filter(Boolean)
    .join(', ');
}

function formatCountdownMs(diffMs: number): string {
  const safeDiff = Math.max(0, diffMs);
  const d = Math.floor(safeDiff / (1000 * 60 * 60 * 24));
  const h = Math.floor((safeDiff / (1000 * 60 * 60)) % 24);
  const m = Math.floor((safeDiff / (1000 * 60)) % 60);
  const s = Math.floor((safeDiff / 1000) % 60);
  if (d > 0) {
    return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
  }
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function OnlineLeaguePanel({
  onStartLiveRace,
  onOpenLeagueRace,
}: {
  onStartLiveRace: (payload: {
    kind: 'league' | 'community';
    league?: OnlineLeague;
    room?: CommunityRaceRoom;
  }) => void;
  onOpenLeagueRace: (league: OnlineLeague, raceId: string) => void;
}) {
  const {
    account,
    onlineProfile,
    onlineLeagues,
    communityRooms,
    serverClockOffsetMs,
    joinOnlineLeague,
    leaveOnlineLeague,
    deleteOnlineLeague,
    createOnlineLeague,
    sendLeagueChat,
    saveLeagueStrategy,
    runLeaguePractice,
    runLeagueQualy,
    refreshCommunityRooms,
    sendCommunityChat,
    saveCommunityStrategy,
    runCommunityPractice,
    runCommunityQualy,
    subscribeWsRoom,
    subscribeLeagueWs,
  } = useGame();

  const joinedLeagueId = onlineProfile.joinedLeagueIds[0] ?? null;
  const myLeague = joinedLeagueId
    ? onlineLeagues.find((l) => l.id === joinedLeagueId) ?? null
    : null;

  const [tab, setTab] = useState<LeagueSubTab>(myLeague ? 'liga' : 'liga');
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Creación de liga
  const browserTz = getBrowserTimeZone();
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCountry, setNewCountry] = useState('España');
  const [newTime, setNewTime] = useState('21:00');
  const [newTimezone, setNewTimezone] = useState<string>(browserTz);
  const [newRaceDays, setNewRaceDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [newDisc, setNewDisc] = useState<DisciplineId>('monoplazas');
  const [newLogo, setNewLogo] = useState(PRESET_LEAGUE_LOGOS[0].url);

  // Estrategia pre-carrera
  const [setupAero, setSetupAero] = useState(55);
  const [setupPressure, setSetupPressure] = useState(21.5);
  const [setupSusp, setSetupSusp] = useState(52);
  const [setupGear, setSetupGear] = useState(54);
  const [startCompound, setStartCompound] = useState<TyreCompoundId>('M');
  const [nextCompound, setNextCompound] = useState<TyreCompoundId>('H');
  const [startFuelLiters, setStartFuelLiters] = useState(75);
  const [refuelTargetLiters, setRefuelTargetLiters] = useState(100);
  const [lastPracticeMsg, setLastPracticeMsg] = useState<string | null>(null);

  // Foro de liga y salas comunidad
  const [forumDraft, setForumDraft] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [roomChatDraft, setRoomChatDraft] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (tab === 'comunidad' && communityRooms.length === 0) {
      void refreshCommunityRooms();
    }
  }, [tab, communityRooms.length]);

  useEffect(() => {
    if (!selectedRoomId && communityRooms.length > 0) {
      setSelectedRoomId(communityRooms[0].id);
    }
  }, [selectedRoomId, communityRooms]);

  useEffect(() => {
    if (!myLeague) return;
    return subscribeLeagueWs(myLeague.id);
  }, [myLeague?.id]);

  const activeRoom =
    communityRooms.find((r) => r.id === selectedRoomId) ?? communityRooms[0] ?? null;

  useEffect(() => {
    if (tab !== 'comunidad' || !activeRoom) return;
    return subscribeWsRoom(`community:${activeRoom.id}`);
  }, [tab, activeRoom?.id]);

  const serverNowMs = nowMs + serverClockOffsetMs;
  const leagueCreationFee = onlineProfile.leaguesCreatedCount === 0 ? 5 : 15;

  const buildStrategyPayload = (): Partial<OnlinePreRaceStrategy> => ({
    setup: {
      aero: setupAero,
      tyrePressure: setupPressure,
      suspension: setupSusp,
      gearRatio: setupGear,
    },
    startCompound,
    nextCompound,
    startFuelLiters,
    refuelTargetLiters,
  });

  const nextRace = myLeague?.nextRace ?? null;
  const raceStatus = nextRace?.status ?? 'scheduled';
  const msToLobby = nextRace ? Math.max(0, nextRace.lobbyOpensAtUtc - serverNowMs) : 0;
  const msToStart = nextRace ? Math.max(0, nextRace.scheduledStartAtUtc - serverNowMs) : 0;
  const isLocked5Min = Boolean(
    nextRace && (raceStatus === 'running' || (nextRace.scheduledStartAtUtc - serverNowMs <= 5 * 60 * 1000 && nextRace.scheduledStartAtUtc > serverNowMs))
  );
  const activeSchedule = nextRace
    ? {
        isLocked5Min,
        label:
          raceStatus === 'running'
            ? 'En vivo ahora'
            : raceStatus === 'lobby'
              ? `Lobby abierto · Salida en ${formatCountdownMs(msToStart)}`
              : raceStatus === 'cancelled'
                ? 'Última ronda cancelada (< 2 jugadores)'
                : formatCountdownMs(msToStart),
      }
    : null;
  const timezoneOptions = COMMON_TIMEZONES.includes(newTimezone)
    ? COMMON_TIMEZONES
    : [newTimezone, ...COMMON_TIMEZONES];

  const nextCircuitInfo = myLeague
    ? ONLINE_CIRCUITS.find((c) => c.id === myLeague.nextCircuitId) ?? ONLINE_CIRCUITS[0]
    : ONLINE_CIRCUITS[0];

  const myLeaguePractice = myLeague?.practiceEntries?.find(
    (p) => p.managerName === account.username
  );
  const myLeagueQualy = myLeague?.qualyGrid?.find((q) => q.managerName === account.username);
  const isCreator = Boolean(myLeague && myLeague.creatorName === account.username);

  return (
    <div className="space-y-5 font-store text-slate-900">
      {/* Modal Crear Nueva Liga */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false);
          }}
        >
          <div className="w-full max-w-lg bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_64px_rgba(15,23,42,0.28)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="text-xs font-bold text-sky-700 block">
                  Fundar Campeonato Privado/Público (15 Rondas · L–V)
                </span>
                <h3 className="text-xl font-extrabold text-slate-900">Crear Nueva Liga</h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
                aria-label="Cerrar creación de liga"
              >
                <span className="material-symbols-outlined text-base block">close</span>
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nombre de la Liga
                </label>
                <input
                  type="text"
                  maxLength={44}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Copa Ibérica Pro"
                  className="w-full px-3 py-2 bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Descripción y Reglas
                </label>
                <textarea
                  rows={2}
                  maxLength={220}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Normas, ambiente y horario de juego..."
                  className="w-full px-3 py-2 bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">País</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Hora Fija (en zona)
                  </label>
                  <input
                    type="time"
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Categoría
                  </label>
                  <select
                    value={newDisc}
                    onChange={(e) => setNewDisc(e.target.value as DisciplineId)}
                    className="w-full px-2 py-2 bg-white border border-slate-300 text-sm"
                  >
                    <option value="monoplazas">Monoplazas</option>
                    <option value="gt">GT</option>
                    <option value="resistencia">Hypercar</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Zona horaria de la liga
                  </label>
                  <select
                    value={newTimezone}
                    onChange={(e) => setNewTimezone(e.target.value)}
                    className="w-full px-2 py-2 bg-white border border-slate-300 text-xs"
                  >
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-700 block mb-1">
                    Días de carrera
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {WEEKDAY_OPTIONS.map((wd) => {
                      const selected = newRaceDays.includes(wd.iso);
                      return (
                        <button
                          key={wd.iso}
                          type="button"
                          title={wd.label}
                          onClick={() => {
                            setNewRaceDays((prev) => {
                              if (prev.includes(wd.iso)) {
                                return prev.length > 1 ? prev.filter((d) => d !== wd.iso) : prev;
                              }
                              return [...prev, wd.iso].sort((a, b) => a - b);
                            });
                          }}
                          className={`w-8 h-8 text-xs font-bold border cursor-pointer ${
                            selected
                              ? 'bg-sky-600 border-sky-700 text-white'
                              : 'bg-white border-slate-300 text-slate-600'
                          }`}
                        >
                          {wd.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <span className="text-xs font-bold text-slate-700 block mb-1.5">
                  Emblema Oficial
                </span>
                <div className="flex items-center gap-3">
                  {PRESET_LEAGUE_LOGOS.map((lg) => (
                    <button
                      key={lg.id}
                      type="button"
                      onClick={() => setNewLogo(lg.url)}
                      className={`p-1 border cursor-pointer ${
                        newLogo === lg.url ? 'border-sky-600 ring-2 ring-sky-500/40' : 'border-slate-200'
                      }`}
                    >
                      <img src={lg.url} alt={lg.label} className="w-12 h-12 object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <span className="text-xs text-slate-600">
                Coste fundación: <strong className="text-emerald-700">€{leagueCreationFee}M</strong>
              </span>
              <button
                type="button"
                disabled={
                  busyKey !== null ||
                  newName.trim().length < 3 ||
                  onlineProfile.onlineBudgetM < leagueCreationFee
                }
                onClick={async () => {
                  setBusyKey('create-league');
                  try {
                    const ok = await createOnlineLeague({
                      name: newName.trim(),
                      description: newDesc.trim(),
                      country: newCountry.trim() || 'España',
                      scheduleTime: newTime || '21:00',
                      timezone: newTimezone,
                      raceDays: newRaceDays,
                      discipline: newDisc,
                      logoUrl: newLogo,
                    });
                    if (ok) {
                      setCreateOpen(false);
                      setNewName('');
                      setNewDesc('');
                      setTab('liga');
                    }
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="px-5 py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer disabled:opacity-45"
              >
                Fundar Liga (-€{leagueCreationFee}M)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación luminosa Eliminar Liga */}
      {confirmDeleteOpen && myLeague && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white/95 backdrop-blur-xl border border-white p-6 space-y-4 shadow-2xl">
            <h4 className="text-lg font-extrabold text-rose-700">
              ¿Eliminar "{myLeague.name}" permanentemente?
            </h4>
            <p className="text-sm text-slate-700">
              Esta acción vaciará la liga de la base de datos y expulsará a todos sus participantes.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={async () => {
                  setBusyKey('delete-league');
                  try {
                    const ok = await deleteOnlineLeague(myLeague.id);
                    if (ok) setConfirmDeleteOpen(false);
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
              >
                Eliminar Liga
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subnavegación superior Liga / Descripción / Comunidad / Ranked */}
      <div className="bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('liga')}
            className={`px-4 py-2.5 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              tab === 'liga' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-white/80'
            }`}
          >
            {myLeague ? 'Mi Liga' : 'Buscar Ligas'}
          </button>
          {myLeague && (
            <button
              type="button"
              onClick={() => setTab('descripcion')}
              className={`px-4 py-2.5 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                tab === 'descripcion' ? 'bg-sky-600 text-white' : 'text-slate-700 hover:bg-white/80'
              }`}
            >
              Descripción & Foro ({myLeague.chatMessages?.length ?? 0})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('comunidad')}
            className={`px-4 py-2.5 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              tab === 'comunidad' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-white/80'
            }`}
          >
            Carreras Comunidad 24/7
          </button>
          <button
            type="button"
            onClick={() => setTab('ranked')}
            className={`px-4 py-2.5 min-h-[40px] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              tab === 'ranked' ? 'bg-amber-500 text-slate-950' : 'text-slate-700 hover:bg-white/80'
            }`}
          >
            Ranked Global
          </button>
        </div>

        {!myLeague && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2 min-h-[40px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            + Crear Liga (€{leagueCreationFee}M)
          </button>
        )}
      </div>

      {/* VISTA PRINCIPAL: SIN LIGA (REGLA ESTRICTA DE 1 LIGA MÁXIMO) */}
      {tab === 'liga' && !myLeague && (
        <div className="space-y-4">
          <div className="bg-white/65 backdrop-blur-md border border-white/85 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                Elige tu Liga Competitiva (Máximo 1 por jugador)
              </h3>
              <p className="text-xs text-slate-600">
                En Online solo puedes pertenecer a 1 liga a la vez (15 carreras diarias L–V,
                descanso sábado y domingo). Si deseas cambiar en el futuro, sal primero de la actual.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2.5 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap"
            >
              Crear Mi Propia Liga
            </button>
          </div>

          {onlineLeagues.length === 0 ? (
            <div className="bg-white/80 backdrop-blur-md border border-dashed border-slate-300 p-10 text-center space-y-3 shadow-sm">
              <span className="material-symbols-outlined text-4xl text-slate-400">flag</span>
              <h4 className="text-lg font-extrabold text-slate-900">
                No hay ligas públicas aún
              </h4>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Todas las ligas y parrillas son 100% de jugadores reales (sin bots ni cuentas de
                relleno). Crea la primera liga y comparte el código con tus amigos.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="px-5 py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
              >
                + Fundar la Primera Liga (€{leagueCreationFee}M)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {onlineLeagues.map((lg) => {
                const discLabel =
                  lg.discipline === 'resistencia'
                    ? 'Hypercar'
                    : lg.discipline === 'gt'
                      ? 'GT'
                      : 'Monoplazas';
                const nextCircuit =
                  ONLINE_CIRCUITS.find((c) => c.id === lg.nextCircuitId)?.label ?? 'Baréin';
                const statusBadge = lg.nextRace?.status;
                return (
                  <div
                    key={lg.id}
                    className="bg-white/75 backdrop-blur-md border border-white p-5 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={lg.logoUrl}
                        alt={lg.name}
                        className="w-16 h-16 border border-slate-300 object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-sky-700">
                          <span>{lg.country}</span>
                          <span aria-hidden="true">·</span>
                          <span>{discLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {lg.scheduleTime} ({formatRaceDaysLabel(lg.raceDays)})
                          </span>
                          {statusBadge === 'running' && (
                            <span className="px-1.5 py-0.5 bg-emerald-600 text-white text-[10px]">
                              EN VIVO
                            </span>
                          )}
                          {statusBadge === 'lobby' && (
                            <span className="px-1.5 py-0.5 bg-amber-400 text-slate-950 text-[10px]">
                              LOBBY
                            </span>
                          )}
                        </div>
                        <h4 className="text-lg font-extrabold text-slate-900 truncate">{lg.name}</h4>
                        <p className="text-xs text-slate-600 line-clamp-2">{lg.description}</p>
                        {lg.nextRace && (
                          <p className="text-[11px] font-semibold text-emerald-700">
                            Próxima salida (tu hora): {formatUtcLocalDateTime(lg.nextRace.scheduledStartAtUtc)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80 text-xs">
                      <span className="font-bold text-slate-700">
                        Ronda {lg.roundNumber}/{lg.totalRounds} ({nextCircuit}) · {lg.members.length}{' '}
                        {lg.members.length === 1 ? 'mánager real' : 'mánagers reales'}
                      </span>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={async () => {
                          setBusyKey(`join-${lg.id}`);
                          try {
                            await joinOnlineLeague(lg.id);
                          } finally {
                            setBusyKey(null);
                          }
                        }}
                        className="px-4 py-2 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap"
                      >
                        Unirse a esta Liga
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VISTA PRINCIPAL: DENTRO DE TU LIGA */}
      {tab === 'liga' && myLeague && (
        <div className="space-y-5">
          {/* Banner superior de la liga */}
          <section className="bg-white/75 backdrop-blur-md border border-white shadow-[0_8px_28px_rgba(15,23,42,0.1)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <img
                src={myLeague.logoUrl}
                alt={myLeague.name}
                className="w-16 h-16 sm:w-20 sm:h-20 border-2 border-sky-500/70 object-cover shrink-0 shadow-sm"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-700">
                  <span>Temporada {myLeague.seasonNumber ?? 1}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Ronda {myLeague.roundNumber}/{myLeague.totalRounds} ({nextCircuitInfo.label})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Código: {myLeague.inviteCode}</span>
                  {nextRace && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] uppercase tracking-wider border ${
                          raceStatus === 'running'
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : raceStatus === 'lobby'
                              ? 'bg-amber-400 text-slate-950 border-amber-500'
                              : raceStatus === 'cancelled'
                                ? 'bg-rose-100 text-rose-700 border-rose-300'
                                : 'bg-sky-100 text-sky-800 border-sky-300'
                        }`}
                      >
                        {raceStatus === 'running'
                          ? 'En curso'
                          : raceStatus === 'lobby'
                            ? 'Lobby abierto'
                            : raceStatus === 'finished'
                              ? 'Finalizada'
                              : raceStatus === 'cancelled'
                                ? 'Cancelada'
                                : 'Programada'}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="text-2xl font-extrabold text-slate-900 truncate">
                  {myLeague.name}
                </h2>
                <p className="text-xs font-semibold text-slate-700 tabular-nums">
                  {nextRace ? (
                    <>
                      Próxima salida (tu hora):{' '}
                      <strong className="text-slate-900">
                        {formatUtcLocalDateTime(nextRace.scheduledStartAtUtc)}
                      </strong>{' '}
                      · <strong className="text-emerald-700">{activeSchedule?.label}</strong>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        Horario oficial: {myLeague.scheduleTime} ({nextRace.timezone}) ·{' '}
                        {formatRaceDaysLabel(myLeague.raceDays)} · Lobby abre 10 min antes
                      </span>
                    </>
                  ) : (
                    <>
                      Programación pendiente ({myLeague.scheduleTime} ·{' '}
                      {myLeague.timezone ?? 'Europe/Madrid'})
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setTab('descripcion')}
                className="px-4 py-2.5 min-h-[42px] bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs cursor-pointer whitespace-nowrap"
              >
                Foro & Info
              </button>
              {nextRace && raceStatus === 'running' && (
                <button
                  type="button"
                  onClick={() => onOpenLeagueRace(myLeague, nextRace.id)}
                  className="px-5 py-2.5 min-h-[42px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap shadow-md"
                >
                  Ver Carrera en Vivo
                </button>
              )}
              {nextRace && raceStatus === 'lobby' && (
                <button
                  type="button"
                  onClick={() => onOpenLeagueRace(myLeague, nextRace.id)}
                  className="px-5 py-2.5 min-h-[42px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer whitespace-nowrap shadow-md"
                >
                  Entrar al Lobby ({formatCountdownMs(msToStart)})
                </button>
              )}
              {(!nextRace || (raceStatus !== 'running' && raceStatus !== 'lobby')) && (
                <button
                  type="button"
                  disabled
                  title="La carrera solo arranca automáticamente a la hora fijada por la liga"
                  className="px-5 py-2.5 min-h-[42px] bg-slate-200 border border-slate-300 text-slate-600 font-extrabold text-xs cursor-not-allowed whitespace-nowrap"
                >
                  {nextRace
                    ? `Lobby abre en ${formatCountdownMs(msToLobby)}`
                    : 'Sin carrera programada'}
                </button>
              )}
            </div>
          </section>

          {myLeague.members.length < 2 && (
            <div className="bg-amber-50 border border-amber-300 p-3.5 text-xs font-semibold text-amber-900">
              Esta liga tiene actualmente {myLeague.members.length} mánager real. Se necesitan al
              menos <strong>2 jugadores reales</strong> a la hora oficial de salida o la carrera se
              cancelará automáticamente (sin bots ni relleno). Código de invitación:{' '}
              <strong>{myLeague.inviteCode}</strong>
            </div>
          )}

          {myLeague.lastChampionBanner && (
            <div className="bg-amber-50 border border-amber-300 p-4 text-sm font-bold text-amber-900">
              {myLeague.lastChampionBanner}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Izquierda: Clasificación de la Liga */}
            <section className="xl:col-span-7 bg-white/75 backdrop-blur-md border border-white shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                <h3 className="text-lg font-extrabold text-slate-900">
                  Clasificación de la Liga ({myLeague.members.length} Escuderías)
                </h3>
                <span className="text-xs font-bold text-sky-700">1 Piloto Titular por equipo</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[480px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-bold">
                      <th className="py-2 px-2.5">POS</th>
                      <th className="py-2 px-3">ESCUDERÍA / MÁNAGER</th>
                      <th className="py-2 px-2 text-center">V</th>
                      <th className="py-2 px-2 text-center">POD</th>
                      <th className="py-2 px-2 text-right">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {[...myLeague.members]
                      .sort((a, b) => b.points - a.points || b.wins - a.wins)
                      .map((m, idx) => {
                        const isMe = m.managerName === account.username || m.isPlayer;
                        return (
                          <tr key={m.id} className={isMe ? 'bg-sky-100/80' : ''}>
                            <td className="py-2.5 px-2.5 font-extrabold tabular-nums">#{idx + 1}</td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-1.5 h-5 shrink-0"
                                  style={{ backgroundColor: m.teamColor || '#0284c7' }}
                                />
                                <div>
                                  <span className="font-bold text-slate-900 block">
                                    {m.teamName} {isMe ? '(TÚ)' : ''}
                                  </span>
                                  <span className="text-[11px] text-slate-500">{m.managerName}</span>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold tabular-nums">{m.wins}</td>
                            <td className="py-2.5 px-2 text-center font-bold tabular-nums">{m.podiums}</td>
                            <td className="py-2.5 px-2 text-right font-extrabold text-sky-700 tabular-nums">
                              {m.points}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* Calendario rápido de 15 rondas */}
              <div className="pt-2 space-y-2">
                <span className="text-xs font-bold text-slate-600 block">
                  Calendario de Temporada (15 Rondas · 5 Circuitos Oficiales)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: myLeague.totalRounds }, (_, i) => {
                    const r = i + 1;
                    const cMeta = ONLINE_CIRCUITS[i % ONLINE_CIRCUITS.length];
                    const active = r === myLeague.roundNumber;
                    const done = r < myLeague.roundNumber;
                    return (
                      <span
                        key={r}
                        className={`px-2 py-1 text-[11px] font-bold border tabular-nums ${
                          active
                            ? 'bg-sky-600 border-sky-700 text-white'
                            : done
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        R{r} {cMeta.label.slice(0, 4)}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Resultados oficiales recientes */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <span className="text-xs font-bold text-slate-700 block">
                  Resultados Oficiales Recientes
                </span>
                {!myLeague.recentResults || myLeague.recentResults.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Aún no se ha completado ninguna carrera oficial en esta liga.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {myLeague.recentResults.slice(0, 5).map((res) => {
                      const cLabel =
                        ONLINE_CIRCUITS.find((c) => c.id === res.circuitId)?.label ?? res.circuitId;
                      const winner = res.standings[0];
                      return (
                        <div
                          key={res.raceId}
                          className="p-2.5 bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <strong className="text-slate-900">
                              T{res.seasonNumber} R{res.roundNumber} · {cLabel}
                            </strong>
                            <span className="text-[11px] text-slate-500 block">
                              {formatUtcLocalDateTime(res.finishedAtUtc)}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            {winner && (
                              <span className="font-bold text-emerald-700">
                                Ganador: {winner.teamName} ({winner.managerName})
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenLeagueRace(myLeague, res.raceId)}
                              className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold text-[11px] cursor-pointer"
                            >
                              Ver Acta
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Derecha: Pre-Carrera (Setup bloqueable 5m antes, 3 Prácticas y Qualy 1 vuelta) */}
            <section className="xl:col-span-5 bg-white/75 backdrop-blur-md border border-white shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-4">
              <div className="border-b border-slate-200 pb-2.5">
                <span className="text-xs font-bold text-sky-700 block">
                  Paddock {nextCircuitInfo.label} · Ronda {myLeague.roundNumber}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Reglaje, 3 Prácticas y Qualy (1 Vuelta)
                </h3>
              </div>

              {activeSchedule?.isLocked5Min && (
                <div className="p-3 bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900">
                  Faltan menos de 5 minutos para la salida: setups y estrategias bloqueados para
                  sincronización de parrilla.
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Aero: {setupAero}%</span>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    disabled={activeSchedule?.isLocked5Min}
                    value={setupAero}
                    onChange={(e) => setSetupAero(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Presión: {setupPressure.toFixed(1)}</span>
                  <input
                    type="range"
                    min={18}
                    max={25}
                    step={0.5}
                    disabled={activeSchedule?.isLocked5Min}
                    value={setupPressure}
                    onChange={(e) => setSetupPressure(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Suspensión: {setupSusp}%</span>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    disabled={activeSchedule?.isLocked5Min}
                    value={setupSusp}
                    onChange={(e) => setSetupSusp(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Marchas: {setupGear}%</span>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    disabled={activeSchedule?.isLocked5Min}
                    value={setupGear}
                    onChange={(e) => setSetupGear(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="font-bold text-slate-700 block mb-1">Goma Salida / Box</span>
                  <div className="flex gap-1">
                    {(['S', 'M', 'H', 'W'] as TyreCompoundId[]).map((cmp) => (
                      <button
                        key={cmp}
                        type="button"
                        disabled={activeSchedule?.isLocked5Min}
                        onClick={() => setStartCompound(cmp)}
                        className={`w-8 h-8 font-bold border cursor-pointer ${
                          startCompound === cmp
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {cmp}
                      </button>
                    ))}
                    <span className="self-center px-1 text-slate-400">→</span>
                    {(['M', 'H'] as TyreCompoundId[]).map((cmp) => (
                      <button
                        key={`nx-${cmp}`}
                        type="button"
                        disabled={activeSchedule?.isLocked5Min}
                        onClick={() => setNextCompound(cmp)}
                        className={`w-8 h-8 font-bold border cursor-pointer ${
                          nextCompound === cmp
                            ? 'bg-sky-600 text-white border-sky-700'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {cmp}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="font-bold text-slate-700 block mb-1">Combustible Salida</span>
                  <div className="flex gap-1">
                    {[55, 75, 100].map((l) => (
                      <button
                        key={l}
                        type="button"
                        disabled={activeSchedule?.isLocked5Min}
                        onClick={() => {
                          setStartFuelLiters(l);
                          setRefuelTargetLiters(100);
                        }}
                        className={`px-2.5 h-8 font-bold border cursor-pointer tabular-nums ${
                          startFuelLiters === l
                            ? 'bg-amber-400 text-slate-950 border-amber-500'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {l}L
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  disabled={activeSchedule?.isLocked5Min || busyKey !== null}
                  onClick={async () => {
                    setBusyKey('save-strat');
                    try {
                      await saveLeagueStrategy(myLeague.id, buildStrategyPayload());
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="py-2.5 px-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-45"
                >
                  Guardar Setup
                </button>
                <button
                  type="button"
                  disabled={(myLeaguePractice?.runsUsed ?? 0) >= 3 || busyKey !== null}
                  onClick={async () => {
                    setBusyKey('practice-lg');
                    try {
                      const res = await runLeaguePractice(myLeague.id, buildStrategyPayload());
                      if (res.ok && res.feedback) setLastPracticeMsg(res.feedback);
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="py-2.5 px-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-45"
                >
                  Práctica ({myLeaguePractice?.runsUsed ?? 0}/3)
                </button>
                <button
                  type="button"
                  disabled={Boolean(myLeagueQualy) || busyKey !== null}
                  onClick={async () => {
                    setBusyKey('qualy-lg');
                    try {
                      await runLeagueQualy(myLeague.id, buildStrategyPayload());
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  className="py-2.5 px-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] cursor-pointer disabled:opacity-45"
                >
                  {myLeagueQualy ? `Parrilla P${myLeagueQualy.position}` : 'Qualy 1 Vuelta'}
                </button>
              </div>

              {lastPracticeMsg && (
                <p className="text-xs text-sky-800 bg-sky-50 border border-sky-200 p-2.5">
                  {lastPracticeMsg}
                </p>
              )}

              {(myLeague.practiceEntries?.length ?? 0) > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    Tiempos Práctica Libre (Más rápidos)
                  </span>
                  <div className="space-y-1 max-h-28 overflow-y-auto text-xs">
                    {[...(myLeague.practiceEntries ?? [])]
                      .sort((a, b) => a.bestLapSec - b.bestLapSec)
                      .slice(0, 5)
                      .map((entry, idx) => (
                        <div key={entry.userId} className="flex justify-between font-semibold">
                          <span>
                            #{idx + 1} {entry.teamName}
                          </span>
                          <span className="tabular-nums text-sky-700">
                            {entry.bestLapSec.toFixed(3)}s
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* PÁGINA DE DESCRIPCIÓN & FORO DE LA LIGA (IMAGEN 3) */}
      {tab === 'descripcion' && myLeague && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Izquierda: Información, Escuderías participantes y Botones de Salida/Eliminación */}
          <section className="lg:col-span-5 bg-white/75 backdrop-blur-md border border-white shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-4">
            <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
              <img
                src={myLeague.logoUrl}
                alt={myLeague.name}
                className="w-16 h-16 border border-slate-300 object-cover shrink-0"
              />
              <div>
                <h3 className="text-xl font-extrabold text-slate-900">{myLeague.name}</h3>
                <span className="text-xs font-bold text-sky-700">
                  Creador: {myLeague.creatorName} · {myLeague.country} · {myLeague.scheduleTime} (
                  {myLeague.timezone ?? 'Europe/Madrid'}, {formatRaceDaysLabel(myLeague.raceDays)})
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-500 block">Descripción de la Liga</span>
              <p className="text-sm text-slate-700 leading-relaxed">{myLeague.description}</p>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p>
                <strong>Formato:</strong> Temporada de 15 carreras (Lunes a Viernes), fin de semana
                descanso.
              </p>
              <p>
                <strong>Puntuación XP:</strong> P1 = 200 XP · P2–P5 = 150 XP · Resto = 50 XP.
              </p>
              <p>
                <strong>Código de invitación:</strong> {myLeague.inviteCode}
              </p>
            </div>

            <div className="pt-2 space-y-2 border-t border-slate-200">
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={async () => {
                  setBusyKey('leave-league');
                  try {
                    await leaveOnlineLeague(myLeague.id);
                    setTab('liga');
                  } finally {
                    setBusyKey(null);
                  }
                }}
                className="w-full py-2.5 min-h-[42px] bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Salirse de esta Liga
              </button>

              {isCreator && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="w-full py-2.5 min-h-[42px] bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
                >
                  Eliminar Liga (Creador)
                </button>
              )}
            </div>
          </section>

          {/* Derecha: Foro / Chat en vivo de la Liga */}
          <section className="lg:col-span-7 bg-white/75 backdrop-blur-md border border-white shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 flex flex-col gap-3 h-[460px]">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-lg font-extrabold text-slate-900">
                Foro Oficial de {myLeague.name}
              </h3>
              <span className="text-xs font-bold text-emerald-700">En tiempo real</span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {(myLeague.chatMessages ?? []).length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-10">
                  Aún no hay mensajes en el foro de esta liga.
                </p>
              ) : (
                (myLeague.chatMessages ?? []).map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 border text-xs ${
                    msg.isSystem
                      ? 'bg-amber-50/90 border-amber-200 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="font-extrabold text-slate-900">
                      {msg.username}{' '}
                      <span className="font-medium text-sky-700">({msg.teamName})</span>
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="leading-relaxed">{msg.text}</p>
                </div>
                ))
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const txt = forumDraft.trim();
                if (!txt) return;
                setForumDraft('');
                await sendLeagueChat(myLeague.id, txt);
              }}
              className="flex gap-2 pt-2 border-t border-slate-200"
            >
              <input
                type="text"
                maxLength={240}
                value={forumDraft}
                onChange={(e) => setForumDraft(e.target.value)}
                placeholder="Escribe en el foro de tu liga..."
                className="flex-1 px-3 py-2 bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600"
              />
              <button
                type="submit"
                className="px-5 py-2 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
              >
                Enviar
              </button>
            </form>
          </section>
        </div>
      )}

      {/* CARRERAS CON LA COMUNIDAD 24/7 */}
      {tab === 'comunidad' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2.5">
            {communityRooms.map((room) => {
              const active = activeRoom?.id === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => setSelectedRoomId(room.id)}
                  className={`w-full text-left p-4 border cursor-pointer transition-all shadow-sm ${
                    active
                      ? 'bg-white border-emerald-600 ring-2 ring-emerald-500/30'
                      : 'bg-white/75 hover:bg-white border-white'
                  }`}
                >
                  <span className="text-[11px] font-bold text-emerald-700 block">
                    Sala 24/7 · Carrera #{room.raceNumber}
                  </span>
                  <h4 className="text-base font-extrabold text-slate-900">{room.circuitName}</h4>
                  <span className="text-xs text-slate-600">
                    {room.practiceEntries.length} prácticas · {room.qualyGrid.length} qualy
                  </span>
                </button>
              );
            })}
          </div>

          {activeRoom && (
            <div className="lg:col-span-8 bg-white/75 backdrop-blur-md border border-white shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <span className="text-xs font-bold text-emerald-700 block">
                    Modo Infinito 24/7 · Disponible Fin de Semana
                  </span>
                  <h3 className="text-xl font-extrabold text-slate-900">
                    {activeRoom.circuitName} — Carrera #{activeRoom.raceNumber}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onStartLiveRace({ kind: 'community', room: activeRoom })}
                  className="px-5 py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs cursor-pointer shadow-sm"
                >
                  Iniciar Carrera en Vivo
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void saveCommunityStrategy(activeRoom.id, buildStrategyPayload())}
                  className="py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
                >
                  Guardar Setup
                </button>
                <button
                  type="button"
                  onClick={() => void runCommunityPractice(activeRoom.id, buildStrategyPayload())}
                  className="py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
                >
                  Práctica (
                  {activeRoom.practiceEntries.find((e) => e.managerName === account.username)
                    ?.runsUsed ?? 0}
                  /3)
                </button>
                <button
                  type="button"
                  onClick={() => void runCommunityQualy(activeRoom.id, buildStrategyPayload())}
                  className="py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  {activeRoom.qualyGrid.find((q) => q.managerName === account.username)
                    ? `Parrilla P${
                        activeRoom.qualyGrid.find((q) => q.managerName === account.username)
                          ?.position
                      }`
                    : 'Qualy 1 Vuelta'}
                </button>
              </div>

              <div className="h-52 overflow-y-auto space-y-1.5 border border-slate-200 bg-white/80 p-3">
                {activeRoom.chatMessages.map((m) => (
                  <div key={m.id} className="text-xs">
                    <strong className="text-slate-900">{m.username}:</strong>{' '}
                    <span className="text-slate-700">{m.text}</span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const t = roomChatDraft.trim();
                  if (!t) return;
                  setRoomChatDraft('');
                  await sendCommunityChat(activeRoom.id, t);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  maxLength={220}
                  value={roomChatDraft}
                  onChange={(e) => setRoomChatDraft(e.target.value)}
                  placeholder="Chat de sala en vivo..."
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                >
                  Enviar
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === 'ranked' && <OnlineRankedPanel />}
    </div>
  );
}
