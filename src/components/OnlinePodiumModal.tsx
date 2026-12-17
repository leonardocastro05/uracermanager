import React from 'react';
import { OnlinePodiumSummary } from '../types';

export function OnlinePodiumModal({
  summary,
  onClose,
}: {
  summary: OnlinePodiumSummary;
  onClose: () => void;
}) {
  const top1 = summary.podium.find((p) => p.position === 1);
  const top2 = summary.podium.find((p) => p.position === 2);
  const top3 = summary.podium.find((p) => p.position === 3);

  const steps = [
    {
      rank: 2,
      entry: top2,
      height: 'h-24',
      accent: 'bg-slate-200/85 border-slate-400 text-slate-800',
    },
    {
      rank: 1,
      entry: top1,
      height: 'h-32',
      accent: 'bg-amber-100/95 border-amber-500 text-amber-900',
    },
    {
      rank: 3,
      entry: top3,
      height: 'h-20',
      accent: 'bg-orange-100/90 border-orange-500 text-orange-900',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4 font-store text-slate-900"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_64px_rgba(15,23,42,0.28)] overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-sky-50 via-white to-amber-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-amber-700 block">
              {summary.isCommunity ? 'Carrera Comunidad 24/7' : 'Ceremonia de Podio Oficial'}
            </span>
            <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {summary.eventTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 cursor-pointer"
            aria-label="Cerrar podio"
          >
            <span className="material-symbols-outlined text-base block">close</span>
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Podio Visual P2 - P1 - P3 */}
          <div className="grid grid-cols-3 gap-3 items-end pt-3">
            {steps.map(({ rank, entry, height, accent }) => (
              <div key={rank} className="flex flex-col items-center text-center">
                <div className="mb-2 space-y-0.5 max-w-full px-1">
                  <span className="text-[11px] font-semibold text-slate-500 block">
                    {rank === 1 ? 'Campeón GP' : rank === 2 ? '2º Puesto' : '3º Puesto'}
                  </span>
                  <p className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {entry?.name ?? 'Vacante'}
                  </p>
                  <span className="text-xs font-semibold text-sky-700 block truncate">
                    {entry?.teamName ?? '—'}
                  </span>
                </div>
                <div
                  className={`w-full ${height} border-t-4 border-x border-b flex flex-col items-center justify-center p-2 shadow-sm ${accent}`}
                  style={
                    entry?.teamColor
                      ? { borderTopColor: entry.teamColor }
                      : undefined
                  }
                >
                  <span className="text-3xl font-black tabular-nums">P{rank}</span>
                  <span className="text-xs font-semibold opacity-85 tabular-nums">
                    {rank === 1
                      ? 'Ganador'
                      : entry
                        ? `+${(entry.gapSec ?? 0).toFixed(2)}s`
                        : '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {summary.championAnnouncement && (
            <div className="p-4 bg-amber-50 border border-amber-300 text-amber-900 text-sm font-medium leading-relaxed">
              {summary.championAnnouncement}
            </div>
          )}

          {/* Resumen de Recompensas */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-200 text-center">
              <span className="text-[11px] font-semibold text-slate-500 block">Resultado</span>
              <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                P{summary.playerP1Pos}
              </span>
            </div>
            <div className="p-3 bg-sky-50 border border-sky-200 text-center">
              <span className="text-[11px] font-semibold text-sky-700 block">XP Online</span>
              <span className="text-lg font-extrabold text-sky-700 tabular-nums">
                +{summary.xpEarned}
              </span>
            </div>
            <div className="p-3 bg-indigo-50 border border-indigo-200 text-center">
              <span className="text-[11px] font-semibold text-indigo-700 block">P. Int</span>
              <span className="text-lg font-extrabold text-indigo-700 tabular-nums">
                +{summary.intelligenceEarned ?? 2}
              </span>
            </div>
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-center">
              <span className="text-[11px] font-semibold text-emerald-700 block">Premio</span>
              <span className="text-lg font-extrabold text-emerald-700 tabular-nums">
                +€{summary.prizeM.toFixed(2)}M
              </span>
            </div>
            <div className="p-3 bg-amber-50 border border-amber-200 text-center">
              <span className="text-[11px] font-semibold text-amber-700 block">Coins</span>
              <span className="text-lg font-extrabold text-amber-700 tabular-nums">
                +{summary.coinsEarned}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 min-h-[44px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs tracking-wider cursor-pointer transition-colors"
          >
            Continuar
          </button>
        </div>
      </div>
    </div>
  );
}
