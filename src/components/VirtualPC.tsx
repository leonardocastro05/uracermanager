import React, { useEffect, useRef, useState } from 'react';
import { ASSETS, DISCIPLINES_CONFIG, getRequiredDriverCount } from '../data/gameData';
import { isRosterComplete, useGame } from '../context/GameContext';
import { StoryTab } from '../types';
import { CampusTransitionOverlay } from './CampusTransitionOverlay';
import { HQ3DView } from './HQ3DView';
import { ImageWithFallback } from './ImageWithFallback';
import { InboxAndSponsorsView } from './InboxAndSponsorsView';
import { MainHeader } from './MainHeader';
import { MoralRepMeters } from './MoralRepMeters';
import { SponsorsView } from './SponsorsView';
import { SeasonProgressionTreeModal } from './SeasonProgressionTreeModal';
import { StoryGarage3DView } from './StoryGarage3DView';
import { StoryHub3DView } from './StoryHub3DView';
import { TeamAndMarketHubView } from './TeamAndMarketHubView';
import { TrainingAppView } from './TrainingAppView';
import { WeekendManagerView } from './WeekendManagerView';

interface FooterNavItem {
  id: 'team_hub' | 'garage' | 'sponsors' | 'training' | 'hq' | 'inbox' | 'calendar';
  label: string;
  icon: string;
  targetTab: Exclude<StoryTab, 'home'>;
}

// Email y Calendario viven exclusivamente en el footer (no como edificios del campus).
const CAMPUS_FOOTER_BUILDINGS: FooterNavItem[] = [
  { id: 'team_hub', label: 'Plantilla y Mercado', icon: 'apartment', targetTab: 'roster' },
  { id: 'garage', label: 'Garaje 3D', icon: 'directions_car', targetTab: 'garage' },
  { id: 'sponsors', label: 'Patrocinadores', icon: 'handshake', targetTab: 'sponsors' },
  { id: 'training', label: 'Entrenamiento', icon: 'sports_esports', targetTab: 'training' },
  { id: 'hq', label: 'Cuartel (Este)', icon: 'explore', targetTab: 'hq' },
];

const FOOTER_ONLY_APPS: FooterNavItem[] = [
  { id: 'inbox', label: 'Email', icon: 'mail', targetTab: 'inbox' },
  { id: 'calendar', label: 'Calendario', icon: 'calendar_month', targetTab: 'calendar' },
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
  const [campusTransition, setCampusTransition] = useState<'to_hq' | 'to_campus' | null>(null);

  // Estado para deslizar y desbloquear la tablet
  const [dragPct, setDragPct] = useState(0);
  const draggingRef = useRef(false);
  const trackRef = useRef<HTMLDivElement>(null);

  // Animación de instalación de las apps al aceptar el rescate
  const [installingPct, setInstallingPct] = useState<number | null>(null);

  const travelToHQ = () => {
    if (storyTab === 'hq' || campusTransition) return;
    setCampusTransition('to_hq');
  };

  const travelToCampus = () => {
    if (storyTab === 'home' || campusTransition) return;
    setCampusTransition('to_campus');
  };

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
      <div className="h-[100dvh] w-full overflow-hidden flex flex-col relative bg-sky-100 text-slate-900">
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

        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center p-0 sm:p-5 short:p-0 font-store">
          <div className="w-full max-w-[1040px] h-full sm:max-h-[680px] rounded-none sm:rounded-[26px] short:rounded-none border-0 sm:border-[6px] short:border-0 border-white/80 bg-white/30 backdrop-blur-md shadow-[0_28px_80px_rgba(14,116,144,0.22)] overflow-hidden relative flex flex-col justify-between">
            {/* Fondo luminoso de pantalla de la tablet */}
            <img
              src={ASSETS.onlineCardBg}
              alt="Fondo de pantalla Tablet"
              className="absolute inset-0 w-full h-full object-cover brightness-105 saturate-125"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-sky-950/35 via-sky-900/15 to-amber-950/40" />

            {/* Barra superior de tablet */}
            <div className="relative z-10 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 short:py-1.5 text-[11px] sm:text-xs font-bold text-white drop-shadow">
              <span>APEX PAD OS</span>
              <div className="w-3 h-3 rounded-full bg-white/40 border border-white/70 hidden sm:block short:hidden" />
              <div className="flex items-center gap-3 tabular-nums">
                <span>5G PADDOCK</span>
                <span>94%</span>
              </div>
            </div>

            {/* Reloj central + notificación urgente */}
            <div className="relative z-10 text-center px-4 sm:px-6 space-y-5 short:space-y-2 my-auto">
              <div>
                <p className="text-xs short:text-[10px] font-extrabold tracking-[3px] text-amber-200 drop-shadow">
                  MIÉRCOLES · TEMPORADA 2026
                </p>
                <h1 className="text-6xl sm:text-8xl short:text-4xl font-extrabold text-white tracking-tight mt-1 short:mt-0.5 drop-shadow-[0_4px_24px_rgba(0,0,0,0.35)] tabular-nums">
                  09:42
                </h1>
              </div>

              <div className="max-w-md mx-auto bg-white/88 backdrop-blur-md border border-white/95 p-4 short:p-2.5 text-left space-y-1 short:space-y-0.5 shadow-[0_18px_40px_rgba(15,23,42,0.22)]">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-amber-700">
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-base">mail</span>
                    Email · Prioridad crítica
                  </span>
                  <span className="text-slate-500">Ahora</span>
                </div>
                <p className="font-extrabold text-sm short:text-xs text-slate-900">
                  Junta Liquidadora · {story.teamName}
                </p>
                <p className="text-xs short:text-[11px] text-slate-700">
                  Tienes una oferta urgente para quedarte con la escudería en bancarrota...
                </p>
              </div>
            </div>

            {/* Slider interactivo Arrastrar para desbloquear */}
            <div className="relative z-10 px-6 pb-10 pt-4 short:pb-3 short:pt-2">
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
                className="max-w-md mx-auto h-14 short:h-11 rounded-full bg-white/75 backdrop-blur-md border border-white/95 relative flex items-center justify-center select-none touch-none px-1.5 shadow-[0_10px_30px_rgba(15,23,42,0.2)]"
              >
                <span className="text-xs short:text-[10px] font-extrabold tracking-[2px] text-slate-800 pointer-events-none">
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
                  className="absolute w-11 h-11 short:w-9 short:h-9 rounded-full bg-gradient-to-br from-sky-500 to-amber-400 text-white flex items-center justify-center shadow-[0_6px_18px_rgba(2,132,199,0.45)] cursor-grab active:cursor-grabbing"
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
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col relative bg-sky-100 text-slate-900">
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
            : 'relative z-10 flex-1 min-h-0 w-full max-w-[1480px] mx-auto px-0 sm:px-4 short:px-0 py-0 sm:py-2.5 short:py-0 flex flex-col font-store'
        }
      >
        <div
          className={
            isFullscreenTrack
              ? 'flex-1 min-h-0 bg-[#06080f] overflow-hidden flex flex-col relative'
              : 'flex-1 min-h-0 rounded-none sm:rounded-[20px] short:rounded-none border-0 sm:border short:border-0 border-white/85 bg-white/30 backdrop-blur-sm shadow-[0_20px_60px_rgba(14,116,144,0.18)] overflow-hidden flex flex-col relative'
          }
        >
          {/* Barra superior de estado del OS (translúcida estilo Online) */}
          {!isFullscreenTrack && (
            <div className="shrink-0 bg-white/85 backdrop-blur-md border-b border-white/95 shadow-sm px-3 sm:px-5 short:px-2.5 py-2 short:py-1 flex flex-wrap short:flex-nowrap items-center justify-between gap-2 short:gap-1.5 overflow-x-auto">
              <div className="flex flex-wrap short:flex-nowrap items-center gap-2.5 sm:gap-4 short:gap-2 min-w-0">
                <div className="min-w-0 shrink-0">
                  <span className="text-[10px] short:text-[8.5px] font-extrabold text-sky-700 block truncate leading-tight">
                    {leagueName}
                  </span>
                  <span className="text-sm sm:text-base short:text-xs font-extrabold text-slate-900 truncate block leading-tight">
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

                    <div className="px-2.5 py-1 short:px-2 short:py-0.5 bg-white/90 border border-emerald-200 shadow-sm shrink-0">
                      <span className="text-[9px] short:text-[8px] font-bold text-emerald-700 block leading-tight uppercase">
                        Saldo
                      </span>
                      <span
                        className={`text-xs sm:text-sm short:text-[11px] font-extrabold tabular-nums leading-tight ${
                          story.budgetM < 2 ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        €{story.budgetM.toFixed(2)}M
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 short:gap-1 ml-auto shrink-0">
                {story.bankruptcyOfferAccepted && (
                  <button
                    type="button"
                    onClick={() => setStoryTab(storyTab === 'garage' ? 'home' : 'garage')}
                    className={`px-3 py-1.5 short:px-2 short:py-1 min-h-[36px] short:min-h-[28px] text-xs short:text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition-colors ${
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
                  className="px-3 py-1.5 short:px-2 short:py-1 min-h-[36px] short:min-h-[28px] bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs short:text-[11px] font-extrabold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                >
                  Salir
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-3 py-1.5 short:px-2 short:py-1 min-h-[36px] short:min-h-[28px] bg-white/85 hover:bg-rose-50 border border-rose-300 text-rose-700 text-xs short:text-[11px] font-extrabold cursor-pointer whitespace-nowrap transition-colors"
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
              storyTab === 'home' || storyTab === 'hq' || storyTab === 'garage'
                ? 'overflow-hidden'
                : 'overflow-y-auto'
            }`}
          >
            {/* INFRAESTRUCTURA 3D COMPLETA DEL CAMPUS (EDIFICIOS + BUZÓN DEL ESTE) */}
            {storyTab === 'home' && (
              <StoryHub3DView
                unlocked={story.bankruptcyOfferAccepted}
                onSelectBuilding={(target) => {
                  if (target === 'team_hub') setStoryTab('roster');
                  else setStoryTab(target);
                }}
                onTravelEastToHQ={travelToHQ}
                onOpenInbox={() => setStoryTab('inbox')}
              />
            )}

            {/* CONTENIDO DE CADA EDIFICIO / APP ABIERTA */}
            {storyTab !== 'home' && (
              <div
                className={
                  isFullscreenTrack || storyTab === 'garage'
                    ? 'w-full h-full min-h-full'
                    : storyTab === 'hq'
                      ? 'max-w-[1440px] mx-auto px-2.5 sm:px-5 short:px-2 py-2 sm:py-3 short:py-1 h-full min-h-0 flex flex-col'
                      : 'max-w-[1400px] mx-auto px-2.5 sm:px-6 py-3 sm:py-4 short:py-2'
                }
              >
                {storyTab === 'hq' && <HQ3DView onBackToCampus={travelToCampus} />}
                {storyTab === 'garage' && <StoryGarage3DView onOpenHq={travelToHQ} />}
                {(storyTab === 'roster' || storyTab === 'market') && (
                  <TeamAndMarketHubView
                    activeSubTab={storyTab === 'market' ? 'market' : 'roster'}
                    onChangeSubTab={(sub) => setStoryTab(sub)}
                  />
                )}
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

          {/* Dock inferior: Campus + Edificios + Email y Calendario EXCLUSIVOS del footer */}
          {!isFullscreenTrack && (
            <nav className="shrink-0 bg-white/90 border-t border-white shadow-[0_-6px_24px_rgba(14,116,144,0.1)] px-2 sm:px-4 py-1.5 short:py-1 flex items-center justify-between gap-2 short:gap-1 overflow-x-auto">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => (storyTab === 'hq' ? travelToCampus() : setStoryTab('home'))}
                  className={`px-3 sm:px-3.5 short:px-2.5 py-2 short:py-1 min-h-[42px] short:min-h-[32px] rounded-xl short:rounded-lg text-xs short:text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-all ${
                    storyTab === 'home'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">domain</span>
                  <span className="hidden sm:inline">Campus</span>
                </button>

                <span className="h-6 short:h-4 w-px bg-slate-200 mx-1 hidden md:block" />

                {CAMPUS_FOOTER_BUILDINGS.map((item) => {
                  const enabled = story.bankruptcyOfferAccepted;
                  const active =
                    item.id === 'team_hub'
                      ? storyTab === 'roster' || storyTab === 'market'
                      : storyTab === item.targetTab;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!enabled}
                      onClick={() => {
                        if (!enabled) return;
                        if (item.id === 'hq') travelToHQ();
                        else setStoryTab(item.targetTab);
                      }}
                      className={`px-2.5 sm:px-3 short:px-2 py-2 short:py-1 min-h-[42px] short:min-h-[32px] rounded-xl short:rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all ${
                        !enabled
                          ? 'opacity-35 text-slate-400 cursor-not-allowed'
                          : active
                            ? item.id === 'hq'
                              ? 'bg-sky-700 text-white shadow-sm cursor-pointer'
                              : 'bg-slate-900 text-white shadow-sm cursor-pointer'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 cursor-pointer'
                      }`}
                      title={item.label}
                    >
                      <span className="material-symbols-outlined text-base">{item.icon}</span>
                      <span className="hidden xl:inline">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sección exclusiva del footer: Email y Calendario */}
              <div className="flex items-center gap-1.5 short:gap-1 shrink-0 pl-2 border-l border-slate-200">
                {FOOTER_ONLY_APPS.map((app) => {
                  const isCal = app.id === 'calendar';
                  const enabled = story.bankruptcyOfferAccepted || app.id === 'inbox';
                  const active = storyTab === app.targetTab;
                  const lockedCal = isCal && !rosterDone;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      disabled={!enabled}
                      onClick={() => enabled && setStoryTab(app.targetTab)}
                      className={`px-3 short:px-2.5 py-2 short:py-1 min-h-[42px] short:min-h-[32px] rounded-xl short:rounded-lg text-xs short:text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all ${
                        !enabled
                          ? 'opacity-35 text-slate-400 cursor-not-allowed'
                          : active
                            ? isCal
                              ? 'bg-sky-600 text-white shadow-sm cursor-pointer'
                              : 'bg-amber-500 text-slate-950 shadow-sm cursor-pointer'
                            : isCal
                              ? 'bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 cursor-pointer'
                              : 'bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 cursor-pointer'
                      }`}
                      title={
                        lockedCal
                          ? `Requiere ${getRequiredDriverCount(story.discipline)} pilotos y 3 técnicos`
                          : app.label
                      }
                    >
                      <span className="material-symbols-outlined text-base">
                        {lockedCal ? 'lock' : app.icon}
                      </span>
                      <span className="hidden sm:inline">{app.label}</span>
                      {app.id === 'inbox' && unreadCount > 0 && (
                        <span className="w-5 h-5 short:w-4 short:h-4 rounded-full bg-rose-600 text-white text-[10px] short:text-[9px] font-extrabold flex items-center justify-center tabular-nums">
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
      {/* Transición animada de viento y nieve rumbo al Cuartel General (Este) */}
      {campusTransition && (
        <CampusTransitionOverlay
          direction={campusTransition}
          onMidpoint={() => setStoryTab(campusTransition === 'to_hq' ? 'hq' : 'home')}
          onComplete={() => setCampusTransition(null)}
        />
      )}
    </div>
  );
}
