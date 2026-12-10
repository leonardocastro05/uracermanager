import React, { useEffect, useRef, useState } from 'react';
import { ASSETS, DISCIPLINES_CONFIG, getSeasonCalendar } from '../data/gameData';
import { isRosterComplete, useGame } from '../context/GameContext';
import { StoryTab } from '../types';
import { HQ3DView } from './HQ3DView';
import { InboxAndSponsorsView } from './InboxAndSponsorsView';
import { MainHeader } from './MainHeader';
import { SponsorsView } from './SponsorsView';
import { MarketView, RosterView } from './StaffAndMarketView';
import { TrainingAppView } from './TrainingAppView';
import { WeekendManagerView } from './WeekendManagerView';

interface TabletAppMeta {
  id: Exclude<StoryTab, 'home'>;
  label: string;
  subtitle: string;
  icon: string;
  accentBg: string;
}

const TABLET_APPS: TabletAppMeta[] = [
  {
    id: 'hq',
    label: 'Cuartel General',
    subtitle: 'Campus 3D y Piezas',
    icon: 'domain',
    accentBg: 'from-cyan-500/35 to-blue-700/40 border-cyan-400/60 text-cyan-200',
  },
  {
    id: 'market',
    label: 'Mercado',
    subtitle: 'Despacho y Fichajes',
    icon: 'storefront',
    accentBg: 'from-rose-500/35 to-red-800/40 border-rose-400/60 text-rose-200',
  },
  {
    id: 'roster',
    label: 'Plantilla',
    subtitle: 'Pilotos y Especialistas',
    icon: 'groups',
    accentBg: 'from-indigo-500/35 to-slate-800/50 border-indigo-400/60 text-indigo-200',
  },
  {
    id: 'sponsors',
    label: 'Patrocinadores',
    subtitle: 'Acuerdos y Cláusulas 3x',
    icon: 'handshake',
    accentBg: 'from-emerald-500/35 to-teal-800/40 border-emerald-400/60 text-emerald-200',
  },
  {
    id: 'inbox',
    label: 'Email',
    subtitle: 'Notificaciones y Alertas',
    icon: 'mail',
    accentBg: 'from-amber-500/35 to-orange-800/40 border-amber-400/60 text-amber-200',
  },
  {
    id: 'calendar',
    label: 'Calendario',
    subtitle: 'Temporada y Clasificación',
    icon: 'calendar_month',
    accentBg: 'from-sky-500/35 to-cyan-900/45 border-sky-400/60 text-sky-200',
  },
  {
    id: 'training',
    label: 'Entrenamiento',
    subtitle: 'Simulador de Pilotos',
    icon: 'sports_esports',
    accentBg: 'from-violet-500/35 to-purple-900/45 border-violet-400/60 text-violet-200',
  },
];

export function VirtualPC() {
  const {
    story,
    storyTab,
    setStoryTab,
    account,
    unlockTablet,
    saveAndExitStory,
    deleteStoryAndRestart,
    dismissTutorial,
    openCarCustomizer,
    resolveSeasonEnd,
  } = useGame();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [trackFullscreen, setTrackFullscreen] = useState(false);

  // Estado para deslizar y desbloquear la tablet
  const [dragPct, setDragPct] = useState(0);
  const draggingRef = useRef(false);
  const trackRef = useRef<HTMLDivElement>(null);

  // Animación de instalación de las 7 apps al aceptar el rescate
  const [installingPct, setInstallingPct] = useState<number | null>(null);

  useEffect(() => {
    if (storyTab !== 'calendar') {
      setTrackFullscreen(false);
    }
  }, [storyTab]);

  useEffect(() => {
    if (installingPct === null) return;
    if (installingPct >= 100) {
      const doneTimer = window.setTimeout(() => {
        setInstallingPct(null);
        setStoryTab('home');
      }, 450);
      return () => clearTimeout(doneTimer);
    }
    const step = window.setTimeout(() => {
      setInstallingPct((p) => (p === null ? null : Math.min(100, p + 12)));
    }, 180);
    return () => clearTimeout(step);
  }, [installingPct, setStoryTab]);

  if (!story) return null;

  const unreadCount = story.emails.filter((m) => !m.read).length;
  const rosterDone = isRosterComplete(story);
  const discMeta = DISCIPLINES_CONFIG[story.discipline];
  const leagueName = discMeta.tiers[story.seriesTierIndex]?.name ?? discMeta.title;

  const updateSlideFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const usable = Math.max(1, rect.width - 56);
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left - 28) / usable) * 100));
    setDragPct(pct);
    if (pct >= 84) {
      draggingRef.current = false;
      setDragPct(100);
      unlockTablet();
    }
  };

  // PANTALLA DE BLOQUEO DE LA TABLET (Arrastrar para desbloquear)
  if (!story.tabletUnlocked) {
    return (
      <div className="h-screen w-full overflow-hidden flex flex-col bg-[#06080f]">
        <MainHeader />
        <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-[1040px] h-full max-h-[680px] rounded-[26px] border-[8px] border-[#1c2333] bg-[#0a0e18] shadow-[0_30px_90px_rgba(0,0,0,0.85)] overflow-hidden relative flex flex-col justify-between">
            {/* Fondo de pantalla de la tablet */}
            <img
              src={ASSETS.loadingBg}
              alt="Fondo de pantalla Tablet"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/40 to-black/90" />

            {/* Barra superior de tablet */}
            <div className="relative z-10 flex items-center justify-between px-6 py-4 text-xs font-data-mono text-white/80">
              <span>APEX PAD OS · 2026</span>
              <div className="w-3 h-3 rounded-full bg-slate-800 border border-slate-600" />
              <div className="flex items-center gap-3">
                <span>5G PADDOCK</span>
                <span>94%</span>
              </div>
            </div>

            {/* Reloj central + notificación urgente */}
            <div className="relative z-10 text-center px-6 space-y-6 my-auto">
              <div>
                <p className="font-data-mono text-xs tracking-[4px] text-primary-fixed-dim">
                  MIÉRCOLES · TEMPORADA 2026
                </p>
                <h1 className="font-display-lg text-6xl sm:text-8xl text-white tracking-tight mt-1">
                  09:42
                </h1>
              </div>

              <div className="max-w-md mx-auto bg-[#0d1424]/92 border border-amber-400/55 p-4 text-left space-y-1 shadow-2xl">
                <div className="flex items-center justify-between text-[10px] font-label-caps text-amber-300">
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm">mail</span>
                    EMAIL · PRIORIDAD CRÍTICA
                  </span>
                  <span>AHORA</span>
                </div>
                <p className="font-body-bold text-sm text-white">
                  Junta Liquidadora · {story.teamName}
                </p>
                <p className="text-xs text-on-surface-variant">
                  Tienes una oferta urgente para quedarte con la escudería en bancarrota...
                </p>
              </div>
            </div>

            {/* Slider interactivo Arrastrar para desbloquear */}
            <div className="relative z-10 px-6 pb-10 pt-4">
              <div
                ref={trackRef}
                onPointerMove={(e) => {
                  if (draggingRef.current) updateSlideFromClientX(e.clientX);
                }}
                onPointerUp={() => {
                  if (!draggingRef.current) return;
                  draggingRef.current = false;
                  if (dragPct < 84) setDragPct(0);
                }}
                onPointerLeave={() => {
                  if (draggingRef.current) {
                    draggingRef.current = false;
                    if (dragPct < 84) setDragPct(0);
                  }
                }}
                className="max-w-md mx-auto h-14 rounded-full bg-white/10 border border-white/25 relative flex items-center justify-center select-none touch-none px-1.5"
              >
                <span className="font-label-caps text-[11px] tracking-[3px] text-white/80 pointer-events-none">
                  ARRASTRA PARA DESBLOQUEAR →
                </span>
                <div
                  role="slider"
                  aria-label="Desliza para desbloquear la tablet"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(dragPct)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'ArrowRight') unlockTablet();
                  }}
                  onPointerDown={(e) => {
                    draggingRef.current = true;
                    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
                  }}
                  style={{
                    left: `calc(${dragPct}% * 0.84 + 6px)`,
                  }}
                  className="absolute w-11 h-11 rounded-full bg-primary-fixed-dim text-on-primary flex items-center justify-center shadow-[0_0_20px_rgba(0,247,255,0.6)] cursor-grab active:cursor-grabbing"
                >
                  <span className="material-symbols-outlined text-xl">chevron_right</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isFullscreenTrack = storyTab === 'calendar' && trackFullscreen;

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col bg-[#06080f]">
      {!isFullscreenTrack && <MainHeader />}

      {/* Marco físico de Tablet OS ajustado 100% al alto de pantalla (desaparece al salir a pista) */}
      <div
        className={
          isFullscreenTrack
            ? 'fixed inset-0 z-40 flex flex-col bg-[#06080f]'
            : 'flex-1 min-h-0 w-full max-w-[1480px] mx-auto px-2 sm:px-4 py-2 flex flex-col'
        }
      >
        <div
          className={
            isFullscreenTrack
              ? 'flex-1 min-h-0 bg-[#06080f] overflow-hidden flex flex-col relative'
              : 'flex-1 min-h-0 rounded-[22px] border-[6px] border-[#1c2333] bg-[#0a0f1a] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col relative'
          }
        >
          {/* Barra superior de estado del OS de la Tablet */}
          {!isFullscreenTrack && (
          <div className="shrink-0 bg-[#0e1422] border-b border-outline-variant/35 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <div>
                <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                  {leagueName.toUpperCase()} · {story.difficulty.toUpperCase()}
                </span>
                <span className="font-headline-md text-sm sm:text-base text-white">
                  {story.teamName}
                </span>
              </div>

              {story.bankruptcyOfferAccepted && (
                <>
                  <div className="min-w-[96px]">
                    <div className="flex justify-between font-label-caps text-[9px]">
                      <span className="text-on-surface-variant">MORAL</span>
                      <span className="font-data-mono text-primary-fixed-dim">{story.moral}%</span>
                    </div>
                    <div className="h-1.5 bg-white/10 mt-1">
                      <div
                        className={`h-full ${
                          story.moral < 30 ? 'bg-secondary-container' : 'bg-primary-fixed-dim'
                        }`}
                        style={{ width: `${story.moral}%` }}
                      />
                    </div>
                  </div>

                  <div className="min-w-[96px]">
                    <div className="flex justify-between font-label-caps text-[9px]">
                      <span className="text-on-surface-variant">REPUTACIÓN</span>
                      <span className="font-data-mono text-tertiary-fixed-dim">
                        {story.reputacion}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/10 mt-1">
                      <div
                        className="h-full bg-tertiary-fixed-dim"
                        style={{ width: `${story.reputacion}%` }}
                      />
                    </div>
                  </div>

                  {story.difficulty === 'estresante' && (
                    <div className="min-w-[96px]">
                      <div className="flex justify-between font-label-caps text-[9px]">
                        <span className="text-secondary">FAMA</span>
                        <span className="font-data-mono text-secondary">{story.fama}%</span>
                      </div>
                      <div className="h-1.5 bg-white/10 mt-1">
                        <div className="h-full bg-secondary" style={{ width: `${story.fama}%` }} />
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="font-label-caps text-[9px] text-on-surface-variant block">
                      SALDO
                    </span>
                    <span
                      className={`font-data-mono text-sm sm:text-base font-bold tabular-nums ${
                        story.budgetM < 2 ? 'text-secondary' : 'text-emerald-400'
                      }`}
                    >
                      €{story.budgetM.toFixed(2)}M
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {story.bankruptcyOfferAccepted && (
                <button
                  type="button"
                  onClick={() => openCarCustomizer('story_pc')}
                  className="px-3 py-1.5 border border-primary-fixed-dim/40 text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim/10 cursor-pointer"
                >
                  DISEÑO 3D
                </button>
              )}
              <button
                type="button"
                onClick={saveAndExitStory}
                className="px-3 py-1.5 bg-primary-fixed-dim/15 border border-primary-fixed-dim/50 text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim hover:text-on-primary transition-colors cursor-pointer"
              >
                GUARDAR Y SALIR
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-3 py-1.5 border border-secondary/50 text-secondary font-label-caps text-[10px] hover:bg-secondary/15 cursor-pointer"
              >
                REINICIAR
              </button>
            </div>
          </div>
          )}

          {/* Aviso de Bancarrota */}
          {!isFullscreenTrack && story.bankrupt && (
            <div className="p-4 sm:p-6 bg-red-950/80 border-b border-red-500 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h3 className="font-display-lg text-xl text-red-200">ESCUDERÍA EN BANCARROTA</h3>
                <p className="text-xs sm:text-sm text-red-100 mt-0.5">
                  La liquidez, moral o reputación han caído al umbral crítico. Elimina la partida
                  para empezar de nuevo.
                </p>
              </div>
              <button
                type="button"
                onClick={deleteStoryAndRestart}
                className="px-5 py-2.5 bg-red-600 text-white font-label-caps text-xs cursor-pointer shrink-0"
              >
                ELIMINAR Y REINTENTAR
              </button>
            </div>
          )}

          {/* Área de Pantalla Principal de la Tablet */}
          <div className="flex-1 min-h-0 relative overflow-y-auto custom-scrollbar">
            {/* ESCRITORIO DE LA TABLET CON FONDO DE PANTALLA Y APPS */}
            {storyTab === 'home' && (
              <div className="min-h-full relative p-4 sm:p-6 flex flex-col justify-between gap-4">
                <img
                  src={ASSETS.loadingBg}
                  alt="Wallpaper Tablet"
                  className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#080c16]/80 via-[#080c16]/75 to-[#080c16]/95 pointer-events-none" />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                      APEX PAD OS · {story.bankruptcyOfferAccepted ? 'TODAS LAS APPS INSTALADAS' : 'MODO RECEPCIÓN INICIAL'}
                    </span>
                    <h1 className="font-display-lg text-2xl sm:text-3xl text-white mt-0.5">
                      {story.bankruptcyOfferAccepted
                        ? `Panel de Control · ${story.teamName}`
                        : 'Tienes 1 correo urgente pendiente'}
                    </h1>
                  </div>

                  {story.bankruptcyOfferAccepted && (
                    <div className="bg-[#0c1220]/90 border border-outline-variant/40 px-4 py-2 font-data-mono text-xs text-primary">
                      NVL CUENTA: <strong className="text-primary-fixed-dim">{account.level}</strong>{' '}
                      · TEMPORADAS COMPLETAS:{' '}
                      <strong className="text-amber-300">{story.seasonsCompleted}</strong>
                    </div>
                  )}
                </div>

                {/* Cuadrícula de Iconos de Apps de la Tablet */}
                <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 max-w-5xl mx-auto w-full">
                  {TABLET_APPS.map((app) => {
                    const installed =
                      story.bankruptcyOfferAccepted || app.id === 'inbox';
                    const isCalLocked = app.id === 'calendar' && !rosterDone;
                    const badgeCount = app.id === 'inbox' ? unreadCount : 0;

                    return (
                      <button
                        key={app.id}
                        type="button"
                        disabled={!installed}
                        onClick={() => installed && setStoryTab(app.id)}
                        className={`group p-4 text-left border transition-all relative flex flex-col justify-between min-h-[112px] ${
                          installed
                            ? `bg-gradient-to-br ${app.accentBg} hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(0,0,0,0.5)] cursor-pointer`
                            : 'bg-white/[0.02] border-dashed border-white/15 opacity-45 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="w-10 h-10 rounded-xl bg-black/45 border border-white/15 flex items-center justify-center">
                            <span className="material-symbols-outlined text-2xl">
                              {!installed ? 'downloading' : isCalLocked ? 'lock' : app.icon}
                            </span>
                          </div>
                          {badgeCount > 0 && (
                            <span className="w-6 h-6 rounded-full bg-red-600 text-white font-data-mono text-xs font-bold flex items-center justify-center shadow">
                              {badgeCount}
                            </span>
                          )}
                        </div>

                        <div className="mt-4">
                          <h3 className="font-headline-md text-base sm:text-lg text-white">
                            {app.label}
                          </h3>
                          <p className="text-[11px] text-white/75 mt-0.5">
                            {!installed
                              ? 'Se instala al aceptar oferta'
                              : isCalLocked
                                ? 'Requiere 2 pilotos y 3 técnicos'
                                : app.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {!story.bankruptcyOfferAccepted && (
                  <div className="relative z-10 max-w-2xl mx-auto w-full bg-amber-950/75 border border-amber-400/60 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <p className="text-xs sm:text-sm text-amber-100">
                      Abre la app <strong>Email</strong> para leer la propuesta de adquisición del
                      equipo en bancarrota e instalar el resto de aplicaciones en tu tablet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setStoryTab('inbox')}
                      className="px-5 py-2.5 bg-amber-400 text-slate-950 font-label-caps text-[10px] shrink-0 cursor-pointer"
                    >
                      ABRIR EMAIL →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* CONTENIDO DE CADA APP ABIERTA */}
            {storyTab !== 'home' && (
              <div
                className={
                  isFullscreenTrack
                    ? 'w-full h-full min-h-full'
                    : 'max-w-[1400px] mx-auto px-4 sm:px-6 py-4'
                }
              >
                {storyTab === 'hq' && <HQ3DView />}
                {storyTab === 'roster' && <RosterView onGoMarket={() => setStoryTab('market')} />}
                {storyTab === 'market' && <MarketView />}
                {storyTab === 'sponsors' && <SponsorsView />}
                {storyTab === 'inbox' && (
                  <InboxAndSponsorsView
                    onOfferAcceptedInstall={() => setInstallingPct(8)}
                  />
                )}
                {storyTab === 'training' && <TrainingAppView />}
                {storyTab === 'calendar' && (
                  <WeekendManagerView
                    onGoMarket={() => setStoryTab('market')}
                    onTrackFullscreenChange={setTrackFullscreen}
                  />
                )}
              </div>
            )}
          </div>

          {/* Dock inferior de navegación rápida de la Tablet */}
          {!isFullscreenTrack && (
          <nav className="shrink-0 bg-[#0d1320] border-t border-outline-variant/35 px-3 sm:px-5 py-1.5 flex items-center justify-between gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setStoryTab('home')}
              className={`px-3.5 py-2 font-label-caps text-[10px] flex items-center gap-1.5 border shrink-0 cursor-pointer ${
                storyTab === 'home'
                  ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
                  : 'border-outline-variant/35 text-on-surface hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-base">apps</span>
              <span>ESCRITORIO</span>
            </button>

            <div className="flex items-center gap-1.5">
              {TABLET_APPS.map((app) => {
                const enabled = story.bankruptcyOfferAccepted || app.id === 'inbox';
                const active = storyTab === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    disabled={!enabled}
                    onClick={() => enabled && setStoryTab(app.id)}
                    className={`px-3 py-2 font-label-caps text-[10px] flex items-center gap-1.5 border shrink-0 transition-colors ${
                      !enabled
                        ? 'opacity-30 border-transparent cursor-not-allowed'
                        : active
                          ? 'border-primary-fixed-dim bg-primary-fixed-dim/15 text-primary-fixed-dim cursor-pointer'
                          : 'border-transparent text-on-surface-variant hover:text-white cursor-pointer'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">{app.icon}</span>
                    <span className="hidden md:inline">{app.label}</span>
                    {app.id === 'inbox' && unreadCount > 0 && (
                      <span className="w-4 h-4 rounded-full bg-red-600 text-white font-data-mono text-[9px] flex items-center justify-center">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
          )}

          {/* Overlay de Instalación de Apps tras aceptar el equipo en bancarrota */}
          {installingPct !== null && (
            <div className="absolute inset-0 z-50 bg-[#060911]/95 flex items-center justify-center p-6">
              <div className="max-w-lg w-full border border-primary-fixed-dim/55 bg-[#0c1220] p-6 sm:p-8 space-y-5 text-center shadow-2xl">
                <span className="material-symbols-outlined text-5xl text-primary-fixed-dim">
                  system_update
                </span>
                <div>
                  <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                    ADQUISICIÓN FIRMADA · APEX PAD OS
                  </span>
                  <h2 className="font-display-lg text-2xl text-white mt-1">
                    INSTALANDO APLICACIONES...
                  </h2>
                </div>

                <div className="space-y-2">
                  <div className="h-3 bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-primary-fixed-dim transition-all duration-200"
                      style={{ width: `${installingPct}%` }}
                    />
                  </div>
                  <p className="font-data-mono text-xs text-primary-fixed-dim tabular-nums">
                    {installingPct}% · Cuartel General 3D, Mercado, Plantilla, Patrocinadores,
                    Calendario y Entrenamiento
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Fin de Temporada: Ascender de categoría o Permanecer */}
      {!isFullscreenTrack && story.seasonEndPendingChoice && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="glass-panel border border-primary-fixed-dim/60 max-w-xl w-full p-6 sm:p-8 space-y-5">
            <span className="font-label-caps text-[10px] text-tertiary-fixed-dim">
              TEMPORADA COMPLETADA · DECISIÓN DE CAMPEONATO
            </span>
            <h2 className="font-display-lg text-2xl sm:text-3xl text-white">
              ¡Fin de Temporada en {leagueName}!
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Has completado las {getSeasonCalendar(story.discipline, story.seriesTierIndex).length} carreras del calendario. Tu escudería suma{' '}
              <strong className="text-primary-fixed-dim">{story.standingsPoints} PTS</strong> y has
              completado <strong>{story.seasonsCompleted} temporada(s)</strong> (requisito clave para
              el Edificio de Neumáticos).
            </p>

            {story.seriesTierIndex < discMeta.tiers.length - 1 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => resolveSeasonEnd(true)}
                  className="py-3.5 px-4 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-wider cursor-pointer hover:brightness-110"
                >
                  ASCENDER A {discMeta.tiers[story.seriesTierIndex + 1].name.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => resolveSeasonEnd(false)}
                  className="py-3.5 px-4 border border-primary-fixed-dim/50 text-primary-fixed-dim font-headline-md text-xs tracking-wider cursor-pointer hover:bg-primary-fixed-dim/10"
                >
                  SEGUIR EN {leagueName.toUpperCase()}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => resolveSeasonEnd(false)}
                className="w-full py-3.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-wider cursor-pointer"
              >
                DEFENDER TÍTULO EN NUEVA TEMPORADA
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tutorial inicial tras instalar las apps */}
      {story.bankruptcyOfferAccepted && !story.tutorialDismissed && (
        <div className="fixed inset-0 z-50 bg-surface-container-lowest/95 flex items-center justify-center p-4">
          <div className="glass-panel border border-primary-fixed-dim/50 max-w-2xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div>
              <span className="font-label-caps text-[10px] text-primary-fixed-dim">
                GUÍA INICIAL DEL MÁNAGER · TABLET OS
              </span>
              <h2 className="font-display-lg text-2xl sm:text-3xl text-primary mt-1">
                Bienvenido a tu Tablet de Escudería
              </h2>
            </div>

            <div className="space-y-3 text-sm text-on-surface-variant leading-relaxed">
              <p>
                <strong className="text-primary">Cuartel General 3D:</strong> Cámara satélite
                interactiva con Motor, Tecnología (Batería y DRS por separado), Alerones (Delantero
                y Trasero por separado), Zona de Fiabilidad (vida y sustitución de piezas) y
                Neumáticos (se abre tras completar 1 temporada y ser Nivel 10 de cuenta).
              </p>
              <p>
                <strong className="text-primary">Plantilla y Mercado:</strong> Contrata 2 Pilotos y
                3 Especialistas en el Despacho negociando salario, importancia, bono de objetivos y
                duración. Al empezar en la división base, las estrellas Élite rechazarán bajar.
              </p>
              <p>
                <strong className="text-primary">Patrocinadores y Email:</strong> Firma patrocinio
                por carrera y por objetivo. Romper un contrato antes de tiempo cuesta el{' '}
                <strong>triple (3x)</strong>. Revisa Email para alertas de piezas, contratos y
                ofertas.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={dismissTutorial}
                className="px-8 py-3 bg-red-600 hover:bg-red-500 text-white font-headline-md text-xs tracking-widest cursor-pointer"
              >
                CERRAR
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación de Reiniciar */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-surface-container-lowest/95 flex items-center justify-center p-4">
          <div className="glass-panel border border-secondary/60 max-w-md w-full p-6 space-y-5">
            <h3 className="font-headline-md text-xl text-secondary">
              ¿ELIMINAR PROGRESO DE LA HISTORIA?
            </h3>
            <p className="text-sm text-on-surface-variant">
              Se borrará la campaña actual y regresarás al selector de disciplina. Tu Nivel y XP de
              cuenta se conservan.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 border border-outline-variant/40 font-label-caps text-[10px] cursor-pointer"
              >
                CANCELAR
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  deleteStoryAndRestart();
                }}
                className="px-5 py-2 bg-red-600 text-white font-label-caps text-[10px] cursor-pointer"
              >
                SÍ, ELIMINAR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
