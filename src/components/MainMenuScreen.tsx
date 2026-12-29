import React, { useState } from 'react';
import { ASSETS } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { useTranslation } from '../i18n/translations';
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
  const { t, lang } = useTranslation();

  const [customStoryOpen, setCustomStoryOpen] = useState(false);
  const [donationOpen, setDonationOpen] = useState(false);
  const onlineLocked = !account.isAdmin;
  const customStoryUnlocked = Boolean(account.customStoryUnlocked);

  return (
    <div className="min-h-screen flex flex-col bg-[#07080d] relative overflow-x-hidden">
      <MainHeader />

      {/* División a pantalla completa: Modo Historia (izquierda) y Modo Online (derecha) */}
      <main className="relative flex-1 w-full grid grid-cols-1 lg:grid-cols-2 min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)]">
        {/* Botón flotante superior derecho: Diseña tu historia */}
        <div className="pointer-events-none fixed lg:absolute top-16 sm:top-20 lg:top-6 right-4 sm:right-6 z-30 flex justify-end">
          <button
            type="button"
            onClick={() => setCustomStoryOpen(true)}
            className={`pointer-events-auto px-4 py-2.5 min-h-[42px] border backdrop-blur-md flex items-center gap-2.5 cursor-pointer transition-all shadow-[0_12px_32px_rgba(0,0,0,0.45)] ${
              customStoryUnlocked
                ? 'bg-emerald-950/75 border-emerald-400/80 text-emerald-100 hover:bg-emerald-900/80'
                : 'bg-[#0e1220]/85 border-amber-400/80 text-amber-200 hover:bg-amber-500/25'
            }`}
          >
            <span className="material-symbols-outlined text-lg text-amber-300">
              {customStoryUnlocked ? 'auto_stories' : 'lock'}
            </span>
            <span className="font-headline-md text-xs tracking-wider uppercase whitespace-nowrap">
              {t('menuCustomStory')}
            </span>
            <span
              className={`font-data-mono text-[10px] px-1.5 py-0.5 border whitespace-nowrap ${
                customStoryUnlocked
                  ? 'border-emerald-400/60 text-emerald-200'
                  : 'border-amber-400/60 text-amber-300'
              }`}
            >
              {customStoryUnlocked ? t('menuCustomActive') : '3,99 €'}
            </span>
          </button>
        </div>

        {/* MITAD IZQUIERDA: MODO HISTORIA / OFFLINE */}
        <section className="relative overflow-hidden min-h-[48vh] lg:min-h-full flex flex-col justify-end border-b lg:border-b-0 lg:border-r border-white/15 group">
          <div className="absolute inset-0 z-0 transition-transform duration-700 group-hover:scale-105">
            <ImageWithFallback
              src={ASSETS.storyCardBg}
              alt={t('menuStoryTitle')}
              className="w-full h-full object-cover"
              fallbackIcon="history_edu"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08090f] via-[#0c0e16]/72 to-[#0b0d14]/25" />
          </div>

          <div className="relative z-10 p-6 sm:p-10 lg:p-14 xl:p-16 space-y-4 sm:space-y-6 max-w-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/20 pb-3">
              <span className="font-label-caps text-[10px] tracking-[0.22em] text-primary-fixed-dim">
                {t('menuStoryKicker')}
              </span>
              {story && (
                <span className="font-data-mono text-[11px] sm:text-xs text-primary">
                  {t('menuStoryActive')} · €{story.budgetM.toFixed(1)}M · {story.racesCompleted} GP
                </span>
              )}
            </div>

            <div>
              <h2 className="font-display-lg text-3xl sm:text-5xl xl:text-6xl text-white uppercase leading-none drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)]">
                {t('menuStoryTitle')}
              </h2>
              <p className="font-body-base text-slate-200/90 text-sm sm:text-base mt-3 max-w-xl leading-relaxed">
                {t('menuStoryDesc')}
              </p>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              {story ? (
                <>
                  <button
                    type="button"
                    onClick={continueStory}
                    className="flex-1 min-w-[200px] min-h-[48px] py-3.5 px-6 bg-primary-fixed-dim text-on-primary font-headline-md text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer shadow-lg"
                  >
                    {t('menuStoryLoad')}
                  </button>
                  <button
                    type="button"
                    onClick={deleteStoryAndRestart}
                    className="w-full sm:w-auto min-h-[48px] py-3.5 px-5 bg-[#090a0f]/85 border border-secondary-container/70 text-secondary font-label-caps text-xs hover:bg-secondary-container/20 transition-colors cursor-pointer"
                  >
                    {t('menuStoryReset')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setView('category_select')}
                  className="w-full sm:w-auto min-h-[48px] py-3.5 px-8 bg-secondary-container text-on-secondary-container font-headline-md text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer shadow-lg"
                >
                  {t('menuStoryStart')}
                </button>
              )}
            </div>
          </div>
        </section>

        {/* MITAD DERECHA: MODO ONLINE */}
        <section className="relative overflow-hidden min-h-[52vh] lg:min-h-full flex flex-col justify-end group bg-[#07080d]">
          <div className="absolute inset-0 z-0 transition-transform duration-1000 ease-out group-hover:scale-105">
            <ImageWithFallback
              src={ASSETS.onlineCardBg}
              alt={t('menuOnlineTitle')}
              className={`w-full h-full object-cover ${
                onlineLocked ? 'grayscale brightness-[0.55] contrast-[1.05]' : ''
              }`}
              fallbackIcon="public"
            />
            {onlineLocked ? (
              <div className="absolute inset-0 bg-gradient-to-t from-[#090a0f] via-[#0c0e14]/82 to-[#0b0d13]/58" />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-t from-[#08090f] via-[#0c0e16]/72 to-[#0b0d14]/25" />
            )}
          </div>

          {/* Marca de agua 2027 en grande + insignia superior bloqueada */}
          {onlineLocked && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-[14%] sm:top-[16%] lg:top-[18%] z-[2] flex items-center justify-center overflow-hidden px-4">
                <span
                  className="font-display-lg font-black select-none tracking-[-0.04em] leading-none text-transparent bg-clip-text"
                  style={{
                    fontSize: 'clamp(5.8rem, 15vw, 15.5rem)',
                    backgroundImage:
                      'linear-gradient(180deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.08) 60%, rgba(255,255,255,0.01) 100%)',
                  }}
                >
                  2027
                </span>
              </div>

              <div className="relative z-10 m-6 sm:m-10 self-start flex items-center gap-2 px-3.5 py-2 bg-[#120d14]/80 border border-rose-400/40">
                <span className="material-symbols-outlined text-base text-rose-300">
                  lock
                </span>
                <span className="font-label-caps text-[10px] tracking-[0.18em] text-rose-200">
                  {t('menuOnlineLockedBadge')}
                </span>
              </div>
            </>
          )}

          <div className="relative z-10 p-6 sm:p-10 lg:p-14 xl:p-16 pb-20 lg:pb-16 space-y-4 sm:space-y-6 mt-auto max-w-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/15">
              <span className="font-label-caps text-[10px] tracking-[0.22em] text-primary-fixed-dim">
                {onlineLocked ? t('menuOnlineKickerLocked') : t('menuOnlineKickerOpen')}
              </span>
              <span
                className={`font-data-mono text-[11px] sm:text-xs flex items-center gap-1.5 ${
                  onlineLocked ? 'text-rose-300/90' : 'text-emerald-300'
                }`}
              >
                <span className="material-symbols-outlined text-sm">
                  {onlineLocked ? 'lock' : 'public'}
                </span>
                {onlineLocked
                  ? t('menuOnlineClosed')
                  : `${t('menuOnlineLevel')} ${onlineProfile.onlineLevel} · ${account.onlineWins}W / ${account.onlineRaces}R`}
              </span>
            </div>

            <div>
              <h2
                className={`font-display-lg text-3xl sm:text-5xl xl:text-6xl uppercase leading-none drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)] ${
                  onlineLocked ? 'text-white/90' : 'text-white'
                }`}
              >
                {t('menuOnlineTitle')}
              </h2>
              <p
                className={`font-body-base text-sm sm:text-base mt-3 max-w-xl leading-relaxed ${
                  onlineLocked ? 'text-slate-300/90' : 'text-slate-200/90'
                }`}
              >
                {onlineLocked ? t('menuOnlineDescLocked') : t('menuOnlineDescOpen')}
              </p>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (onlineLocked) {
                    showToast(
                      lang === 'en'
                        ? 'Online Mode is currently locked for rework. Admin access only.'
                        : 'El Modo Online está bloqueado en remodelación. Acceso solo para administración.'
                    );
                    return;
                  }
                  setView('online_mode');
                }}
                className={`w-full sm:w-auto min-h-[48px] py-3.5 px-8 font-headline-md text-xs sm:text-sm tracking-widest transition-all flex items-center justify-center gap-2 ${
                  onlineLocked
                    ? 'bg-[#0e1018]/85 border border-rose-400/35 text-rose-200/80 hover:border-rose-400/55 cursor-not-allowed'
                    : 'bg-primary-fixed-dim text-on-primary hover:brightness-110 cursor-pointer shadow-lg'
                }`}
              >
                <span className="material-symbols-outlined text-base">
                  {onlineLocked ? 'lock' : 'public'}
                </span>
                <span>{onlineLocked ? t('menuOnlineBtnLocked') : t('menuOnlineBtnOpen')}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Botón flotante inferior derecho: Donaciones (EXCLUSIVO del menú principal) */}
        <button
          type="button"
          onClick={() => setDonationOpen(true)}
          className="absolute bottom-5 right-5 z-30 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0b101d]/85 hover:bg-rose-950/90 backdrop-blur-md border border-rose-400/55 text-rose-100 hover:text-white text-[11px] font-semibold tracking-wide transition-colors cursor-pointer shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          title={t('menuDonationsTitle')}
        >
          <span className="material-symbols-outlined text-sm text-rose-400">favorite</span>
          <span>{t('menuDonations')}</span>
        </button>
      </main>

      <CustomStoryModal open={customStoryOpen} onClose={() => setCustomStoryOpen(false)} />
      <DonationModal open={donationOpen} onClose={() => setDonationOpen(false)} />
    </div>
  );
}
