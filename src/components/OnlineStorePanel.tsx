import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import {
  COIN_PACKS,
  INTELLIGENCE_PACKS,
  MONEY_PACKS,
  REPAIR_PACKS,
  SALE_HELMET_SKINS,
  SALE_TRACK_SKINS,
  TRACK_SKINS,
} from '../data/onlineData';
import { HelmetSkinId } from '../types';

type StoreSectionFilter = 'all' | 'coins' | 'money' | 'points' | 'parts' | 'helmets' | 'skins';

function HelmetCardIllustration({ id }: { id: HelmetSkinId }) {
  switch (id) {
    case 'panda':
      return (
        <svg viewBox="0 0 88 88" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
          <circle cx="24" cy="24" r="11" fill="#1e293b" />
          <circle cx="64" cy="24" r="11" fill="#1e293b" />
          <circle cx="44" cy="48" r="27" fill="#f8fafc" stroke="#1e293b" strokeWidth="2.5" />
          <ellipse cx="33" cy="44" rx="7.5" ry="9.5" transform="rotate(-14 33 44)" fill="#1e293b" />
          <ellipse cx="55" cy="44" rx="7.5" ry="9.5" transform="rotate(14 55 44)" fill="#1e293b" />
          <circle cx="34" cy="43" r="2.5" fill="#ffffff" />
          <circle cx="54" cy="43" r="2.5" fill="#ffffff" />
          <circle cx="26" cy="54" r="3.5" fill="#fda4af" opacity="0.85" />
          <circle cx="62" cy="54" r="3.5" fill="#fda4af" opacity="0.85" />
          <ellipse cx="44" cy="54" rx="5" ry="3.5" fill="#1e293b" />
          <path d="M 38 61 Q 44 65 50 61" fill="none" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'frog':
      return (
        <svg viewBox="0 0 88 88" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
          <circle cx="28" cy="25" r="11" fill="#22c55e" stroke="#14532d" strokeWidth="2" />
          <circle cx="60" cy="25" r="11" fill="#22c55e" stroke="#14532d" strokeWidth="2" />
          <circle cx="28" cy="25" r="6.5" fill="#fef08a" />
          <circle cx="60" cy="25" r="6.5" fill="#fef08a" />
          <rect x="23" y="23.5" width="10" height="3" rx="1.5" fill="#0f172a" />
          <rect x="55" y="23.5" width="10" height="3" rx="1.5" fill="#0f172a" />
          <ellipse cx="44" cy="51" rx="28" ry="24" fill="#22c55e" stroke="#14532d" strokeWidth="2.5" />
          <ellipse cx="44" cy="59" rx="22" ry="13" fill="#bef264" />
          <path d="M 27 54 Q 44 66 61 54" fill="none" stroke="#14532d" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="38" cy="46" r="1.8" fill="#14532d" />
          <circle cx="50" cy="46" r="1.8" fill="#14532d" />
        </svg>
      );
    case 'hotdog':
      return (
        <svg viewBox="0 0 88 88" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
          <rect x="14" y="34" width="60" height="32" rx="16" fill="#eab308" stroke="#78350f" strokeWidth="2.2" />
          <rect x="10" y="24" width="68" height="22" rx="11" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="2.2" />
          <path
            d="M 18 35 Q 25 27 31 35 T 44 35 T 57 35 T 70 35"
            fill="none"
            stroke="#fde047"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect x="26" y="51" width="36" height="8" rx="4" fill="#0f172a" />
          <circle cx="24" cy="56" r="1.6" fill="#fef9c3" />
          <circle cx="64" cy="57" r="1.6" fill="#fef9c3" />
        </svg>
      );
    case 'unicorn':
      return (
        <svg viewBox="0 0 88 88" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
          <polygon points="44,6 36,30 52,30" fill="#facc15" stroke="#a16207" strokeWidth="2" />
          <line x1="39" y1="18" x2="49" y2="16" stroke="#a16207" strokeWidth="1.6" />
          <line x1="37" y1="24" x2="51" y2="22" stroke="#a16207" strokeWidth="1.6" />
          <polygon points="24,25 18,41 31,37" fill="#ffffff" stroke="#ec4899" strokeWidth="1.8" />
          <polygon points="64,25 70,41 57,37" fill="#ffffff" stroke="#ec4899" strokeWidth="1.8" />
          <circle cx="44" cy="52" r="24" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2.2" />
          <path d="M 27 50 Q 44 43 61 50 L 58 60 Q 44 55 30 60 Z" fill="#4c1d95" />
          <circle cx="64" cy="36" r="5" fill="#f43f5e" />
          <circle cx="67" cy="44" r="5" fill="#f59e0b" />
          <circle cx="67" cy="52" r="5" fill="#38bdf8" />
        </svg>
      );
    case 'koala':
      return (
        <svg viewBox="0 0 88 88" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
          <circle cx="20" cy="40" r="15" fill="#94a3b8" stroke="#475569" strokeWidth="2" />
          <circle cx="68" cy="40" r="15" fill="#94a3b8" stroke="#475569" strokeWidth="2" />
          <circle cx="20" cy="41" r="9" fill="#f1f5f9" />
          <circle cx="68" cy="41" r="9" fill="#f1f5f9" />
          <circle cx="44" cy="49" r="24" fill="#94a3b8" stroke="#475569" strokeWidth="2.2" />
          <circle cx="34" cy="45" r="3" fill="#0f172a" />
          <circle cx="54" cy="45" r="3" fill="#0f172a" />
          <ellipse cx="44" cy="54" rx="6.5" ry="9" fill="#1e293b" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 88 88" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
          <ellipse
            cx="44"
            cy="46"
            rx="37"
            ry="13"
            transform="rotate(-18 44 46)"
            fill="none"
            stroke="#facc15"
            strokeWidth="3"
          />
          <circle cx="44" cy="46" r="24" fill="#e2e8f0" stroke="#64748b" strokeWidth="2.2" />
          <circle cx="35" cy="36" r="5" fill="#94a3b8" />
          <circle cx="55" cy="38" r="4" fill="#94a3b8" />
          <circle cx="49" cy="59" r="5.5" fill="#94a3b8" />
          <path d="M 27 47 Q 44 42 61 47 L 58 54 Q 44 50 30 54 Z" fill="#f59e0b" />
          <circle cx="77" cy="34" r="4.5" fill="#facc15" />
        </svg>
      );
    default:
      return null;
  }
}

export function OnlineStorePanel() {
  const {
    onlineProfile,
    startCoinCheckout,
    buyMoneyWithCoins,
    buyIntelligenceWithCoins,
    buyRepairWithCoins,
    unlockTrackSkin,
    equipTrackSkin,
    unlockHelmetSkin,
    equipHelmetSkin,
  } = useGame();

  const [sectionFilter, setSectionFilter] = useState<StoreSectionFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmPack, setConfirmPack] = useState<(typeof COIN_PACKS)[number] | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const openConfirmPurchase = async (pack: (typeof COIN_PACKS)[number]) => {
    setConfirmPack(pack);
    setCheckoutUrl(null);
    setCheckoutError(null);
    setCheckoutLoading(true);
    try {
      const res = await startCoinCheckout(pack.id);
      setConfirmPack((current) => {
        if (!current || current.id !== pack.id) return current;
        if (res.ok && res.url) {
          setCheckoutUrl(res.url);
        } else {
          setCheckoutError(res.error || 'No se pudo iniciar la pasarela de pago.');
        }
        return current;
      });
    } finally {
      setCheckoutLoading(false);
    }
  };

  const closeConfirmModal = () => {
    setConfirmPack(null);
    setCheckoutUrl(null);
    setCheckoutError(null);
    setCheckoutLoading(false);
  };

  // Mantener exactamente 6 pistas a la venta (+ cualquier skin reservada solo si el usuario ya la tuviera desbloqueada)
  const visibleTrackSkins = [
    ...SALE_TRACK_SKINS,
    ...TRACK_SKINS.filter(
      (s) =>
        s.id !== 'default' &&
        s.forSale === false &&
        onlineProfile.ownedTrackSkins.includes(s.id)
    ),
  ];

  const showCoins = sectionFilter === 'all' || sectionFilter === 'coins';
  const showMoney = sectionFilter === 'all' || sectionFilter === 'money';
  const showPoints = sectionFilter === 'all' || sectionFilter === 'points';
  const showParts = sectionFilter === 'all' || sectionFilter === 'parts';
  const showHelmets = sectionFilter === 'all' || sectionFilter === 'helmets';
  const showSkins = sectionFilter === 'all' || sectionFilter === 'skins';

  return (
    <div className="space-y-6 font-store text-slate-900">
      {/* Popup modal luminoso de confirmación de compra */}
      {confirmPack && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeConfirmModal();
          }}
        >
          <div className="w-full max-w-md bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_60px_rgba(15,23,42,0.28)] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-600 shrink-0">
                  <span className="material-symbols-outlined text-2xl">credit_card</span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-amber-700 block">
                    Confirmar compra
                  </span>
                  <h4 className="text-xl font-bold text-slate-900 tracking-tight">
                    {confirmPack.coins} Coins Online
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={closeConfirmModal}
                className="text-slate-500 hover:text-slate-900 cursor-pointer p-1"
                aria-label="Cerrar confirmación"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              ¿Estás seguro de que deseas realizar esta compra de{' '}
              <strong className="text-amber-700 font-bold">{confirmPack.coins} Coins</strong> por{' '}
              <strong className="text-emerald-700 font-bold">
                {confirmPack.priceEur.toFixed(2).replace('.', ',')} €
              </strong>
              ?
            </p>

            {checkoutError && (
              <div className="p-3 bg-rose-50 border border-rose-300 text-xs font-medium text-rose-800">
                {checkoutError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={closeConfirmModal}
                className="px-5 py-2.5 min-h-[42px] bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Cancelar
              </button>

              {checkoutUrl ? (
                <a
                  href={checkoutUrl}
                  target="_top"
                  rel="noopener noreferrer"
                  className="px-6 py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-sm"
                >
                  <span className="material-symbols-outlined text-base">shopping_cart_checkout</span>
                  Comprar ({confirmPack.priceEur.toFixed(2).replace('.', ',')} €)
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-6 py-2.5 min-h-[42px] bg-amber-300/70 text-amber-950 font-semibold text-xs opacity-80 cursor-wait whitespace-nowrap shrink-0"
                >
                  {checkoutLoading ? 'Preparando pago...' : 'No disponible'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Barra translúcida superior: Saldos + Filtros de sección */}
      <div className="bg-white/60 backdrop-blur-md border border-white/85 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5 sm:gap-6">
          <div>
            <span className="text-[11px] font-semibold text-amber-700 block">Coins</span>
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {onlineProfile.coins}
            </span>
          </div>
          <div className="h-8 w-px bg-slate-900/15" aria-hidden="true" />
          <div>
            <span className="text-[11px] font-semibold text-emerald-700 block">Presupuesto</span>
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              €{onlineProfile.onlineBudgetM.toFixed(2)}M
            </span>
          </div>
          <div className="h-8 w-px bg-slate-900/15" aria-hidden="true" />
          <div>
            <span className="text-[11px] font-semibold text-sky-700 block">P. Inteligencia</span>
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {onlineProfile.intelligencePoints}
            </span>
          </div>
          <div className="h-8 w-px bg-slate-900/15" aria-hidden="true" />
          <div>
            <span className="text-[11px] font-semibold text-violet-700 block">Fama</span>
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {onlineProfile.onlineFama}
            </span>
          </div>
        </div>

        {/* Selector limpio por secciones */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white/55 p-1 border border-white/80">
          {(
            [
              { id: 'all', label: 'Todo' },
              { id: 'coins', label: 'Coins' },
              { id: 'money', label: 'Liquidez' },
              { id: 'points', label: 'P. Inteligencia' },
              { id: 'parts', label: 'Piezas' },
              { id: 'helmets', label: 'Cascos 3D' },
              { id: 'skins', label: 'Pistas 3D' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                sectionFilter === tab.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/80 hover:text-slate-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. PAQUETES DE COINS */}
      {showCoins && (
        <section className="bg-white/55 backdrop-blur-md border border-white/80 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/10 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Recarga de Coins
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Pago seguro con tarjeta mediante Stripe o gratuitos completando patrocinios.
              </p>
            </div>
            <span className="text-xs font-semibold text-amber-700">6 paquetes disponibles</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {COIN_PACKS.map((pack) => {
              const busy = busyId === `coin-${pack.id}`;
              return (
                <div
                  key={pack.id}
                  className="bg-white/75 hover:bg-white/92 border border-white/90 p-4 flex flex-col justify-between gap-3.5 transition-all shadow-sm"
                >
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-amber-700 block min-h-[16px]">
                      {pack.tag ?? 'Paquete estándar'}
                    </span>
                    <div className="flex items-center gap-1.5 text-amber-600 pt-0.5">
                      <span className="material-symbols-outlined text-xl">toll</span>
                      <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                        {pack.coins}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-600">
                      Coins · {pack.priceEur.toFixed(2).replace('.', ',')} €
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void openConfirmPurchase(pack)}
                    className="w-full py-2.5 px-3 min-h-[40px] bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm">credit_card</span>
                    {`${pack.priceEur.toFixed(2).replace('.', ',')} €`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. LIQUIDEZ DEL EQUIPO */}
      {showMoney && (
        <section className="bg-white/55 backdrop-blur-md border border-white/80 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/10 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Fondos de Escudería
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Canjea tus Coins por presupuesto directo para subastas, reparaciones y edificios de HQ.
              </p>
            </div>
            <span className="text-xs font-semibold text-emerald-700">Canje instantáneo</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MONEY_PACKS.map((mp) => {
              const enough = onlineProfile.coins >= mp.coinsCost;
              const busy = busyId === mp.id;
              return (
                <div
                  key={mp.id}
                  className="bg-white/75 hover:bg-white/92 border border-white/90 p-5 flex items-center justify-between gap-4 transition-all shadow-sm"
                >
                  <div className="space-y-1">
                    {mp.bonusLabel && (
                      <span className="text-[11px] font-semibold text-emerald-700 block">
                        {mp.bonusLabel}
                      </span>
                    )}
                    <p className="text-3xl font-extrabold text-emerald-700 tabular-nums">
                      +{mp.moneyM}M €
                    </p>
                    <p className="text-xs text-slate-600">
                      Presupuesto inmediato para tu equipo
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!enough || busy}
                    onClick={async () => {
                      if (busyId) return;
                      setBusyId(mp.id);
                      try {
                        await buyMoneyWithCoins(mp.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-4 py-2.5 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                  >
                    {busy ? 'Canjeando...' : `${mp.coinsCost} Coins`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. PUNTOS DE INTELIGENCIA PARA EL VEHÍCULO */}
      {showPoints && (
        <section className="bg-white/55 backdrop-blur-md border border-white/80 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/10 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Puntos de Inteligencia I+D
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Acelera la evolución de las 8 áreas de tu monoplaza, GT o Hypercar en la pestaña Coche.
              </p>
            </div>
            <span className="text-xs font-semibold text-sky-700">Mejora de vehículo</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {INTELLIGENCE_PACKS.map((ip) => {
              const enough = onlineProfile.coins >= ip.coinsCost;
              const busy = busyId === ip.id;
              return (
                <div
                  key={ip.id}
                  className="bg-white/75 hover:bg-white/92 border border-white/90 p-5 flex items-center justify-between gap-4 transition-all shadow-sm"
                >
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-sky-700 block">
                      {ip.label}
                    </span>
                    <p className="text-3xl font-extrabold text-sky-700 tabular-nums">
                      +{ip.points} P. Int
                    </p>
                    <p className="text-xs text-slate-600">
                      Invertibles en Aceleración, Frenado, Aero y más
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!enough || busy}
                    onClick={async () => {
                      if (busyId) return;
                      setBusyId(ip.id);
                      try {
                        await buyIntelligenceWithCoins(ip.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-4 py-2.5 min-h-[42px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                  >
                    {busy ? 'Canjeando...' : `${ip.coinsCost} Coins`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. PIEZAS Y REPARACIÓN RÁPIDA */}
      {showParts && (
        <section className="bg-white/55 backdrop-blur-md border border-white/80 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/10 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Repuestos y Kits de Reparación
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Restaura al instante la integridad de Chasis, Motor y Alerones sin gastar presupuesto €.
              </p>
            </div>
            <span className="text-xs font-semibold text-rose-700">Chasis · Motor · Alerones</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {REPAIR_PACKS.map((rp) => {
              const enough = onlineProfile.coins >= rp.coinsCost;
              const busy = busyId === rp.id;
              return (
                <div
                  key={rp.id}
                  className="bg-white/75 hover:bg-white/92 border border-white/90 p-5 flex items-center justify-between gap-4 transition-all shadow-sm"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                      <span className="material-symbols-outlined text-2xl">build</span>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-base font-bold text-slate-900">{rp.label}</p>
                      <p className="text-xs text-slate-600">
                        Se aplica simultáneamente a las 3 áreas de tu coche.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!enough || busy}
                    onClick={async () => {
                      if (busyId) return;
                      setBusyId(rp.id);
                      try {
                        await buyRepairWithCoins(rp.id);
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-4 py-2.5 min-h-[42px] bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                  >
                    {busy ? 'Aplicando...' : `${rp.coinsCost} Coins`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. CASCOS 3D DE PILOTO (6 MODELOS EN TIENDA) */}
      {showHelmets && (
        <section className="bg-white/55 backdrop-blur-md border border-white/80 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Cascos 3D de Piloto
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Visibles en tu piloto dentro del garaje 3D y en carrera · 6 modelos exclusivos de temporada.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {onlineProfile.equippedHelmet === 'default' ? (
                <span className="px-3 py-1.5 bg-sky-100 border border-sky-300 text-xs font-bold text-sky-800">
                  Casco FIA equipado
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busyId === 'helmet-default'}
                  onClick={async () => {
                    if (busyId) return;
                    setBusyId('helmet-default');
                    try {
                      await equipHelmetSkin('default');
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
                >
                  Usar Casco FIA (Gratis)
                </button>
              )}
              <span className="text-xs font-semibold text-amber-700">6 cascos · +Fama</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SALE_HELMET_SKINS.map((helmet) => {
              const owned = onlineProfile.ownedHelmets.includes(helmet.id);
              const equipped = onlineProfile.equippedHelmet === helmet.id;
              const enough = onlineProfile.coins >= helmet.coinsCost;
              const busy = busyId === `helmet-${helmet.id}`;
              return (
                <div
                  key={helmet.id}
                  className={`bg-white/75 hover:bg-white/92 border overflow-hidden flex flex-col justify-between transition-all shadow-sm ${
                    equipped ? 'border-amber-500 ring-2 ring-amber-400/35' : 'border-white/90'
                  }`}
                >
                  <div>
                    <div
                      className="h-28 p-4 flex items-center justify-between gap-3"
                      style={{ background: helmet.previewGradient }}
                    >
                      <HelmetCardIllustration id={helmet.id} />
                      <div className="flex flex-col items-end justify-between h-full text-right">
                        <span className="text-[10px] font-bold text-slate-900 bg-white/85 px-2 py-0.5 border border-white">
                          {helmet.subtitle}
                        </span>
                        <span className="text-xs font-extrabold text-white bg-slate-900/75 px-2.5 py-0.5 tabular-nums">
                          +{helmet.famaBonus} Fama
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-1.5">
                      <h4 className="text-base font-bold text-slate-900">{helmet.name}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {helmet.description}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 pt-0">
                    {equipped ? (
                      <div className="w-full py-2.5 min-h-[40px] flex items-center justify-center bg-amber-100 border border-amber-300 text-xs font-bold text-amber-900">
                        Equipado en piloto
                      </div>
                    ) : owned ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          if (busyId) return;
                          setBusyId(`helmet-${helmet.id}`);
                          try {
                            await equipHelmetSkin(helmet.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="w-full py-2.5 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                      >
                        Equipar casco
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!enough || busy}
                        onClick={async () => {
                          if (busyId) return;
                          setBusyId(`helmet-${helmet.id}`);
                          try {
                            await unlockHelmetSkin(helmet.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="w-full py-2.5 min-h-[40px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                      >
                        {busy ? 'Desbloqueando...' : `Desbloquear · ${helmet.coinsCost} Coins`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. ASPECTOS VISUALES DE PISTA 3D (6 MODELOS EN TIENDA) */}
      {showSkins && (
        <section className="bg-white/55 backdrop-blur-md border border-white/80 shadow-[0_8px_28px_rgba(15,23,42,0.08)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 pb-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                Aspectos Visuales de Pista 3D
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Estética ambiental del circuito sin ventajas mecánicas · 6 temáticas activas en rotación.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {onlineProfile.equippedTrackSkin === 'default' ? (
                <span className="px-3 py-1.5 bg-violet-100 border border-violet-300 text-xs font-bold text-violet-800">
                  Asfalto FIA equipado
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busyId === 'default'}
                  onClick={async () => {
                    if (busyId) return;
                    setBusyId('default');
                    try {
                      await equipTrackSkin('default');
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer transition-colors"
                >
                  Usar Asfalto FIA (Gratis)
                </button>
              )}
              <span className="text-xs font-semibold text-violet-700">6 pistas · +Fama</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleTrackSkins.map((skin) => {
              const owned = onlineProfile.ownedTrackSkins.includes(skin.id);
              const equipped = onlineProfile.equippedTrackSkin === skin.id;
              const enough = onlineProfile.coins >= skin.coinsCost;
              const busy = busyId === skin.id;
              return (
                <div
                  key={skin.id}
                  className={`bg-white/75 hover:bg-white/92 border overflow-hidden flex flex-col justify-between transition-all shadow-sm ${
                    equipped ? 'border-violet-500 ring-2 ring-violet-400/35' : 'border-white/90'
                  }`}
                >
                  <div>
                    <div
                      className="h-24 p-3.5 flex flex-col justify-between"
                      style={{ background: skin.previewGradient }}
                    >
                      <span className="text-[11px] font-semibold text-white/95 drop-shadow">
                        {skin.subtitle}
                      </span>
                      {skin.famaBonus > 0 && (
                        <span className="self-end text-xs font-bold text-white drop-shadow tabular-nums">
                          +{skin.famaBonus} Fama
                        </span>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <h4 className="text-base font-bold text-slate-900">{skin.name}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {skin.description}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 pt-0">
                    {equipped ? (
                      <div className="w-full py-2.5 min-h-[40px] flex items-center justify-center bg-violet-100 border border-violet-300 text-xs font-bold text-violet-800">
                        Equipado actualmente
                      </div>
                    ) : owned ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          if (busyId) return;
                          setBusyId(skin.id);
                          try {
                            await equipTrackSkin(skin.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="w-full py-2.5 min-h-[40px] bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                      >
                        Equipar aspecto
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!enough || busy}
                        onClick={async () => {
                          if (busyId) return;
                          setBusyId(skin.id);
                          try {
                            await unlockTrackSkin(skin.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="w-full py-2.5 min-h-[40px] bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                      >
                        {busy ? 'Desbloqueando...' : `Desbloquear · ${skin.coinsCost} Coins`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
