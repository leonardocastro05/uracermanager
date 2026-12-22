import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useTranslation } from '../i18n/translations';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'panel';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useTranslation();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'panel') {
      return (
        <div className="bg-[#090a0f] border border-emerald-500/35 p-3.5 flex items-center gap-2.5">
          <span className="material-symbols-outlined text-emerald-400 text-lg">check_circle</span>
          <p className="text-xs text-emerald-200 font-body-bold">{t('pwaInstalledLabel')}</p>
        </div>
      );
    }
    return null;
  }

  const canTrigger = isInstallable || isIOS;

  if (variant === 'compact' && !canTrigger) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleClick}
          className="px-2 sm:px-2.5 py-1.5 sm:py-2 min-w-[36px] min-h-[36px] border border-primary-fixed-dim/60 bg-primary-fixed-dim/12 text-primary-fixed-dim hover:bg-primary-fixed-dim/22 transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          title={t('pwaInstallBtn')}
          aria-label={t('pwaInstallBtn')}
        >
          <span className="material-symbols-outlined text-lg block">install_mobile</span>
          <span className="hidden lg:inline font-label-caps text-[10px] whitespace-nowrap">
            {t('pwaInstallShort')}
          </span>
        </button>
      ) : (
        <div className="bg-[#090a0f] border border-outline-variant/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="font-label-caps text-[10px] text-on-surface-variant block">
              {t('pwaPanelTitle')}
            </span>
            <p className="text-xs text-on-surface-variant/85 mt-0.5">
              {canTrigger ? t('pwaPanelHint') : t('pwaPanelManualHint')}
            </p>
          </div>
          {canTrigger && (
            <button
              type="button"
              onClick={handleClick}
              className="px-4 py-2.5 min-h-[44px] bg-primary-fixed-dim text-on-primary font-label-caps text-[10px] hover:brightness-110 transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
            >
              <span className="material-symbols-outlined text-base block">download</span>
              {t('pwaInstallBtn')}
            </button>
          )}
        </div>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIOSGuide(false);
          }}
        >
          <div className="w-full max-w-sm bg-[#0e1017] border border-primary-fixed-dim/55 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-primary-fixed-dim">ios_share</span>
              <h3 className="font-headline-md text-base text-white">{t('pwaIosTitle')}</h3>
            </div>
            <ol className="space-y-2 text-sm text-on-surface-variant list-decimal list-inside font-body-base">
              <li>{t('pwaIosStep1')}</li>
              <li>{t('pwaIosStep2')}</li>
              <li>{t('pwaIosStep3')}</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] border border-primary-fixed-dim/60 bg-primary-fixed-dim/15 text-primary-fixed-dim font-label-caps text-[10px] hover:bg-primary-fixed-dim/25 cursor-pointer"
            >
              {t('pwaIosClose')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
