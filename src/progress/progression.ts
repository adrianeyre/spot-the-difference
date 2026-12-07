import { LEVEL_COUNT } from '../generator/constants';
import type { LevelResult, Stars } from '../game/scoring';
import type { LevelRecord, SaveData } from '../persistence/schema';

export type LevelState = 'completed' | 'current' | 'locked';

/** The current stop: the highest unlocked level (GLOSSARY). */
export function currentLevel(save: SaveData): number {
  return Math.min(LEVEL_COUNT, Math.max(1, save.highestUnlocked));
}

export function levelState(save: SaveData, level: number): LevelState {
  if (save.levels[level]?.completed) return 'completed';
  return level <= save.highestUnlocked ? 'current' : 'locked';
}

/** Only the current level and completed levels can be played, by any route (P1, P2, JM9). */
export function isPlayable(save: SaveData, level: number): boolean {
  return (
    Number.isInteger(level) && level >= 1 && level <= LEVEL_COUNT && level <= save.highestUnlocked
  );
}

/** Total score = sum of best scores across all levels (S9). */
export function totalScore(save: SaveData): number {
  return Object.values(save.levels).reduce((s, r) => s + (r.bestScore ?? 0), 0);
}

export function totalStars(save: SaveData): number {
  return Object.values(save.levels).reduce((s, r) => s + (r.stars ?? 0), 0);
}

export function completedCount(save: SaveData): number {
  return Object.values(save.levels).filter((r) => r.completed).length;
}

export function hasPlayedAny(save: SaveData): boolean {
  return completedCount(save) > 0 || save.stats.finds + save.stats.misses > 0;
}

export interface CompletionOutcome {
  save: SaveData;
  newBest: boolean;
  previousBest: number | null;
  unlocked: number | null;
}

/**
 * Records a completed attempt: unlocks the next level (P1), replaces the best score only if
 * higher, with stars following the best score (S8), and updates lifetime counters (PG3).
 */
export function recordCompletion(
  save: SaveData,
  level: number,
  result: LevelResult,
  fingerprint: string,
  activeMs: number,
): CompletionOutcome {
  const prev: LevelRecord = save.levels[level] ?? {
    completed: false,
    bestScore: null,
    stars: null,
    fingerprint: null,
    fewestMisses: null,
    fastestSeconds: null,
  };
  const newBest = prev.bestScore === null || result.score > prev.bestScore;
  const record: LevelRecord = {
    completed: true,
    bestScore: newBest ? result.score : prev.bestScore,
    stars: newBest ? result.stars : (prev.stars as Stars | null),
    fingerprint,
    fewestMisses:
      prev.fewestMisses === null ? result.misses : Math.min(prev.fewestMisses, result.misses),
    fastestSeconds:
      prev.fastestSeconds === null
        ? result.elapsedSeconds
        : Math.min(prev.fastestSeconds, result.elapsedSeconds),
  };
  const nextUnlock = Math.min(LEVEL_COUNT, level + 1);
  const unlocked = nextUnlock > save.highestUnlocked ? nextUnlock : null;
  return {
    save: {
      ...save,
      highestUnlocked: Math.max(save.highestUnlocked, nextUnlock),
      levels: { ...save.levels, [level]: record },
      stats: {
        ...save.stats,
        finds: save.stats.finds + result.finds,
        misses: save.stats.misses + result.misses,
        playTimeMs: save.stats.playTimeMs + activeMs,
        completions: save.stats.completions + 1,
        perfectLevels: save.stats.perfectLevels + (result.misses === 0 ? 1 : 0),
        cleanStreak: result.misses === 0 ? save.stats.cleanStreak + 1 : 0,
        cleanStreakBest: Math.max(
          save.stats.cleanStreakBest,
          result.misses === 0 ? save.stats.cleanStreak + 1 : 0,
        ),
      },
      recent: [...save.recent, { level, misses: result.misses, stars: result.stars }].slice(-20),
    },
    newBest,
    previousBest: prev.bestScore,
    unlocked,
  };
}

/** Adds an abandoned attempt's finds, misses and time to the lifetime counters (PG3). */
export function recordAbandoned(
  save: SaveData,
  finds: number,
  misses: number,
  activeMs: number,
): SaveData {
  if (finds === 0 && misses === 0 && activeMs < 1000) return save;
  return {
    ...save,
    stats: {
      ...save.stats,
      finds: save.stats.finds + finds,
      misses: save.stats.misses + misses,
      playTimeMs: save.stats.playTimeMs + activeMs,
    },
  };
}
