import React, { useState } from 'react';
import { DIFFICULTIES } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { DifficultyId, EmailCategory, InboxMessage } from '../types';

const CATEGORY_STYLES: Record<
  EmailCategory,
  { label: string; cardBg: string; titleColor: string; badgeBg: string }
> = {
  inversores: {
    label: 'INVERSORES',
    cardBg: 'bg-amber-950/35 border-amber-500/45',
    titleColor: 'text-amber-300',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
  },
  prensa: {
    label: 'PRENSA',
    cardBg: 'bg-red-950/35 border-red-500/45',
    titleColor: 'text-red-300',
    badgeBg: 'bg-red-500/20 text-red-300 border-red-400/40',
  },
  patrocinadores: {
    label: 'PATROCINADORES',
    cardBg: 'bg-cyan-950/35 border-cyan-500/45',
    titleColor: 'text-cyan-300',
    badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
  },
  ingenieria: {
    label: 'INGENIERÍA',
    cardBg: 'bg-emerald-950/35 border-emerald-500/45',
    titleColor: 'text-emerald-300',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  },
  mercado: {
    label: 'MERCADO',
    cardBg: 'bg-indigo-950/35 border-indigo-500/45',
    titleColor: 'text-indigo-300',
    badgeBg: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40',
  },
};

export function InboxAndSponsorsView({
  onOfferAcceptedInstall,
}: {
  onOfferAcceptedInstall?: () => void;
}) {
  const { story, markEmailRead, acceptBankruptcyAndStart } = useGame();
  const [selectedId, setSelectedId] = useState<string | null>(
    story?.emails[0]?.id ?? null
  );
  const [filterCat, setFilterCat] = useState<'all' | EmailCategory>('all');
  const [chosenDiff, setChosenDiff] = useState<DifficultyId>('desafiante');

  if (!story) return null;

  const filtered = story.emails.filter((m) =>
    filterCat === 'all' ? true : m.category === filterCat
  );
  const selectedEmail: InboxMessage | undefined =
    story.emails.find((m) => m.id === selectedId) ?? filtered[0];

  const handleSelect = (mail: InboxMessage) => {
    setSelectedId(mail.id);
    if (!mail.read) markEmailRead(mail.id);
  };

  const diffConfig = DIFFICULTIES.find((d) => d.id === chosenDiff) ?? DIFFICULTIES[1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="font-label-caps text-primary-fixed-dim">
            COMUNICACIONES Y ALERTAS DEL PADDOCK
          </span>
          <h2 className="font-display-lg text-2xl sm:text-4xl text-primary mt-1 uppercase">
            Email Oficial
          </h2>
        </div>

        <span className="font-data-mono text-xs text-on-surface-variant">
          {story.emails.filter((e) => !e.read).length} sin leer · {story.emails.length} mensajes
        </span>
      </div>

      {/* Filtros por categoría */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`px-3.5 py-2 font-label-caps text-[10px] border cursor-pointer ${
            filterCat === 'all'
              ? 'border-primary-fixed-dim bg-primary-fixed-dim/20 text-primary-fixed-dim'
              : 'border-outline-variant/30 text-on-surface-variant'
          }`}
        >
          TODOS ({story.emails.length})
        </button>
        {(
          ['inversores', 'patrocinadores', 'ingenieria', 'mercado', 'prensa'] as EmailCategory[]
        ).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3.5 py-2 font-label-caps text-[10px] border cursor-pointer ${
              filterCat === cat
                ? CATEGORY_STYLES[cat].badgeBg
                : 'border-outline-variant/30 text-on-surface-variant'
            }`}
          >
            {CATEGORY_STYLES[cat].label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-2.5 max-h-[540px] overflow-y-auto custom-scrollbar pr-1">
          {filtered.map((mail) => {
            const st = CATEGORY_STYLES[mail.category];
            const isSelected = selectedEmail?.id === mail.id;
            return (
              <button
                key={mail.id}
                type="button"
                onClick={() => handleSelect(mail)}
                className={`w-full text-left p-4 border transition-all cursor-pointer ${st.cardBg} ${
                  isSelected ? 'ring-2 ring-primary-fixed-dim/80' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    {!mail.read && (
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block shrink-0"
                        title="Sin leer"
                      />
                    )}
                    <span className={`font-label-caps text-[9px] ${st.titleColor}`}>
                      {st.label}
                    </span>
                  </div>
                  <span className="font-data-mono text-[10px] text-on-surface-variant">
                    {mail.timestamp}
                  </span>
                </div>
                <h3 className={`font-body-bold text-sm sm:text-base ${st.titleColor}`}>
                  {mail.subject}
                </h3>
                <p className="text-xs text-on-surface-variant mt-1 truncate">{mail.sender}</p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7">
          {selectedEmail ? (
            <div
              key={selectedEmail.id}
              className={`animate-msg-slide p-4 sm:p-7 border space-y-4 min-h-[280px] sm:min-h-[380px] ${
                CATEGORY_STYLES[selectedEmail.category].cardBg
              }`}
            >
              <div className="flex flex-wrap justify-between items-start gap-2.5 border-b border-white/10 pb-3.5">
                <div>
                  <span
                    className={`font-label-caps text-[10px] ${
                      CATEGORY_STYLES[selectedEmail.category].titleColor
                    }`}
                  >
                    {CATEGORY_STYLES[selectedEmail.category].label} · {selectedEmail.sender}
                  </span>
                  <h3 className="font-headline-md text-xl sm:text-2xl text-white mt-1">
                    {selectedEmail.subject}
                  </h3>
                </div>
                <span className="font-data-mono text-xs text-on-surface-variant">
                  {selectedEmail.timestamp}
                </span>
              </div>

              <p className="text-sm sm:text-base text-on-surface leading-relaxed">{selectedEmail.body}</p>

              {/* Oferta inicial 2026 para asumir el equipo en bancarrota e instalar las apps */}
              {selectedEmail.isBankruptcyOffer && !story.bankruptcyOfferAccepted && (
                <div className="p-5 bg-[#090d18] border border-primary-fixed-dim/55 space-y-4">
                  <span className="font-label-caps text-[10px] text-primary-fixed-dim block">
                    ELIGE DIFICULTAD Y FIRMA LA ADQUISICIÓN (2026)
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {DIFFICULTIES.map((d) => {
                      const active = chosenDiff === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setChosenDiff(d.id)}
                          className={`p-3 text-left border cursor-pointer transition-all ${
                            active
                              ? 'border-primary-fixed-dim bg-primary-fixed-dim/15'
                              : 'border-outline-variant/30 bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-headline-md text-sm text-white">{d.name}</span>
                            <span className="font-data-mono text-[11px] text-tertiary-fixed-dim">
                              {d.xpMultiplier.toFixed(2)}x XP
                            </span>
                          </div>
                          <p className="text-[11px] text-on-surface-variant mt-1">{d.tagline}</p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-3.5 bg-white/[0.03] border border-outline-variant/25 space-y-2 text-xs">
                    <div className="flex justify-between font-data-mono">
                      <span className="text-primary-fixed-dim">MODO {diffConfig.name}</span>
                      <span className="text-emerald-400">
                        SALDO INICIAL: €{diffConfig.startBudgetM.toFixed(1)}M
                      </span>
                    </div>
                    <ul className="space-y-1 text-on-surface-variant">
                      {diffConfig.features.map((f) => (
                        <li key={f}>· {f}</li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onOfferAcceptedInstall) {
                        onOfferAcceptedInstall();
                        window.setTimeout(() => {
                          acceptBankruptcyAndStart(chosenDiff);
                        }, 100);
                      } else {
                        acceptBankruptcyAndStart(chosenDiff);
                      }
                    }}
                    className="w-full py-3.5 bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-widest hover:brightness-110 cursor-pointer"
                  >
                    ACEPTAR EQUIPO EN BANCARROTA E INSTALAR APPS EN TABLET
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="glass-panel p-8 text-center text-on-surface-variant">
              Selecciona un correo para leerlo.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
