import React from 'react';
import { useGame } from '../context/GameContext';
import { PersonPortrait } from './PersonPortrait';

export function TrainingAppView() {
  const { story, runSimulatorTraining, upgradeSimulator } = useGame();
  if (!story) return null;

  const nextCost = 3.2 * story.simulatorLevel;
  const maxSim = story.simulatorLevel >= 5;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <span className="font-label-caps text-primary-fixed-dim text-[10px]">
            APP DE ENTRENAMIENTO · SIMULADOR TELEMÉTRICO
          </span>
          <h2 className="font-display-lg text-2xl sm:text-4xl text-primary mt-0.5 uppercase">
            Centro de Rendimiento
          </h2>
        </div>

        <div className="font-data-mono text-xs bg-[#0b101c] border border-outline-variant/40 px-3.5 py-2 text-primary-fixed-dim self-start md:self-auto">
          NIVEL SIMULADOR: {story.simulatorLevel} / 5
        </div>
      </div>

      {/* Panel de Simulador */}
      <div className="glass-panel p-4 sm:p-6 border border-primary-fixed-dim/45 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 sm:gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-2xl sm:text-3xl text-primary-fixed-dim">
              sports_esports
            </span>
            <h3 className="font-headline-md text-lg sm:text-2xl text-white">
              Sesión de Telemetría y Reflejos
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            Entrena a tus pilotos en frenada límite, defensa y ritmo hasta alcanzar su{' '}
            <strong>Potencial</strong>. Las prácticas en pista también aportan XP al simulador y al
            potencial.
          </p>
          <div className="space-y-1 pt-1">
            <div className="flex justify-between font-data-mono text-[11px] tabular-nums">
              <span className="text-on-surface-variant">XP PRÁCTICAS → SIGUIENTE NIVEL SIMULADOR</span>
              <span className="text-primary-fixed-dim font-bold">
                {maxSim ? 'NIVEL MÁXIMO' : `${story.simulatorXpPct ?? 0}%`}
              </span>
            </div>
            <div className="h-1.5 bg-white/10">
              <div
                className="h-full bg-primary-fixed-dim transition-all"
                style={{ width: `${maxSim ? 100 : story.simulatorXpPct ?? 0}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-2.5 shrink-0">
          <button
            type="button"
            onClick={runSimulatorTraining}
            className="px-5 py-3 min-h-[44px] bg-primary-fixed-dim text-on-primary font-headline-md text-xs tracking-wider hover:brightness-110 cursor-pointer"
          >
            ENTRENAR PILOTOS (€0.60M)
          </button>
          <button
            type="button"
            disabled={maxSim}
            onClick={upgradeSimulator}
            className="px-5 py-3 min-h-[44px] border border-primary-fixed-dim/50 text-primary-fixed-dim font-headline-md text-xs tracking-wider hover:bg-primary-fixed-dim/15 cursor-pointer disabled:opacity-45"
          >
            {maxSim ? 'SIMULADOR AL MÁXIMO' : `MEJORAR (€${nextCost.toFixed(1)}M)`}
          </button>
        </div>
      </div>

      {/* Progreso de OVR vs Potencial de los pilotos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {story.drivers.length === 0 ? (
          <div className="md:col-span-2 glass-panel p-6 sm:p-8 border border-dashed border-outline-variant/45 text-center text-on-surface-variant text-sm">
            No tienes pilotos contratados todavía. Ficha en el Mercado para iniciar sesiones de
            entrenamiento.
          </div>
        ) : (
          story.drivers.map((drv) => {
            const pctToCap = Math.round((drv.level / Math.max(1, drv.potential)) * 100);
            return (
              <div
                key={drv.id}
                className="glass-panel p-4 sm:p-6 border border-outline-variant/40 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PersonPortrait
                      seedKey={drv.name}
                      role="driver"
                      teamColor={story.livery.primaryColor}
                      size={48}
                      className="w-12 h-12 border border-primary-fixed-dim/40 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="font-label-caps text-[10px] text-primary-fixed-dim block truncate">
                        {drv.importance}
                      </span>
                      <h4 className="font-headline-md text-lg sm:text-xl text-white truncate">
                        {drv.name}
                      </h4>
                    </div>
                  </div>
                  <div className="text-right font-data-mono text-xs shrink-0">
                    <span className="text-white block">NVL {drv.level}</span>
                    <span className="text-primary-fixed-dim">POT {drv.potential}</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex justify-between font-label-caps text-[10px]">
                      <span className="text-on-surface-variant">DESARROLLO HACIA POTENCIAL</span>
                      <span className="font-data-mono text-primary-fixed-dim tabular-nums">
                        {pctToCap}%
                      </span>
                    </div>
                    <div className="h-2 bg-white/10">
                      <div
                        className="h-full bg-primary-fixed-dim transition-all"
                        style={{ width: `${pctToCap}%` }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between font-label-caps text-[10px]">
                      <span className="text-on-surface-variant">XP PRÁCTICAS → +1 POTENCIAL</span>
                      <span className="font-data-mono text-amber-300 tabular-nums">
                        {drv.potential >= 99 ? 'MÁX (99)' : `${drv.practiceXpPct ?? 0}%`}
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/10">
                      <div
                        className="h-full bg-amber-300 transition-all"
                        style={{
                          width: `${drv.potential >= 99 ? 100 : drv.practiceXpPct ?? 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 font-data-mono text-xs text-center">
                  <div className="p-2 bg-[#090d18] border border-outline-variant/30">
                    <span className="block text-[9px] text-on-surface-variant">ATQ</span>
                    <span className="text-white">{drv.attack}</span>
                  </div>
                  <div className="p-2 bg-[#090d18] border border-outline-variant/30">
                    <span className="block text-[9px] text-on-surface-variant">DEF</span>
                    <span className="text-white">{drv.defense}</span>
                  </div>
                  <div className="p-2 bg-[#090d18] border border-outline-variant/30">
                    <span className="block text-[9px] text-on-surface-variant">PRE</span>
                    <span className="text-white">{drv.press}</span>
                  </div>
                  <div className="p-2 bg-[#090d18] border border-outline-variant/30">
                    <span className="block text-[9px] text-on-surface-variant">RIT</span>
                    <span className="text-primary-fixed-dim">{drv.pace}</span>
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
