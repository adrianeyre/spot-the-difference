/**
 * The scene description: everything the offline renderer needs to build one level's 3D scene and
 * render its two views (ADR-0015). It is generated deterministically from the level's seed and
 * snapshot-tested (ADR-0003, PRD 0003 N5); the renders themselves are checked by validation.
 *
 * World units are metres. The ground is the plane z = 0; +z is up. The Original view looks
 * along +y from the front of the scene (straight on).
 */
import type { Mode, ThemeId, TierId } from '../src/generator/types.ts';

export type { Mode, ThemeId, TierId };

/** A point or vector in world space, metres. */
export type Vec3 = [number, number, number];

/**
 * How a view sees the scene, from the Original image's straight-on view to directly overhead or
 * from behind (PRD 0002 V3). A difference kind declares which classes it can be seen from (DR4).
 */
export type ViewClass = 'front' | 'turned' | 'side' | 'high' | 'overhead' | 'behind';

/** One camera: a pinhole looking from `position` at `target`, with a horizontal field of view. */
export interface CameraSpec {
  position: Vec3;
  target: Vec3;
  /** Horizontal field of view in degrees; the image is 4:3. */
  fov: number;
  /** Orbit angle round the scene from the straight-on view, degrees (0 = straight on). */
  yaw: number;
  /** Elevation above the ground plane, degrees (90 = directly overhead). */
  pitch: number;
  viewClass: ViewClass;
}

/**
 * The difference kinds (PRD 0003 DR3, GLOSSARY "Difference kind"), ordered from blatant to
 * subtle. Each tier introduces the next group.
 */
export const DIFFERENCE_KINDS = [
  // Easy
  'add',
  'remove',
  'swap',
  'colour-large',
  // Medium
  'scale',
  'move',
  'rotate',
  // Hard
  'material',
  'texture',
  'colour-small',
  // Extremely Hard
  'light',
  'shadow',
  'reflection',
  'detail',
] as const;
export type DifferenceKind = (typeof DIFFERENCE_KINDS)[number];

/** Surface finishes the renderer knows how to build (material differences swap between them). */
export type MaterialPreset =
  | 'wood'
  | 'painted-wood'
  | 'painted-metal'
  | 'brushed-metal'
  | 'stone'
  | 'plastic'
  | 'fabric'
  | 'leather'
  | 'bronze';

/** Surface patterns (texture differences swap between them). */
export type PatternPreset = 'plain' | 'stripes' | 'checks' | 'spots';

/** Small removable parts on an object (detail differences toggle one). */
export type DetailPart =
  | 'parasol'
  | 'umbrella'
  | 'hat'
  | 'glasses'
  | 'bag'
  | 'scarf'
  | 'cup'
  | 'bird'
  | 'book'
  | 'ball'
  // Underwater: a small fish by an object, a starfish on it, a diver's torch.
  | 'fish'
  | 'starfish'
  | 'torch';

/** The parameters of a procedurally modelled person (realistic proportions, stylised face, AD2). */
export interface PersonParams {
  /** Height in metres. */
  height: number;
  /** 0 slim … 1 broad. */
  build: number;
  skin: string;
  hair: string;
  hairStyle: 'short' | 'long' | 'bun' | 'bald' | 'curly';
  pose: 'stand' | 'walk';
  /** The top's colour is the object's `color`. */
  bottom: string;
  shoes: string;
  /** Skirt or dress instead of trousers. */
  skirt: boolean;
  /**
   * A diver (Underwater): a wetsuit (the top is the object's colour, `bottom` the legs), a hood,
   * mask, fins (`shoes` is their colour) and an air tank of this colour.
   */
  wetsuit?: { tank: string };
}

export interface SceneObject {
  id: number;
  /** Catalogue kind id, e.g. 'bench'. */
  kind: string;
  /** Asset id from render/assets/manifest.json, or a procedural asset ('proc:person'). */
  asset: string;
  /** Which variant object of the asset file to use ("asset.<variant>"). */
  variant: number;
  /** Position of the object's base on the ground, metres. */
  x: number;
  y: number;
  /** Turn about the vertical axis, degrees (0 faces the Original camera). */
  rotation: number;
  /** Uniform scale applied to the asset's natural size. */
  scale: number;
  /** Main colour of the tintable part (paint, clothing top…), hex. Absent: the asset's own. */
  color?: string;
  material?: MaterialPreset;
  pattern?: PatternPreset;
  /** Small parts present on the object. */
  parts?: DetailPart[];
  /** Lamps only: lit or not. */
  lit?: boolean;
  /** Present but casts no shadow (a shadow difference). */
  noShadow?: boolean;
  /** Present but not seen in reflections (a reflection difference). */
  noReflection?: boolean;
  person?: PersonParams;
  /**
   * 'play' objects form the scene and may carry differences; 'scenery' (the backdrop ring,
   * paths, ground clutter) never does.
   */
  role: 'play' | 'scenery';
  /** Footprint radius and height in metres, after scale (used for layout and pre-checks). */
  radius: number;
  height: number;
}

/** One difference: the operation that turns the Original scene into the Altered scene. */
export type DifferenceOp =
  | { op: 'remove' }
  | { op: 'add'; object: SceneObject }
  /** The replacement has its own id. */
  | { op: 'swap'; object: SceneObject }
  | { op: 'colour'; from: string; to: string }
  | { op: 'scale'; factor: number }
  | { op: 'move'; dx: number; dy: number }
  | { op: 'rotate'; degrees: number }
  | { op: 'material'; from: MaterialPreset; to: MaterialPreset }
  | { op: 'texture'; from: PatternPreset; to: PatternPreset }
  | { op: 'light'; lit: boolean }
  | { op: 'shadow' }
  | { op: 'reflection' }
  | { op: 'detail'; part: DetailPart; present: boolean };

export interface DifferenceSpec {
  id: number;
  kind: DifferenceKind;
  /** The object changed (for 'add', the new object's id). */
  objectId: number;
  /**
   * How blatant this instance is, 0 (subtle) … 1 (the easy form a kind first appears in, DR3).
   */
  strength: number;
  change: DifferenceOp;
}

/** The level's difficulty settings (PRD 0003 DR1, DR2); all tunable constants. */
export interface LevelRamp {
  level: number;
  mode: Mode;
  tier: TierId;
  theme: ThemeId;
  /** 0 at level 1 … 1 at level 200, after the mode's easing. */
  progress: number;
  differences: number;
  objects: number;
  /** Smallest difference as a fraction of image width. */
  minDifferenceFraction: number;
  /** Background busyness, 0 plain … 1 busy. */
  busyness: number;
  /** Extra spacing between objects: large and well separated early on. */
  spacing: number;
  /** The difference kinds allowed so far, with their weights. */
  kindWeights: Partial<Record<DifferenceKind, number>>;
  parTimeSeconds: number;
}

export interface Environment {
  /** Sky (HDRI) asset id and its rotation, degrees. The sky also lights the scene. */
  sky: string;
  skyRotation: number;
  /** Ground material asset id. */
  ground: string;
  /** Path material asset id, or null for no path. */
  path: string | null;
  /** The path: a straight strip across the scene (0 width = none). Metres and degrees. */
  pathWidth: number;
  pathOffset: number;
  pathAngle: number;
  /** Evening light: the sky is low and the lamps are lit (light differences need it). */
  dusk: boolean;
  /** The sea: its shoreline runs across at y = shore (beyond the scene), damp sand before it. */
  sea: { shore: number; sand: string } | null;
  /**
   * Underwater only: the scene is on the seabed, `surface` metres under the water's surface, in
   * water that hazes the distance (`haze`, extinction per metre), with caustics from the
   * surface and suspended particles (PRD 0003 AD4).
   */
  water?: { surface: number; haze: number };
}

export interface SceneDescription {
  schema: 1;
  /** Covers the generator, asset set and render settings (ADR-0015, amended ADR-0003). */
  generatorVersion: number;
  /** 'classic-007' or 'perspective-123'. */
  id: string;
  mode: Mode;
  level: number;
  tier: TierId;
  theme: ThemeId;
  /** Which composition in the level's fixed seed sequence this is (0 = the first). */
  attempt: number;
  parTimeSeconds: number;
  ramp: LevelRamp;
  environment: Environment;
  /** The Original scene. */
  objects: SceneObject[];
  /** The Altered scene: the Original with every difference applied, and nothing else changed. */
  altered: SceneObject[];
  differences: DifferenceSpec[];
  views: { original: CameraSpec; altered: CameraSpec };
  /**
   * What the renderer needs to know about each kind used: its real height (models are scaled
   * to it) and where its detail parts sit (metres, at scale 1).
   */
  kinds: Record<string, { height: number; parts?: Partial<Record<DetailPart, Vec3>> }>;
  /** Every asset the scene uses, sorted (manifest check, incremental renders). */
  assets: string[];
  /** Hash of everything above but the generator version; best scores are tied to it (ADR-0003). */
  fingerprint: string;
}
