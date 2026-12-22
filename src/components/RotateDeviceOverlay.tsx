import React, { useEffect, useState } from 'react';
import { useTranslation } from '../i18n/translations';

/**
 * Muestra una invitación limpia a girar el móvil a horizontal únicamente
 * en dispositivos táctiles pequeños sostenidos en vertical.
 * Incluye botón de "Continuar igualmente" para no bloquear nunca al usuario.
 */
export const RotateDeviceOverlay: React.FC = () => {
  const { t } = useTranslation();
  const [shouldPrompt, setShouldPrompt] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const evaluate = () => {
      const isTouch =
        window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
      const isNarrowPortrait =
        window.innerWidth < 820 && window.innerHeight > window.innerWidth * 1.05;
      setShouldPrompt(isTouch && isNarrowPortrait);
      if (!isNarrowPortrait) {
        setDismissed(false);
      }
    };

    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
    };
  }, []);

  if (!shouldPrompt || dismissed) return null;

  return (
    <div className="fixed inset-0 z-[80] bg-[#090a0f]/96 flex flex-col items-center justify-center p-6 text-center gap-5 px-safe py-safe">
      <div className="w-16 h-16 border border-primary-fixed-dim/60 bg-primary-fixed-dim/10 flex items-center justify-center">
        <span className="material-symbols-outlined text-4xl text-primary-fixed-dim animate-pulse">
          screen_rotation
        </span>
      </div>
      <div className="space-y-2 max-w-xs">
        <h2 className="font-headline-md text-lg text-white">{t('rotateTitle')}</h2>
        <p className="font-body-base text-sm text-on-surface-variant">{t('rotateDesc')}</p>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="px-5 py-2.5 min-h-[44px] border border-outline-variant/60 text-xs font-label-caps text-on-surface-variant hover:text-white hover:border-primary-fixed-dim cursor-pointer"
      >
        {t('rotateDismiss')}
      </button>
    </div>
  );
};
