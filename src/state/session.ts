import type { LevelResult } from '../game/scoring';
import type { Mode, TierId } from '../generator/types';

/** The last completed attempt, kept in memory for the Level Complete screen. */
export interface CompletedAttempt {
  /** Classic unless set (PRD 0002 PX4). */
  mode?: Mode;
  level: number;
  /** The level as played: its tier and par time (rendered and SVG levels can differ). */
  tier: TierId;
  parTimeSeconds: number;
  result: LevelResult;
  newBest: boolean;
  previousBest: number | null;
  unlocked: number | null;
  /** Badges earned by this completion, revealed on Level Complete (BG9). */
  newBadges: string[];
}

let last: CompletedAttempt | null = null;

export function setLastAttempt(a: CompletedAttempt): void {
  last = a;
}

export function getLastAttempt(level: number, mode: Mode = 'classic'): CompletedAttempt | null {
  return last && last.level === level && (last.mode ?? 'classic') === mode ? last : null;
}

/**
 * A pending walk on the journey map (AV8): set when a completion unlocks a new stop, played the
 * next time the map shows that mode, and cleared once the avatar arrives. The walk is in the mode
 * just played (PRD 0002 PX2, JM11).
 */
let walk: { from: number; to: number; mode: Mode } | null = null;

export function setPendingWalk(from: number, to: number, mode: Mode = 'classic'): void {
  walk = { from, to, mode };
}

/** The stop the avatar should walk from to reach `current` in `mode`, if a walk is pending. */
export function pendingWalkFrom(current: number, mode: Mode = 'classic'): number | null {
  return walk && walk.mode === mode && walk.to === current && walk.from < current
    ? walk.from
    : null;
}

export function clearPendingWalk(): void {
  walk = null;
}
