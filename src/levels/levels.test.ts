import { describe, expect, it } from 'vitest';
import { LEVEL_COUNT, TIERS } from './constants';
import { createRng } from './prng';
import { tierName, tierOf } from './tiers';

describe('seeded PRNG (ADR-0003)', () => {
  it('is deterministic per seed and differs between seeds', () => {
    const a = createRng('x');
    const b = createRng('x');
    const c = createRng('y');
    const seqA = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(seqA);
    expect(c.next()).not.toBe(seqA[0]);
  });
});

describe('tiers (L1, L2, S2)', () => {
  it('are four, of 50 levels each, with their par times', () => {
    expect(LEVEL_COUNT).toBe(200);
    expect(TIERS.map((t) => [t.first, t.last, t.parTimeSeconds])).toEqual([
      [1, 50, 60],
      [51, 100, 90],
      [101, 150, 120],
      [151, 200, 180],
    ]);
    for (const t of TIERS) {
      expect(tierOf(t.first)).toBe(t);
      expect(tierOf(t.last)).toBe(t);
    }
    expect(tierName('extreme')).toBe('Extremely Hard');
    for (const level of [0, 201, 1.5]) expect(() => tierOf(level)).toThrow(RangeError);
  });
});
