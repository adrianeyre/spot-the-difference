import { describe, expect, it } from 'vitest';
import { generateLevel, levelSeed } from './level';
import { levelParams, themeOf, tierOf, tierProgressOf } from './difficulty';
import {
  LARGE_LUMINANCE_DELTA,
  LEVEL_COUNT,
  MAX_VIEW_YAW,
  MIN_LUMINANCE_DELTA,
  PERSPECTIVE_EASE,
  PERSPECTIVE_PAR_FACTOR,
  TIERS,
  VIEW_HEIGHT,
  VIEW_SHIFT,
  VIEW_WIDTH,
} from './constants';
import { guardArea, MIN_VISIBLE } from './differences';
import { effectiveHitArea, objectBounds, rectsOverlap } from './geometry';
import { luminanceDelta } from './color';
import { THEMES } from './themes';
import { DIFFERENCE_TYPES, type Level, type Rect, type SceneObject } from './types';
import { cameraFor, placeObject, visibilityInView } from './view';

const levels = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);
const all = levels.map((n) => generateLevel('perspective', n));

const inFrame = (r: Rect) =>
  r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= VIEW_WIDTH + 0.01 && r.y + r.h <= VIEW_HEIGHT + 0.01;

describe('Perspective levels and tiers (PRD 0002 M2, V5, PS2)', () => {
  it('has 200 levels in the same four tiers and five themes as Classic', () => {
    expect(all).toHaveLength(200);
    for (const l of all) {
      expect(l.mode).toBe('perspective');
      expect(l.tier).toBe(tierOf(l.level).id);
      expect(l.theme).toBe(themeOf(l.level));
    }
    expect(() => generateLevel('perspective', 0)).toThrow();
    expect(() => generateLevel('perspective', 201)).toThrow();
  });

  it('is seeded in its own namespace, so level N differs from Classic level N (V5)', () => {
    expect(levelSeed('perspective', 12)).toBe('spot-the-difference/perspective/level/12');
    expect(levelSeed('perspective', 12, 3)).toBe('spot-the-difference/perspective/level/12/3');
    expect(levelSeed('classic', 12)).toBe('spot-the-difference/level/12');
    for (const l of all) {
      expect(l.fingerprint).not.toBe(generateLevel(l.level).fingerprint);
      expect(l.fingerprint).toMatch(/^[0-9a-f]{14}$/);
    }
    expect(new Set(all.map((l) => l.fingerprint)).size).toBe(200);
    // Deterministic: the same level again is the same level.
    expect(generateLevel('perspective', 77)).toBe(generateLevel('perspective', 77));
  });

  it('has 1.5× the Classic par time for the tier (PS2)', () => {
    expect(PERSPECTIVE_PAR_FACTOR).toBe(1.5);
    expect(TIERS.map((t) => levelParams(t.first, 'perspective').parTimeSeconds)).toEqual([
      90, 135, 180, 270,
    ]);
    for (const l of all) expect(l.parTimeSeconds).toBe(tierOf(l.level).parTimeSeconds * 1.5);
  });
});

describe('Perspective difficulty (PRD 0002 V3, V4)', () => {
  it('follows the Classic curve, slightly easier on all four dimensions (V4)', () => {
    for (const k of Object.values(PERSPECTIVE_EASE)) {
      expect(k).toBeGreaterThanOrEqual(0.6);
      expect(k).toBeLessThan(1);
    }
    const subtleShare = (w: Record<string, number>) => {
      const total = DIFFERENCE_TYPES.reduce((s, t) => s + w[t]!, 0);
      return (w['colour-small']! + w.detail! + w.rotation!) / total;
    };
    for (const n of levels) {
      const c = levelParams(n);
      const p = levelParams(n, 'perspective');
      expect(p.differences).toBeLessThanOrEqual(c.differences);
      expect(p.minDifferenceFraction).toBeGreaterThanOrEqual(c.minDifferenceFraction);
      expect(p.objects).toBeLessThanOrEqual(c.objects);
      expect(p.zoom).toBeGreaterThanOrEqual(c.zoom);
      expect(subtleShare(p.typeWeights)).toBeLessThanOrEqual(subtleShare(c.typeWeights) + 1e-9);
      expect(p.progress).toBeLessThanOrEqual(c.progress);
    }
    // Still a curve: it never gets easier from one level to the next.
    for (let n = 2; n <= LEVEL_COUNT; n++) {
      const a = levelParams(n - 1, 'perspective');
      const b = levelParams(n, 'perspective');
      expect(b.differences).toBeGreaterThanOrEqual(a.differences);
      expect(b.objects).toBeGreaterThanOrEqual(a.objects);
      expect(b.minDifferenceFraction).toBeLessThanOrEqual(a.minDifferenceFraction);
    }
    expect(levelParams(1, 'perspective').differences).toBe(3);
    expect(levelParams(200, 'perspective').differences).toBeGreaterThan(6);
  });

  it('ramps the view shift through each tier, capped at about 45° (V3)', () => {
    for (const l of all) {
      const shift = VIEW_SHIFT[l.tier];
      const u = tierProgressOf(l.level);
      const yaw = Math.abs(l.view!.yaw);
      expect(yaw).toBeCloseTo(shift.yaw.from + (shift.yaw.to - shift.yaw.from) * u, 1);
      expect(yaw).toBeLessThanOrEqual(MAX_VIEW_YAW);
      expect(Math.abs(l.view!.height - 1)).toBeCloseTo(
        shift.height.from + (shift.height.to - shift.height.from) * u,
        2,
      );
      expect(Math.abs(l.view!.zoom - 1)).toBeCloseTo(
        shift.zoom.from + (shift.zoom.to - shift.zoom.from) * u,
        2,
      );
    }
    const meanYaw = (tier: string) => {
      const ls = all.filter((l) => l.tier === tier);
      return ls.reduce((s, l) => s + Math.abs(l.view!.yaw), 0) / ls.length;
    };
    expect(meanYaw('easy')).toBeCloseTo(10, -1);
    expect(meanYaw('medium')).toBeCloseTo(20, -1);
    expect(meanYaw('hard')).toBeCloseTo(30, -1);
    expect(meanYaw('extreme')).toBeCloseTo(40, -1);
    // Height changes from Hard, zoom changes in Extremely Hard only.
    for (const l of all) {
      expect(l.view!.height !== 1).toBe(l.tier === 'hard' || l.tier === 'extreme');
      expect(l.view!.zoom !== 1).toBe(l.tier === 'extreme');
    }
  });
});

/** An object's bounds in a level's Altered view, or null if it is behind the camera there. */
function alteredBounds(level: Level, o: SceneObject): Rect | null {
  const kind = THEMES[level.theme].kinds.find((k) => k.id === o.kind)!;
  const p = placeObject(cameraFor(level.theme, level.view!), o, kind);
  return p ? objectBounds(p) : null;
}

describe('Perspective invariants on all 200 levels, in both views (PRD 0002 V6, V7)', () => {
  it.each(all.map((l) => [l.level, l] as const))('level %i', (_n, level) => {
    const p = levelParams(level.level, 'perspective');
    expect(level.differences).toHaveLength(p.differences);
    expect(level.original.objects).toHaveLength(p.objects);
    const minUnits = p.minDifferenceFraction * VIEW_WIDTH;
    const originalById = new Map(level.original.objects.map((o) => [o.id, o]));
    const alteredById = new Map(level.altered.objects.map((o) => [o.id, o]));
    const visibleOriginal = visibilityInView(level.original, null);
    const visibleAltered = visibilityInView(level.altered, level.view);

    for (const d of level.differences) {
      const before = originalById.get(d.objectId);
      const after = alteredById.get(d.objectId);
      expect(JSON.stringify(before)).not.toBe(JSON.stringify(after));
      expect(d.altered).toBeDefined();

      // V6: the changed object is at least 70% visible, and not cropped, in both views.
      for (const o of [before, after].filter((x): x is SceneObject => !!x)) {
        expect(inFrame(objectBounds(o))).toBe(true);
        const b = alteredBounds(level, o);
        expect(b).not.toBeNull();
        expect(inFrame(b!)).toBe(true);
      }
      if (before) expect(visibleOriginal.get(before.id)).toBeGreaterThanOrEqual(MIN_VISIBLE);
      else {
        // Added: where it stands must be clear in the Original view too.
        const withIt = { ...level.original, objects: [...level.original.objects, after!] };
        expect(visibilityInView(withIt, null).get(after!.id)).toBeGreaterThanOrEqual(MIN_VISIBLE);
      }
      if (after) expect(visibleAltered.get(after.id)).toBeGreaterThanOrEqual(MIN_VISIBLE);
      else {
        // Removed: where it stood must be clear in the Altered view too.
        const withIt = { ...level.altered, objects: [...level.altered.objects, before!] };
        expect(visibilityInView(withIt, level.view).get(before!.id)).toBeGreaterThanOrEqual(
          MIN_VISIBLE,
        );
      }

      // V7: minimum size, and a hit area that holds the bounds inside the frame, in each view.
      for (const view of [{ bounds: d.bounds, hitArea: d.hitArea }, d.altered!]) {
        expect(view.bounds.w).toBeGreaterThanOrEqual(minUnits);
        expect(view.bounds.h).toBeGreaterThanOrEqual(minUnits);
        expect(view.hitArea.x).toBeLessThanOrEqual(view.bounds.x);
        expect(view.hitArea.y).toBeLessThanOrEqual(view.bounds.y);
        expect(view.hitArea.x + view.hitArea.w).toBeGreaterThanOrEqual(
          view.bounds.x + view.bounds.w - 0.01,
        );
        expect(view.hitArea.y + view.hitArea.h).toBeGreaterThanOrEqual(
          view.bounds.y + view.bounds.h - 0.01,
        );
        expect(inFrame(view.hitArea)).toBe(true);
        // Never smaller than 24 CSS px, even on the narrowest board (L8, B9).
        const area = effectiveHitArea(view.hitArea, 320);
        expect((area.w * 320) / VIEW_WIDTH).toBeGreaterThanOrEqual(24 - 1e-9);
        expect((area.h * 320) / VIEW_WIDTH).toBeGreaterThanOrEqual(24 - 1e-9);
      }
      // L7: colour changes change luminance (the view never changes colour).
      if (d.type === 'colour-large')
        expect(luminanceDelta(before!.color, after!.color)).toBeGreaterThanOrEqual(
          LARGE_LUMINANCE_DELTA,
        );
      if (d.type === 'colour-small')
        expect(luminanceDelta(before!.color, after!.color)).toBeGreaterThanOrEqual(
          MIN_LUMINANCE_DELTA,
        );
    }

    // V7 (L10): hit areas never overlap within a view, grown to 24 CSS px on the narrowest board.
    for (const areas of [
      level.differences.map((d) => guardArea(d.hitArea)),
      level.differences.map((d) => guardArea(d.altered!.hitArea)),
    ]) {
      for (let i = 0; i < areas.length; i++)
        for (let j = i + 1; j < areas.length; j++)
          expect(rectsOverlap(areas[i]!, areas[j]!)).toBe(false);
    }

    // A difference is a change to the scene, never to the view: nothing else changed (V6).
    const touched = new Set(level.differences.map((d) => d.objectId));
    for (const o of level.original.objects)
      if (!touched.has(o.id)) expect(alteredById.get(o.id)).toEqual(o);
    for (const o of level.altered.objects)
      if (!touched.has(o.id)) expect(originalById.get(o.id)).toEqual(o);
  });

  it('only stores fixed-precision numbers', () => {
    for (const l of all) {
      const numbers =
        JSON.stringify([l.original, l.altered, l.differences]).match(/-?\d+\.\d+/g) ?? [];
      for (const n of numbers) expect(n.split('.')[1]!.length).toBeLessThanOrEqual(2);
    }
  });
});
