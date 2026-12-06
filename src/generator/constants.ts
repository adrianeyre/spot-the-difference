import type { DifferenceType, ThemeId, TierId } from './types';

/**
 * Bump whenever generated level content changes on purpose, and update the snapshots
 * (ADR-0003). Saved best scores are invalidated per level by fingerprint, not by this number.
 */
export const GENERATOR_VERSION = 1;

export const LEVEL_COUNT = 200;
export const VIEW_WIDTH = 800;
export const VIEW_HEIGHT = 600;

/** Margin around a difference's bounds that still counts as a find: ~2% of image width (B9). */
export const HIT_MARGIN_FRACTION = 0.02;
/** Hit areas are never smaller than this many CSS pixels at the rendered size (B9). */
export const MIN_HIT_CSS_PX = 24;
/** Narrowest board the non-overlap invariant is guaranteed for (360 px phone minus gutters). */
export const MIN_BOARD_WIDTH_PX = 320;

/** Every colour difference changes relative luminance by at least this much (L7). */
export const MIN_LUMINANCE_DELTA = 0.08;
/** Large colour changes must change luminance by at least this much. */
export const LARGE_LUMINANCE_DELTA = 0.2;

export const TIERS: ReadonlyArray<{
  id: TierId;
  name: string;
  first: number;
  last: number;
  parTimeSeconds: number;
}> = [
  { id: 'easy', name: 'Easy', first: 1, last: 50, parTimeSeconds: 60 },
  { id: 'medium', name: 'Medium', first: 51, last: 100, parTimeSeconds: 90 },
  { id: 'hard', name: 'Hard', first: 101, last: 150, parTimeSeconds: 120 },
  { id: 'extreme', name: 'Extremely Hard', first: 151, last: 200, parTimeSeconds: 180 },
];

export const THEME_ORDER: readonly ThemeId[] = ['park', 'city', 'beach', 'farm', 'underwater'];

/**
 * Difficulty ramp (L4, L5). Values are interpolated smoothly from level 1 to level 200: early
 * levels are calm and blatant enough for children to play along; the last levels are dense
 * crowds where only the slightest thing differs.
 */
export const RAMP = {
  differences: { from: 3, to: 10 },
  /** Smallest difference as a fraction of image width. */
  minDifferenceFraction: { from: 0.12, to: 0.015 },
  objects: { from: 24, to: 130 },
  /** Overall scale of the scene: 1 = close-up, smaller = a wider, busier view. */
  zoom: { from: 1.15, to: 0.55 },
  /** Shapes the curve: >1 ramps slowly at first. */
  exponent: 1.15,
} as const;

/** Box size (viewBox units) of an adult person nearest to / furthest from the viewer at zoom 1. */
export const PERSON_NEAR = 175;
export const PERSON_FAR = 38;

/**
 * When each difference type is introduced (progress 0–1 through the 200 levels) and how its
 * weight changes. Blatant types fade as subtle ones grow (L6).
 */
export const TYPE_SCHEDULE: Record<
  DifferenceType,
  { introducedAt: number; startWeight: number; endWeight: number }
> = {
  'removed-added': { introducedAt: 0, startWeight: 5, endWeight: 0.5 },
  swapped: { introducedAt: 0, startWeight: 3, endWeight: 0.6 },
  'colour-large': { introducedAt: 0, startWeight: 4, endWeight: 0.5 },
  size: { introducedAt: 0.08, startWeight: 2, endWeight: 1 },
  position: { introducedAt: 0.2, startWeight: 1.5, endWeight: 1.2 },
  rotation: { introducedAt: 0.33, startWeight: 1.2, endWeight: 1.2 },
  'colour-small': { introducedAt: 0.45, startWeight: 1, endWeight: 2.6 },
  detail: { introducedAt: 0.55, startWeight: 1.2, endWeight: 3.2 },
};
