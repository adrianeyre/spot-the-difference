import { LEVEL_COUNT } from '../generator/constants';
import type { Mode } from '../generator/types';
import type { LevelResult, Stars } from '../game/scoring';
import type { LevelRecord, ModeProgress, SaveData } from '../persistence/schema';

export type LevelState = 'completed' | 'current' | 'locked';

/** Perspective mode unlocks when this Classic level is completed (PRD 0002 M3). */
export const PERSPECTIVE_UNLOCK_LEVEL = 10;

/** A mode's progression in the save (PRD 0002 PP1). */
export function modeProgress(save: SaveData, mode: Mode = 'classic'): ModeProgress {
  return mode === 'classic'
    ? { highestUnlocked: save.highestUnlocked, levels: save.levels }
    : save.perspective;
}

/** The save with one mode's progression replaced. */
export function withModeProgress(save: SaveData, mode: Mode, progress: ModeProgress): SaveData {
  return mode === 'classic'
    ? { ...save, highestUnlocked: progress.highestUnlocked, levels: progress.levels }
    : { ...save, perspective: progress };
}

/** Whether a mode can be played at all: Perspective after Classic level 10 (M3). */
export function isModeUnlocked(save: SaveData, mode: Mode): boolean {
  return mode === 'classic' || save.levels[PERSPECTIVE_UNLOCK_LEVEL]?.completed === true;
}

/** The current stop: the highest unlocked level in a mode (GLOSSARY). */
export function currentLevel(save: SaveData, mode: Mode = 'classic'): number {
  return Math.min(LEVEL_COUNT, Math.max(1, modeProgress(save, mode).highestUnlocked));
}

export function levelState(save: SaveData, level: number, mode: Mode = 'classic'): LevelState {
  if (!isModeUnlocked(save, mode)) return 'locked';
  const p = modeProgress(save, mode);
  if (p.levels[level]?.completed) return 'completed';
  return level <= p.highestUnlocked ? 'current' : 'locked';
}

/**
 * Only the current level and completed levels can be played, by any route (P1, P2, JM9); in
 * Perspective mode, only once the mode is unlocked (M3, M4).
 */
export function isPlayable(save: SaveData, level: number, mode: Mode = 'classic'): boolean {
  return (
    isModeUnlocked(save, mode) &&
    Number.isInteger(level) &&
    level >= 1 &&
    level <= LEVEL_COUNT &&
    level <= modeProgress(save, mode).highestUnlocked
  );
}

/** Total score = sum of best scores across a mode's levels (S9, PS3). */
export function totalScore(save: SaveData, mode: Mode = 'classic'): number {
  return Object.values(modeProgress(save, mode).levels).reduce((s, r) => s + (r.bestScore ?? 0), 0);
}

export function totalStars(save: SaveData, mode: Mode = 'classic'): number {
  return Object.values(modeProgress(save, mode).levels).reduce((s, r) => s + (r.stars ?? 0), 0);
}

export function completedCount(save: SaveData, mode: Mode = 'classic'): number {
  return Object.values(modeProgress(save, mode).levels).filter((r) => r.completed).length;
}

export function hasPlayedAny(save: SaveData): boolean {
  return (
    completedCount(save) + completedCount(save, 'perspective') > 0 ||
    save.stats.finds + save.stats.misses > 0
  );
}

export interface CompletionOutcome {
  save: SaveData;
  newBest: boolean;
  previousBest: number | null;
  unlocked: number | null;
}

/**
 * Records a completed attempt in its mode: unlocks the next level (P1, M4), replaces the best
 * score only if higher, with stars following the best score (S8, PS3), records the mode as the
 * last played, and updates the lifetime counters, which count both modes (PG3, PBG3).
 */
export function recordCompletion(
  save: SaveData,
  level: number,
  result: LevelResult,
  fingerprint: string,
  activeMs: number,
  mode: Mode = 'classic',
): CompletionOutcome {
  const progress = modeProgress(save, mode);
  const prev: LevelRecord = progress.levels[level] ?? {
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
  const unlocked = nextUnlock > progress.highestUnlocked ? nextUnlock : null;
  const updated = withModeProgress(save, mode, {
    highestUnlocked: Math.max(progress.highestUnlocked, nextUnlock),
    levels: { ...progress.levels, [level]: record },
  });
  const recentEntry =
    mode === 'classic'
      ? { level, misses: result.misses, stars: result.stars }
      : { level, misses: result.misses, stars: result.stars, mode };
  return {
    save: {
      ...updated,
      lastMode: mode,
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
      recent: [...save.recent, recentEntry].slice(-20),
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
