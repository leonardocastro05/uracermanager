import React, { useEffect, useRef, useState } from 'react';
import { ASSETS, DISCIPLINES_CONFIG, getRequiredDriverCount } from '../data/gameData';
import { isRosterComplete, useGame } from '../context/GameContext';
import { StoryTab } from '../types';
import { HQ3DView } from './HQ3DView';
import { ImageWithFallback } from './ImageWithFallback';
import { InboxAndSponsorsView } from './InboxAndSponsorsView';
import { MainHeader } from './MainHeader';
import { MoralRepMeters } from './MoralRepMeters';
import { SponsorsView } from './SponsorsView';
import { MarketView, RosterView } from './StaffAndMarketView';
import { SeasonProgressionTreeModal } from './SeasonProgressionTreeModal';
import { StoryGarage3DView } from './StoryGarage3DView';
import { TrainingAppView } from './TrainingAppView';
import { WeekendManagerView } from './WeekendManagerView';

interface TabletAppMeta {
  id: Exclude<StoryTab, 'home'>;
  label: string;
  subtitle: string;
  icon: string;
  tileBg: string;
  iconBg: string;
  labelColor: string;
}

const TABLET_APPS: TabletAppMeta[] = [
  {
    id: 'hq',
    label: 'Cuartel General',
    subtitle: 'Campus 3D y Piezas',
    icon: 'domain',
    tileBg: 'bg-white/82 hover:bg-white/95 border-cyan-200/90 hover:border-cyan-400',
    iconBg: 'bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-md',
    labelColor: 'text-sky-900',
  },
  {
    id: 'garage',
    label: 'Garaje 3D',
    subtitle: 'Diseño y Vehículo 3D',
    icon: 'directions_car',
    tileBg: 'bg-white/82 hover:bg-white/95 border-sky-200/90 hover:border-sky-400',
    iconBg: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-md',
    labelColor: 'text-sky-950',
  },
  {
    id: 'market',
    label: 'Mercado',
    subtitle: 'Despacho y Fichajes',
    icon: 'storefront',
    tileBg: 'bg-white/82 hover:bg-white/95 border-rose-200/90 hover:border-rose-400',
    iconBg: 'bg-gradient-to-br from-rose-500 to-orange-500 text-white shadow-md',
    labelColor: 'text-rose-950',
  },
  {
    id: 'roster',
    label: 'Plantilla',
    subtitle: 'Pilotos y Especialistas',
    icon: 'groups',
    tileBg: 'bg-white/82 hover:bg-white/95 border-indigo-200/90 hover:border-indigo-400',
    iconBg: 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md',
    labelColor: 'text-indigo-950',
  },
  {
    id: 'sponsors',
    label: 'Patrocinadores',
    subtitle: 'Acuerdos y Cláusulas 3x',
    icon: 'handshake',
    tileBg: 'bg-white/82 hover:bg-white/95 border-emerald-200/90 hover:border-emerald-400',
    iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md',
    labelColor: 'text-emerald-950',
  },
  {
    id: 'inbox',
    label: 'Email',
    subtitle: 'Notificaciones y Alertas',
    icon: 'mail',
    tileBg: 'bg-white/82 hover:bg-white/95 border-amber-200/90 hover:border-amber-400',
    iconBg: 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md',
    labelColor: 'text-amber-950',
  },
  {
    id: 'calendar',
    label: 'Calendario',
    subtitle: 'Temporada y Clasificación',
    icon: 'calendar_month',
    tileBg: 'bg-white/82 hover:bg-white/95 border-sky-200/90 hover:border-sky-500',
    iconBg: 'bg-gradient-to-br from-sky-600 to-cyan-500 text-white shadow-md',
    labelColor: 'text-sky-950',
  },
  {
    id: 'training',
    label: 'Entrenamiento',
    subtitle: 'Simulador de Pilotos',
    icon: 'sports_esports',
    tileBg: 'bg-white/82 hover:bg-white/95 border-violet-200/90 hover:border-violet-400',
    iconBg: 'bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-md',
    labelColor: 'text-violet-950',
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
    resolveSeasonEnd,
  } = useGame();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [trackFullscreen, setTrackFullscreen] = useState(false);

  // Estado para deslizar y desbloquear la tablet
  const [dragPct, setDragPct] = useState(0);
  const draggingRef = useRef(false);
  const trackRef = useRef<HTMLDivElement>(null);

  // Animación de instalación de las apps al aceptar el rescate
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

  // PANTALLA DE BLOQUEO DE LA TABLET (Estilo luminoso y translúcido del Modo Online)
  if (!story.tabletUnlocked) {
    return (
      <div className="h-screen w-full overflow-hidden flex flex-col relative bg-sky-100 text-slate-900">
        <div className="fixed inset-0 z-0 pointer-events-none">
          <ImageWithFallback
            src={ASSETS.onlineCardBg}
            alt="Circuito al amanecer"
            className="w-full h-full object-cover brightness-110 saturate-125"
            fallbackIcon="public"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-sky-100/40 via-white/15 to-amber-100/45" />
        </div>

        <div className="relative z-20">
          <MainHeader />
        </div>

        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-0 sm:p-5 font-store">
          <div className="w-full max-w-[1040px] h-full sm:max-h-[680px] rounded-none sm:rounded-[26px] border-0 sm:border-[6px] border-white/80 bg-white/30 backdrop-blur-md shadow-[0_28px_80px_rgba(14,116,144,0.22)] overflow-hidden relative flex flex-col justify-between">
            {/* Fondo luminoso de pantalla de la tablet */}
            <img
              src={ASSETS.onlineCardBg}
              alt="Fondo de pantalla Tablet"
              className="absolute inset-0 w-full h-full object-cover brightness-105 saturate-125"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-sky-950/35 via-sky-900/15 to-amber-950/40" />

            {/* Barra superior de tablet */}
            <div className="relative z-10 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 text-[11px] sm:text-xs font-bold text-white drop-shadow">
              <span>APEX PAD OS</span>
              <div className="w-3 h-3 rounded-full bg-white/40 border border-white/70 hidden sm:block" />
              <div className="flex items-center gap-3 tabular-nums">
                <span>5G PADDOCK</span>
                <span>94%</span>
              </div>
            </div>

            {/* Reloj central + notificación urgente */}
            <div className="relative z-10 text-center px-4 sm:px-6 space-y-5 my-auto">
              <div>
                <p className="text-xs font-extrabold tracking-[3px] text-amber-200 drop-shadow">
                  MIÉRCOLES · TEMPORADA 2026
                </p>
                <h1 className="text-6xl sm:text-8xl font-extrabold text-white tracking-tight mt-1 drop-shadow-[0_4px_24px_rgba(0,0,0,0.35)] tabular-nums">
                  09:42
                </h1>
              </div>

              <div className="max-w-md mx-auto bg-white/88 backdrop-blur-md border border-white/95 p-4 text-left space-y-1 shadow-[0_18px_40px_rgba(15,23,42,0.22)]">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-amber-700">
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-base">mail</span>
                    Email · Prioridad crítica
                  </span>
                  <span className="text-slate-500">Ahora</span>
                </div>
                <p className="font-extrabold text-sm text-slate-900">
                  Junta Liquidadora · {story.teamName}
                </p>
                <p className="text-xs text-slate-700">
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
                className="max-w-md mx-auto h-14 rounded-full bg-white/75 backdrop-blur-md border border-white/95 relative flex items-center justify-center select-none touch-none px-1.5 shadow-[0_10px_30px_rgba(15,23,42,0.2)]"
              >
                <span className="text-xs font-extrabold tracking-[2px] text-slate-800 pointer-events-none">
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
                  className="absolute w-11 h-11 rounded-full bg-gradient-to-br from-sky-500 to-amber-400 text-white flex items-center justify-center shadow-[0_6px_18px_rgba(2,132,199,0.45)] cursor-grab active:cursor-grabbing"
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
    <div className="h-screen w-full overflow-hidden flex flex-col relative bg-sky-100 text-slate-900">
      {/* Fondo luminoso idéntico al Modo Online */}
      {!isFullscreenTrack && (
        <div className="fixed inset-0 z-0 pointer-events-none">
          <ImageWithFallback
            src={ASSETS.onlineCardBg}
            alt="Parrilla y circuito del Modo Historia"
            className="w-full h-full object-cover brightness-110 saturate-125"
            fallbackIcon="public"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-sky-100/40 via-white/15 to-amber-100/45" />
        </div>
      )}

      {!isFullscreenTrack && (
        <div className="relative z-20">
          <MainHeader />
        </div>
      )}

      {/* Marco translúcido de Tablet OS ajustado al alto de pantalla (desaparece al salir a pista) */}
      <div
        className={
          isFullscreenTrack
            ? 'fixed inset-0 z-40 flex flex-col bg-[#06080f]'
            : 'relative z-10 flex-1 min-h-0 w-full max-w-[1480px] mx-auto px-0 sm:px-4 py-0 sm:py-2.5 flex flex-col font-store'
        }
      >
        <div
          className={
            isFullscreenTrack
              ? 'flex-1 min-h-0 bg-[#06080f] overflow-hidden flex flex-col relative'
              : 'flex-1 min-h-0 rounded-none sm:rounded-[20px] border-0 sm:border border-white/85 bg-white/30 backdrop-blur-sm shadow-[0_20px_60px_rgba(14,116,144,0.18)] overflow-hidden flex flex-col relative'
          }
        >
          {/* Barra superior de estado del OS (translúcida estilo Online) */}
          {!isFullscreenTrack && (
            <div className="shrink-0 bg-white/85 backdrop-blur-md border-b border-white/95 shadow-sm px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 min-w-0">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold text-sky-700 block truncate">
                    {leagueName}
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate block leading-tight">
                    {story.teamName}
                  </span>
                </div>

                {story.bankruptcyOfferAccepted && (
                  <>
                    <MoralRepMeters
                      compact
                      moral={story.moral}
                      reputacion={story.reputacion}
                      fama={story.fama}
                      showFama={story.difficulty === 'estresante'}
                    />

                    <div className="px-2.5 py-1 bg-white/90 border border-emerald-200 shadow-sm">
                      <span className="text-[9px] font-bold text-emerald-700 block leading-tight uppercase">
                        Saldo
                      </span>
                      <span
                        className={`text-xs sm:text-sm font-extrabold tabular-nums leading-tight ${
                          story.budgetM < 2 ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        €{story.budgetM.toFixed(2)}M
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                {story.bankruptcyOfferAccepted && (
                  <button
                    type="button"
                    onClick={() => setStoryTab(storyTab === 'garage' ? 'home' : 'garage')}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
                      storyTab === 'garage'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800'
                    }`}
                  >
                    Diseño 3D
                  </button>
                )}
                <button
                  type="button"
                  onClick={saveAndExitStory}
                  className="px-3 py-1.5 min-h-[36px] bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                >
                  Salir
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-3 py-1.5 min-h-[36px] bg-white/85 hover:bg-rose-50 border border-rose-300 text-rose-700 text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
                >
                  Reiniciar
                </button>
              </div>
            </div>
          )}

          {/* Aviso de Bancarrota */}
          {!isFullscreenTrack && story.bankrupt && (
            <div className="p-4 sm:p-5 bg-rose-50/95 backdrop-blur-md border-b border-rose-300 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-extrabold text-rose-800">Escudería en bancarrota</h3>
                <p className="text-xs sm:text-sm text-rose-900/85 mt-0.5">
                  La liquidez, moral o reputación han caído al umbral crítico. Elimina la partida
                  para empezar de nuevo.
                </p>
              </div>
              <button
                type="button"
                onClick={deleteStoryAndRestart}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer shrink-0 whitespace-nowrap"
              >
                Eliminar y reintentar
              </button>
            </div>
          )}

          {/* Área de Pantalla Principal */}
          <div
            className={`flex-1 min-h-0 relative custom-scrollbar ${
              storyTab === 'hq' || storyTab === 'garage'
                ? 'overflow-y-auto lg:overflow-hidden'
                : 'overflow-y-auto'
            }`}
          >
            {/* ESCRITORIO LUMINOSO Y TRANSLÚCIDO CON APPS */}
            {storyTab === 'home' && (
              <div className="min-h-full relative p-4 sm:p-7 flex flex-col justify-between gap-5">
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 bg-white/80 backdrop-blur-md border border-white/90 shadow-[0_10px_28px_rgba(14,116,144,0.12)] px-5 py-4">
                  <div>
                    <span className="text-[11px] font-extrabold text-sky-700">
                      Apex Pad OS ·{' '}
                      {story.bankruptcyOfferAccepted
                        ? 'Todas las apps instaladas'
                        : 'Modo recepción inicial'}
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
                      {story.bankruptcyOfferAccepted
                        ? `Panel de Control · ${story.teamName}`
                        : 'Tienes 1 correo urgente pendiente'}
                    </h1>
                  </div>

                  {story.bankruptcyOfferAccepted && (
                    <div className="flex items-center gap-4 text-xs font-semibold text-slate-700 tabular-nums">
                      <span>
                        Nivel cuenta{' '}
                        <strong className="text-sky-700 font-extrabold">{account.level}</strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span>
                        Temporadas completas{' '}
                        <strong className="text-amber-700 font-extrabold">
                          {story.seasonsCompleted}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Cuadrícula de Iconos de Apps de la Tablet */}
                <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 max-w-5xl mx-auto w-full">
                  {TABLET_APPS.map((app) => {
                    const installed = story.bankruptcyOfferAccepted || app.id === 'inbox';
                    const isCalLocked = app.id === 'calendar' && !rosterDone;
                    const badgeCount = app.id === 'inbox' ? unreadCount : 0;

                    return (
                      <button
                        key={app.id}
                        type="button"
                        disabled={!installed}
                        onClick={() => installed && setStoryTab(app.id)}
                        className={`group p-4 sm:p-5 text-left border backdrop-blur-md transition-all relative flex flex-col justify-between min-h-[124px] shadow-[0_10px_28px_rgba(14,116,144,0.12)] ${
                          installed
                            ? `${app.tileBg} hover:-translate-y-0.5 hover:shadow-[0_16px_36px_rgba(14,116,144,0.2)] cursor-pointer`
                            : 'bg-white/45 border-dashed border-white/70 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${
                              installed ? app.iconBg : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            <span className="material-symbols-outlined text-2xl">
                              {!installed ? 'downloading' : isCalLocked ? 'lock' : app.icon}
                            </span>
                          </div>
                          {badgeCount > 0 && (
                            <span className="w-6 h-6 rounded-full bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center shadow tabular-nums">
                              {badgeCount}
                            </span>
                          )}
                        </div>

                        <div className="mt-4">
                          <h3 className={`text-base sm:text-lg font-extrabold ${app.labelColor}`}>
                            {app.label}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5 font-medium">
                            {!installed
                              ? 'Se instala al aceptar oferta'
                              : isCalLocked
                                ? `Requiere ${getRequiredDriverCount(story.discipline)} pilotos y 3 técnicos`
                                : app.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {!story.bankruptcyOfferAccepted && (
                  <div className="relative z-10 max-w-2xl mx-auto w-full bg-amber-50/92 backdrop-blur-md border border-amber-300 shadow-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <p className="text-xs sm:text-sm text-amber-950 font-medium">
                      Abre la app <strong>Email</strong> para leer la propuesta de adquisición del
                      equipo en bancarrota e instalar el resto de aplicaciones en tu tablet.
                    </p>
                    <button
                      type="button"
                      onClick={() => setStoryTab('inbox')}
                      className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shrink-0 cursor-pointer whitespace-nowrap shadow-sm"
                    >
                      Abrir Email →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* CONTENIDO DE CADA APP ABIERTA */}
            {storyTab !== 'home' && (
              <div
                className={
                  isFullscreenTrack || storyTab === 'garage'
                    ? 'w-full h-full min-h-full'
                    : storyTab === 'hq'
                      ? 'max-w-[1440px] mx-auto px-2.5 sm:px-5 py-2 sm:py-3 lg:h-full lg:min-h-0 flex flex-col'
                      : 'max-w-[1400px] mx-auto px-2.5 sm:px-6 py-3 sm:py-4'
                }
              >
                {storyTab === 'hq' && <HQ3DView />}
                {storyTab === 'garage' && (
                  <StoryGarage3DView onOpenHq={() => setStoryTab('hq')} />
                )}
                {storyTab === 'roster' && <RosterView onGoMarket={() => setStoryTab('market')} />}
                {storyTab === 'market' && <MarketView />}
                {storyTab === 'sponsors' && <SponsorsView />}
                {storyTab === 'inbox' && (
                  <InboxAndSponsorsView onOfferAcceptedInstall={() => setInstallingPct(8)} />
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

          {/* Dock inferior translúcido de navegación rápida */}
          {!isFullscreenTrack && (
            <nav className="shrink-0 bg-white/85 backdrop-blur-md border-t border-white/95 shadow-[0_-6px_24px_rgba(14,116,144,0.1)] px-2 sm:px-5 py-1.5 flex items-center justify-between gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setStoryTab('home')}
                className={`px-3.5 py-2 min-h-[42px] text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-all ${
                  storyTab === 'home'
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'bg-white/75 hover:bg-white border border-slate-200/80 text-slate-800'
                }`}
              >
                <span className="material-symbols-outlined text-base">apps</span>
                <span className="hidden sm:inline">Escritorio</span>
              </button>

              <div className="flex items-center gap-1">
                {TABLET_APPS.map((app) => {
                  const enabled = story.bankruptcyOfferAccepted || app.id === 'inbox';
                  const active = storyTab === app.id;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      disabled={!enabled}
                      onClick={() => enabled && setStoryTab(app.id)}
                      className={`px-2.5 sm:px-3 py-2 min-h-[42px] text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all ${
                        !enabled
                          ? 'opacity-35 text-slate-400 cursor-not-allowed'
                          : active
                            ? 'bg-sky-600 text-white shadow-sm cursor-pointer'
                            : 'text-slate-700 hover:bg-white hover:text-slate-950 cursor-pointer'
                      }`}
                      title={app.label}
                    >
                      <span className="material-symbols-outlined text-base">{app.icon}</span>
                      <span className="hidden lg:inline">{app.label}</span>
                      {app.id === 'inbox' && unreadCount > 0 && (
                        <span className="w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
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
            <div className="absolute inset-0 z-50 bg-sky-950/35 backdrop-blur-md flex items-center justify-center p-6">
              <div className="max-w-lg w-full border border-white/95 bg-white/92 backdrop-blur-md p-6 sm:p-8 space-y-5 text-center shadow-2xl">
                <div className="w-16 h-16 mx-auto bg-gradient-to-br from-sky-500 to-cyan-500 text-white flex items-center justify-center shadow-lg">
                  <span className="material-symbols-outlined text-4xl">system_update</span>
                </div>
                <div>
                  <span className="text-xs font-extrabold text-sky-700">
                    Adquisición firmada · Apex Pad OS
                  </span>
                  <h2 className="text-2xl font-extrabold text-slate-900 mt-1">
                    Instalando aplicaciones...
                  </h2>
                </div>

                <div className="space-y-2">
                  <div className="h-3 bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all duration-200"
                      style={{ width: `${installingPct}%` }}
                    />
                  </div>
                  <p className="text-xs font-semibold text-slate-700 tabular-nums">
                    {installingPct}% · Cuartel General 3D, Mercado, Plantilla, Patrocinadores,
                    Calendario y Entrenamiento
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Árbol de Fin de Temporada: Ascender o cambiar de disciplina */}
      {!isFullscreenTrack && story.seasonEndPendingChoice && (
        <SeasonProgressionTreeModal
          story={story}
          isAdmin={Boolean(account.isAdmin)}
          onConfirmSelection={(targetDisc, targetTier) =>
            resolveSeasonEnd(targetDisc, targetTier)
          }
        />
      )}

      {/* Tutorial inicial tras instalar las apps */}
      {story.bankruptcyOfferAccepted && !story.tutorialDismissed && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 font-store">
          <div className="bg-white/95 backdrop-blur-md border border-white max-w-2xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl text-slate-900">
            <div>
              <span className="text-xs font-extrabold text-sky-700">
                Guía inicial del mánager · Tablet OS
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                Bienvenido a tu Tablet de Escudería
              </h2>
            </div>

            <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
              <p>
                <strong className="text-slate-900">Cuartel General 3D:</strong> Cámara satélite
                interactiva con Motor, Tecnología (Batería y DRS por separado), Alerones (Delantero
                y Trasero por separado), Zona de Fiabilidad (vida y sustitución de piezas) y
                Neumáticos (se abre tras completar 1 temporada y ser Nivel 10 de cuenta).
              </p>
              <p>
                <strong className="text-slate-900">Plantilla y Mercado:</strong> Contrata{' '}
                {getRequiredDriverCount(story.discipline)} Pilotos y 3 Especialistas en el Despacho
                negociando salario, importancia, bono de objetivos y duración. Al empezar en la
                división base, las estrellas Élite rechazarán bajar.
              </p>
              <p>
                <strong className="text-slate-900">Patrocinadores y Email:</strong> Firma patrocinio
                por carrera y por objetivo. Romper un contrato antes de tiempo cuesta el{' '}
                <strong>triple (3x)</strong>. Revisa Email para alertas de piezas, contratos y
                ofertas.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={dismissTutorial}
                className="px-8 py-3 min-h-[44px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs tracking-wide cursor-pointer shadow-sm"
              >
                Cerrar y empezar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación de Reiniciar */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 font-store">
          <div className="bg-white/95 backdrop-blur-md border border-rose-200 max-w-md w-full p-6 space-y-5 shadow-2xl text-slate-900">
            <h3 className="text-xl font-extrabold text-rose-700">
              ¿Eliminar progreso de la historia?
            </h3>
            <p className="text-sm text-slate-700">
              Se borrará la campaña actual y regresarás al selector de disciplina. Tu Nivel y XP de
              cuenta se conservan.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 min-h-[40px] bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  deleteStoryAndRestart();
                }}
                className="px-5 py-2 min-h-[40px] bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
