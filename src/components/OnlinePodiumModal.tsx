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
    { rank: 2, entry: top2, height: 'h-24', accent: 'border-slate-300/70 bg-slate-400/15 text-slate-200' },
    { rank: 1, entry: top1, height: 'h-32', accent: 'border-amber-400 bg-amber-400/20 text-amber-300' },
    { rank: 3, entry: top3, height: 'h-20', accent: 'border-orange-400/70 bg-orange-500/15 text-orange-300' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#0b101d] border border-amber-400/60 shadow-[0_0_60px_rgba(245,158,11,0.22)] overflow-hidden">
        <div className="px-6 py-4 bg-[#141a2b] border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <span className="font-label-caps text-[10px] text-amber-300 block">
              {summary.isCommunity ? 'CARRERA COMUNIDAD 24/7' : 'CEREMONIA DE PODIO OFICIAL'}
            </span>
            <h3 className="font-display-lg text-2xl text-white uppercase">
              {summary.eventTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 border border-outline-variant/40 text-on-surface-variant hover:text-white cursor-pointer"
            aria-label="Cerrar podio"
          >
            <span className="material-symbols-outlined text-base block">close</span>
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Podio Visual P2 - P1 - P3 */}
          <div className="grid grid-cols-3 gap-3 items-end pt-4">
            {steps.map(({ rank, entry, height, accent }) => (
              <div key={rank} className="flex flex-col items-center text-center">
                <div className="mb-2 space-y-0.5 max-w-full px-1">
                  <span className="font-label-caps text-[10px] text-on-surface-variant block">
                    {rank === 1 ? 'CAMPEÓN GP' : rank === 2 ? '2º PUESTO' : '3º PUESTO'}
                  </span>
                  <p className="font-headline-md text-sm sm:text-base text-white truncate">
                    {entry?.name ?? 'Vacante'}
                  </p>
                  <span className="font-data-mono text-[10px] text-primary-fixed-dim block truncate">
                    {entry?.teamName ?? '—'}
                  </span>
                </div>
                <div
                  className={`w-full ${height} border-t-4 flex flex-col items-center justify-center p-2 ${accent}`}
                  style={
                    entry?.teamColor
                      ? { borderTopColor: entry.teamColor }
                      : undefined
                  }
                >
                  <span className="font-stat-xl text-3xl font-black">P{rank}</span>
                  <span className="font-data-mono text-[10px] opacity-85">
                    {rank === 1
                      ? 'GANADOR'
                      : entry
                        ? `+${(entry.gapSec ?? 0).toFixed(2)}s`
                        : '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {summary.championAnnouncement && (
            <div className="p-4 bg-amber-500/15 border border-amber-400 text-amber-200 text-sm leading-relaxed">
              {summary.championAnnouncement}
            </div>
          )}

          {/* Resumen de Recompensas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-[#121827] border border-outline-variant/40 text-center">
              <span className="font-label-caps text-[9px] text-on-surface-variant block">
                TU RESULTADO
              </span>
              <span className="font-data-mono text-lg font-bold text-white">
                P{summary.playerP1Pos}
                {summary.playerP2Pos !== summary.playerP1Pos ? ` / P${summary.playerP2Pos}` : ''}
              </span>
            </div>
            <div className="p-3 bg-[#121827] border border-primary-fixed-dim/45 text-center">
              <span className="font-label-caps text-[9px] text-primary-fixed-dim block">
                XP ONLINE
              </span>
              <span className="font-data-mono text-lg font-bold text-primary-fixed-dim">
                +{summary.xpEarned} XP
              </span>
            </div>
            <div className="p-3 bg-[#121827] border border-emerald-400/45 text-center">
              <span className="font-label-caps text-[9px] text-emerald-300 block">
                PREMIO
              </span>
              <span className="font-data-mono text-lg font-bold text-emerald-300">
                +€{summary.prizeM.toFixed(2)}M
              </span>
            </div>
            <div className="p-3 bg-[#121827] border border-amber-400/45 text-center">
              <span className="font-label-caps text-[9px] text-amber-300 block">
                COINS SPONSOR
              </span>
              <span className="font-data-mono text-lg font-bold text-amber-300">
                +{summary.coinsEarned}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
          >
            CONTINUAR
          </button>
        </div>
      </div>
    </div>
  );
}
