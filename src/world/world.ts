/**
 * Pure, deterministic layout of the journey map (PRD JM1, ADR-0007). No three.js here, so the
 * Level list and Home can use stop and region data without loading 3D code.
 *
 * World units: x runs across the map, z runs along the journey. Level 1 sits near z = 0 and the
 * path climbs to z = -MAP_LENGTH. y is up.
 */
import { LEVEL_COUNT, TIERS } from '../generator/constants';
import { createRng } from '../generator/prng';
import { round } from '../generator/hash';
import type { TierId } from '../generator/types';

export const MAP_HALF_WIDTH = 78;
export const MAP_LENGTH = 720;
/** Extra land beyond the first and last stop. */
export const MAP_END_PADDING = 24;
export const PATH_AMPLITUDE = 48;
export const PATH_PERIOD = 144;
export const PATH_HALF_WIDTH = 1.6;

export const MAP_BOUNDS = {
  minX: -MAP_HALF_WIDTH,
  maxX: MAP_HALF_WIDTH,
  minZ: -MAP_LENGTH - MAP_END_PADDING,
  maxZ: MAP_END_PADDING,
} as const;

export interface RegionDef {
  tier: TierId;
  name: string;
  /** Landscape description (JM1). */
  landscape: string;
  /** z range covered by the region (zStart > zEnd since the path runs toward −z). */
  zStart: number;
  zEnd: number;
  ground: string;
  groundAlt: string;
  /** Terrain roughness away from the path. */
  relief: number;
}

const REGION_STYLE = [
  {
    tier: 'easy',
    name: 'Sunny Meadows',
    landscape: 'meadows & villages',
    ground: '#8fd16a',
    groundAlt: '#b5e48c',
    relief: 1.6,
  },
  {
    tier: 'medium',
    name: 'Whispering Woods',
    landscape: 'forest & rivers',
    ground: '#4f9d4a',
    groundAlt: '#76b852',
    relief: 3,
  },
  {
    tier: 'hard',
    name: 'Craggy Peaks',
    landscape: 'mountains',
    ground: '#9a8f7d',
    groundAlt: '#c9c1b1',
    relief: 11,
  },
  {
    tier: 'extreme',
    name: 'Fire & Frost Wastes',
    landscape: 'volcanic / frozen wastes',
    ground: '#5c4b4b',
    groundAlt: '#dbe9f4',
    relief: 7,
  },
] as const;

/** z of the borders between regions: halfway between the last stop of one tier and the first of the next. */
function regionBorders(): [number, number, number] {
  const s = stopPositions();
  const mid = (a: number) => (s[a - 1]!.z + s[a]!.z) / 2;
  return [mid(TIERS[0]!.last), mid(TIERS[1]!.last), mid(TIERS[2]!.last)];
}

let cachedRegions: RegionDef[] | null = null;
function regions(): RegionDef[] {
  if (!cachedRegions) {
    const b = regionBorders();
    const edges = [MAP_BOUNDS.maxZ, ...b, MAP_BOUNDS.minZ];
    cachedRegions = REGION_STYLE.map((r, i) => ({ ...r, zStart: edges[i]!, zEnd: edges[i + 1]! }));
  }
  return cachedRegions;
}

export function regionIndexAtZ(z: number): number {
  const b = regionBorders();
  let i = 0;
  while (i < 3 && z < b[i]!) i++;
  return i;
}

export function regionForLevel(level: number): RegionDef {
  const i = TIERS.findIndex((t) => level >= t.first && level <= t.last);
  return regions()[Math.max(0, i)]!;
}

/** x of the path centre line at depth z. The path is single-valued in z (a serpentine). */
export function pathX(z: number): number {
  const s = -z;
  // Slightly varying amplitude so the switchbacks don't look mechanical.
  const amp = PATH_AMPLITUDE * (0.82 + 0.18 * Math.sin(s / 97));
  return amp * Math.sin((2 * Math.PI * s) / PATH_PERIOD);
}

function pathSlope(z: number): number {
  const e = 0.01;
  return (pathX(z + e) - pathX(z - e)) / (2 * e);
}

/** Approximate horizontal distance from (x, z) to the path centre line. */
export function distanceToPath(x: number, z: number): number {
  const k = pathSlope(z);
  return Math.abs(x - pathX(z)) / Math.sqrt(1 + k * k);
}

const PATH_SAMPLES = 4000;
let cachedStops: Array<{ x: number; z: number }> | null = null;
let cachedPath: Array<{ x: number; z: number }> | null = null;

/** The path as a dense polyline from level 1 to level 200. */
export function pathPolyline(): ReadonlyArray<{ x: number; z: number }> {
  if (!cachedPath) {
    cachedPath = [];
    for (let i = 0; i <= PATH_SAMPLES; i++) {
      const z = -(i / PATH_SAMPLES) * MAP_LENGTH;
      cachedPath.push({ x: pathX(z), z });
    }
  }
  return cachedPath;
}

/** Stop positions (on the ground plane), evenly spaced by arc length, in level order (JM1). */
export function stopPositions(): ReadonlyArray<{ x: number; z: number }> {
  if (cachedStops) return cachedStops;
  const pts = pathPolyline();
  const cumulative = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    cumulative.push(cumulative[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = cumulative[cumulative.length - 1]!;
  const start = total * 0.01;
  const end = total * 0.99;
  const stops: Array<{ x: number; z: number }> = [];
  let j = 0;
  for (let n = 0; n < LEVEL_COUNT; n++) {
    const target = start + ((end - start) * n) / (LEVEL_COUNT - 1);
    while (j < cumulative.length - 2 && cumulative[j + 1]! < target) j++;
    const a = pts[j]!;
    const b = pts[j + 1]!;
    const f = (target - cumulative[j]!) / (cumulative[j + 1]! - cumulative[j]!);
    stops.push({ x: round(a.x + (b.x - a.x) * f, 3), z: round(a.z + (b.z - a.z) * f, 3) });
  }
  cachedStops = stops;
  return stops;
}

export function stopPosition(level: number): { x: number; z: number } {
  const p = stopPositions()[level - 1];
  if (!p) throw new RangeError(`No stop for level ${level}`);
  return p;
}

/** Arc-length spacing between consecutive stops (≈ world units). */
export function stopSpacing(): number {
  const s = stopPositions();
  const a = s[0]!;
  const b = s[1]!;
  return Math.hypot(b.x - a.x, b.z - a.z);
}

// --- Terrain -------------------------------------------------------------------------------

const NOISE_SIZE = 256;
const noiseTable: number[] = (() => {
  const rng = createRng('spot-the-difference/terrain');
  return Array.from({ length: NOISE_SIZE * NOISE_SIZE }, () => rng.next());
})();

function lattice(ix: number, iz: number): number {
  const x = ((ix % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE;
  const z = ((iz % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE;
  return noiseTable[z * NOISE_SIZE + x]!;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1]. */
export function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = lattice(ix, iz);
  const b = lattice(ix + 1, iz);
  const c = lattice(ix, iz + 1);
  const d = lattice(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

export function fbm(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** Blend factor 0–1 of region `i` at depth z, with soft borders between regions. */
function regionRelief(z: number): number {
  const rs = regions();
  const i = regionIndexAtZ(z);
  const here = rs[i]!;
  // Blend over 20 units either side of each border.
  const toNext = z - here.zEnd;
  const fromPrev = here.zStart - z;
  if (i < 3 && toNext < 20)
    return here.relief + (rs[i + 1]!.relief - here.relief) * (0.5 - toNext / 40);
  if (i > 0 && fromPrev < 20)
    return here.relief + (rs[i - 1]!.relief - here.relief) * (0.5 - fromPrev / 40);
  return here.relief;
}

/** Terrain height at (x, z). The path corridor and stop pads are kept nearly flat. */
export function terrainHeight(x: number, z: number): number {
  const relief = regionRelief(z);
  const base = fbm(x / 22, z / 22) * relief;
  const ridges = Math.pow(fbm(x / 40 + 31, z / 40 + 17, 3), 2) * relief * 1.4;
  const d = distanceToPath(x, z);
  // 0 on the path, rising to 1 by ~14 units away.
  const away = smooth(Math.max(0, Math.min(1, (d - PATH_HALF_WIDTH - 2) / 12)));
  const pathLevel = fbm(x / 60, z / 60, 2) * 1.2;
  // Edges of the map rise so the world feels enclosed.
  const edge = Math.max(0, Math.abs(x) - (MAP_HALF_WIDTH - 14)) ** 1.5 * 0.35;
  return pathLevel + (base + ridges) * away + edge;
}

/** The four regions in path order (JM1). Declared last: it depends on the stop layout above. */
export const REGIONS: readonly RegionDef[] = regions();
