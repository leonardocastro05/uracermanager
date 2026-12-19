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
  isAdmin: _isAdmin = false,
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

    const isCurrent = discipline === story.discipline && tierIndex === story.seriesTierIndex;
    const isCompleted = completedSet.has(key);
    const isUnlocked = unlockedSet.has(key);
    const isSelected = selected.discipline === discipline && selected.tierIndex === tierIndex;
    const racesCount = getSeasonCalendar(discipline, tierIndex).length;

    const statusLabel = isCurrent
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

    const lockHint = getCategoryLockHint(discipline, tierIndex);

    return (
      <button
        key={key}
        type="button"
        disabled={!isUnlocked}
        onClick={() => isUnlocked && setSelected({ discipline, tierIndex })}
        title={!isUnlocked ? lockHint : tierMeta.name}
        className={`w-full text-left p-3 sm:p-3.5 min-h-[44px] border transition-all duration-150 flex flex-col justify-between gap-2 ${
          !isUnlocked
            ? 'bg-slate-100/80 border-slate-200 opacity-55 cursor-not-allowed'
            : isSelected
              ? 'bg-sky-50 border-sky-600 ring-2 ring-sky-500 shadow-sm cursor-pointer'
              : 'bg-white/95 border-slate-200 hover:border-sky-400 cursor-pointer'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-slate-500 truncate">{rankLabel}</span>
          <span
            className={`inline-flex items-center gap-1 font-extrabold shrink-0 ${
              !isUnlocked
                ? 'text-slate-400'
                : isSelected || isCurrent
                  ? 'text-sky-700'
                  : isCompleted
                    ? 'text-emerald-700'
                    : 'text-amber-700'
            }`}
          >
            <span className="material-symbols-outlined text-[14px] leading-none">
              {statusIcon}
            </span>
            <span>{statusLabel}</span>
          </span>
        </div>

        <div>
          <h3 className="font-extrabold text-sm text-slate-900 leading-snug">{tierMeta.name}</h3>
          <p className="text-[11px] font-semibold text-slate-600 mt-1 tabular-nums">
            {racesCount} carreras · Premio x{tierMeta.prizeMultiplier.toFixed(2)}
          </p>
        </div>

        {!isUnlocked && (
          <p className="text-[11px] text-slate-500 leading-tight">{lockHint}</p>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto font-store text-slate-900">
      <div className="bg-white/95 backdrop-blur-md border border-white max-w-5xl w-full p-5 sm:p-6 space-y-5 my-auto max-h-[94vh] overflow-y-auto custom-scrollbar shadow-2xl">
        {/* Cabecera de Fin de Temporada */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-extrabold text-sky-700">
              Fin de Temporada · Árbol de Categorías
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 text-balance">
              Temporada completada en {currentLeagueName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Puedes ascender en tu disciplina o saltar a la categoría equivalente de otro modo de
              juego.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums text-slate-700 shrink-0">
            <span>
              Constructores <strong className="text-slate-900">P{playerTeamRank}</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              <strong className="text-sky-700">{story.standingsPoints}</strong> PTS
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              Premio <strong className="text-emerald-700">+€{champPrize.toFixed(1)}M</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>{completedRacesCount} carreras</span>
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
                      ? 'bg-sky-50 border-sky-400'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm text-slate-900">{meta.title}</span>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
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
                                  ? 'bg-sky-500'
                                  : 'bg-slate-300'
                              }`}
                            />
                            {cell.tierIndex !== null && (
                              <span
                                className={`material-symbols-outlined text-sm leading-none -mt-1 ${
                                  unlockedSet.has(makeCategoryKey(cell.discipline, cell.tierIndex))
                                    ? 'text-sky-600'
                                    : 'text-slate-300'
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
                    {row.hasCrossBridge && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-1/2 left-[16.6%] right-[16.6%] h-px -translate-y-1/2 border-t border-dashed ${
                          rowHasCrossUnlock ? 'border-sky-400' : 'border-slate-300'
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
                            <div className="w-px h-full bg-slate-300" />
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

        {/* Árbol Móvil */}
        <div className="md:hidden space-y-4">
          {DISCIPLINE_ORDER.map((discId) => {
            const meta = DISCIPLINES_CONFIG[discId];
            return (
              <div key={discId} className="border border-slate-200 bg-slate-50/90 p-3 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="font-extrabold text-sm text-slate-900">{meta.title}</span>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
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
                            <span className="material-symbols-outlined text-sm text-slate-400">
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
        <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs text-slate-600">
              Siguiente destino seleccionado ·{' '}
              <span className="text-slate-900 font-bold">{selectedDiscMeta.title}</span>
            </p>
            <p className="font-extrabold text-base text-sky-700 truncate">
              {selectedTierMeta.name}{' '}
              <span className="text-xs text-slate-500 font-semibold tabular-nums">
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
            className="px-6 py-3 min-h-[44px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white font-extrabold text-xs tracking-wide cursor-pointer whitespace-nowrap shrink-0 shadow-md"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
