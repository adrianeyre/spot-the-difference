import { REALISTIC_LEVELS } from '../realistic/flag';
import { useRenderedLevel, type RenderedLevel } from '../realistic/rendered';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import type { Mode, Rect } from '../generator/types';
import type { Panel } from '../game/hitTest';

/**
 * The level an illustration shows, from the render store (PRD 0003 LI8, ADR-0013): the same
 * images and exported hit areas the Game screen plays. Null while it loads, if it can't be
 * loaded, or in a build without realistic levels; the stage keeps its size and stays empty.
 */
export function useDemoLevel(mode: Mode, level: number): RenderedLevel | null {
  const state = useRenderedLevel(mode, level);
  return state && state !== 'error' ? state : null;
}

/**
 * Whether the illustrations of levels can be shown at all. They switch over with the levels, in
 * one release (PRD 0003 RO1), so a build without realistic levels leaves them out.
 */
export const HAS_LEVEL_PICTURES = REALISTIC_LEVELS;

/** Part of a picture, in viewBox units. */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));

/** A 4:3 crop `w` wide, centred on `area` but kept inside the picture. */
export function cropAround(area: Rect, w: number): Crop {
  const h = (w * VIEW_HEIGHT) / VIEW_WIDTH;
  return {
    x: clamp(area.x + area.w / 2 - w / 2, VIEW_WIDTH - w),
    y: clamp(area.y + area.h / 2 - h / 2, VIEW_HEIGHT - h),
    w,
    h,
  };
}

/**
 * A 4:3 crop `w` wide with `area` at its top, for a picture that runs off its stage's foot. It
 * may reach past the picture's own foot, where the stage hides it.
 */
export function cropFromTop(area: Rect, w: number, margin: number): Crop {
  return { ...cropAround(area, w), y: Math.max(0, area.y - margin) };
}

/**
 * The close crop the first two How to play cards and Page not found share: level 1's difference
 * 0, a statue added on the right, with a little of the park round it to compare.
 */
export const closeUp = (level: RenderedLevel): Crop =>
  cropAround(level.differences[0]!.bounds, 440);

/** Which full images have arrived (or failed), by picture, so a script can wait for them. */
const shown = new Map<string, { done: Promise<void>; settle: () => void }>();

function entry(level: RenderedLevel, which: Panel) {
  const key = `${level.id}-${which}`;
  let e = shown.get(key);
  if (!e) {
    let settle = () => {};
    const done = new Promise<void>((resolve) => {
      settle = resolve;
    });
    e = { done, settle };
    shown.set(key, e);
  }
  return e;
}

/** Called by Picture once its full image is in, or couldn't be loaded. */
export const pictureSettled = (level: RenderedLevel, which: Panel) => entry(level, which).settle();

/**
 * The full images a stage shows, for its script's first beat: a demo that plays once would
 * otherwise play over blurred placeholders on a slow connection. An image that fails to load
 * counts too. Name only pictures the stage draws: one it doesn't never settles.
 */
export const picturesShown = (
  level: RenderedLevel,
  panels: readonly Panel[] = ['original', 'altered'],
): Promise<unknown> => Promise.all(panels.map((which) => entry(level, which).done));
