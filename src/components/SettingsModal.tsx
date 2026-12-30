import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { useTranslation } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';
import { AdminAccountsModal } from './AdminAccountsModal';

export function SettingsModal() {
  const {
    account,
    settings,
    settingsOpen,
    setSettingsOpen,
    updateSettings,
  } = useGame();
  const { t } = useTranslation();
  const [adminModalOpen, setAdminModalOpen] = useState(false);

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
                {t('settingsTitle')}
              </h2>
              <p className="font-data-mono text-[10px] text-on-surface-variant">
                {t('settingsSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 border border-outline-variant/40 text-on-surface-variant hover:text-white cursor-pointer"
            aria-label={t('settingsClose')}
          >
            <span className="material-symbols-outlined text-lg block">close</span>
          </button>
        </div>

        {/* Contenido */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* SECCIÓN 0: IDIOMA / LANGUAGE */}
          <section className="space-y-3">
            <span className="font-label-caps text-xs text-primary-fixed-dim block border-b border-outline-variant/25 pb-2">
              {t('settingsLangSection')}
            </span>
            <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-label-caps text-[10px] text-on-surface-variant block">
                  {t('settingsLangLabel')}
                </span>
                <p className="text-xs text-on-surface-variant/80 mt-0.5">
                  {t('settingsLangHint')}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5 shrink-0 min-w-[190px]">
                {(
                  [
                    { id: 'es', label: 'ESPAÑOL' },
                    { id: 'en', label: 'ENGLISH' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateSettings({ language: item.id })}
                    className={`py-2 px-3 font-label-caps text-[10px] border cursor-pointer transition-colors ${
                      settings.language === item.id
                        ? 'bg-primary-fixed-dim/20 border-primary-fixed-dim text-primary-fixed-dim'
                        : 'border-outline-variant/30 text-on-surface-variant hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* SECCIÓN 1: AUDIO Y MÚSICA */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant/25 pb-2">
              <span className="font-label-caps text-xs text-primary-fixed-dim">
                {t('settingsAudioSection')}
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
                {settings.audioEnabled ? t('settingsAudioOn') : t('settingsAudioOff')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-label-caps text-[10px] text-on-surface-variant">
                    {t('settingsMusicVol')}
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
                    {t('settingsSfxVol')}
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
          </section>

          {/* SECCIÓN 2: GRÁFICOS 3D Y CÁMARA */}
          <section className="space-y-3">
            <span className="font-label-caps text-xs text-primary-fixed-dim block border-b border-outline-variant/25 pb-2">
              {t('settingsGraphicsSection')}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 space-y-2">
                <span className="font-label-caps text-[10px] text-on-surface-variant block">
                  {t('settingsQualityLabel')}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'baja', label: t('settingsQualityLow') },
                      { id: 'media', label: t('settingsQualityMedium') },
                      { id: 'alta', label: t('settingsQualityHigh') },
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
                  {t('settingsCamLabel')}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'satelite', label: t('settingsCamSat') },
                      { id: 'seguir', label: t('settingsCamFollow') },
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

          {/* SECCIÓN 3: APLICACIÓN MÓVIL / PWA */}
          <section className="space-y-3">
            <span className="font-label-caps text-xs text-primary-fixed-dim block border-b border-outline-variant/25 pb-2">
              {t('pwaPanelTitle')}
            </span>
            <PWAInstallButton variant="panel" />
          </section>

          {account.isAdmin && (
            <section className="space-y-3">
              <span className="font-label-caps text-xs text-primary-fixed-dim block border-b border-outline-variant/25 pb-2">
                ADMINISTRACIÓN
              </span>
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="w-full py-2.5 px-4 bg-primary-fixed-dim/12 border border-primary-fixed-dim/45 hover:bg-primary-fixed-dim/22 text-primary-fixed-dim font-label-caps text-[10px] flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-base">verified_user</span>
                CUENTAS ADMIN (MOVIL_ADMIN)
              </button>
            </section>
          )}
        </div>
      </div>
      <AdminAccountsModal open={adminModalOpen} onClose={() => setAdminModalOpen(false)} />
    </div>
  );
}
