import React from 'react';
import { PersonPortrait } from './PersonPortrait';

export interface BroadcastBoardEntry {
  id: string;
  position: number;
  name: string;
  teamName?: string;
  teamColor: string;
  isPlayer?: boolean;
  metricPrimary?: string;
  metricSecondary?: string;
  showPortrait?: boolean;
  portraitRole?: 'driver' | 'rival';
  carClass?: 'HYP' | 'GT';
}

interface BroadcastGridBoardProps {
  title: string;
  subtitle?: string;
  entries: BroadcastBoardEntry[];
  mode?: 'grid' | 'race' | 'drivers' | 'teams';
  compact?: boolean;
}

export function BroadcastGridBoard({
  title,
  subtitle,
  entries,
  mode = 'grid',
  compact = false,
}: BroadcastGridBoardProps) {
  return (
    <div className="relative overflow-hidden border border-outline-variant/45 bg-gradient-to-br from-[#0e1628] via-[#09111f] to-[#0b1f29] p-3.5 sm:p-5">
      {/* Acabado sutil broadcast en esquina */}
      <div
        className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full opacity-20 blur-3xl"
        style={{ background: 'radial-gradient(circle, #00f7ff 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full opacity-15 blur-3xl"
        style={{ background: 'radial-gradient(circle, #e00600 0%, transparent 70%)' }}
      />

      {/* Cabecera estilo TV */}
      <div className="relative z-10 text-center mb-4 sm:mb-5">
        <div className="inline-flex items-center justify-center gap-3 mb-1">
          <span className="w-8 sm:w-14 h-[2px] bg-gradient-to-r from-transparent to-amber-400" />
          <span className="font-label-caps text-[10px] sm:text-xs text-amber-300 tracking-[0.22em]">
            {subtitle || 'CLASIFICACIÓN OFICIAL'}
          </span>
          <span className="w-8 sm:w-14 h-[2px] bg-gradient-to-l from-transparent to-amber-400" />
        </div>
        <h2 className="font-display-lg text-xl sm:text-3xl text-white tracking-wider uppercase leading-tight">
          {title}
        </h2>
      </div>

      {/* Rejilla escalonada 2 columnas (desktop: impares izq / pares der; móvil: 1..N secuencial) */}
      <div
        className={`relative z-10 grid grid-cols-1 md:grid-cols-2 ${
          compact ? 'gap-x-4 gap-y-2' : 'gap-x-6 gap-y-2.5'
        } pb-2 md:pb-4`}
      >
        {entries.map((entry) => {
          const isEven = entry.position % 2 === 0;
          const showPortrait = entry.showPortrait !== false && mode !== 'teams';

          const cardBgStyle = entry.isPlayer
            ? {
                background:
                  'linear-gradient(90deg, rgba(0, 152, 219, 0.42) 0%, rgba(11, 55, 102, 0.72) 65%, rgba(8, 22, 46, 0.92) 100%)',
              }
            : {
                background: `linear-gradient(90deg, ${entry.teamColor}48 0%, ${entry.teamColor}1c 58%, rgba(12, 16, 29, 0.9) 100%)`,
              };

          const borderClass = entry.isPlayer
            ? 'border-cyan-400/90 shadow-[0_0_16px_rgba(0,220,227,0.22)]'
            : 'border-white/15 hover:border-white/35';

          return (
            <div
              key={`${entry.id}-${entry.position}`}
              className={`flex items-center gap-2 sm:gap-2.5 ${
                isEven ? 'md:translate-y-3' : ''
              }`}
            >
              {/* Número de posición exterior izquierda (siempre en móvil, impares en desktop) */}
              <span
                className={`font-display-lg w-7 sm:w-9 text-right shrink-0 tabular-nums leading-none ${
                  compact ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'
                } ${
                  entry.position === 1
                    ? 'text-amber-300'
                    : entry.isPlayer
                      ? 'text-cyan-300'
                      : 'text-white/90'
                } ${isEven ? 'md:hidden' : ''}`}
              >
                {entry.position}
              </span>

              {/* Tarjeta principal del piloto / constructor */}
              <div
                className={`flex-1 min-w-0 flex items-center justify-between gap-2 border pr-2.5 sm:pr-3 overflow-hidden transition-colors ${borderClass} ${
                  compact ? 'h-11 sm:h-12' : 'h-12 sm:h-[54px]'
                }`}
                style={cardBgStyle}
              >
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 h-full">
                  {/* Barra vertical color de escudería */}
                  <span
                    className="w-1.5 h-full shrink-0"
                    style={{ backgroundColor: entry.isPlayer ? '#00f7ff' : entry.teamColor }}
                  />

                  {/* Retrato del piloto/rival */}
                  {showPortrait ? (
                    <div className="h-full aspect-square bg-[#080c16]/70 border-r border-white/10 shrink-0 overflow-hidden flex items-end justify-center">
                      <PersonPortrait
                        seedKey={entry.name}
                        role={entry.isPlayer ? 'driver' : entry.portraitRole ?? 'rival'}
                        teamColor={entry.isPlayer ? '#00dce3' : entry.teamColor}
                        size={compact ? 42 : 48}
                        variant="broadcast"
                        className="w-full h-full"
                      />
                    </div>
                  ) : (
                    <div
                      className="w-4 h-4 sm:w-5 sm:h-5 ml-1.5 shrink-0 border border-white/25"
                      style={{ backgroundColor: entry.teamColor }}
                    />
                  )}

                  {/* Nombre principal + escudería */}
                  <div className="min-w-0 py-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {entry.carClass && (
                        <span
                          className={`font-data-mono text-[9px] font-bold tracking-wider px-1 border shrink-0 ${
                            entry.carClass === 'HYP'
                              ? 'border-amber-400/60 text-amber-300 bg-amber-500/10'
                              : 'border-emerald-400/60 text-emerald-300 bg-emerald-500/10'
                          }`}
                        >
                          {entry.carClass}
                        </span>
                      )}
                      <span
                        className={`block truncate uppercase tracking-wide font-headline-md leading-tight ${
                          compact ? 'text-xs sm:text-sm' : 'text-xs sm:text-[15px]'
                        } ${entry.isPlayer ? 'text-white' : 'text-slate-100'}`}
                      >
                        {entry.name}
                      </span>
                    </div>
                    {entry.teamName && (
                      <span className="block truncate font-data-mono text-[10px] text-white/65 leading-tight">
                        {entry.teamName}
                      </span>
                    )}
                  </div>
                </div>

                {/* Dato derecho (Tiempo, Puntos, Victorias) */}
                {(entry.metricPrimary || entry.metricSecondary) && (
                  <div className="text-right shrink-0 tabular-nums">
                    {entry.metricPrimary && (
                      <span
                        className={`block font-data-mono font-bold leading-tight ${
                          compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'
                        } ${
                          entry.position === 1
                            ? 'text-amber-300'
                            : entry.isPlayer
                              ? 'text-cyan-200'
                              : 'text-white/95'
                        }`}
                      >
                        {entry.metricPrimary}
                      </span>
                    )}
                    {entry.metricSecondary && (
                      <span className="block font-data-mono text-[9px] sm:text-[10px] text-white/60 leading-tight">
                        {entry.metricSecondary}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Número de posición exterior derecha (solo pares en desktop) */}
              {isEven && (
                <span
                  className={`hidden md:inline-block font-display-lg w-9 text-left shrink-0 tabular-nums leading-none ${
                    compact ? 'text-lg' : 'text-2xl'
                  } ${entry.isPlayer ? 'text-cyan-300' : 'text-white/90'}`}
                >
                  {entry.position}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
