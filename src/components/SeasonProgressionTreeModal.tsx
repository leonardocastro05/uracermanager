import React, { useMemo, useState } from 'react';
import { DISCIPLINES_CONFIG, getSeasonCalendar } from '../data/gameData';
import {
  getCategoryLockHint,
  getCompletedCategorySet,
  getDefaultSeasonTarget,
  getMaxTierIndex,
  getUnlockedCategorySet,
  makeCategoryKey,
} from '../data/progressionTree';
import { DisciplineId, StoryState } from '../types';

interface SeasonProgressionTreeModalProps {
  story: StoryState;
  isAdmin?: boolean;
  onConfirmSelection: (discipline: DisciplineId, tierIndex: number) => void;
}

interface TreeCell {
  discipline: DisciplineId;
  tierIndex: number | null; // null = vertical pass-through connector in 4-row grid
  rankLabel: string;
}

const DISCIPLINE_ORDER: DisciplineId[] = ['monoplazas', 'gt', 'resistencia'];

const TREE_ROWS: { id: string; rowLabel: string; hasCrossBridge: boolean; cells: TreeCell[] }[] = [
  {
    id: 'base',
    rowLabel: 'Nivel 1 · Serie Base',
    hasCrossBridge: true,
    cells: [
      { discipline: 'monoplazas', tierIndex: 0, rankLabel: 'Serie 1 · F3' },
      { discipline: 'gt', tierIndex: 0, rankLabel: 'División 1 · Turismos' },
      { discipline: 'resistencia', tierIndex: 0, rankLabel: 'Serie 1 · LMP3' },
    ],
  },
  {
    id: 'intermedia',
    rowLabel: 'Nivel 2 · Intermedia',
    hasCrossBridge: true,
    cells: [
      { discipline: 'monoplazas', tierIndex: 1, rankLabel: 'Serie 2 · F2' },
      { discipline: 'gt', tierIndex: 1, rankLabel: 'División 2 · GT4' },
      { discipline: 'resistencia', tierIndex: 1, rankLabel: 'Serie 2 · LMP2' },
    ],
  },
  {
    id: 'gt-pro',
    rowLabel: 'Nivel 3 · GT Pro',
    hasCrossBridge: false,
    cells: [
      { discipline: 'monoplazas', tierIndex: null, rankLabel: '' },
      { discipline: 'gt', tierIndex: 2, rankLabel: 'División 3 · GT3' },
      { discipline: 'resistencia', tierIndex: null, rankLabel: '' },
    ],
  },
  {
    id: 'maxima',
    rowLabel: 'Nivel Máximo · Élite',
    hasCrossBridge: true,
    cells: [
      { discipline: 'monoplazas', tierIndex: 2, rankLabel: 'Máxima · Open Wheel' },
      { discipline: 'gt', tierIndex: 3, rankLabel: 'Máxima · Super GT2' },
      { discipline: 'resistencia', tierIndex: 2, rankLabel: 'Máxima · Hypercar 24H' },
    ],
  },
];

export function SeasonProgressionTreeModal({
  story,
  isAdmin = false,
  onConfirmSelection,
}: SeasonProgressionTreeModalProps) {
  const defaultTarget = useMemo(() => getDefaultSeasonTarget(story), [story]);
  const [selected, setSelected] = useState<{ discipline: DisciplineId; tierIndex: number }>(
    defaultTarget
  );

  const unlockedSet = useMemo(() => getUnlockedCategorySet(story), [story]);
  const completedSet = useMemo(() => getCompletedCategorySet(story), [story]);

  const currentDiscMeta = DISCIPLINES_CONFIG[story.discipline];
  const currentLeagueName =
    currentDiscMeta.tiers[story.seriesTierIndex]?.name ?? currentDiscMeta.title;
  const completedRacesCount = getSeasonCalendar(story.discipline, story.seriesTierIndex).length;
  const playerTeamRank = story.teamStandings.findIndex((t) => t.isPlayer) + 1 || 10;
  const champPrize = Math.max(2.0, (11 - playerTeamRank) * 1.4);

  const selectedDiscMeta = DISCIPLINES_CONFIG[selected.discipline];
  const selectedTierMeta = selectedDiscMeta.tiers[selected.tierIndex] ?? selectedDiscMeta.tiers[0];
  const selectedRacesCount = getSeasonCalendar(selected.discipline, selected.tierIndex).length;

  const isSameCategory =
    selected.discipline === story.discipline && selected.tierIndex === story.seriesTierIndex;
  const isSwitchDiscipline = selected.discipline !== story.discipline;
  const isAscend = !isSwitchDiscipline && selected.tierIndex > story.seriesTierIndex;

  const ctaLabel = isSwitchDiscipline
    ? `Cambiar a ${selectedTierMeta.name}`
    : isAscend
      ? `Ascender a ${selectedTierMeta.name}`
      : `Continuar en ${selectedTierMeta.name}`;

  const renderNodeButton = (
    discipline: DisciplineId,
    tierIndex: number,
    rankLabel: string
  ) => {
    const key = makeCategoryKey(discipline, tierIndex);
    const tierMeta = DISCIPLINES_CONFIG[discipline].tiers[tierIndex];
    if (!tierMeta) return null;

    const isPublicLockedDisc = discipline === 'resistencia' && !isAdmin;
    const isCurrent = discipline === story.discipline && tierIndex === story.seriesTierIndex;
    const isCompleted = completedSet.has(key);
    const isUnlocked = !isPublicLockedDisc && unlockedSet.has(key);
    const isSelected = selected.discipline === discipline && selected.tierIndex === tierIndex;
    const racesCount = getSeasonCalendar(discipline, tierIndex).length;

    const statusLabel = isPublicLockedDisc
      ? 'En rediseño'
      : isCurrent
        ? 'Actual'
        : isCompleted
          ? 'Completada'
          : isUnlocked
            ? 'Disponible'
            : 'Bloqueada';

    const statusIcon = !isUnlocked
      ? 'lock'
      : isCurrent
        ? 'flag'
        : isCompleted
          ? 'check_circle'
          : 'arrow_forward';

    const lockHint = isPublicLockedDisc
      ? 'Modo Resistencia bloqueado al público temporalmente'
      : getCategoryLockHint(discipline, tierIndex);

    return (
      <button
        key={key}
        type="button"
        disabled={!isUnlocked}
        onClick={() => isUnlocked && setSelected({ discipline, tierIndex })}
        title={!isUnlocked ? lockHint : tierMeta.name}
        className={`w-full text-left p-3 sm:p-3.5 min-h-[44px] border transition-all duration-150 flex flex-col justify-between gap-2 ${
          !isUnlocked
            ? 'bg-[#070a12]/80 border-outline-variant/25 opacity-45 cursor-not-allowed'
            : isSelected
              ? 'bg-primary-fixed-dim/14 border-primary-fixed-dim ring-1 ring-primary-fixed-dim cursor-pointer'
              : 'bg-[#0d1322] border-outline-variant/45 hover:border-primary-fixed-dim/70 cursor-pointer'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-data-mono text-on-surface-variant truncate">{rankLabel}</span>
          <span
            className={`inline-flex items-center gap-1 font-data-mono shrink-0 ${
              !isUnlocked
                ? 'text-on-surface-variant'
                : isSelected || isCurrent
                  ? 'text-primary-fixed-dim font-semibold'
                  : isCompleted
                    ? 'text-emerald-400'
                    : 'text-amber-300'
            }`}
          >
            <span className="material-symbols-outlined text-[14px] leading-none">
              {statusIcon}
            </span>
            <span>{statusLabel}</span>
          </span>
        </div>

        <div>
          <h3 className="font-headline-md text-sm text-white leading-snug">{tierMeta.name}</h3>
          <p className="font-data-mono text-[11px] text-on-surface-variant mt-1 tabular-nums">
            {racesCount} carreras · Premio x{tierMeta.prizeMultiplier.toFixed(2)}
          </p>
        </div>

        {!isUnlocked && (
          <p className="text-[11px] text-on-surface-variant/85 leading-tight">
            {lockHint}
          </p>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto">
      <div className="bg-[#090d18] border border-primary-fixed-dim/55 max-w-5xl w-full p-4 sm:p-6 space-y-5 my-auto max-h-[94vh] overflow-y-auto custom-scrollbar shadow-2xl">
        {/* Cabecera de Fin de Temporada */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-data-mono text-primary-fixed-dim">
              Fin de Temporada · Árbol de Categorías
            </p>
            <h2 className="font-display-lg text-2xl sm:text-3xl text-white text-balance">
              Temporada completada en {currentLeagueName}
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Puedes ascender en tu disciplina o saltar a la categoría equivalente de otro modo de
              juego.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-data-mono tabular-nums text-on-surface shrink-0">
            <span>
              Constructores <strong className="text-white">P{playerTeamRank}</strong>
            </span>
            <span aria-hidden="true" className="text-outline-variant">
              ·
            </span>
            <span>
              <strong className="text-primary-fixed-dim">{story.standingsPoints}</strong> PTS
            </span>
            <span aria-hidden="true" className="text-outline-variant">
              ·
            </span>
            <span>
              Premio <strong className="text-emerald-400">+€{champPrize.toFixed(1)}M</strong>
            </span>
            <span aria-hidden="true" className="text-outline-variant">
              ·
            </span>
            <span>
              {completedRacesCount} carreras
            </span>
          </div>
        </div>

        {/* Árbol Desktop (3 columnas alineadas con puentes laterales entre modos) */}
        <div className="hidden md:block space-y-2">
          {/* Encabezados de Disciplina */}
          <div className="grid grid-cols-3 gap-4 pb-1">
            {DISCIPLINE_ORDER.map((discId) => {
              const meta = DISCIPLINES_CONFIG[discId];
              const isCurrentDisc = story.discipline === discId;
              return (
                <div
                  key={discId}
                  className={`px-3.5 py-2.5 border ${
                    isCurrentDisc
                      ? 'bg-[#10192d] border-primary-fixed-dim/60'
                      : 'bg-[#0d1320] border-outline-variant/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-headline-md text-sm text-white">{meta.title}</span>
                    <span className="font-data-mono text-[11px] text-on-surface-variant tabular-nums">
                      {meta.tiers.length} niveles
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Filas del Árbol */}
          <div className="space-y-2">
            {TREE_ROWS.map((row, rowIdx) => {
              const rowHasCrossUnlock =
                row.hasCrossBridge &&
                row.cells.some(
                  (c) =>
                    c.tierIndex !== null &&
                    unlockedSet.has(makeCategoryKey(c.discipline, c.tierIndex))
                );

              return (
                <div key={row.id} className="space-y-1.5">
                  {rowIdx > 0 && (
                    <div className="grid grid-cols-3 gap-4">
                      {row.cells.map((cell, colIdx) => (
                        <div key={`${row.id}-conn-${colIdx}`} className="flex justify-center">
                          <div className="flex flex-col items-center">
                            <span
                              className={`w-px h-3 ${
                                cell.tierIndex !== null &&
                                unlockedSet.has(makeCategoryKey(cell.discipline, cell.tierIndex))
                                  ? 'bg-primary-fixed-dim/70'
                                  : 'bg-outline-variant/35'
                              }`}
                            />
                            {cell.tierIndex !== null && (
                              <span
                                className={`material-symbols-outlined text-sm leading-none -mt-1 ${
                                  unlockedSet.has(makeCategoryKey(cell.discipline, cell.tierIndex))
                                    ? 'text-primary-fixed-dim'
                                    : 'text-outline-variant/50'
                                }`}
                              >
                                keyboard_arrow_down
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="relative grid grid-cols-3 gap-4 items-stretch">
                    {/* Puente horizontal que conecta saltos equivalentes entre disciplinas */}
                    {row.hasCrossBridge && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-1/2 left-[16.6%] right-[16.6%] h-px -translate-y-1/2 border-t border-dashed ${
                          rowHasCrossUnlock
                            ? 'border-primary-fixed-dim/65'
                            : 'border-outline-variant/35'
                        }`}
                      />
                    )}

                    {row.cells.map((cell, colIdx) => {
                      if (cell.tierIndex === null) {
                        return (
                          <div
                            key={`${row.id}-empty-${colIdx}`}
                            className="flex items-center justify-center min-h-[78px]"
                            aria-hidden="true"
                          >
                            <div className="w-px h-full bg-outline-variant/35" />
                          </div>
                        );
                      }

                      return (
                        <div key={`${row.id}-${cell.discipline}`} className="relative z-10 flex">
                          {renderNodeButton(cell.discipline, cell.tierIndex, cell.rankLabel)}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Árbol Móvil (carriles ordenados por disciplina) */}
        <div className="md:hidden space-y-4">
          {DISCIPLINE_ORDER.map((discId) => {
            const meta = DISCIPLINES_CONFIG[discId];
            return (
              <div
                key={discId}
                className="border border-outline-variant/40 bg-[#0b101d] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-headline-md text-sm text-white">{meta.title}</span>
                  <span className="font-data-mono text-[11px] text-on-surface-variant tabular-nums">
                    {meta.tiers.length} categorías
                  </span>
                </div>
                <div className="space-y-1.5">
                  {meta.tiers.map((tier, idx) => {
                    const maxT = getMaxTierIndex(discId);
                    const rankLabel =
                      idx === 0
                        ? 'Serie 1 · Base'
                        : idx === maxT
                          ? `Nivel ${idx + 1} · Máxima`
                          : `Nivel ${idx + 1} · Intermedia`;
                    return (
                      <React.Fragment key={`${discId}-${idx}`}>
                        {idx > 0 && (
                          <div className="flex justify-center">
                            <span className="material-symbols-outlined text-sm text-outline-variant">
                              keyboard_arrow_down
                            </span>
                          </div>
                        )}
                        {renderNodeButton(discId, idx, rankLabel)}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Barra inferior de confirmación */}
        <div className="border-t border-white/10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs text-on-surface-variant">
              Siguiente destino seleccionado ·{' '}
              <span className="text-white font-semibold">{selectedDiscMeta.title}</span>
            </p>
            <p className="font-headline-md text-base text-primary-fixed-dim truncate">
              {selectedTierMeta.name}{' '}
              <span className="font-data-mono text-xs text-on-surface-variant font-normal tabular-nums">
                ({selectedRacesCount} carreras ·{' '}
                {isSameCategory
                  ? 'Repetir categoría'
                  : isSwitchDiscipline
                    ? 'Cambio de modo'
                    : 'Ascenso'}
                )
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => onConfirmSelection(selected.discipline, selected.tierIndex)}
            className="px-6 py-3 min-h-[44px] bg-secondary-container text-on-secondary-container font-headline-md text-xs tracking-wider hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
