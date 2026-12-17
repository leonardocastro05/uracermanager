import React from 'react';
import { CarLivery } from '../types';

const LIVERY_PALETTE = [
  '#00dce3',
  '#e00600',
  '#ffdd50',
  '#12121d',
  '#ffffff',
  '#3b82f6',
  '#10b981',
  '#f97316',
  '#8b5cf6',
  '#ec4899',
];

interface CarDesignControlsProps {
  livery: CarLivery;
  onUpdateLivery: (patch: Partial<CarLivery>) => void;
  onAppliedToast?: () => void;
  onPulse?: (accentHex?: string) => void;
}

export function CarDesignControls({
  livery,
  onUpdateLivery,
  onAppliedToast,
  onPulse,
}: CarDesignControlsProps) {
  const patchAndPulse = (patch: Partial<CarLivery>, pulseColor?: string) => {
    onUpdateLivery(patch);
    onPulse?.(pulseColor ?? patch.primaryColor ?? patch.accentColor);
  };

  const renderColorGroup = (
    label: string,
    key: 'primaryColor' | 'secondaryColor' | 'accentColor',
    currentColor: string
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-slate-700">{label}</span>
        <span className="text-[10px] font-mono text-slate-500 uppercase tabular-nums">
          {currentColor}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {LIVERY_PALETTE.map((hex) => {
          const active = currentColor.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={`${key}-${hex}`}
              type="button"
              onClick={() => patchAndPulse({ [key]: hex }, hex)}
              style={{ backgroundColor: hex }}
              aria-label={`${label}: ${hex}`}
              className={`w-7 h-7 border-2 cursor-pointer transition-transform ${
                active
                  ? 'border-slate-900 scale-110 ring-2 ring-sky-400'
                  : 'border-slate-300 hover:scale-105'
              }`}
            />
          );
        })}
        <label
          title="Selector de color personalizado"
          className="w-7 h-7 border-2 border-slate-300 bg-white flex items-center justify-center cursor-pointer hover:border-slate-500 relative overflow-hidden"
        >
          <span className="material-symbols-outlined text-[15px] text-slate-700">colorize</span>
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(currentColor) ? currentColor : '#00dce3'}
            onChange={(e) => patchAndPulse({ [key]: e.target.value }, e.target.value)}
            className="absolute inset-0 opacity-0 cursor-pointer"
          />
        </label>
      </div>
    </div>
  );

  return (
    <div className="space-y-3.5">
      <p className="text-[11px] text-slate-600">
        Personaliza la pintura, acabado de carrocería y dorsal directamente sobre el modelo 3D.
      </p>

      <div className="bg-white border border-slate-200 p-3 space-y-3 shadow-sm">
        {renderColorGroup('Color principal de chasis', 'primaryColor', livery.primaryColor)}
        {renderColorGroup('Color de pontones', 'secondaryColor', livery.secondaryColor)}
        {renderColorGroup('Color de alerones y halo', 'accentColor', livery.accentColor)}
      </div>

      <div className="bg-white border border-slate-200 p-3 space-y-2 shadow-sm">
        <span className="text-[11px] font-bold text-slate-700 block">Acabado de pintura</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'carbono', label: 'Carbono' },
              { id: 'mate', label: 'Mate' },
              { id: 'brillo', label: 'Brillo' },
            ] as const
          ).map((finish) => {
            const active = livery.finish === finish.id;
            return (
              <button
                key={finish.id}
                type="button"
                onClick={() => patchAndPulse({ finish: finish.id }, livery.primaryColor)}
                className={`py-2 min-h-[36px] text-xs font-extrabold border cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-600 border-sky-700 text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {finish.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-slate-200 p-3 space-y-1.5 shadow-sm">
        <label htmlFor="car-dorsal-input" className="text-[11px] font-bold text-slate-700 block">
          Número de dorsal (1–99)
        </label>
        <input
          id="car-dorsal-input"
          type="text"
          maxLength={2}
          value={livery.number}
          onChange={(e) => {
            const clean = e.target.value.replace(/\D/g, '') || '1';
            patchAndPulse({ number: clean }, livery.accentColor);
          }}
          className="w-full bg-slate-50 border border-slate-300 px-3 py-2 font-mono text-base font-bold text-slate-900 tabular-nums"
        />
      </div>

      {onAppliedToast && (
        <button
          type="button"
          onClick={() => {
            onPulse?.(livery.primaryColor);
            onAppliedToast();
          }}
          className="w-full py-2.5 min-h-[40px] bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer transition-colors"
        >
          Aplicar y Guardar Diseño 3D
        </button>
      )}
    </div>
  );
}
