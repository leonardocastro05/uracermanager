import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useTranslation } from '../i18n/translations';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { t } = useTranslation();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 bg-[#1a1306]/95 border border-amber-400/70 px-3 py-2 text-xs text-amber-200 shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
      <span className="font-body-bold">{t('pwaOfflineNotice')}</span>
    </div>
  );
};
