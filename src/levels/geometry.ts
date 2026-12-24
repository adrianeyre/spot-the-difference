import { MIN_HIT_CSS_PX, VIEW_WIDTH } from './constants';
import type { Rect } from './types';

export function containsPoint(r: Rect, px: number, py: number): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/**
 * The hit area actually used at a given rendered image width: grown (about its centre) so it is
 * never smaller than MIN_HIT_CSS_PX in either dimension (B9).
 */
export function effectiveHitArea(hitArea: Rect, renderedWidthPx: number): Rect {
  const minUnits = (MIN_HIT_CSS_PX * VIEW_WIDTH) / Math.max(1, renderedWidthPx);
  const w = Math.max(hitArea.w, minUnits);
  const h = Math.max(hitArea.h, minUnits);
  return { x: hitArea.x + hitArea.w / 2 - w / 2, y: hitArea.y + hitArea.h / 2 - h / 2, w, h };
}
