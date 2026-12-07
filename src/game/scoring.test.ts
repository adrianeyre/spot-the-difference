import { describe, expect, it } from 'vitest';
import { maxLevelScore, runningScore, scoreLevel, starsFor, timeBonus, SCORING } from './scoring';

const base = { finds: 5, misses: 0, parTimeSeconds: 60, differences: 5 };

describe('scoring (PRD §5.4)', () => {
  it('awards 100 per find and deducts 50 per miss', () => {
    expect(SCORING.findPoints).toBe(100);
    expect(SCORING.missPenalty).toBe(50);
    expect(runningScore(3, 2)).toBe(200);
  });

  it('computes the time bonus as 1000 × max(0, 1 − elapsed / par)', () => {
    expect(timeBonus(0, 60)).toBe(1000);
    expect(timeBonus(30, 60)).toBe(500);
    expect(timeBonus(60, 60)).toBe(0);
    expect(timeBonus(600, 60)).toBe(0);
  });

  it('gives a higher score for faster completion, all else equal', () => {
    const fast = scoreLevel({ ...base, elapsedSeconds: 10 });
    const slow = scoreLevel({ ...base, elapsedSeconds: 40 });
    expect(fast.score).toBeGreaterThan(slow.score);
  });

  it('floors the level score and the running score at 0', () => {
    expect(runningScore(0, 3)).toBe(0);
    expect(
      scoreLevel({ ...base, finds: 3, differences: 3, misses: 40, elapsedSeconds: 999 }).score,
    ).toBe(0);
  });

  it('defines the maximum as differences × 100 + 1000', () => {
    expect(maxLevelScore(3)).toBe(1300);
    expect(maxLevelScore(10)).toBe(2000);
  });

  it('awards stars at exact boundaries: 60% → 2, 85% → 3', () => {
    const max = 2000;
    expect(starsFor(0, max)).toBe(1);
    expect(starsFor(1199, max)).toBe(1);
    expect(starsFor(1200, max)).toBe(2);
    expect(starsFor(1699, max)).toBe(2);
    expect(starsFor(1700, max)).toBe(3);
    expect(starsFor(2000, max)).toBe(3);
  });

  it('reports the full breakdown', () => {
    const r = scoreLevel({ ...base, misses: 2, elapsedSeconds: 15 });
    expect(r).toMatchObject({
      findPoints: 500,
      missPoints: 100,
      timeBonus: 750,
      score: 1150,
      maxScore: 1500,
      stars: 2,
    });
  });
});
