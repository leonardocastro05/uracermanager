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
            backgroundColor: i < filledCount ? activeColor : 'rgba(15,23,42,0.12)',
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

  const moralColor = m >= 65 ? '#0284c7' : m >= 35 ? '#d97706' : '#e11d48';
  const repColor = r >= 65 ? '#d97706' : r >= 35 ? '#ea580c' : '#e11d48';
  const famaColor = '#7c3aed';

  if (compact) {
    return (
      <div className="flex items-center gap-2 short:gap-1 sm:gap-3 shrink-0 font-store">
        {/* MORAL */}
        <div className="bg-white/85 backdrop-blur-sm border border-sky-200 px-2 sm:px-2.5 short:px-1.5 py-1 short:py-0.5 min-w-[74px] sm:min-w-[96px] short:min-w-[68px] shadow-sm">
          <div className="flex items-center justify-between gap-1.5 short:gap-1 mb-0.5">
            <span className="flex items-center gap-1 short:gap-0.5 text-[9px] short:text-[8px] font-bold text-slate-600 uppercase">
              <span className="material-symbols-outlined text-[12px] short:text-[11px] text-sky-600">mood</span>
              Moral
            </span>
            <span
              className="text-[11px] short:text-[10px] font-extrabold tabular-nums"
              style={{ color: moralColor }}
            >
              {m}%
            </span>
          </div>
          {renderSegmentedBar(m, moralColor, 8)}
        </div>

        {/* REPUTACIÓN */}
        <div className="bg-white/85 backdrop-blur-sm border border-amber-200 px-2 sm:px-2.5 short:px-1.5 py-1 short:py-0.5 min-w-[82px] sm:min-w-[104px] short:min-w-[72px] shadow-sm">
          <div className="flex items-center justify-between gap-1.5 short:gap-1 mb-0.5">
            <span className="flex items-center gap-1 short:gap-0.5 text-[9px] short:text-[8px] font-bold text-slate-600 uppercase">
              <span className="material-symbols-outlined text-[12px] short:text-[11px] text-amber-600">verified</span>
              Rep.
            </span>
            <span
              className="text-[11px] short:text-[10px] font-extrabold tabular-nums"
              style={{ color: repColor }}
            >
              {r}%
            </span>
          </div>
          {renderSegmentedBar(r, repColor, 8)}
        </div>

        {showFama && (
          <div className="hidden md:block bg-white/85 backdrop-blur-sm border border-violet-200 px-2.5 short:px-1.5 py-1 short:py-0.5 min-w-[90px] short:min-w-[68px] shadow-sm">
            <div className="flex items-center justify-between gap-1.5 short:gap-1 mb-0.5">
              <span className="flex items-center gap-1 short:gap-0.5 text-[9px] short:text-[8px] font-bold text-violet-700 uppercase">
                <span className="material-symbols-outlined text-[12px] short:text-[11px]">star</span>
                Fama
              </span>
              <span className="text-[11px] short:text-[10px] font-extrabold text-violet-700 tabular-nums">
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
      label: 'Moral del Equipo',
      value: m,
      color: moralColor,
      icon: 'mood',
      status: m >= 75 ? 'Óptima' : m >= 45 ? 'Estable' : 'Tensa',
      delta: deltaMoral,
    },
    {
      label: 'Reputación Paddock',
      value: r,
      color: repColor,
      icon: 'verified',
      status: r >= 75 ? 'Élite' : r >= 45 ? 'Respetada' : 'Baja',
      delta: deltaRep,
    },
    ...(showFama
      ? [
          {
            label: 'Fama Mediática',
            value: f,
            color: famaColor,
            icon: 'star',
            status: f >= 75 ? 'Viral' : f >= 40 ? 'Activa' : 'Discreta',
            delta: deltaFama,
          },
        ]
      : []),
  ];

  return (
    <div
      className={`grid gap-3 font-store ${
        showFama ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
      }`}
    >
      {cards.map((item) => (
        <div
          key={item.label}
          className="bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_8px_24px_rgba(14,116,144,0.1)] p-3.5 flex items-center gap-3.5"
        >
          {/* Dial circular */}
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle
                cx="28"
                cy="28"
                r="22"
                fill="none"
                stroke="rgba(15,23,42,0.1)"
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
              <span className="text-[11px] font-bold text-slate-600 truncate">{item.label}</span>
              {typeof item.delta === 'number' && item.delta !== 0 && (
                <span
                  className={`text-xs font-extrabold tabular-nums ${
                    item.delta > 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {item.delta > 0 ? `+${item.delta}` : item.delta}
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span
                className="text-2xl font-extrabold tabular-nums leading-none"
                style={{ color: item.color }}
              >
                {item.value}%
              </span>
              <span className="text-[11px] font-bold text-slate-500">{item.status}</span>
            </div>

            {renderSegmentedBar(item.value, item.color, 10)}
          </div>
        </div>
      ))}
    </div>
  );
}
