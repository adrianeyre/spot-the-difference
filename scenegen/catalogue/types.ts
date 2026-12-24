import type {
  DetailPart,
  DifferenceKind,
  MaterialPreset,
  ThemeId,
  TierId,
  Vec3,
} from '../types.ts';

/** One kind of object a theme's scenes are built from (models live in render/assets). */
export interface KindDef {
  id: string;
  name: string;
  /** Asset id in render/assets/manifest.json, or a procedural asset ('proc:person'). */
  asset: string;
  /** Number of variant objects in the asset file ("asset.0", "asset.1", …). */
  variants: number;
  /** Use only this variant (e.g. the inflated football, not the deflated one). */
  variant?: number;
  /** Real height in metres at scale 1; the renderer scales the model to it. */
  height: number;
  /** Half the larger side of its footprint, metres, at scale 1. */
  radius: number;
  /**
   * The fraction of its radius it keeps clear on the ground (default 1). A tree's canopy spreads
   * over its neighbours, so only its trunk area counts.
   */
  footprint?: number;
  /** Seeded scale range (natural variety); default [0.92, 1.08]. */
  scale?: [number, number];
  /** Relative frequency (default 1). */
  weight?: number;
  /** Doesn't appear before this tier (small props make Easy busy). */
  fromTier?: TierId;
  /** Turning it is clearly visible (rotate differences only use these). */
  asymmetric: boolean;
  /** The model faces the camera at rotation 0; scenes turn it within ± this many degrees. */
  facing?: number;
  /** Main colours of its tintable part; colour differences pick from these. */
  colours?: readonly string[];
  /**
   * False when a colour difference on it can't be seen reliably (default true): a tree's
   * foliage is thin leaf cards over sky and shadow, so a recolour planned well above the
   * minimum measures about a fifth of it on screen (LI7). Its colour still varies by scene.
   * 'classic' when it only shows reliably in Classic mode: Perspective measures it across two
   * renders of different sizes, which dilutes a change on a small part of the object.
   */
  recolour?: false | 'classic';
  /** Finishes it can have; the first is its usual one (material differences). */
  materials?: readonly MaterialPreset[];
  /** It carries a pattern (texture differences) over about this many metres. */
  patterns?: number;
  /** It is a lamp that can be lit (light differences). */
  lamp?: boolean;
  /** Small parts that can be added or removed, with where they sit (local metres at scale 1). */
  parts?: Partial<Record<DetailPart, Vec3>>;
  /** Kinds it can be swapped with share a swap group. */
  swapGroup?: string;
  /** It turns to face the scene (a building's front), not any way. */
  faceCentre?: boolean;
  /** A procedurally modelled person. */
  person?: 'adult' | 'child';
  /**
   * How much of its bounding box its silhouette fills (default 1). Open and slender things (a sea
   * fan's lattice, an anchor, a fish above the sand) look smaller than their box, so the planner
   * scales their estimated size by this before checking a difference is big enough (#27).
   */
  fill?: number;
  /** The person is a diver in a wetsuit, with a mask, fins and an air tank (Underwater). */
  diver?: boolean;
}

/** A theme's object set and environment (PRD 0003 §4.1). */
export interface ThemeCatalogue {
  id: ThemeId;
  name: string;
  /** False while the theme still uses the provisional shared set (its own issue builds it). */
  final: boolean;
  /** Objects that make up the scene and carry differences. */
  kinds: readonly KindDef[];
  /** Tall background objects ringed round the scene (trees, buildings), never differences. */
  backdrop: readonly KindDef[];
  /** Low ground clutter scattered by busyness, never differences. */
  clutter: readonly KindDef[];
  skies: readonly string[];
  /** Evening skies (Extremely Hard scenes with lit lamps). */
  duskSkies: readonly string[];
  ground: string;
  path: string | null;
  /** How wide the path is, metres, from the quietest to the busiest scenes (default 1.6–3). */
  pathWidth?: [number, number];
  /**
   * How dense the far ring of backdrop trees is (default 1). Above 1, a deeper band of bigger
   * trees stands beyond it, so the horizon is a continuous tree line, not bare ground.
   */
  treeLine?: number;
  /** Clutter relative to the Park's (default 1): a street has less on the ground than a lawn. */
  clutterDensity?: number;
  /** The sea beyond the back of the scene, with this damp sand at the water's edge. */
  sea?: { sand: string };
  /**
   * The scene is underwater (PRD 0003 AD4): water haze from `haze[0]` in the plainest scenes to
   * `haze[1]` in the busiest (extinction per metre), the surface `surface` metres up.
   */
  underwater?: { haze: [number, number]; surface: [number, number] };
  /**
   * Planned colour and material changes are this many times larger than elsewhere (default 1):
   * underwater, the water's haze and colour flatten brightness changes (LI7).
   */
  luminanceMargin?: number;
  /**
   * A further multiple for colour and material changes on metal finishes (default 1): underwater,
   * metal mirrors the dark water around it, so a repaint or a swap from one metal to another
   * barely changes its brightness on screen (LI7).
   */
  metalMargin?: number;
  /**
   * Plan the renderer's whole neighbourhood round a shadow, reflection or lamp-light difference
   * (generate.ts NEIGHBOURHOOD) rather than half its object's size. The renderer takes every
   * visible change there into the difference's hit area, so in a busy scene a neighbouring
   * difference's change made their hit areas overlap (L10).
   */
  planNeighbourhood?: true;
  /**
   * A lit lamp only ever goes out (a light difference): it is never moved, turned, scaled,
   * swapped or removed. Any of those shifts its light on everything pale around it, far beyond
   * the lamp's neighbourhood, which validation counts as an undeclared change (V6).
   */
  litLampsOnlyDim?: true;
  /**
   * In Classic mode, the smallest estimated box (width × height, viewBox units²) an object may
   * have to carry a difference judged by its changed pixels: on anything smaller the change
   * doesn't reach the pixels validation needs (LI7).
   */
  classicMinArea?: Partial<Record<DifferenceKind, number>>;
  /**
   * Difference kinds the theme can't show (DR4): underwater there is no still water to reflect
   * in, so no reflection differences, and a beacon's light carries too far to put one out.
   */
  excludedKinds?: readonly DifferenceKind[];
}

/** Size of each detail part, metres (used to check a detail is big enough to see). */
export const PART_SIZE: Record<DetailPart, number> = {
  parasol: 2.0,
  umbrella: 1.0,
  hat: 0.3,
  glasses: 0.16,
  bag: 0.38,
  scarf: 0.3,
  cup: 0.12,
  bird: 0.22,
  book: 0.24,
  ball: 0.22,
  fish: 0.3,
  starfish: 0.22,
  torch: 0.28,
};
