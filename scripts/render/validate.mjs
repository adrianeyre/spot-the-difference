/**
 * Render validation (PRD 0003 LI2, LI3, LI6, LI7; PRD 0002 V6, V7; PRD 0001 L8, L10): checks a
 * level's measurements, taken from its renders by render/blender/render_level.py, against the
 * game's invariants, and checks a stored level (its JSON and images) the same way before the
 * site ships it. Pure functions, so they are unit-tested (validate.test.mjs).
 */

export const LIMITS = {
  /** Every difference at least this visible in both views (LI6, V6). */
  minVisible: 0.7,
  /** Colour and material differences change relative luminance by at least this (L7, LI7). */
  minLuminanceDelta: 0.08,
  /** Margin round a difference's outline that still counts as a find, viewBox units (B9). */
  hitMargin: 16,
  /** Hit areas are never smaller than this at the smallest board (L8, B9). */
  minHitCssPx: 24,
  minBoardWidthPx: 320,
  /** Pixels a shadow, reflection or light difference must visibly change, at least. */
  minChangedPixels: 120,
  /**
   * Pixels that may visibly change between the scenes, seen from one camera, with no declared
   * difference to explain them (V6): fewer than a difference needs to be seen at all.
   */
  maxStrayPixels: 119,
  imageWidth: 1600,
  imageHeight: 1200,
  maxImageBytes: 250 * 1024,
  maxPlaceholderBytes: 20 * 1024,
};

const VIEW_W = 800;
const VIEW_H = 600;
const KINDS_WITH_LUMINANCE = new Set(['colour-large', 'colour-small', 'material', 'light']);
/** Kinds judged by how many pixels visibly change (a new pattern keeps the mean luminance). */
const PIXEL_KINDS = new Set(['shadow', 'reflection', 'light', 'texture']);

/** Convex hull (monotone chain) of [x, y] points. */
export function convexHull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of pts.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * The exported hit outline: the rendered outline grown by the hit margin (an octagon swept
 * round it), clipped to the image and rounded (LI3).
 */
export function hitOutline(outline, margin = LIMITS.hitMargin) {
  const pts = [];
  for (const [x, y] of outline) {
    for (let k = 0; k < 8; k++) {
      const a = (Math.PI / 4) * k + Math.PI / 8;
      pts.push([
        Math.min(VIEW_W, Math.max(0, x + Math.cos(a) * margin)),
        Math.min(VIEW_H, Math.max(0, y + Math.sin(a) * margin)),
      ]);
    }
  }
  return convexHull(pts).map(([x, y]) => [round1(x), round1(y)]);
}

export function boundsOf(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const clipRect = (r) => {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  return { x, y, w: Math.min(VIEW_W, r.x + r.w) - x, h: Math.min(VIEW_H, r.y + r.h) - y };
};

/**
 * The game's view of one difference in one image, as the level JSON exports it (LI3): its
 * rendered bounds, the hit rectangle round them, the hit outline and how visible it is.
 */
export function exportedArea(v) {
  const b = v.bounds;
  const m = LIMITS.hitMargin;
  return {
    bounds: b,
    hitArea: clipRect({ x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }),
    outline: hitOutline(v.outline),
    // How much of the difference shows in this image, from the object-ID pass (LI6).
    visible: v.visible,
  };
}

/** The minimum hit size on a board this wide, in viewBox units (L8, B9). */
export const minHitUnits = (boardWidthPx = LIMITS.minBoardWidthPx) =>
  (LIMITS.minHitCssPx * VIEW_W) / boardWidthPx;

/**
 * The hit shape the game uses on the smallest board (src/game/hitTest.ts): the exported outline,
 * plus the minimum-size square about the hit rectangle's centre (B9). Returned as the convex
 * hull of the two, which holds every point the game counts as a hit.
 */
export function gameHitShape(area, boardWidthPx = LIMITS.minBoardWidthPx) {
  const half = minHitUnits(boardWidthPx) / 2;
  const { x, y, w, h } = area.hitArea;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return convexHull([
    ...area.outline,
    [cx - half, cy - half],
    [cx + half, cy - half],
    [cx + half, cy + half],
    [cx - half, cy + half],
  ]);
}

/**
 * Problems with the game's hit areas in one view (L8, L10, LI3): each at least the minimum hit
 * size on the smallest board, and no two overlapping. `areas` are [{ id, area }].
 */
function hitAreaProblems(view, areas) {
  const problems = [];
  const min = minHitUnits();
  const shapes = areas.map(({ id, area }) => ({ id, shape: gameHitShape(area) }));
  for (const { id, shape } of shapes) {
    const b = boundsOf(shape);
    if (b.w + 1e-6 < min || b.h + 1e-6 < min) {
      problems.push(
        `difference ${id}, ${view} view: hit area ${b.w.toFixed(1)}×${b.h.toFixed(1)} units, under ${LIMITS.minHitCssPx} CSS px on a ${LIMITS.minBoardWidthPx} px board (L8)`,
      );
    }
  }
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      if (polygonsOverlap(shapes[i].shape, shapes[j].shape)) {
        problems.push(
          `${view} view: hit areas of differences ${shapes[i].id} and ${shapes[j].id} overlap (L10)`,
        );
      }
    }
  }
  return problems;
}

/** Whether two convex polygons overlap (separating axis test; touching is not overlapping). */
export function polygonsOverlap(a, b) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const nx = y2 - y1;
      const ny = x1 - x2;
      let minA = Infinity;
      let maxA = -Infinity;
      for (const [x, y] of a) {
        const d = x * nx + y * ny;
        minA = Math.min(minA, d);
        maxA = Math.max(maxA, d);
      }
      let minB = Infinity;
      let maxB = -Infinity;
      for (const [x, y] of b) {
        const d = x * nx + y * ny;
        minB = Math.min(minB, d);
        maxB = Math.max(maxB, d);
      }
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

/**
 * Checks a level's measurements. `stage` 'measure' checks only what the object-ID pass gives
 * (visibility, size, overlaps, stray changes); 'full' adds luminance and pixel changes.
 * Returns a list of problems (empty = valid).
 */
export function validateMeasurements(desc, measure, stage = measure.stage) {
  const problems = [];
  const minSize = desc.ramp.minDifferenceFraction * VIEW_W;
  if (!Array.isArray(measure.builtDifferently)) {
    problems.push('the scenes were not compared object by object');
  } else if (measure.builtDifferently.length) {
    problems.push(
      `built differently in the two scenes, though no difference declares it: ${measure.builtDifferently.join(', ')} (V6)`,
    );
  }
  for (const view of ['original', 'altered']) {
    if (measure.stray?.[view] > 0) {
      problems.push(
        `${view} view: ${measure.stray[view]} pixels change that no difference declares`,
      );
    }
    if (stage === 'full' && !(measure.strayPixels?.[view] <= LIMITS.maxStrayPixels)) {
      problems.push(
        `${view} view: ${measure.strayPixels?.[view] ?? 'unmeasured'} pixels visibly change that no difference explains (V6)`,
      );
    }
    const areas = [];
    for (const d of measure.differences) {
      const v = d.views[view];
      const where = `difference ${d.id} (${d.kind}), ${view} view`;
      if (!v || !v.outline?.length) {
        problems.push(`${where}: not in the image`);
        continue;
      }
      if (v.visible < LIMITS.minVisible) {
        problems.push(`${where}: only ${Math.round(v.visible * 100)}% visible (LI6)`);
      }
      const size = Math.max(v.bounds.w, v.bounds.h);
      if (size + 0.5 < minSize) {
        problems.push(`${where}: ${size} units, below the minimum ${minSize.toFixed(1)} (DR2)`);
      }
      if (stage === 'full' && KINDS_WITH_LUMINANCE.has(d.kind)) {
        if (!(v.luminanceDelta >= LIMITS.minLuminanceDelta)) {
          problems.push(
            `${where}: luminance changes by ${v.luminanceDelta} (< ${LIMITS.minLuminanceDelta}, LI7)`,
          );
        }
      }
      if (
        stage === 'full' &&
        PIXEL_KINDS.has(d.kind) &&
        !(v.pixelArea >= LIMITS.minChangedPixels)
      ) {
        problems.push(`${where}: the change shows in only ${v.pixelArea ?? 0} pixels`);
      }
      areas.push({ id: d.id, area: exportedArea(v) });
    }
    problems.push(...hitAreaProblems(view, areas));
  }
  return problems;
}

/** Checks the encoded images (LI2). `files` maps names to { width, height, bytes }. */
export function validateImages(files) {
  const problems = [];
  for (const [name, f] of Object.entries(files)) {
    if (name.endsWith('placeholder')) {
      if (f.bytes > LIMITS.maxPlaceholderBytes) {
        problems.push(`${name}: ${f.bytes} bytes (> ${LIMITS.maxPlaceholderBytes})`);
      }
      continue;
    }
    if (f.width !== LIMITS.imageWidth || f.height !== LIMITS.imageHeight) {
      problems.push(
        `${name}: ${f.width}×${f.height}, not ${LIMITS.imageWidth}×${LIMITS.imageHeight}`,
      );
    }
    if (f.bytes > LIMITS.maxImageBytes) {
      problems.push(`${name}: ${f.bytes} bytes (> ${LIMITS.maxImageBytes})`);
    }
  }
  return problems;
}

/** The bytes a base64 data URI holds. */
export function dataUriBytes(uri) {
  const b64 = String(uri ?? '').split(',')[1] ?? '';
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
}

/**
 * Checks a level as the store holds it (its JSON, and its image files' facts in `files`, as for
 * validateImages; a missing file is left out), so a level reused from an earlier render, or
 * shipped by the deploy, is held to the same rules: both images and their placeholders (LI2),
 * every difference at least 70% visible in both views (LI6) and the tier's minimum size, and
 * hit areas at least the minimum size and apart in each view (L8, L10, LI3). `minDifference`
 * is the tier's smallest difference as a fraction of the width (the level's ramp).
 */
export function validateStoredLevel(level, files, minDifference) {
  const problems = [];
  const at = (p) => `${level.id}: ${p}`;
  if (level.width !== LIMITS.imageWidth || level.height !== LIMITS.imageHeight) {
    problems.push(at(`images are ${level.width}×${level.height}`));
  }
  const facts = {};
  for (const view of ['original', 'altered']) {
    const img = level.images?.[view];
    for (const format of ['avif', 'webp']) {
      const name = `${view}.${format}`;
      if (!img?.[format] || !files[name]) problems.push(at(`no ${name} image`));
      else facts[name] = files[name];
    }
    if (!img?.placeholder?.startsWith('data:image/')) {
      problems.push(at(`no ${view} placeholder`));
    } else {
      facts[`${view}.placeholder`] = { bytes: dataUriBytes(img.placeholder) };
    }
  }
  problems.push(...validateImages(facts).map(at));
  const minSize = minDifference * VIEW_W;
  for (const view of ['original', 'altered']) {
    const areas = [];
    for (const d of level.differences) {
      const a = view === 'altered' ? d.altered : d;
      const where = `difference ${d.id} (${d.kind}), ${view} view`;
      if (!a?.outline || a.outline.length < 3 || !a.hitArea || !a.bounds) {
        problems.push(at(`${where}: no hit area`));
        continue;
      }
      if (!(a.visible >= LIMITS.minVisible)) {
        problems.push(at(`${where}: only ${Math.round(a.visible * 100)}% visible (LI6)`));
      }
      const size = Math.max(a.bounds.w, a.bounds.h);
      if (size + 0.5 < minSize) {
        problems.push(at(`${where}: ${size} units, below the minimum ${minSize.toFixed(1)}`));
      }
      areas.push({ id: d.id, area: a });
    }
    problems.push(...hitAreaProblems(view, areas).map(at));
  }
  return problems;
}
