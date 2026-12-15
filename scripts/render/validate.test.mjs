import { describe, expect, it } from 'vitest';
import {
  convexHull,
  effectiveShape,
  hitOutline,
  LIMITS,
  polygonsOverlap,
  validateImages,
  validateMeasurements,
} from './validate.mjs';
import * as C from '../../scenegen/constants.ts';

const square = (x, y, s) => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
];
const view = (outline, extra = {}) => ({
  outline,
  bounds: {
    x: outline[0][0],
    y: outline[0][1],
    w: outline[1][0] - outline[0][0],
    h: outline[2][1] - outline[0][1],
  },
  visible: 0.95,
  luminanceDelta: 0.3,
  pixelArea: 500,
  ...extra,
});
const desc = { ramp: { minDifferenceFraction: 0.1 } }; // 80 units
const level = (diffs, stray = { original: 0, altered: 0 }) => ({ stray, differences: diffs });
const diff = (id, kind, original, altered = original) => ({
  id,
  kind,
  views: { original, altered },
});

describe('render validation (PRD 0003 LI2, LI3, LI6, LI7)', () => {
  it('uses the same limits as the scene generator', () => {
    expect(LIMITS.minVisible).toBe(C.MIN_VISIBLE);
    expect(LIMITS.minLuminanceDelta).toBe(C.MIN_LUMINANCE_DELTA);
    expect(LIMITS.hitMargin).toBe(C.HIT_MARGIN);
    expect(LIMITS.minHitCssPx).toBe(C.MIN_HIT_CSS_PX);
    expect(LIMITS.minBoardWidthPx).toBe(C.MIN_BOARD_WIDTH_PX);
    expect(LIMITS.maxImageBytes).toBe(C.MAX_IMAGE_BYTES);
    expect(LIMITS.maxPlaceholderBytes).toBe(C.MAX_PLACEHOLDER_BYTES);
    expect([LIMITS.imageWidth, LIMITS.imageHeight]).toEqual([C.IMAGE_WIDTH, C.IMAGE_HEIGHT]);
  });

  it('passes a clean level', () => {
    const m = level([
      diff(1, 'add', view(square(100, 100, 100))),
      diff(2, 'colour-large', view(square(500, 300, 100))),
    ]);
    expect(validateMeasurements(desc, m, 'full')).toEqual([]);
  });

  it('fails a difference under 70% visible in either view', () => {
    const m = level([
      diff(1, 'add', view(square(100, 100, 100)), view(square(100, 100, 100), { visible: 0.6 })),
    ]);
    expect(validateMeasurements(desc, m, 'measure')).toEqual([
      expect.stringMatching(/difference 1 \(add\), altered view: only 60% visible/),
    ]);
  });

  it('fails a difference below the tier’s minimum size', () => {
    const m = level([diff(1, 'remove', view(square(100, 100, 40)))]);
    expect(validateMeasurements(desc, m, 'measure').join()).toMatch(/below the minimum 80/);
  });

  it('fails overlapping hit areas within a view', () => {
    const m = level([
      diff(1, 'add', view(square(100, 100, 100))),
      diff(2, 'add', view(square(210, 100, 100))),
    ]);
    expect(validateMeasurements(desc, m, 'measure').join()).toMatch(/1 and 2 overlap/);
  });

  it('fails a colour change under the luminance delta, only on the full render', () => {
    const m = level([
      diff(1, 'colour-small', view(square(100, 100, 100), { luminanceDelta: 0.05 })),
    ]);
    expect(validateMeasurements(desc, m, 'measure')).toEqual([]);
    expect(validateMeasurements(desc, m, 'full').join()).toMatch(/luminance changes by 0.05/);
  });

  it('fails undeclared changes between the views', () => {
    const m = level([diff(1, 'add', view(square(100, 100, 100)))], { original: 0, altered: 37 });
    expect(validateMeasurements(desc, m, 'measure')).toEqual([
      'altered view: 37 pixels change that no difference declares',
    ]);
  });

  it('fails a difference missing from a view', () => {
    const m = level([diff(1, 'move', view(square(100, 100, 100)), { outline: [] })]);
    expect(validateMeasurements(desc, m, 'measure').join()).toMatch(/not in the image/);
  });

  it('checks image sizes and byte limits', () => {
    expect(
      validateImages({
        'original.avif': { width: 1600, height: 1200, bytes: 200_000 },
        'altered.webp': { width: 1600, height: 1200, bytes: 300_000 },
        'altered.placeholder': { bytes: 30_000 },
        'original.webp': { width: 800, height: 600, bytes: 10 },
      }),
    ).toHaveLength(3);
  });
});

describe('hit shapes (LI3, L8)', () => {
  it('grows the outline by the hit margin', () => {
    const grown = hitOutline(square(100, 100, 50));
    const xs = grown.map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThan(100 - 14);
    expect(Math.max(...xs)).toBeGreaterThan(150 + 14);
  });

  it('never smaller than 24 CSS px on the smallest board', () => {
    const tiny = effectiveShape(square(400, 300, 2));
    const xs = tiny.map((p) => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo((24 * 800) / 320);
  });

  it('detects polygon overlap, and treats touching as apart', () => {
    expect(polygonsOverlap(square(0, 0, 10), square(5, 5, 10))).toBe(true);
    expect(polygonsOverlap(square(0, 0, 10), square(10, 0, 10))).toBe(false);
    expect(convexHull([...square(0, 0, 10), [5, 5]])).toHaveLength(4);
  });
});
