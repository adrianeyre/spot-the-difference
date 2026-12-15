import type { View } from './view';

export type ThemeId = 'park' | 'beach' | 'city' | 'farm' | 'underwater';
/**
 * A separate progression of 200 levels (PRD 0002 M1). In Perspective mode the Altered image shows
 * the scene from a shifted view (ADR-0014).
 */
export type Mode = 'classic' | 'perspective';
export const MODES: readonly Mode[] = ['classic', 'perspective'];
export type TierId = 'easy' | 'medium' | 'hard' | 'extreme';

/** Ordered from blatant to subtle (PRD L6). */
export const DIFFERENCE_TYPES = [
  'removed-added',
  'swapped',
  'colour-large',
  'size',
  'position',
  'rotation',
  'colour-small',
  'detail',
] as const;
export type DifferenceType = (typeof DIFFERENCE_TYPES)[number];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * One object in a scene. Drawn in a 100×100 box centred on (x, y), scaled to `size` (the box
 * side in viewBox units). Ground objects stand with their base on the box's bottom edge.
 */
export interface SceneObject {
  id: number;
  kind: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
  /** Main colour (clothing top, body, paintwork…): colour differences change it. */
  color: string;
  /** Secondary colour (trousers, trim…). */
  accent: string;
  /** Fine-detail toggle: a 'detail' difference flips it. */
  detail: 0 | 1;
  /** Kind-specific look (pose, breed, skin/hair, model…); never changed by differences. */
  variant: number;
  flip: boolean;
}

export interface Scene {
  theme: ThemeId;
  /** Seeded background variant, interpreted by the theme renderer. */
  backdrop: number;
  objects: SceneObject[];
}

export interface Difference {
  id: number;
  type: DifferenceType;
  /** Object affected in the Original image (or the added object's id in the Altered image). */
  objectId: number;
  /** Bounds of everything that changed, in viewBox units. */
  bounds: Rect;
  /** Bounds plus the hit margin, in viewBox units (PRD B9, ADR-0001). */
  hitArea: Rect;
  /**
   * Perspective mode only (PRD 0002 PB1, ADR-0014): the difference's bounds and hit area in the
   * Altered image's shifted view. `bounds` and `hitArea` above are then the Original view's.
   * Absent in Classic mode, where one hit area serves both images (B4).
   */
  altered?: { bounds: Rect; hitArea: Rect; outline?: Outline };
  /**
   * Realistic levels only (PRD 0003 LI3): the hit area as it follows the object's rendered
   * outline, a convex polygon in viewBox units, already including the hit margin. `hitArea` is
   * then its bounding box.
   */
  outline?: Outline;
}

/** A convex polygon, [x, y] points in viewBox units. */
export type Outline = [number, number][];

export interface LevelParams {
  level: number;
  mode: Mode;
  /**
   * Progress through the difficulty curve, 0–1 (progressOf for Classic; eased a little in
   * Perspective mode, PRD 0002 V4). Drives subtlety: which difference types and how slight.
   */
  progress: number;
  tier: TierId;
  theme: ThemeId;
  differences: number;
  objects: number;
  /** Smallest difference size as a fraction of image width. */
  minDifferenceFraction: number;
  /** Overall scene scale (1 = close-up). */
  zoom: number;
  /** Relative weight of each difference type (0 = not allowed yet). */
  typeWeights: Record<DifferenceType, number>;
  parTimeSeconds: number;
  /** The Altered image's view (Perspective mode only; Classic uses the identity view). */
  view?: View;
}

export interface Level {
  mode: Mode;
  level: number;
  tier: TierId;
  theme: ThemeId;
  parTimeSeconds: number;
  original: Scene;
  altered: Scene;
  differences: Difference[];
  /** The Altered image's view (Perspective mode); absent means the identity view (Classic). */
  view?: View;
  generatorVersion: number;
  /** Hash of the scene data; best scores are tied to it (ADR-0003). */
  fingerprint: string;
}
