import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import { containsPoint, effectiveHitArea } from '../generator/geometry';
import type { Difference } from '../generator/types';

export type HitOutcome =
  { kind: 'find'; id: number } | { kind: 'already'; id: number } | { kind: 'miss' };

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
 * otherwise a miss.
 */
export function hitTest(
  differences: readonly Difference[],
  found: ReadonlySet<number>,
  point: { x: number; y: number },
  renderedWidthPx: number,
): HitOutcome {
  let best: { id: number; dist: number } | null = null;
  for (const d of differences) {
    const area = effectiveHitArea(d.hitArea, renderedWidthPx);
    if (!containsPoint(area, point.x, point.y)) continue;
    if (found.has(d.id)) return { kind: 'already', id: d.id };
    const cx = d.bounds.x + d.bounds.w / 2;
    const cy = d.bounds.y + d.bounds.h / 2;
    const dist = Math.hypot(point.x - cx, point.y - cy);
    if (!best || dist < best.dist) best = { id: d.id, dist };
  }
  return best ? { kind: 'find', id: best.id } : { kind: 'miss' };
}
