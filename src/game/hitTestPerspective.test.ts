import { describe, expect, it } from 'vitest';
import { areaIn, hitTest } from './hitTest';
import { hitAreaFor } from '../generator/geometry';
import type { Difference, Rect } from '../generator/types';
import { generateLevel } from '../generator/level';

const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** A difference whose place in the Altered view is not where it is in the Original. */
const diff = (id: number, original: Rect, altered: Rect): Difference => ({
  id,
  type: 'swapped',
  objectId: id,
  bounds: original,
  hitArea: hitAreaFor(original),
  altered: { bounds: altered, hitArea: hitAreaFor(altered) },
});

describe('per-view hit testing in Perspective mode (PRD 0002 PB1, PB3)', () => {
  const a = diff(0, { x: 100, y: 300, w: 80, h: 80 }, { x: 420, y: 280, w: 90, h: 90 });
  const b = diff(1, { x: 600, y: 100, w: 60, h: 60 }, { x: 150, y: 120, w: 60, h: 60 });
  const diffs = [a, b];

  it('tests a click on each image against that image’s own hit areas', () => {
    const none = new Set<number>();
    expect(hitTest(diffs, none, centre(a.bounds), 800, 'original')).toEqual({
      kind: 'find',
      id: 0,
    });
    expect(hitTest(diffs, none, centre(a.altered!.bounds), 800, 'altered')).toEqual({
      kind: 'find',
      id: 0,
    });
    expect(hitTest(diffs, none, centre(b.altered!.bounds), 800, 'altered')).toEqual({
      kind: 'find',
      id: 1,
    });
  });

  it('counts a click at a difference’s place in the other view as a miss', () => {
    const none = new Set<number>();
    expect(hitTest(diffs, none, centre(a.altered!.bounds), 800, 'original')).toEqual({
      kind: 'miss',
    });
    expect(hitTest(diffs, none, centre(a.bounds), 800, 'altered')).toEqual({ kind: 'miss' });
  });

  it('ignores a click inside an already-found difference in the clicked image (PB3)', () => {
    const found = new Set([0]);
    expect(hitTest(diffs, found, centre(a.bounds), 800, 'original')).toEqual({
      kind: 'already',
      id: 0,
    });
    expect(hitTest(diffs, found, centre(a.altered!.bounds), 800, 'altered')).toEqual({
      kind: 'already',
      id: 0,
    });
  });

  it('gives each image its own bounds for circles and hint rings', () => {
    expect(areaIn(a, 'original').bounds).toBe(a.bounds);
    expect(areaIn(a, 'altered').bounds).toBe(a.altered!.bounds);
  });

  it('keeps the shared-coordinate rule for Classic levels (B4)', () => {
    const level = generateLevel(1);
    const d = level.differences[0]!;
    expect(d.altered).toBeUndefined();
    expect(areaIn(d, 'altered')).toBe(d);
    const p = centre(d.bounds);
    expect(hitTest(level.differences, new Set(), p, 800, 'original')).toEqual(
      hitTest(level.differences, new Set(), p, 800, 'altered'),
    );
  });

  it('finds every difference of a real Perspective level in either image', () => {
    const level = generateLevel('perspective', 120);
    for (const d of level.differences) {
      for (const panel of ['original', 'altered'] as const) {
        const p = centre(areaIn(d, panel).bounds);
        expect(hitTest(level.differences, new Set(), p, 320, panel)).toEqual({
          kind: 'find',
          id: d.id,
        });
      }
    }
  });
});
