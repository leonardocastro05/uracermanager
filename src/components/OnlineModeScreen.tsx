import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import {
  ALL_COMPOUNDS,
  ASSETS,
  CIRCUITS_CALENDAR,
  DISCIPLINES_CONFIG,
  TYRE_COMPOUND_META,
} from '../data/gameData';
import {
  computeFairnessScore,
  computeOnlineLevelProgress,
  getHighLevelDriverChancePct,
  getRankBadgeForPlayer,
  ONLINE_SPONSORS,
  PRESET_LEAGUE_LOGOS,
} from '../data/onlineData';
import {
  CarSetup,
  DisciplineId,
  OnlineChatMessage,
  OnlineLeague,
  OnlinePreRaceStrategy,
  TyreCompoundId,
} from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { LiveRaceView, OnlineRaceOverride } from './LiveRaceView';
import { MainHeader } from './MainHeader';
import { OnlineHQ3DView } from './OnlineHQ3DView';
import { OnlinePodiumModal } from './OnlinePodiumModal';
import { OnlineRankedPanel } from './OnlineRankedPanel';
import { OnlineStorePanel } from './OnlineStorePanel';
import { PersonPortrait } from './PersonPortrait';
import { SponsorLogo } from './SponsorLogo';

type OnlineTab = 'inicio' | 'comunidad' | 'ligas' | 'mi_liga' | 'ranked';
type LeagueSubTab = 'carrera' | 'mercado' | 'hq' | 'tienda';

type RacingContext =
  | { kind: 'league'; leagueId: string }
  | { kind: 'community'; roomId: string }
  | null;

interface ScheduleStatusView {
  phase: 'weekend_rest' | 'completed_today' | 'open' | 'locked' | 'live';
  locked: boolean;
  canJoinLive: boolean;
  countdownLabel: string;
  madridTimeStr: string;
  secondsToRace: number;
}

const DEFAULT_STRATEGY: OnlinePreRaceStrategy = {
  setup: { aero: 55, tyrePressure: 21.5, suspension: 52, gearRatio: 54 },
  startCompound: 'M',
  nextCompound: 'H',
  startFuelLiters: 90,
  refuelTargetLiters: 50,
  updatedAt: 0,
};

function formatLapTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(3).padStart(6, '0');
  return mins > 0 ? `${mins}:${rem}` : `${rem}s`;
}

function formatHms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getMadridClockClient(nowMs: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(nowMs));
  const map: Record<string, string> = {};
  parts.forEach((p) => {
    map[p.type] = p.value;
  });
  const weekday = map.weekday ?? 'Mon';
  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const dateStamp = `${map.year}-${map.month}-${map.day}`;
  const hour = Number(map.hour ?? 0) % 24;
  const minute = Number(map.minute ?? 0);
  const second = Number(map.second ?? 0);
  return {
    isWeekend,
    dateStamp,
    secondsOfDay: hour * 3600 + minute * 60 + second,
    timeStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
  };
}

function computeClientScheduleStatus(
  league: OnlineLeague,
  serverNowMs: number
): ScheduleStatusView {
  const clock = getMadridClockClient(serverNowMs);
  const [hhStr, mmStr] = (league.scheduleTime || '20:00').split(':');
  const schedSec = Number(hhStr || 20) * 3600 + Number(mmStr || 0) * 60;
  const diffSec = schedSec - clock.secondsOfDay;

  if (clock.isWeekend) {
    return {
      phase: 'weekend_rest',
      locked: true,
      canJoinLive: false,
      countdownLabel: 'Descanso oficial (Sáb/Dom)',
      madridTimeStr: clock.timeStr,
      secondsToRace: 0,
    };
  }
  if (league.lastRaceDayStamp === clock.dateStamp) {
    return {
      phase: 'completed_today',
      locked: true,
      canJoinLive: false,
      countdownLabel: '1/día completada hoy',
      madridTimeStr: clock.timeStr,
      secondsToRace: 0,
    };
  }
  if (diffSec > 300) {
    return {
      phase: 'open',
      locked: false,
      canJoinLive: false,
      countdownLabel: `Bloqueo en ${formatHms(diffSec - 300)} · Salida en ${formatHms(diffSec)}`,
      madridTimeStr: clock.timeStr,
      secondsToRace: diffSec,
    };
  }
  if (diffSec > 0) {
    return {
      phase: 'locked',
      locked: true,
      canJoinLive: false,
      countdownLabel: `Salida en ${formatHms(diffSec)} (Setups bloqueados)`,
      madridTimeStr: clock.timeStr,
      secondsToRace: diffSec,
    };
  }
  return {
    phase: 'live',
    locked: true,
    canJoinLive: true,
    countdownLabel: 'EN DIRECTO · PARRILLA ABIERTA',
    madridTimeStr: clock.timeStr,
    secondsToRace: 0,
  };
}

export function OnlineModeScreen() {
  const {
    account,
    onlineProfile,
    onlineLeagues,
    communityRooms,
    rankedServerPlayers,
    onlineLivery,
    lastOnlinePodium,
    clearOnlinePodium,
    serverClockOffsetMs,
    setView,
    openCarCustomizer,
    selectOnlineSponsor,
    upgradeOnlineHQ,
    refreshOnlineMarket,
    buyOnlineDriver,
    sellOnlineDriver,
    createOnlineLeague,
    joinOnlineLeague,
    leaveOnlineLeague,
    deleteOnlineLeague,
    selectActiveLeague,
    sendLeagueChat,
    saveLeagueStrategy,
    runLeaguePractice,
    runLeagueQualy,
    completeOnlineLeagueRace,
    refreshCommunityRooms,
    sendCommunityChat,
    saveCommunityStrategy,
    runCommunityPractice,
    runCommunityQualy,
    completeCommunityRace,
    subscribeWsRoom,
    showToast,
  } = useGame();

  const [activeTab, setActiveTab] = useState<OnlineTab>(
    onlineProfile.activeLeagueId ? 'mi_liga' : 'comunidad'
  );
  const [leagueSubTab, setLeagueSubTab] = useState<LeagueSubTab>('carrera');
  const [racingContext, setRacingContext] = useState<RacingContext>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());

  // Comunidad 24/7
  const [selectedCommunityId, setSelectedCommunityId] = useState<string>(
    communityRooms[0]?.id ?? 'comm-barein'
  );
  const [communityChatDraft, setCommunityChatDraft] = useState('');
  const [sendingCommChat, setSendingCommChat] = useState(false);

  // Foro de Liga + confirmaciones inline
  const [leagueChatDraft, setLeagueChatDraft] = useState('');
  const [sendingLeagueChat, setSendingLeagueChat] = useState(false);
  const [confirmLeagueAction, setConfirmLeagueAction] = useState<'leave' | 'delete' | null>(null);
  const [leagueActionBusy, setLeagueActionBusy] = useState(false);

  // Borrador local de estrategia (para editar sliders sin lag y persistir al servidor)
  const [strategyDrafts, setStrategyDrafts] = useState<Record<string, OnlinePreRaceStrategy>>({});
  const [lastPracticeFeedback, setLastPracticeFeedback] = useState<Record<string, string>>({});

  // Buscador de Ligas Públicas
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('TODOS');
  const [scheduleFilter, setScheduleFilter] = useState<'TODOS' | 'TARDE' | 'NOCHE'>('TODOS');

  // Formulario Crear Liga
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [leagueName, setLeagueName] = useState('');
  const [leagueDesc, setLeagueDesc] = useState('');
  const [leagueCountry, setLeagueCountry] = useState('España');
  const [leagueSchedule, setLeagueSchedule] = useState('21:00');
  const [leagueDiscipline, setLeagueDiscipline] = useState<DisciplineId>('monoplazas');
  const [leagueLogoUrl, setLeagueLogoUrl] = useState<string>(PRESET_LEAGUE_LOGOS[0].url);
  const [creatingLeague, setCreatingLeague] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const leagueChatEndRef = useRef<HTMLDivElement | null>(null);
  const commChatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (activeTab === 'comunidad' && communityRooms.length === 0) {
      void refreshCommunityRooms();
    }
  }, [activeTab, communityRooms.length, refreshCommunityRooms]);

  useEffect(() => {
    if (communityRooms.length > 0 && !communityRooms.some((r) => r.id === selectedCommunityId)) {
      setSelectedCommunityId(communityRooms[0].id);
    }
  }, [communityRooms, selectedCommunityId]);

  const activeLeague = useMemo(
    () => onlineLeagues.find((l) => l.id === onlineProfile.activeLeagueId) ?? null,
    [onlineLeagues, onlineProfile.activeLeagueId]
  );

  const selectedCommunityRoom = useMemo(
    () => communityRooms.find((r) => r.id === selectedCommunityId) ?? communityRooms[0] ?? null,
    [communityRooms, selectedCommunityId]
  );

  // Suscripción en tiempo real al room WebSocket activo (chat + tabla de prácticas/qualy)
  useEffect(() => {
    if (racingContext?.kind === 'league') {
      return subscribeWsRoom(`league:${racingContext.leagueId}`);
    }
    if (racingContext?.kind === 'community') {
      return subscribeWsRoom(`community:${racingContext.roomId}`);
    }
    if (activeTab === 'mi_liga' && activeLeague) {
      return subscribeWsRoom(`league:${activeLeague.id}`);
    }
    if (activeTab === 'comunidad' && selectedCommunityRoom) {
      return subscribeWsRoom(`community:${selectedCommunityRoom.id}`);
    }
    return undefined;
  }, [
    racingContext,
    activeTab,
    activeLeague?.id,
    selectedCommunityRoom?.id,
    subscribeWsRoom,
  ]);

  useEffect(() => {
    leagueChatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeLeague?.chatMessages?.length]);

  useEffect(() => {
    commChatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedCommunityRoom?.chatMessages?.length]);

  const serverNowMs = nowTickMs + serverClockOffsetMs;

  const activeLeagueSched = useMemo(() => {
    if (!activeLeague) return null;
    return computeClientScheduleStatus(activeLeague, serverNowMs);
  }, [activeLeague, serverNowMs]);

  const onlineLvlState = computeOnlineLevelProgress(onlineProfile.onlineXp);

  const playerBadgeUrl = useMemo(() => {
    const tierPlayers = rankedServerPlayers.filter(
      (p) => p.tier === onlineProfile.rankedTier
    );
    const selfScore = computeFairnessScore(
      onlineProfile.weeklyWins,
      onlineProfile.weeklyPoints,
      onlineProfile.weeklyRaces
    );
    const sorted = [
      ...tierPlayers.map((p) => ({
        isPlayer: false,
        wins: p.weeklyWins,
        fair: p.fairnessScore,
        pts: p.weeklyPoints,
      })),
      {
        isPlayer: true,
        wins: onlineProfile.weeklyWins,
        fair: selfScore,
        pts: onlineProfile.weeklyPoints,
      },
    ].sort((a, b) => b.wins - a.wins || b.fair - a.fair || b.pts - a.pts);
    const pos = sorted.findIndex((r) => r.isPlayer) + 1;
    return getRankBadgeForPlayer(onlineProfile.rankedTier, Math.max(1, pos));
  }, [
    onlineProfile.rankedTier,
    onlineProfile.weeklyPoints,
    onlineProfile.weeklyRaces,
    onlineProfile.weeklyWins,
    rankedServerPlayers,
  ]);

  const marketHqLevel =
    onlineProfile.hqModules.find((m) => m.id === 'market')?.level ?? 1;
  const highDriverOddsPct = getHighLevelDriverChancePct(marketHqLevel);
  const leagueFeeM = onlineProfile.leaguesCreatedCount === 0 ? 5 : 15;

  const availableCountries = useMemo(() => {
    const set = new Set<string>(['TODOS']);
    onlineLeagues.forEach((l) => set.add(l.country));
    return Array.from(set);
  }, [onlineLeagues]);

  const filteredLeagues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return onlineLeagues.filter((lg) => {
      if (countryFilter !== 'TODOS' && lg.country !== countryFilter) return false;
      const hour = Number(lg.scheduleTime.split(':')[0] || 20);
      if (scheduleFilter === 'TARDE' && hour >= 20) return false;
      if (scheduleFilter === 'NOCHE' && hour < 20) return false;
      if (!q) return true;
      return (
        lg.name.toLowerCase().includes(q) ||
        lg.country.toLowerCase().includes(q) ||
        lg.description.toLowerCase().includes(q) ||
        lg.inviteCode.toLowerCase().includes(q)
      );
    });
  }, [onlineLeagues, searchQuery, countryFilter, scheduleFilter]);

  const getStrategyForKey = (
    key: string,
    serverStrat?: OnlinePreRaceStrategy
  ): OnlinePreRaceStrategy => {
    const draft = strategyDrafts[key];
    if (draft) return draft;
    if (serverStrat) return serverStrat;
    return DEFAULT_STRATEGY;
  };

  const patchStrategyDraft = (
    key: string,
    base: OnlinePreRaceStrategy,
    patch: Partial<Omit<OnlinePreRaceStrategy, 'setup'>> & { setup?: Partial<CarSetup> }
  ) => {
    setStrategyDrafts((prev) => ({
      ...prev,
      [key]: {
        ...base,
        ...patch,
        setup: {
          ...base.setup,
          ...(patch.setup ?? {}),
        },
        updatedAt: Date.now(),
      },
    }));
  };

  const handleLogoUpload300 = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Formato no permitido. Usa una imagen PNG, JPG o WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('La imagen supera el límite máximo de 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 300;
        canvas.height = 300;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 300, 300);
        setLeagueLogoUrl(canvas.toDataURL('image/png'));
        showToast('Logo procesado y adaptado exactamente a 300x300 px.');
      };
      img.onerror = () => {
        showToast('No se pudo procesar esa imagen. Prueba con otro archivo PNG o JPG.');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  if (!account.isAdmin) {
    return (
      <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
        <MainHeader onBack={() => setView('main_menu')} />
        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="max-w-2xl w-full glass-panel border border-secondary-container/60 p-6 sm:p-10 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 bg-secondary-container/15 border border-secondary-container/60 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-3xl text-secondary">lock</span>
              </div>
              <div>
                <span className="font-label-caps text-[10px] text-secondary">
                  MODO EN REMODELACIÓN · ACCESO RESTRINGIDO
                </span>
                <h1 className="font-display-lg text-2xl sm:text-4xl text-primary uppercase mt-1">
                  Modo Online Bloqueado
                </h1>
              </div>
            </div>

            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              El ecosistema multijugador Online está cerrado temporalmente mientras lo limpiamos y
              rediseñamos por completo. Solo la cuenta Administradora tiene acceso durante esta fase.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setView('category_select')}
                className="px-6 py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
              >
                IR AL MODO HISTORIA
              </button>
              <button
                type="button"
                onClick={() => setView('main_menu')}
                className="px-6 py-3 border border-outline-variant/50 text-on-surface hover:border-primary-fixed-dim hover:text-primary-fixed-dim font-headline-md text-xs tracking-widest cursor-pointer"
              >
                VOLVER AL MENÚ
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Helper UI para panel de Reglajes + Combustible + Prácticas + Qualy
  const renderStrategyAndSessionsPanel = (opts: {
    roomKey: string;
    circuitId: string;
    locked: boolean;
    lockMessage?: string;
    serverStrategy?: OnlinePreRaceStrategy;
    practiceEntries: {
      userId: string;
      managerName: string;
      teamName: string;
      teamColor: string;
      bestLapSec: number;
      runsUsed: number;
    }[];
    qualyGrid: {
      userId: string;
      managerName: string;
      teamName: string;
      teamColor: string;
      lapTimeSec: number;
      position: number;
    }[];
    myPracticeRuns: number;
    myQualyDone: boolean;
    onSaveStrategy: (strat: OnlinePreRaceStrategy) => Promise<boolean>;
    onRunPractice: (strat: OnlinePreRaceStrategy) => Promise<{
      ok: boolean;
      lapTimeSec?: number;
      bestLapSec?: number;
      runsUsed?: number;
      feedback?: string;
    }>;
    onRunQualy: (strat: OnlinePreRaceStrategy) => Promise<{
      ok: boolean;
      lapTimeSec?: number;
      gridPosition?: number;
    }>;
  }) => {
    const strat = getStrategyForKey(opts.roomKey, opts.serverStrategy);
    const circuit =
      CIRCUITS_CALENDAR.find((c) => c.id === opts.circuitId) ?? CIRCUITS_CALENDAR[0];
    const feedback = lastPracticeFeedback[opts.roomKey];

    return (
      <div className="space-y-5">
        {/* SETUP & COMBUSTIBLE PRE-CARRERA */}
        <div className="glass-panel border border-primary-fixed-dim/35 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
                INGENIERÍA Y COMBUSTIBLE · {circuit.name.toUpperCase()}
              </span>
              <h3 className="font-headline-md text-lg text-primary">
                Setup y Estrategia de Stints
              </h3>
            </div>
            {opts.locked ? (
              <span className="px-3 py-1 bg-secondary/15 border border-secondary/50 font-label-caps text-[10px] text-secondary">
                {opts.lockMessage ?? 'BLOQUEADO'}
              </span>
            ) : (
              <span className="px-3 py-1 bg-emerald-500/15 border border-emerald-400/40 font-label-caps text-[10px] text-emerald-300">
                EDICIÓN ABIERTA
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-label-caps text-[10px] text-on-surface-variant">
                  CARGA AERO (%)
                </span>
                <span className="font-data-mono text-primary font-bold">{strat.setup.aero}</span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                disabled={opts.locked}
                value={strat.setup.aero}
                onChange={(e) =>
                  patchStrategyDraft(opts.roomKey, strat, {
                    setup: { aero: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#f59e0b] disabled:opacity-50"
              />
            </label>

            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-label-caps text-[10px] text-on-surface-variant">
                  PRESIÓN GOMAS (PSI)
                </span>
                <span className="font-data-mono text-primary font-bold">
                  {strat.setup.tyrePressure.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={18.0}
                max={25.0}
                step={0.1}
                disabled={opts.locked}
                value={strat.setup.tyrePressure}
                onChange={(e) =>
                  patchStrategyDraft(opts.roomKey, strat, {
                    setup: { tyrePressure: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#f59e0b] disabled:opacity-50"
              />
            </label>

            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-label-caps text-[10px] text-on-surface-variant">
                  SUSPENSIÓN
                </span>
                <span className="font-data-mono text-primary font-bold">
                  {strat.setup.suspension}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                disabled={opts.locked}
                value={strat.setup.suspension}
                onChange={(e) =>
                  patchStrategyDraft(opts.roomKey, strat, {
                    setup: { suspension: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#f59e0b] disabled:opacity-50"
              />
            </label>

            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-label-caps text-[10px] text-on-surface-variant">
                  RELACIÓN DE MARCHAS
                </span>
                <span className="font-data-mono text-primary font-bold">
                  {strat.setup.gearRatio}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={95}
                disabled={opts.locked}
                value={strat.setup.gearRatio}
                onChange={(e) =>
                  patchStrategyDraft(opts.roomKey, strat, {
                    setup: { gearRatio: Number(e.target.value) },
                  })
                }
                className="w-full accent-[#f59e0b] disabled:opacity-50"
              />
            </label>
          </div>

          {/* Combustible + Compuesto */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/10">
            <div>
              <span className="font-label-caps text-[9px] text-on-surface-variant block mb-1.5">
                COMPUESTO SALIDA
              </span>
              <div className="flex border border-outline-variant/40">
                {(['S', 'M', 'H'] as TyreCompoundId[]).map((cmp) => (
                  <button
                    key={cmp}
                    type="button"
                    disabled={opts.locked}
                    onClick={() =>
                      patchStrategyDraft(opts.roomKey, strat, { startCompound: cmp })
                    }
                    className={`flex-1 py-1.5 font-data-mono text-xs font-bold cursor-pointer disabled:opacity-50 ${
                      strat.startCompound === cmp
                        ? 'text-black'
                        : 'bg-[#0b0f1b] text-on-surface-variant hover:text-white'
                    }`}
                    style={
                      strat.startCompound === cmp
                        ? {
                            backgroundColor: TYRE_COMPOUND_META[cmp].color,
                            color: TYRE_COMPOUND_META[cmp].textColor,
                          }
                        : undefined
                    }
                  >
                    {cmp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="font-label-caps text-[9px] text-on-surface-variant block mb-1.5">
                PRÓXIMO BOX (GOMAS)
              </span>
              <div className="flex border border-outline-variant/40">
                {ALL_COMPOUNDS.filter((c) => c !== 'W').map((cmp) => (
                  <button
                    key={cmp}
                    type="button"
                    disabled={opts.locked}
                    onClick={() =>
                      patchStrategyDraft(opts.roomKey, strat, { nextCompound: cmp })
                    }
                    className={`flex-1 py-1.5 font-data-mono text-xs font-bold cursor-pointer disabled:opacity-50 ${
                      strat.nextCompound === cmp
                        ? 'text-black'
                        : 'bg-[#0b0f1b] text-on-surface-variant hover:text-white'
                    }`}
                    style={
                      strat.nextCompound === cmp
                        ? {
                            backgroundColor: TYRE_COMPOUND_META[cmp].color,
                            color: TYRE_COMPOUND_META[cmp].textColor,
                          }
                        : undefined
                    }
                  >
                    {cmp}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="font-label-caps text-[9px] text-amber-300">
                  GASOLINA INICIAL
                </span>
                <span className="font-data-mono text-xs text-amber-200 font-bold">
                  {strat.startFuelLiters} L
                </span>
              </div>
              <input
                type="range"
                min={45}
                max={110}
                step={5}
                disabled={opts.locked}
                value={strat.startFuelLiters}
                onChange={(e) =>
                  patchStrategyDraft(opts.roomKey, strat, {
                    startFuelLiters: Number(e.target.value),
                  })
                }
                className="w-full accent-amber-400 disabled:opacity-50"
              />
            </div>

            <div>
              <span className="font-label-caps text-[9px] text-amber-300 block mb-1.5">
                REPOSTAR EN BOX
              </span>
              <div className="grid grid-cols-4 border border-outline-variant/40">
                {[0, 50, 75, 100].map((liters) => (
                  <button
                    key={liters}
                    type="button"
                    disabled={opts.locked}
                    onClick={() =>
                      patchStrategyDraft(opts.roomKey, strat, {
                        refuelTargetLiters: liters,
                      })
                    }
                    className={`py-1.5 font-data-mono text-[10px] font-bold cursor-pointer disabled:opacity-50 ${
                      strat.refuelTargetLiters === liters
                        ? 'bg-amber-400 text-black'
                        : 'bg-[#0b0f1b] text-on-surface-variant hover:text-white'
                    }`}
                  >
                    {liters === 0 ? '0L' : `+${liters}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Botones de Práctica (3), Clasificación (1 vuelta) y Guardar Estrategia */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={opts.locked}
              onClick={async () => {
                await opts.onSaveStrategy(strat);
              }}
              className="px-4 py-2.5 border border-primary-fixed-dim text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim/15 disabled:opacity-45 cursor-pointer"
            >
              GUARDAR SETUP Y GASOLINA
            </button>

            <button
              type="button"
              disabled={opts.locked || opts.myPracticeRuns >= 3}
              onClick={async () => {
                const r = await opts.onRunPractice(strat);
                if (r.ok && r.feedback) {
                  setLastPracticeFeedback((prev) => ({
                    ...prev,
                    [opts.roomKey]: `Última vuelta: ${formatLapTime(r.lapTimeSec ?? 0)} · ${r.feedback}`,
                  }));
                }
              }}
              className="px-4 py-2.5 bg-sky-500 text-slate-950 font-headline-md text-xs tracking-wider hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              PRÁCTICA LIBRE ({opts.myPracticeRuns}/3)
            </button>

            <button
              type="button"
              disabled={opts.locked || opts.myQualyDone}
              onClick={async () => {
                await opts.onRunQualy(strat);
              }}
              className="px-4 py-2.5 bg-amber-400 text-slate-950 font-headline-md text-xs tracking-wider hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {opts.myQualyDone ? 'CLASIFICACIÓN COMPLETADA ✓' : 'CLASIFICAR (1 VUELTA)'}
            </button>
          </div>

          {feedback && (
            <div className="p-2.5 bg-sky-500/10 border border-sky-400/40 font-data-mono text-xs text-sky-200">
              {feedback}
            </div>
          )}
        </div>

        {/* TABLAS DE PRÁCTICAS (TODOS LOS EQUIPOS) Y PARRILLA DE CLASIFICACIÓN */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="glass-panel border border-outline-variant/40 overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0d111b] border-b border-white/10 flex items-center justify-between">
              <span className="font-label-caps text-[10px] text-sky-300">
                TIEMPOS DE PRÁCTICA LIBRE · TODAS LAS ESCUDERÍAS
              </span>
              <span className="font-data-mono text-[10px] text-on-surface-variant">
                Máx 3 intentos
              </span>
            </div>
            {opts.practiceEntries.length === 0 ? (
              <p className="p-4 text-xs text-on-surface-variant">
                Ningún equipo ha marcado vuelta de práctica todavía. ¡Sé el primero!
              </p>
            ) : (
              <div className="divide-y divide-white/5 max-h-60 overflow-y-auto">
                {[...opts.practiceEntries]
                  .sort((a, b) => a.bestLapSec - b.bestLapSec)
                  .map((p, i) => (
                    <div
                      key={p.userId}
                      className={`px-4 py-2 flex items-center justify-between gap-2 text-xs ${
                        p.managerName === account.username ? 'bg-sky-500/15' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-data-mono font-bold text-primary w-6">
                          {i + 1}.
                        </span>
                        <span
                          className="w-2 h-2 shrink-0"
                          style={{ backgroundColor: p.teamColor }}
                        />
                        <span className="font-body-bold text-white truncate">
                          {p.teamName}
                        </span>
                        <span className="font-data-mono text-[10px] text-on-surface-variant truncate">
                          ({p.managerName})
                        </span>
                      </div>
                      <span className="font-data-mono font-bold text-sky-300 tabular-nums shrink-0">
                        {formatLapTime(p.bestLapSec)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="glass-panel border border-outline-variant/40 overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0d111b] border-b border-white/10 flex items-center justify-between">
              <span className="font-label-caps text-[10px] text-amber-300">
                PARRILLA DE SALIDA · CLASIFICACIÓN A 1 VUELTA
              </span>
              <span className="font-data-mono text-[10px] text-on-surface-variant">
                {opts.qualyGrid.length} inscritos
              </span>
            </div>
            {opts.qualyGrid.length === 0 ? (
              <p className="p-4 text-xs text-on-surface-variant">
                Haz tu vuelta única de Clasificación para asegurar posición en parrilla.
              </p>
            ) : (
              <div className="divide-y divide-white/5 max-h-60 overflow-y-auto">
                {[...opts.qualyGrid]
                  .sort((a, b) => a.position - b.position)
                  .map((q) => (
                    <div
                      key={q.userId}
                      className={`px-4 py-2 flex items-center justify-between gap-2 text-xs ${
                        q.managerName === account.username ? 'bg-amber-400/15' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-data-mono font-bold text-amber-300 w-7">
                          P{q.position}
                        </span>
                        <span
                          className="w-2 h-2 shrink-0"
                          style={{ backgroundColor: q.teamColor }}
                        />
                        <span className="font-body-bold text-white truncate">
                          {q.teamName}
                        </span>
                        <span className="font-data-mono text-[10px] text-on-surface-variant truncate">
                          ({q.managerName})
                        </span>
                      </div>
                      <span className="font-data-mono font-bold text-amber-200 tabular-nums shrink-0">
                        {formatLapTime(q.lapTimeSec)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // =========================================================================
  // MODO CARRERA EN VIVO (LIGA OFICIAL O COMUNIDAD 24/7)
  // =========================================================================
  if (racingContext) {
    const raceLeague =
      racingContext.kind === 'league'
        ? onlineLeagues.find((l) => l.id === racingContext.leagueId) ?? activeLeague
        : null;
    const raceCommunity =
      racingContext.kind === 'community'
        ? communityRooms.find((r) => r.id === racingContext.roomId) ?? selectedCommunityRoom
        : null;

    if (racingContext.kind === 'league' && raceLeague) {
      const nextCircuit =
        CIRCUITS_CALENDAR.find((c) => c.id === raceLeague.nextCircuitId) ??
        CIRCUITS_CALENDAR[0];
      const engineLvl = onlineProfile.hqModules.find((m) => m.id === 'engine')?.level ?? 1;
      const aeroLvl = onlineProfile.hqModules.find((m) => m.id === 'aero')?.level ?? 1;
      const drsLvl = onlineProfile.hqModules.find((m) => m.id === 'drs')?.level ?? 1;
      const chassisLvl = onlineProfile.hqModules.find((m) => m.id === 'chassis')?.level ?? 1;

      const raceDrivers =
        onlineProfile.drivers.length >= 2
          ? onlineProfile.drivers.slice(0, 2).map((d) => ({
              id: d.id,
              name: d.name,
              pace: d.pace,
            }))
          : [
              onlineProfile.drivers[0]
                ? {
                    id: onlineProfile.drivers[0].id,
                    name: onlineProfile.drivers[0].name,
                    pace: onlineProfile.drivers[0].pace,
                  }
                : { id: 'on-drv-fallback-1', name: `${account.username} #1`, pace: 62 },
              { id: 'on-drv-fallback-2', name: 'Piloto Reserva Liga', pace: 59 },
            ];

      const playerMember = raceLeague.members.find(
        (m) => m.isPlayer || m.managerName === account.username
      );
      const myQualy = raceLeague.qualyGrid?.find(
        (q) => q.userId === playerMember?.id || q.managerName === account.username
      );
      const myServerStrat = playerMember
        ? raceLeague.strategiesByUser?.[playerMember.id]
        : undefined;
      const myStrategy = getStrategyForKey(`league:${raceLeague.id}`, myServerStrat);

      const onlineRaceConfig: OnlineRaceOverride = {
        teamName: account.teamName || 'uRacer Racing Team',
        livery: onlineLivery,
        discipline: raceLeague.discipline,
        trackSkin: onlineProfile.equippedTrackSkin,
        drivers: raceDrivers,
        hqStats: { engineLvl, aeroLvl, drsLvl, chassisLvl },
        leagueMembers: raceLeague.members,
        gridPosition: myQualy?.position,
        preRaceStrategy: myStrategy,
        isCommunity: false,
        chat: {
          messages: raceLeague.chatMessages ?? [],
          onSend: (text) => sendLeagueChat(raceLeague.id, text),
          title: `FORO EN VIVO · ${raceLeague.name}`,
        },
      };

      return (
        <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
          <MainHeader onBack={() => setRacingContext(null)} />
          <main className="flex-1 max-w-[1560px] w-full mx-auto px-3 sm:px-6 py-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 bg-[#101422] border border-primary-fixed-dim/35 px-4 py-2">
              <div className="flex items-center gap-3">
                <img
                  src={raceLeague.logoUrl}
                  alt={raceLeague.name}
                  className="w-8 h-8 object-cover border border-white/20"
                />
                <div>
                  <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                    CARRERA OFICIAL DE LIGA · T{raceLeague.seasonNumber ?? 1} · RONDA{' '}
                    {raceLeague.roundNumber}/{raceLeague.totalRounds}
                  </span>
                  <span className="font-headline-md text-sm text-primary">
                    {raceLeague.name} · {nextCircuit.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRacingContext(null)}
                className="px-3 py-1.5 border border-secondary/50 text-secondary font-label-caps text-[10px] hover:bg-secondary/10 cursor-pointer"
              >
                SALIR DE LA SALA
              </button>
            </div>

            <LiveRaceView
              circuit={nextCircuit}
              onlineRaceConfig={onlineRaceConfig}
              onRaceComplete={async (p1Pos, p2Pos, classification) => {
                await completeOnlineLeagueRace(raceLeague.id, p1Pos, p2Pos, classification);
                setRacingContext(null);
              }}
            />
          </main>
        </div>
      );
    }

    if (racingContext.kind === 'community' && raceCommunity) {
      const circuit =
        CIRCUITS_CALENDAR.find((c) => c.id === raceCommunity.circuitId) ?? CIRCUITS_CALENDAR[0];
      const engineLvl = onlineProfile.hqModules.find((m) => m.id === 'engine')?.level ?? 1;
      const aeroLvl = onlineProfile.hqModules.find((m) => m.id === 'aero')?.level ?? 1;
      const drsLvl = onlineProfile.hqModules.find((m) => m.id === 'drs')?.level ?? 1;
      const chassisLvl = onlineProfile.hqModules.find((m) => m.id === 'chassis')?.level ?? 1;

      const raceDrivers =
        onlineProfile.drivers.length >= 2
          ? onlineProfile.drivers.slice(0, 2).map((d) => ({
              id: d.id,
              name: d.name,
              pace: d.pace,
            }))
          : [
              onlineProfile.drivers[0]
                ? {
                    id: onlineProfile.drivers[0].id,
                    name: onlineProfile.drivers[0].name,
                    pace: onlineProfile.drivers[0].pace,
                  }
                : { id: 'comm-drv-1', name: `${account.username} #1`, pace: 62 },
              { id: 'comm-drv-2', name: 'Piloto Comunidad #2', pace: 59 },
            ];

      const myQualy = raceCommunity.qualyGrid.find(
        (q) => q.managerName === account.username
      );
      const myStrategy = getStrategyForKey(`community:${raceCommunity.id}`);

      const commRaceConfig: OnlineRaceOverride = {
        teamName: account.teamName || 'uRacer Racing Team',
        livery: onlineLivery,
        discipline: raceCommunity.discipline,
        trackSkin: onlineProfile.equippedTrackSkin,
        drivers: raceDrivers,
        hqStats: { engineLvl, aeroLvl, drsLvl, chassisLvl },
        gridPosition: myQualy?.position,
        preRaceStrategy: myStrategy,
        isCommunity: true,
        chat: {
          messages: raceCommunity.chatMessages,
          onSend: (text) => sendCommunityChat(raceCommunity.id, text),
          title: `CHAT COMUNIDAD · ${circuit.name}`,
        },
      };

      return (
        <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
          <MainHeader onBack={() => setRacingContext(null)} />
          <main className="flex-1 max-w-[1560px] w-full mx-auto px-3 sm:px-6 py-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 bg-[#101422] border border-emerald-400/35 px-4 py-2">
              <div>
                <span className="font-label-caps text-[9px] text-emerald-300 block">
                  CARRERA INFINITA COMUNIDAD 24/7 · SESIÓN #{raceCommunity.raceNumber}
                </span>
                <span className="font-headline-md text-sm text-primary">
                  {circuit.name} ({circuit.country})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRacingContext(null)}
                className="px-3 py-1.5 border border-secondary/50 text-secondary font-label-caps text-[10px] hover:bg-secondary/10 cursor-pointer"
              >
                VOLVER AL LOBBY
              </button>
            </div>

            <LiveRaceView
              circuit={circuit}
              onlineRaceConfig={commRaceConfig}
              onRaceComplete={async (p1Pos, p2Pos, classification) => {
                await completeCommunityRace(raceCommunity.id, p1Pos, p2Pos, classification);
                setRacingContext(null);
              }}
            />
          </main>
        </div>
      );
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
      <MainHeader onBack={() => setView('main_menu')} />

      {lastOnlinePodium && (
        <OnlinePodiumModal summary={lastOnlinePodium} onClose={clearOnlinePodium} />
      )}

      <main className="flex-1 max-w-[1460px] w-full mx-auto px-3 sm:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* BANNER SUPERIOR DE PERFIL ONLINE */}
        <section className="glass-panel border border-primary-fixed-dim/40 p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-5">
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-primary-fixed-dim/70 bg-[#0d111b]">
                <ImageWithFallback
                  src={ASSETS.managerAvatar}
                  alt="Avatar de Mánager Online"
                  className="w-full h-full object-cover"
                  fallbackIcon="person"
                />
              </div>
              <img
                src={playerBadgeUrl}
                alt={`Rango ${onlineProfile.rankedTier}`}
                title={`Rango Internacional: ${onlineProfile.rankedTier}`}
                className="w-9 h-9 object-contain -mt-3 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
              />
            </div>

            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                  ECOSISTEMA MULTIJUGADOR ONLINE · {onlineProfile.rankedTier.toUpperCase()}
                </span>
                <span className="px-2 py-0.5 bg-emerald-500/15 border border-emerald-400/40 font-data-mono text-[10px] text-emerald-300">
                  {onlineProfile.weeklyWins} Victorias Ciclo
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="font-display-lg text-2xl sm:text-3xl text-primary uppercase">
                  {account.teamName || 'uRacer Racing Team'}
                </h1>
                <span className="font-data-mono text-xs text-on-surface-variant">
                  ({account.username})
                </span>
              </div>

              {/* Barra progresiva XP Online 1..50 */}
              <div className="max-w-md space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-label-caps text-[10px] text-tertiary-fixed-dim">
                    NIVEL ONLINE {onlineLvlState.level} / 50
                  </span>
                  <span className="font-data-mono text-[11px] text-on-surface-variant">
                    {onlineLvlState.level >= 50
                      ? 'NIVEL MÁXIMO ALCANZADO'
                      : `${onlineLvlState.xpInLevel} / ${onlineLvlState.xpNeeded} XP`}
                  </span>
                </div>
                <div className="h-2 w-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-primary-fixed-dim to-amber-400 transition-all duration-300"
                    style={{ width: `${onlineLvlState.progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3">
            <div className="px-2.5 sm:px-4 py-2 sm:py-2.5 bg-[#0e1320] border border-amber-400/45 text-center sm:min-w-[92px]">
              <span className="font-label-caps text-[8px] text-amber-200/75 block">COINS</span>
              <span className="font-data-mono text-base sm:text-lg font-bold text-amber-300 tabular-nums">
                {onlineProfile.coins}
              </span>
            </div>
            <div className="px-2.5 sm:px-4 py-2 sm:py-2.5 bg-[#0e1320] border border-emerald-400/45 text-center sm:min-w-[110px]">
              <span className="font-label-caps text-[8px] text-emerald-200/75 block">
                PRESUPUESTO
              </span>
              <span className="font-data-mono text-base sm:text-lg font-bold text-emerald-300 tabular-nums">
                €{onlineProfile.onlineBudgetM.toFixed(2)}M
              </span>
            </div>
            <div className="px-2.5 sm:px-4 py-2 sm:py-2.5 bg-[#0e1320] border border-purple-400/45 text-center sm:min-w-[88px]">
              <span className="font-label-caps text-[8px] text-purple-200/75 block">FAMA</span>
              <span className="font-data-mono text-base sm:text-lg font-bold text-purple-200 tabular-nums">
                {onlineProfile.onlineFama}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openCarCustomizer('online_mode')}
              className="col-span-3 sm:col-span-1 px-4 sm:px-5 min-h-[44px] py-2.5 sm:py-3.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
            >
              DISEÑAR COCHE 3D
            </button>
          </div>
        </section>

        {/* NAVEGACIÓN PRINCIPAL ONLINE */}
        <nav className="flex flex-wrap gap-2 border-b border-outline-variant/35 pb-3">
          {(
            [
              { id: 'comunidad', label: 'CARRERAS COMUNIDAD (24/7)', icon: 'groups_3' },
              { id: 'ligas', label: 'BUSCAR / CREAR LIGAS', icon: 'public' },
              {
                id: 'mi_liga',
                label: activeLeague ? `MI LIGA: ${activeLeague.name.toUpperCase()}` : 'MI LIGA',
                icon: 'emoji_events',
              },
              { id: 'inicio', label: 'SPONSORS & TIENDA', icon: 'shopping_bag' },
              { id: 'ranked', label: 'RANKED (LUN–VIE)', icon: 'military_tech' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 sm:px-4 min-h-[42px] py-2 border font-headline-md text-[11px] sm:text-xs tracking-wider flex items-center gap-1.5 sm:gap-2 cursor-pointer transition-colors ${
                activeTab === tab.id
                  ? 'border-primary-fixed-dim bg-primary-fixed-dim text-on-primary'
                  : 'border-outline-variant/40 bg-[#111624] text-on-surface-variant hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-base">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </nav>

        {/* =============================================================== */}
        {/* TAB COMUNIDAD: CARRERAS INFINITAS 24/7 (5 CIRCUITOS)            */}
        {/* =============================================================== */}
        {activeTab === 'comunidad' && (
          <div className="space-y-6">
            <section className="glass-panel border border-emerald-400/40 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="font-label-caps text-[10px] text-emerald-300">
                  DISPONIBLE 24/7 · INCLUIDO SÁBADOS Y DOMINGOS · 5 CIRCUITOS OFICIALES
                </span>
                <h2 className="font-headline-md text-2xl text-primary mt-0.5">
                  Salas Abiertas de la Comunidad (Sin Límite Diario)
                </h2>
                <p className="text-xs text-on-surface-variant mt-1">
                  Rueda en cualquier momento para ganar XP (+200 P1 / +150 P2–P5 / +50 P6+) y
                  presupuesto Online sin esperar al horario de liga.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshCommunityRooms()}
                className="px-4 py-2 border border-emerald-400/50 text-emerald-300 font-label-caps text-[10px] hover:bg-emerald-500/10 cursor-pointer"
              >
                ACTUALIZAR SALAS
              </button>
            </section>

            {/* Selector de las 5 pistas funcionales */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {communityRooms.map((room) => {
                const selected = selectedCommunityRoom?.id === room.id;
                const circuit = CIRCUITS_CALENDAR.find((c) => c.id === room.circuitId);
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setSelectedCommunityId(room.id)}
                    className={`p-3.5 text-left border transition-colors cursor-pointer ${
                      selected
                        ? 'border-emerald-400 bg-emerald-500/15'
                        : 'border-outline-variant/40 bg-[#101523] hover:border-emerald-400/55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label-caps text-[9px] text-emerald-300">
                        SESIÓN #{room.raceNumber}
                      </span>
                      <span className="font-data-mono text-[10px] text-on-surface-variant">
                        {circuit?.laps ?? 18}v
                      </span>
                    </div>
                    <h3 className="font-headline-md text-base text-white mt-1 truncate">
                      {room.circuitName}
                    </h3>
                    <span className="font-data-mono text-[10px] text-on-surface-variant block">
                      {circuit?.country ?? 'Circuito'} · {room.practiceEntries.length} tiempos
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedCommunityRoom && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 space-y-5">
                  <div className="glass-panel border border-emerald-400/45 p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="font-label-caps text-[10px] text-emerald-300">
                        CARRERA EN VIVO SIN PAUSA · COMBUSTIBLE + PITSTOP
                      </span>
                      <h3 className="font-display-lg text-2xl text-white">
                        {selectedCommunityRoom.circuitName} · Carrera #{selectedCommunityRoom.raceNumber}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setRacingContext({ kind: 'community', roomId: selectedCommunityRoom.id })
                      }
                      className="px-6 py-3 bg-emerald-400 text-slate-950 font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-base">flag</span>
                      UNIRSE A LA CARRERA EN VIVO
                    </button>
                  </div>

                  {renderStrategyAndSessionsPanel({
                    roomKey: `community:${selectedCommunityRoom.id}`,
                    circuitId: selectedCommunityRoom.circuitId,
                    locked: false,
                    practiceEntries: selectedCommunityRoom.practiceEntries,
                    qualyGrid: selectedCommunityRoom.qualyGrid,
                    myPracticeRuns:
                      selectedCommunityRoom.practiceEntries.find(
                        (e) => e.managerName === account.username
                      )?.runsUsed ?? 0,
                    myQualyDone: selectedCommunityRoom.qualyGrid.some(
                      (q) => q.managerName === account.username
                    ),
                    onSaveStrategy: (strat) =>
                      saveCommunityStrategy(selectedCommunityRoom.id, strat),
                    onRunPractice: (strat) =>
                      runCommunityPractice(selectedCommunityRoom.id, strat),
                    onRunQualy: (strat) => runCommunityQualy(selectedCommunityRoom.id, strat),
                  })}
                </div>

                {/* Chat de Sala Comunidad */}
                <div className="lg:col-span-4 glass-panel border border-outline-variant/45 flex flex-col h-[560px]">
                  <div className="px-4 py-3 bg-[#0d111b] border-b border-white/10 flex items-center justify-between">
                    <span className="font-label-caps text-[10px] text-emerald-300">
                      CHAT EN VIVO · {selectedCommunityRoom.circuitName}
                    </span>
                    <span className="font-data-mono text-[10px] text-on-surface-variant">
                      {selectedCommunityRoom.chatMessages.length} msjs
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                    {selectedCommunityRoom.chatMessages.length === 0 ? (
                      <p className="text-xs text-on-surface-variant">
                        Todavía no hay mensajes en esta sala. ¡Saluda a la comunidad!
                      </p>
                    ) : (
                      selectedCommunityRoom.chatMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-2.5 border text-xs ${
                            msg.isSystem
                              ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                              : msg.username === account.username
                                ? 'bg-emerald-500/10 border-emerald-400/35'
                                : 'bg-[#0e1320] border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-body-bold text-primary-fixed-dim">
                              {msg.username}
                            </span>
                            <span className="font-data-mono text-[9px] text-on-surface-variant">
                              {msg.teamName}
                            </span>
                          </div>
                          <p className="text-slate-100 break-words">{msg.text}</p>
                        </div>
                      ))
                    )}
                    <div ref={commChatEndRef} />
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const text = communityChatDraft.trim();
                      if (!text || sendingCommChat) return;
                      setSendingCommChat(true);
                      try {
                        const ok = await sendCommunityChat(selectedCommunityRoom.id, text);
                        if (ok) setCommunityChatDraft('');
                      } finally {
                        setSendingCommChat(false);
                      }
                    }}
                    className="p-3 border-t border-white/10 flex gap-2 bg-[#0b0f1b]"
                  >
                    <input
                      type="text"
                      maxLength={280}
                      value={communityChatDraft}
                      onChange={(e) => setCommunityChatDraft(e.target.value)}
                      placeholder="Escribe en la sala..."
                      className="flex-1 bg-[#141a2b] border border-outline-variant/40 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                    />
                    <button
                      type="submit"
                      disabled={sendingCommChat || !communityChatDraft.trim()}
                      className="px-3.5 py-2 bg-emerald-400 text-slate-950 font-label-caps text-[10px] font-bold disabled:opacity-45 cursor-pointer"
                    >
                      ENVIAR
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB INICIO: PATROCINADORES COINS + TIENDA CON TARJETA           */}
        {/* =============================================================== */}
        {activeTab === 'inicio' && (
          <div className="space-y-8">
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                    PATROCINADORES ONLINE · FUENTE GRATUITA DE COINS
                  </span>
                  <h2 className="font-headline-md text-2xl text-primary">
                    Patrocinio Oficial por Carrera de Liga
                  </h2>
                </div>
                <span className="font-data-mono text-xs text-on-surface-variant">
                  Cumple el objetivo en pista para cobrar Coins y saldo M
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {ONLINE_SPONSORS.map((sp) => {
                  const isActive = onlineProfile.activeSponsorId === sp.id;
                  const unlocked = onlineLvlState.level >= sp.minOnlineLevel;
                  return (
                    <div
                      key={sp.id}
                      className={`glass-panel border p-4 flex flex-col justify-between gap-3 ${
                        isActive
                          ? 'border-primary-fixed-dim bg-primary-fixed-dim/10'
                          : 'border-outline-variant/35'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-label-caps text-[9px] text-amber-300">
                            NVL {sp.minOnlineLevel}+
                          </span>
                          <span className="font-data-mono text-xs font-bold text-amber-300">
                            +{sp.rewardCoins} Coins
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <SponsorLogo brandName={sp.brandName} size={38} />
                          <h3 className="font-headline-md text-base text-primary leading-tight">
                            {sp.brandName}
                          </h3>
                        </div>
                        <p className="text-xs text-on-surface-variant">{sp.requirementLabel}</p>
                        <span className="font-data-mono text-xs text-emerald-400 block">
                          +€{sp.rewardMoneyM.toFixed(2)}M extra
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!unlocked || isActive}
                        onClick={() => selectOnlineSponsor(sp.id)}
                        className={`w-full min-h-[42px] py-2 font-label-caps text-[10px] cursor-pointer ${
                          isActive
                            ? 'bg-primary-fixed-dim/25 border border-primary-fixed-dim text-primary-fixed-dim'
                            : unlocked
                              ? 'bg-primary-fixed-dim text-on-primary hover:brightness-110'
                              : 'bg-white/5 text-on-surface-variant opacity-50 cursor-not-allowed'
                        }`}
                      >
                        {isActive
                          ? 'ACTIVO EN CARRERA'
                          : unlocked
                            ? 'FIRMAR PATROCINIO'
                            : `BLOQUEADO (NVL ${sp.minOnlineLevel})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <OnlineStorePanel />
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB LIGAS PÚBLICAS (BUSCADOR + CREAR LIGA)                      */}
        {/* =============================================================== */}
        {activeTab === 'ligas' && (
          <div className="space-y-6">
            <div className="glass-panel border border-outline-variant/40 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                  TEMPORADAS DE 15 CARRERAS · 1 CARRERA/DÍA (LUN–VIE) · DESCANSO SÁB/DOM
                </span>
                <h2 className="font-headline-md text-2xl text-primary mt-0.5">
                  Buscador de Ligas Públicas
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="px-6 py-3 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer shrink-0"
              >
                {showCreateForm
                  ? 'OCULTAR CREADOR DE LIGA'
                  : `CREAR MI PROPIA LIGA (€${leagueFeeM}M)`}
              </button>
            </div>

            {showCreateForm && (
              <section className="glass-panel border border-secondary/50 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <span className="font-label-caps text-[10px] text-secondary">
                      FUNDAR LIGA PÚBLICA · 15 RONDAS POR TEMPORADA
                    </span>
                    <h3 className="font-headline-md text-xl text-primary">
                      Configuración de Nueva Liga
                    </h3>
                  </div>
                  <span className="px-3 py-1 bg-secondary/15 border border-secondary/45 font-data-mono text-xs text-secondary">
                    Coste de apertura: €{leagueFeeM}M{' '}
                    {onlineProfile.leaguesCreatedCount === 0
                      ? '(Oferta 1.ª liga: 5M · siguientes 15M)'
                      : '(Tarifa estándar 15M)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 space-y-3">
                    <span className="font-label-caps text-[10px] text-on-surface-variant block">
                      LOGO OFICIAL DE LIGA (300 × 300 PX)
                    </span>
                    <div className="flex items-center gap-4">
                      <img
                        src={leagueLogoUrl}
                        alt="Vista previa logo liga"
                        className="w-28 h-28 object-cover border-2 border-primary-fixed-dim/60 bg-[#0b0f1c] shrink-0"
                      />
                      <div className="space-y-2 flex-1">
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload300}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="w-full py-2 px-3 bg-primary-fixed-dim/15 border border-primary-fixed-dim text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim/25 cursor-pointer"
                        >
                          SUBIR IMAGEN (AUTO 300×300)
                        </button>
                        <div className="grid grid-cols-4 gap-1.5">
                          {PRESET_LEAGUE_LOGOS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setLeagueLogoUrl(preset.url)}
                              className={`border p-0.5 cursor-pointer ${
                                leagueLogoUrl === preset.url
                                  ? 'border-primary-fixed-dim'
                                  : 'border-outline-variant/40'
                              }`}
                              title={preset.label}
                            >
                              <img src={preset.url} alt={preset.label} className="w-full aspect-square" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="font-label-caps text-[10px] text-on-surface-variant block mb-1.5">
                        NOMBRE DE LA LIGA
                      </label>
                      <input
                        type="text"
                        value={leagueName}
                        onChange={(e) => setLeagueName(e.target.value)}
                        placeholder="Ej. Copa Amigos 2026"
                        className="w-full bg-[#0c101b] border border-outline-variant/45 px-3 py-2.5 text-sm text-white outline-none focus:border-primary-fixed-dim"
                      />
                    </div>

                    <div>
                      <label className="font-label-caps text-[10px] text-on-surface-variant block mb-1.5">
                        PAÍS / REGIÓN
                      </label>
                      <select
                        value={leagueCountry}
                        onChange={(e) => setLeagueCountry(e.target.value)}
                        className="w-full bg-[#0c101b] border border-outline-variant/45 px-3 py-2.5 text-sm text-white outline-none focus:border-primary-fixed-dim"
                      >
                        {['España', 'México', 'Argentina', 'Colombia', 'Italia', 'Francia', 'Portugal', 'Alemania', 'Reino Unido', 'Brasil', 'Japón'].map(
                          (c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="font-label-caps text-[10px] text-on-surface-variant block mb-1.5">
                        HORARIO DE CARRERA DIARIA (MADRID)
                      </label>
                      <input
                        type="time"
                        value={leagueSchedule}
                        onChange={(e) => setLeagueSchedule(e.target.value)}
                        className="w-full bg-[#0c101b] border border-outline-variant/45 px-3 py-2.5 font-data-mono text-sm text-white outline-none focus:border-primary-fixed-dim"
                      />
                    </div>

                    <div>
                      <label className="font-label-caps text-[10px] text-on-surface-variant block mb-1.5">
                        CATEGORÍA DE VEHÍCULOS
                      </label>
                      <select
                        value={leagueDiscipline}
                        onChange={(e) => setLeagueDiscipline(e.target.value as DisciplineId)}
                        className="w-full bg-[#0c101b] border border-outline-variant/45 px-3 py-2.5 text-sm text-white outline-none focus:border-primary-fixed-dim"
                      >
                        <option value="monoplazas">Monoplazas (Open Wheel)</option>
                        <option value="gt">GT & Turismos (BoP + P2P)</option>
                        <option value="resistencia">Prototipos & Resistencia (24H)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="font-label-caps text-[10px] text-on-surface-variant block mb-1.5">
                        DESCRIPCIÓN DE LA LIGA
                      </label>
                      <textarea
                        rows={3}
                        value={leagueDesc}
                        onChange={(e) => setLeagueDesc(e.target.value)}
                        placeholder="Describe las reglas, el ambiente de tu grupo, si aceptas novatos o veteranos..."
                        className="w-full bg-[#0c101b] border border-outline-variant/45 px-3 py-2.5 text-sm text-white outline-none focus:border-primary-fixed-dim resize-y"
                      />
                    </div>

                    <div className="sm:col-span-2 flex justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowCreateForm(false)}
                        className="px-5 py-2.5 border border-outline-variant/40 text-on-surface-variant font-label-caps text-[10px] cursor-pointer"
                      >
                        CANCELAR
                      </button>
                      <button
                        type="button"
                        disabled={creatingLeague}
                        onClick={async () => {
                          if (creatingLeague) return;
                          setCreatingLeague(true);
                          try {
                            const ok = await createOnlineLeague({
                              name: leagueName,
                              description: leagueDesc,
                              country: leagueCountry,
                              scheduleTime: leagueSchedule,
                              discipline: leagueDiscipline,
                              logoUrl: leagueLogoUrl,
                            });
                            if (ok) {
                              setShowCreateForm(false);
                              setLeagueName('');
                              setLeagueDesc('');
                              setActiveTab('mi_liga');
                            }
                          } finally {
                            setCreatingLeague(false);
                          }
                        }}
                        className="px-7 py-2.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 disabled:opacity-50 cursor-pointer"
                      >
                        {creatingLeague ? 'CREANDO LIGA...' : `FUNDAR LIGA POR €${leagueFeeM}M`}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            <div className="glass-panel border border-outline-variant/35 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar liga por nombre, país, descripción o código..."
                  className="w-full bg-[#0b0f1b] border border-outline-variant/40 px-3.5 py-2.5 text-sm text-white outline-none focus:border-primary-fixed-dim"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                  className="w-full bg-[#0b0f1b] border border-outline-variant/40 px-3 py-2.5 text-sm text-white outline-none focus:border-primary-fixed-dim"
                >
                  {availableCountries.map((c) => (
                    <option key={c} value={c}>
                      {c === 'TODOS' ? 'Todos los países' : c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 flex border border-outline-variant/40">
                {(
                  [
                    { id: 'TODOS', label: 'CUALQUIER HORA' },
                    { id: 'TARDE', label: '< 20:00' },
                    { id: 'NOCHE', label: '20:00+' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setScheduleFilter(s.id)}
                    className={`flex-1 py-2 font-label-caps text-[9px] cursor-pointer ${
                      scheduleFilter === s.id
                        ? 'bg-primary-fixed-dim text-on-primary'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredLeagues.map((lg) => {
                const isJoined = onlineProfile.joinedLeagueIds.includes(lg.id);
                const discTitle = DISCIPLINES_CONFIG[lg.discipline]?.title ?? 'MONOPLAZAS';
                return (
                  <article
                    key={lg.id}
                    className="glass-panel border border-outline-variant/40 p-5 flex flex-col justify-between gap-4 hover:border-primary-fixed-dim/60 transition-colors"
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={lg.logoUrl}
                        alt={lg.name}
                        className="w-20 h-20 object-cover border border-primary-fixed-dim/50 shrink-0 bg-[#0b0f1c]"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 font-label-caps text-[8px] text-primary-fixed-dim">
                            {discTitle}
                          </span>
                          <span className="font-data-mono text-[11px] text-amber-300">
                            {lg.scheduleTime} · {lg.country}
                          </span>
                        </div>
                        <h3 className="font-headline-md text-xl text-primary truncate">
                          {lg.name}
                        </h3>
                        <p className="text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
                          {lg.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                      <div className="font-data-mono text-[11px] text-on-surface-variant flex flex-wrap gap-3">
                        <span>
                          T{lg.seasonNumber ?? 1} · R{lg.roundNumber}/{lg.totalRounds}
                        </span>
                        <span>{lg.members.length} Escuderías</span>
                        <span>Creador: {lg.creatorName}</span>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          if (!isJoined) {
                            await joinOnlineLeague(lg.id);
                          } else {
                            await selectActiveLeague(lg.id);
                          }
                          setConfirmLeagueAction(null);
                          setActiveTab('mi_liga');
                        }}
                        className={`px-5 py-2 font-headline-md text-xs tracking-wider cursor-pointer ${
                          isJoined
                            ? 'bg-emerald-500 text-black hover:brightness-110'
                            : 'bg-primary-fixed-dim text-on-primary hover:brightness-110'
                        }`}
                      >
                        {isJoined ? 'ENTRAR EN MI LIGA' : 'UNIRSE A LIGA'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB MI LIGA: HORARIO + SALIR/ELIMINAR + FORO + ESTRATEGIA       */}
        {/* =============================================================== */}
        {activeTab === 'mi_liga' && (
          <>
            {!activeLeague ? (
              <div className="glass-panel border border-outline-variant/40 p-10 text-center space-y-4">
                <span className="material-symbols-outlined text-5xl text-primary-fixed-dim">
                  groups
                </span>
                <h2 className="font-headline-md text-2xl text-primary">
                  Todavía no estás dentro de ninguna liga
                </h2>
                <p className="text-sm text-on-surface-variant max-w-lg mx-auto">
                  Únete a una liga pública en el buscador o crea tu propia liga desde €5M para
                  desbloquear el mercado directo, tu sede HQ 3D Online y las carreras competitivas.
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('ligas')}
                    className="px-7 py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
                  >
                    EXPLORAR LIGAS PÚBLICAS
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('comunidad')}
                    className="px-7 py-3 border border-emerald-400/60 text-emerald-300 font-headline-md text-xs tracking-widest hover:bg-emerald-500/10 cursor-pointer"
                  >
                    IR A CARRERAS COMUNIDAD (24/7)
                  </button>
                </div>
              </div>
            ) : (
              (() => {
                const playerMember = activeLeague.members.find(
                  (m) => m.isPlayer || m.managerName === account.username
                );
                const myUserId = playerMember?.id ?? '';
                const isCreator =
                  activeLeague.creatorName === account.username ||
                  (!activeLeague.creatorUserId && Boolean(account.isAdmin));
                const sched = activeLeagueSched!;
                const nextCircuit =
                  CIRCUITS_CALENDAR.find((c) => c.id === activeLeague.nextCircuitId) ??
                  CIRCUITS_CALENDAR[0];

                return (
                  <div className="space-y-6">
                    {/* Banner de la Liga Activa */}
                    <section className="glass-panel border border-primary-fixed-dim/45 p-5 space-y-4">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="flex items-start gap-4">
                          <img
                            src={activeLeague.logoUrl}
                            alt={activeLeague.name}
                            className="w-20 h-20 object-cover border-2 border-primary-fixed-dim/60 shrink-0 bg-[#0b0f1c]"
                          />
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 font-label-caps text-[9px] text-primary-fixed-dim">
                                {DISCIPLINES_CONFIG[activeLeague.discipline].title}
                              </span>
                              <span className="font-data-mono text-xs text-amber-300">
                                Horario: {activeLeague.scheduleTime} (Madrid) · {activeLeague.country}
                              </span>
                              <span className="font-data-mono text-xs text-sky-300">
                                T{activeLeague.seasonNumber ?? 1} · R{activeLeague.roundNumber}/
                                {activeLeague.totalRounds}
                              </span>
                            </div>
                            <h2 className="font-display-lg text-2xl sm:text-3xl text-primary">
                              {activeLeague.name}
                            </h2>
                            <p className="text-xs text-on-surface-variant max-w-2xl">
                              {activeLeague.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(activeLeague.inviteCode).catch(() => {});
                              showToast(`Código copiado: ${activeLeague.inviteCode}`);
                            }}
                            className="px-3.5 py-2.5 bg-[#0d1220] border border-outline-variant/50 font-data-mono text-xs text-primary hover:border-primary-fixed-dim cursor-pointer"
                          >
                            CÓDIGO: {activeLeague.inviteCode}
                          </button>

                          <button
                            type="button"
                            disabled={!sched.canJoinLive}
                            onClick={() =>
                              setRacingContext({ kind: 'league', leagueId: activeLeague.id })
                            }
                            className={`px-5 py-3 font-headline-md text-xs tracking-widest flex items-center gap-2 ${
                              sched.canJoinLive
                                ? 'bg-emerald-400 text-slate-950 animate-pulse hover:brightness-110 cursor-pointer'
                                : 'bg-white/10 text-on-surface-variant opacity-60 cursor-not-allowed'
                            }`}
                          >
                            <span className="material-symbols-outlined text-base">flag</span>
                            {sched.canJoinLive
                              ? 'UNIRSE A LA CARRERA EN VIVO'
                              : sched.phase === 'completed_today'
                                ? 'CARRERA DE HOY COMPLETA'
                                : sched.phase === 'weekend_rest'
                                  ? 'DESCANSO FIN DE SEMANA'
                                  : `CARRERA A LAS ${activeLeague.scheduleTime}`}
                          </button>
                        </div>
                      </div>

                      {/* Barra de Estado de Horario Automático y Gestión de Liga (Salir / Eliminar) */}
                      <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <span
                            className={`px-2.5 py-1 font-label-caps text-[10px] border ${
                              sched.phase === 'live'
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                : sched.phase === 'locked'
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                  : sched.phase === 'weekend_rest' || sched.phase === 'completed_today'
                                    ? 'bg-slate-500/20 border-slate-400/50 text-slate-300'
                                    : 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                            }`}
                          >
                            {sched.countdownLabel}
                          </span>
                          <span className="font-data-mono text-[11px] text-on-surface-variant">
                            Hora servidor (Madrid): {sched.madridTimeStr} · Próximo GP:{' '}
                            <strong className="text-white">{nextCircuit.name}</strong>
                          </span>
                        </div>

                        {/* Botones Salirse de Liga & Eliminar Liga (solo creador) */}
                        <div className="flex flex-wrap items-center gap-2">
                          {confirmLeagueAction === 'leave' ? (
                            <div className="flex items-center gap-2 bg-secondary/15 border border-secondary/50 px-3 py-1.5">
                              <span className="text-[11px] text-secondary">
                                ¿Salir de esta liga?
                              </span>
                              <button
                                type="button"
                                disabled={leagueActionBusy}
                                onClick={async () => {
                                  setLeagueActionBusy(true);
                                  try {
                                    const ok = await leaveOnlineLeague(activeLeague.id);
                                    if (ok) {
                                      setConfirmLeagueAction(null);
                                      setActiveTab('ligas');
                                    }
                                  } finally {
                                    setLeagueActionBusy(false);
                                  }
                                }}
                                className="px-2.5 py-1 bg-secondary text-white font-label-caps text-[9px] cursor-pointer"
                              >
                                SÍ, SALIR
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmLeagueAction(null)}
                                className="px-2 py-1 text-on-surface-variant font-label-caps text-[9px] cursor-pointer"
                              >
                                NO
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmLeagueAction('leave')}
                              className="px-3 py-1.5 border border-secondary/50 text-secondary font-label-caps text-[10px] hover:bg-secondary/10 cursor-pointer"
                            >
                              SALIRSE DE LA LIGA
                            </button>
                          )}

                          {isCreator &&
                            (confirmLeagueAction === 'delete' ? (
                              <div className="flex items-center gap-2 bg-red-600/20 border border-red-400 px-3 py-1.5">
                                <span className="text-[11px] text-red-200">
                                  ¿Eliminar liga para todos?
                                </span>
                                <button
                                  type="button"
                                  disabled={leagueActionBusy}
                                  onClick={async () => {
                                    setLeagueActionBusy(true);
                                    try {
                                      const ok = await deleteOnlineLeague(activeLeague.id);
                                      if (ok) {
                                        setConfirmLeagueAction(null);
                                        setActiveTab('ligas');
                                      }
                                    } finally {
                                      setLeagueActionBusy(false);
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-red-500 text-white font-label-caps text-[9px] cursor-pointer"
                                >
                                  SÍ, ELIMINAR
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmLeagueAction(null)}
                                  className="px-2 py-1 text-on-surface-variant font-label-caps text-[9px] cursor-pointer"
                                >
                                  NO
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmLeagueAction('delete')}
                                className="px-3 py-1.5 border border-red-500/60 text-red-300 font-label-caps text-[10px] hover:bg-red-500/15 cursor-pointer"
                              >
                                ELIMINAR LIGA
                              </button>
                            ))}
                        </div>
                      </div>

                      {activeLeague.lastChampionBanner && (
                        <div className="p-3 bg-amber-500/15 border border-amber-400/60 text-amber-200 text-xs flex items-center gap-2">
                          <span className="material-symbols-outlined text-base text-amber-300">
                            workspace_premium
                          </span>
                          <span>{activeLeague.lastChampionBanner}</span>
                        </div>
                      )}
                    </section>

                    {/* Sub-navegación de Liga */}
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'carrera', label: 'PADDOCK, FORO Y CLASIFICACIÓN', icon: 'leaderboard' },
                          { id: 'mercado', label: 'MERCADO PILOTOS (1–50)', icon: 'storefront' },
                          { id: 'hq', label: 'CUARTEL GENERAL 3D', icon: 'apartment' },
                          { id: 'tienda', label: 'TIENDA OFICIAL', icon: 'shopping_bag' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setLeagueSubTab(st.id)}
                          className={`px-3 sm:px-4 min-h-[42px] py-2 border font-label-caps text-[10px] flex items-center gap-1.5 cursor-pointer ${
                            leagueSubTab === st.id
                              ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                              : 'border-outline-variant/40 text-on-surface-variant hover:text-white'
                          }`}
                        >
                          <span className="material-symbols-outlined text-sm">{st.icon}</span>
                          {st.label}
                        </button>
                      ))}
                    </div>

                    {/* SUBTAB 1: CLASIFICACIÓN + PREPARACIÓN DE CARRERA + FORO */}
                    {leagueSubTab === 'carrera' && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-8 space-y-6">
                          {/* Clasificación Oficial */}
                          <div className="glass-panel border border-outline-variant/40 overflow-x-auto">
                            <div className="p-4 border-b border-white/10 flex items-center justify-between">
                              <span className="font-label-caps text-xs text-primary-fixed-dim">
                                CLASIFICACIÓN DE LIGA · TEMPORADA {activeLeague.seasonNumber ?? 1} · RONDA{' '}
                                {activeLeague.roundNumber}/{activeLeague.totalRounds}
                              </span>
                              <span className="font-data-mono text-xs text-on-surface-variant">
                                Próximo GP: {nextCircuit.name}
                              </span>
                            </div>
                            <table className="w-full text-left border-collapse min-w-[540px]">
                              <thead>
                                <tr className="border-b border-white/10 bg-[#0d111b] font-label-caps text-[9px] text-on-surface-variant">
                                  <th className="py-2.5 px-4">POS</th>
                                  <th className="py-2.5 px-4">ESCUDERÍA / MÁNAGER</th>
                                  <th className="py-2.5 px-3 text-center">CARR.</th>
                                  <th className="py-2.5 px-3 text-center">VIC.</th>
                                  <th className="py-2.5 px-3 text-center">POD.</th>
                                  <th className="py-2.5 px-4 text-right">PTS</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5 text-sm">
                                {activeLeague.members.map((m, idx) => (
                                  <tr
                                    key={m.id}
                                    className={m.isPlayer ? 'bg-primary-fixed-dim/15' : ''}
                                  >
                                    <td className="py-2.5 px-4 font-data-mono font-bold text-primary">
                                      P{idx + 1}
                                    </td>
                                    <td className="py-2.5 px-4">
                                      <div className="flex items-center gap-2">
                                        <span
                                          className="w-2.5 h-2.5 shrink-0"
                                          style={{ backgroundColor: m.teamColor }}
                                        />
                                        <div>
                                          <span
                                            className={`font-body-bold block ${
                                              m.isPlayer ? 'text-primary-fixed-dim' : 'text-primary'
                                            }`}
                                          >
                                            {m.teamName}
                                          </span>
                                          <span className="font-data-mono text-[10px] text-on-surface-variant">
                                            {m.managerName} · {m.country}
                                          </span>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-center font-data-mono text-xs">
                                      {m.racesCompleted}
                                    </td>
                                    <td className="py-2.5 px-3 text-center font-data-mono text-xs text-amber-300">
                                      {m.wins}
                                    </td>
                                    <td className="py-2.5 px-3 text-center font-data-mono text-xs">
                                      {m.podiums}
                                    </td>
                                    <td className="py-2.5 px-4 text-right font-data-mono font-bold text-primary-fixed-dim">
                                      {m.points}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Setup, Combustible, Práctica (3x) y Qualy (1v) */}
                          {renderStrategyAndSessionsPanel({
                            roomKey: `league:${activeLeague.id}`,
                            circuitId: activeLeague.nextCircuitId,
                            locked: sched.locked,
                            lockMessage:
                              sched.phase === 'locked'
                                ? 'BLOQUEO < 5 MIN'
                                : sched.phase === 'weekend_rest'
                                  ? 'DESCANSO SÁB/DOM'
                                  : sched.phase === 'completed_today'
                                    ? '1 CARRERA/DÍA COMPLETADA'
                                    : sched.phase === 'live'
                                      ? 'CARRERA EN DIRECTO'
                                      : undefined,
                            serverStrategy: myUserId
                              ? activeLeague.strategiesByUser?.[myUserId]
                              : undefined,
                            practiceEntries: activeLeague.practiceEntries ?? [],
                            qualyGrid: activeLeague.qualyGrid ?? [],
                            myPracticeRuns:
                              activeLeague.practiceEntries?.find(
                                (e) => e.userId === myUserId || e.managerName === account.username
                              )?.runsUsed ?? 0,
                            myQualyDone: Boolean(
                              activeLeague.qualyGrid?.some(
                                (q) => q.userId === myUserId || q.managerName === account.username
                              )
                            ),
                            onSaveStrategy: (strat) => saveLeagueStrategy(activeLeague.id, strat),
                            onRunPractice: (strat) => runLeaguePractice(activeLeague.id, strat),
                            onRunQualy: (strat) => runLeagueQualy(activeLeague.id, strat),
                          })}
                        </div>

                        {/* Columna derecha: Pilotos + Foro Oficial de Liga */}
                        <div className="lg:col-span-4 space-y-4">
                          <div className="glass-panel border border-outline-variant/40 p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                                TUS PILOTOS ({onlineProfile.drivers.length}/2)
                              </span>
                              <button
                                type="button"
                                onClick={() => setLeagueSubTab('mercado')}
                                className="font-label-caps text-[9px] text-amber-300 hover:underline cursor-pointer"
                              >
                                IR AL MERCADO
                              </button>
                            </div>

                            {onlineProfile.drivers.length === 0 ? (
                              <p className="text-xs text-secondary">
                                Correrás con pilotos reserva hasta que fiches en Mercado.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {onlineProfile.drivers.map((drv) => (
                                  <div
                                    key={drv.id}
                                    className="p-2.5 bg-[#0d111b] border border-outline-variant/35 flex items-center justify-between gap-2"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <PersonPortrait
                                        seedKey={`${drv.id}-${drv.name}`}
                                        role="driver"
                                        teamColor={onlineLivery.primaryColor}
                                        size={36}
                                      />
                                      <div className="min-w-0">
                                        <span className="font-body-bold text-xs text-primary block truncate">
                                          {drv.name}
                                        </span>
                                        <span className="font-data-mono text-[10px] text-on-surface-variant block">
                                          Ritmo {drv.pace}
                                        </span>
                                      </div>
                                    </div>
                                    <span className="px-2 py-0.5 bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 font-data-mono text-[10px] font-bold text-primary-fixed-dim">
                                      NVL {drv.level}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* FORO OFICIAL DE LIGA (WebSocket Persistente) */}
                          <div className="glass-panel border border-primary-fixed-dim/45 flex flex-col h-[520px]">
                            <div className="px-4 py-3 bg-[#0d111b] border-b border-white/10 flex items-center justify-between">
                              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                                FORO DE LIGA · CHAT DE ESCUDERÍAS
                              </span>
                              <span className="font-data-mono text-[10px] text-on-surface-variant">
                                {(activeLeague.chatMessages ?? []).length} msjs
                              </span>
                            </div>

                            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                              {(activeLeague.chatMessages ?? []).length === 0 ? (
                                <p className="text-xs text-on-surface-variant">
                                  Aún no hay mensajes en el foro. ¡Preséntate al resto de mánagers!
                                </p>
                              ) : (
                                (activeLeague.chatMessages ?? []).map((msg: OnlineChatMessage) => (
                                  <div
                                    key={msg.id}
                                    className={`p-2.5 border text-xs ${
                                      msg.isSystem
                                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                                        : msg.username === account.username
                                          ? 'bg-primary-fixed-dim/10 border-primary-fixed-dim/35'
                                          : 'bg-[#0e1320] border-white/10'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 mb-0.5">
                                      <span
                                        className={`font-body-bold ${
                                          msg.isSystem ? 'text-amber-300' : 'text-primary-fixed-dim'
                                        }`}
                                      >
                                        {msg.username}
                                      </span>
                                      <span className="font-data-mono text-[9px] text-on-surface-variant truncate">
                                        {msg.teamName}
                                      </span>
                                    </div>
                                    <p className="text-slate-100 break-words">{msg.text}</p>
                                  </div>
                                ))
                              )}
                              <div ref={leagueChatEndRef} />
                            </div>

                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const text = leagueChatDraft.trim();
                                if (!text || sendingLeagueChat) return;
                                setSendingLeagueChat(true);
                                try {
                                  const ok = await sendLeagueChat(activeLeague.id, text);
                                  if (ok) setLeagueChatDraft('');
                                } finally {
                                  setSendingLeagueChat(false);
                                }
                              }}
                              className="p-3 border-t border-white/10 flex gap-2 bg-[#0b0f1b]"
                            >
                              <input
                                type="text"
                                maxLength={280}
                                value={leagueChatDraft}
                                onChange={(e) => setLeagueChatDraft(e.target.value)}
                                placeholder="Escribe en el foro de la liga..."
                                className="flex-1 bg-[#141a2b] border border-outline-variant/40 px-3 py-2 text-xs text-white outline-none focus:border-primary-fixed-dim"
                              />
                              <button
                                type="submit"
                                disabled={sendingLeagueChat || !leagueChatDraft.trim()}
                                className="px-3.5 py-2 bg-primary-fixed-dim text-on-primary font-label-caps text-[10px] font-bold disabled:opacity-45 cursor-pointer"
                              >
                                ENVIAR
                              </button>
                            </form>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* SUBTAB 2: MERCADO DIRECTO DE PILOTOS */}
                    {leagueSubTab === 'mercado' && (
                      <div className="space-y-5">
                        <div className="glass-panel border border-amber-400/40 p-5 flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <span className="font-label-caps text-[10px] text-amber-300">
                              MERCADO DIRECTO · SIN NEGOCIACIONES · NIVELES 1–50
                            </span>
                            <h3 className="font-headline-md text-xl text-primary mt-0.5">
                              Ojeador Aleatorio de Pilotos Online
                            </h3>
                            <p className="text-xs text-on-surface-variant mt-1">
                              Probabilidad actual de aparición de pilotos altos (Nvl 24–50):{' '}
                              <strong className="text-amber-300">{highDriverOddsPct}%</strong> (Centro
                              Mercado Nvl {marketHqLevel}).
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => refreshOnlineMarket(false)}
                              className="px-4 py-2.5 border border-primary-fixed-dim text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim/15 cursor-pointer"
                            >
                              RENOVAR LISTA GRATIS
                            </button>
                            <button
                              type="button"
                              onClick={() => refreshOnlineMarket(true)}
                              className="px-4 py-2.5 bg-amber-400 text-black font-label-caps text-[10px] hover:brightness-110 cursor-pointer"
                            >
                              OJEO RÁPIDO (1 COIN)
                            </button>
                          </div>
                        </div>

                        <section className="space-y-2">
                          <span className="font-label-caps text-[10px] text-on-surface-variant">
                            TU ALINEACIÓN ACTUAL ({onlineProfile.drivers.length}/2)
                          </span>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {onlineProfile.drivers.map((drv) => (
                              <div
                                key={drv.id}
                                className="glass-panel border border-primary-fixed-dim/45 p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <PersonPortrait
                                    seedKey={`${drv.id}-${drv.name}`}
                                    role="driver"
                                    teamColor={onlineLivery.primaryColor}
                                    size={48}
                                  />
                                  <div className="min-w-0">
                                    <span className="font-data-mono text-xs text-primary-fixed-dim block">
                                      NIVEL {drv.level} / 50 · {drv.nationality}
                                    </span>
                                    <h4 className="font-headline-md text-lg text-primary truncate">
                                      {drv.name}
                                    </h4>
                                    <p className="font-data-mono text-xs text-on-surface-variant">
                                      Ritmo {drv.pace} · Ataque {drv.attack} · Defensa {drv.defense}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => sellOnlineDriver(drv.id)}
                                  className="w-full sm:w-auto px-3.5 min-h-[42px] py-2 border border-secondary/60 text-secondary hover:bg-secondary/15 font-label-caps text-[10px] cursor-pointer shrink-0"
                                >
                                  VENDER (+€{(drv.priceM * 0.72).toFixed(2)}M)
                                </button>
                              </div>
                            ))}
                          </div>
                        </section>

                        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {onlineProfile.marketPool.map((drv) => {
                            const isHigh = drv.level >= 24;
                            return (
                              <div
                                key={drv.id}
                                className={`glass-panel border p-4 flex flex-col justify-between gap-3 ${
                                  isHigh
                                    ? 'border-amber-400/55 bg-amber-500/[0.04]'
                                    : 'border-outline-variant/35'
                                }`}
                              >
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span
                                      className={`px-2 py-0.5 font-data-mono text-[10px] font-bold ${
                                        isHigh
                                          ? 'bg-amber-400 text-black'
                                          : 'bg-white/10 text-primary-fixed-dim'
                                      }`}
                                    >
                                      NVL {drv.level} / 50
                                    </span>
                                    <span className="font-data-mono text-xs text-emerald-300 font-bold">
                                      €{drv.priceM.toFixed(2)}M
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <PersonPortrait
                                      seedKey={`${drv.id}-${drv.name}`}
                                      role="driver"
                                      teamColor={isHigh ? '#f59e0b' : '#38bdf8'}
                                      size={46}
                                    />
                                    <div className="min-w-0">
                                      <h4 className="font-headline-md text-base sm:text-lg text-primary truncate">
                                        {drv.name} ({drv.nationality})
                                      </h4>
                                      <p className="text-xs text-on-surface-variant">
                                        {drv.age} años · {drv.specialty}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-4 gap-1 pt-1 font-data-mono text-[10px] text-center">
                                    <div className="bg-[#0c101b] p-1">
                                      <span className="text-on-surface-variant block">RIT</span>
                                      <strong className="text-primary">{drv.pace}</strong>
                                    </div>
                                    <div className="bg-[#0c101b] p-1">
                                      <span className="text-on-surface-variant block">ATQ</span>
                                      <strong className="text-primary">{drv.attack}</strong>
                                    </div>
                                    <div className="bg-[#0c101b] p-1">
                                      <span className="text-on-surface-variant block">DEF</span>
                                      <strong className="text-primary">{drv.defense}</strong>
                                    </div>
                                    <div className="bg-[#0c101b] p-1">
                                      <span className="text-on-surface-variant block">CNS</span>
                                      <strong className="text-primary">{drv.consistency}</strong>
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => buyOnlineDriver(drv)}
                                  className="w-full min-h-[42px] py-2.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-wider hover:brightness-110 cursor-pointer"
                                >
                                  FICHAR DIRECTO (€{drv.priceM.toFixed(2)}M)
                                </button>
                              </div>
                            );
                          })}
                        </section>
                      </div>
                    )}

                    {/* SUBTAB 3: CUARTEL GENERAL 3D ONLINE */}
                    {leagueSubTab === 'hq' && (
                      <OnlineHQ3DView
                        teamColor={onlineLivery.primaryColor}
                        onlineLevel={onlineLvlState.level}
                        budgetM={onlineProfile.onlineBudgetM}
                        modules={onlineProfile.hqModules}
                        onUpgradeModule={upgradeOnlineHQ}
                      />
                    )}

                    {/* SUBTAB 4: TIENDA OFICIAL */}
                    {leagueSubTab === 'tienda' && <OnlineStorePanel />}
                  </div>
                );
              })()
            )}
          </>
        )}

        {/* =============================================================== */}
        {/* TAB RANKED INTERNACIONAL (LUN–VIE / FIN DE SEMANA DESCANSO)     */}
        {/* =============================================================== */}
        {activeTab === 'ranked' && <OnlineRankedPanel />}
      </main>
    </div>
  );
}
