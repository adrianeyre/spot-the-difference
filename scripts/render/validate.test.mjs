import { describe, expect, it } from 'vitest';
import {
  boundsOf,
  convexHull,
  dataUriBytes,
  exportedArea,
  gameHitShape,
  hitOutline,
  LIMITS,
  minHitUnits,
  polygonsOverlap,
  validateImages,
  validateMeasurements,
  validateStoredLevel,
} from './validate.mjs';
import * as C from '../../scenegen/constants.ts';
import { hitTest } from '../../src/game/hitTest.ts';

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
const level = (
  diffs,
  stray = { original: 0, altered: 0 },
  strayPixels = { original: 0, altered: 0 },
) => ({ stray, strayPixels, builtDifferently: [], differences: diffs });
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

  it('fails visible changes no difference explains, only on the full render (V6)', () => {
    const m = level([diff(1, 'add', view(square(100, 100, 100)))], undefined, {
      original: 0,
      altered: LIMITS.maxStrayPixels + 1,
    });
    expect(validateMeasurements(desc, m, 'measure')).toEqual([]);
    expect(validateMeasurements(desc, m, 'full')).toEqual([
      `altered view: ${LIMITS.maxStrayPixels + 1} pixels visibly change that no difference explains (V6)`,
    ]);
    m.strayPixels.altered = LIMITS.maxStrayPixels;
    expect(validateMeasurements(desc, m, 'full')).toEqual([]);
  });

  it('fails an object built differently in the two scenes that no difference declares', () => {
    const m = level([diff(1, 'add', view(square(100, 100, 100)))]);
    m.builtDifferently = ['4', '7-hat'];
    expect(validateMeasurements(desc, m, 'measure')).toEqual([
      'built differently in the two scenes, though no difference declares it: 4, 7-hat (V6)',
    ]);
    delete m.builtDifferently;
    expect(validateMeasurements(desc, m, 'measure')).toEqual([
      'the scenes were not compared object by object',
    ]);
  });

  it('fails a full render that did not measure stray pixels', () => {
    const m = level([diff(1, 'add', view(square(100, 100, 100)))]);
    delete m.strayPixels;
    expect(validateMeasurements(desc, m, 'full').join()).toMatch(/unmeasured pixels visibly/);
  });

  it('fails hit areas that only overlap once grown to 24 CSS px on the smallest board (L8, L10)', () => {
    // Two specks 50 units apart: their hit outlines (16 units round each) are apart, but on the
    // smallest board the game grows each to 60 units.
    const speck = (x) => view(square(x, 300, 2), { bounds: { x, y: 300, w: 2, h: 2 } });
    const m = level([diff(1, 'add', speck(100)), diff(2, 'add', speck(150))]);
    expect(validateMeasurements({ ramp: { minDifferenceFraction: 0 } }, m, 'measure')).toEqual([
      'original view: hit areas of differences 1 and 2 overlap (L10)',
      'altered view: hit areas of differences 1 and 2 overlap (L10)',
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
    const tiny = gameHitShape(exportedArea(view(square(400, 300, 2))));
    const b = boundsOf(tiny);
    expect(minHitUnits()).toBeCloseTo((24 * 800) / 320);
    expect(b.w).toBeGreaterThanOrEqual(minHitUnits());
    expect(b.h).toBeGreaterThanOrEqual(minHitUnits());
  });

  it('holds every point the game counts as a hit, at the smallest board (src/game/hitTest)', () => {
    // A small difference at the image's edge: the hit rectangle is clipped, so its centre is
    // not the outline's.
    const areas = [square(0, 100, 6), square(300, 300, 120)].map((o) => exportedArea(view(o)));
    const differences = areas.map((a, i) => ({
      id: i + 1,
      objectId: i + 1,
      type: 'swapped',
      ...a,
    }));
    const inHull = (poly, x, y) => {
      const b = boundsOf(poly);
      if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) return false;
      return !polygonsOverlap(poly, square(x - 1e-3, y - 1e-3, 2e-3)) ? false : true;
    };
    for (let x = 0; x <= 800; x += 4) {
      for (let y = 0; y <= 600; y += 4) {
        const hit = hitTest(differences, new Set(), { x, y }, LIMITS.minBoardWidthPx);
        if (hit.kind !== 'find') continue;
        expect(inHull(gameHitShape(areas[hit.id - 1]), x, y), `${x},${y}`).toBe(true);
      }
    }
  });

  it('detects polygon overlap, and treats touching as apart', () => {
    expect(polygonsOverlap(square(0, 0, 10), square(5, 5, 10))).toBe(true);
    expect(polygonsOverlap(square(0, 0, 10), square(10, 0, 10))).toBe(false);
    expect(convexHull([...square(0, 0, 10), [5, 5]])).toHaveLength(4);
  });
});

describe('stored levels (as the site ships them)', () => {
  const ph = `data:image/webp;base64,${Buffer.alloc(300).toString('base64')}`;
  const image = { width: 1600, height: 1200, bytes: 200_000 };
  const files = {
    'original.avif': image,
    'original.webp': image,
    'altered.avif': image,
    'altered.webp': image,
  };
  const stored = (diffs) => ({
    id: 'classic-001',
    width: 1600,
    height: 1200,
    images: {
      original: { avif: '1-original.avif', webp: '1-original.webp', placeholder: ph },
      altered: { avif: '1-altered.avif', webp: '1-altered.webp', placeholder: ph },
    },
    differences: diffs.map(([id, o, a = o]) => ({
      id,
      kind: 'add',
      ...exportedArea(view(o)),
      altered: exportedArea(view(a)),
    })),
  });

  it('measures a data URI', () => {
    expect(dataUriBytes(ph)).toBe(300);
    expect(dataUriBytes('data:image/webp;base64,QUI=')).toBe(2);
  });

  it('passes a valid level', () => {
    const lvl = stored([
      [1, square(100, 100, 100)],
      [2, square(500, 300, 100)],
    ]);
    expect(validateStoredLevel(lvl, files, 0.1)).toEqual([]);
  });

  it('fails missing or oversized images and placeholders (LI2)', () => {
    const lvl = stored([[1, square(100, 100, 100)]]);
    lvl.images.altered.placeholder = `data:image/webp;base64,${Buffer.alloc(30_000).toString('base64')}`;
    const rest = { ...files };
    delete rest['altered.webp'];
    const problems = validateStoredLevel(
      lvl,
      { ...rest, 'original.avif': { ...image, bytes: 300_000 } },
      0.1,
    );
    expect(problems).toEqual([
      'classic-001: no altered.webp image',
      expect.stringMatching(/original\.avif: 300000 bytes/),
      expect.stringMatching(/altered\.placeholder: 30000 bytes/),
    ]);
  });

  it('fails a difference under 70% visible, too small, or with overlapping hit areas', () => {
    const lvl = stored([
      [1, square(100, 100, 100)],
      [2, square(205, 100, 100)],
      [3, square(500, 400, 30)],
    ]);
    lvl.differences[0].altered.visible = 0.5;
    const problems = validateStoredLevel(lvl, files, 0.1).join('\n');
    expect(problems).toMatch(/difference 1 \(add\), altered view: only 50% visible/);
    expect(problems).toMatch(/difference 3 \(add\), original view: 30 units, below the minimum 80/);
    expect(problems).toMatch(/original view: hit areas of differences 1 and 2 overlap/);
  });
});
