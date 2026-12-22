/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { AudioController } from './components/AudioController';
import { CategorySelectScreen } from './components/CategorySelectScreen';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenuScreen } from './components/MainMenuScreen';
import { OnlineModeScreen } from './components/OnlineModeScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Prologue1986Screen } from './components/Prologue1986Screen';
import { RotateDeviceOverlay } from './components/RotateDeviceOverlay';
import { SettingsModal } from './components/SettingsModal';
import { VirtualPC } from './components/VirtualPC';

const AuthIntroScreen = lazy(() =>
  import('./components/AuthIntroScreen').then((m) => ({ default: m.AuthIntroScreen }))
);

const CarCustomizer3D = lazy(() =>
  import('./components/CarCustomizer3D').then((m) => ({ default: m.CarCustomizer3D }))
);

function AppRouter() {
  const { view, toast, clearToast, latestSignupBanner, dismissSignupBanner } = useGame();
  const showSignupNotice =
    Boolean(latestSignupBanner) &&
    (view === 'main_menu' ||
      view === 'online_mode' ||
      view === 'category_select' ||
      view === 'story_pc');

  return (
    <>
      <AudioController />

      {view === 'auth' && (
        <Suspense

        >
          <AuthIntroScreen />
        </Suspense>
      )}
      {view === 'loading' && <LoadingScreen />}
      {view === 'main_menu' && <MainMenuScreen />}
      {view === 'category_select' && <CategorySelectScreen />}
      {view === 'prologue_1986' && <Prologue1986Screen />}
      {view === 'story_pc' && <VirtualPC />}
      {view === 'online_mode' && <OnlineModeScreen />}
      {view === 'car_customizer' && (
        <Suspense fallback={<div className="min-h-screen bg-surface" />}>
          <CarCustomizer3D />
        </Suspense>
      )}

      <SettingsModal />
      <RotateDeviceOverlay />
      <OfflineIndicator />

      <div
        aria-hidden="true"
        className="fixed bottom-2 left-3 z-40 pointer-events-none select-none font-data-mono text-[9px] sm:text-[10px] tracking-[0.26em] uppercase text-white/30 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
      >
        BETA · URACERMANAGER
      </div>

      {showSignupNotice && latestSignupBanner && (
        <div
          role="status"
          className={`fixed right-4 z-40 px-3 py-1.5 bg-[#0b101d]/90 border border-emerald-400/35 text-xs text-slate-200 flex items-center gap-2 shadow-[0_4px_16px_rgba(0,0,0,0.5)] max-w-xs ${
            toast ? 'bottom-20' : 'bottom-3'
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
          <span className="truncate">
            <strong className="text-emerald-300 font-body-bold">
              {latestSignupBanner.username}
            </strong>{' '}
            se ha unido a la experiencia
          </span>
          <button
            type="button"
            onClick={dismissSignupBanner}
            className="text-white/50 hover:text-white cursor-pointer ml-1"
            aria-label="Ocultar aviso de nuevo jugador"
          >
            <span className="material-symbols-outlined text-sm leading-none">close</span>
          </button>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 glass-panel border border-primary-fixed-dim/55 px-5 py-3 flex items-center gap-3 shadow-[0_0_24px_rgba(245,158,11,0.22)] max-w-md"
        >
          <span className="material-symbols-outlined text-primary-fixed-dim text-lg">
            info
          </span>
          <span className="font-body-bold text-sm text-primary">{toast}</span>
          <button
            type="button"
            onClick={clearToast}
            className="text-on-surface-variant hover:text-primary ml-2 cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <GameProvider>
      <AppRouter />
    </GameProvider>
  );
}
