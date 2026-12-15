import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import { containsPoint, effectiveHitArea } from '../generator/geometry';
import type { Difference, Rect } from '../generator/types';

export type HitOutcome =
  { kind: 'find'; id: number } | { kind: 'already'; id: number } | { kind: 'miss' };

/** Which image a click or mark is on. */
export type Panel = 'original' | 'altered';

/**
 * A difference's bounds and hit area in one image. In Classic mode both images share one hit area
 * (B4); in Perspective mode the Altered image has its own, in its shifted view (PRD 0002 PB1).
 */
export function areaIn(d: Difference, panel: Panel): { bounds: Rect; hitArea: Rect } {
  return panel === 'altered' && d.altered ? d.altered : d;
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
    const { bounds, hitArea } = areaIn(d, panel);
    const area = effectiveHitArea(hitArea, renderedWidthPx);
    if (!containsPoint(area, point.x, point.y)) continue;
    if (found.has(d.id)) return { kind: 'already', id: d.id };
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    const dist = Math.hypot(point.x - cx, point.y - cy);
    if (!best || dist < best.dist) best = { id: d.id, dist };
  }
  return best ? { kind: 'find', id: best.id } : { kind: 'miss' };
}
