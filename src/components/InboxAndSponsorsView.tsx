import React, { useState } from 'react';
import { DIFFICULTIES } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { DifficultyId, EmailCategory, InboxMessage } from '../types';

const CATEGORY_STYLES: Record<
  EmailCategory,
  { label: string; cardBg: string; titleColor: string; activeTab: string }
> = {
  inversores: {
    label: 'Inversores',
    cardBg: 'bg-amber-50/90 border-amber-300',
    titleColor: 'text-amber-800',
    activeTab: 'bg-amber-500 text-slate-950 border-amber-500',
  },
  prensa: {
    label: 'Prensa',
    cardBg: 'bg-rose-50/90 border-rose-300',
    titleColor: 'text-rose-800',
    activeTab: 'bg-rose-600 text-white border-rose-600',
  },
  patrocinadores: {
    label: 'Patrocinadores',
    cardBg: 'bg-sky-50/90 border-sky-300',
    titleColor: 'text-sky-800',
    activeTab: 'bg-sky-600 text-white border-sky-600',
  },
  ingenieria: {
    label: 'Ingeniería',
    cardBg: 'bg-emerald-50/90 border-emerald-300',
    titleColor: 'text-emerald-800',
    activeTab: 'bg-emerald-600 text-white border-emerald-600',
  },
  mercado: {
    label: 'Mercado',
    cardBg: 'bg-indigo-50/90 border-indigo-300',
    titleColor: 'text-indigo-800',
    activeTab: 'bg-indigo-600 text-white border-indigo-600',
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
    <div className="space-y-5 font-store text-slate-900">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white/80 backdrop-blur-md border border-white/90 shadow-[0_10px_28px_rgba(14,116,144,0.1)] p-4 sm:p-5">
        <div>
          <span className="text-xs font-bold text-amber-700">
            Comunicaciones y alertas del paddock
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
            Email Oficial
          </h2>
        </div>

        <span className="text-xs font-bold text-slate-600 tabular-nums">
          {story.emails.filter((e) => !e.read).length} sin leer · {story.emails.length} mensajes
        </span>
      </div>

      {/* Filtros por categoría */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`px-3.5 py-2 min-h-[38px] text-xs font-extrabold border cursor-pointer transition-colors ${
            filterCat === 'all'
              ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
              : 'bg-white/80 border-white/90 text-slate-700 hover:bg-white'
          }`}
        >
          Todos ({story.emails.length})
        </button>
        {(
          ['inversores', 'patrocinadores', 'ingenieria', 'mercado', 'prensa'] as EmailCategory[]
        ).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-extrabold border cursor-pointer transition-colors ${
              filterCat === cat
                ? CATEGORY_STYLES[cat].activeTab
                : 'bg-white/80 border-white/90 text-slate-700 hover:bg-white'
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
                className={`w-full text-left p-4 border backdrop-blur-md transition-all cursor-pointer shadow-sm ${
                  st.cardBg
                } ${isSelected ? 'ring-2 ring-sky-500 shadow-md' : 'opacity-90 hover:opacity-100'}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    {!mail.read && (
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block shrink-0"
                        title="Sin leer"
                      />
                    )}
                    <span className={`text-[11px] font-extrabold ${st.titleColor}`}>
                      {st.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {mail.timestamp}
                  </span>
                </div>
                <h3 className={`font-extrabold text-sm sm:text-base ${st.titleColor}`}>
                  {mail.subject}
                </h3>
                <p className="text-xs text-slate-600 mt-1 truncate font-medium">{mail.sender}</p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7">
          {selectedEmail ? (
            <div
              key={selectedEmail.id}
              className={`animate-msg-slide p-5 sm:p-7 border backdrop-blur-md shadow-[0_12px_32px_rgba(15,23,42,0.1)] space-y-4 min-h-[280px] sm:min-h-[380px] bg-white/90 border-white/95`}
            >
              <div className="flex flex-wrap justify-between items-start gap-2.5 border-b border-slate-200 pb-3.5">
                <div>
                  <span
                    className={`text-xs font-extrabold ${
                      CATEGORY_STYLES[selectedEmail.category].titleColor
                    }`}
                  >
                    {CATEGORY_STYLES[selectedEmail.category].label} · {selectedEmail.sender}
                  </span>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                    {selectedEmail.subject}
                  </h3>
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {selectedEmail.timestamp}
                </span>
              </div>

              <p className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-line">
                {selectedEmail.body}
              </p>

              {/* Oferta inicial 2026 para asumir el equipo en bancarrota e instalar las apps */}
              {selectedEmail.isBankruptcyOffer && !story.bankruptcyOfferAccepted && (
                <div className="p-5 bg-sky-50/90 border border-sky-200 space-y-4">
                  <span className="text-xs font-extrabold text-sky-800 block">
                    Elige dificultad y firma la adquisición (2026)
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
                              ? 'border-sky-600 bg-white ring-2 ring-sky-500 shadow-sm'
                              : 'border-slate-200 bg-white/70 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-extrabold text-sm text-slate-900">{d.name}</span>
                            <span className="text-[11px] font-extrabold text-amber-700 tabular-nums">
                              {d.xpMultiplier.toFixed(2)}x XP
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-1">{d.tagline}</p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-3.5 bg-white/90 border border-slate-200 space-y-2 text-xs">
                    <div className="flex justify-between font-extrabold tabular-nums">
                      <span className="text-sky-700">Modo {diffConfig.name}</span>
                      <span className="text-emerald-700">
                        Saldo inicial: €{diffConfig.startBudgetM.toFixed(1)}M
                      </span>
                    </div>
                    <ul className="space-y-1 text-slate-700">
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
                    className="w-full py-3.5 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-extrabold text-xs tracking-wide cursor-pointer shadow-md"
                  >
                    Aceptar equipo en bancarrota e instalar apps en tablet
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white/80 backdrop-blur-md border border-white/90 p-8 text-center text-slate-600">
              Selecciona un correo para leerlo.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
