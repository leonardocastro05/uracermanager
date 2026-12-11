import React, { useRef } from 'react';
import { renderRockTrackToWavBlob } from '../audio/rockAudioEngine';
import { useGame } from '../context/GameContext';

export function SettingsModal() {
  const {
    account,
    story,
    settings,
    settingsOpen,
    setSettingsOpen,
    updateSettings,
    isAuthenticated,
    logoutAccount,
    replayIntro,
    unlockOnlineTestLevel10,
    restoreAlphaAccount,
    showToast,
  } = useGame();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!settingsOpen) return null;

  const handleLocalAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    updateSettings({
      audioEnabled: true,
      musicSource: 'custom_file',
      musicTrackUrl: blobUrl,
    });
    showToast(`Reproduciendo "${file.name}" en el paddock.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false);
      }}
    >
      <div className="w-full max-w-2xl bg-[#0d111b] border border-primary-fixed-dim/55 shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="px-6 py-4 bg-[#141a29] border-b border-outline-variant/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary-fixed-dim">tune</span>
            <div>
              <h2 className="font-headline-md text-lg text-white">
                Ajustes del Paddock
              </h2>
              <p className="font-data-mono text-[10px] text-on-surface-variant">
                Audio, gráficos 3D, cuenta y pruebas de sesión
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
          {/* SECCIÓN 1: AUDIO Y MÚSICA (LISTO PARA VS CODE) */}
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
              <div className="bg-[#090c14] border border-outline-variant/30 p-3.5 space-y-2">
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

              <div className="bg-[#090c14] border border-outline-variant/30 p-3.5 space-y-2">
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

            <div className="bg-[#090c14] border border-outline-variant/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label-caps text-[10px] text-on-surface-variant">
                  FUENTE MUSICAL Y BANDA SONORA
                </span>
                <div className="flex flex-wrap border border-outline-variant/40">
                  <button
                    type="button"
                    onClick={() => updateSettings({ audioEnabled: true, musicSource: 'rock_synth' })}
                    className={`px-2.5 py-1 font-label-caps text-[9px] cursor-pointer ${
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
                    className={`px-2.5 py-1 font-label-caps text-[9px] cursor-pointer ${
                      settings.musicSource === 'synth'
                        ? 'bg-primary-fixed-dim text-on-primary'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    AMBIENTE
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ musicSource: 'custom_file' })}
                    className={`px-2.5 py-1 font-label-caps text-[9px] cursor-pointer ${
                      settings.musicSource === 'custom_file'
                        ? 'bg-primary-fixed-dim text-on-primary'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    MP3 PROPIO
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={settings.musicTrackUrl}
                  onChange={(e) => updateSettings({ musicTrackUrl: e.target.value })}
                  placeholder="/audio/opening.mp3"
                  className="flex-1 bg-[#141926] border border-outline-variant/40 px-3 py-2 font-data-mono text-xs text-white outline-none focus:border-primary-fixed-dim"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleLocalAudioUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 border border-primary-fixed-dim/50 text-primary-fixed-dim hover:bg-primary-fixed-dim/15 font-label-caps text-[10px] cursor-pointer whitespace-nowrap"
                >
                  PROBAR MP3 DESDE PC
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-white/10">
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  Rock procedural 148 BPM Drop-D generado en tiempo real. Para VS Code, también puedes exportar la pista:
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const blob = await renderRockTrackToWavBlob(8);
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'ms_manager_rock_ost.wav';
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
                    showToast('Pista Rock exportada como ms_manager_rock_ost.wav.');
                  }}
                  className="px-3 py-1.5 border border-[#d9a441]/60 text-[#d9a441] hover:bg-[#d9a441] hover:text-black font-label-caps text-[9px] cursor-pointer whitespace-nowrap flex items-center gap-1.5 shrink-0"
                >
                  <span className="material-symbols-outlined text-sm">download</span>
                  EXPORTAR ROCK (.WAV)
                </button>
              </div>
            </div>
          </section>

          {/* SECCIÓN 2: GRÁFICOS 3D Y CÁMARA */}
          <section className="space-y-3">
            <span className="font-label-caps text-xs text-primary-fixed-dim block border-b border-outline-variant/25 pb-2">
              MOTOR 3D Y CÁMARA
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#090c14] border border-outline-variant/30 p-3.5 space-y-2">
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

              <div className="bg-[#090c14] border border-outline-variant/30 p-3.5 space-y-2">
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

          {/* SECCIÓN 3: CUENTA, INTRO Y CERRAR SESIÓN */}
          <section className="space-y-3">
            <span className="font-label-caps text-xs text-primary-fixed-dim block border-b border-outline-variant/25 pb-2">
              CUENTA Y SESIÓN
            </span>
            <div className="bg-[#090c14] border border-outline-variant/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-headline-md text-sm text-white">
                  {account.username} · {story?.teamName ?? account.teamName ?? 'Scuderia Apex'}
                </p>
                <p className="font-data-mono text-xs text-on-surface-variant mt-0.5">
                  Nivel {account.level} ({account.xp} XP) · {isAuthenticated ? 'Sesión activa' : 'Sin sesión'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(account.username !== 'Mánager Alfa' || account.level < 77) && (
                  <button
                    type="button"
                    onClick={restoreAlphaAccount}
                    className="px-4 py-2.5 bg-emerald-500/15 border border-emerald-400 text-emerald-300 hover:bg-emerald-500 hover:text-black font-label-caps text-[10px] cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm">restore</span>
                    RECUPERAR MÁNG. ALFA (NVL 77)
                  </button>
                )}
                {account.level < 10 && (
                  <button
                    type="button"
                    onClick={unlockOnlineTestLevel10}
                    className="px-4 py-2.5 bg-amber-400/15 border border-amber-400 text-amber-300 hover:bg-amber-400 hover:text-black font-label-caps text-[10px] cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm">science</span>
                    MODO PRUEBAS: DESBLOQUEAR NVL 10
                  </button>
                )}
                <button
                  type="button"
                  onClick={replayIntro}
                  className="px-4 py-2.5 border border-outline-variant/45 text-on-surface hover:border-primary-fixed-dim hover:text-primary-fixed-dim font-label-caps text-[10px] cursor-pointer flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">replay</span>
                  REPETIR INTRO 3D
                </button>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={logoutAccount}
                    className="px-4 py-2.5 bg-secondary-container text-white hover:brightness-110 font-label-caps text-[10px] cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm">logout</span>
                    CERRAR SESIÓN
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
