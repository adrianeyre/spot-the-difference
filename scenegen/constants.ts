/**
 * Tunable constants of the realistic level generator (PRD 0003 §4.3, PRD 0002 V3). All values
 * are indicative and safe to tune; any change to generated scenes needs a generator version bump
 * (ADR-0003, as amended by ADR-0015).
 */
import type { DifferenceKind, TierId, ViewClass } from './types.ts';

/**
 * GENERATOR_VERSION (src/realistic/version.ts): bump it whenever generated scene descriptions,
 * the asset set or the render settings change on purpose, then refresh the snapshot
 * (`pnpm scenegen:snapshot`). The app checks saves against the same number.
 */
export { GENERATOR_VERSION } from '../src/realistic/version.ts';

/** Render size of every level image (PRD 0003 LI2). */
export const IMAGE_WIDTH = 1600;
export const IMAGE_HEIGHT = 1200;
/** Hit areas and bounds are in the game's viewBox units (800 × 600), as before. */
export const VIEW_WIDTH = 800;
export const VIEW_HEIGHT = 600;

/**
 * The difficulty ramp (DR1, DR2). Each dimension runs from `from` at level 1 to `to` at level
 * 200 along the curve x^`curve` (x = 0 … 1 through the levels; > 1 ramps slowly at first). A
 * `geometric` dimension changes by the same ratio, not the same amount, at each step: a size
 * that shrinks tenfold does so steadily, as the eye judges it.
 * Perspective levels use the same end points on gentler curves (each `curve` times
 * its `perspective` factor), so each Perspective tier is a little easier than the same Classic tier
 * (PRD 0002 V4) while both modes still run from 3 to 10 differences.
 */
export const RAMP = {
  differences: { from: 3, to: 10, curve: 1.1, perspective: 1.3 },
  /** Level 1 has 6–10 objects (DR1). */
  objects: { from: 8, to: 120, curve: 1.1, perspective: 1.4 },
  /**
   * Smallest difference, as a fraction of image width: about 1.15% smaller at each level, so it
   * shrinks steadily from 15% to 1.5% (DR2). Not eased in Perspective mode: a larger minimum
   * leaves fewer objects that can carry a difference in both views (the same trade-off PRD 0002
   * V4's tuning found).
   */
  minDifferenceFraction: { from: 0.15, to: 0.015, curve: 1, perspective: 1, geometric: true },
  /** Background busyness: plain lawn and sky … paths, beds, crowds and ground clutter. */
  busyness: { from: 0, to: 1, curve: 1, perspective: 1.2 },
  /** Extra clear ground between neighbours, as a multiple of their radii (well separated). */
  spacing: { from: 1.6, to: 0.1, curve: 0.6, perspective: 1 },
} as const;

/** Par time per tier, seconds (PRD 0001 S2); Perspective gets 1.5× (PRD 0002 PS2). */
export const PAR_TIME: Record<TierId, number> = { easy: 60, medium: 90, hard: 120, extreme: 180 };
export const PERSPECTIVE_PAR_FACTOR = 1.5;

/**
 * Difference kinds by tier (DR3): each tier adds its group, from blatant to subtle. A new kind
 * first appears at the start of its tier, in its easy form (strength 1), and grows subtler
 * towards level 200.
 */
export const KINDS_BY_TIER: Record<TierId, readonly DifferenceKind[]> = {
  easy: ['add', 'remove', 'swap', 'colour-large'],
  medium: ['scale', 'move', 'rotate'],
  hard: ['material', 'texture', 'colour-small'],
  // In pairs for the tier's first two levels: lamps (dusk) with details, then shadows and
  // reflections (daylight: at dusk there is no sun to cast or light them).
  extreme: ['light', 'detail', 'shadow', 'reflection'],
};

/**
 * Relative weight of a kind: newly introduced kinds are favoured in their own tier, while the
 * blatant early kinds fade (but never vanish).
 */
export const KIND_WEIGHT = {
  /** Weight of a kind in the tier that introduces it. */
  newInTier: 3,
  /** Weight of kinds from earlier tiers, at the start and end of the game. */
  earlier: { from: 2, to: 0.6 },
  /** Per-kind multipliers: kinds that fit almost anywhere would otherwise crowd out the rest. */
  factor: { add: 0.5, shadow: 0.6, reflection: 0.6 } as Partial<Record<DifferenceKind, number>>,
};

/**
 * Which views each difference kind can be seen from (DR4, PRD 0002 V9). The generator only uses
 * a kind when both of the level's views are listed. Reflections in puddles show from any view but
 * straight down (from overhead a puddle reflects only the sky); patterns sit on upright faces
 * (clothing, signs), which an overhead camera can't see.
 */
export const KIND_VIEWS: Record<DifferenceKind, readonly ViewClass[]> = {
  add: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  remove: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  swap: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  'colour-large': ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  scale: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  move: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  rotate: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  material: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  texture: ['front', 'turned', 'side', 'high', 'behind'],
  'colour-small': ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  light: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  shadow: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
  reflection: ['front', 'turned', 'side', 'high', 'behind'],
  detail: ['front', 'turned', 'side', 'high', 'overhead', 'behind'],
};

/**
 * The Perspective view ladder (PRD 0002 V3), per tier: a weighted choice of camera moves. `yaw`
 * is the orbit round the scene from straight on and `pitch` the elevation, both degrees, each
 * interpolated across the tier from `from` to `to` (a fixed value when they are equal). A
 * `pitch` of null keeps the Original camera's height. `weight` may ramp across the tier too
 * (directly overhead first appears in Hard and grows more common). From behind, the camera is
 * raised a little above the Original's height: low down, the nearest objects hide too many of
 * the rest for a level to find room for its differences in both views.
 */
export interface ViewMove {
  name: string;
  yaw: { from: number; to: number };
  pitch: { from: number; to: number } | null;
  weight: { from: number; to: number };
}

export const VIEW_LADDER: Record<TierId, readonly ViewMove[]> = {
  easy: [{ name: 'turn', yaw: { from: 15, to: 30 }, pitch: null, weight: { from: 1, to: 1 } }],
  medium: [
    { name: 'turn', yaw: { from: 30, to: 60 }, pitch: null, weight: { from: 0.65, to: 0.55 } },
    {
      name: 'high three-quarter',
      yaw: { from: 30, to: 45 },
      pitch: { from: 35, to: 50 },
      weight: { from: 0.35, to: 0.45 },
    },
  ],
  hard: [
    { name: 'side', yaw: { from: 90, to: 90 }, pitch: null, weight: { from: 0.45, to: 0.35 } },
    {
      name: 'steep',
      yaw: { from: 20, to: 45 },
      pitch: { from: 60, to: 75 },
      weight: { from: 0.45, to: 0.35 },
    },
    {
      name: 'overhead',
      yaw: { from: 0, to: 0 },
      pitch: { from: 90, to: 90 },
      weight: { from: 0.1, to: 0.3 },
    },
  ],
  extreme: [
    {
      name: 'overhead',
      yaw: { from: 0, to: 0 },
      pitch: { from: 90, to: 90 },
      weight: { from: 0.42, to: 0.45 },
    },
    {
      name: 'behind',
      yaw: { from: 120, to: 180 },
      pitch: { from: 45, to: 55 },
      weight: { from: 0.42, to: 0.45 },
    },
    {
      name: 'steep side',
      yaw: { from: 90, to: 110 },
      pitch: { from: 60, to: 75 },
      weight: { from: 0.16, to: 0.1 },
    },
  ],
};

/** The Original (straight-on) camera: a standing photographer's view, slightly raised. */
export const ORIGINAL_CAMERA = {
  /**
   * Elevation of the view direction, degrees, from level 1 to level 200: a standing view with
   * the horizon high in the frame, rising (as if from a slight rise) as scenes get busier, so
   * crowds don't hide each other.
   */
  pitch: { from: 16, to: 40 },
  /** Horizontal field of view, degrees. */
  fov: 50,
  /** Overhead views look down with a slightly narrower lens, to keep perspective believable. */
  overheadFov: 50,
};

/** Classify a camera by its yaw and pitch (both degrees). */
export function viewClassOf(yaw: number, pitch: number): ViewClass {
  const turn = Math.abs(yaw);
  if (pitch >= 80) return 'overhead';
  if (turn >= 120) return 'behind';
  // Looking steeply down (a Classic or turned view of a dense late scene looks down up to 40°).
  if (pitch >= 45) return 'high';
  if (turn >= 75) return 'side';
  if (turn >= 5) return 'turned';
  return 'front';
}

/** Differences must be at least this visible in both views (PRD 0003 LI6, PRD 0002 V6). */
export const MIN_VISIBLE = 0.7;
/** The generator's own (approximate) visibility estimate must clear this, to leave a margin. */
export const PLANNED_VISIBLE = 0.8;
/** Hit areas are never smaller than this many CSS px at the smallest board (PRD 0001 L8, B9). */
export const MIN_HIT_CSS_PX = 24;
/** Narrowest board width the invariants are checked for, CSS px. */
export const MIN_BOARD_WIDTH_PX = 320;
/** Margin added round a difference's outline that still counts as a find, viewBox units. */
export const HIT_MARGIN = 16;
/** Colour differences change relative luminance by at least this much (L7, LI7). */
export const MIN_LUMINANCE_DELTA = 0.08;
/** Large colour changes (Easy) change it by at least this much. */
export const LARGE_LUMINANCE_DELTA = 0.2;
/** Maximum size of one image file, bytes (LI2), and of its placeholder. */
export const MAX_IMAGE_BYTES = 250 * 1024;
export const MAX_PLACEHOLDER_BYTES = 20 * 1024;
