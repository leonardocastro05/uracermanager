import React from 'react';
import { MarketView, RosterView } from './StaffAndMarketView';

interface TeamAndMarketHubViewProps {
  activeSubTab: 'roster' | 'market';
  onChangeSubTab: (tab: 'roster' | 'market') => void;
}

export function TeamAndMarketHubView({
  activeSubTab,
  onChangeSubTab,
}: TeamAndMarketHubViewProps) {
  return (
    <div className="space-y-4 font-store text-slate-900">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/88 backdrop-blur-md border border-white/95 shadow-[0_10px_28px_rgba(14,116,144,0.12)] px-4 sm:px-5 py-3.5 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500 to-rose-500 text-white flex items-center justify-center shadow-md shrink-0">
            <span className="material-symbols-outlined text-2xl">apartment</span>
          </div>
          <div>
            <span className="text-[10px] font-extrabold tracking-widest text-indigo-700 uppercase block">
              Edificio Central · Recursos y Fichajes
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
              Plantilla y Mercado
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100/90 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => onChangeSubTab('roster')}
            className={`px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeSubTab === 'roster'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-base">groups</span>
            Plantilla
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('market')}
            className={`px-4 py-2 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeSubTab === 'market'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-white hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-base">storefront</span>
            Mercado
          </button>
        </div>
      </div>

      {activeSubTab === 'roster' ? (
        <RosterView onGoMarket={() => onChangeSubTab('market')} />
      ) : (
        <MarketView />
      )}
    </div>
  );
}
