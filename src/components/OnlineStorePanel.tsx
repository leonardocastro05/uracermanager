import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { COIN_PACKS, MONEY_PACKS, TRACK_SKINS } from '../data/onlineData';

export function OnlineStorePanel() {
  const {
    onlineProfile,
    startCoinCheckout,
    buyMoneyWithCoins,
    unlockTrackSkin,
    equipTrackSkin,
  } = useGame();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      {/* Cabecera de saldos */}
      <div className="glass-panel border border-primary-fixed-dim/35 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-label-caps text-[10px] text-primary-fixed-dim">
            TIENDA OFICIAL ONLINE · COINS, LIQUIDEZ Y SKINS 3D
          </span>
          <h3 className="font-headline-md text-xl text-primary mt-0.5">
            Mercado Oficial del Paddock
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2 bg-[#141a29] border border-amber-400/50 flex items-center gap-2">
            <span className="material-symbols-outlined text-amber-400 text-base">toll</span>
            <div>
              <span className="font-label-caps text-[8px] text-amber-200/75 block">COINS</span>
              <span className="font-data-mono text-sm font-bold text-amber-300">
                {onlineProfile.coins}
              </span>
            </div>
          </div>
          <div className="px-4 py-2 bg-[#141a29] border border-emerald-400/45 flex items-center gap-2">
            <span className="material-symbols-outlined text-emerald-400 text-base">payments</span>
            <div>
              <span className="font-label-caps text-[8px] text-emerald-200/75 block">
                SALDO ONLINE
              </span>
              <span className="font-data-mono text-sm font-bold text-emerald-300">
                €{onlineProfile.onlineBudgetM.toFixed(2)}M
              </span>
            </div>
          </div>
          <div className="px-4 py-2 bg-[#141a29] border border-purple-400/45 flex items-center gap-2">
            <span className="material-symbols-outlined text-purple-300 text-base">auto_awesome</span>
            <div>
              <span className="font-label-caps text-[8px] text-purple-200/75 block">FAMA</span>
              <span className="font-data-mono text-sm font-bold text-purple-200">
                {onlineProfile.onlineFama}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 1. PAQUETES DE COINS CON PAGO REAL POR TARJETA (STRIPE CHECKOUT) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label-caps text-xs text-amber-300">
            CATÁLOGO DE COINS · PAGO SEGURO CON TARJETA (STRIPE)
          </span>
          <span className="font-data-mono text-[11px] text-on-surface-variant">
            Gana Coins gratis en Patrocinadores Online o compra directa con tarjeta Visa/Mastercard
          </span>
        </div>

        {checkoutUrl && (
          <div className="glass-panel border border-emerald-400/60 bg-emerald-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="font-label-caps text-[10px] text-emerald-300 block">
                SESIÓN DE PAGO STRIPE LISTA
              </span>
              <p className="text-xs text-white">
                Haz clic para completar el pago seguro con tarjeta y acreditar tus Coins al instante.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={checkoutUrl}
                target="_top"
                rel="noopener noreferrer"
                className="px-5 py-2.5 bg-emerald-500 text-black font-headline-md text-xs tracking-wider hover:brightness-110"
              >
                IR A PAGAR CON TARJETA →
              </a>
              <button
                type="button"
                onClick={() => setCheckoutUrl(null)}
                className="px-3 py-2.5 border border-outline-variant/50 text-xs text-on-surface-variant hover:text-white cursor-pointer"
              >
                CANCELAR
              </button>
            </div>
          </div>
        )}

        {checkoutNotice && (
          <div className="glass-panel border border-amber-400/50 bg-amber-950/25 p-3.5 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>{checkoutNotice}</span>
            <button
              type="button"
              onClick={() => setCheckoutNotice(null)}
              className="text-amber-300 hover:text-white font-label-caps text-[10px] cursor-pointer"
            >
              CERRAR
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {COIN_PACKS.map((pack) => {
            const busy = busyId === `coin-${pack.id}`;
            return (
              <div
                key={pack.id}
                className="glass-panel border border-amber-400/35 p-4 flex flex-col justify-between gap-3 relative hover:border-amber-400/70 transition-colors"
              >
                {pack.tag && (
                  <span className="self-start px-2 py-0.5 bg-amber-400/20 border border-amber-400/50 font-label-caps text-[8px] text-amber-300">
                    {pack.tag}
                  </span>
                )}
                <div>
                  <div className="flex items-center gap-1.5 text-amber-300">
                    <span className="material-symbols-outlined text-xl">toll</span>
                    <span className="font-stat-xl text-2xl text-white">{pack.coins}</span>
                  </div>
                  <span className="font-label-caps text-[9px] text-on-surface-variant block mt-0.5">
                    COINS ONLINE · {pack.priceEur.toFixed(2).replace('.', ',')} €
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (busyId) return;
                    setBusyId(`coin-${pack.id}`);
                    setCheckoutNotice(null);
                    setCheckoutUrl(null);
                    try {
                      const res = await startCoinCheckout(pack.id);
                      if (res.ok && res.url) {
                        setCheckoutUrl(res.url);
                      } else if (res.error) {
                        setCheckoutNotice(res.error);
                      }
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="w-full py-2.5 bg-amber-400 text-black font-headline-md text-[11px] tracking-wider hover:brightness-110 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1"
                >
                  <span className="material-symbols-outlined text-sm">credit_card</span>
                  {busy ? 'ABRIENDO...' : `COMPRAR ${pack.priceEur.toFixed(2).replace('.', ',')}€`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. CANJE DE DINERO DEL JUEGO (M) CON COINS */}
      <section className="space-y-3">
        <span className="font-label-caps text-xs text-emerald-300 block">
          DINERO DEL JUEGO (CANJEABLE CON COINS)
        </span>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {MONEY_PACKS.map((mp) => {
            const enough = onlineProfile.coins >= mp.coinsCost;
            const busy = busyId === mp.id;
            return (
              <div
                key={mp.id}
                className="glass-panel border border-emerald-400/35 p-5 flex items-center justify-between gap-4"
              >
                <div>
                  {mp.bonusLabel && (
                    <span className="font-label-caps text-[8px] text-emerald-300 block mb-1">
                      {mp.bonusLabel}
                    </span>
                  )}
                  <p className="font-stat-xl text-3xl text-emerald-300">+{mp.moneyM}M</p>
                  <span className="font-data-mono text-xs text-on-surface-variant">
                    Fondos directos para HQ, pilotos y ligas
                  </span>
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
                  className="px-4 py-2.5 bg-emerald-500 text-black font-headline-md text-xs tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  {busy ? 'CANJEANDO...' : `${mp.coinsCost} COINS`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. ASPECTOS VISUALES DE PISTA 3D (CON COINS GANADAS EN PISTA) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-label-caps text-xs text-purple-300">
            ASPECTOS VISUALES DE PISTA 3D (SOLO COSMÉTICO · AUMENTAN FAMA)
          </span>
          <span className="font-data-mono text-[11px] text-on-surface-variant">
            Sin ventaja mecánica en carrera · Cambian el entorno WebGL del circuito
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {TRACK_SKINS.map((skin) => {
            const owned = onlineProfile.ownedTrackSkins.includes(skin.id);
            const equipped = onlineProfile.equippedTrackSkin === skin.id;
            const enough = onlineProfile.coins >= skin.coinsCost;
            const busy = busyId === skin.id;
            return (
              <div
                key={skin.id}
                className={`glass-panel border overflow-hidden flex flex-col justify-between ${
                  equipped
                    ? 'border-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.22)]'
                    : 'border-outline-variant/40'
                }`}
              >
                <div>
                  <div
                    className="h-24 p-3 flex flex-col justify-between relative"
                    style={{ background: skin.previewGradient }}
                  >
                    <span className="self-start px-2 py-0.5 bg-black/70 border border-white/20 font-label-caps text-[8px] text-white">
                      {skin.subtitle}
                    </span>
                    {skin.famaBonus > 0 && (
                      <span className="self-end px-2 py-0.5 bg-purple-600/80 font-data-mono text-[10px] font-bold text-white">
                        +{skin.famaBonus} FAMA
                      </span>
                    )}
                  </div>
                  <div className="p-4 space-y-1.5">
                    <h4 className="font-headline-md text-base text-primary">{skin.name}</h4>
                    <p className="text-xs text-on-surface-variant leading-relaxed">
                      {skin.description}
                    </p>
                  </div>
                </div>

                <div className="p-4 pt-0">
                  {equipped ? (
                    <div className="w-full py-2.5 text-center bg-purple-500/20 border border-purple-400 font-label-caps text-[10px] text-purple-200">
                      EQUIPADO EN PISTA 3D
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
                      className="w-full py-2.5 bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer"
                    >
                      EQUIPAR ASPECTO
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
                      className="w-full py-2.5 bg-purple-500 text-white font-headline-md text-xs tracking-wider hover:brightness-110 disabled:opacity-40 cursor-pointer"
                    >
                      {busy ? 'DESBLOQUEANDO...' : `DESBLOQUEAR · ${skin.coinsCost} COINS`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
