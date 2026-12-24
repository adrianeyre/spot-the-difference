import { describe, expect, it } from 'vitest';
import { hitTest, toViewBox } from './hitTest';
import { effectiveHitArea } from '../levels/geometry';
import { MIN_HIT_CSS_PX, VIEW_WIDTH } from '../levels/constants';
import type { Difference, Rect } from '../levels/types';
import exported from '../../e2e/fixtures/exported/classic-001.json';

/** Bounds plus a margin on every side, as a level's exported hit areas have. */
const hitAreaFor = ({ x, y, w, h }: Rect): Rect => ({ x: x - 16, y: y - 16, w: w + 32, h: h + 32 });

const diff = (id: number, x: number, y: number, w: number, h: number): Difference => {
  const bounds = { x, y, w, h };
  return { id, bounds, hitArea: hitAreaFor(bounds) };
};

describe('toViewBox (B4)', () => {
  it('maps the same relative point on either panel to the same coordinates', () => {
    const left = { left: 0, top: 100, width: 400, height: 300 };
    const right = { left: 420, top: 100, width: 400, height: 300 };
    expect(toViewBox(100, 175, left)).toEqual(toViewBox(520, 175, right));
    expect(toViewBox(100, 175, left)).toEqual({ x: 200, y: 150 });
  });

  it('is independent of rendered size', () => {
    expect(toViewBox(50, 50, { left: 0, top: 0, width: 200, height: 150 })).toEqual(
      toViewBox(400, 400, { left: 0, top: 0, width: 1600, height: 1200 }),
    );
  });
});

describe('hit area (B9)', () => {
  it.each([320, 480, 800, 1280, 1920])(
    'is never smaller than 24 CSS px at %ipx rendered width',
    (px) => {
      const tiny = { x: 400, y: 300, w: 2, h: 2 };
      const area = effectiveHitArea(tiny, px);
      const scale = px / VIEW_WIDTH;
      expect(area.w * scale).toBeGreaterThanOrEqual(MIN_HIT_CSS_PX - 1e-9);
      expect(area.h * scale).toBeGreaterThanOrEqual(MIN_HIT_CSS_PX - 1e-9);
      // Stays centred on the difference.
      expect(area.x + area.w / 2).toBeCloseTo(401);
    },
  );

  it('does not grow areas that are already large enough', () => {
    const area = { x: 100, y: 100, w: 200, h: 200 };
    expect(effectiveHitArea(area, 1600)).toEqual(area);
  });
});

describe('hitTest (B5, B7, B8)', () => {
  const diffs = [diff(0, 100, 100, 60, 60), diff(1, 500, 300, 60, 60)];

  it('reports a find inside a not-yet-found difference, including its margin', () => {
    expect(hitTest(diffs, new Set(), { x: 130, y: 130 }, 800)).toEqual({ kind: 'find', id: 0 });
    expect(hitTest(diffs, new Set(), { x: 90, y: 90 }, 800)).toEqual({ kind: 'find', id: 0 });
  });

  it('reports a miss outside every hit area', () => {
    expect(hitTest(diffs, new Set(), { x: 700, y: 50 }, 800)).toEqual({ kind: 'miss' });
  });

  it('ignores clicks on an already-found difference', () => {
    expect(hitTest(diffs, new Set([0]), { x: 130, y: 130 }, 800)).toEqual({
      kind: 'already',
      id: 0,
    });
  });

  it('finds every difference of a rendered level at a phone-sized board', () => {
    const differences = exported.differences as unknown as Difference[];
    for (const d of differences) {
      const c = { x: d.bounds.x + d.bounds.w / 2, y: d.bounds.y + d.bounds.h / 2 };
      expect(hitTest(differences, new Set(), c, 340)).toEqual({ kind: 'find', id: d.id });
    }
  });
});
