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
import { Prologue1986Screen } from './components/Prologue1986Screen';
import { SettingsModal } from './components/SettingsModal';
import { VirtualPC } from './components/VirtualPC';

const AuthIntroScreen = lazy(() =>
  import('./components/AuthIntroScreen').then((m) => ({ default: m.AuthIntroScreen }))
);

const CarCustomizer3D = lazy(() =>
  import('./components/CarCustomizer3D').then((m) => ({ default: m.CarCustomizer3D }))
);

function AppRouter() {
  const { view, toast, clearToast } = useGame();

  return (
    <>
      <AudioController />

      {view === 'auth' && (
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#070809] flex items-center justify-center font-data-mono text-xs text-[#d9a441] tracking-widest">
              INICIALIZANDO INTRO 3D...
            </div>
          }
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
        <Suspense
          fallback={
            <div className="min-h-screen bg-surface flex items-center justify-center font-label-caps text-xs text-primary-fixed-dim">
              CARGANDO SHOWROOM 3D...
            </div>
          }
        >
          <CarCustomizer3D />
        </Suspense>
      )}

      <SettingsModal />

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
