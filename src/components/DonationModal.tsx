import React, { useState } from 'react';
import { useGame } from '../context/GameContext';

interface DonationModalProps {
  open: boolean;
  onClose: () => void;
}

const PRESET_AMOUNTS = [2, 5, 10, 20];

export function DonationModal({ open, onClose }: DonationModalProps) {
  const { startDonationCheckout } = useGame();
  const [selectedAmount, setSelectedAmount] = useState<number>(5);
  const [customValue, setCustomValue] = useState<string>('');
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const parsedCustom = Number(customValue.replace(',', '.'));
  const effectiveAmount =
    customValue.trim().length > 0 && Number.isFinite(parsedCustom)
      ? parsedCustom
      : selectedAmount;

  const isValidAmount = Number.isFinite(effectiveAmount) && effectiveAmount >= 1 && effectiveAmount <= 500;

  const handlePrepareDonation = async () => {
    if (!isValidAmount) {
      setError('Introduce un importe válido entre 1 € y 500 €.');
      return;
    }
    setError(null);
    setCheckoutUrl(null);
    setLoading(true);
    try {
      const res = await startDonationCheckout(effectiveAmount);
      if (res.ok && res.url) {
        setCheckoutUrl(res.url);
      } else {
        setError(res.error || 'No se pudo iniciar la donación con Stripe.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_60px_rgba(15,23,42,0.3)] text-slate-900 font-store overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-rose-50 via-white to-amber-50">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-xl">favorite</span>
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 leading-tight">
                Apoya el proyecto
              </h2>
              <span className="text-[11px] text-slate-600 font-medium">
                Donación 100% voluntaria
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 p-1 cursor-pointer"
            aria-label="Cerrar donaciones"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            Si disfrutas del juego y quieres valorar el trabajo detrás de uRacerManager, puedes
            enviar un apoyo voluntario para ayudar a su existencia y futuras mejoras. No otorga
            ventajas en pista.
          </p>

          <div className="grid grid-cols-4 gap-2">
            {PRESET_AMOUNTS.map((amt) => {
              const active = customValue.trim() === '' && selectedAmount === amt;
              return (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setSelectedAmount(amt);
                    setCustomValue('');
                    setCheckoutUrl(null);
                    setError(null);
                  }}
                  className={`py-2.5 border text-sm font-extrabold cursor-pointer transition-colors tabular-nums ${
                    active
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 text-slate-800 border-slate-300 hover:border-rose-400'
                  }`}
                >
                  {amt} €
                </button>
              );
            })}
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600">
              Otro importe (1 € – 500 €)
            </span>
            <input
              type="number"
              min={1}
              max={500}
              step={1}
              value={customValue}
              onChange={(e) => {
                setCustomValue(e.target.value);
                setCheckoutUrl(null);
                setError(null);
              }}
              placeholder="Ej. 15"
              className="w-full px-3 py-2 bg-white border border-slate-300 focus:border-rose-500 focus:outline-none text-sm font-semibold text-slate-900 tabular-nums"
            />
          </label>

          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-300 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer"
            >
              Cerrar
            </button>

            {checkoutUrl ? (
              <a
                href={checkoutUrl}
                target="_top"
                rel="noopener noreferrer"
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors shadow-sm whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-base">volunteer_activism</span>
                Ir a Stripe ({effectiveAmount.toFixed(2).replace('.', ',')} €)
              </a>
            ) : (
              <button
                type="button"
                onClick={handlePrepareDonation}
                disabled={loading || !isValidAmount}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-base">favorite</span>
                {loading
                  ? 'Preparando...'
                  : `Apoyar con ${isValidAmount ? effectiveAmount.toFixed(2).replace('.', ',') : '—'} €`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
