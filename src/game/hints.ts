import type { SaveData } from '../persistence/schema';
import type { Difference } from '../generator/types';

/** Hints available across the whole game (not per level). */
export const HINTS_TOTAL = 10;

export function hintsLeft(save: Pick<SaveData, 'hintsUsed'>): number {
  return Math.max(0, HINTS_TOTAL - save.hintsUsed);
}

/** Spends one hint; unchanged when none are left. */
export function spendHint(save: SaveData): SaveData {
  return hintsLeft(save) > 0 ? { ...save, hintsUsed: save.hintsUsed + 1 } : save;
}

/** The difference a hint reveals: the first one not yet found, or null when all are found. */
export function hintTarget(
  differences: readonly Difference[],
  found: ReadonlySet<number>,
): Difference | null {
  return differences.find((d) => !found.has(d.id)) ?? null;
}
