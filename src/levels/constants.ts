import type { ThemeId, TierId } from './types';

export const LEVEL_COUNT = 200;
/** A level's pictures are measured in viewBox units, whatever size they are shown at. */
export const VIEW_WIDTH = 800;
export const VIEW_HEIGHT = 600;

/** Hit areas are never smaller than this many CSS pixels at the rendered size (B9). */
export const MIN_HIT_CSS_PX = 24;

export const TIERS: ReadonlyArray<{
  id: TierId;
  name: string;
  first: number;
  last: number;
  /** The Classic par time (S2); a level's own is in its JSON. */
  parTimeSeconds: number;
}> = [
  { id: 'easy', name: 'Easy', first: 1, last: 50, parTimeSeconds: 60 },
  { id: 'medium', name: 'Medium', first: 51, last: 100, parTimeSeconds: 90 },
  { id: 'hard', name: 'Hard', first: 101, last: 150, parTimeSeconds: 120 },
  { id: 'extreme', name: 'Extremely Hard', first: 151, last: 200, parTimeSeconds: 180 },
];

/** Levels take the themes in turn. */
export const THEME_ORDER: readonly ThemeId[] = ['park', 'city', 'beach', 'farm', 'underwater'];
