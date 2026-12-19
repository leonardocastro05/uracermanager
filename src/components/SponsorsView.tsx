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
        className={`backdrop-blur-md p-5 border shadow-[0_10px_28px_rgba(14,116,144,0.1)] flex flex-col justify-between gap-4 ${
          active
            ? isRace
              ? 'bg-sky-50/88 border-sky-300'
              : 'bg-emerald-50/88 border-emerald-300'
            : 'bg-white/82 border-white/90'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`font-extrabold ${isRace ? 'text-sky-700' : 'text-emerald-700'}`}>
              {isRace ? 'Patrocinador por carrera' : 'Patrocinador por objetivos'}
            </span>
            {active && (
              <span className="font-semibold text-slate-600 tabular-nums">
                {active.racesRemaining}/{active.durationRaces} carreras
              </span>
            )}
          </div>

          {active ? (
            <>
              <div className="flex items-center gap-3.5">
                <SponsorLogo brandName={active.brandName} size={48} className="w-12 h-12 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
                    {active.brandName}
                  </h3>
                  <p className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums">
                    {isRace
                      ? `+€${active.payPerRaceM.toFixed(2)}M garantizados por GP`
                      : `+€${active.objectiveBonusM.toFixed(2)}M al lograr ${active.objectiveLabel}`}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-700">
                Cláusula de rescisión anticipada (3x):{' '}
                <strong className="text-rose-700 tabular-nums">
                  €{getSponsorBuyoutPenaltyM(active).toFixed(2)}M
                </strong>
              </p>
            </>
          ) : (
            <>
              <h3 className="text-lg font-extrabold text-slate-700">Espacio comercial libre</h3>
              <p className="text-sm text-slate-600">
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
            className="w-full py-2.5 min-h-[42px] bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer transition-colors"
          >
            Romper contrato (pagar 3x: €{getSponsorBuyoutPenaltyM(active).toFixed(2)}M)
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
        className="bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_8px_22px_rgba(15,23,42,0.08)] p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`font-bold ${isRace ? 'text-sky-700' : 'text-amber-700'}`}>
              {offer.tierLabel}
            </span>
            <span className="font-semibold text-slate-600 tabular-nums">
              {offer.durationRaces} carreras
            </span>
          </div>

          <div className="flex items-center gap-3">
            <SponsorLogo brandName={offer.brandName} size={44} className="w-11 h-11 shrink-0" />
            <div className="min-w-0">
              <h4 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                {offer.brandName}
              </h4>
              <p className="text-xs sm:text-sm font-extrabold text-emerald-700 tabular-nums">
                {isRace
                  ? `€${offer.payPerRaceM.toFixed(2)}M / carrera`
                  : `€${offer.objectiveBonusM.toFixed(2)}M por objetivo`}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-700">{offer.objectiveLabel}</p>
          {offer.minReputation > 0 && (
            <p
              className={`text-xs font-bold tabular-nums ${
                repLocked ? 'text-rose-600' : 'text-emerald-700'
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
          className={`w-full py-2.5 min-h-[42px] font-extrabold text-xs transition-colors whitespace-nowrap ${
            repLocked || alreadySame
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : existing
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                : 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
          }`}
        >
          {alreadySame
            ? 'Activo'
            : repLocked
              ? `Bloqueado (Rep ${offer.minReputation}+)`
              : existing
                ? 'Sustituir (3x penalización)'
                : 'Firmar patrocinio'}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6 font-store text-slate-900">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white/80 backdrop-blur-md border border-white/90 shadow-[0_10px_28px_rgba(14,116,144,0.1)] p-4 sm:p-5">
        <div>
          <span className="text-xs font-bold text-emerald-700">
            Gestión comercial · Publicidad y resultados
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
            Patrocinadores
          </h2>
          <p className="text-xs sm:text-sm text-slate-700 mt-1 max-w-2xl">
            A medida que suba tu Reputación y Fama llegarán marcas más lucrativas. Romper un
            contrato vigente obliga a pagar el triple (3x) de lo acordado.
          </p>
        </div>

        <button
          type="button"
          disabled={story.budgetM < SPONSOR_REFRESH_COST_M}
          onClick={refreshSponsorOffers}
          className={`px-4 py-2.5 min-h-[42px] font-extrabold text-xs shrink-0 whitespace-nowrap transition-colors ${
            story.budgetM < SPONSOR_REFRESH_COST_M
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer shadow-sm'
          }`}
        >
          Explorar nuevas ofertas (€{SPONSOR_REFRESH_COST_M.toFixed(2)}M)
        </button>
      </div>

      {/* Confirmación de Penalización 3x */}
      {pendingAction && (
        <div className="p-5 bg-rose-50/95 backdrop-blur-md border border-rose-300 shadow-lg space-y-3">
          <h3 className="text-lg font-extrabold text-rose-800">
            Cláusula de penalización 3x por rescisión anticipada
          </h3>
          <p className="text-sm text-slate-800">
            Para romper el contrato vigente con <strong>{pendingAction.currentName}</strong> debes
            abonar el triple de su oferta:{' '}
            <strong className="text-rose-700 tabular-nums">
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
              className="px-5 py-2.5 min-h-[42px] bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs cursor-pointer"
            >
              Pagar €{pendingAction.penaltyM.toFixed(2)}M y confirmar
            </button>
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="px-5 py-2.5 min-h-[42px] bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
            >
              Mantener contrato actual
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
          <h3 className="text-sm font-extrabold text-sky-900 bg-white/70 inline-block px-3 py-1 border border-white/90">
            Ofertas por carrera disponibles
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {raceOffers.map(renderOfferCard)}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-extrabold text-amber-900 bg-white/70 inline-block px-3 py-1 border border-white/90">
            Ofertas por objetivo disponibles
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {objOffers.map(renderOfferCard)}
          </div>
        </div>
      </div>
    </div>
  );
}
