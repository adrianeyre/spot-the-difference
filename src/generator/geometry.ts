import { HIT_MARGIN_FRACTION, MIN_HIT_CSS_PX, VIEW_HEIGHT, VIEW_WIDTH } from './constants';
import { round } from './hash';
import type { Rect, SceneObject } from './types';

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export function inset(r: Rect, by: number): Rect {
  return { x: r.x + by, y: r.y + by, w: Math.max(0, r.w - 2 * by), h: Math.max(0, r.h - 2 * by) };
}

export function containsPoint(r: Rect, px: number, py: number): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function roundRect(r: Rect): Rect {
  return { x: round(r.x), y: round(r.y), w: round(r.w), h: round(r.h) };
}

/** Axis-aligned bounds of an object's drawing square after rotation. */
export function objectBounds(o: Pick<SceneObject, 'x' | 'y' | 'size' | 'rotation'>): Rect {
  const rad = (o.rotation * Math.PI) / 180;
  const side = o.size * (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)));
  return { x: o.x - side / 2, y: o.y - side / 2, w: side, h: side };
}

export function clipToView(r: Rect): Rect {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  return { x, y, w: Math.min(VIEW_WIDTH, r.x + r.w) - x, h: Math.min(VIEW_HEIGHT, r.y + r.h) - y };
}

/** Hit area stored with a difference: bounds plus ~2% of image width on every side (B9). */
export function hitAreaFor(bounds: Rect): Rect {
  const m = HIT_MARGIN_FRACTION * VIEW_WIDTH;
  return roundRect(
    clipToView({ x: bounds.x - m, y: bounds.y - m, w: bounds.w + 2 * m, h: bounds.h + 2 * m }),
  );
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
