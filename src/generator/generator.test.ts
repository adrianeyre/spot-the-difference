import { describe, expect, it } from 'vitest';
import { generateLevel } from './level';
import { levelParams, progressOf, themeOf, tierOf } from './difficulty';
import {
  GENERATOR_VERSION,
  LARGE_LUMINANCE_DELTA,
  LEVEL_COUNT,
  MIN_LUMINANCE_DELTA,
  RAMP,
  THEME_ORDER,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from './constants';
import { guardArea } from './differences';
import { rectsOverlap } from './geometry';
import { luminanceDelta } from './color';
import { createRng } from './prng';
import { DIFFERENCE_TYPES } from './types';

const levels = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const all = levels.map(generateLevel);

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

describe('levels and tiers (L1, L2, S4, L9)', () => {
  it('has exactly 200 levels in four tiers of 50 with per-tier par times', () => {
    expect(all).toHaveLength(200);
    expect(tierOf(1).id).toBe('easy');
    expect(tierOf(50).id).toBe('easy');
    expect(tierOf(51).id).toBe('medium');
    expect(tierOf(100).id).toBe('medium');
    expect(tierOf(101).id).toBe('hard');
    expect(tierOf(150).id).toBe('hard');
    expect(tierOf(151).id).toBe('extreme');
    expect(tierOf(200).id).toBe('extreme');
    expect([1, 51, 101, 151].map((l) => levelParams(l).parTimeSeconds)).toEqual([60, 90, 120, 180]);
    expect(() => generateLevel(0)).toThrow();
    expect(() => generateLevel(201)).toThrow();
  });

  it('rotates deterministically through all five themes', () => {
    expect(levels.slice(0, 10).map(themeOf)).toEqual([...THEME_ORDER, ...THEME_ORDER]);
    for (const l of all) expect(l.theme).toBe(themeOf(l.level));
  });
});

describe('difficulty curve (L4, L5)', () => {
  const params = levels.map(levelParams);

  it('respects the indicative ranges', () => {
    expect(params[0]!.differences).toBe(3);
    expect(params[199]!.differences).toBe(10);
    expect(params[0]!.objects).toBe(24);
    expect(params[199]!.objects).toBe(130);
    expect(params[0]!.minDifferenceFraction).toBeCloseTo(0.12);
    expect(params[199]!.minDifferenceFraction).toBeCloseTo(0.015);
    expect(params[0]!.zoom).toBeGreaterThan(params[199]!.zoom);
  });

  it('ramps smoothly and never gets easier from one level to the next', () => {
    for (let i = 1; i < params.length; i++) {
      const a = params[i - 1]!;
      const b = params[i]!;
      expect(b.differences).toBeGreaterThanOrEqual(a.differences);
      expect(b.differences - a.differences).toBeLessThanOrEqual(1);
      expect(b.objects).toBeGreaterThanOrEqual(a.objects);
      expect(b.objects - a.objects).toBeLessThanOrEqual(2);
      expect(b.minDifferenceFraction).toBeLessThanOrEqual(a.minDifferenceFraction);
      expect(b.zoom).toBeLessThanOrEqual(a.zoom);
      expect(progressOf(b.level)).toBeGreaterThan(progressOf(a.level));
    }
    expect(RAMP.exponent).toBeGreaterThan(0);
  });

  it('introduces difference types progressively, blatant first (L6)', () => {
    const allowedAt = (l: number) =>
      DIFFERENCE_TYPES.filter((t) => levelParams(l).typeWeights[t] > 0);
    expect(allowedAt(1)).toEqual(['removed-added', 'swapped', 'colour-large']);
    expect(allowedAt(200)).toEqual([...DIFFERENCE_TYPES]);
    for (let l = 2; l <= LEVEL_COUNT; l++) {
      expect(allowedAt(l).length).toBeGreaterThanOrEqual(allowedAt(l - 1).length);
    }
    const subtleShare = (l: number) => {
      const w = levelParams(l).typeWeights;
      const total = DIFFERENCE_TYPES.reduce((s, t) => s + w[t], 0);
      return (w['colour-small'] + w.detail + w.rotation) / total;
    };
    expect(subtleShare(200)).toBeGreaterThan(subtleShare(100));
  });

  it('makes early differences big and late differences tiny (L8)', () => {
    const meanSize = (from: number, to: number) => {
      const ds = all.slice(from - 1, to).flatMap((l) => l.differences);
      return ds.reduce((s, d) => s + Math.min(d.bounds.w, d.bounds.h), 0) / ds.length;
    };
    expect(meanSize(1, 10)).toBeGreaterThan(90);
    expect(meanSize(191, 200)).toBeLessThan(40);
    expect(meanSize(1, 10)).toBeGreaterThan(meanSize(191, 200) * 3);
  });

  it('uses every difference type somewhere', () => {
    const used = new Set(all.flatMap((l) => l.differences.map((d) => d.type)));
    expect([...used].sort()).toEqual([...DIFFERENCE_TYPES].sort());
  });
});

describe('generator invariants on all 200 levels (success criterion 1)', () => {
  it.each(all.map((l) => [l.level, l] as const))('level %i', (_n, level) => {
    const p = levelParams(level.level);
    // Difference count in range.
    expect(level.differences).toHaveLength(p.differences);
    // Scene clutter as configured.
    expect(level.original.objects).toHaveLength(p.objects);

    const minUnits = p.minDifferenceFraction * VIEW_WIDTH;
    const originalById = new Map(level.original.objects.map((o) => [o.id, o]));
    const alteredById = new Map(level.altered.objects.map((o) => [o.id, o]));
    for (const d of level.differences) {
      // Minimum on-screen size (L8).
      expect(d.bounds.w).toBeGreaterThanOrEqual(minUnits);
      expect(d.bounds.h).toBeGreaterThanOrEqual(minUnits);
      // Hit area contains the bounds and lies within the image (ADR-0001).
      expect(d.hitArea.x).toBeLessThanOrEqual(d.bounds.x);
      expect(d.hitArea.y).toBeLessThanOrEqual(d.bounds.y);
      expect(d.hitArea.x + d.hitArea.w).toBeGreaterThanOrEqual(
        Math.min(VIEW_WIDTH, d.bounds.x + d.bounds.w),
      );
      expect(d.hitArea.y + d.hitArea.h).toBeGreaterThanOrEqual(
        Math.min(VIEW_HEIGHT, d.bounds.y + d.bounds.h),
      );
      expect(d.hitArea.x).toBeGreaterThanOrEqual(0);
      expect(d.hitArea.y).toBeGreaterThanOrEqual(0);
      expect(d.hitArea.x + d.hitArea.w).toBeLessThanOrEqual(VIEW_WIDTH);
      expect(d.hitArea.y + d.hitArea.h).toBeLessThanOrEqual(VIEW_HEIGHT);

      const before = originalById.get(d.objectId);
      const after = alteredById.get(d.objectId);
      // The difference really is a difference.
      expect(JSON.stringify(before)).not.toBe(JSON.stringify(after));
      // Colour changes are detectable without hue (L7).
      if (d.type === 'colour-large') {
        expect(luminanceDelta(before!.color, after!.color)).toBeGreaterThanOrEqual(
          LARGE_LUMINANCE_DELTA,
        );
      }
      if (d.type === 'colour-small') {
        expect(luminanceDelta(before!.color, after!.color)).toBeGreaterThanOrEqual(
          MIN_LUMINANCE_DELTA,
        );
      }
    }

    // No two hit areas overlap, even grown to 24 CSS px on the narrowest board (L10).
    const guards = level.differences.map((d) => guardArea(d.hitArea));
    for (let i = 0; i < guards.length; i++) {
      for (let j = i + 1; j < guards.length; j++)
        expect(rectsOverlap(guards[i]!, guards[j]!)).toBe(false);
    }

    // Nothing changed outside the differences ("no accidental differences", ADR-0001).
    const touched = new Set(level.differences.map((d) => d.objectId));
    for (const o of level.original.objects) {
      if (!touched.has(o.id)) expect(alteredById.get(o.id)).toEqual(o);
    }
    for (const o of level.altered.objects) {
      if (!touched.has(o.id)) expect(originalById.get(o.id)).toEqual(o);
    }
  });

  it('only stores fixed-precision numbers', () => {
    for (const l of all) {
      const numbers =
        JSON.stringify([l.original, l.altered, l.differences]).match(/-?\d+\.\d+/g) ?? [];
      for (const n of numbers) expect(n.split('.')[1]!.length).toBeLessThanOrEqual(2);
    }
  });
});

describe('determinism and versioning (N5, ADR-0003)', () => {
  it('exports a generator version and a per-level fingerprint', () => {
    expect(GENERATOR_VERSION).toBeGreaterThanOrEqual(1);
    for (const l of all) {
      expect(l.generatorVersion).toBe(GENERATOR_VERSION);
      expect(l.fingerprint).toMatch(/^[0-9a-f]{14}$/);
    }
    expect(new Set(all.map((l) => l.fingerprint)).size).toBe(200);
  });
});
