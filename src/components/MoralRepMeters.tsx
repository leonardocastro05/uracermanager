import React from 'react';

interface MoralRepMetersProps {
  moral: number;
  reputacion: number;
  fama?: number;
  showFama?: boolean;
  compact?: boolean;
  deltaMoral?: number;
  deltaRep?: number;
  deltaFama?: number;
}

function clampPct(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function renderSegmentedBar(value: number, activeColor: string, segments = 10) {
  const filledCount = Math.round((clampPct(value) / 100) * segments);
  return (
    <div className="flex items-center gap-[2px] w-full">
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className="h-1.5 flex-1 transition-all duration-300"
          style={{
            backgroundColor: i < filledCount ? activeColor : 'rgba(255,255,255,0.09)',
            boxShadow: i < filledCount ? `0 0 6px ${activeColor}66` : 'none',
          }}
        />
      ))}
    </div>
  );
}

export function MoralRepMeters({
  moral,
  reputacion,
  fama = 0,
  showFama = false,
  compact = false,
  deltaMoral,
  deltaRep,
  deltaFama,
}: MoralRepMetersProps) {
  const m = clampPct(moral);
  const r = clampPct(reputacion);
  const f = clampPct(fama);

  const moralColor = m >= 65 ? '#00f7ff' : m >= 35 ? '#f59e0b' : '#ef4444';
  const repColor = r >= 65 ? '#facc15' : r >= 35 ? '#fb923c' : '#ef4444';
  const famaColor = '#c084fc';

  if (compact) {
    return (
      <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
        {/* MORAL */}
        <div className="bg-[#0b101d] border border-cyan-400/35 px-2 sm:px-2.5 py-1 min-w-[74px] sm:min-w-[96px]">
          <div className="flex items-center justify-between gap-1.5 mb-0.5">
            <span className="flex items-center gap-1 font-label-caps text-[8px] sm:text-[9px] text-on-surface-variant">
              <span className="material-symbols-outlined text-[11px] text-primary-fixed-dim">
                mood
              </span>
              MORAL
            </span>
            <span
              className="font-data-mono text-[10px] sm:text-[11px] font-bold tabular-nums"
              style={{ color: moralColor }}
            >
              {m}%
            </span>
          </div>
          {renderSegmentedBar(m, moralColor, 8)}
        </div>

        {/* REPUTACIÓN */}
        <div className="bg-[#0b101d] border border-amber-400/35 px-2 sm:px-2.5 py-1 min-w-[82px] sm:min-w-[104px]">
          <div className="flex items-center justify-between gap-1.5 mb-0.5">
            <span className="flex items-center gap-1 font-label-caps text-[8px] sm:text-[9px] text-on-surface-variant">
              <span className="material-symbols-outlined text-[11px] text-amber-300">
                verified
              </span>
              REP.
            </span>
            <span
              className="font-data-mono text-[10px] sm:text-[11px] font-bold tabular-nums"
              style={{ color: repColor }}
            >
              {r}%
            </span>
          </div>
          {renderSegmentedBar(r, repColor, 8)}
        </div>

        {showFama && (
          <div className="hidden md:block bg-[#0b101d] border border-purple-400/35 px-2.5 py-1 min-w-[90px]">
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
              <span className="flex items-center gap-1 font-label-caps text-[9px] text-purple-300">
                <span className="material-symbols-outlined text-[11px]">star</span>
                FAMA
              </span>
              <span className="font-data-mono text-[11px] font-bold text-purple-200 tabular-nums">
                {f}%
              </span>
            </div>
            {renderSegmentedBar(f, famaColor, 8)}
          </div>
        )}
      </div>
    );
  }

  const cards = [
    {
      label: 'MORAL DEL EQUIPO',
      value: m,
      color: moralColor,
      icon: 'mood',
      status: m >= 75 ? 'ÓPTIMA' : m >= 45 ? 'ESTABLE' : 'TENSA',
      delta: deltaMoral,
    },
    {
      label: 'REPUTACIÓN PADDOCK',
      value: r,
      color: repColor,
      icon: 'verified',
      status: r >= 75 ? 'ÉLITE' : r >= 45 ? 'RESPETADA' : 'BAJA',
      delta: deltaRep,
    },
    ...(showFama
      ? [
          {
            label: 'FAMA MEDIÁTICA',
            value: f,
            color: famaColor,
            icon: 'star',
            status: f >= 75 ? 'VIRAL' : f >= 40 ? 'ACTIVA' : 'DISCRETA',
            delta: deltaFama,
          },
        ]
      : []),
  ];

  return (
    <div className={`grid gap-3 ${showFama ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
      {cards.map((item) => (
        <div
          key={item.label}
          className="bg-[#090e1a] border border-outline-variant/40 p-3.5 flex items-center gap-3.5"
        >
          {/* Dial circular */}
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle
                cx="28"
                cy="28"
                r="22"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="5"
              />
              <circle
                cx="28"
                cy="28"
                r="22"
                fill="none"
                stroke={item.color}
                strokeWidth="5"
                strokeDasharray={`${(item.value / 100) * 138.2} 138.2`}
                strokeLinecap="butt"
              />
            </svg>
            <span
              className="material-symbols-outlined text-lg absolute"
              style={{ color: item.color }}
            >
              {item.icon}
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label-caps text-[9px] text-on-surface-variant truncate">
                {item.label}
              </span>
              {typeof item.delta === 'number' && item.delta !== 0 && (
                <span
                  className={`font-data-mono text-[11px] font-bold tabular-nums ${
                    item.delta > 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {item.delta > 0 ? `+${item.delta}` : item.delta}
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span
                className="font-display-lg text-2xl tabular-nums leading-none"
                style={{ color: item.color }}
              >
                {item.value}%
              </span>
              <span className="font-label-caps text-[9px] text-white/75">{item.status}</span>
            </div>

            {renderSegmentedBar(item.value, item.color, 10)}
          </div>
        </div>
      ))}
    </div>
  );
}
