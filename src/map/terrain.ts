import * as THREE from 'three';
import {
  MAP_BOUNDS,
  PATH_HALF_WIDTH,
  REGIONS,
  distanceToPath,
  fbm,
  pathPolyline,
  regionIndexAtZ,
  terrainHeight,
} from '../world/world';
import { WASTES_SPLIT_Z } from '../world/scenery';
import { track } from './resources';

const MARGIN = 30;

const C = (hex: string) => new THREE.Color(hex);
const PALETTE = {
  meadow: [C('#7cc95a'), C('#a6dc72'), C('#c7e98a')],
  forest: [C('#3f8a3e'), C('#5ea24a'), C('#2f6e35')],
  mountain: [C('#8d8574'), C('#a9a08c'), C('#6f6a5e')],
  volcanic: [C('#4a3a38'), C('#6b4a3f'), C('#2e2626')],
  frozen: [C('#e6f0f7'), C('#c9dcea'), C('#f7fbff')],
  snow: C('#f8fbff'),
  path: C('#d9c08f'),
  pathEdge: C('#b99a6a'),
};

function biome(z: number): (typeof PALETTE)['meadow'] {
  const i = regionIndexAtZ(z);
  if (i === 0) return PALETTE.meadow;
  if (i === 1) return PALETTE.forest;
  if (i === 2) return PALETTE.mountain;
  return z > WASTES_SPLIT_Z ? PALETTE.volcanic : PALETTE.frozen;
}

const tmp = new THREE.Color();
const tmpB = new THREE.Color();

/** Ground colour at a point: biome palette blended by noise, snow on high ground, worn by the path. */
export function groundColor(x: number, z: number, h: number, out: THREE.Color): THREE.Color {
  const pal = biome(z);
  const n = fbm(x / 9 + 40, z / 9 - 7, 3);
  out.copy(pal[0]!).lerp(pal[1]!, Math.min(1, Math.max(0, (n - 0.35) * 2.2)));
  const n2 = fbm(x / 3.1, z / 3.1, 2);
  out.lerp(pal[2]!, Math.max(0, n2 - 0.6) * 1.2);
  // Blend biomes across region borders so seams aren't hard lines.
  const other = biome(z - 14);
  if (other !== pal)
    out.lerp(tmpB.copy(other[0]!), Math.min(1, Math.max(0, fbm(x / 6, z / 6) - 0.45)));
  const region = regionIndexAtZ(z);
  if (region >= 2 && h > 9 + n * 3) out.lerp(PALETTE.snow, Math.min(1, (h - 9 - n * 3) / 3));
  const d = distanceToPath(x, z);
  if (d < PATH_HALF_WIDTH + 1.4)
    out.lerp(PALETTE.pathEdge, 0.55 * (1 - Math.max(0, d - PATH_HALF_WIDTH) / 1.4));
  return out;
}

/** Terrain mesh geometry with per-vertex colours (JM1: four regions in path order). */
export function buildTerrainGeometry(step: number): THREE.BufferGeometry {
  const minX = MAP_BOUNDS.minX - MARGIN;
  const maxX = MAP_BOUNDS.maxX + MARGIN;
  const minZ = MAP_BOUNDS.minZ - MARGIN;
  const maxZ = MAP_BOUNDS.maxZ + MARGIN;
  const nx = Math.ceil((maxX - minX) / step);
  const nz = Math.ceil((maxZ - minZ) / step);
  const positions = new Float32Array((nx + 1) * (nz + 1) * 3);
  const colors = new Float32Array((nx + 1) * (nz + 1) * 3);
  let p = 0;
  for (let iz = 0; iz <= nz; iz++) {
    const z = minZ + (iz / nz) * (maxZ - minZ);
    for (let ix = 0; ix <= nx; ix++) {
      const x = minX + (ix / nx) * (maxX - minX);
      const h = terrainHeight(x, z);
      positions[p] = x;
      positions[p + 1] = h;
      positions[p + 2] = z;
      groundColor(x, z, h, tmp);
      colors[p] = tmp.r;
      colors[p + 1] = tmp.g;
      colors[p + 2] = tmp.b;
      p += 3;
    }
  }
  const index: number[] = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return track(g);
}

/** The path as a ribbon laid on the terrain (JM1). */
export function buildPathGeometry(): THREE.BufferGeometry {
  const pts = pathPolyline().filter((_, i) => i % 2 === 0);
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const p = pts[i]!;
    const wobble = PATH_HALF_WIDTH * (0.92 + 0.16 * fbm(p.z / 5, 3));
    for (const side of [-1, 1]) {
      const x = p.x + nx * wobble * side;
      const z = p.z + nz * wobble * side;
      positions.push(x, terrainHeight(x, z) + 0.06, z);
      const shade = 0.9 + 0.1 * fbm(x / 1.5, z / 1.5);
      colors.push(PALETTE.path.r * shade, PALETTE.path.g * shade, PALETTE.path.b * shade);
    }
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return track(g);
}

export const REGION_COUNT = REGIONS.length;
