import React from 'react';
import { useGame } from '../context/GameContext';

export function SettingsModal() {
  const {
    settings,
    settingsOpen,
    setSettingsOpen,
    updateSettings,
  } = useGame();

  if (!settingsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false);
      }}
    >
      <div className="w-full max-w-2xl bg-[#0e1017] border border-primary-fixed-dim/55 shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="px-6 py-4 bg-[#161822] border-b border-outline-variant/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary-fixed-dim">tune</span>
            <div>
              <h2 className="font-headline-md text-lg text-white">
                Ajustes del Paddock
              </h2>
              <p className="font-data-mono text-[10px] text-on-surface-variant">
                Audio y gráficos 3D
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 border border-outline-variant/40 text-on-surface-variant hover:text-white cursor-pointer"
            aria-label="Cerrar ajustes"
          >
            <span className="material-symbols-outlined text-lg block">close</span>
          </button>
        </div>

        {/* Contenido */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* SECCIÓN 1: AUDIO Y MÚSICA */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/25 pb-2">
              <span className="font-label-caps text-xs text-primary-fixed-dim">
                AUDIO Y MÚSICA
              </span>
              <button
                type="button"
                onClick={() => updateSettings({ audioEnabled: !settings.audioEnabled })}
                className={`px-3 py-1 font-label-caps text-[10px] border cursor-pointer ${
                  settings.audioEnabled
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-secondary/15 border-secondary text-secondary'
                }`}
              >
                {settings.audioEnabled ? 'SONIDO ACTIVADO' : 'SILENCIADO'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-label-caps text-[10px] text-on-surface-variant">
                    VOLUMEN MÚSICA
                  </span>
                  <span className="font-data-mono text-primary-fixed-dim tabular-nums">
                    {settings.musicVolume}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.musicVolume}
                  onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
                  className="w-full telemetry-range"
                />
              </div>

              <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-label-caps text-[10px] text-on-surface-variant">
                    VOLUMEN EFECTOS
                  </span>
                  <span className="font-data-mono text-primary-fixed-dim tabular-nums">
                    {settings.sfxVolume}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.sfxVolume}
                  onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
                  className="w-full telemetry-range"
                />
              </div>
            </div>

            <div className="bg-[#090a0f] border border-outline-variant/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label-caps text-[10px] text-on-surface-variant">
                  FUENTE MUSICAL Y BANDA SONORA
                </span>
                <div className="flex flex-wrap border border-outline-variant/40">
                  <button
                    type="button"
                    onClick={() => updateSettings({ audioEnabled: true, musicSource: 'rock_synth' })}
                    className={`px-3 py-1.5 font-label-caps text-[9px] cursor-pointer ${
                      settings.musicSource === 'rock_synth'
                        ? 'bg-primary-fixed-dim text-on-primary'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    ROCK INTEGRADO
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ audioEnabled: true, musicSource: 'synth' })}
                    className={`px-3 py-1.5 font-label-caps text-[9px] cursor-pointer ${
                      settings.musicSource === 'synth'
                        ? 'bg-primary-fixed-dim text-on-primary'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    AMBIENTE
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-on-surface-variant leading-relaxed">
                Banda sonora generada en tiempo real por el motor de audio del paddock.
              </p>
            </div>
          </section>

          {/* SECCIÓN 2: GRÁFICOS 3D Y CÁMARA */}
          <section className="space-y-3">
            <span className="font-label-caps text-xs text-primary-fixed-dim block border-b border-outline-variant/25 pb-2">
              MOTOR 3D Y CÁMARA
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 space-y-2">
                <span className="font-label-caps text-[10px] text-on-surface-variant block">
                  CALIDAD DE RENDERIZADO 3D
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'AUTO' },
                      { id: 'alta', label: 'ALTA' },
                      { id: 'rendimiento', label: 'RÁPIDA' },
                    ] as const
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => updateSettings({ quality3D: q.id })}
                      className={`py-2 font-label-caps text-[10px] border cursor-pointer ${
                        settings.quality3D === q.id
                          ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                          : 'border-outline-variant/30 text-on-surface-variant hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 space-y-2">
                <span className="font-label-caps text-[10px] text-on-surface-variant block">
                  CÁMARA INICIAL EN CARRERA
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'satelite', label: 'SATÉLITE 3D' },
                      { id: 'seguir', label: 'SEGUIR PILOTO' },
                    ] as const
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => updateSettings({ defaultRaceCamera: cam.id })}
                      className={`py-2 font-label-caps text-[10px] border cursor-pointer ${
                        settings.defaultRaceCamera === cam.id
                          ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                          : 'border-outline-variant/30 text-on-surface-variant hover:text-white'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
