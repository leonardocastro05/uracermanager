import React, { useMemo, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import { ASSETS, CIRCUITS_CALENDAR, DISCIPLINES_CONFIG } from '../data/gameData';
import {
  computeFairnessScore,
  computeOnlineLevelProgress,
  getHighLevelDriverChancePct,
  getRankBadgeForPlayer,
  ONLINE_SPONSORS,
  PRESET_LEAGUE_LOGOS,
} from '../data/onlineData';
import { DisciplineId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { LiveRaceView, OnlineRaceOverride } from './LiveRaceView';
import { MainHeader } from './MainHeader';
import { OnlineHQ3DView } from './OnlineHQ3DView';
import { OnlineRankedPanel } from './OnlineRankedPanel';
import { OnlineStorePanel } from './OnlineStorePanel';
import { PersonPortrait } from './PersonPortrait';
import { SponsorLogo } from './SponsorLogo';

type OnlineTab = 'inicio' | 'ligas' | 'mi_liga' | 'ranked';
type LeagueSubTab = 'carrera' | 'mercado' | 'hq' | 'tienda';

export function OnlineModeScreen() {
  const {
    account,
    onlineProfile,
    onlineLeagues,
    rankedServerPlayers,
    onlineLivery,
    setView,
    openCarCustomizer,
    selectOnlineSponsor,
    upgradeOnlineHQ,
    refreshOnlineMarket,
    buyOnlineDriver,
    sellOnlineDriver,
    createOnlineLeague,
    joinOnlineLeague,
    selectActiveLeague,
    completeOnlineLeagueRace,
    showToast,
  } = useGame();

  const [activeTab, setActiveTab] = useState<OnlineTab>(
    onlineProfile.activeLeagueId ? 'mi_liga' : 'inicio'
  );
  const [leagueSubTab, setLeagueSubTab] = useState<LeagueSubTab>('carrera');
  const [isRacingLive, setIsRacingLive] = useState(false);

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

  const onlineLvlState = computeOnlineLevelProgress(onlineProfile.onlineXp);

  // Calcular posición estimada en Ranked para insignia exacta (incl. Cabra Top 3 GOAT vs S)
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

  const activeLeague = useMemo(
    () => onlineLeagues.find((l) => l.id === onlineProfile.activeLeagueId) ?? null,
    [onlineLeagues, onlineProfile.activeLeagueId]
  );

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

        // Recorte cuadrado centrado exactamente a 300x300 px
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

  // =========================================================================
  // BLOQUEO POR NIVEL 10 GLOBAL
  // =========================================================================
  if (account.level < 10) {
    const pct = Math.min(100, Math.round((account.level / 10) * 100));
    return (
      <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
        <MainHeader onBack={() => setView('main_menu')} />
        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="max-w-2xl w-full glass-panel border border-secondary/50 p-6 sm:p-10 space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 bg-secondary/15 border border-secondary/50 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-3xl text-secondary">lock</span>
              </div>
              <div>
                <span className="font-label-caps text-[10px] text-secondary">
                  ACCESO RESTRINGIDO · REQUISITO DE CARRERA
                </span>
                <h1 className="font-display-lg text-2xl sm:text-4xl text-primary uppercase mt-1">
                  Modo Online Bloqueado
                </h1>
              </div>
            </div>

            <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
              Para acceder al ecosistema multijugador Online, Ligas Públicas, Tienda de Coins y
              Ranked Internacional, necesitas alcanzar como mínimo el{' '}
              <strong className="text-primary">Nivel 10 de cuenta global</strong> compitiendo en el
              Modo Historia.
            </p>

            <div className="bg-[#0d111b] border border-outline-variant/40 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-label-caps text-on-surface-variant">
                  PROGRESO DE DESBLOQUEO
                </span>
                <span className="font-data-mono font-bold text-primary-fixed-dim">
                  NIVEL {account.level} / 10
                </span>
              </div>
              <div className="h-2.5 w-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-primary-fixed-dim transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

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

  // =========================================================================
  // MODO CARRERA EN VIVO DE LIGA ONLINE (MISMO FORMATO OFFLINE)
  // =========================================================================
  if (isRacingLive && activeLeague) {
    const nextCircuit =
      CIRCUITS_CALENDAR.find((c) => c.id === activeLeague.nextCircuitId) ??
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

    const onlineRaceConfig: OnlineRaceOverride = {
      teamName: account.teamName || 'Scuderia Apex',
      livery: onlineLivery,
      discipline: activeLeague.discipline,
      trackSkin: onlineProfile.equippedTrackSkin,
      drivers: raceDrivers,
      hqStats: {
        engineLvl,
        aeroLvl,
        drsLvl,
        chassisLvl,
      },
      leagueMembers: activeLeague.members,
    };

    return (
      <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
        <MainHeader onBack={() => setIsRacingLive(false)} />
        <main className="flex-1 max-w-[1560px] w-full mx-auto px-3 sm:px-6 py-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 bg-[#101422] border border-primary-fixed-dim/35 px-4 py-2">
            <div className="flex items-center gap-3">
              <img
                src={activeLeague.logoUrl}
                alt={activeLeague.name}
                className="w-8 h-8 object-cover border border-white/20"
              />
              <div>
                <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                  CARRERA OFICIAL DE LIGA · RONDA {activeLeague.roundNumber}/{activeLeague.totalRounds}
                </span>
                <span className="font-headline-md text-sm text-primary">
                  {activeLeague.name} · {nextCircuit.name}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsRacingLive(false)}
              className="px-3 py-1.5 border border-secondary/50 text-secondary font-label-caps text-[10px] hover:bg-secondary/10 cursor-pointer"
            >
              ABANDONAR SALA
            </button>
          </div>

          <LiveRaceView
            circuit={nextCircuit}
            onlineRaceConfig={onlineRaceConfig}
            onRaceComplete={async (p1Pos, p2Pos, classification) => {
              await completeOnlineLeagueRace(activeLeague.id, p1Pos, p2Pos, classification);
              setIsRacingLive(false);
            }}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
      <MainHeader onBack={() => setView('main_menu')} />

      <main className="flex-1 max-w-[1460px] w-full mx-auto px-3 sm:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* BANNER SUPERIOR DE PERFIL ONLINE (CON INSIGNIA <img> DEBAJO DEL AVATAR) */}
        <section className="glass-panel border border-primary-fixed-dim/40 p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-5">
            {/* Avatar + Insignia SVG Ranked exactamente debajo del avatar */}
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
                  {account.teamName || 'Scuderia Apex'}
                </h1>
                <span className="font-data-mono text-xs text-on-surface-variant">
                  ({account.username})
                </span>
              </div>

              {/* Barra exponencial XP Online 1..50 */}
              <div className="max-w-md space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-label-caps text-[10px] text-tertiary-fixed-dim">
                    NIVEL ONLINE {onlineLvlState.level} / 50
                  </span>
                  <span className="font-data-mono text-[11px] text-on-surface-variant">
                    {onlineLvlState.level >= 50
                      ? 'NIVEL MÁXIMO ALCANZADO'
                      : `${onlineLvlState.xpInLevel} / ${onlineLvlState.xpNeeded} XP (Crecimiento Exponencial)`}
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

          {/* Saldos y botón Diseñador 3D */}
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
              { id: 'inicio', label: 'HOMEPAGE & TIENDA', icon: 'home' },
              { id: 'ligas', label: 'BUSCAR / CREAR LIGAS', icon: 'public' },
              {
                id: 'mi_liga',
                label: activeLeague ? `MI LIGA: ${activeLeague.name.toUpperCase()}` : 'MI LIGA',
                icon: 'emoji_events',
              },
              { id: 'ranked', label: 'RANKED INTERNACIONAL (7 DÍAS)', icon: 'military_tech' },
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
        {/* TAB 1: HOMEPAGE ONLINE (RESUMEN + PATROCINADORES COINS + TIENDA) */}
        {/* =============================================================== */}
        {activeTab === 'inicio' && (
          <div className="space-y-8">
            {/* Patrocinadores Online (Desbloqueo gratuito de Coins) */}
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

            {/* Acceso rápido a Liga o Tienda */}
            <OnlineStorePanel />
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2: LIGAS PÚBLICAS (BUSCADOR + CREAR LIGA)                    */}
        {/* =============================================================== */}
        {activeTab === 'ligas' && (
          <div className="space-y-6">
            <div className="glass-panel border border-outline-variant/40 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                  COMUNIDAD ABIERTA POR DEFECTO · HAZ AMIGOS Y CREA RIVALIDADES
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

            {/* CREADOR DE LIGA */}
            {showCreateForm && (
              <section className="glass-panel border border-secondary/50 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <span className="font-label-caps text-[10px] text-secondary">
                      FUNDAR LIGA PÚBLICA · INVITA A AMIGOS Y FAMILIA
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
                  {/* Columna Logo 300x300 */}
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

                  {/* Campos de Liga */}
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
                        HORARIO DE CARRERA DIARIA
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
                        DESCRIPCIÓN DE LA LIGA (GRAN FORMATO)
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

            {/* Filtros de búsqueda */}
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

            {/* Listado de Ligas Públicas */}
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
                        <span>Ronda {lg.roundNumber}/{lg.totalRounds}</span>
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
        {/* TAB 3: HOMEPAGE DE LIGA (CARRERA + MERCADO 1-50 + HQ 3D + TIENDA)*/}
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
                  desbloquear el mercado directo, tu sede HQ 3D Online y las carreras en vivo.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('ligas')}
                  className="px-7 py-3 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
                >
                  EXPLORAR LIGAS PÚBLICAS
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Banner de la Liga Activa */}
                <section className="glass-panel border border-primary-fixed-dim/45 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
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
                          Horario diario: {activeLeague.scheduleTime} · {activeLeague.country}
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

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeLeague.inviteCode).catch(() => {});
                        showToast(`Código de invitación copiado: ${activeLeague.inviteCode}`);
                      }}
                      className="px-4 py-2.5 bg-[#0d1220] border border-outline-variant/50 font-data-mono text-xs text-primary hover:border-primary-fixed-dim cursor-pointer"
                    >
                      CÓDIGO: {activeLeague.inviteCode}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRacingLive(true)}
                      className="px-6 py-3 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-base">flag</span>
                      CORRER CARRERA DE LIGA
                    </button>
                  </div>
                </section>

                {/* Sub-navegación de Liga */}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'carrera', label: 'CLASIFICACIÓN Y CARRERA', icon: 'leaderboard' },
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

                {/* SUBTAB 1: CLASIFICACIÓN & RESUMEN CARRERA */}
                {leagueSubTab === 'carrera' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-8 glass-panel border border-outline-variant/40 overflow-x-auto">
                      <div className="p-4 border-b border-white/10 flex items-center justify-between">
                        <span className="font-label-caps text-xs text-primary-fixed-dim">
                          CLASIFICACIÓN OFICIAL DE LIGA · RONDA {activeLeague.roundNumber}/
                          {activeLeague.totalRounds}
                        </span>
                        <span className="font-data-mono text-xs text-on-surface-variant">
                          Próximo GP:{' '}
                          {CIRCUITS_CALENDAR.find((c) => c.id === activeLeague.nextCircuitId)?.name ??
                            'España'}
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

                    {/* Alineación actual + botón directo */}
                    <div className="lg:col-span-4 space-y-4">
                      <div className="glass-panel border border-outline-variant/40 p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                            TUS PILOTOS TITULARES ({onlineProfile.drivers.length}/2)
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
                            No tienes pilotos en activo (correrás con reservas). Ficha en Mercado.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {onlineProfile.drivers.map((drv) => (
                              <div
                                key={drv.id}
                                className="p-3 bg-[#0d111b] border border-outline-variant/35 flex items-center justify-between gap-2.5"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <PersonPortrait
                                    seedKey={`${drv.id}-${drv.name}`}
                                    role="driver"
                                    teamColor={onlineLivery.primaryColor}
                                    size={40}
                                  />
                                  <div className="min-w-0">
                                    <span className="font-body-bold text-sm text-primary block truncate">
                                      {drv.name}
                                    </span>
                                    <span className="font-data-mono text-[10px] text-on-surface-variant block">
                                      {drv.nationality} · Ritmo {drv.pace} · {drv.specialty}
                                    </span>
                                  </div>
                                </div>
                                <span className="px-2 py-1 bg-primary-fixed-dim/15 border border-primary-fixed-dim/40 font-data-mono text-xs font-bold text-primary-fixed-dim shrink-0">
                                  NVL {drv.level}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="glass-panel border border-primary-fixed-dim/35 p-5 space-y-3">
                        <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
                          SIMULACIÓN EN VIVO 3D Y 2D
                        </span>
                        <p className="text-xs text-on-surface-variant leading-relaxed">
                          Disputa la carrera de Liga con el mismo sistema táctico en vivo (cámara
                          satélite, gestión de gomas, energía, BoP GT o relevos 24H) y suma XP
                          exponencial + puntos Ranked.
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsRacingLive(true)}
                          className="w-full py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
                        >
                          INICIAR CARRERA DE LIGA
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* SUBTAB 2: MERCADO DIRECTO DE PILOTOS (SIN NEGOCIACIONES, NVL 1-50) */}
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

                    {/* Tus Pilotos actuales (Vender directo) */}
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

                    {/* Catálogo de compra directa sin negociaciones */}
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

                {/* SUBTAB 4: TIENDA OFICIAL EMBEBIDA EN LA HOMEPAGE DE LIGA */}
                {leagueSubTab === 'tienda' && <OnlineStorePanel />}
              </div>
            )}
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 4: RANKED INTERNACIONAL (7 DÍAS)                            */}
        {/* =============================================================== */}
        {activeTab === 'ranked' && <OnlineRankedPanel />}
      </main>
    </div>
  );
}
