import React from 'react';
import { ASSETS, DISCIPLINES_CONFIG } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { DisciplineId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { MainHeader } from './MainHeader';

const DISCIPLINE_ACCENT: Record<
  DisciplineId,
  {
    kicker: string;
    button: string;
    ring: string;
    tierHighlight: string;
    overlay: string;
  }
> = {
  monoplazas: {
    kicker: 'text-sky-700',
    button: 'bg-sky-600 hover:bg-sky-500 text-white shadow-[0_8px_20px_rgba(2,132,199,0.28)]',
    ring: 'border-sky-500 shadow-[0_14px_38px_rgba(2,132,199,0.2)]',
    tierHighlight: 'text-sky-700 font-extrabold',
    overlay: 'from-white/95 via-sky-50/88 to-sky-100/35',
  },
  gt: {
    kicker: 'text-emerald-700',
    button: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_8px_20px_rgba(5,150,105,0.28)]',
    ring: 'border-emerald-500 shadow-[0_14px_38px_rgba(5,150,105,0.2)]',
    tierHighlight: 'text-emerald-700 font-extrabold',
    overlay: 'from-white/95 via-emerald-50/88 to-emerald-100/35',
  },
  resistencia: {
    kicker: 'text-amber-700',
    button: 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_8px_20px_rgba(245,158,11,0.3)]',
    ring: 'border-amber-500 shadow-[0_14px_38px_rgba(245,158,11,0.22)]',
    tierHighlight: 'text-amber-700 font-extrabold',
    overlay: 'from-white/95 via-amber-50/88 to-amber-100/35',
  },
};

export function CategorySelectScreen() {
  const { setView, selectedDiscipline, setSelectedDiscipline } = useGame();

  const categories = (['monoplazas', 'gt', 'resistencia'] as DisciplineId[]).map(
    (id) => DISCIPLINES_CONFIG[id]
  );

  const handleSelectDiscipline = (id: DisciplineId) => {
    setSelectedDiscipline(id);
    setView('prologue_1986');
  };

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden bg-sky-100 text-slate-900">
      {/* Fondo luminoso igual que el Modo Online */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <ImageWithFallback
          src={ASSETS.onlineCardBg}
          alt="Circuito al amanecer"
          className="w-full h-full object-cover brightness-110 saturate-125"
          fallbackIcon="public"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-sky-100/45 via-white/20 to-amber-100/50" />
      </div>

      <div className="relative z-20">
        <MainHeader onBack={() => setView('main_menu')} />
      </div>

      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8 flex flex-col justify-between gap-6 font-store">
        <div className="bg-white/80 backdrop-blur-md border border-white/90 shadow-[0_10px_32px_rgba(14,116,144,0.12)] px-6 py-5 max-w-3xl">
          <span className="text-xs font-extrabold text-sky-700 tracking-wide">
            Selección de disciplina · Modo Historia
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 mt-1 text-balance">
            Elige tu categoría
          </h1>
          <p className="text-sm sm:text-base text-slate-700 mt-2 max-w-2xl leading-relaxed">
            Revive el peor día de tu vida como piloto y lucha por recuperar tu estatus como
            mánager.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 flex-1 min-h-[480px]">
          {categories.map((cat) => {
            const isActive = selectedDiscipline === cat.id;
            const acc = DISCIPLINE_ACCENT[cat.id];

            return (
              <section
                key={cat.id}
                className={`relative overflow-hidden flex flex-col justify-end border backdrop-blur-md transition-all bg-white/85 ${
                  isActive
                    ? acc.ring
                    : 'border-white/90 shadow-[0_10px_30px_rgba(15,23,42,0.1)] hover:border-sky-300'
                }`}
              >
                <div className="absolute inset-0 z-0">
                  <ImageWithFallback
                    src={cat.image}
                    alt={cat.title}
                    className="w-full h-full object-cover opacity-55 brightness-110 saturate-115"
                    fallbackIcon="speed"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-t ${acc.overlay}`} />
                </div>

                <div className="relative z-10 p-6 sm:p-7 flex flex-col justify-between h-full">
                  <div className="flex justify-between items-start gap-2">
                    <span className={`text-xs font-extrabold ${acc.kicker}`}>
                      {cat.subtitle}
                    </span>
                    <span className={`material-symbols-outlined text-2xl ${acc.kicker}`}>
                      lock_open
                    </span>
                  </div>

                  <div className="space-y-4 mt-10">
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                      {cat.title}
                    </h2>
                    <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed font-medium">
                      {cat.description}
                    </p>

                    <div className="space-y-1.5 bg-white/80 backdrop-blur-sm p-3.5 border border-slate-200/80">
                      <span className="text-[11px] font-bold text-slate-600 block">
                        Escalera de ascenso · {cat.tiers.length} divisiones
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-800 font-semibold">
                        {cat.tiers.map((tier, idx) => (
                          <React.Fragment key={tier.name}>
                            <span className={idx === 0 ? acc.tierHighlight : ''}>{tier.name}</span>
                            {idx < cat.tiers.length - 1 && (
                              <span className="text-slate-400">→</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    <p className={`text-xs font-bold ${acc.kicker}`}>{cat.highlightNote}</p>

                    <button
                      type="button"
                      onClick={() => handleSelectDiscipline(cat.id)}
                      className={`w-full py-3.5 min-h-[44px] font-extrabold text-xs sm:text-sm tracking-wide transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${acc.button}`}
                    >
                      <span>{cat.title}</span>
                      <span className="material-symbols-outlined text-lg">arrow_forward</span>
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
