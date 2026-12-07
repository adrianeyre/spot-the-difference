/**
 * Pure, deterministic scenery layout for the journey map (PRD JM4, JM12, ADR-0007): which CC0
 * scenery models exist, where every instance goes, and the water bodies. No three.js here; the
 * renderer is src/map/scenery/Scenery.tsx and the models are built by scripts/build-scenery.mjs.
 */
import { TIERS } from '../generator/constants';
import { round } from '../generator/hash';
import { createRng, type Rng } from '../generator/prng';
import type { TierId } from '../generator/types';
import {
  MAP_BOUNDS,
  MAP_HALF_WIDTH,
  PATH_HALF_WIDTH,
  REGIONS,
  distanceToPath,
  pathX,
  stopPositions,
  stopSpacing,
  terrainHeight,
  valueNoise,
} from './world';

/** Scenery zones: one per region, with the Extremely Hard wastes split into two halves. */
export type SceneryZone = 'meadows' | 'forest' | 'mountains' | 'volcanic' | 'frozen';

export const SCENERY_ZONES: readonly SceneryZone[] = [
  'meadows',
  'forest',
  'mountains',
  'volcanic',
  'frozen',
];

const ZONE_TIER: Record<SceneryZone, TierId> = {
  meadows: 'easy',
  forest: 'medium',
  mountains: 'hard',
  volcanic: 'extreme',
  frozen: 'extreme',
};

/** How the renderer shades an asset: `glow` makes ember-coloured vertices emissive. */
export type ScenerySurface = 'matte' | 'glossy' | 'glow';

export interface SceneryAsset {
  id: string;
  title: string;
  /** Paths relative to the site base URL (files live under public/). */
  lod0: string;
  lod1: string;
  zones: readonly SceneryZone[];
  tiers: readonly TierId[];
  /** Uniform scale range applied to the normalised model. */
  scale: readonly [number, number];
  /** Horizontal radius (world units) at scale 1. */
  footprint: number;
  /** Random rotation about y is allowed (fences and signposts are aligned to the path instead). */
  rotate: boolean;
  castShadow: boolean;
  /** Still drawn in far (LOD 1) chunks; tiny ground cover is dropped there. */
  far: boolean;
  surface: ScenerySurface;
}

type AssetSpec = Omit<SceneryAsset, 'lod0' | 'lod1' | 'tiers'>;

const SPECS = [
  // footprints come from the `pnpm assets:scenery` report
  {
    id: 'tree-oak',
    title: 'Oak tree',
    zones: ['meadows', 'forest'],
    scale: [0.85, 1.2],
    footprint: 1.09,
  },
  {
    id: 'tree-round',
    title: 'Round tree',
    zones: ['meadows', 'forest'],
    scale: [0.85, 1.2],
    footprint: 0.93,
  },
  {
    id: 'tree-detailed',
    title: 'Leafy tree',
    zones: ['meadows', 'forest'],
    scale: [0.85, 1.25],
    footprint: 1.35,
  },
  { id: 'tree-fat', title: 'Bushy tree', zones: ['meadows'], scale: [0.8, 1.15], footprint: 1.05 },
  {
    id: 'tree-autumn',
    title: 'Autumn birch',
    zones: ['forest'],
    scale: [0.85, 1.15],
    footprint: 1.12,
  },
  {
    id: 'pine-tall',
    title: 'Tall pine',
    zones: ['forest', 'mountains'],
    scale: [0.8, 1.25],
    footprint: 0.9,
  },
  {
    id: 'pine-round',
    title: 'Round pine',
    zones: ['forest', 'mountains'],
    scale: [0.8, 1.2],
    footprint: 0.97,
  },
  {
    id: 'pine-small',
    title: 'Small pine',
    zones: ['mountains'],
    scale: [0.8, 1.3],
    footprint: 0.78,
  },
  {
    id: 'pine-snowy',
    title: 'Snowy pine',
    zones: ['mountains', 'frozen'],
    scale: [0.8, 1.2],
    footprint: 1.49,
  },
  {
    id: 'pine-snowy-small',
    title: 'Small snowy pine',
    zones: ['frozen'],
    scale: [0.8, 1.2],
    footprint: 1.02,
  },
  { id: 'tree-dead', title: 'Dead tree', zones: ['frozen'], scale: [0.8, 1.15], footprint: 0.84 },
  {
    id: 'tree-burnt',
    title: 'Burnt tree',
    zones: ['volcanic'],
    scale: [0.8, 1.2],
    footprint: 1.51,
    surface: 'glow',
  },
  {
    id: 'tree-snag',
    title: 'Charred stump',
    zones: ['volcanic'],
    scale: [0.8, 1.3],
    footprint: 0.63,
  },
  { id: 'bush', title: 'Bush', zones: ['meadows', 'forest'], scale: [0.8, 1.3], footprint: 0.75 },
  {
    id: 'bush-large',
    title: 'Large bush',
    zones: ['meadows', 'forest'],
    scale: [0.8, 1.2],
    footprint: 1.08,
  },
  {
    id: 'grass-tuft',
    title: 'Grass tuft',
    zones: ['meadows', 'forest', 'mountains'],
    scale: [0.8, 1.4],
    footprint: 0.59,
    castShadow: false,
    far: false,
  },
  {
    id: 'flowers-red',
    title: 'Red flowers',
    zones: ['meadows'],
    scale: [0.8, 1.3],
    footprint: 0.35,
    castShadow: false,
    far: false,
  },
  {
    id: 'flowers-yellow',
    title: 'Yellow flowers',
    zones: ['meadows'],
    scale: [0.8, 1.3],
    footprint: 0.53,
    castShadow: false,
    far: false,
  },
  {
    id: 'flowers-purple',
    title: 'Purple flowers',
    zones: ['meadows'],
    scale: [0.8, 1.3],
    footprint: 0.42,
    castShadow: false,
    far: false,
  },
  {
    id: 'mushrooms',
    title: 'Mushrooms',
    zones: ['forest'],
    scale: [0.8, 1.4],
    footprint: 0.32,
    castShadow: false,
    far: false,
  },
  {
    id: 'rock-mossy',
    title: 'Mossy rock',
    zones: ['meadows', 'forest'],
    scale: [0.6, 1.1],
    footprint: 1.29,
  },
  {
    id: 'boulder',
    title: 'Boulder',
    zones: ['mountains', 'frozen'],
    scale: [0.7, 1.4],
    footprint: 1.32,
  },
  { id: 'rock-tall', title: 'Tall rock', zones: ['mountains'], scale: [0.7, 1.3], footprint: 1.41 },
  {
    id: 'rock-small',
    title: 'Small rock',
    zones: ['meadows', 'forest', 'mountains', 'frozen'],
    scale: [0.7, 1.5],
    footprint: 0.55,
    castShadow: false,
    far: false,
  },
  {
    id: 'lava-rock',
    title: 'Lava rock',
    zones: ['volcanic'],
    scale: [0.7, 1.4],
    footprint: 1.13,
    surface: 'glow',
  },
  {
    id: 'cinder-rock',
    title: 'Cinder rock',
    zones: ['volcanic'],
    scale: [0.7, 1.5],
    footprint: 0.71,
    castShadow: false,
    far: false,
    surface: 'glow',
  },
  {
    id: 'ice-shards',
    title: 'Ice shards',
    zones: ['frozen'],
    scale: [0.7, 1.3],
    footprint: 1.7,
    surface: 'glossy',
  },
  {
    id: 'crystals',
    title: 'Crystals',
    zones: ['mountains'],
    scale: [0.7, 1.2],
    footprint: 1.47,
    surface: 'glossy',
  },
  {
    id: 'snow-pile',
    title: 'Snow drift',
    zones: ['mountains', 'frozen'],
    scale: [0.8, 1.5],
    footprint: 0.99,
    castShadow: false,
  },
  { id: 'log', title: 'Fallen log', zones: ['forest'], scale: [0.8, 1.2], footprint: 1.05 },
  {
    id: 'stump',
    title: 'Tree stump',
    zones: ['meadows', 'forest'],
    scale: [0.8, 1.3],
    footprint: 0.49,
    far: false,
  },
  {
    id: 'log-stack',
    title: 'Log pile',
    zones: ['forest', 'meadows'],
    scale: [0.9, 1.1],
    footprint: 0.99,
  },
  {
    id: 'fence',
    title: 'Fence',
    zones: ['meadows'],
    scale: [1, 1],
    footprint: 1.2,
    rotate: false,
    castShadow: false,
  },
  {
    id: 'barrel',
    title: 'Barrel',
    zones: ['meadows'],
    scale: [0.9, 1.1],
    footprint: 0.35,
    far: false,
    castShadow: false,
  },
  {
    id: 'crate',
    title: 'Crate',
    zones: ['meadows'],
    scale: [0.9, 1.15],
    footprint: 0.54,
    far: false,
    castShadow: false,
  },
  {
    id: 'signpost',
    title: 'Signpost',
    zones: ['meadows'],
    scale: [0.95, 1.05],
    footprint: 0.36,
    rotate: false,
    far: false,
    castShadow: false,
  },
] as const satisfies ReadonlyArray<
  Pick<AssetSpec, 'id' | 'title' | 'zones' | 'scale' | 'footprint'> & Partial<AssetSpec>
>;

export type SceneryAssetId = (typeof SPECS)[number]['id'];

/** The scenery catalogue (JM4), in a stable order. */
export const SCENERY_ASSETS: readonly SceneryAsset[] = SPECS.map(
  (s: Pick<AssetSpec, 'id' | 'title' | 'zones' | 'scale' | 'footprint'> & Partial<AssetSpec>) => ({
    rotate: true,
    castShadow: true,
    far: true,
    surface: 'matte' as const,
    ...s,
    lod0: `assets/scenery/${s.id}.glb`,
    lod1: `assets/scenery/${s.id}.lod1.glb`,
    tiers: [...new Set(s.zones.map((z) => ZONE_TIER[z]))],
  }),
);

const ASSET_BY_ID = new Map(SCENERY_ASSETS.map((a) => [a.id, a]));

export function sceneryAsset(id: SceneryAssetId): SceneryAsset {
  return ASSET_BY_ID.get(id)!;
}

// --- Zones ---------------------------------------------------------------------------------

/** z of the border between the volcanic (first) and frozen (second) halves of the wastes. */
export const WASTES_SPLIT_Z: number = (() => {
  const s = stopPositions();
  const lastVolcanic = TIERS[3]!.first + 24; // levels 151–175 volcanic, 176–200 frozen
  return round((s[lastVolcanic - 1]!.z + s[lastVolcanic]!.z) / 2, 3);
})();

export interface ZoneRange {
  zone: SceneryZone;
  region: number;
  /** zStart > zEnd, like RegionDef. */
  zStart: number;
  zEnd: number;
}

export const ZONE_RANGES: readonly ZoneRange[] = [
  { zone: 'meadows', region: 0, zStart: REGIONS[0]!.zStart, zEnd: REGIONS[0]!.zEnd },
  { zone: 'forest', region: 1, zStart: REGIONS[1]!.zStart, zEnd: REGIONS[1]!.zEnd },
  { zone: 'mountains', region: 2, zStart: REGIONS[2]!.zStart, zEnd: REGIONS[2]!.zEnd },
  { zone: 'volcanic', region: 3, zStart: REGIONS[3]!.zStart, zEnd: WASTES_SPLIT_Z },
  { zone: 'frozen', region: 3, zStart: WASTES_SPLIT_Z, zEnd: REGIONS[3]!.zEnd },
];

export function sceneryZoneAt(z: number): SceneryZone {
  for (const r of ZONE_RANGES) if (z > r.zEnd) return r.zone;
  return 'frozen';
}

// --- Shared constraints --------------------------------------------------------------------

/** Scenery centres stay at least this far from the path centre line. */
export const PATH_CLEARANCE = PATH_HALF_WIDTH + 1.2;
/** …and at least this far from every stop (the landmark pad). */
export const STOP_CLEARANCE = 3.6;
/** Keep clear of the very edge of the map. */
const EDGE_MARGIN = 3;

const STOPS = stopPositions();

function nearStop(x: number, z: number, clearance: number): boolean {
  // Stops are sorted by descending z; only those within `clearance` in z can be close.
  let lo = 0;
  let hi = STOPS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (STOPS[mid]!.z > z + clearance) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < STOPS.length && STOPS[i]!.z >= z - clearance; i++) {
    const s = STOPS[i]!;
    if (Math.hypot(s.x - x, s.z - z) < clearance) return true;
  }
  return false;
}

function inBounds(x: number, z: number, margin: number): boolean {
  return (
    x > MAP_BOUNDS.minX + margin &&
    x < MAP_BOUNDS.maxX - margin &&
    z > MAP_BOUNDS.minZ + margin &&
    z < MAP_BOUNDS.maxZ - margin
  );
}

const smoothstep = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

// --- Water ---------------------------------------------------------------------------------

export interface RiverPoint {
  x: number;
  y: number;
  z: number;
  halfWidth: number;
}

export interface River {
  kind: 'river';
  id: string;
  zone: SceneryZone;
  /** Centre line from source to mouth. */
  points: readonly RiverPoint[];
}

export interface Pool {
  kind: 'pond' | 'ice' | 'lava';
  id: string;
  zone: SceneryZone;
  centre: { x: number; z: number };
  /** Flat surface height. */
  y: number;
  /** Largest distance from the centre to the outline. */
  radius: number;
  /** Closed outline (world x/z), counter-clockwise seen from above. */
  outline: ReadonlyArray<{ x: number; z: number }>;
}

export type WaterBody = River | Pool;

function zoneRange(zone: SceneryZone): ZoneRange {
  return ZONE_RANGES.find((r) => r.zone === zone)!;
}

function buildRiver(rng: Rng): River {
  const { zStart, zEnd } = zoneRange('forest');
  const side = rng.chance(0.5) ? 1 : -1;
  const phase = rng.range(0, Math.PI * 2);
  const edgeX = side * (MAP_HALF_WIDTH - 9);
  const points: RiverPoint[] = [];
  const z0 = zStart - 4;
  const z1 = zEnd + 4;
  const blend = 34;
  for (let z = z0; z >= z1; z -= 2.5) {
    const e = 0.01;
    const k = (pathX(z + e) - pathX(z - e)) / (2 * e);
    const halfWidth = 1.5 + 0.5 * Math.sin(z / 29 + phase * 1.7);
    // Perpendicular distance from the path, converted to an x offset on this side.
    const d = PATH_HALF_WIDTH + 4.6 + halfWidth + 2.2 * (1 + Math.sin(z / 19 + phase));
    let x = pathX(z) + side * d * Math.sqrt(1 + k * k);
    // Clamp toward the map edge (always away from the path, so it stays clear).
    x = side > 0 ? Math.min(x, MAP_HALF_WIDTH - 9) : Math.max(x, -(MAP_HALF_WIDTH - 9));
    if (side > 0 ? x < pathX(z) : x > pathX(z)) x = edgeX;
    // Rise in from the map edge at the start, and leave toward it at the end.
    const t = Math.min(1, (z0 - z) / blend, (z - z1) / blend);
    const s = t * t * (3 - 2 * t);
    x = edgeX + (x - edgeX) * s;
    const across = [-halfWidth, 0, halfWidth].map((o) => terrainHeight(x + o, z));
    const y = Math.max(...across) + 0.06;
    points.push({ x: round(x, 3), y: round(y, 3), z: round(z, 3), halfWidth: round(halfWidth, 3) });
  }
  return { kind: 'river', id: 'forest-river', zone: 'forest', points };
}

function buildPool(
  rng: Rng,
  kind: Pool['kind'],
  id: string,
  zone: SceneryZone,
  radiusRange: [number, number],
  avoid: readonly Pool[],
): Pool {
  const { zStart, zEnd } = zoneRange(zone);
  let best: { x: number; z: number; r: number; score: number } | null = null;
  for (let i = 0; i < 80; i++) {
    const r = rng.range(radiusRange[0], radiusRange[1]);
    const z = rng.range(zEnd + r + 6, zStart - r - 6);
    const x = rng.range(-(MAP_HALF_WIDTH - 14 - r), MAP_HALF_WIDTH - 14 - r);
    const dp = distanceToPath(x, z);
    if (dp < r + PATH_HALF_WIDTH + 3.5 || dp > r + 16) continue;
    if (nearStop(x, z, r + STOP_CLEARANCE + 1.5)) continue;
    if (avoid.some((p) => Math.hypot(p.centre.x - x, p.centre.z - z) < p.radius + r + 8)) continue;
    let lo = Infinity;
    let hi = -Infinity;
    for (let a = 0; a < 8; a++) {
      const h = terrainHeight(x + Math.cos(a) * r, z + Math.sin(a) * r);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    const score = hi - lo;
    if (!best || score < best.score) best = { x, z, r, score };
  }
  if (!best) throw new Error(`No room for ${id}`);
  const { x, z, r } = best;
  const outline: Array<{ x: number; z: number }> = [];
  const wobble = rng.range(0, Math.PI * 2);
  const n = 28;
  let radius = 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.86 + 0.1 * Math.sin(a * 2 + wobble) + 0.06 * Math.sin(a * 3 - wobble * 1.3));
    radius = Math.max(radius, rr);
    const px = x + Math.cos(a) * rr;
    const pz = z - Math.sin(a) * rr;
    outline.push({ x: round(px, 3), z: round(pz, 3) });
    sum += terrainHeight(x + Math.cos(a) * rr * 0.6, z - Math.sin(a) * rr * 0.6);
    count++;
  }
  sum += terrainHeight(x, z) * 2;
  count += 2;
  // A little above the average ground: the rim pokes through as a natural shoreline.
  const y = sum / count + (kind === 'lava' ? 0.04 : 0.12);
  return {
    kind,
    id,
    zone,
    centre: { x: round(x, 3), z: round(z, 3) },
    y: round(y, 3),
    radius: round(radius, 3),
    outline,
  };
}

function buildWater(): WaterBody[] {
  const rng = createRng('spot-the-difference/scenery/water');
  const pools: Pool[] = [];
  pools.push(buildPool(rng.fork('pond-1'), 'pond', 'meadow-pond-1', 'meadows', [3.6, 5], pools));
  pools.push(buildPool(rng.fork('pond-2'), 'pond', 'meadow-pond-2', 'meadows', [3, 4.2], pools));
  pools.push(buildPool(rng.fork('ice'), 'ice', 'frozen-lake', 'frozen', [9, 11.5], pools));
  pools.push(buildPool(rng.fork('lava'), 'lava', 'lava-pool', 'volcanic', [6, 7.5], pools));
  return [buildRiver(rng.fork('river')), ...pools];
}

/** Rivers, ponds, the frozen lake and the lava pool (JM1, JM4), as data for the renderer. */
export const WATER_BODIES: readonly WaterBody[] = buildWater();

/** Distance from (x, z) to the nearest water edge; negative inside water. */
export function distanceToWater(x: number, z: number): number {
  let best = Infinity;
  for (const w of WATER_BODIES) {
    if (w.kind === 'river') {
      const pts = w.points;
      if (z > pts[0]!.z + 4 || z < pts[pts.length - 1]!.z - 4) continue;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!;
        const b = pts[i]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
        const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
        best = Math.min(best, d - (a.halfWidth + (b.halfWidth - a.halfWidth) * t));
      }
    } else {
      best = Math.min(best, Math.hypot(x - w.centre.x, z - w.centre.z) - w.radius);
    }
  }
  return best;
}

// --- Placements ----------------------------------------------------------------------------

export interface ScenePlacement {
  asset: SceneryAssetId;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
  zone: SceneryZone;
  /** Index into REGIONS. */
  region: number;
}

type Weighted = ReadonlyArray<readonly [SceneryAssetId, number]>;

interface Layer {
  assets: Weighted;
  count: number;
  /** Probability of keeping a candidate at (x, z), for clumping. */
  density?: (x: number, z: number) => number;
  /** Ground cover may sit closer to other things. */
  cover?: boolean;
}

const noise = (sx: number, ox: number) => (x: number, z: number) =>
  valueNoise(x / sx + ox, z / sx - ox);

const ZONE_LAYERS: Record<SceneryZone, Layer[]> = {
  meadows: [
    {
      assets: [
        ['tree-oak', 3],
        ['tree-round', 3],
        ['tree-fat', 2],
        ['tree-detailed', 1],
      ],
      count: 175,
      density: (x, z) => smoothstep(0.35, 0.75, noise(26, 3.1)(x, z)),
    },
    {
      assets: [
        ['bush', 3],
        ['bush-large', 1],
      ],
      count: 120,
      density: (x, z) => 0.3 + 0.7 * noise(14, 8.7)(x, z),
    },
    {
      assets: [
        ['rock-mossy', 1],
        ['rock-small', 2],
        ['stump', 1],
      ],
      count: 55,
    },
    {
      assets: [
        ['flowers-red', 1],
        ['flowers-yellow', 1],
        ['flowers-purple', 1],
      ],
      count: 430,
      cover: true,
      density: (x, z) => smoothstep(0.4, 0.7, noise(9, 1.7)(x, z)),
    },
    { assets: [['grass-tuft', 1]], count: 320, cover: true },
  ],
  forest: [
    {
      assets: [
        ['pine-tall', 3],
        ['pine-round', 3],
        ['tree-detailed', 2],
        ['tree-round', 2],
        ['tree-oak', 1],
        ['tree-autumn', 1],
      ],
      count: 680,
      density: (x, z) => 0.25 + 0.75 * smoothstep(0.25, 0.6, noise(20, 5.3)(x, z)),
    },
    {
      assets: [
        ['bush', 2],
        ['bush-large', 1],
      ],
      count: 150,
    },
    {
      assets: [
        ['log', 3],
        ['stump', 3],
        ['log-stack', 1],
        ['rock-mossy', 2],
      ],
      count: 120,
    },
    { assets: [['rock-small', 1]], count: 50, cover: true },
    {
      assets: [['mushrooms', 1]],
      count: 130,
      cover: true,
      density: (x, z) => smoothstep(0.45, 0.7, noise(11, 2.2)(x, z)),
    },
    { assets: [['grass-tuft', 1]], count: 150, cover: true },
  ],
  mountains: [
    {
      assets: [
        ['pine-tall', 2],
        ['pine-round', 2],
        ['pine-small', 3],
        ['pine-snowy', 1],
      ],
      count: 320,
      density: (x, z) => smoothstep(0.3, 0.65, noise(24, 7.9)(x, z)),
    },
    {
      assets: [
        ['boulder', 3],
        ['rock-tall', 2],
      ],
      count: 220,
    },
    { assets: [['crystals', 1]], count: 30 },
    {
      assets: [
        ['rock-small', 3],
        ['grass-tuft', 2],
      ],
      count: 180,
      cover: true,
    },
    {
      assets: [['snow-pile', 1]],
      count: 60,
      cover: true,
      // Snow on the higher ground.
      density: (x, z) => smoothstep(7, 12, terrainHeight(x, z)),
    },
  ],
  volcanic: [
    {
      assets: [
        ['tree-burnt', 3],
        ['tree-snag', 2],
      ],
      count: 150,
      density: (x, z) => 0.3 + 0.7 * noise(18, 4.4)(x, z),
    },
    {
      assets: [['lava-rock', 1]],
      count: 150,
    },
    { assets: [['cinder-rock', 1]], count: 110, cover: true },
  ],
  frozen: [
    {
      assets: [
        ['pine-snowy', 3],
        ['pine-snowy-small', 3],
        ['tree-dead', 1],
      ],
      count: 260,
      density: (x, z) => 0.2 + 0.8 * smoothstep(0.3, 0.65, noise(22, 6.6)(x, z)),
    },
    {
      assets: [
        ['ice-shards', 2],
        ['boulder', 1],
      ],
      count: 110,
    },
    {
      assets: [
        ['snow-pile', 3],
        ['rock-small', 1],
      ],
      count: 150,
      cover: true,
    },
  ],
};

class Grid {
  private cells = new Map<string, Array<{ x: number; z: number; r: number }>>();
  constructor(private size = 4) {}
  private key(ix: number, iz: number) {
    return `${ix},${iz}`;
  }
  add(x: number, z: number, r: number) {
    const k = this.key(Math.floor(x / this.size), Math.floor(z / this.size));
    const list = this.cells.get(k);
    if (list) list.push({ x, z, r });
    else this.cells.set(k, [{ x, z, r }]);
  }
  /** True if a circle at (x, z) radius r overlaps anything, with overlap factor f. */
  hits(x: number, z: number, r: number, f: number): boolean {
    const ix = Math.floor(x / this.size);
    const iz = Math.floor(z / this.size);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        for (const o of this.cells.get(this.key(ix + dx, iz + dz)) ?? []) {
          if (Math.hypot(o.x - x, o.z - z) < (o.r + r) * f) return true;
        }
      }
    return false;
  }
}

interface PlaceContext {
  out: ScenePlacement[];
  solids: Grid;
  cover: Grid;
}

/** Validates and records one placement; returns false if (x, z) is not allowed. */
function tryPlace(
  ctx: PlaceContext,
  id: SceneryAssetId,
  x: number,
  z: number,
  scale: number,
  rotationY: number,
  zone: SceneryZone,
  isCover: boolean,
): boolean {
  const asset = sceneryAsset(id);
  const r = asset.footprint * scale;
  if (!inBounds(x, z, EDGE_MARGIN)) return false;
  if (Math.abs(x) > MAP_HALF_WIDTH - EDGE_MARGIN - r * 0.5) return false;
  if (sceneryZoneAt(z) !== zone) return false;
  if (distanceToPath(x, z) < PATH_CLEARANCE + r * 0.5) return false;
  if (nearStop(x, z, STOP_CLEARANCE + r * 0.5)) return false;
  if (distanceToWater(x, z) < r * 0.6 + 0.4) return false;
  if (isCover) {
    if (ctx.solids.hits(x, z, r, 0.55) || ctx.cover.hits(x, z, r, 0.7)) return false;
  } else if (ctx.solids.hits(x, z, r, 0.8)) return false;
  // Sit on the lowest ground under the footprint so nothing floats on slopes.
  let y = terrainHeight(x, z);
  const o = r * 0.5;
  for (const [dx, dz] of [
    [o, 0],
    [-o, 0],
    [0, o],
    [0, -o],
  ] as const) {
    y = Math.min(y, terrainHeight(x + dx, z + dz));
  }
  (isCover ? ctx.cover : ctx.solids).add(x, z, r);
  ctx.out.push({
    asset: id,
    x: round(x, 3),
    y: round(y - 0.03 * scale, 3),
    z: round(z, 3),
    rotationY: round(rotationY, 3),
    scale: round(scale, 3),
    zone,
    region: zoneRange(zone).region,
  });
  return true;
}

function randomScale(rng: Rng, id: SceneryAssetId): number {
  const [lo, hi] = sceneryAsset(id).scale;
  return rng.range(lo, hi);
}

/** Fences, barrels, crates and a signpost beside some meadow stops ("villages"). */
function placeVillages(ctx: PlaceContext, rng: Rng) {
  const tier = TIERS[0]!;
  for (let level = tier.first + 2; level <= tier.last; level += 5) {
    const stop = STOPS[level - 1]!;
    const e = 0.01;
    const k = (pathX(stop.z + e) - pathX(stop.z - e)) / (2 * e);
    // Unit tangent (toward −z) and normal of the path at the stop.
    const len = Math.sqrt(1 + k * k);
    const tx = -k / len;
    const tz = -1 / len;
    const side = rng.chance(0.5) ? 1 : -1;
    const nx = -tz * side;
    const nz = tx * side;
    const heading = Math.atan2(-tz, tx);
    // Signpost by the path, halfway to the next stop, facing the path.
    const sd = PATH_CLEARANCE + 0.5;
    const along = stopSpacing() / 2;
    tryPlace(
      ctx,
      'signpost',
      stop.x + tx * along - nx * sd,
      stop.z + tz * along - nz * sd,
      randomScale(rng, 'signpost'),
      heading,
      'meadows',
      false,
    );
    // A fence run parallel to the path, behind the landmark.
    const offset = rng.range(6.5, 8);
    const segments = rng.int(3, 5);
    const segLen = 2.4 * 0.96;
    const start = -((segments - 1) * segLen) / 2;
    for (let i = 0; i < segments; i++) {
      const a = start + i * segLen;
      tryPlace(
        ctx,
        'fence',
        stop.x + nx * offset + tx * a,
        stop.z + nz * offset + tz * a,
        1,
        heading,
        'meadows',
        false,
      );
    }
    // Barrels and crates by the end of the fence.
    const props = rng.int(1, 3);
    for (let i = 0; i < props; i++) {
      const id: SceneryAssetId = rng.chance(0.5) ? 'barrel' : 'crate';
      const a = -start + 1.8 + rng.range(0, 1.4);
      const o = offset - rng.range(0.9, 1.8);
      tryPlace(
        ctx,
        id,
        stop.x + nx * o + tx * a,
        stop.z + nz * o + tz * a,
        randomScale(rng, id),
        rng.range(0, Math.PI * 2),
        'meadows',
        false,
      );
    }
  }
}

/** Rocks, bushes and reeds along the river banks and around the pools. */
function placeShores(ctx: PlaceContext, rng: Rng) {
  for (const w of WATER_BODIES) {
    const ring: Array<{ x: number; z: number; nx: number; nz: number }> = [];
    if (w.kind === 'river') {
      for (let i = 1; i < w.points.length; i++) {
        const a = w.points[i - 1]!;
        const b = w.points[i]!;
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const nx = -(b.z - a.z) / l;
        const nz = (b.x - a.x) / l;
        for (const s of [1, -1]) {
          ring.push({
            x: a.x + nx * s * a.halfWidth,
            z: a.z + nz * s * a.halfWidth,
            nx: nx * s,
            nz: nz * s,
          });
        }
      }
    } else {
      for (const p of w.outline) {
        const dx = p.x - w.centre.x;
        const dz = p.z - w.centre.z;
        const l = Math.hypot(dx, dz) || 1;
        ring.push({ x: p.x, z: p.z, nx: dx / l, nz: dz / l });
      }
    }
    const choices: Weighted =
      w.kind === 'lava'
        ? [
            ['lava-rock', 2],
            ['cinder-rock', 1],
          ]
        : w.kind === 'ice'
          ? [
              ['ice-shards', 1],
              ['snow-pile', 2],
              ['rock-small', 1],
            ]
          : w.zone === 'forest'
            ? [
                ['rock-mossy', 1],
                ['rock-small', 2],
                ['bush', 2],
                ['grass-tuft', 3],
              ]
            : [
                ['rock-small', 2],
                ['grass-tuft', 3],
                ['flowers-yellow', 1],
                ['bush', 1],
              ];
    const count = w.kind === 'river' ? 110 : Math.round(w.radius * 4);
    let placed = 0;
    for (let attempt = 0; placed < count && attempt < count * 4; attempt++) {
      const p = rng.pick(ring);
      const [id] = rng.weighted(choices, (c) => c[1]);
      const scale = randomScale(rng, id);
      const d = sceneryAsset(id).footprint * scale * 0.6 + 0.5 + rng.range(0, 1.2);
      const x = p.x + p.nx * d;
      const z = p.z + p.nz * d;
      const cover = !sceneryAsset(id).castShadow;
      if (tryPlace(ctx, id, x, z, scale, rng.range(0, Math.PI * 2), w.zone, cover)) placed++;
    }
  }
}

/** Generates the scenery layout from scratch (deterministic; prefer `sceneryPlacements`). */
export function generateSceneryPlacements(): ScenePlacement[] {
  const rng = createRng('spot-the-difference/scenery');
  const ctx: PlaceContext = { out: [], solids: new Grid(), cover: new Grid() };
  placeVillages(ctx, rng.fork('villages'));
  placeShores(ctx, rng.fork('shores'));
  for (const range of ZONE_RANGES) {
    const zr = rng.fork(range.zone);
    for (const [li, layer] of ZONE_LAYERS[range.zone].entries()) {
      const lr = zr.fork(`layer-${li}`);
      let placed = 0;
      for (let attempt = 0; placed < layer.count && attempt < layer.count * 40; attempt++) {
        const x = lr.range(-MAP_HALF_WIDTH, MAP_HALF_WIDTH);
        const z = lr.range(range.zEnd, range.zStart);
        const [id] = lr.weighted(layer.assets, (a) => a[1]);
        const scale = randomScale(lr, id);
        const rot = lr.range(0, Math.PI * 2);
        const keep = lr.next();
        if (layer.density && keep > layer.density(x, z)) continue;
        if (tryPlace(ctx, id, x, z, scale, rot, range.zone, !!layer.cover)) placed++;
      }
    }
  }
  return ctx.out;
}

let cached: ScenePlacement[] | null = null;

/** Every scenery instance on the map, deterministic and cached (JM4). */
export function sceneryPlacements(): readonly ScenePlacement[] {
  cached ??= generateSceneryPlacements();
  return cached;
}
