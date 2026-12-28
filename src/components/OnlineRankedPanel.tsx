import React, { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import {
  computeFairnessScore,
  getRankBadgeForPlayer,
  getWeeklyRankedPrizeM,
  RANK_TIERS_META,
} from '../data/onlineData';
import { OnlineRankedTier, RankedServerPlayer } from '../types';

function formatCountdown(msRemaining: number): string {
  const safe = Math.max(0, msRemaining);
  const days = Math.floor(safe / (1000 * 60 * 60 * 24));
  const hours = Math.floor((safe / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((safe / (1000 * 60)) % 60);
  return `${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

export function OnlineRankedPanel() {
  const {
    account,
    onlineProfile,
    rankedServerPlayers,
    closeOrClaimRankedCycle,
  } = useGame();

  const [viewTier, setViewTier] = useState<OnlineRankedTier>(onlineProfile.rankedTier);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastOutcome, setLastOutcome] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    setViewTier(onlineProfile.rankedTier);
  }, [onlineProfile.rankedTier]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const currentTierMeta =
    RANK_TIERS_META.find((t) => t.id === viewTier) ?? RANK_TIERS_META[0];

  const basePlayers = rankedServerPlayers.filter((p) => p.tier === viewTier);
  const playerRow: RankedServerPlayer | null =
    onlineProfile.rankedTier === viewTier
      ? {
          id: 'player-self',
          managerName: account.username,
          teamName: account.teamName || 'uRacer Racing Team',
          country: 'España',
          tier: onlineProfile.rankedTier,
          weeklyWins: onlineProfile.weeklyWins,
          weeklyPoints: onlineProfile.weeklyPoints,
          weeklyRaces: onlineProfile.weeklyRaces,
          fairnessScore: computeFairnessScore(
            onlineProfile.weeklyWins,
            onlineProfile.weeklyPoints,
            onlineProfile.weeklyRaces
          ),
          isPlayer: true,
        }
      : null;

  const sortedBoard = (playerRow ? [...basePlayers, playerRow] : [...basePlayers]).sort(
    (a, b) =>
      b.weeklyWins - a.weeklyWins ||
      b.fairnessScore - a.fairnessScore ||
      b.weeklyPoints - a.weeklyPoints
  );

  const playerPosition = playerRow
    ? sortedBoard.findIndex((p) => p.isPlayer) + 1
    : null;

  const msRemaining = Math.max(0, onlineProfile.rankedCycleEndsAt - nowMs);
  const cycleReadyToClaim = msRemaining === 0;

  return (
    <div className="space-y-5 font-store text-slate-900">
      {/* Cabecera Ranked + Regla de Equidad de Horarios */}
      <div className="bg-white/65 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <span className="text-sky-700">Clasificatorio Internacional · Ciclos de 7 días</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="text-emerald-700 tabular-nums">
              {cycleReadyToClaim
                ? 'Ciclo completado · Listo para cierre'
                : `Cierre en ${formatCountdown(msRemaining)}`}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Escalafón Mundial Entre Ligas (Learner → GOAT)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Todas las ligas compiten en el mismo servidor internacional sin importar su horario: el{' '}
            <strong>Índice de Equidad</strong> normaliza victorias y puntos por carrera (tope de 7
            carreras/semana).
          </p>
          {lastOutcome && (
            <p className="text-xs font-bold text-amber-700 pt-1">{lastOutcome}</p>
          )}
        </div>

        <button
          type="button"
          disabled={!cycleReadyToClaim || claiming}
          onClick={async () => {
            if (!cycleReadyToClaim || claiming) return;
            setClaiming(true);
            try {
              const res = await closeOrClaimRankedCycle();
              if (res.ok && res.outcomeLabel) {
                setLastOutcome(
                  `${res.outcomeLabel}${res.prizeM && res.prizeM > 0 ? ` · Premio cobrado: +€${res.prizeM}M` : ''}`
                );
              }
            } finally {
              setClaiming(false);
            }
          }}
          className="px-5 py-3 min-h-[42px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors"
        >
          {claiming
            ? 'Procesando...'
            : cycleReadyToClaim
              ? 'Cerrar Ciclo 7D y Cobrar'
              : `Ciclo Activo (${formatCountdown(msRemaining)})`}
        </button>
      </div>

      {/* Selector de las 5 divisiones */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {RANK_TIERS_META.map((tier) => {
          const isCurrent = onlineProfile.rankedTier === tier.id;
          const isViewing = viewTier === tier.id;
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => setViewTier(tier.id)}
              className={`p-3.5 border text-left transition-all cursor-pointer flex items-center gap-3 shadow-sm ${
                isViewing
                  ? 'bg-white border-sky-600 ring-2 ring-sky-500/30'
                  : 'bg-white/70 hover:bg-white border-white'
              }`}
            >
              <img
                src={tier.badgeUrl}
                alt={`Rango ${tier.name}`}
                className="w-10 h-10 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <span className="text-sm font-extrabold text-slate-900 block truncate">
                  {tier.name}
                </span>
                <span
                  className="text-[11px] font-bold block mt-0.5"
                  style={{ color: isCurrent ? '#0284c7' : '#64748b' }}
                >
                  {isCurrent ? 'Tu división' : 'Ver tabla'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Reglas de la división seleccionada */}
      <div className="bg-white/70 backdrop-blur-md border border-white/90 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <img
            src={currentTierMeta.badgeUrl}
            alt={currentTierMeta.name}
            className="w-12 h-12 object-contain shrink-0"
          />
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">
              División {currentTierMeta.name}
            </h3>
            <p className="text-xs text-slate-600">{currentTierMeta.prizeSummary}</p>
          </div>
        </div>
        {playerPosition !== null && (
          <div className="px-4 py-2 bg-sky-50 border border-sky-200 text-xs font-bold text-sky-900 tabular-nums">
            Puesto actual: <strong>P{playerPosition}</strong> / {sortedBoard.length} · Premio:{' '}
            <strong className="text-emerald-700">
              €{getWeeklyRankedPrizeM(viewTier, playerPosition)}M
            </strong>
          </div>
        )}
      </div>

      {/* Tabla clasificatoria */}
      <div className="bg-white/75 backdrop-blur-md border border-white shadow-[0_8px_28px_rgba(15,23,42,0.08)] overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100/80 text-[11px] font-bold text-slate-600">
              <th className="py-3 px-4">POS</th>
              <th className="py-3 px-3">INSIGNIA</th>
              <th className="py-3 px-4">MÁNAGER / ESCUDERÍA</th>
              <th className="py-3 px-3">PAÍS</th>
              <th className="py-3 px-3 text-center">VICTORIAS</th>
              <th className="py-3 px-3 text-center">PTS SEMANA</th>
              <th className="py-3 px-3 text-center">EQUIDAD</th>
              <th className="py-3 px-4 text-right">PREMIO CICLO</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 text-sm">
            {sortedBoard.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 px-4 text-center text-xs text-slate-500">
                  No hay jugadores reales registrados en la división {currentTierMeta.name} aún.
                  Las clasificaciones solo muestran mánagers reales (sin bots).
                </td>
              </tr>
            ) : (
              sortedBoard.map((row, idx) => {
                const pos = idx + 1;
                const isPromote = currentTierMeta.promoteCount > 0 && pos <= currentTierMeta.promoteCount;
                const isRelegate =
                  currentTierMeta.relegateCount > 0 &&
                  pos > sortedBoard.length - currentTierMeta.relegateCount;
                const badgeUrl = getRankBadgeForPlayer(viewTier, pos);
                const prizeM = getWeeklyRankedPrizeM(viewTier, pos);

                return (
                  <tr
                    key={row.id}
                    className={
                      row.isPlayer
                        ? 'bg-sky-100/80'
                        : isPromote
                          ? 'bg-emerald-50/45'
                          : isRelegate
                            ? 'bg-rose-50/45'
                            : ''
                    }
                  >
                    <td className="py-2.5 px-4 font-extrabold tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1.5 ${
                          isPromote
                            ? 'text-emerald-700'
                            : isRelegate
                              ? 'text-rose-600'
                              : 'text-slate-900'
                        }`}
                      >
                        #{pos}
                        {isPromote && <span className="text-[10px]">▲</span>}
                        {isRelegate && <span className="text-[10px]">▼</span>}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <img
                        src={badgeUrl}
                        alt={`Insignia P${pos}`}
                        className="w-7 h-7 object-contain"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-bold text-slate-900 block">
                        {row.managerName} {row.isPlayer ? '(TÚ)' : ''}
                      </span>
                      <span className="text-xs text-slate-500">{row.teamName}</span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{row.country}</td>
                    <td className="py-2.5 px-3 text-center font-extrabold text-amber-700 tabular-nums">
                      {row.weeklyWins}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-slate-900 tabular-nums">
                      {row.weeklyPoints}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-sky-700 tabular-nums">
                      {row.fairnessScore}
                    </td>
                    <td className="py-2.5 px-4 text-right font-extrabold text-emerald-700 tabular-nums">
                      {prizeM > 0 ? `€${prizeM}M` : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
