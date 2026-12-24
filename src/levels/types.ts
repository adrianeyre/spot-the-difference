export type ThemeId = 'park' | 'beach' | 'city' | 'farm' | 'underwater';
/**
 * A separate progression of 200 levels (PRD 0002 M1). In Perspective mode the Altered image shows
 * the scene from a different view (PRD 0002 V3).
 */
export type Mode = 'classic' | 'perspective';
export const MODES: readonly Mode[] = ['classic', 'perspective'];
export type TierId = 'easy' | 'medium' | 'hard' | 'extreme';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A convex polygon, [x, y] points in viewBox units. */
export type Outline = [number, number][];

/** One difference, as measured from the level's renders (PRD 0003 LI3), in viewBox units. */
export interface Difference {
  id: number;
  /** Bounds of everything that changed. */
  bounds: Rect;
  /** Bounds plus the hit margin (PRD B9); the outline's bounding box where there is one. */
  hitArea: Rect;
  /**
   * The hit area as it follows the object's rendered outline, a convex polygon that already
   * includes the hit margin.
   */
  outline?: Outline;
  /**
   * The difference in the Altered image (PRD 0002 PB1); the fields above are then the Original
   * image's. Absent where one hit area serves both images (B4).
   */
  altered?: { bounds: Rect; hitArea: Rect; outline?: Outline };
}
