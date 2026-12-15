import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import { containsPoint, effectiveHitArea } from '../generator/geometry';
import type { Difference, Outline, Rect } from '../generator/types';

export type HitOutcome =
  { kind: 'find'; id: number } | { kind: 'already'; id: number } | { kind: 'miss' };

/** Which image a click or mark is on. */
export type Panel = 'original' | 'altered';

/**
 * A difference's bounds and hit area in one image. In Classic mode both images share one hit area
 * (B4); in Perspective mode the Altered image has its own, in its shifted view (PRD 0002 PB1).
 */
export function areaIn(
  d: Difference,
  panel: Panel,
): { bounds: Rect; hitArea: Rect; outline?: Outline } {
  return panel === 'altered' && d.altered ? d.altered : d;
}

/** Point in a convex polygon (either winding). */
export function inOutline(outline: Outline, x: number, y: number): boolean {
  let sign = 0;
  for (let i = 0; i < outline.length; i++) {
    const [x1, y1] = outline[i]!;
    const [x2, y2] = outline[(i + 1) % outline.length]!;
    const c = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
    if (c === 0) continue;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return outline.length > 2;
}

/**
 * Whether a point is within a difference's hit area at the rendered size. A realistic level's
 * hit area follows the object's rendered outline (PRD 0003 LI3); either way it is never smaller
 * than the minimum hit size about its centre (B9).
 */
function hits(
  area: { hitArea: Rect; outline?: Outline },
  renderedWidthPx: number,
  point: { x: number; y: number },
): boolean {
  const grown = effectiveHitArea(area.hitArea, renderedWidthPx);
  if (!area.outline) return containsPoint(grown, point.x, point.y);
  if (inOutline(area.outline, point.x, point.y)) return true;
  // Grown about its centre to the minimum size: the square the minimum adds still counts.
  const { x, y, w, h } = area.hitArea;
  const min = effectiveHitArea({ x: x + w / 2, y: y + h / 2, w: 0, h: 0 }, renderedWidthPx);
  return containsPoint(min, point.x, point.y);
}

/**
 * Converts a pointer position over either image into shared viewBox coordinates (B4, ADR-0001).
 * The same point on the Original or Altered image maps to the same coordinates.
 */
export function toViewBox(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  return {
    x: ((clientX - rect.left) / rect.width) * VIEW_WIDTH,
    y: ((clientY - rect.top) / rect.height) * VIEW_HEIGHT,
  };
}

/**
 * Evaluates a click (B8, B9): inside an already-found difference → ignored; inside a not-yet-found
 * difference → find (nearest centre wins if hit areas grow into each other on tiny screens);
 * otherwise a miss. The click is tested against the hit areas of the image it was on (`panel`),
 * which only differ from the other image's in Perspective mode (PRD 0002 PB1, PB3).
 */
export function hitTest(
  differences: readonly Difference[],
  found: ReadonlySet<number>,
  point: { x: number; y: number },
  renderedWidthPx: number,
  panel: Panel = 'original',
): HitOutcome {
  let best: { id: number; dist: number } | null = null;
  for (const d of differences) {
    const area = areaIn(d, panel);
    const { bounds } = area;
    if (!hits(area, renderedWidthPx, point)) continue;
    if (found.has(d.id)) return { kind: 'already', id: d.id };
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    const dist = Math.hypot(point.x - cx, point.y - cy);
    if (!best || dist < best.dist) best = { id: d.id, dist };
  }
  return best ? { kind: 'find', id: best.id } : { kind: 'miss' };
}
