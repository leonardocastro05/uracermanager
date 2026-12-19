import React from 'react';
import { useGame } from '../context/GameContext';
import { PersonPortrait } from './PersonPortrait';

export function TrainingAppView() {
  const { story, runSimulatorTraining, upgradeSimulator } = useGame();
  if (!story) return null;

  const nextCost = 3.2 * story.simulatorLevel;
  const maxSim = story.simulatorLevel >= 5;

  return (
    <div className="space-y-5 font-store text-slate-900">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 bg-white/80 backdrop-blur-md border border-white/90 shadow-[0_10px_28px_rgba(14,116,144,0.1)] p-4 sm:p-5">
        <div>
          <span className="text-xs font-bold text-violet-700">
            Entrenamiento · Simulador telemétrico
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
            Centro de Rendimiento
          </h2>
        </div>

        <div className="text-xs font-extrabold text-violet-800 self-start md:self-auto tabular-nums">
          Nivel simulador {story.simulatorLevel} / 5
        </div>
      </div>

      {/* Panel de Simulador */}
      <div className="bg-white/85 backdrop-blur-md p-5 sm:p-6 border border-white/90 shadow-[0_10px_28px_rgba(14,116,144,0.1)] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 sm:gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <span className="material-symbols-outlined text-2xl">sports_esports</span>
            </div>
            <h3 className="text-lg sm:text-2xl font-extrabold text-slate-900">
              Sesión de Telemetría y Reflejos
            </h3>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            Entrena a tus pilotos en frenada límite, defensa y ritmo hasta alcanzar su{' '}
            <strong>Potencial</strong>. Las prácticas en pista también aportan XP al simulador y al
            potencial.
          </p>
          <div className="space-y-1.5 pt-1">
            <div className="flex justify-between text-xs font-semibold tabular-nums">
              <span className="text-slate-600">XP prácticas → Siguiente nivel simulador</span>
              <span className="text-violet-700 font-extrabold">
                {maxSim ? 'Nivel máximo' : `${story.simulatorXpPct ?? 0}%`}
              </span>
            </div>
            <div className="h-2 bg-slate-200/90 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-violet-600 to-sky-500 transition-all"
                style={{ width: `${maxSim ? 100 : story.simulatorXpPct ?? 0}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-2.5 shrink-0">
          <button
            type="button"
            onClick={runSimulatorTraining}
            className="px-5 py-3 min-h-[44px] bg-violet-600 hover:bg-violet-500 text-white font-extrabold text-xs tracking-wide cursor-pointer whitespace-nowrap shadow-sm transition-colors"
          >
            Entrenar pilotos (€0.60M)
          </button>
          <button
            type="button"
            disabled={maxSim}
            onClick={upgradeSimulator}
            className="px-5 py-3 min-h-[44px] bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs tracking-wide cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            {maxSim ? 'Simulador al máximo' : `Mejorar (€${nextCost.toFixed(1)}M)`}
          </button>
        </div>
      </div>

      {/* Progreso de OVR vs Potencial de los pilotos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {story.drivers.length === 0 ? (
          <div className="md:col-span-2 bg-white/80 backdrop-blur-md p-6 sm:p-8 border border-dashed border-slate-300 text-center text-slate-600 text-sm">
            No tienes pilotos contratados todavía. Ficha en el Mercado para iniciar sesiones de
            entrenamiento.
          </div>
        ) : (
          story.drivers.map((drv) => {
            const pctToCap = Math.round((drv.level / Math.max(1, drv.potential)) * 100);
            return (
              <div
                key={drv.id}
                className="bg-white/85 backdrop-blur-md p-5 sm:p-6 border border-white/90 shadow-[0_10px_28px_rgba(14,116,144,0.1)] space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PersonPortrait
                      seedKey={drv.name}
                      role="driver"
                      teamColor={story.livery.primaryColor}
                      size={48}
                      className="w-12 h-12 border border-slate-300 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-sky-700 block truncate">
                        {drv.importance}
                      </span>
                      <h4 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                        {drv.name}
                      </h4>
                    </div>
                  </div>
                  <div className="text-right text-xs font-bold shrink-0 tabular-nums">
                    <span className="text-slate-900 block">Nvl {drv.level}</span>
                    <span className="text-violet-700">Pot {drv.potential}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-600">Desarrollo hacia potencial</span>
                      <span className="text-sky-700 font-extrabold tabular-nums">{pctToCap}%</span>
                    </div>
                    <div className="h-2 bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-sky-600 transition-all"
                        style={{ width: `${pctToCap}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-600">XP prácticas → +1 Potencial</span>
                      <span className="text-amber-700 font-extrabold tabular-nums">
                        {drv.potential >= 99 ? 'Máx (99)' : `${drv.practiceXpPct ?? 0}%`}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-amber-500 transition-all"
                        style={{
                          width: `${drv.potential >= 99 ? 100 : drv.practiceXpPct ?? 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-xs text-center tabular-nums">
                  <div className="p-2.5 bg-slate-50/90 border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500">Ataque</span>
                    <span className="text-sm font-extrabold text-slate-900">{drv.attack}</span>
                  </div>
                  <div className="p-2.5 bg-slate-50/90 border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500">Defensa</span>
                    <span className="text-sm font-extrabold text-slate-900">{drv.defense}</span>
                  </div>
                  <div className="p-2.5 bg-slate-50/90 border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-500">Prensa</span>
                    <span className="text-sm font-extrabold text-slate-900">{drv.press}</span>
                  </div>
                  <div className="p-2.5 bg-sky-50/90 border border-sky-200">
                    <span className="block text-[10px] font-bold text-sky-700">Ritmo</span>
                    <span className="text-sm font-extrabold text-sky-800">{drv.pace}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
