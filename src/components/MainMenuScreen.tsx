import React, { useState } from 'react';
import { ASSETS } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { CustomStoryModal } from './CustomStoryModal';
import { DonationModal } from './DonationModal';
import { ImageWithFallback } from './ImageWithFallback';
import { MainHeader } from './MainHeader';

export function MainMenuScreen() {
  const {
    story,
    account,
    onlineProfile,
    setView,
    continueStory,
    deleteStoryAndRestart,
    showToast,
  } = useGame();

  const [customStoryOpen, setCustomStoryOpen] = useState(false);
  const [donationOpen, setDonationOpen] = useState(false);
  const onlineLocked = !account.isAdmin;
  const customStoryUnlocked = Boolean(account.customStoryUnlocked);

  return (
    <div className="min-h-screen flex flex-col bg-surface telemetry-grid relative">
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

          <button
            type="button"
            onClick={() => setCustomStoryOpen(true)}
            className={`self-start md:self-auto px-4 py-2.5 min-h-[42px] border flex items-center gap-2.5 cursor-pointer transition-all shadow-sm ${
              customStoryUnlocked
                ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200 hover:bg-emerald-500/25'
                : 'bg-[#121624]/90 border-amber-400/70 text-amber-200 hover:bg-amber-500/20'
            }`}
          >
            <span className="material-symbols-outlined text-lg text-amber-300">
              {customStoryUnlocked ? 'auto_stories' : 'lock'}
            </span>
            <span className="font-headline-md text-xs tracking-wider uppercase whitespace-nowrap">
              Diseña tu historia
            </span>
            <span
              className={`font-data-mono text-[10px] px-1.5 py-0.5 border whitespace-nowrap ${
                customStoryUnlocked
                  ? 'border-emerald-400/60 text-emerald-200'
                  : 'border-amber-400/60 text-amber-300'
              }`}
            >
              {customStoryUnlocked ? 'ACTIVO' : '3,99 €'}
            </span>
          </button>
        </div>

        {/* Dos tarjetas principales: Modo Historia (Offline) y Modo Online */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* MODO HISTORIA / OFFLINE */}
          <section className="glass-panel relative overflow-hidden min-h-[320px] sm:min-h-[440px] flex flex-col justify-end border border-outline-variant/50 hover:border-primary-fixed-dim/80 transition-all group">
            <div className="absolute inset-0 z-0 transition-transform duration-700 group-hover:scale-105">
              <ImageWithFallback
                src={ASSETS.storyCardBg}
                alt="Modo Historia - Bandera roja al atardecer"
                className="w-full h-full object-cover"
                fallbackIcon="history_edu"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090a0f] via-[#0f1016]/82 to-[#0f1016]/25" />
            </div>

            <div className="relative z-10 p-5 sm:p-8 space-y-4 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                <span className="font-label-caps text-[10px] tracking-[0.2em] text-primary-fixed-dim">
                  CAMPAÑA OFFLINE · GESTIÓN DE ESCUDERÍA
                </span>
                {story && (
                  <span className="font-data-mono text-[11px] sm:text-xs text-primary">
                    ACTIVA · €{story.budgetM.toFixed(1)}M · {story.racesCompleted} GP
                  </span>
                )}
              </div>

              <div>
                <h2 className="font-display-lg text-2xl sm:text-4xl text-white uppercase">
                  Modo Historia
                </h2>
                <p className="font-body-base text-on-surface-variant text-sm sm:text-base mt-1.5 sm:mt-2 max-w-xl">
                  Revive el peor día de un piloto y compite para volver a lo alto. Lo que pase después es cosa tuya...
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 sm:gap-3 pt-1">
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
                      className="w-full sm:w-auto min-h-[44px] py-3 sm:py-3.5 px-5 bg-[#090a0f]/85 border border-secondary-container/70 text-secondary font-label-caps text-xs hover:bg-secondary-container/20 transition-colors cursor-pointer"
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

          {/* MODO ONLINE (CANDADO ACTIVO · EN REMODELACIÓN, SOLO ADMIN) */}
          <section
            className={`glass-panel relative overflow-hidden min-h-[320px] sm:min-h-[440px] flex flex-col justify-end border transition-all group ${
              onlineLocked
                ? 'border-secondary-container/60'
                : 'border-primary-fixed-dim/55 hover:border-primary-fixed-dim'
            }`}
          >
            <div className="absolute inset-0 z-0 transition-transform duration-700 group-hover:scale-105">
              <ImageWithFallback
                src={ASSETS.onlineCardBg}
                alt="Modo Online - Parrilla mojada al atardecer"
                className={`w-full h-full object-cover ${onlineLocked ? 'grayscale opacity-55' : ''}`}
                fallbackIcon="public"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090a0f] via-[#0f1016]/85 to-[#0f1016]/35" />
            </div>

            {onlineLocked && (
              <div className="relative z-10 m-4 sm:m-6 self-start inline-flex items-center gap-2 px-3 py-1.5 bg-[#0b0e17]/90 border border-secondary/60 text-secondary">
                <span className="material-symbols-outlined text-base">lock</span>
                <span className="font-label-caps text-[10px] tracking-widest">
                  BLOQUEADO EN REMODELACIÓN · SOLO ADMIN
                </span>
              </div>
            )}

            <div className="relative z-10 p-5 sm:p-8 space-y-4 sm:space-y-5 mt-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                <span className="font-label-caps text-[10px] tracking-[0.2em] text-primary-fixed-dim">
                  {onlineLocked
                    ? 'MODO EN REMODELACIÓN · PRÓXIMAMENTE'
                    : 'LIGAS L–V · COMUNIDAD 24/7 · RANKED'}
                </span>
                <span
                  className={`font-data-mono text-[11px] sm:text-xs flex items-center gap-1.5 ${
                    onlineLocked ? 'text-secondary' : 'text-emerald-300'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm">
                    {onlineLocked ? 'lock' : 'public'}
                  </span>
                  {onlineLocked
                    ? 'ACCESO CERRADO'
                    : `NVL ONLINE ${onlineProfile.onlineLevel} · ${account.onlineWins}W / ${account.onlineRaces}R`}
                </span>
              </div>

              <div>
                <h2 className="font-display-lg text-2xl sm:text-4xl text-white uppercase">
                  Modo Online
                </h2>
                <p className="font-body-base text-on-surface-variant text-sm sm:text-base mt-1.5 sm:mt-2 max-w-xl">
                  {onlineLocked
                    ? 'Estamos rediseñando y limpiando el modo multijugador Online para ofrecer una experiencia mucho más pulida. Disponible solo para administración.'
                    : 'Compite en ligas diarias con horarios reales, carreras infinitas de comunidad, foro en vivo, práctica, clasificación y podio.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onlineLocked) {
                      showToast('Modo Online cerrado por remodelación. Solo disponible para la cuenta Admin.');
                      return;
                    }
                    setView('online_mode');
                  }}
                  className={`w-full sm:w-auto min-h-[44px] py-3.5 px-8 font-headline-md text-xs sm:text-sm tracking-widest transition-all flex items-center justify-center gap-2 ${
                    onlineLocked
                      ? 'bg-[#121622] border border-secondary/60 text-secondary hover:bg-secondary/10 cursor-not-allowed'
                      : 'bg-primary-fixed-dim text-on-primary hover:brightness-110 cursor-pointer'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">
                    {onlineLocked ? 'lock' : 'public'}
                  </span>
                  {onlineLocked ? 'MODO ONLINE BLOQUEADO' : 'ENTRAR AL MODO ONLINE'}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Botón discreto de Donaciones (EXCLUSIVO del menú principal, abajo a la derecha) */}
        <div className="flex justify-end pt-1 pb-8 sm:pb-6">
          <button
            type="button"
            onClick={() => setDonationOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0b101d]/85 hover:bg-rose-950/80 border border-rose-400/45 text-rose-200 hover:text-white text-[11px] font-semibold tracking-wide transition-colors cursor-pointer shadow-md"
            title="Apoyo voluntario para mantener vivo uRacerManager"
          >
            <span className="material-symbols-outlined text-sm text-rose-400">favorite</span>
            <span>Donaciones</span>
          </button>
        </div>
      </main>

      <CustomStoryModal open={customStoryOpen} onClose={() => setCustomStoryOpen(false)} />
      <DonationModal open={donationOpen} onClose={() => setDonationOpen(false)} />
    </div>
  );
}

