import React, { useEffect, useState } from 'react';
import { ASSETS } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { ImageWithFallback } from './ImageWithFallback';

export function LoadingScreen() {
  const { setView } = useGame();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (progress >= 100) {
      const t = setTimeout(() => setView('main_menu'), 280);
      return () => clearTimeout(t);
    }
    const timer = setInterval(() => {
      setProgress((prev) => Math.min(100, prev + 5));
    }, 55);
    return () => clearInterval(timer);
  }, [progress >= 100, setView]);

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between overflow-hidden bg-surface">
      {/* Imagen de fondo */}
      <div className="absolute inset-0 z-0">
        <ImageWithFallback
          src={ASSETS.loadingBg}
          alt="Pista al atardecer con bandera roja - uRacer Manager"
          className="w-full h-full object-cover scale-105"
          fallbackIcon="sports_motorsports"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest via-surface/70 to-surface-container-lowest/80" />
      </div>

      <div className="scanline" />

      {/* Encabezado sutil */}
      <div className="relative z-10 p-8 flex justify-between items-center">
        <span className="font-label-caps text-primary-fixed-dim tracking-[3px]">
          <span className="normal-case">uRacer Manager</span> · PADDOCK COMMAND
        </span>
        <button
          type="button"
          onClick={() => setView('main_menu')}
          className="font-label-caps text-[10px] px-4 py-2 border border-outline-variant/40 text-on-surface-variant hover:text-primary hover:border-primary-fixed-dim transition-colors cursor-pointer"
        >
          SALTAR INTRO
        </button>
      </div>

      {/* Centro de marca */}
      <div className="relative z-10 px-6 max-w-3xl mx-auto text-center space-y-5">
        <div className="inline-flex items-center justify-center p-4 glass-panel border border-primary-fixed-dim/40 mb-2">
          <svg viewBox="0 0 48 48" className="w-14 h-14" fill="none" aria-hidden="true">
            <polygon
              points="24,3 44,14 44,34 24,45 4,34 4,14"
              stroke="#f59e0b"
              strokeWidth="2"
              fill="#0f1016"
            />
            <path d="M13 31 L24 12 L35 31 L29 31 L24 21 L19 31 Z" fill="#fbbf24" />
            <rect x="17" y="33" width="14" height="3" fill="#dc2626" />
          </svg>
        </div>

        <h1 className="font-display-lg text-4xl sm:text-6xl text-primary tracking-[3px]">
          uRacer Manager
        </h1>
        <p className="font-body-base text-lg text-on-surface-variant max-w-xl mx-auto">
          Gestión integral de escudería, telemetría en vivo, ingeniería 2D y estrategia de carrera.
        </p>
      </div>

      {/* Barra de carga inferior */}
      <div className="relative z-10 p-8 sm:p-12 max-w-2xl w-full mx-auto space-y-3">
        <div className="flex justify-between items-center">
          <span className="font-label-caps text-[10px] text-primary-fixed-dim">
            {progress < 40
              ? 'CARGANDO TELEMETRÍA DEL PADDOCK...'
              : progress < 80
                ? 'SINCRONIZANDO BASE DE DATOS DE PILOTOS...'
                : 'PREPARANDO MURO DE BOXES...'}
          </span>
          <span className="font-data-mono text-sm text-primary">{progress}%</span>
        </div>
        <div className="h-2 bg-white/10 w-full overflow-hidden border border-outline-variant/30">
          <div
            className="h-full bg-gradient-to-r from-primary-fixed-dim via-primary-container to-secondary-container transition-all duration-100"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
