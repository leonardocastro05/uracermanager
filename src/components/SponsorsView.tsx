import React, { useState } from 'react';
import {
  getSponsorBuyoutPenaltyM,
  SPONSOR_REFRESH_COST_M,
  useGame,
} from '../context/GameContext';
import { SponsorContract, SponsorSlotType } from '../types';
import { SponsorLogo } from './SponsorLogo';

export function SponsorsView() {
  const {
    story,
    signSponsorContract,
    breakSponsorContract,
    refreshSponsorOffers,
  } = useGame();

  const [pendingAction, setPendingAction] = useState<
    | { mode: 'replace'; offer: SponsorContract; penaltyM: number; currentName: string }
    | { mode: 'cancel'; slotType: SponsorSlotType; penaltyM: number; currentName: string }
    | null
  >(null);

  if (!story) return null;

  const raceOffers = story.sponsorPool.filter((o) => o.slotType === 'race');
  const objOffers = story.sponsorPool.filter((o) => o.slotType === 'objective');

  const handleOfferClick = (offer: SponsorContract) => {
    const existing = offer.slotType === 'race' ? story.raceSponsor : story.objectiveSponsor;
    if (existing) {
      setPendingAction({
        mode: 'replace',
        offer,
        penaltyM: getSponsorBuyoutPenaltyM(existing),
        currentName: existing.brandName,
      });
    } else {
      signSponsorContract(offer);
    }
  };

  const renderActiveSlot = (slotType: SponsorSlotType, active: SponsorContract | null) => {
    const isRace = slotType === 'race';
    return (
      <div
        className={`glass-panel p-5 border ${
          active ? 'border-cyan-400/55 bg-cyan-950/20' : 'border-outline-variant/40'
        } flex flex-col justify-between gap-4`}
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label-caps text-[10px] text-cyan-300">
              {isRace ? 'PATROCINADOR POR CARRERA' : 'PATROCINADOR POR OBJETIVOS'}
            </span>
            {active && (
              <span className="font-data-mono text-xs text-on-surface-variant tabular-nums">
                {active.racesRemaining}/{active.durationRaces} carreras
              </span>
            )}
          </div>

          {active ? (
            <>
              <div className="flex items-center gap-3.5">
                <SponsorLogo brandName={active.brandName} size={48} className="w-12 h-12 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-headline-md text-xl sm:text-2xl text-white truncate">
                    {active.brandName}
                  </h3>
                  <p className="font-data-mono text-sm sm:text-base text-emerald-400 tabular-nums">
                    {isRace
                      ? `+€${active.payPerRaceM.toFixed(2)}M garantizados por GP`
                      : `+€${active.objectiveBonusM.toFixed(2)}M al lograr ${active.objectiveLabel}`}
                  </p>
                </div>
              </div>
              <p className="text-xs text-on-surface-variant">
                Cláusula de rescisión anticipada (3x):{' '}
                <strong className="text-secondary">
                  €{getSponsorBuyoutPenaltyM(active).toFixed(2)}M
                </strong>
              </p>
            </>
          ) : (
            <>
              <h3 className="font-headline-md text-lg text-on-surface-variant">
                Espacio Comercial Libre
              </h3>
              <p className="text-xs text-on-surface-variant">
                {isRace
                  ? 'Elige un patrocinador fijo por cada carrera disputada.'
                  : 'Firma un patrocinador de primas altas ligadas a objetivos en pista.'}
              </p>
            </>
          )}
        </div>

        {active && (
          <button
            type="button"
            onClick={() =>
              setPendingAction({
                mode: 'cancel',
                slotType,
                penaltyM: getSponsorBuyoutPenaltyM(active),
                currentName: active.brandName,
              })
            }
            className="w-full py-2.5 border border-red-500/50 text-red-300 font-label-caps text-[10px] hover:bg-red-500/15 cursor-pointer"
          >
            ROMPER CONTRATO (PAGAR 3X: €{getSponsorBuyoutPenaltyM(active).toFixed(2)}M)
          </button>
        )}
      </div>
    );
  };

  const renderOfferCard = (offer: SponsorContract) => {
    const isRace = offer.slotType === 'race';
    const existing = isRace ? story.raceSponsor : story.objectiveSponsor;
    const repLocked = story.reputacion < offer.minReputation;
    const alreadySame = existing?.id === offer.id;

    return (
      <div
        key={offer.id}
        className="bg-[#0b101c] border border-outline-variant/40 p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label-caps text-[9px] text-primary-fixed-dim">
              {offer.tierLabel}
            </span>
            <span className="font-data-mono text-[10px] text-on-surface-variant tabular-nums">
              {offer.durationRaces} carreras
            </span>
          </div>

          <div className="flex items-center gap-3">
            <SponsorLogo brandName={offer.brandName} size={44} className="w-11 h-11 shrink-0" />
            <div className="min-w-0">
              <h4 className="font-headline-md text-base sm:text-lg text-white truncate">
                {offer.brandName}
              </h4>
              <p className="font-data-mono text-xs sm:text-sm text-emerald-400 tabular-nums">
                {isRace
                  ? `€${offer.payPerRaceM.toFixed(2)}M / carrera`
                  : `€${offer.objectiveBonusM.toFixed(2)}M por objetivo`}
              </p>
            </div>
          </div>
          <p className="text-xs text-on-surface-variant">{offer.objectiveLabel}</p>
          {offer.minReputation > 0 && (
            <p
              className={`font-data-mono text-[10px] ${
                repLocked ? 'text-secondary' : 'text-emerald-400'
              }`}
            >
              Reputación mínima: {offer.minReputation} (tienes {story.reputacion})
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={repLocked || alreadySame}
          onClick={() => handleOfferClick(offer)}
          className={`w-full py-2.5 min-h-[42px] font-label-caps text-[10px] transition-colors ${
            repLocked || alreadySame
              ? 'bg-surface-container-highest text-on-surface-variant/50 border border-outline-variant/25 cursor-not-allowed'
              : existing
                ? 'bg-amber-500/20 border border-amber-400 text-amber-300 hover:bg-amber-500/30 cursor-pointer'
                : 'bg-cyan-400 text-slate-950 hover:brightness-110 cursor-pointer'
          }`}
        >
          {alreadySame
            ? 'ACTIVO'
            : repLocked
              ? `BLOQUEADO (REP ${offer.minReputation}+)`
              : existing
                ? 'SUSTITUIR (3X PENALIZACIÓN)'
                : 'FIRMAR PATROCINIO'}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="font-label-caps text-primary-fixed-dim">
            GESTIÓN COMERCIAL · PUBLICIDAD Y RESULTADOS
          </span>
          <h2 className="font-display-lg text-2xl sm:text-4xl text-primary mt-1 uppercase">
            Patrocinadores
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            A medida que suba tu Reputación y Fama llegarán marcas más lucrativas. Romper un
            contrato vigente obliga a pagar el triple (3x) de lo acordado.
          </p>
        </div>

        <button
          type="button"
          disabled={story.budgetM < SPONSOR_REFRESH_COST_M}
          onClick={refreshSponsorOffers}
          className={`px-4 py-2.5 border font-label-caps text-[10px] shrink-0 transition-colors ${
            story.budgetM < SPONSOR_REFRESH_COST_M
              ? 'border-outline-variant/30 text-on-surface-variant/50 cursor-not-allowed'
              : 'border-primary-fixed-dim/50 text-primary-fixed-dim hover:bg-primary-fixed-dim/15 cursor-pointer'
          }`}
        >
          EXPLORAR NUEVAS OFERTAS (€{SPONSOR_REFRESH_COST_M.toFixed(2)}M)
        </button>
      </div>

      {/* Confirmación de Penalización 3x */}
      {pendingAction && (
        <div className="p-5 bg-red-950/55 border border-red-500 space-y-3">
          <h3 className="font-headline-md text-lg text-red-200">
            CLÁUSULA DE PENALIZACIÓN 3X POR RESCISIÓN ANTICIPADA
          </h3>
          <p className="text-sm text-red-100">
            Para romper el contrato vigente con <strong>{pendingAction.currentName}</strong> debes
            abonar el triple de su oferta:{' '}
            <strong className="font-data-mono text-white">
              €{pendingAction.penaltyM.toFixed(2)}M
            </strong>
            .
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                if (pendingAction.mode === 'replace') {
                  signSponsorContract(pendingAction.offer);
                } else {
                  breakSponsorContract(pendingAction.slotType);
                }
                setPendingAction(null);
              }}
              className="px-5 py-2.5 bg-red-600 text-white font-label-caps text-[10px] cursor-pointer"
            >
              PAGAR €{pendingAction.penaltyM.toFixed(2)}M Y CONFIRMAR
            </button>
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="px-5 py-2.5 border border-white/30 text-white font-label-caps text-[10px] cursor-pointer"
            >
              MANTENER CONTRATO ACTUAL
            </button>
          </div>
        </div>
      )}

      {/* 2 Contratos Activos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderActiveSlot('race', story.raceSponsor)}
        {renderActiveSlot('objective', story.objectiveSponsor)}
      </div>

      {/* Ofertas aleatorias disponibles */}
      <div className="space-y-5">
        <div className="space-y-3">
          <h3 className="font-label-caps text-cyan-300 tracking-widest">
            OFERTAS POR CARRERA DISPONIBLES
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {raceOffers.map(renderOfferCard)}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="font-label-caps text-tertiary-fixed-dim tracking-widest">
            OFERTAS POR OBJETIVO DISPONIBLES
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {objOffers.map(renderOfferCard)}
          </div>
        </div>
      </div>
    </div>
  );
}
