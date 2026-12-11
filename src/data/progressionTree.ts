import { DISCIPLINES_CONFIG } from './gameData';
import { DisciplineId, StoryState } from '../types';

export type CategoryKey = `${DisciplineId}:${number}`;

export function makeCategoryKey(discipline: DisciplineId, tierIndex: number): CategoryKey {
  return `${discipline}:${tierIndex}`;
}

export function getMaxTierIndex(discipline: DisciplineId): number {
  return Math.max(0, DISCIPLINES_CONFIG[discipline].tiers.length - 1);
}

/**
 * Construye el conjunto de categorías completadas a partir del historial de la partida.
 * Incluye retrocompatibilidad con partidas guardadas previas a `completedCategories`.
 */
export function getCompletedCategorySet(story: StoryState): Set<CategoryKey> {
  const completed = new Set<CategoryKey>();

  (story.completedCategories ?? []).forEach((raw) => {
    const [disc, idxStr] = raw.split(':');
    const idx = Number(idxStr);
    if (
      (disc === 'monoplazas' || disc === 'gt' || disc === 'resistencia') &&
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx <= getMaxTierIndex(disc)
    ) {
      completed.add(makeCategoryKey(disc, idx));
    }
  });

  // Retrocompatibilidad: cualquier nivel inferior al actual en la disciplina activa ya fue superado
  for (let t = 0; t < story.seriesTierIndex; t++) {
    completed.add(makeCategoryKey(story.discipline, t));
  }

  // Si acaba de terminar la temporada actual, la categoría actual queda completada
  if (story.seasonEndPendingChoice) {
    completed.add(makeCategoryKey(story.discipline, story.seriesTierIndex));
  }

  return completed;
}

/**
 * Calcula qué categorías quedan desbloqueadas para la próxima temporada:
 * - Siempre puedes repetir tu categoría actual.
 * - Completar una categoría desbloquea el siguiente peldaño en esa misma disciplina.
 * - Completar una categoría desbloquea la categoría equivalente en las demás disciplinas:
 *   - Serie Base (tier 0) <-> Serie Base (tier 0) de los otros modos.
 *   - Intermedia (tier 1; y GT3 tier 2 en GT) <-> Intermedia (tier 1) de los otros modos.
 *   - Máxima categoría de cualquier disciplina <-> Máxima categoría de todas las demás.
 */
export function getUnlockedCategorySet(story: StoryState): Set<CategoryKey> {
  const unlocked = new Set<CategoryKey>();
  const completed = getCompletedCategorySet(story);

  // Siempre puede permanecer en su categoría actual o en cualquiera ya completada
  unlocked.add(makeCategoryKey(story.discipline, story.seriesTierIndex));

  const allDisciplines: DisciplineId[] = ['monoplazas', 'gt', 'resistencia'];

  completed.forEach((key) => {
    const [discRaw, idxStr] = key.split(':');
    const disc = discRaw as DisciplineId;
    const tier = Number(idxStr);
    const maxTier = getMaxTierIndex(disc);

    // 1. La propia categoría completada
    unlocked.add(makeCategoryKey(disc, tier));

    // 2. Ascenso vertical dentro de la misma disciplina
    if (tier < maxTier) {
      unlocked.add(makeCategoryKey(disc, tier + 1));
    }

    // 3. Salto lateral entre disciplinas según el rango completado
    if (tier === 0) {
      // Primera serie de una disciplina -> habilita la primera serie de las demás
      allDisciplines.forEach((otherDisc) => {
        unlocked.add(makeCategoryKey(otherDisc, 0));
      });
    } else if (tier === maxTier) {
      // Máxima categoría de una disciplina -> habilita la máxima de las demás
      allDisciplines.forEach((otherDisc) => {
        unlocked.add(makeCategoryKey(otherDisc, getMaxTierIndex(otherDisc)));
      });
    } else {
      // Categorías intermedias (F2 / GT4 / GT3 / LMP2) -> habilita categoría intermedia de las demás
      allDisciplines.forEach((otherDisc) => {
        const targetTier = Math.min(1, getMaxTierIndex(otherDisc));
        unlocked.add(makeCategoryKey(otherDisc, targetTier));
      });
    }
  });

  return unlocked;
}

export function isCategoryUnlocked(
  story: StoryState,
  discipline: DisciplineId,
  tierIndex: number
): boolean {
  const maxTier = getMaxTierIndex(discipline);
  if (tierIndex < 0 || tierIndex > maxTier) return false;
  return getUnlockedCategorySet(story).has(makeCategoryKey(discipline, tierIndex));
}

export function getDefaultSeasonTarget(story: StoryState): {
  discipline: DisciplineId;
  tierIndex: number;
} {
  const maxTier = getMaxTierIndex(story.discipline);
  if (story.seriesTierIndex < maxTier) {
    return { discipline: story.discipline, tierIndex: story.seriesTierIndex + 1 };
  }
  return { discipline: story.discipline, tierIndex: story.seriesTierIndex };
}

export function getCategoryLockHint(discipline: DisciplineId, tierIndex: number): string {
  const maxTier = getMaxTierIndex(discipline);
  if (tierIndex === 0) {
    return 'Completa una serie inicial (F3, Turismos o LMP3)';
  }
  if (tierIndex === maxTier) {
    const prevName = DISCIPLINES_CONFIG[discipline].tiers[maxTier - 1]?.name ?? 'anterior';
    return `Completa ${prevName} o la categoría máxima de otro modo`;
  }
  const prevName = DISCIPLINES_CONFIG[discipline].tiers[tierIndex - 1]?.name ?? 'anterior';
  return `Completa ${prevName} o una serie intermedia`;
}
