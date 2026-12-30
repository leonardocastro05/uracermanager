import React, { useState } from 'react';
import { ASSETS } from '../data/gameData';
import { LATEST_PATCH_VERSION } from '../data/patchNotes';
import { useGame } from '../context/GameContext';
import { useTranslation } from '../i18n/translations';
import { ImageWithFallback } from './ImageWithFallback';
import { PatchNotesModal } from './PatchNotesModal';
import { PWAInstallButton } from './PWAInstallButton';
import { AdminAccountsModal } from './AdminAccountsModal';

const PATCH_SEEN_KEY = 'uracer_seen_patch_version';

export function MainHeader({ onBack }: { onBack?: () => void }) {
  const {
    account,
    story,
    settings,
    updateSettings,
    setSettingsOpen,
    logoutAccount,
    setView,
  } = useGame();
  const { t } = useTranslation();
  const xpInLevel = account.xp % 100;

  const [patchOpen, setPatchOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [hasUnreadPatch, setHasUnreadPatch] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PATCH_SEEN_KEY) !== LATEST_PATCH_VERSION;
    } catch {
      return true;
    }
  });

  const handleOpenPatchNotes = () => {
    setPatchOpen(true);
    setHasUnreadPatch(false);
    try {
      localStorage.setItem(PATCH_SEEN_KEY, LATEST_PATCH_VERSION);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full h-14 sm:h-16 short:h-10 bg-[#0f1016]/95 border-b border-outline-variant/40 px-2.5 sm:px-8 short:px-2.5 px-safe flex items-center justify-between gap-2 sm:gap-4 shadow-[0_0_24px_rgba(245,158,11,0.08)]">
      {/* Izquierda: Logo + Nombre */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 sm:p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-outline-variant/30 text-on-surface-variant hover:text-primary hover:border-primary-fixed-dim transition-colors cursor-pointer shrink-0"
            aria-label={t('headerBack')}
          >
            <span className="material-symbols-outlined text-lg block">arrow_back</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setView('main_menu')}
          className="flex items-center gap-2 sm:gap-3 cursor-pointer group shrink-0"
        >
          <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8 short:h-6 short:w-6 shrink-0" fill="none" aria-hidden="true">
            <polygon
              points="18,2 33,10 33,26 18,34 3,26 3,10"
              stroke="#f59e0b"
              strokeWidth="1.75"
              fill="#090a0f"
            />
            <path d="M10 23 L18 10 L26 23 L21.5 23 L18 16.5 L14.5 23 Z" fill="#fbbf24" />
            <rect x="13" y="24.5" width="10" height="2.2" fill="#dc2626" />
          </svg>
          <div className="text-left">
            <span className="font-display-lg text-sm sm:text-lg short:text-sm text-primary group-hover:text-primary-fixed-dim transition-colors whitespace-nowrap block leading-none">
              uRacer Manager
            </span>
            <span className="font-label-caps text-[9px] text-on-surface-variant tracking-widest hidden sm:block short:hidden mt-0.5">
              PADDOCK COMMAND
            </span>
          </div>
        </button>
      </div>

      {/* Derecha: Cuenta, Sobre Notas del Parche, Bonus HQ (Admin), Audio, Ajustes y Cerrar Sesión */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {account.isAdmin && (
          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-primary-fixed-dim/12 border border-primary-fixed-dim/40 hover:bg-primary-fixed-dim/22 hover:border-primary-fixed-dim transition-colors cursor-pointer"
            title="Gestionar cuentas Admin"
          >
            <span className="material-symbols-outlined text-sm text-primary-fixed-dim">
              verified_user
            </span>
            <span className="font-label-caps text-[9px] text-primary-fixed-dim whitespace-nowrap">
              ADMIN{story ? ` · HQ +${Math.floor(story.hqModules.reduce((s, z) => s + z.level, 0) / 2)}%` : ''}
            </span>
          </button>
        )}
        <AdminAccountsModal open={adminModalOpen} onClose={() => setAdminModalOpen(false)} />

        <div className="flex items-center gap-1.5 sm:gap-2.5 glass-panel px-2 sm:px-3 py-1 sm:py-1.5 short:py-0.5 short:px-2 border border-outline-variant/35">
          <div className="w-6 h-6 sm:w-8 sm:h-8 short:w-5 short:h-5 rounded-full overflow-hidden border border-primary-fixed-dim/50 shrink-0">
            <ImageWithFallback
              src={ASSETS.managerAvatar}
              alt="Perfil de cuenta"
              className="w-full h-full object-cover"
              fallbackIcon="person"
            />
          </div>
          <div className="min-w-[68px] sm:min-w-[110px]">
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <span className="font-body-bold text-[11px] sm:text-xs text-primary truncate max-w-[54px] sm:max-w-[95px]">
                {account.username}
              </span>
              <span className="font-data-mono text-[10px] sm:text-xs text-tertiary-fixed-dim font-bold whitespace-nowrap">
                {t('headerLevel')} {account.level}
              </span>
            </div>
            <div className="h-1 sm:h-1.5 w-full bg-white/10 mt-0.5 sm:mt-1 overflow-hidden">
              <div
                className="h-full bg-primary-fixed-dim transition-all duration-300"
                style={{ width: `${xpInLevel}%` }}
              />
            </div>
          </div>
        </div>

        {/* Sobre de Notas del Parche */}
        <button
          type="button"
          onClick={handleOpenPatchNotes}
          className={`relative p-1.5 sm:p-2 short:p-1 min-w-[36px] min-h-[36px] short:min-w-[28px] short:min-h-[28px] flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
            hasUnreadPatch
              ? 'border-primary-fixed-dim/70 bg-primary-fixed-dim/10 text-primary-fixed-dim hover:bg-primary-fixed-dim/20'
              : 'border-outline-variant/40 text-on-surface-variant hover:text-primary-fixed-dim hover:border-primary-fixed-dim'
          }`}
          title={`${t('headerPatchNotes')} (${LATEST_PATCH_VERSION})`}
          aria-label={`${t('headerPatchNotes')} ${LATEST_PATCH_VERSION}`}
        >
          <span className="material-symbols-outlined text-lg short:text-base block">
            {hasUnreadPatch ? 'mark_email_unread' : 'mail'}
          </span>
          {hasUnreadPatch && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-secondary border border-[#0f1016]"
            />
          )}
        </button>

        <PatchNotesModal open={patchOpen} onClose={() => setPatchOpen(false)} />

        <PWAInstallButton variant="compact" />

        {/* Toggle rápido de Audio */}
        <button
          type="button"
          onClick={() => updateSettings({ audioEnabled: !settings.audioEnabled })}
          className={`p-1.5 sm:p-2 short:p-1 min-w-[36px] min-h-[36px] short:min-w-[28px] short:min-h-[28px] flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
            settings.audioEnabled
              ? 'border-outline-variant/40 text-primary-fixed-dim hover:border-primary-fixed-dim'
              : 'border-secondary/45 text-secondary hover:bg-secondary/10'
          }`}
          title={settings.audioEnabled ? t('headerMute') : t('headerUnmute')}
          aria-label={settings.audioEnabled ? t('headerMute') : t('headerUnmute')}
        >
          <span className="material-symbols-outlined text-lg short:text-base block">
            {settings.audioEnabled ? 'volume_up' : 'volume_off'}
          </span>
        </button>

        {/* Botón de Ajustes */}
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="px-2 sm:px-2.5 short:px-1.5 py-1.5 sm:py-2 short:py-1 min-w-[36px] min-h-[36px] short:min-w-[28px] short:min-h-[28px] border border-outline-variant/40 text-on-surface hover:text-primary-fixed-dim hover:border-primary-fixed-dim transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          title={t('headerSettings')}
          aria-label={t('headerSettings')}
        >
          <span className="material-symbols-outlined text-lg short:text-base block">settings</span>
          <span className="hidden md:inline short:hidden font-label-caps text-[10px]">{t('headerSettings')}</span>
        </button>

        {/* Botón Cerrar Sesión */}
        <button
          type="button"
          onClick={logoutAccount}
          className="px-2 sm:px-2.5 short:px-1.5 py-1.5 sm:py-2 short:py-1 min-w-[36px] min-h-[36px] short:min-w-[28px] short:min-h-[28px] border border-secondary/45 text-secondary hover:bg-secondary/15 transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          title={t('headerLogout')}
          aria-label={t('headerLogout')}
        >
          <span className="material-symbols-outlined text-lg short:text-base block">logout</span>
          <span className="hidden sm:inline short:hidden font-label-caps text-[10px] whitespace-nowrap">
            {t('headerLogout')}
          </span>
        </button>
      </div>
    </header>
  );
}
