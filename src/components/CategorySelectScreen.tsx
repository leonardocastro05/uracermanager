import React from 'react';
import { DISCIPLINES_CONFIG } from '../data/gameData';
import { useGame } from '../context/GameContext';
import { DisciplineId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { MainHeader } from './MainHeader';

export function CategorySelectScreen() {
  const { account, setView, selectedDiscipline, setSelectedDiscipline, showToast } = useGame();

  const categories = (['monoplazas', 'gt', 'resistencia'] as DisciplineId[]).map(
    (id) => DISCIPLINES_CONFIG[id]
  );

  const handleSelectDiscipline = (id: DisciplineId) => {
    if (id === 'resistencia' && !account.isAdmin) {
      showToast('Modo Resistencia bloqueado al público mientras preparamos sus mejoras.');
      return;
    }
    setSelectedDiscipline(id);
    setView('prologue_1986');
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface telemetry-grid">
      <MainHeader onBack={() => setView('main_menu')} />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-8 flex flex-col justify-between gap-6">
        <div>
          <span className="font-label-caps text-primary-fixed-dim tracking-[3px]">
            SELECCIÓN DE DISCIPLINA · MODO HISTORIA
          </span>
          <h1 className="font-display-lg text-3xl sm:text-5xl text-primary mt-2 uppercase">
            Elige tu categoría
          </h1>
          <p className="text-sm text-on-surface-variant mt-2 max-w-2xl">
            Empieza siempre desde la división base de tu disciplina tras el prólogo de 1986 y
            compite por ascender de categoría temporada tras temporada.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-[500px]">
          {categories.map((cat) => {
            const isLocked = cat.id === 'resistencia' && !account.isAdmin;
            const isActive = selectedDiscipline === cat.id && !isLocked;

            return (
              <section
                key={cat.id}
                className={`glass-panel relative overflow-hidden flex flex-col justify-end border transition-all ${
                  isLocked
                    ? 'border-secondary-container/45 opacity-90'
                    : isActive
                      ? 'border-primary-fixed-dim shadow-[0_0_28px_rgba(245,158,11,0.2)]'
                      : 'border-outline-variant/45 hover:border-primary-fixed-dim/70'
                }`}
              >
                <div className="absolute inset-0 z-0">
                  <ImageWithFallback
                    src={cat.image}
                    alt={cat.title}
                    className={`w-full h-full object-cover ${
                      isLocked ? 'opacity-20 saturate-50' : 'opacity-40'
                    }`}
                    fallbackIcon="speed"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest via-surface/85 to-surface/35" />
                </div>

                <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-between h-full">
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-data-mono text-xs text-primary-fixed-dim">
                      {cat.subtitle}
                    </span>
                    <span
                      className={`material-symbols-outlined text-2xl ${
                        isLocked ? 'text-secondary' : 'text-primary-fixed-dim'
                      }`}
                    >
                      {isLocked ? 'lock' : 'lock_open'}
                    </span>
                  </div>

                  {isLocked && (
                    <div className="mt-4 flex items-center gap-2.5 border-l-2 border-secondary-container pl-3 py-1">
                      <span className="font-label-caps text-[10px] tracking-[0.2em] text-secondary">
                        BLOQUEADO AL PÚBLICO · EN REDISEÑO
                      </span>
                    </div>
                  )}

                  <div className="space-y-4 mt-8">
                    <h2 className="font-display-lg text-2xl sm:text-3xl text-white">
                      {cat.title}
                    </h2>
                    <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
                      {cat.description}
                    </p>

                    <div className="space-y-1.5 bg-surface-container-lowest/85 p-3 border border-outline-variant/35">
                      <span className="font-label-caps text-[9px] text-tertiary-fixed-dim block">
                        ESCALERA DE ASCENSO ({cat.tiers.length} DIVISIONES)
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 font-data-mono text-[11px] text-primary">
                        {cat.tiers.map((tier, idx) => (
                          <React.Fragment key={tier.name}>
                            <span className={idx === 0 ? 'text-primary-fixed-dim font-bold' : ''}>
                              {tier.name}
                            </span>
                            {idx < cat.tiers.length - 1 && (
                              <span className="text-on-surface-variant">→</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>

                    <p className="text-xs font-data-mono text-tertiary-fixed-dim/90">
                      {cat.highlightNote}
                    </p>

                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleSelectDiscipline(cat.id)}
                      className={`w-full py-4 font-headline-md text-xs sm:text-sm tracking-[2px] transition-all flex items-center justify-center gap-2 ${
                        isLocked
                          ? 'bg-[#14161f]/90 border border-outline-variant/50 text-on-surface-variant cursor-not-allowed'
                          : 'bg-secondary-container text-on-secondary-container hover:brightness-110 cursor-pointer shadow-[0_0_24px_rgba(220,38,38,0.28)]'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <span className="material-symbols-outlined text-base">lock</span>
                          MODO BLOQUEADO · PRÓXIMAMENTE
                        </>
                      ) : (
                        `ELEGIR ${cat.title} · PRÓLOGO 1986`
                      )}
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
