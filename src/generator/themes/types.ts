import type { ThemeId } from '../types';

/**
 * Where an object belongs: 'ground' objects stand on the ground and shrink with distance
 * (perspective); 'sky' objects float above the horizon (birds, clouds, kites); 'any' can be
 * either (e.g. fish in open water).
 */
export type Zone = 'sky' | 'ground' | 'any';

/** Generator-side description of one kind of object. Drawing lives in src/scene (React). */
export interface ObjectKindDef {
  id: string;
  name: string;
  zone: Zone;
  /**
   * Real-world height relative to an adult person (= 1). Drives perspective sizing so a dog is
   * smaller than a person at the same depth and a tree is taller. Typical: person 1, child 0.65,
   * dog 0.45, cat 0.3, bench 0.55, car 0.85, bus 1.6, tree 2.6, flower 0.25, gull 0.25.
   */
  scale: number;
  /** Number of looks (pose/breed/model/skin+hair combinations) the renderer supports. ≥ 1. */
  variants: number;
  /** True if rotating it is clearly visible (rotation differences only use these). */
  asymmetric: boolean;
  /** Main colours (natural, realistic palettes); the main body of the drawing uses `color`. */
  palette: readonly string[];
  /** Secondary colours for trims and details; never equal to a palette colour. */
  accents: readonly string[];
  /**
   * Fraction of the 100-unit box width the drawing covers (default 0.4, an upright figure).
   * Wide things should say so, e.g. car 0.9, bench 0.85, bus 0.95, cow 0.8, tree 0.7.
   */
  width?: number;
  /** Relative frequency in scenes (default 1). People and animals should be common. */
  weight?: number;
}

export interface ThemeDef {
  id: ThemeId;
  name: string;
  /** Number of backdrop variants the renderer supports. */
  backdrops: number;
  /** Fraction of the image height where the sky/far background meets the ground. */
  horizon: number;
  kinds: readonly ObjectKindDef[];
}
