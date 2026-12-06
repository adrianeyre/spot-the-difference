import { describe, expect, it } from 'vitest';
import { emptySave } from '../persistence/schema';
import { scoreLevel } from '../game/scoring';
import {
  currentLevel,
  isPlayable,
  levelState,
  recordAbandoned,
  recordCompletion,
  totalScore,
  totalStars,
} from './progression';

const result = (elapsedSeconds: number, misses = 0) =>
  scoreLevel({ finds: 3, misses, elapsedSeconds, parTimeSeconds: 60, differences: 3 });

describe('progression', () => {
  it('unlocks only level 1 initially (P1)', () => {
    const s = emptySave(1);
    expect(isPlayable(s, 1)).toBe(true);
    expect(isPlayable(s, 2)).toBe(false);
    expect(levelState(s, 1)).toBe('current');
    expect(levelState(s, 2)).toBe('locked');
  });

  it('unlocks N+1 when N is completed and keeps N replayable (P1, P2)', () => {
    const { save, unlocked } = recordCompletion(emptySave(1), 1, result(10), 'fp', 10_000);
    expect(unlocked).toBe(2);
    expect(currentLevel(save)).toBe(2);
    expect(isPlayable(save, 1)).toBe(true);
    expect(isPlayable(save, 2)).toBe(true);
    expect(isPlayable(save, 3)).toBe(false);
    expect(levelState(save, 1)).toBe('completed');
    expect(levelState(save, 2)).toBe('current');
  });

  it('replaces the best score only when higher, with stars following it (S8)', () => {
    let s = recordCompletion(emptySave(1), 1, result(5), 'fp', 1).save;
    const first = s.levels[1]!;
    const worse = recordCompletion(s, 1, result(55, 4), 'fp', 1);
    expect(worse.newBest).toBe(false);
    expect(worse.save.levels[1]!.bestScore).toBe(first.bestScore);
    expect(worse.save.levels[1]!.stars).toBe(first.stars);
    s = worse.save;
    const better = recordCompletion(s, 1, result(1), 'fp', 1);
    expect(better.newBest).toBe(true);
    expect(better.save.levels[1]!.bestScore).toBeGreaterThan(first.bestScore!);
  });

  it('sums best scores and stars (S9)', () => {
    let s = recordCompletion(emptySave(1), 1, result(0), 'a', 1).save;
    s = recordCompletion(s, 2, result(30), 'b', 1).save;
    expect(totalScore(s)).toBe(1300 + 800);
    expect(totalStars(s)).toBe(3 + 2);
  });

  it('never unlocks past level 200', () => {
    const s = { ...emptySave(1), highestUnlocked: 200 };
    expect(recordCompletion(s, 200, result(1), 'x', 1).save.highestUnlocked).toBe(200);
  });

  it('counts abandoned attempts in lifetime stats', () => {
    const s = recordAbandoned(emptySave(1), 2, 3, 5000);
    expect(s.stats).toMatchObject({ finds: 2, misses: 3, playTimeMs: 5000, completions: 0 });
  });
});
