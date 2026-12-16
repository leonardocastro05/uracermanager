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
    <div className="space-y-6">
      {/* Cabecera Ranked + Regla de Equidad de Horarios */}
      <div className="glass-panel border border-primary-fixed-dim/40 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-label-caps text-[10px] text-primary-fixed-dim">
              CLASIFICATORIO INTERNACIONAL · CICLOS DE 7 DÍAS
            </span>
            <span className="px-2 py-0.5 bg-emerald-500/15 border border-emerald-400/40 font-data-mono text-[10px] text-emerald-300">
              {cycleReadyToClaim
                ? 'Ciclo completado · Listo para cierre'
                : `Cierre de ciclo en: ${formatCountdown(msRemaining)}`}
            </span>
          </div>
          <h2 className="font-headline-md text-2xl text-primary">
            Escalafón Mundial Entre Ligas (Learner → GOAT)
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            Todas las ligas compiten en el mismo servidor internacional independientemente de su hora
            diaria de carrera: el <strong>Índice de Equidad</strong> normaliza victorias y puntos
            por carrera (límite equivalente de 7 carreras computables/semana) para que nadie tenga
            ventaja por el huso horario.
          </p>
          {lastOutcome && (
            <p className="font-data-mono text-xs text-amber-300 pt-1">{lastOutcome}</p>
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
          className="px-5 py-3 bg-amber-400 text-black font-headline-md text-xs tracking-widest hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
        >
          {claiming
            ? 'PROCESANDO...'
            : cycleReadyToClaim
              ? 'CERRAR CICLO DE 7 DÍAS Y COBRAR'
              : `CICLO ACTIVO (${formatCountdown(msRemaining)})`}
        </button>
      </div>

      {/* Selector de las 5 divisiones con sus insignias SVG <img> */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {RANK_TIERS_META.map((tier) => {
          const isCurrent = onlineProfile.rankedTier === tier.id;
          const isViewing = viewTier === tier.id;
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => setViewTier(tier.id)}
              className={`glass-panel p-3.5 border text-left transition-all cursor-pointer flex items-center gap-3 ${
                isViewing
                  ? 'border-primary-fixed-dim bg-primary-fixed-dim/10'
                  : 'border-outline-variant/35 hover:border-outline-variant'
              }`}
            >
              <img
                src={tier.badgeUrl}
                alt={`Rango ${tier.name}`}
                className="w-10 h-10 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <span className="font-headline-md text-sm text-primary block truncate">
                  {tier.name}
                </span>
                <span
                  className="font-label-caps text-[8px] block mt-0.5"
                  style={{ color: isCurrent ? tier.accentColor : '#94a3b8' }}
                >
                  {isCurrent ? 'TU DIVISIÓN ACTUAL' : 'VER TABLA'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Reglas y premios exactos de la división seleccionada */}
      <div className="glass-panel border border-outline-variant/40 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src={currentTierMeta.badgeUrl}
            alt={currentTierMeta.name}
            className="w-12 h-12 object-contain shrink-0"
          />
          <div>
            <h3 className="font-headline-md text-lg text-primary">
              División {currentTierMeta.name}
            </h3>
            <p className="text-xs text-on-surface-variant">{currentTierMeta.prizeSummary}</p>
          </div>
        </div>
        {playerPosition !== null && (
          <div className="px-4 py-2 bg-[#141a29] border border-primary-fixed-dim/45 font-data-mono text-xs text-primary-fixed-dim">
            Tu puesto actual: <strong>P{playerPosition}</strong> / {sortedBoard.length} · Premio
            estimado: <strong>€{getWeeklyRankedPrizeM(viewTier, playerPosition)}M</strong>
          </div>
        )}
      </div>

      {/* Tabla clasificatoria internacional */}
      <div className="glass-panel border border-outline-variant/40 overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-outline-variant/35 bg-[#101422] font-label-caps text-[9px] text-on-surface-variant">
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
          <tbody className="divide-y divide-white/5 text-sm">
            {sortedBoard.map((row, idx) => {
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
                  className={`${
                    row.isPlayer
                      ? 'bg-primary-fixed-dim/15'
                      : isPromote
                        ? 'bg-emerald-500/[0.04]'
                        : isRelegate
                          ? 'bg-secondary/[0.06]'
                          : ''
                  }`}
                >
                  <td className="py-2.5 px-4 font-data-mono font-bold">
                    <span
                      className={`inline-flex items-center gap-1.5 ${
                        isPromote
                          ? 'text-emerald-400'
                          : isRelegate
                            ? 'text-secondary'
                            : 'text-primary'
                      }`}
                    >
                      #{pos}
                      {isPromote && <span className="text-[9px]">▲</span>}
                      {isRelegate && <span className="text-[9px]">▼</span>}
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
                    <span className="font-body-bold text-primary block">
                      {row.managerName} {row.isPlayer ? '(TÚ)' : ''}
                    </span>
                    <span className="font-data-mono text-[10px] text-on-surface-variant">
                      {row.teamName}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-on-surface-variant">{row.country}</td>
                  <td className="py-2.5 px-3 text-center font-data-mono font-bold text-amber-300">
                    {row.weeklyWins}
                  </td>
                  <td className="py-2.5 px-3 text-center font-data-mono text-primary">
                    {row.weeklyPoints}
                  </td>
                  <td className="py-2.5 px-3 text-center font-data-mono text-primary-fixed-dim">
                    {row.fairnessScore}
                  </td>
                  <td className="py-2.5 px-4 text-right font-data-mono font-bold text-emerald-400">
                    {prizeM > 0 ? `€${prizeM}M` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
