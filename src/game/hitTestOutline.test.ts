import { describe, expect, it } from 'vitest';
import { hitTest, inOutline } from './hitTest';
import type { Difference } from '../generator/types';

// A rendered difference (PRD 0003 LI3): a diagonal sliver whose outline is much smaller than
// its bounding box, at different places in the two views.
const sliver: Difference = {
  id: 1,
  type: 'swapped',
  objectId: 1,
  bounds: { x: 100, y: 100, w: 200, h: 200 },
  hitArea: { x: 100, y: 100, w: 200, h: 200 },
  outline: [
    [100, 100],
    [120, 100],
    [300, 280],
    [300, 300],
    [280, 300],
    [100, 120],
  ],
  altered: {
    bounds: { x: 500, y: 300, w: 60, h: 60 },
    hitArea: { x: 500, y: 300, w: 60, h: 60 },
    outline: [
      [500, 300],
      [560, 300],
      [560, 360],
      [500, 360],
    ],
  },
};

describe('rendered hit outlines (PRD 0003 LI3)', () => {
  it('tests points against the convex outline', () => {
    expect(inOutline(sliver.outline!, 200, 200)).toBe(true);
    expect(inOutline(sliver.outline!, 280, 120)).toBe(false);
  });

  it('a click inside the outline finds the difference', () => {
    expect(hitTest([sliver], new Set(), { x: 150, y: 150 }, 800, 'original')).toEqual({
      kind: 'find',
      id: 1,
    });
  });

  it('a click in the bounding box but outside the outline is a miss', () => {
    expect(hitTest([sliver], new Set(), { x: 280, y: 120 }, 800, 'original').kind).toBe('miss');
  });

  it('uses each view’s own outline', () => {
    expect(hitTest([sliver], new Set(), { x: 530, y: 330 }, 800, 'altered').kind).toBe('find');
    expect(hitTest([sliver], new Set(), { x: 530, y: 330 }, 800, 'original').kind).toBe('miss');
  });

  it('keeps the 24 CSS px minimum round a small outline’s centre on a small board', () => {
    const tiny: Difference = {
      ...sliver,
      altered: undefined,
      hitArea: { x: 400, y: 300, w: 4, h: 4 },
      outline: [
        [400, 300],
        [404, 300],
        [404, 304],
        [400, 304],
      ],
    };
    // At 320 px wide, 24 CSS px is 60 viewBox units: 28 units from the centre still counts.
    expect(hitTest([tiny], new Set(), { x: 430, y: 302 }, 320, 'original').kind).toBe('find');
    expect(hitTest([tiny], new Set(), { x: 440, y: 302 }, 320, 'original').kind).toBe('miss');
  });
});
