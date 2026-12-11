import React from 'react';
import { ASSETS } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { ImageWithFallback } from './ImageWithFallback';
import { MainHeader } from './MainHeader';

export function MainMenuScreen() {
  const { story, account, setView, continueStory, deleteStoryAndRestart } = useGame();

  return (
    <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
      <MainHeader />

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-3 sm:px-8 py-5 sm:py-12 flex flex-col justify-center gap-5 sm:gap-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
          <div>
            <p className="font-label-caps text-[10px] sm:text-xs text-primary-fixed-dim tracking-[3px] mb-1.5 sm:mb-2">
              SELECCIÓN PRINCIPAL DEL PADDOCK
            </p>
            <h1 className="font-display-lg text-2xl sm:text-5xl text-primary uppercase">
              Elige tu modalidad
            </h1>
          </div>
          <p className="font-body-base text-on-surface-variant max-w-md text-sm sm:text-base">
            Tu nivel de cuenta (<span className="font-data-mono text-primary">NVL {account.level}</span> ·{' '}
            <span className="font-data-mono text-primary-fixed-dim">{account.xp} XP</span>) se
            comparte entre el Modo Historia y el Modo Online para acelerar mejoras de HQ.
          </p>
        </div>

        {/* Dos tarjetas con imagen de fondo (Historia y Online) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* MODO HISTORIA */}
          <section className="glass-panel relative overflow-hidden min-h-[300px] sm:min-h-[420px] flex flex-col justify-end border border-outline-variant/40 hover:border-primary-fixed-dim/70 transition-all group">
            <div className="absolute inset-0 z-0 transition-transform duration-700 group-hover:scale-105">
              <ImageWithFallback
                src={ASSETS.storyCardBg}
                alt="Modo Historia - Circuito de Mónaco"
                className="w-full h-full object-cover"
                fallbackIcon="history_edu"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest via-surface/75 to-surface/25" />
            </div>

            <div className="relative z-10 p-4 sm:p-8 space-y-3.5 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <span className="bg-secondary-container text-on-secondary-container px-2.5 sm:px-3 py-1 font-label-caps text-[9px] sm:text-[10px] tracking-widest">
                  CAMPAÑA NARRATIVA Y GESTIÓN
                </span>
                {story && (
                  <span className="font-data-mono text-[11px] sm:text-xs text-primary-fixed-dim bg-surface/80 px-2.5 sm:px-3 py-1 border border-primary-fixed-dim/40">
                    PARTIDA ACTIVA · €{story.budgetM.toFixed(1)}M · {story.racesCompleted} CARRERAS
                  </span>
                )}
              </div>

              <div>
                <h2 className="font-display-lg text-2xl sm:text-4xl text-white uppercase">
                  Modo Historia
                </h2>
                <p className="font-body-base text-on-surface-variant text-sm sm:text-base mt-1.5 sm:mt-2 max-w-xl">
                  Revive el prólogo de cada disciplina, toma las riendas de una escudería en crisis
                  en 2026 desde tu Tablet, negocia en tu despacho, gestiona el Cuartel General 3D y
                  domina cada práctica hasta la carrera.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 sm:gap-3 pt-1 sm:pt-2">
                {story ? (
                  <>
                    <button
                      type="button"
                      onClick={continueStory}
                      className="flex-1 min-w-[180px] min-h-[44px] py-3 sm:py-3.5 px-5 sm:px-6 bg-primary-fixed-dim text-on-primary font-headline-md text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer"
                    >
                      CARGAR HISTORIA GUARDADA
                    </button>
                    <button
                      type="button"
                      onClick={deleteStoryAndRestart}
                      className="w-full sm:w-auto min-h-[44px] py-3 sm:py-3.5 px-5 bg-surface/85 border border-secondary/50 text-secondary font-label-caps text-xs hover:bg-secondary/15 transition-colors cursor-pointer"
                    >
                      ELIMINAR Y REINICIAR
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setView('category_select')}
                    className="w-full sm:w-auto min-h-[44px] py-3.5 px-8 bg-secondary-container text-on-secondary-container font-headline-md text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer"
                  >
                    COMENZAR MODO HISTORIA
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* MODO ONLINE */}
          <section className="glass-panel relative overflow-hidden min-h-[300px] sm:min-h-[420px] flex flex-col justify-end border border-outline-variant/40 hover:border-primary-fixed-dim/70 transition-all group">
            <div className="absolute inset-0 z-0 transition-transform duration-700 group-hover:scale-105">
              <ImageWithFallback
                src={ASSETS.onlineCardBg}
                alt="Modo Online - Telemetría de Carrera"
                className="w-full h-full object-cover"
                fallbackIcon="public"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest via-surface/80 to-surface/30" />
            </div>

            <div className="relative z-10 p-4 sm:p-8 space-y-3.5 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <span className="bg-primary-fixed-dim/20 text-primary-fixed-dim border border-primary-fixed-dim/40 px-2.5 sm:px-3 py-1 font-label-caps text-[9px] sm:text-[10px] tracking-widest">
                  LIGAS PÚBLICAS · RANKED INTERNACIONAL · TIENDA
                </span>
                <span
                  className={`font-data-mono text-[11px] sm:text-xs bg-surface/80 px-2.5 sm:px-3 py-1 border ${
                    account.level >= 10
                      ? 'text-emerald-300 border-emerald-400/40'
                      : 'text-amber-300 border-amber-400/40'
                  }`}
                >
                  {account.level >= 10
                    ? `DESBLOQUEADO · ${account.onlineWins}W / ${account.onlineRaces}R`
                    : `BLOQUEADO (NVL ${account.level}/10)`}
                </span>
              </div>

              <div>
                <h2 className="font-display-lg text-2xl sm:text-4xl text-white uppercase">
                  Modo Online
                </h2>
                <p className="font-body-base text-on-surface-variant text-sm sm:text-base mt-1.5 sm:mt-2 max-w-xl">
                  Progreso exponencial 1–50, ligas públicas con horario propio, mercado directo sin
                  negociaciones, HQ 3D Online, Tienda de Coins y Ranked mundial cada 7 días.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-1 sm:pt-2">
                <button
                  type="button"
                  onClick={() => setView('online_mode')}
                  className="w-full sm:w-auto min-h-[44px] py-3.5 px-8 bg-primary-fixed-dim text-on-primary font-headline-md text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer"
                >
                  {account.level >= 10
                    ? 'ENTRAR AL MODO ONLINE'
                    : `VER MODO ONLINE (NVL ${account.level}/10)`}
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
