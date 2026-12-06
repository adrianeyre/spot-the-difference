/**
 * Builds a landmark's three.js model from its parameters (PRD JM2, JM3, JM5, ADR-0007).
 *
 * Conventions: the origin is the centre of the base at ground level, y is up and the front faces
 * +z (towards the map camera). Everything is modelled from primitives, lathes and extrusions, then
 * merged per surface so each landmark is a handful of meshes. Colour lives in vertex colours, so
 * the few PBR materials are shared by every landmark on the map.
 *
 * Deterministic: all small details come from a PRNG seeded with `params.detailSeed` (ADR-0003).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, type Rng } from '../../generator/prng';
import type {
  GlowKind,
  LandmarkParams,
  LandmarkProp,
  PropKind,
  RoofStyle,
} from '../../world/landmarks';

// --- Surfaces and shared materials ---------------------------------------------------------

/** A surface is one PBR material class; colour comes from vertex colours. */
type Surface = 'matte' | 'wood' | 'tile' | 'metal' | 'glass' | 'ice' | 'glow' | 'fire';

const GLOW: Record<GlowKind, { base: string; emissive: string; intensity: number }> = {
  warm: { base: '#ffd98a', emissive: '#ffa53a', intensity: 1.15 },
  magic: { base: '#d2c6ff', emissive: '#7b5cff', intensity: 1.9 },
  lava: { base: '#d9481a', emissive: '#ff4a10', intensity: 1.6 },
  ice: { base: '#c8f3ff', emissive: '#4fc8ff', intensity: 1.7 },
  jade: { base: '#a8f5cf', emissive: '#22c47e', intensity: 1.7 },
};
const FIRE = { base: '#ffd27a', emissive: '#ff6a12', intensity: 2.6 };

const materialCache = new Map<string, THREE.Material>();

function material(surface: Surface, glow: GlowKind): THREE.Material {
  const key = surface === 'glow' ? `glow:${glow}` : surface;
  const cached = materialCache.get(key);
  if (cached) return cached;
  let m: THREE.Material;
  switch (surface) {
    case 'matte':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
      break;
    case 'wood':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });
      break;
    case 'tile':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.02 });
      break;
    case 'metal':
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.88 });
      break;
    case 'glass':
      m = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.06,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        ior: 1.45,
      });
      break;
    case 'ice':
      m = new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.16,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        ior: 1.31,
        sheen: 0.4,
        sheenColor: new THREE.Color('#d8f4ff'),
        emissive: new THREE.Color('#2a6a8f'),
        emissiveIntensity: 0.22,
      });
      break;
    case 'glow': {
      const g = GLOW[glow];
      m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.4,
        metalness: 0,
        emissive: new THREE.Color(g.emissive),
        emissiveIntensity: g.intensity,
      });
      break;
    }
    case 'fire':
      m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.5,
        metalness: 0,
        emissive: new THREE.Color(FIRE.emissive),
        emissiveIntensity: FIRE.intensity,
      });
      break;
  }
  m.name = `landmark-${key}`;
  materialCache.set(key, m);
  return m;
}

/** Disposes the materials shared by every landmark. Call once when the map unmounts. */
export function disposeLandmarkMaterials(): void {
  for (const m of materialCache.values()) m.dispose();
  materialCache.clear();
}

/** Disposes a landmark's geometry. Materials are shared, see `disposeLandmarkMaterials`. */
export function disposeLandmark(group: THREE.Object3D): void {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

// --- Colours -------------------------------------------------------------------------------

type Colour = string | THREE.Color;

const C = {
  stoneDark: '#6f6a62',
  stone: '#a49d90',
  wood: '#8b5e3c',
  woodDark: '#5a3d2a',
  woodLight: '#b38b5d',
  straw: '#dcbc6a',
  soil: '#6b4a32',
  water: '#4f97c9',
  snow: '#f3f7fa',
  rock: '#8d8780',
  iron: '#44484e',
  cream: '#f3ead8',
  pine: '#3b7a48',
  leaves: ['#4f8f3a', '#5e9e44', '#3f7a34', '#6aa84f', '#78b04a'],
  flowers: ['#e84a5f', '#f6c445', '#f7f4ee', '#c86bd6', '#ff8a5c', '#5c8de8'],
  smoke: '#d9dadc',
} as const;

function col(c: Colour): THREE.Color {
  return typeof c === 'string' ? new THREE.Color(c) : c.clone();
}

/** k < 1 darkens, k > 1 lightens towards white. */
function shade(c: Colour, k: number): THREE.Color {
  const out = col(c);
  return k <= 1 ? out.multiplyScalar(k) : out.lerp(new THREE.Color('#ffffff'), Math.min(1, k - 1));
}

// --- Geometry kit --------------------------------------------------------------------------

type V3 = readonly [number, number, number];
interface Xf {
  p?: V3;
  r?: V3;
  s?: number | V3;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function toMatrix(t: Xf): THREE.Matrix4 {
  const p = t.p ?? [0, 0, 0];
  const r = t.r ?? [0, 0, 0];
  const s: V3 = typeof t.s === 'number' ? [t.s, t.s, t.s] : (t.s ?? [1, 1, 1]);
  return new THREE.Matrix4().compose(
    _p.set(p[0], p[1], p[2]),
    _q.setFromEuler(_e.set(r[0], r[1], r[2])),
    _s.set(s[0], s[1], s[2]),
  );
}

/** Deterministic hash of a position, for jittering vertices consistently across shared corners. */
function hash3(x: number, y: number, z: number, seed: number): number {
  let h = seed | 0;
  h ^= Math.imul(Math.round(x * 500), 73856093);
  h ^= Math.imul(Math.round(y * 500), 19349663);
  h ^= Math.imul(Math.round(z * 500), 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function jitter(geo: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setXYZ(
      i,
      x + (hash3(x, y, z, seed) - 0.5) * amount,
      y + (hash3(x, y, z, seed + 1) - 0.5) * amount,
      z + (hash3(x, y, z, seed + 2) - 0.5) * amount,
    );
  }
  return geo;
}

interface AddOptions {
  /** Faceted shading: per-face normals. */
  flat?: boolean;
  /** Vertex jitter amplitude (world units) for craggy rock and ice. */
  jitter?: number;
}

class Kit {
  private readonly parts = new Map<Surface, THREE.BufferGeometry[]>();
  private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private jitterSeed = 1;

  constructor(
    readonly P: LandmarkParams,
    readonly rng: Rng,
  ) {}

  /** Runs `fn` with an extra transform applied to everything it adds. */
  at(t: Xf | THREE.Matrix4, fn: () => void): void {
    const m = t instanceof THREE.Matrix4 ? t : toMatrix(t);
    this.stack.push(this.stack[this.stack.length - 1]!.clone().multiply(m));
    fn();
    this.stack.pop();
  }

  add(
    surface: Surface,
    geometry: THREE.BufferGeometry,
    colour: Colour,
    t?: Xf,
    opts: AddOptions = {},
  ): void {
    let geo = geometry;
    if (opts.jitter) jitter(geo, opts.jitter, this.P.detailSeed + this.jitterSeed++ * 7);
    if (t) geo.applyMatrix4(toMatrix(t));
    geo.applyMatrix4(this.stack[this.stack.length - 1]!);
    if (geo.index) {
      const flat = geo.toNonIndexed();
      geo.dispose();
      geo = flat;
    }
    if (opts.flat || opts.jitter) geo.computeVertexNormals();
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
    }
    const count = geo.getAttribute('position').count;
    if (!geo.getAttribute('uv'))
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const c = col(colour);
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colours[i * 3] = c.r;
      colours[i * 3 + 1] = c.g;
      colours[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.clearGroups();
    const list = this.parts.get(surface);
    if (list) list.push(geo);
    else this.parts.set(surface, [geo]);
  }

  /**
   * Height of the highest surface built so far under (x, z), searching down from `maxY`. Props use
   * it to sit on mounds, terraces and slopes instead of sinking into them.
   */
  groundAt(x: number, z: number, maxY: number): number {
    const ray = new THREE.Raycaster(
      new THREE.Vector3(x, maxY, z),
      new THREE.Vector3(0, -1, 0),
      0,
      maxY + 1,
    );
    const probe = new THREE.Mesh(
      undefined,
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    let best = 0;
    for (const [surface, list] of this.parts) {
      if (surface === 'glow' || surface === 'fire' || surface === 'glass') continue;
      for (const g of list) {
        probe.geometry = g;
        const hit = ray.intersectObject(probe, false)[0];
        if (hit) best = Math.max(best, maxY - hit.distance);
      }
    }
    (probe.material as THREE.Material).dispose();
    return best;
  }

  meshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [surface, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      if (surface !== 'glow' && surface !== 'fire') bakeGroundOcclusion(merged);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material(surface, this.P.glow));
      mesh.name = surface;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      out.push(mesh);
    }
    return out;
  }
}

/** Darkens vertices near the ground: a cheap baked contact shadow that grounds the model. */
function bakeGroundOcclusion(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colour = geo.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) + 0.05) / 0.75));
    const k = 0.7 + 0.3 * t * t * (3 - 2 * t);
    colour.setXYZ(i, colour.getX(i) * k, colour.getY(i) * k, colour.getZ(i) * k);
  }
}

// --- Primitive geometry (bases at y = 0 unless noted) --------------------------------------

const TAU = Math.PI * 2;

function box(w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
}

/** A box with chamfered edges: catches highlights like a bevel at a fraction of the triangles. */
function rbox(w: number, h: number, d: number, r = 0.035): THREE.BufferGeometry {
  const rr = Math.min(r, w / 4, h / 4, d / 4);
  if (rr < 0.008) return box(w, h, d);
  const iw = w / 2 - rr;
  const ih = h / 2 - rr;
  const s = polyShape([
    [-iw, -ih],
    [iw, -ih],
    [iw, ih],
    [-iw, ih],
  ]);
  const depth = Math.max(0.001, d - 2 * rr);
  return new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: rr,
    bevelSize: rr,
    bevelSegments: 1,
  }).translate(0, h / 2, -depth / 2);
}

function cyl(rTop: number, rBottom: number, h: number, seg = 16): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(rTop, rBottom, h, seg).translate(0, h / 2, 0);
}

function cone(r: number, h: number, seg = 16): THREE.BufferGeometry {
  return new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0);
}

function sphere(r: number, w = 10, h = 6): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, w, h);
}

function lathe(
  points: ReadonlyArray<readonly [number, number]>,
  seg = 16,
  phase = 0,
): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    points.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)),
    seg,
    phase,
  );
}

/** Extrudes a shape (in the xy plane) along z, centred on z = 0. */
function prism(
  shape: THREE.Shape,
  depth: number,
  bevel = 0,
  curveSegments = 8,
): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments,
  }).translate(0, 0, -(depth - 2 * bevel) / 2);
}

function polyShape(points: ReadonlyArray<readonly [number, number]>): THREE.Shape {
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
}

/** A ring lying flat in the xz plane. */
function ring(radius: number, tube: number, radial = 3, tubular = 18): THREE.BufferGeometry {
  return new THREE.TorusGeometry(radius, tube, radial, tubular).rotateX(Math.PI / 2);
}

function rock(r: number, detail = 0): THREE.BufferGeometry {
  return new THREE.DodecahedronGeometry(r, detail);
}

function archShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = w / 2;
  const hs = Math.max(0, h - r);
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, hs);
  s.absarc(0, hs, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  return s;
}

function pointedArchShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  const hs = Math.max(0, h - w * 0.866);
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, hs);
  s.absarc(-w / 2, hs, w, 0, Math.PI / 3, false);
  s.absarc(w / 2, hs, w, (2 * Math.PI) / 3, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return s;
}

/** A tube of varying radius along a curve (dragons, roots, rope). */
function taperedTube(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  radial: number,
  radius: (t: number) => number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, p);
    const n = frames.normals[i]!;
    const b = frames.binormals[i]!;
    const r = radius(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * TAU;
      positions.push(
        p.x + r * (Math.cos(a) * n.x + Math.sin(a) * b.x),
        p.y + r * (Math.cos(a) * n.y + Math.sin(a) * b.y),
        p.z + r * (Math.cos(a) * n.z + Math.sin(a) * b.z),
      );
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** A cylinder between two points. */
function beam(a: V3, b: V3, r: number, seg = 6): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const geo = new THREE.CylinderGeometry(r, r, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    vb.clone().sub(va).normalize(),
  );
  geo.applyQuaternion(q);
  const mid = va.add(vb).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

/** A rectangular stick between two points (lattice struts, braces). */
function strut(a: V3, b: V3, w: number): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const geo = new THREE.BoxGeometry(w, len, w);
  geo.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      vb.clone().sub(va).normalize(),
    ),
  );
  const mid = va.add(vb).multiplyScalar(0.5);
  return geo.translate(mid.x, mid.y, mid.z);
}

// --- Architectural parts -------------------------------------------------------------------

const FACE = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 } as const;

interface WindowOptions {
  arch?: 'round' | 'pointed';
  shutters?: boolean;
  mullions?: boolean;
  frame?: Colour;
}

/** A window centred on the local origin, on a wall plane at z = 0 facing +z. */
function windowAt(k: Kit, w: number, h: number, o: WindowOptions = {}): void {
  const P = k.P;
  const frame = o.frame ?? P.trim;
  const glowBase = GLOW[P.glow].base;
  if (o.arch) {
    const shape = o.arch === 'pointed' ? pointedArchShape : archShape;
    k.add('wood', prism(shape(w + 0.1, h + 0.08), 0.05, 0, 4), frame, {
      p: [0, -h / 2 - 0.04, 0.02],
    });
    k.add('glow', prism(shape(w, h), 0.03, 0, 4), glowBase, { p: [0, -h / 2, 0.04] });
  } else {
    k.add('wood', box(w + 0.1, h + 0.1, 0.05), frame, { p: [0, -h / 2 - 0.05, 0.02] });
    k.add('glow', box(w, h, 0.03), glowBase, { p: [0, -h / 2, 0.04] });
  }
  if (o.mullions !== false && w >= 0.16 && h >= 0.2) {
    k.add('wood', box(0.03, h * (o.arch ? 0.9 : 1), 0.02), frame, { p: [0, -h / 2, 0.06] });
    k.add('wood', box(w, 0.03, 0.02), frame, { p: [0, -0.015 + (o.arch ? -h * 0.12 : 0), 0.06] });
  }
  k.add('matte', box(w + 0.16, 0.045, 0.1), shade(frame, 0.85), { p: [0, -h / 2 - 0.08, 0.05] });
  if (o.shutters) {
    for (const sx of [-1, 1]) {
      k.add('wood', box(w * 0.5, h + 0.02, 0.025), P.accent, {
        p: [sx * (w * 0.75 + 0.06), -h / 2 - 0.01, 0.03],
      });
      k.add('wood', box(w * 0.4, 0.02, 0.01), shade(P.accent, 0.75), {
        p: [sx * (w * 0.75 + 0.06), -0.01 - h * 0.25, 0.05],
      });
    }
  }
}

/** A door with its base at the origin, on a wall plane at z = 0 facing +z. */
function door(
  k: Kit,
  w: number,
  h: number,
  arch: 'round' | 'pointed' | 'square' = 'round',
  colour?: Colour,
): void {
  const P = k.P;
  const c = colour ?? P.accent;
  const shapeFn = arch === 'pointed' ? pointedArchShape : archShape;
  if (arch === 'square') {
    k.add('wood', box(w + 0.12, h + 0.06, 0.05), P.trim, { p: [0, 0, 0.02] });
    k.add('wood', box(w, h, 0.05), c, { p: [0, 0, 0.04] });
  } else {
    k.add('wood', prism(shapeFn(w + 0.12, h + 0.06), 0.05, 0, 5), P.trim, { p: [0, 0, 0.02] });
    k.add('wood', prism(shapeFn(w, h), 0.05, 0, 5), c, { p: [0, 0, 0.04] });
  }
  for (const x of [-w / 4, w / 4])
    k.add('wood', box(0.02, h * 0.82, 0.01), shade(c, 0.7), { p: [x, 0.02, 0.07] });
  k.add('metal', sphere(0.025, 6, 4), P.metal, { p: [w * 0.3, h * 0.45, 0.085] });
  k.add('matte', rbox(w + 0.24, 0.07, 0.24, 0.02), C.stone, { p: [0, 0, 0.13] });
}

/** Gable roof (or thatch) with its ridge along x, sitting on walls of size w × d at y = 0. */
function gableRoof(
  k: Kit,
  w: number,
  d: number,
  rise: number,
  colour: Colour,
  gable: Colour,
  thatch = false,
): void {
  const ov = thatch ? 0.2 : 0.16;
  const t = thatch ? 0.2 : 0.08;
  const hd = d / 2;
  const a = Math.atan2(rise, hd);
  const run = hd + ov;
  const len = run / Math.cos(a);
  const L = w + ov * 2;
  // Gable ends in the wall material.
  k.add(
    'matte',
    prism(
      polyShape([
        [-hd, 0],
        [hd, 0],
        [0, rise],
      ]),
      w - 0.02,
    ),
    gable,
    { r: [0, Math.PI / 2, 0] },
  );
  for (const side of [-1, 1]) {
    const cz = (side * run) / 2;
    const cy = rise - (run / 2) * Math.tan(a) + t / 2 / Math.cos(a);
    const surf: Surface = thatch ? 'matte' : 'tile';
    k.add(surf, thatch ? rbox(L, t, len, 0.07) : box(L, t, len), colour, {
      p: [0, cy - t / 2, cz],
      r: [side * a, 0, 0],
    });
    if (!thatch) {
      // Tile courses: thin darker strips across the slope.
      for (let i = 1; i <= 3; i++) {
        const f = i / 4;
        const z = side * run * f;
        const y = rise - run * f * Math.tan(a) + t / Math.cos(a);
        k.add('tile', box(L + 0.01, 0.025, 0.05), shade(colour, 0.78), {
          p: [0, y - 0.012, z],
          r: [side * a, 0, 0],
        });
      }
    }
  }
  if (thatch) {
    k.add(
      'matte',
      new THREE.CylinderGeometry(0.13, 0.13, L * 0.96, 8).rotateZ(Math.PI / 2),
      shade(colour, 0.85),
      {
        p: [0, rise + 0.08, 0],
      },
    );
  } else {
    k.add(
      'tile',
      new THREE.CylinderGeometry(0.055, 0.055, L + 0.02, 8).rotateZ(Math.PI / 2),
      shade(colour, 0.7),
      {
        p: [0, rise + t * 0.9, 0],
      },
    );
  }
}

/** Hip roof (pyramid when w = d) with its base at y = 0. */
function hipGeometry(w: number, d: number, h: number): THREE.BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.max(0, hw - hd);
  const v = (x: number, y: number, z: number) => [x, y, z] as const;
  const A = v(-hw, 0, hd);
  const B = v(hw, 0, hd);
  const Cc = v(hw, 0, -hd);
  const D = v(-hw, 0, -hd);
  const R1 = v(-r, h, 0);
  const R2 = v(r, h, 0);
  const tris = [
    [A, B, R2],
    [A, R2, R1],
    [Cc, D, R1],
    [Cc, R1, R2],
    [B, Cc, R2],
    [D, A, R1],
    [A, D, Cc],
    [A, Cc, B],
  ];
  const pos: number[] = [];
  for (const tri of tris) for (const p of tri) pos.push(...p);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

function hipRoof(k: Kit, w: number, d: number, rise: number, colour: Colour): void {
  const ov = 0.16;
  const along = w >= d;
  const ww = along ? w : d;
  const dd = along ? d : w;
  k.at({ r: [0, along ? 0 : Math.PI / 2, 0] }, () => {
    k.add('tile', box(ww + ov * 2, 0.06, dd + ov * 2), shade(colour, 0.8), { p: [0, -0.02, 0] });
    k.add('tile', hipGeometry(ww + ov * 2, dd + ov * 2, rise), colour, { p: [0, 0.03, 0] });
  });
}

function gambrelRoof(
  k: Kit,
  w: number,
  d: number,
  rise: number,
  colour: Colour,
  gable: Colour,
): void {
  const hd = d / 2;
  const ov = 0.14;
  const outer: Array<[number, number]> = [
    [-hd - ov, -0.12],
    [-hd * 0.62, rise * 0.62],
    [0, rise],
    [hd * 0.62, rise * 0.62],
    [hd + ov, -0.12],
  ];
  const inner = outer.map(([z, y]) => [z * 0.94, y - 0.1] as [number, number]).reverse();
  k.add('tile', prism(polyShape([...outer, ...inner]), w + ov * 2), colour, {
    r: [0, Math.PI / 2, 0],
  });
  k.add(
    'matte',
    prism(
      polyShape([
        [-hd, 0],
        [hd, 0],
        [hd * 0.6, rise * 0.56],
        [0, rise - 0.08],
        [-hd * 0.6, rise * 0.56],
      ]),
      w - 0.02,
    ),
    gable,
    {
      r: [0, Math.PI / 2, 0],
    },
  );
}

/** A roof for a round or square tower of radius r, base at y = 0. Returns the roof's height. */
function towerRoof(
  k: Kit,
  style: RoofStyle,
  r: number,
  colour: Colour,
  opts: { sides?: number; tall?: number } = {},
): number {
  const P = k.P;
  const sides = opts.sides ?? 16;
  const tall = opts.tall ?? 1;
  const phase = sides === 4 ? Math.PI / 4 : 0;
  const flatShade = sides <= 8;
  switch (style) {
    case 'cone':
    case 'thatch': {
      const h = r * 1.9 * tall;
      const ov = style === 'thatch' ? 0.2 : 0.14;
      const pts: Array<[number, number]> = [
        [0, -0.02],
        [r + ov, -0.02],
        [r + ov, 0.05],
      ];
      for (let i = 1; i <= 4; i++) {
        const t = i / 4;
        pts.push([(r + ov) * Math.pow(1 - t, 1.25), 0.05 + h * t]);
      }
      k.add(style === 'thatch' ? 'matte' : 'tile', lathe(pts, sides, phase), colour, undefined, {
        flat: flatShade,
      });
      k.add('metal', sphere(0.06, 8, 6), P.metal, { p: [0, h + 0.08, 0] });
      return h;
    }
    case 'spire': {
      const h = r * 3.2 * tall;
      k.add(
        'tile',
        lathe(
          [
            [0, -0.02],
            [r + 0.1, -0.02],
            [r + 0.1, 0.06],
            [r * 0.55, h * 0.35],
            [0.02, h],
          ],
          8,
          Math.PI / 8,
        ),
        colour,
        undefined,
        {
          flat: true,
        },
      );
      k.add('metal', cyl(0.015, 0.015, 0.45), P.metal, { p: [0, h - 0.05, 0] });
      k.add('metal', sphere(0.05, 8, 6), P.metal, { p: [0, h + 0.18, 0] });
      return h + 0.3;
    }
    case 'dome': {
      const pts: Array<[number, number]> = [
        [0, 0],
        [r + 0.06, 0],
        [r + 0.06, 0.08],
      ];
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * (Math.PI / 2);
        pts.push([(r + 0.02) * Math.cos(a), 0.08 + r * 0.95 * Math.sin(a)]);
      }
      k.add('metal', lathe(pts, 16), colour);
      k.add('metal', cyl(0.02, 0.05, 0.3), P.metal, { p: [0, r * 0.95 + 0.05, 0] });
      k.add('metal', sphere(0.05, 8, 6), P.metal, { p: [0, r * 0.95 + 0.38, 0] });
      return r + 0.45;
    }
    case 'onion': {
      const h = r * 2.4 * tall;
      const pts: Array<[number, number]> = [
        [0, 0],
        [r * 0.9, 0],
        [r * 0.95, 0.05],
      ];
      for (let i = 1; i <= 7; i++) {
        const t = i / 7;
        const bulge = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.5;
        const taper = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38;
        pts.push([r * (0.85 + bulge * 0.7) * taper * (t < 0.62 ? 1 : 1), h * t]);
      }
      pts.push([0, h]);
      k.add('tile', lathe(pts, 12), colour);
      k.add('metal', cyl(0.012, 0.02, 0.35), P.metal, { p: [0, h - 0.02, 0] });
      k.add('metal', sphere(0.04, 8, 6), P.metal, { p: [0, h + 0.33, 0] });
      return h + 0.37;
    }
    case 'curved': {
      const h = r * 1.15 * tall;
      const R = r + 0.42;
      const pts: Array<[number, number]> = [
        [0, 0],
        [R * 0.86, 0],
        [R + 0.12, 0.2],
        [R, 0.16],
      ];
      for (let i = 1; i <= 5; i++) {
        const t = i / 5;
        pts.push([R * (1 - t) * (1 - 0.35 * Math.sin(t * Math.PI)), 0.16 + h * Math.pow(t, 1.4)]);
      }
      k.add('tile', lathe(pts, 4, Math.PI / 4), colour, undefined, { flat: true });
      return h + 0.16;
    }
    case 'flat':
    default: {
      // Crenellated parapet.
      k.add('matte', cyl(r + 0.08, r + 0.02, 0.14, sides), shade(P.wall.colour, 0.92), undefined, {
        flat: flatShade,
      });
      const n = Math.max(6, Math.round((TAU * r) / 0.3));
      for (let i = 0; i < n; i += 1) {
        if (i % 2) continue;
        const a = (i / n) * TAU;
        k.add('matte', rbox(0.16, 0.2, 0.12, 0.02), P.wall.colour, {
          p: [Math.sin(a) * (r + 0.02), 0.13, Math.cos(a) * (r + 0.02)],
          r: [0, a, 0],
        });
      }
      return 0.33;
    }
  }
}

/** Roof on a rectangular building with walls w × d; ridge along x. */
function houseRoof(
  k: Kit,
  style: RoofStyle,
  w: number,
  d: number,
  rise: number,
  colour: Colour,
  gable: Colour,
): void {
  switch (style) {
    case 'gable':
      gableRoof(k, w, d, rise, colour, gable);
      break;
    case 'thatch':
      gableRoof(k, w, d, rise * 1.1, colour, gable, true);
      break;
    case 'gambrel':
      gambrelRoof(k, w, d, rise * 1.15, colour, gable);
      break;
    case 'flat':
      k.add('matte', rbox(w + 0.12, 0.1, d + 0.12, 0.03), shade(gable, 0.85));
      for (const [x, z, sw, sd] of [
        [0, d / 2, w + 0.12, 0.1],
        [0, -d / 2, w + 0.12, 0.1],
        [w / 2, 0, 0.1, d],
        [-w / 2, 0, 0.1, d],
      ] as const) {
        k.add('matte', box(sw, 0.16, sd), gable, { p: [x, 0.08, z] });
      }
      break;
    default:
      hipRoof(k, w, d, rise, colour);
  }
}

function chimney(k: Kit, x: number, y: number, z: number, h: number, smoke = true): void {
  k.add('matte', rbox(0.24, h, 0.24, 0.02), shade(C.stone, 0.9), { p: [x, y, z] });
  k.add('matte', rbox(0.3, 0.06, 0.3, 0.015), C.stoneDark, { p: [x, y + h, z] });
  if (smoke) smokePuffs(k, x, y + h + 0.15, z, 2);
}

function smokePuffs(
  k: Kit,
  x: number,
  y: number,
  z: number,
  n: number,
  colour: Colour = C.smoke,
): void {
  for (let i = 0; i < n; i++) {
    const r = 0.1 + i * 0.05;
    k.add('matte', new THREE.IcosahedronGeometry(r, 1), shade(colour, 1 + i * 0.08), {
      p: [x + i * 0.12 + k.rng.range(-0.04, 0.04), y + i * 0.24, z - i * 0.05],
    });
  }
}

interface HouseOptions {
  w: number;
  d: number;
  h: number;
  wall: Colour;
  roof: RoofStyle;
  roofColour: Colour;
  rise?: number;
  ridgeAlongZ?: boolean;
  chimney?: boolean;
  smoke?: boolean;
  timberFrame?: boolean;
  shutters?: boolean;
  windows?: number;
  sideWindows?: boolean;
  doorArch?: 'round' | 'pointed' | 'square';
  base?: boolean;
}

/** A house with its front door facing +z. */
function house(k: Kit, o: HouseOptions): void {
  const P = k.P;
  const base = o.base === false ? 0 : 0.14;
  if (base) k.add('matte', rbox(o.w + 0.1, base + 0.02, o.d + 0.1, 0.03), shade(C.stone, 0.85));
  k.add('matte', rbox(o.w, o.h, o.d, 0.03), o.wall, { p: [0, base, 0] });
  const top = base + o.h;
  if (o.timberFrame) {
    const beam = 0.05;
    for (const z of [o.d / 2 + 0.012, -o.d / 2 - 0.012]) {
      for (const x of [-o.w / 2 + 0.04, o.w / 2 - 0.04, 0]) {
        if (x === 0 && z > 0) continue;
        k.add('wood', box(beam, o.h, 0.03), P.trim, { p: [x, base, z] });
      }
      k.add('wood', box(o.w, beam, 0.03), P.trim, { p: [0, top - beam, z] });
      k.add('wood', box(o.w, beam, 0.03), P.trim, { p: [0, base + o.h * 0.48, z] });
    }
    for (const x of [o.w / 2 + 0.012, -o.w / 2 - 0.012]) {
      k.add('wood', box(0.03, beam, o.d), P.trim, { p: [x, top - beam, 0] });
      k.add('wood', box(0.03, beam, o.d), P.trim, { p: [x, base + o.h * 0.48, 0] });
    }
  }
  // Door and windows on the front.
  const doorH = Math.min(0.62, o.h * 0.62);
  k.at({ p: [0, base, o.d / 2] }, () => door(k, 0.32, doorH, o.doorArch ?? 'round'));
  const nWin = o.windows ?? 2;
  const ww = 0.24;
  const wh = 0.26;
  const winY = base + Math.max(o.h * 0.56, doorH * 0.7) + wh / 2;
  for (let i = 0; i < nWin; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const slot = Math.floor(i / 2) + 1;
    const x = side * Math.min(o.w / 2 - 0.22, 0.2 + slot * (o.w / 4.2));
    k.at({ p: [x, winY, o.d / 2] }, () => windowAt(k, ww, wh, { shutters: o.shutters }));
  }
  if (o.sideWindows !== false) {
    for (const face of ['left', 'right'] as const) {
      const x = face === 'left' ? -o.w / 2 : o.w / 2;
      k.at({ p: [x, winY, 0], r: [0, FACE[face], 0] }, () =>
        windowAt(k, ww, wh, { shutters: o.shutters }),
      );
    }
  }
  const rise = o.rise ?? Math.min(o.w, o.d) * 0.55;
  k.at({ p: [0, top, 0], r: [0, o.ridgeAlongZ ? Math.PI / 2 : 0, 0] }, () => {
    const w = o.ridgeAlongZ ? o.d : o.w;
    const d = o.ridgeAlongZ ? o.w : o.d;
    houseRoof(k, o.roof, w, d, rise, o.roofColour, o.wall);
  });
  if (o.chimney)
    chimney(k, o.w * 0.28, top + rise * 0.2, -o.d * 0.18, rise * 0.75 + 0.2, o.smoke !== false);
}

// --- Flags ---------------------------------------------------------------------------------

/** A flagpole with its base at the origin. */
function flag(k: Kit, poleH: number): void {
  const P = k.P;
  if (!P.flag) return;
  k.add('metal', cyl(0.018, 0.024, poleH, 6), C.iron);
  k.add('metal', sphere(0.04, 8, 6), P.metal, { p: [0, poleH + 0.03, 0] });
  const fw = 0.62;
  const fh = 0.38;
  const shape = P.flag.shape;
  const wave = (geo: THREE.BufferGeometry) => {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, pos.getZ(i) + Math.sin(x * 7) * 0.08 * x);
      pos.setY(i, pos.getY(i) - x * x * 0.08);
    }
    geo.computeVertexNormals();
    return geo;
  };
  /** A thin slab subdivided along its length, reshaped to the outline so it can wave. */
  const cloth = (thick: number, outline: (u: number, v: number) => [number, number]) => {
    const g = new THREE.BoxGeometry(1, 1, thick, 10, 2, 1);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const [x, y] = outline(pos.getX(i) + 0.5, pos.getY(i) + 0.5);
      pos.setXY(i, x, y);
    }
    return wave(g);
  };
  const outline = (u: number, v: number): [number, number] => {
    if (shape === 'pennant') return [u * fw * 1.15, fh / 2 + (v - 0.5) * fh * (1 - u * 0.92)];
    if (shape === 'swallowtail')
      return [u * (fw - (1 - Math.abs(v - 0.5) * 2) * 0.28 * fw * u ** 4), v * fh];
    return [u * fw, v * fh];
  };
  const band = (u: number, v: number): [number, number] => {
    const span = shape === 'pennant' ? fw * 0.8 : shape === 'swallowtail' ? fw * 0.7 : fw;
    const half = shape === 'pennant' ? fh * 0.09 * (1 - u * 0.75) : fh * 0.11;
    return [u * span, fh / 2 + (v - 0.5) * 2 * half];
  };
  const top = poleH - fh - 0.04;
  k.add('matte', cloth(0.012, outline), P.flag.colour, { p: [0.02, top, 0] });
  k.add('matte', cloth(0.02, band), P.flag.stripe, { p: [0.02, top, 0] });
}

// --- Props ---------------------------------------------------------------------------------

function tree(k: Kit, h: number, leaf: Colour): void {
  k.add('wood', cyl(0.07, 0.11, h * 0.5, 7), C.woodDark);
  const clumps = 4;
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * TAU + k.rng.range(0, 1);
    const r = i === 0 ? 0 : 0.22;
    k.add(
      'matte',
      new THREE.IcosahedronGeometry(h * 0.26 + k.rng.range(-0.04, 0.05), 1),
      shade(leaf, 0.9 + k.rng.range(0, 0.25)),
      {
        p: [Math.sin(a) * r, h * (i === 0 ? 0.78 : 0.62), Math.cos(a) * r],
      },
      { jitter: 0.06 },
    );
  }
}

function pine(k: Kit, h: number, colour: Colour = C.pine, snow = false): void {
  k.add('wood', cyl(0.045, 0.07, h * 0.32, 6), C.woodDark);
  for (let i = 0; i < 4; i++) {
    const r = h * (0.3 - i * 0.062);
    const y = h * (0.16 + i * 0.18);
    const rot: V3 = [0, i * 0.5, 0];
    k.add(
      'matte',
      cone(r, h * 0.34, 8),
      shade(colour, 0.9 + i * 0.09),
      { p: [0, y, 0], r: rot },
      { flat: true },
    );
    if (snow)
      k.add(
        'matte',
        cone(r * 0.5, h * 0.15, 8),
        C.snow,
        { p: [0, y + h * 0.2, 0], r: rot },
        { flat: true },
      );
  }
}

function barrel(k: Kit, h = 0.36): void {
  const r = h * 0.36;
  const pts: Array<[number, number]> = [
    [0, 0],
    [r * 0.86, 0],
  ];
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    pts.push([r * (0.86 + 0.14 * Math.sin(t * Math.PI)), h * t]);
  }
  pts.push([r * 0.86, h], [0, h]);
  k.add('wood', lathe(pts, 10), C.wood);
  for (const y of [0.18, 0.82])
    k.add('metal', ring(r * 0.93 + 0.004, 0.012, 3, 10), C.iron, { p: [0, h * y, 0] });
}

const PROPS: Record<PropKind, (k: Kit) => void> = {
  barrels: (k) => {
    barrel(k);
    k.at({ p: [0.28, 0, 0.08] }, () => barrel(k, 0.32));
    k.at({ p: [0.14, 0.36, 0.02] }, () => barrel(k, 0.28));
  },
  crates: (k) => {
    for (const [x, y, z, s, r] of [
      [0, 0, 0, 0.34, 0.1],
      [0.36, 0, 0.05, 0.28, -0.2],
      [0.06, 0.34, 0.02, 0.26, 0.35],
    ] as const) {
      k.add('wood', rbox(s, s, s, 0.02), C.woodLight, { p: [x, y, z], r: [0, r, 0] });
      k.add('wood', box(s + 0.01, 0.03, s + 0.01), shade(C.woodLight, 0.75), {
        p: [x, y + s * 0.48, z],
        r: [0, r, 0],
      });
    }
  },
  fence: (k) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.3;
      k.add('wood', box(0.05, 0.4, 0.05), C.woodLight, { p: [x, 0, 0] });
      k.add('wood', cone(0.036, 0.05, 4), C.woodLight, { p: [x, 0.4, 0], r: [0, Math.PI / 4, 0] });
    }
    for (const y of [0.14, 0.3])
      k.add('wood', box(0.3 * (n - 1) + 0.1, 0.04, 0.025), shade(C.woodLight, 0.9), {
        p: [0, y, 0.03],
      });
  },
  lantern: (k) => {
    k.add('metal', cyl(0.025, 0.035, 1.0, 6), C.iron);
    k.add('metal', box(0.18, 0.025, 0.025), C.iron, { p: [0.07, 0.98, 0] });
    k.add('glow', box(0.1, 0.13, 0.1), GLOW[k.P.glow].base, { p: [0.14, 0.82, 0] });
    k.add('metal', cone(0.09, 0.07, 4), C.iron, { p: [0.14, 0.95, 0], r: [0, Math.PI / 4, 0] });
  },
  haybales: (k) => {
    const bale = () => new THREE.CylinderGeometry(0.2, 0.2, 0.34, 12).rotateZ(Math.PI / 2);
    k.add('matte', bale(), C.straw, { p: [0, 0.2, 0] });
    k.add('matte', bale(), shade(C.straw, 0.93), { p: [0.1, 0.2, 0.42], r: [0, 0.4, 0] });
    k.add('matte', bale(), shade(C.straw, 1.08), { p: [0.04, 0.54, 0.18], r: [0, 0.2, 0] });
  },
  flowerbed: (k) => {
    k.add('wood', rbox(0.9, 0.12, 0.34, 0.02), C.woodDark);
    k.add('matte', box(0.82, 0.04, 0.26), C.soil, { p: [0, 0.1, 0] });
    for (let i = 0; i < 9; i++) {
      const x = -0.36 + i * 0.09;
      const z = (i % 2) * 0.1 - 0.05;
      k.add(
        'matte',
        new THREE.IcosahedronGeometry(0.06, 0),
        shade(C.leaves[i % C.leaves.length]!, 0.9),
        { p: [x, 0.16, z] },
        { flat: true },
      );
      k.add(
        'matte',
        new THREE.OctahedronGeometry(0.04, 0),
        C.flowers[(i + k.P.level) % C.flowers.length]!,
        { p: [x, 0.23, z] },
      );
    }
  },
  bench: (k) => {
    k.add('wood', box(0.7, 0.04, 0.2), C.woodLight, { p: [0, 0.22, 0] });
    k.add('wood', box(0.7, 0.16, 0.035), C.woodLight, { p: [0, 0.3, -0.1], r: [-0.15, 0, 0] });
    for (const x of [-0.3, 0.3]) k.add('metal', box(0.04, 0.22, 0.18), C.iron, { p: [x, 0, 0] });
  },
  cart: (k) => {
    k.add('wood', rbox(0.7, 0.24, 0.46, 0.02), C.woodLight, { p: [0, 0.2, 0] });
    k.add('wood', box(0.64, 0.04, 0.4), C.wood, { p: [0, 0.42, 0] });
    for (const z of [-0.26, 0.26]) {
      k.add('wood', new THREE.TorusGeometry(0.17, 0.025, 3, 12), C.woodDark, { p: [0, 0.18, z] });
      k.add(
        'wood',
        new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8).rotateX(Math.PI / 2),
        C.iron,
        { p: [0, 0.18, z] },
      );
    }
    k.add('wood', box(0.6, 0.035, 0.035), C.wood, { p: [0.6, 0.22, 0.12], r: [0, 0, -0.15] });
    k.add('wood', box(0.6, 0.035, 0.035), C.wood, { p: [0.6, 0.22, -0.12], r: [0, 0, -0.15] });
    k.add(
      'matte',
      new THREE.IcosahedronGeometry(0.12, 0),
      C.straw,
      { p: [0, 0.48, 0] },
      { flat: true },
    );
    k.add('matte', sphere(0.08, 8, 6), '#e0832f', { p: [0.15, 0.48, 0.1] });
  },
  signpost: (k) => {
    k.add('wood', box(0.06, 0.95, 0.06), C.wood);
    k.add(
      'wood',
      prism(
        polyShape([
          [0, 0],
          [0.38, 0],
          [0.46, 0.06],
          [0.38, 0.12],
          [0, 0.12],
        ]),
        0.03,
      ),
      C.woodLight,
      {
        p: [0.02, 0.72, 0.035],
      },
    );
    k.add(
      'wood',
      prism(
        polyShape([
          [0, 0],
          [-0.34, 0],
          [-0.42, 0.06],
          [-0.34, 0.12],
          [0, 0.12],
        ]),
        0.03,
      ),
      C.woodLight,
      {
        p: [-0.02, 0.54, 0.035],
        r: [0, 0.3, 0],
      },
    );
  },
  rocks: (k) => {
    for (const [x, z, r] of [
      [0, 0, 0.22],
      [0.3, 0.12, 0.14],
      [-0.2, 0.18, 0.11],
    ] as const) {
      k.add(
        'matte',
        rock(r),
        shade(C.rock, 0.9 + r),
        { p: [x, r * 0.55, z], s: [1, 0.7, 1] },
        { jitter: r * 0.35 },
      );
    }
  },
  pine: (k) => pine(k, 1.3 + k.rng.range(-0.15, 0.2), C.pine, k.P.tier === 'extreme'),
  bush: (k) => {
    for (const [x, z, r] of [
      [0, 0, 0.22],
      [0.22, 0.08, 0.17],
      [-0.18, 0.1, 0.15],
    ] as const) {
      k.add(
        'matte',
        new THREE.IcosahedronGeometry(r, 1),
        shade(C.leaves[1]!, 0.85 + r),
        { p: [x, r * 0.8, z] },
        { jitter: 0.05 },
      );
    }
    for (let i = 0; i < 4; i++) {
      k.add(
        'matte',
        new THREE.OctahedronGeometry(0.035, 0),
        C.flowers[(k.P.level + i) % C.flowers.length]!,
        {
          p: [-0.15 + i * 0.12, 0.3 + (i % 2) * 0.08, 0.14],
        },
      );
    }
  },
  torch: (k) => {
    k.add('wood', cyl(0.03, 0.04, 0.85, 6), C.woodDark);
    k.add('metal', cyl(0.08, 0.04, 0.1, 8), C.iron, { p: [0, 0.85, 0] });
    k.add('fire', cone(0.065, 0.2, 7), FIRE.base, { p: [0, 0.94, 0] });
  },
  crystals: (k) => {
    for (const [x, z, h, tx, tz] of [
      [0, 0, 0.6, 0, 0],
      [0.16, 0.08, 0.38, 0, -0.4],
      [-0.14, 0.1, 0.32, 0.35, 0.35],
      [0.05, -0.14, 0.28, -0.4, 0.1],
    ] as const) {
      k.add(
        'glow',
        new THREE.OctahedronGeometry(0.1, 0).scale(0.8, h * 4, 0.8),
        GLOW[k.P.glow].base,
        {
          p: [x, h * 0.32, z],
          r: [tx, 0, tz],
        },
      );
    }
    k.add('matte', rock(0.16), C.rock, { p: [0, 0.04, 0], s: [1.2, 0.4, 1.2] }, { jitter: 0.05 });
  },
  snowdrift: (k) => {
    for (const [x, z, r] of [
      [0, 0, 0.36],
      [0.32, 0.1, 0.24],
      [-0.26, 0.12, 0.2],
    ] as const) {
      k.add('matte', sphere(r, 10, 6), C.snow, { p: [x, 0, z], s: [1.3, 0.5, 1] });
    }
  },
  woodpile: (k) => {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4 - row; i++) {
        const x = (i - (3 - row) / 2) * 0.15;
        k.add(
          'wood',
          new THREE.CylinderGeometry(0.07, 0.07, 0.5, 7).rotateX(Math.PI / 2),
          shade(C.wood, 0.95 + ((i + row) % 2) * 0.12),
          {
            p: [x, 0.07 + row * 0.13, 0],
          },
        );
        k.add('wood', new THREE.CircleGeometry(0.06, 7), C.woodLight, {
          p: [x, 0.07 + row * 0.13, 0.252],
        });
      }
    }
  },
  mushrooms: (k) => {
    for (const [x, z, s] of [
      [0, 0, 1],
      [0.2, 0.1, 0.7],
      [-0.14, 0.15, 0.6],
    ] as const) {
      k.add('matte', cyl(0.04 * s, 0.055 * s, 0.22 * s, 8), C.cream, { p: [x, 0, z] });
      k.add('matte', new THREE.SphereGeometry(0.14 * s, 10, 4, 0, TAU, 0, Math.PI / 2), '#d6453d', {
        p: [x, 0.2 * s, z],
        s: [1, 0.75, 1],
      });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + s;
        k.add('matte', new THREE.OctahedronGeometry(0.024 * s, 0), '#fbf6ee', {
          p: [x + Math.sin(a) * 0.08 * s, 0.26 * s, z + Math.cos(a) * 0.08 * s],
        });
      }
    }
  },
  brazier: (k) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      k.add(
        'metal',
        strut(
          [Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16],
          [Math.sin(a) * 0.08, 0.5, Math.cos(a) * 0.08],
          0.03,
        ),
        C.iron,
      );
    }
    k.add(
      'metal',
      lathe(
        [
          [0, 0],
          [0.1, 0],
          [0.2, 0.1],
          [0.22, 0.14],
          [0.19, 0.14],
          [0, 0.05],
        ],
        10,
      ),
      C.iron,
      { p: [0, 0.48, 0] },
    );
    k.add('fire', cone(0.13, 0.3, 7), FIRE.base, { p: [0, 0.56, 0] }, { flat: true });
    k.add('fire', cone(0.07, 0.2, 6), '#fff0b0', { p: [0.06, 0.58, 0.04] }, { flat: true });
  },
  boulders: (k) => {
    k.add(
      'matte',
      rock(0.42),
      shade(C.rock, 0.95),
      { p: [0, 0.24, 0], s: [1.2, 0.75, 1] },
      { jitter: 0.16 },
    );
    k.add(
      'matte',
      rock(0.26),
      shade(C.rock, 1.1),
      { p: [0.42, 0.14, 0.18], s: [1, 0.8, 1] },
      { jitter: 0.1 },
    );
  },
};

function props(k: Kit): void {
  for (const prop of k.P.props) placeProp(k, prop);
}

function placeProp(k: Kit, prop: LandmarkProp): void {
  const a = (prop.angle * Math.PI) / 180;
  const x = Math.sin(a) * prop.radius;
  const z = Math.cos(a) * prop.radius;
  const maxY = k.P.archetype === 'volcano-forge' ? 2.5 : 0.6;
  const y = k.groundAt(x, z, maxY);
  k.at({ p: [x, y - 0.02, z], r: [0, prop.turn, 0] }, () => PROPS[prop.kind](k));
}

// --- Archetypes ----------------------------------------------------------------------------

type Builder = (k: Kit) => void;

function stoneTrim(P: LandmarkParams): THREE.Color {
  return P.wall.material === 'stone' || P.wall.material === 'basalt'
    ? shade(P.wall.colour, 0.78)
    : shade(C.stone, 0.95);
}

const windmill: Builder = (k) => {
  const P = k.P;
  const r0 = 0.92 * P.width;
  const r1 = 0.6 * P.width;
  const h = 3.0 * P.height;
  const sides = P.variant === 0 ? 8 : 20;
  const radiusAt = (y: number) => r0 + (r1 - r0) * (y / h);
  k.add(
    'matte',
    lathe(
      [
        [0, 0],
        [r0 + 0.2, 0],
        [r0 + 0.2, 0.2],
        [r0 + 0.08, 0.26],
        [0, 0.26],
      ],
      sides,
    ),
    stoneTrim(P),
    undefined,
    {
      flat: sides === 8,
    },
  );
  k.add(
    P.wall.material === 'timber' ? 'wood' : 'matte',
    lathe(
      [
        [0, 0.2],
        [r0, 0.2],
        [r1, h],
        [0, h],
      ],
      sides,
      sides === 8 ? Math.PI / 8 : 0,
    ),
    P.wall.colour,
    undefined,
    {
      flat: sides === 8,
    },
  );
  if (P.variant === 2) {
    for (const f of [0.34, 0.68]) {
      k.add('wood', ring(radiusAt(h * f) + 0.02, 0.035, 4, sides * 2), P.trim, {
        p: [0, h * f, 0],
      });
    }
  }
  if (P.variant === 1) {
    // Reefing gallery.
    const gy = h * 0.42;
    const gr = radiusAt(gy) + 0.4;
    k.add('wood', cyl(gr, gr, 0.06, 20), P.trim, { p: [0, gy, 0] });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      k.add('wood', box(0.03, 0.3, 0.03), P.trim, {
        p: [Math.sin(a) * (gr - 0.03), gy + 0.06, Math.cos(a) * (gr - 0.03)],
      });
    }
    k.add('wood', ring(gr - 0.03, 0.018, 4, 28), P.trim, { p: [0, gy + 0.36, 0] });
    for (const sx of [-1, 1])
      k.add(
        'wood',
        strut([sx * (gr - 0.1), gy, 0.3], [sx * radiusAt(gy - 0.5), gy - 0.5, 0.2], 0.04),
        P.trim,
      );
  }
  // Door and windows follow the taper.
  const tilt = Math.atan2(r0 - r1, h);
  k.at({ p: [0, 0.24, radiusAt(0.24) - 0.01], r: [-tilt, 0, 0] }, () =>
    door(k, 0.34, 0.6, 'round'),
  );
  for (const [y, a] of [
    [h * 0.55, -0.5],
    [h * 0.78, 0.45],
  ] as const) {
    const r = radiusAt(y);
    k.at({ p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [0, a, 0] }, () =>
      k.at({ r: [-tilt, 0, 0] }, () => windowAt(k, 0.18, 0.24, { shutters: P.variant !== 1 })),
    );
  }
  // Cap.
  k.at({ p: [0, h, 0] }, () => {
    if (P.roof.style === 'dome') towerRoof(k, 'dome', r1 + 0.08, P.roof.colour);
    else towerRoof(k, P.roof.style, r1 + 0.04, P.roof.colour, { tall: 0.55 });
  });
  // Sails.
  const hubY = h - 0.05;
  const hubZ = r1 + 0.28;
  const L = Math.min(2.05, hubY - 0.42);
  const spin = k.rng.range(0, TAU);
  k.add('wood', new THREE.CylinderGeometry(0.07, 0.09, 0.5, 8).rotateX(Math.PI / 2), C.woodDark, {
    p: [0, hubY, hubZ - 0.18],
  });
  k.add('metal', sphere(0.12, 10, 8), P.metal, { p: [0, hubY, hubZ + 0.08] });
  const sailCloth = P.wall.material === 'whitewash' ? C.cream : shade(C.cream, 0.97);
  for (let i = 0; i < P.count; i++) {
    const a = spin + (i / P.count) * TAU;
    k.at({ p: [0, hubY, hubZ], r: [0, 0, a] }, () => {
      k.add('wood', box(0.07, L, 0.05), C.woodDark, { p: [0, 0.05, 0] });
      const pw = 0.4;
      const pl = L * 0.78;
      const y0 = L * 0.2;
      k.add('matte', box(pw, pl, 0.015), sailCloth, { p: [pw / 2 + 0.03, y0, -0.01] });
      for (const fx of [0.03, pw + 0.03])
        k.add('wood', box(0.03, pl, 0.03), P.trim, { p: [fx, y0, 0.01] });
      for (let j = 0; j <= 4; j++)
        k.add('wood', box(pw, 0.025, 0.025), P.trim, {
          p: [pw / 2 + 0.03, y0 + (pl * j) / 4, 0.015],
        });
    });
  }
  // Tail pole at the back.
  k.add('wood', strut([0, h + 0.2, -r1], [0, 0.1, -r0 - 1.0], 0.06), C.woodDark);
  k.at({ p: [-0.2, 0, -r0 - 0.4] }, () => flag(k, h * 0.75));
};

const cottageVillage: Builder = (k) => {
  const P = k.P;
  const layout = [
    { x: 0, z: -0.55, yaw: 0, s: 1 },
    { x: -1.38, z: 0.55, yaw: 0.5, s: 0.74 },
    { x: 1.42, z: 0.4, yaw: -0.45, s: 0.78 },
    { x: -1.25, z: -1.45, yaw: 0.25, s: 0.66 },
  ];
  const palette = [
    '#f4ead5',
    '#f2dcc0',
    '#efe2d0',
    '#e9d3b4',
    '#f3e0dc',
    '#e3e8d8',
    '#f6e3b8',
    '#d9b9a0',
  ];
  const roofs: RoofStyle[] = ['gable', 'thatch', 'hip'];
  for (let i = 0; i < Math.min(P.count, layout.length); i++) {
    const L = layout[i]!;
    const first = i === 0;
    const wall = first ? P.wall.colour : k.rng.pick(palette);
    const roof = first ? P.roof.style : k.rng.pick(roofs);
    const roofColour = first
      ? P.roof.colour
      : roof === 'thatch'
        ? C.straw
        : k.rng.pick(['#c4553a', '#b5473a', '#4f5866', '#8e3b2e', '#d0703f']);
    k.at({ p: [L.x, 0, L.z], r: [0, L.yaw, 0], s: L.s }, () => {
      house(k, {
        w: (1.45 + (first ? 0.25 : 0)) * P.width,
        d: 1.1 * P.depth,
        h: 0.95 * P.height,
        wall,
        roof,
        roofColour,
        chimney: first || P.variant === 2,
        timberFrame: (P.variant === 0 && first) || (P.variant === 1 && !first),
        shutters: true,
        windows: 2,
      });
    });
  }
  // Stepping stones to the main door.
  for (let i = 0; i < 4; i++) {
    k.add('matte', cyl(0.13, 0.15, 0.04, 7), shade(C.stone, 1.1), {
      p: [Math.sin(i * 1.7) * 0.06, 0, 0.4 + i * 0.34],
      r: [0, i, 0],
    });
  }
  k.at({ p: [1.0, 0, -1.6] }, () => tree(k, 2.0 * P.height, C.leaves[P.level % 5]!));
  k.at({ p: [0.55, 0, -1.65] }, () => flag(k, 1.9));
};

const barn: Builder = (k) => {
  const P = k.P;
  const w = 1.65 * P.width;
  const d = 2.0 * P.depth;
  const h = 1.25 * P.height;
  const white = '#f2efe8';
  k.at({ p: [-0.25, 0, 0] }, () => {
    k.add('matte', rbox(w + 0.08, 0.14, d + 0.08, 0.03), shade(C.stone, 0.85));
    k.add(P.wall.material === 'brick' ? 'matte' : 'wood', rbox(w, h, d, 0.03), P.wall.colour, {
      p: [0, 0.12, 0],
    });
    // Vertical board lines.
    for (let i = 1; i < 8; i++) {
      const x = -w / 2 + (i * w) / 8;
      if (Math.abs(x) < 0.45) continue;
      k.add('wood', box(0.018, h - 0.06, 0.01), shade(P.wall.colour, 0.82), {
        p: [x, 0.15, d / 2 + 0.005],
      });
    }
    for (const sx of [-1, 1]) {
      k.add('wood', box(0.08, h, 0.08), white, { p: [(sx * w) / 2, 0.12, d / 2] });
      k.add('wood', box(0.08, h, 0.08), white, { p: [(sx * w) / 2, 0.12, -d / 2] });
    }
    // Big double doors with cross braces.
    const dw = 0.86;
    const dh = Math.min(0.95, h * 0.78);
    k.add('wood', box(dw + 0.12, dh + 0.08, 0.04), white, { p: [0, 0.12, d / 2 + 0.01] });
    for (const sx of [-1, 1]) {
      const cx = (sx * dw) / 4;
      k.add('wood', box(dw / 2 - 0.03, dh, 0.04), shade(P.wall.colour, 0.9), {
        p: [cx, 0.14, d / 2 + 0.03],
      });
      const diag = Math.atan2(dh, dw / 2);
      k.add('wood', box(Math.hypot(dw / 2, dh) - 0.06, 0.05, 0.02), white, {
        p: [cx, 0.14 + dh / 2 - 0.025, d / 2 + 0.06],
        r: [0, 0, diag],
      });
      k.add('wood', box(Math.hypot(dw / 2, dh) - 0.06, 0.05, 0.02), white, {
        p: [cx, 0.14 + dh / 2 - 0.025, d / 2 + 0.06],
        r: [0, 0, -diag],
      });
    }
    // Hayloft door with hay peeking out.
    k.add('wood', box(0.44, 0.38, 0.04), white, { p: [0, h + 0.17, d / 2 + 0.01] });
    k.add('matte', box(0.36, 0.3, 0.04), '#3b2a20', { p: [0, h + 0.21, d / 2 + 0.02] });
    k.add(
      'matte',
      new THREE.IcosahedronGeometry(0.15, 0),
      C.straw,
      { p: [0, h + 0.28, d / 2 + 0.06], s: [1.2, 0.6, 0.6] },
      { flat: true },
    );
    k.add('wood', box(0.05, 0.05, 0.4), C.woodDark, { p: [0, h + 0.52, d / 2 + 0.15] });
    // Side windows.
    for (const sx of [-1, 1]) {
      for (const z of [-d / 4, d / 4]) {
        k.at(
          { p: [(sx * w) / 2, 0.12 + h * 0.6, z], r: [0, sx > 0 ? FACE.right : FACE.left, 0] },
          () => windowAt(k, 0.22, 0.22, { frame: white }),
        );
      }
    }
    k.at({ p: [0, 0.12 + h, 0], r: [0, Math.PI / 2, 0] }, () => {
      if (P.roof.style === 'gambrel') gambrelRoof(k, d, w, h * 0.95, P.roof.colour, P.wall.colour);
      else gableRoof(k, d, w, h * 0.75, P.roof.colour, P.wall.colour);
    });
    // Weathervane.
    const ry = 0.12 + h + h * (P.roof.style === 'gambrel' ? 0.95 * 1.15 : 0.75);
    k.add('metal', cyl(0.015, 0.015, 0.45, 5), C.iron, { p: [0, ry, 0] });
    k.add(
      'metal',
      prism(
        polyShape([
          [-0.2, 0],
          [0.12, 0],
          [0.12, -0.05],
          [0.24, 0.04],
          [0.12, 0.13],
          [0.12, 0.08],
          [-0.2, 0.08],
        ]),
        0.015,
      ),
      P.metal,
      {
        p: [0, ry + 0.38, 0],
        r: [0, 0.7, 0],
      },
    );
  });
  // Silos.
  const silos = [
    { x: 1.32, z: -0.55, r: 0.46, h: 2.6 },
    { x: 1.42, z: 0.55, r: 0.34, h: 1.9 },
  ];
  for (let i = 0; i < P.count; i++) {
    const s = silos[i]!;
    const sh = s.h * P.height;
    k.at({ p: [s.x, 0, s.z] }, () => {
      k.add('matte', cyl(s.r + 0.05, s.r + 0.07, 0.16, 18), C.stoneDark);
      k.add('metal', cyl(s.r, s.r, sh, 20), i === 0 ? '#c9ccd0' : shade(P.wall.colour, 1.15), {
        p: [0, 0.14, 0],
      });
      for (let j = 1; j < 4; j++)
        k.add('metal', ring(s.r + 0.008, 0.014, 3, 20), shade('#9ea3a8', 0.9), {
          p: [0, 0.14 + (sh * j) / 4, 0],
        });
      k.at({ p: [0, 0.14 + sh, 0] }, () =>
        towerRoof(k, 'dome', s.r - 0.04, i === 0 ? P.metal : P.roof.colour),
      );
      k.add('metal', box(0.08, sh * 0.9, 0.03), C.iron, { p: [0, 0.2, s.r + 0.02] });
    });
  }
  k.at({ p: [-1.55, 0, -1.1] }, () => flag(k, 2.2));
};

const clockTower: Builder = (k) => {
  const P = k.P;
  const w = 1.05 * P.width;
  const h = 3.0 * P.height;
  const stone = stoneTrim(P);
  k.add('matte', rbox(w + 0.3, 0.3, w + 0.3, 0.04), stone);
  k.add('matte', rbox(w, h, w, 0.03), P.wall.colour, { p: [0, 0.28, 0] });
  // Quoins / bands.
  if (P.variant === 0) {
    for (let y = 0.35; y < h; y += 0.32) {
      for (const [sx, sz] of [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ] as const) {
        const long = Math.round(y / 0.32) % 2 === 0;
        k.add('matte', box(long ? 0.26 : 0.16, 0.15, long ? 0.16 : 0.26), shade(stone, 1.15), {
          p: [sx * (w / 2 - 0.05), y, sz * (w / 2 - 0.05)],
        });
      }
    }
  } else {
    for (const f of [0.33, 0.66])
      k.add('matte', rbox(w + 0.08, 0.08, w + 0.08, 0.02), stone, { p: [0, 0.28 + h * f, 0] });
  }
  k.add('matte', rbox(w + 0.16, 0.12, w + 0.16, 0.03), stone, { p: [0, 0.28 + h, 0] });
  k.at({ p: [0, 0.28, w / 2] }, () => door(k, 0.36, 0.72, 'round'));
  for (const f of [0.38, 0.6])
    k.at({ p: [0, 0.28 + h * f, w / 2] }, () =>
      windowAt(k, 0.2, 0.32, { arch: 'round', mullions: false }),
    );
  // Clock faces on three sides.
  const cy = 0.28 + h - 0.55;
  for (const face of ['front', 'left', 'right'] as const) {
    k.at({ p: [0, cy, 0], r: [0, FACE[face], 0] }, () => {
      k.at({ p: [0, 0, w / 2] }, () => {
        const R = w * 0.34;
        k.add('matte', new THREE.CylinderGeometry(R, R, 0.04, 24).rotateX(Math.PI / 2), C.cream, {
          p: [0, 0, 0.02],
        });
        k.add('metal', new THREE.TorusGeometry(R, 0.03, 5, 24), P.metal, { p: [0, 0, 0.04] });
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          k.add('metal', box(0.02, i % 3 === 0 ? 0.07 : 0.04, 0.01), C.iron, {
            p: [Math.sin(a) * R * 0.8, Math.cos(a) * R * 0.8 - 0.02, 0.045],
            r: [0, 0, -a],
          });
        }
        const hour = (P.level % 12) / 12;
        k.add('metal', box(0.025, R * 0.5, 0.01), C.iron, {
          p: [0, 0, 0.055],
          r: [0, 0, -hour * TAU],
        });
        k.add('metal', box(0.018, R * 0.72, 0.01), C.iron, {
          p: [0, 0, 0.06],
          r: [0, 0, (-((P.level * 7) % 60) / 60) * TAU],
        });
      });
    });
  }
  // Open belfry with a bell.
  const by = 0.4 + h;
  const bh = 0.85;
  for (const [sx, sz] of [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    k.add('matte', box(0.18, bh, 0.18), P.wall.colour, {
      p: [sx * (w / 2 - 0.12), by, sz * (w / 2 - 0.12)],
    });
  }
  k.add(
    'metal',
    lathe(
      [
        [0, 0],
        [0.24, 0],
        [0.22, 0.06],
        [0.16, 0.2],
        [0.14, 0.38],
        [0.06, 0.44],
        [0, 0.44],
      ],
      14,
    ),
    P.metal,
    {
      p: [0, by + 0.2, 0],
    },
  );
  k.add('matte', rbox(w + 0.06, 0.1, w + 0.06, 0.02), stone, { p: [0, by + bh, 0] });
  k.at({ p: [0, by + bh + 0.1, 0] }, () => {
    if (P.roof.style === 'hip') hipRoof(k, w + 0.04, w + 0.04, w * 0.85, P.roof.colour);
    else if (P.roof.style === 'spire')
      towerRoof(k, 'spire', w * 0.58, P.roof.colour, { tall: 0.9 });
    else towerRoof(k, P.roof.style, w * 0.5, P.roof.colour, { sides: 16, tall: 0.8 });
  });
  if (P.count > 1) {
    k.at({ p: [-1.25, 0, -0.3], r: [0, 0.2, 0], s: 0.72 }, () =>
      house(k, {
        w: 1.3,
        d: 1.1,
        h: 0.9,
        wall: P.wall.colour,
        roof: 'gable',
        roofColour: P.roof.colour,
        chimney: true,
        shutters: true,
      }),
    );
  }
  k.at({ p: [w / 2 + 0.25, 0, -w / 2 - 0.1] }, () => flag(k, 2.4));
};

const villageWell: Builder = (k) => {
  const P = k.P;
  // Cobbled square.
  k.add('matte', cyl(1.25, 1.3, 0.05, 28), shade(C.stone, 1.12));
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    k.add('matte', rbox(0.3, 0.07, 0.16, 0.02), shade(C.stone, 0.9 + (i % 3) * 0.06), {
      p: [Math.sin(a) * 1.22, 0.02, Math.cos(a) * 1.22],
      r: [0, a, 0],
    });
  }
  const r = 0.58 * P.width;
  k.add(
    'matte',
    lathe(
      [
        [r - 0.12, 0.62],
        [r - 0.12, 0.04],
        [r, 0.04],
        [r, 0.56],
        [r + 0.06, 0.6],
        [r + 0.06, 0.68],
        [r - 0.14, 0.68],
        [r - 0.14, 0.62],
      ],
      18,
    ),
    P.wall.colour,
    {
      p: [0, 0.03, 0],
    },
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2;
    k.add('matte', box(0.03, 0.42, 0.005), shade(P.wall.colour, 0.8), {
      p: [Math.sin(a) * (r + 0.002), 0.12, Math.cos(a) * (r + 0.002)],
      r: [0, a, 0],
    });
  }
  k.add('glass', cyl(r - 0.12, r - 0.12, 0.02, 18), C.water, { p: [0, 0.42, 0] });
  // Posts, windlass and roof.
  const ph = 1.45 * P.height;
  for (const sx of [-1, 1])
    k.add('wood', box(0.09, ph, 0.09), P.trim, { p: [sx * (r + 0.02), 0.05, 0] });
  k.add(
    'wood',
    new THREE.CylinderGeometry(0.06, 0.06, 2 * r + 0.1, 10).rotateZ(Math.PI / 2),
    C.wood,
    { p: [0, 0.05 + ph * 0.62, 0] },
  );
  k.add('wood', box(0.04, 0.2, 0.04), C.woodDark, { p: [r + 0.12, 0.05 + ph * 0.62 - 0.17, 0.05] });
  k.add('metal', cyl(0.008, 0.008, ph * 0.3, 4), '#b8a27a', { p: [0, 0.05 + ph * 0.32, 0] });
  k.add(
    'wood',
    lathe(
      [
        [0, 0],
        [0.09, 0],
        [0.11, 0.16],
        [0.1, 0.16],
        [0, 0.02],
      ],
      10,
    ),
    C.wood,
    { p: [0, 0.05 + ph * 0.26, 0] },
  );
  k.at({ p: [0, 0.05 + ph, 0] }, () => {
    const style = P.roof.style;
    if (style === 'cone') towerRoof(k, 'cone', r + 0.1, P.roof.colour, { tall: 0.6, sides: 12 });
    else if (style === 'hip') hipRoof(k, 2 * r + 0.2, 2 * r * 0.7, 0.5, P.roof.colour);
    else gableRoof(k, 2 * r + 0.25, 2 * r * 0.75, 0.48, P.roof.colour, P.trim, style === 'thatch');
  });
  // Market stall.
  if (P.variant !== 2) {
    k.at({ p: [-1.55, 0, -0.55], r: [0, 0.55, 0] }, () => {
      k.add('wood', rbox(0.9, 0.5, 0.5, 0.02), C.woodLight);
      for (const [x, z] of [
        [-0.43, 0.23],
        [0.43, 0.23],
        [-0.43, -0.23],
        [0.43, -0.23],
      ] as const) {
        k.add('wood', box(0.05, z > 0 ? 1.15 : 1.3, 0.05), C.wood, { p: [x, 0, z] });
      }
      for (let i = 0; i < 6; i++) {
        k.add('matte', box(0.16, 0.03, 0.62), i % 2 ? '#f7f4ee' : P.accent, {
          p: [-0.4 + i * 0.16, 1.22, 0.02],
          r: [-0.22, 0, 0],
        });
      }
      const fruit = ['#e0832f', '#d64541', '#9bc53d', '#f6c445'];
      for (let i = 0; i < 8; i++) {
        k.add('matte', sphere(0.055, 8, 6), fruit[(i + P.level) % 4]!, {
          p: [-0.32 + (i % 4) * 0.2, 0.55, (Math.floor(i / 4) - 0.5) * 0.18],
        });
      }
    });
  } else {
    k.at({ p: [-1.6, 0, -0.4], r: [0, 0.5, 0] }, () => PROPS.cart(k));
  }
  const trees = [
    [1.45, -1.05],
    [-0.4, -1.75],
  ] as const;
  for (let i = 0; i < P.count; i++) {
    const [x, z] = trees[i]!;
    k.at({ p: [x, 0, z] }, () => tree(k, (2.2 + i * 0.3) * P.height, C.leaves[(P.level + i) % 5]!));
  }
  k.at({ p: [0.95, 0, -0.55] }, () => flag(k, 2.0));
};

const chapel: Builder = (k) => {
  const P = k.P;
  const w = 1.25 * P.width;
  const d = 2.1 * P.depth;
  const h = 1.35 * P.height;
  const stone = stoneTrim(P);
  const z0 = -0.2;
  k.at({ p: [0, 0, z0] }, () => {
    k.add('matte', rbox(w + 0.12, 0.16, d + 0.12, 0.03), stone);
    k.add('matte', rbox(w, h, d, 0.03), P.wall.colour, { p: [0, 0.14, 0] });
    // Buttresses.
    const n = P.count + 1;
    for (const sx of [-1, 1]) {
      for (let i = 0; i <= n; i++) {
        const z = -d / 2 + 0.1 + (i * (d - 0.2)) / n;
        k.add(
          'matte',
          lathe(
            [
              [0, 0],
              [0.1, 0],
              [0.1, h * 0.6],
              [0.04, h * 0.85],
              [0, h * 0.85],
            ],
            4,
            Math.PI / 4,
          ),
          stone,
          {
            p: [(sx * w) / 2, 0.14, z],
            s: [1.2, 1, 0.8],
          },
          { flat: true },
        );
      }
      for (let i = 0; i < n; i++) {
        const z = -d / 2 + 0.1 + ((i + 0.5) * (d - 0.2)) / n;
        k.at(
          { p: [(sx * w) / 2, 0.14 + h * 0.5, z], r: [0, sx > 0 ? FACE.right : FACE.left, 0] },
          () => windowAt(k, 0.2, 0.5, { arch: 'pointed', mullions: false, frame: stone }),
        );
      }
    }
    k.at({ p: [0, 0.14, d / 2] }, () => door(k, 0.4, 0.78, 'pointed'));
    // Rose window in the gable.
    k.at({ p: [0, 0.14 + h + 0.25, d / 2] }, () => {
      k.add('matte', new THREE.CylinderGeometry(0.24, 0.24, 0.05, 18).rotateX(Math.PI / 2), stone, {
        p: [0, 0, 0.02],
      });
      k.add(
        'glow',
        new THREE.CylinderGeometry(0.19, 0.19, 0.04, 18).rotateX(Math.PI / 2),
        GLOW[P.glow].base,
        { p: [0, 0, 0.04] },
      );
      for (let i = 0; i < 4; i++)
        k.add('matte', box(0.025, 0.38, 0.02), stone, {
          p: [0, -0.19, 0.06],
          r: [0, 0, (i / 4) * Math.PI],
        });
      k.add('matte', ring(0.08, 0.02, 4, 12).rotateX(Math.PI / 2), stone, { p: [0, 0, 0.06] });
    });
    k.at({ p: [0, 0.14 + h, 0], r: [0, Math.PI / 2, 0] }, () =>
      gableRoof(k, d, w, w * 0.8, P.roof.colour, P.wall.colour),
    );
    // Cross on the front gable.
    const cy = 0.14 + h + w * 0.8 + 0.12;
    k.add('metal', box(0.05, 0.4, 0.05), P.metal, { p: [0, cy, d / 2 - 0.02] });
    k.add('metal', box(0.24, 0.05, 0.05), P.metal, { p: [0, cy + 0.24, d / 2 - 0.02] });
  });
  // Steeple.
  const tw = 0.7 * P.width;
  const th = h + 1.1 * P.height;
  if (P.variant === 2) {
    // Bell-cote on the ridge.
    k.at({ p: [0, 0.14 + h + w * 0.55, z0 - d / 2 + 0.3] }, () => {
      k.add('matte', rbox(0.4, 0.5, 0.36, 0.02), P.wall.colour);
      k.add(
        'metal',
        lathe(
          [
            [0, 0],
            [0.12, 0],
            [0.08, 0.15],
            [0, 0.18],
          ],
          10,
        ),
        P.metal,
        { p: [0, 0.18, 0.2] },
      );
      towerRoofAt(k, 0.5, 'spire', 0.28);
    });
  } else {
    const x = P.variant === 0 ? 0 : w / 2 + tw / 2 - 0.05;
    const z = P.variant === 0 ? z0 - d / 2 - tw / 2 + 0.05 : z0 - d / 2 + tw / 2 + 0.1;
    k.at({ p: [x, 0, z] }, () => {
      k.add('matte', rbox(tw + 0.12, 0.18, tw + 0.12, 0.03), stone);
      k.add('matte', rbox(tw, th, tw, 0.03), P.wall.colour, { p: [0, 0.16, 0] });
      k.add('matte', rbox(tw + 0.08, 0.08, tw + 0.08, 0.02), stone, { p: [0, 0.16 + th, 0] });
      for (const face of ['front', 'left', 'right'] as const) {
        k.at({ p: [0, 0.16 + th - 0.42, 0], r: [0, FACE[face], 0] }, () =>
          k.at({ p: [0, 0, tw / 2] }, () => {
            k.add('matte', prism(pointedArchShape(0.24, 0.42), 0.04, 0, 6), '#2b2622', {
              p: [0, -0.2, 0.0],
            });
          }),
        );
      }
      k.at({ p: [0, 0.24 + th, 0] }, () =>
        towerRoof(k, 'spire', tw * 0.56, P.roof.colour, { tall: 1.15 }),
      );
    });
  }
};

function towerRoofAt(k: Kit, y: number, style: RoofStyle, r: number): void {
  k.at({ p: [0, y, 0] }, () => towerRoof(k, style, r, k.P.roof.colour));
}

/** Shared by the lakeside and frost lighthouses. */
function lighthouseBuild(k: Kit, frost: boolean): void {
  const P = k.P;
  // Islet of rocks in a pool.
  k.add('glass', cyl(2.25, 2.3, 0.05, 32), frost ? '#9cc9e6' : C.water, { p: [0, -0.02, 0] });
  const rocks = 11;
  for (let i = 0; i < rocks; i++) {
    const a = (i / rocks) * TAU + k.rng.range(-0.15, 0.15);
    const rr = k.rng.range(0.32, 0.5);
    const d = 1.15 + k.rng.range(-0.1, 0.15);
    k.add(
      'matte',
      rock(rr),
      frost ? shade(C.snow, 0.95) : shade(C.rock, k.rng.range(0.85, 1.1)),
      {
        p: [Math.sin(a) * d, rr * 0.35, Math.cos(a) * d],
        s: [1.2, 0.7, 1],
      },
      { jitter: rr * 0.3 },
    );
  }
  k.add('matte', cyl(1.05, 1.25, 0.32, 14), frost ? C.snow : shade(C.rock, 1.05), undefined, {
    jitter: 0.08,
  });
  const r0 = 0.66 * P.width;
  const r1 = 0.44 * P.width;
  const h = 3.3 * P.height;
  const base = 0.3;
  const stripes = P.count * 2;
  const stripeColour = frost ? P.roof.colour : P.accent === '#2e8b57' ? '#c0392b' : P.accent;
  const rAt = (y: number) => r0 + (r1 - r0) * (y / h);
  for (let i = 0; i < stripes; i++) {
    const y0 = (i / stripes) * h;
    const y1 = ((i + 1) / stripes) * h;
    k.add(
      'matte',
      lathe(
        [
          [rAt(y0), y0],
          [rAt(y1), y1],
        ],
        22,
      ),
      i % 2 ? stripeColour : P.wall.colour,
      { p: [0, base, 0] },
    );
  }
  k.add('matte', cyl(r0 + 0.1, r0 + 0.14, 0.16, 22), shade(C.stone, 0.9), {
    p: [0, base - 0.04, 0],
  });
  const tilt = Math.atan2(r0 - r1, h);
  k.at({ p: [0, base + 0.06, rAt(0.06) - 0.01], r: [-tilt, 0, 0] }, () =>
    door(k, 0.3, 0.56, 'round'),
  );
  for (const [f, a] of [
    [0.42, 0.55],
    [0.68, -0.45],
  ] as const) {
    const y = h * f;
    k.at({ p: [Math.sin(a) * rAt(y), base + y, Math.cos(a) * rAt(y)], r: [0, a, 0] }, () =>
      k.at({ r: [-tilt, 0, 0] }, () => windowAt(k, 0.14, 0.2, { mullions: false })),
    );
  }
  // Gallery.
  const gy = base + h;
  const gr = r1 + 0.26;
  k.add(
    'matte',
    lathe(
      [
        [0, 0],
        [r1, 0],
        [gr, 0.12],
        [gr, 0.2],
        [0, 0.2],
      ],
      22,
    ),
    shade(C.stone, 0.85),
    { p: [0, gy - 0.12, 0] },
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    k.add('metal', cyl(0.012, 0.012, 0.3, 4), C.iron, {
      p: [Math.sin(a) * (gr - 0.03), gy + 0.08, Math.cos(a) * (gr - 0.03)],
    });
  }
  k.add('metal', ring(gr - 0.03, 0.016, 4, 28), C.iron, { p: [0, gy + 0.38, 0] });
  // Lantern room.
  const lr = r1 * 0.72;
  k.add('matte', cyl(lr + 0.02, lr + 0.02, 0.18, 16), P.wall.colour, { p: [0, gy + 0.08, 0] });
  k.add('glow', cyl(lr - 0.02, lr - 0.02, 0.42, 16), GLOW[P.glow].base, { p: [0, gy + 0.26, 0] });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.add('metal', box(0.03, 0.42, 0.03), C.iron, {
      p: [Math.sin(a) * lr, gy + 0.26, Math.cos(a) * lr],
    });
  }
  k.at({ p: [0, gy + 0.68, 0] }, () => {
    const roofH = towerRoof(
      k,
      P.roof.style === 'cone' ? 'cone' : 'dome',
      lr + 0.06,
      frost ? P.roof.colour : P.roof.colour,
      { tall: 0.55 },
    );
    if (frost)
      k.add('matte', sphere(lr * 0.9, 12, 6), C.snow, { p: [0, roofH * 0.25, 0], s: [1, 0.35, 1] });
  });
  if (frost) {
    // Snow on the gallery and icicles beneath it.
    k.add('matte', ring(gr - 0.12, 0.09, 5, 24), C.snow, { p: [0, gy + 0.1, 0], s: [1, 0.6, 1] });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.1;
      const l = 0.12 + ((i * 7) % 5) * 0.04;
      k.add('ice', cone(0.03, l, 5).rotateX(Math.PI), '#dff4ff', {
        p: [Math.sin(a) * (gr - 0.04), gy - 0.12, Math.cos(a) * (gr - 0.04)],
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = 0.4 + i * 1.6;
      k.add('ice', new THREE.OctahedronGeometry(0.16, 0).scale(0.7, 2.2, 0.7), '#cfefff', {
        p: [Math.sin(a) * 1.0, 0.45, Math.cos(a) * 1.0],
        r: [0.3 * Math.cos(a), 0, -0.3 * Math.sin(a)],
      });
    }
  }
  if (P.variant === 1) {
    k.at({ p: [-1.1, 0.28, 0.35], r: [0, 0.6, 0], s: 0.62 }, () =>
      house(k, {
        w: 1.3,
        d: 1.0,
        h: 0.85,
        wall: P.wall.colour,
        roof: 'gable',
        roofColour: frost ? '#3f4a59' : P.roof.colour,
        chimney: true,
        windows: 2,
        shutters: !frost,
      }),
    );
    if (frost)
      k.add('matte', box(1.0, 0.08, 0.7), C.snow, { p: [-1.1, 1.05, 0.35], r: [0, 0.6, 0] });
  }
  k.at({ p: [0.6, 0.28, -0.75] }, () => flag(k, 1.8));
}

const lighthouse: Builder = (k) => lighthouseBuild(k, false);
const frostLighthouse: Builder = (k) => lighthouseBuild(k, true);

const watermill: Builder = (k) => {
  const P = k.P;
  const w = 1.75 * P.width;
  const d = 1.35 * P.depth;
  const h = 1.3 * P.height;
  const hx = -0.35;
  k.at({ p: [hx, 0, 0] }, () =>
    house(k, {
      w,
      d,
      h,
      wall: P.wall.colour,
      roof: P.roof.style,
      roofColour: P.roof.colour,
      chimney: true,
      shutters: true,
      windows: 2,
      timberFrame: P.wall.material === 'plaster',
    }),
  );
  // Millrace.
  const cx = hx + w / 2 + 0.36;
  k.add('glass', box(0.5, 0.05, 3.9), C.water, { p: [cx, 0.0, -0.1] });
  for (const sx of [-1, 1])
    k.add('matte', rbox(0.14, 0.2, 3.9, 0.03), shade(C.stone, 0.9), {
      p: [cx + sx * 0.32, 0, -0.1],
    });
  // Wheel.
  const R = Math.min(0.95, 0.68 * P.height + 0.2);
  const wy = R + 0.02;
  k.at({ p: [cx, wy, 0.15], r: [0, Math.PI / 2, 0] }, () => {
    for (const z of [-0.14, 0.14]) {
      k.add('wood', new THREE.TorusGeometry(R, 0.04, 5, 28), C.wood, { p: [0, 0, z] });
      k.add('wood', new THREE.TorusGeometry(R * 0.55, 0.03, 4, 20), C.wood, { p: [0, 0, z] });
    }
    k.add('metal', new THREE.CylinderGeometry(0.1, 0.1, 0.42, 10).rotateX(Math.PI / 2), C.iron);
    for (let i = 0; i < P.count; i++) {
      const a = (i / P.count) * TAU;
      k.add('wood', box(0.05, R, 0.05), C.woodDark, { p: [0, 0, -0.14], r: [0, 0, a] });
      k.add('wood', box(0.05, R, 0.05), C.woodDark, { p: [0, 0, 0.14], r: [0, 0, a] });
      k.add('wood', box(0.07, 0.24, 0.34), C.woodLight, {
        p: [-Math.sin(a) * (R - 0.08), Math.cos(a) * (R - 0.08) - 0.12, 0],
        r: [0, 0, a],
      });
    }
  });
  k.add('wood', new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8).rotateZ(Math.PI / 2), C.iron, {
    p: [cx - 0.2, wy, 0.15],
  });
  if (P.variant === 1) {
    // Overshot flume on trestles.
    const fy = wy + R + 0.12;
    k.add('wood', box(0.3, 0.14, 2.0), C.wood, { p: [cx, fy, -1.0] });
    k.add('glass', box(0.22, 0.03, 2.0), C.water, { p: [cx, fy + 0.1, -1.0] });
    for (const z of [-0.6, -1.5]) k.add('wood', box(0.06, fy, 0.06), C.woodDark, { p: [cx, 0, z] });
  }
  k.at({ p: [hx - w / 2 - 0.2, 0, -d / 2] }, () => flag(k, 2.0));
};

const treehouse: Builder = (k) => {
  const P = k.P;
  const th = 2.0 * P.height;
  // Trunk with flared roots.
  k.add(
    'wood',
    lathe(
      [
        [0, -0.02],
        [0.62, -0.02],
        [0.42, 0.14],
        [0.34, 0.5],
        [0.3, th * 0.7],
        [0.27, th + 0.9],
        [0, th + 0.9],
      ],
      12,
    ),
    C.woodDark,
    undefined,
    {
      jitter: 0.04,
    },
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    k.add(
      'wood',
      cone(0.12, 0.7, 6).rotateZ(-Math.PI / 2 + 0.25),
      C.woodDark,
      {
        p: [Math.sin(a) * 0.35, 0.08, Math.cos(a) * 0.35],
        r: [0, a - Math.PI / 2, 0],
      },
      { flat: true },
    );
  }
  // Platform with railing.
  const pr = 1.0 * P.width;
  k.add('wood', cyl(pr, pr, 0.1, 10), C.woodLight, { p: [0, th, 0] }, { flat: true });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    k.add(
      'wood',
      strut(
        [Math.sin(a) * 0.28, th - 0.9, Math.cos(a) * 0.28],
        [Math.sin(a) * pr * 0.85, th, Math.cos(a) * pr * 0.85],
        0.06,
      ),
      C.woodDark,
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    if (Math.abs(Math.sin(a / 2)) < 0.2) continue; // gap for the ladder at the front
    k.add('wood', box(0.04, 0.3, 0.04), C.wood, {
      p: [Math.sin(a) * (pr - 0.05), th + 0.1, Math.cos(a) * (pr - 0.05)],
    });
  }
  k.add('wood', ring(pr - 0.05, 0.022, 4, 20), C.wood, { p: [0, th + 0.4, 0] });
  // Hut on the platform.
  const hutAt = (x: number, y: number, z: number, s: number, yaw: number) =>
    k.at({ p: [x, y, z], r: [0, yaw, 0], s }, () => {
      if (P.roof.style === 'cone') {
        k.add('wood', cyl(0.45, 0.48, 0.7, 12), P.wall.colour);
        k.at({ p: [0, 0, 0.47] }, () => door(k, 0.24, 0.48, 'round'));
        k.at({ p: [0.32, 0.48, 0.34], r: [0, 0.75, 0] }, () =>
          windowAt(k, 0.16, 0.16, { mullions: false }),
        );
        k.at({ p: [0, 0.7, 0] }, () =>
          towerRoof(k, 'cone', 0.5, P.roof.colour, { sides: 12, tall: 0.75 }),
        );
      } else {
        house(k, {
          w: 0.95,
          d: 0.8,
          h: 0.66,
          wall: P.wall.colour,
          roof: P.roof.style,
          roofColour: P.roof.colour,
          windows: 0,
          base: false,
          sideWindows: true,
        });
      }
    });
  hutAt(0, th + 0.05, -0.05, 1, 0);
  // Canopy clumps behind and around.
  const clumps: Array<[number, number, number, number]> = [
    [0, th + 1.7, -0.6, 0.85],
    [-0.75, th + 1.3, -0.4, 0.65],
    [0.8, th + 1.35, -0.5, 0.7],
    [-0.35, th + 2.2, -0.3, 0.6],
    [0.45, th + 2.05, -0.1, 0.55],
    [0, th + 1.1, -1.0, 0.7],
  ];
  for (const [x, y, z, r] of clumps) {
    k.add(
      'matte',
      new THREE.IcosahedronGeometry(r, 1),
      shade(k.rng.pick(C.leaves), k.rng.range(0.85, 1.1)),
      { p: [x, y, z] },
      { jitter: 0.12 },
    );
  }
  // Ladder.
  const lz = pr + 0.35;
  for (const x of [-0.17, 0.17])
    k.add('wood', strut([x, 0, lz], [x, th + 0.05, pr - 0.05], 0.045), C.wood);
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    k.add('wood', box(0.34, 0.035, 0.035), C.woodLight, {
      p: [0, th * t, lz + (pr - 0.05 - lz) * t],
    });
  }
  // Second hut on a branch.
  if (P.count > 1) {
    k.add('wood', strut([0.2, th * 0.7, 0], [1.3, th * 0.6, -0.3], 0.09), C.woodDark);
    k.add(
      'wood',
      cyl(0.5, 0.5, 0.08, 8),
      C.woodLight,
      { p: [1.3, th * 0.6, -0.3] },
      { flat: true },
    );
    hutAt(1.3, th * 0.6 + 0.05, -0.3, 0.62, -0.4);
  }
  k.add('metal', cyl(0.008, 0.008, 0.3, 4), C.iron, { p: [-0.6, th + 0.6, 0.55] });
  k.add('glow', sphere(0.08, 8, 6), GLOW[P.glow].base, { p: [-0.6, th + 0.55, 0.55] });
  k.at({ p: [0, th + 2.5, -0.5] }, () => flag(k, 0.9));
};

const stoneBridge: Builder = (k) => {
  const P = k.P;
  const L = 4.5 * Math.min(P.width, 1.1);
  const hw = 0.95 * P.depth;
  const deck = 0.95 * P.height;
  const n = P.count;
  // Stream along z with rocky banks.
  k.add('glass', box(1.9, 0.05, 5.0), C.water, { p: [0, -0.02, 0] });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -2.0 + i * 1.0 + k.rng.range(-0.2, 0.2);
      if (Math.abs(z) < hw / 2 + 0.2) continue;
      const r = k.rng.range(0.16, 0.26);
      k.add(
        'matte',
        rock(r),
        shade(C.rock, k.rng.range(0.85, 1.1)),
        { p: [sx * 1.0, r * 0.35, z], s: [1, 0.6, 1.2] },
        { jitter: r * 0.3 },
      );
    }
  }
  // Side profile: a humped deck with arches cut out.
  const top = (x: number) => 0.32 + (deck - 0.32) * Math.cos(((x / (L / 2)) * Math.PI) / 2) ** 0.6;
  const s = new THREE.Shape();
  s.moveTo(-L / 2, -0.1);
  s.lineTo(L / 2, -0.1);
  for (let i = 16; i >= 0; i--) {
    const x = -L / 2 + (i / 16) * L;
    s.lineTo(x, top(x));
  }
  const span = n === 1 ? 1.6 : n === 2 ? 0.95 : 0.72;
  const pier = n === 1 ? 0 : (L * 0.62 - n * span) / Math.max(1, n - 1);
  const start = -(n * span + (n - 1) * pier) / 2;
  const archTops: number[] = [];
  for (let i = 0; i < n; i++) {
    const cx = start + span / 2 + i * (span + pier);
    const r = span / 2;
    const spring = Math.max(0.0, top(cx) - r - 0.2);
    const hole = new THREE.Path();
    hole.moveTo(cx - r, -0.05);
    hole.lineTo(cx + r, -0.05);
    hole.lineTo(cx + r, spring);
    hole.absarc(cx, spring, r, 0, Math.PI, false);
    hole.lineTo(cx - r, -0.05);
    s.holes.push(hole);
    archTops.push(cx);
  }
  k.add('matte', prism(s, hw, 0.03, 10), P.wall.colour, { r: [0, 0, 0] });
  // Voussoir ring stones around each arch face.
  for (const cx of archTops) {
    const r = span / 2;
    const spring = Math.max(0, top(cx) - r - 0.2);
    for (const side of [-1, 1]) {
      for (let j = 0; j <= 6; j++) {
        const a = (j / 6) * Math.PI;
        k.add('matte', box(0.07, 0.14, 0.04), shade(P.wall.colour, 0.82), {
          p: [
            cx + Math.cos(a) * (r + 0.05),
            spring + Math.sin(a) * (r + 0.05) - 0.07,
            side * (hw / 2 + 0.01),
          ],
          r: [0, 0, a - Math.PI / 2],
        });
      }
    }
  }
  // Parapets following the hump, and a cobbled deck.
  for (const side of [-1, 1]) {
    const par = new THREE.Shape();
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 16; i++) {
      const x = -L / 2 + 0.12 + (i / 16) * (L - 0.24);
      pts.push([x, top(x) - 0.02]);
    }
    par.moveTo(pts[0]![0], pts[0]![1]);
    for (const [x, y] of pts) par.lineTo(x, y + 0.24);
    for (const [x, y] of pts.slice().reverse()) par.lineTo(x, y);
    k.add('matte', prism(par, 0.12, 0.015), shade(P.wall.colour, 1.06), {
      p: [0, 0, side * (hw / 2 - 0.06)],
    });
    k.add('matte', prism(par, 0.15, 0.015), shade(P.wall.colour, 0.9), {
      p: [0, 0.24, side * (hw / 2 - 0.06)],
      s: [1, 0.15, 1],
    });
  }
  const deckShape = new THREE.Shape();
  for (let i = 0; i <= 16; i++) {
    const x = -L / 2 + (i / 16) * L;
    if (i === 0) deckShape.moveTo(x, top(x));
    else deckShape.lineTo(x, top(x));
  }
  for (let i = 16; i >= 0; i--) {
    const x = -L / 2 + (i / 16) * L;
    deckShape.lineTo(x, top(x) + 0.03);
  }
  k.add('matte', prism(deckShape, hw - 0.24), '#a8957a');
  // Lamps on the parapet ends.
  for (const sx of [-1, 1]) {
    k.at({ p: [sx * (L / 2 - 0.18), top(sx * (L / 2 - 0.18)) + 0.22, hw / 2 - 0.06] }, () => {
      k.add('matte', rbox(0.16, 0.12, 0.16, 0.02), shade(P.wall.colour, 0.9));
      k.add('metal', cyl(0.02, 0.025, 0.5, 6), C.iron, { p: [0, 0.1, 0] });
      k.add('glow', box(0.1, 0.12, 0.1), GLOW[P.glow].base, { p: [0, 0.58, 0] });
      k.add('metal', cone(0.09, 0.08, 4), C.iron, { p: [0, 0.7, 0], r: [0, Math.PI / 4, 0] });
    });
  }
  if (P.variant === 1) {
    k.at({ p: [-L / 2 + 0.4, 0, -1.3], r: [0, 0.3, 0], s: 0.6 }, () =>
      house(k, {
        w: 1.2,
        d: 1.1,
        h: 1.0,
        wall: shade(P.wall.colour, 1.05),
        roof: P.roof.style,
        roofColour: P.roof.colour,
        chimney: true,
        windows: 1,
      }),
    );
  }
  k.at({ p: [L / 2 - 0.3, 0, -0.9] }, () => flag(k, 1.8));
};

const rangerLodge: Builder = (k) => {
  const P = k.P;
  const w = 1.9 * P.width;
  const d = 1.4 * P.depth;
  const h = 1.15 * P.height;
  const logR = 0.085;
  const rows = Math.round(h / (logR * 2));
  k.add('matte', rbox(w + 0.2, 0.16, d + 0.2, 0.03), shade(C.stone, 0.8));
  for (let i = 0; i < rows; i++) {
    const y = 0.16 + logR + i * logR * 2;
    const c = shade(P.wall.colour, 0.92 + (i % 2) * 0.12);
    for (const z of [d / 2, -d / 2]) {
      k.add('wood', new THREE.CylinderGeometry(logR, logR, w + 0.3, 7).rotateZ(Math.PI / 2), c, {
        p: [0, y, z],
      });
    }
    for (const x of [w / 2, -w / 2]) {
      k.add('wood', new THREE.CylinderGeometry(logR, logR, d + 0.3, 7).rotateX(Math.PI / 2), c, {
        p: [x, y + logR, 0],
      });
    }
  }
  // Infill behind the logs.
  k.add('wood', box(w - 0.05, h, d - 0.05), shade(P.wall.colour, 0.7), { p: [0, 0.16, 0] });
  const top = 0.16 + rows * logR * 2;
  k.at({ p: [0, 0.16, d / 2 + logR] }, () => door(k, 0.36, 0.7, 'square'));
  for (const x of [-w * 0.3, w * 0.3])
    k.at({ p: [x, 0.16 + h * 0.62, d / 2 + logR] }, () =>
      windowAt(k, 0.26, 0.26, { shutters: true }),
    );
  k.at({ p: [0, top, 0] }, () =>
    houseRoof(
      k,
      P.roof.style,
      w + 0.1,
      d + 0.1,
      d * 0.75,
      P.roof.colour,
      shade(P.wall.colour, 0.85),
    ),
  );
  // Fieldstone chimney.
  const cx = w / 2 + 0.2;
  const ch = top + d * 0.75 + 0.3;
  for (let y = 0; y < ch; y += 0.2) {
    k.add(
      'matte',
      rbox(0.38 - y * 0.03, 0.2, 0.38 - y * 0.03, 0.03),
      shade(C.stone, 0.85 + ((y * 10) % 3) * 0.08),
      { p: [cx, y, -0.1] },
      { jitter: 0.03 },
    );
  }
  smokePuffs(k, cx, ch + 0.15, -0.1, 3);
  // Porch.
  const pz = d / 2 + 0.45;
  k.add('wood', box(w * 0.8, 0.1, 0.6), C.woodLight, { p: [0, 0.06, pz - 0.05] });
  for (const sx of [-1, 1])
    k.add('wood', cyl(0.045, 0.05, h * 0.85, 7), C.wood, { p: [sx * w * 0.38, 0.14, pz + 0.18] });
  k.add('tile', box(w * 0.86, 0.06, 0.75), shade(P.roof.colour, 0.9), {
    p: [0, 0.14 + h * 0.85, pz - 0.05],
    r: [0.28, 0, 0],
  });
  if (P.variant === 1) {
    // Antler sign above the door.
    k.add('wood', box(0.5, 0.16, 0.03), C.woodLight, {
      p: [0, 0.16 + h * 0.72, d / 2 + logR + 0.04],
    });
    for (const sx of [-1, 1]) {
      k.add(
        'matte',
        strut(
          [sx * 0.05, 0.16 + h * 0.86, d / 2 + 0.15],
          [sx * 0.25, 0.16 + h * 1.02, d / 2 + 0.15],
          0.025,
        ),
        C.cream,
      );
      k.add(
        'matte',
        strut(
          [sx * 0.17, 0.16 + h * 0.95, d / 2 + 0.15],
          [sx * 0.2, 0.16 + h * 1.06, d / 2 + 0.15],
          0.02,
        ),
        C.cream,
      );
    }
  }
  if (P.count > 1) {
    // Fire lookout tower.
    k.at({ p: [-1.45, 0, -1.25] }, () => {
      const th = 2.6 * P.height;
      for (const [x, z] of [
        [-0.3, -0.3],
        [0.3, -0.3],
        [0.3, 0.3],
        [-0.3, 0.3],
      ] as const) {
        k.add('wood', strut([x * 1.4, 0, z * 1.4], [x, th, z], 0.06), C.wood);
      }
      for (const y of [th * 0.35, th * 0.7]) {
        const s = 1.4 - (y / th) * 0.4;
        for (const [a, b] of [
          [
            [-0.3, 0.3],
            [0.3, 0.3],
          ],
          [
            [-0.3, -0.3],
            [-0.3, 0.3],
          ],
        ] as const) {
          k.add(
            'wood',
            strut([a[0] * s, y, a[1] * s], [b[0] * s, y, b[1] * s], 0.035),
            C.woodLight,
          );
        }
      }
      k.add('wood', box(0.8, 0.08, 0.8), C.woodLight, { p: [0, th, 0] });
      k.add('wood', box(0.66, 0.4, 0.66), P.wall.colour, { p: [0, th + 0.08, 0] });
      k.add('glow', box(0.5, 0.18, 0.67), GLOW[P.glow].base, { p: [0, th + 0.24, 0] });
      k.at({ p: [0, th + 0.48, 0] }, () => hipRoof(k, 0.78, 0.78, 0.36, P.roof.colour));
    });
  }
  k.at({ p: [w / 2 - 0.1, 0, d / 2 + 0.75] }, () => flag(k, 1.9));
};

const pagoda: Builder = (k) => {
  const P = k.P;
  const n = P.count;
  const b0 = 1.45 * P.width;
  // Stepped platform.
  k.add('matte', rbox(b0 + 1.0, 0.18, b0 + 1.0, 0.04), shade(C.stone, 0.95));
  k.add('matte', rbox(b0 + 0.6, 0.18, b0 + 0.6, 0.04), shade(C.stone, 1.08), { p: [0, 0.16, 0] });
  for (let i = 0; i < 3; i++)
    k.add('matte', box(0.7, 0.08, 0.18), shade(C.stone, 1.02), {
      p: [0, i * 0.11, b0 / 2 + 0.38 + (2 - i) * 0.12],
    });
  const budget = 6.1 - 0.34 - 0.9;
  const tierH = Math.min(0.78 * P.height, budget / n - 0.34);
  let y = 0.34;
  const pillar = P.trim === '#f1ece2' ? '#8e2a22' : P.trim;
  for (let i = 0; i < n; i++) {
    const b = b0 * (1 - i * (0.5 / n));
    k.add('matte', rbox(b, tierH, b, 0.03), P.wall.colour, { p: [0, y, 0] });
    for (const [sx, sz] of [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      k.add('wood', box(0.08, tierH, 0.08), pillar, { p: [(sx * b) / 2, y, (sz * b) / 2] });
    }
    k.add('wood', rbox(b + 0.08, 0.08, b + 0.08, 0.02), pillar, { p: [0, y + tierH - 0.08, 0] });
    if (i === 0)
      k.at({ p: [0, y, b / 2] }, () =>
        door(k, 0.4, Math.min(0.66, tierH * 0.85), 'square', '#6b2a20'),
      );
    else {
      k.at({ p: [0, y + tierH * 0.55, b / 2] }, () =>
        windowAt(k, 0.24, Math.min(0.3, tierH * 0.45), { mullions: true, frame: pillar }),
      );
      // Balcony rail.
      k.add('wood', box(b + 0.2, 0.035, 0.035), pillar, { p: [0, y + 0.16, b / 2 + 0.1] });
    }
    const roofR = (b / 2) * Math.SQRT2;
    k.at({ p: [0, y + tierH, 0] }, () => {
      towerRoof(k, 'curved', roofR, P.roof.colour, { sides: 4, tall: 0.55 });
      // Bells at the eaves corners.
      for (let c = 0; c < 4; c++) {
        const a = Math.PI / 4 + (c * Math.PI) / 2;
        const rr = roofR + 0.42 + 0.06;
        k.add(
          'metal',
          lathe(
            [
              [0, 0],
              [0.04, 0],
              [0.03, 0.06],
              [0, 0.07],
            ],
            6,
          ),
          P.metal,
          { p: [Math.sin(a) * rr, 0.02, Math.cos(a) * rr] },
        );
      }
    });
    y += tierH + roofR * 0.32;
  }
  // Sorin finial.
  k.add('metal', cyl(0.03, 0.04, 0.9, 6), P.metal, { p: [0, y - 0.1, 0] });
  for (let i = 0; i < 5; i++)
    k.add('metal', ring(0.1 - i * 0.012, 0.022, 4, 10), P.metal, { p: [0, y + 0.1 + i * 0.12, 0] });
  k.add('metal', sphere(0.06, 8, 6), P.metal, { p: [0, y + 0.82, 0] });
  // Stone lanterns at the front.
  if (P.variant === 1) {
    for (const sx of [-1, 1]) {
      k.at({ p: [sx * (b0 / 2 + 0.25), 0.34, b0 / 2 + 0.1] }, () => {
        k.add('matte', cyl(0.06, 0.08, 0.4, 6), C.stone);
        k.add('glow', box(0.16, 0.14, 0.16), GLOW[P.glow].base, { p: [0, 0.4, 0] });
        k.add(
          'matte',
          cone(0.16, 0.12, 4),
          C.stone,
          { p: [0, 0.54, 0], r: [0, Math.PI / 4, 0] },
          { flat: true },
        );
      });
    }
  }
};

const elvenArch: Builder = (k) => {
  const P = k.P;
  const stone = P.wall.colour;
  // Circular steps.
  for (let i = 0; i < 3; i++) {
    k.add('matte', cyl(1.45 - i * 0.22, 1.47 - i * 0.22, 0.1, 28), shade(stone, 0.92 + i * 0.05), {
      p: [0, i * 0.1, 0],
    });
  }
  const zs = [0.45, -0.45, -1.25];
  for (let a = 0; a < P.count; a++) {
    const s = 1 - a * 0.12;
    const z = zs[a]!;
    const w = 1.75 * P.width * s;
    const hs = 2.0 * P.height * s;
    const by = 0.3;
    k.at({ p: [0, by, z] }, () => {
      // Columns.
      for (const sx of [-1, 1]) {
        k.add(
          'matte',
          lathe(
            [
              [0, 0],
              [0.24, 0],
              [0.24, 0.1],
              [0.17, 0.16],
              [0.14, hs - 0.18],
              [0.22, hs - 0.07],
              [0.22, hs],
              [0, hs],
            ],
            12,
          ),
          stone,
          {
            p: [(sx * w) / 2, 0, 0],
          },
        );
        // Leaf-crowned finials.
        if (a === 0) {
          k.at({ p: [(sx * w) / 2, hs + w * 0.55, 0] }, () => {
            if (P.roof.style === 'spire') {
              k.add(
                'matte',
                lathe(
                  [
                    [0, 0],
                    [0.12, 0],
                    [0.08, 0.3],
                    [0.02, 0.9],
                    [0, 0.95],
                  ],
                  8,
                ),
                stone,
                undefined,
                { flat: true },
              );
            } else {
              k.add('matte', sphere(0.14, 12, 8), stone, { p: [0, 0.1, 0] });
            }
            k.add('glow', new THREE.OctahedronGeometry(0.07, 0), GLOW[P.glow].base, {
              p: [0, P.roof.style === 'spire' ? 1.05 : 0.32, 0],
            });
          });
        }
      }
      // Pointed arch band.
      const r = w * 0.95;
      const band = new THREE.Shape();
      const thick = 0.26;
      const seg = 10;
      const outer: Array<[number, number]> = [];
      const inner: Array<[number, number]> = [];
      const half = (
        rad: number,
        cx: number,
        from: number,
        to: number,
        out: Array<[number, number]>,
      ) => {
        for (let i = 0; i <= seg; i++) {
          const t = from + ((to - from) * i) / seg;
          out.push([cx + Math.cos(t) * rad, Math.sin(t) * rad]);
        }
      };
      // Each half is an arc centred on the opposite springer; tA is where it reaches x = 0.
      const leftCentre = w / 2 - r;
      const rightCentre = -w / 2 + r;
      const tA = (rad: number) => Math.acos((r - w / 2) / rad);
      half(r + thick / 2, leftCentre, 0, tA(r + thick / 2), outer);
      const innerRight: Array<[number, number]> = [];
      half(r - thick / 2, leftCentre, 0, tA(r - thick / 2), innerRight);
      const outerLeft: Array<[number, number]> = [];
      half(r + thick / 2, rightCentre, Math.PI - tA(r + thick / 2), Math.PI, outerLeft);
      const innerLeft: Array<[number, number]> = [];
      half(r - thick / 2, rightCentre, Math.PI - tA(r - thick / 2), Math.PI, innerLeft);
      const outerPath = [...outer, ...outerLeft.slice(1)];
      const innerPath = [...innerRight, ...innerLeft.slice(1)].reverse();
      inner.push(...innerPath);
      band.moveTo(outerPath[0]![0], outerPath[0]![1]);
      for (const [x, y] of outerPath.slice(1)) band.lineTo(x, y);
      for (const [x, y] of inner) band.lineTo(x, y);
      k.add('matte', prism(band, 0.36, 0.03), shade(stone, 1.04), { p: [0, hs, 0] });
      const apex = hs + Math.sin(tA(r)) * r;
      // Keystone gem and hanging orb.
      k.add('glow', new THREE.OctahedronGeometry(0.11, 0), GLOW[P.glow].base, {
        p: [0, apex + 0.05, 0.14],
        s: [1, 1.4, 0.6],
      });
      if (a === 0) {
        k.add('metal', cyl(0.006, 0.006, apex - hs * 0.95 - 0.1, 4), P.metal, {
          p: [0, hs * 0.95 + 0.1, 0],
        });
        k.add('glow', sphere(0.12, 14, 10), GLOW[P.glow].base, { p: [0, hs * 0.95, 0] });
      }
      // Vines along the arch.
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        const pt = outerPath[Math.round(t * (outerPath.length - 1))]!;
        k.add(
          'matte',
          new THREE.IcosahedronGeometry(0.07 + ((i * 3) % 4) * 0.015, 0),
          shade(C.leaves[i % 5]!, 0.95),
          {
            p: [pt[0], hs + pt[1], 0.12],
          },
          { flat: true },
        );
        if (i % 3 === 1)
          k.add('matte', sphere(0.03, 6, 4), C.flowers[(i + P.level) % C.flowers.length]!, {
            p: [pt[0], hs + pt[1] + 0.05, 0.2],
          });
      }
      if (P.variant === 1 && a === 0) {
        for (const sx of [-1, 1]) {
          k.add('metal', cyl(0.005, 0.005, 0.5, 3), P.metal, { p: [sx * w * 0.25, hs + 0.1, 0] });
          k.add(
            'glow',
            lathe(
              [
                [0, 0],
                [0.06, 0.02],
                [0.07, 0.12],
                [0.03, 0.16],
                [0, 0.16],
              ],
              8,
            ),
            GLOW[P.glow].base,
            {
              p: [sx * w * 0.25, hs - 0.06, 0],
            },
          );
        }
      }
    });
  }
  k.at({ p: [1.2, 0.3, -1.4] }, () => flag(k, 2.4));
};

const castle: Builder = (k) => {
  const P = k.P;
  const ax = 1.2 * P.width;
  const az = 0.95 * P.depth;
  const wh = 1.15 * P.height;
  const stone = P.wall.colour;
  const dark = shade(stone, 0.8);
  // Mound.
  k.add(
    'matte',
    lathe(
      [
        [0, 0.3],
        [1.95, 0.3],
        [2.2, 0.06],
        [2.28, -0.02],
        [0, -0.02],
      ],
      20,
    ),
    '#7d8a5a',
    undefined,
    {
      jitter: 0.03,
    },
  );
  const y0 = 0.3;
  const merlons = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.floor(len / 0.26));
    const ang = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i += 2) {
      const t = (i + 0.5) / n;
      k.add('matte', rbox(0.13, 0.18, 0.2, 0.015), stone, {
        p: [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t],
        r: [0, ang, 0],
      });
    }
  };
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    k.add('matte', rbox(0.28, wh, len, 0.03), stone, {
      p: [(x0 + x1) / 2, y0, (z0 + z1) / 2],
      r: [0, ang, 0],
    });
    k.add('matte', rbox(0.36, 0.08, len, 0.02), dark, {
      p: [(x0 + x1) / 2, y0 + wh - 0.02, (z0 + z1) / 2],
      r: [0, ang, 0],
    });
    merlons(x0, z0, x1, z1, y0 + wh + 0.05);
  };
  const gw = 0.95;
  wall(-ax, az, -gw / 2, az);
  wall(gw / 2, az, ax, az);
  wall(-ax, -az, ax, -az);
  wall(-ax, -az, -ax, az);
  wall(ax, -az, ax, az);
  // Gatehouse.
  const gh = wh + 0.5;
  k.add('matte', rbox(gw, gh, 0.55, 0.03), stone, { p: [0, y0, az] });
  k.add('matte', rbox(gw + 0.12, 0.1, 0.65, 0.02), dark, { p: [0, y0 + gh - 0.02, az] });
  merlons(-gw / 2, az + 0.28, gw / 2, az + 0.28, y0 + gh + 0.05);
  k.add('matte', prism(archShape(0.5, 0.75), 0.04), '#2a2420', { p: [0, y0, az + 0.28] });
  for (let i = 0; i < 4; i++)
    k.add('metal', box(0.025, 0.62, 0.02), C.iron, { p: [-0.18 + i * 0.12, y0 + 0.08, az + 0.31] });
  for (let i = 0; i < 3; i++)
    k.add('metal', box(0.48, 0.025, 0.02), C.iron, { p: [0, y0 + 0.2 + i * 0.18, az + 0.31] });
  k.at({ p: [0, y0 + gh - 0.38, az + 0.28] }, () =>
    windowAt(k, 0.12, 0.2, { arch: 'round', mullions: false, frame: dark }),
  );
  // Drawbridge ramp.
  k.add('wood', box(0.55, 0.05, 0.75), C.wood, { p: [0, 0.18, az + 0.62], r: [0.38, 0, 0] });
  // Keep.
  const kw = 1.05 * P.width;
  const kh = 2.4 * P.height;
  k.at({ p: [0, y0, -0.3] }, () => {
    k.add('matte', rbox(kw, kh, kw * 0.9, 0.03), stone);
    k.add('matte', rbox(kw + 0.14, 0.1, kw * 0.9 + 0.14, 0.02), dark, { p: [0, kh - 0.02, 0] });
    for (const f of [0.55, 0.8])
      k.at({ p: [0, kh * f, kw * 0.45] }, () =>
        windowAt(k, 0.16, 0.26, { arch: 'round', mullions: false, frame: dark }),
      );
    for (const face of ['left', 'right'] as const) {
      k.at({ p: [face === 'left' ? -kw / 2 : kw / 2, kh * 0.75, 0], r: [0, FACE[face], 0] }, () =>
        windowAt(k, 0.14, 0.24, { arch: 'round', mullions: false, frame: dark }),
      );
    }
    if (P.variant === 0) {
      const merl = (x0: number, z0: number, x1: number, z1: number) =>
        merlons(x0, z0, x1, z1, kh + 0.05);
      const hx = kw / 2 + 0.04;
      const hz = kw * 0.45 + 0.04;
      merl(-hx, hz, hx, hz);
      merl(-hx, -hz, hx, -hz);
      merl(-hx, -hz, -hx, hz);
      merl(hx, -hz, hx, hz);
      k.at({ p: [kw / 2 - 0.1, kh, -kw * 0.35] }, () => {
        k.add('matte', cyl(0.2, 0.2, 0.5, 12), stone);
        k.at({ p: [0, 0.5, 0] }, () =>
          towerRoof(k, P.roof.style === 'flat' ? 'cone' : P.roof.style, 0.22, P.roof.colour),
        );
      });
      k.at({ p: [-kw / 4, kh, 0] }, () => flag(k, 1.4));
    } else {
      k.at({ p: [0, kh, 0] }, () =>
        hipRoof(k, kw + 0.05, kw * 0.9 + 0.05, kw * 0.6, P.roof.colour),
      );
      k.at({ p: [0, kh + kw * 0.6, 0] }, () => flag(k, 1.0));
    }
  });
  // Corner towers.
  const corners: Array<[number, number]> =
    P.count >= 4
      ? [
          [-ax, az],
          [ax, az],
          [ax, -az],
          [-ax, -az],
        ]
      : P.count === 3
        ? [
            [-ax, az],
            [ax, az],
            [ax, -az],
          ]
        : [
            [-ax, az],
            [ax, az],
          ];
  const tr = 0.4;
  const th = wh + 0.75 * P.height;
  corners.forEach(([x, z], i) => {
    k.at({ p: [x, y0, z] }, () => {
      k.add('matte', cyl(tr, tr + 0.05, th, 16), stone);
      k.add(
        'matte',
        lathe(
          [
            [tr - 0.02, 0],
            [tr + 0.1, 0.08],
            [tr + 0.1, 0.2],
            [0, 0.2],
          ],
          16,
        ),
        dark,
        { p: [0, th, 0] },
      );
      for (const a of [0.3, -0.3]) {
        k.add('matte', box(0.05, 0.24, 0.02), '#2a2420', {
          p: [Math.sin(a) * (tr + 0.01), th * 0.55, Math.cos(a) * (tr + 0.01)],
          r: [0, a, 0],
        });
      }
      k.at({ p: [0, th + 0.2, 0] }, () => {
        if (P.roof.style === 'flat') towerRoof(k, 'flat', tr + 0.06, P.roof.colour);
        else
          towerRoof(k, P.roof.style, tr + 0.08, P.roof.colour, {
            tall: P.roof.style === 'spire' ? 0.7 : 1,
          });
      });
      if (i === 0 && P.roof.style !== 'flat')
        k.at({ p: [0, th + 0.2 + (tr + 0.08) * 1.9 + 0.1, 0] }, () => flag(k, 0.7));
    });
  });
};

const monastery: Builder = (k) => {
  const P = k.P;
  const n = P.count;
  let y = 0;
  let z = 0.15;
  // Terraces climbing the slope.
  for (let i = 0; i < n; i++) {
    const w = 3.6 * P.width - i * 0.75;
    const d = 2.7 * P.depth - i * 0.6;
    const th = 0.42 * P.height;
    k.add(
      'matte',
      rbox(w, th, d, 0.04),
      shade(C.stone, 0.88 + i * 0.05),
      { p: [0, y, z] },
      { jitter: 0.02 },
    );
    // Steps up the front.
    for (let s = 0; s < 3; s++)
      k.add('matte', box(0.5, (th * (s + 1)) / 3, 0.14), shade(C.stone, 1.05), {
        p: [0, y, z + d / 2 + 0.36 - s * 0.14],
      });
    y += th;
    z -= 0.28;
  }
  // Main hall: tapering whitewashed walls with a dark red band.
  const hw = 1.55 * P.width;
  const hh = 1.2 * P.height;
  const hd = 1.1 * P.depth;
  k.at({ p: [0, y, z - 0.1] }, () => {
    const taper = 0.08;
    k.add(
      'matte',
      lathe(
        [
          [0, 0],
          [hw / Math.SQRT2, 0],
          [(hw - taper * 2) / Math.SQRT2, hh],
          [0, hh],
        ],
        4,
        Math.PI / 4,
      ),
      P.wall.colour,
      {
        s: [1, 1, hd / hw],
      },
      { flat: true },
    );
    k.add('matte', box(hw - taper * 1.6, 0.24, hd - taper * 1.4), '#8e2a22', {
      p: [0, hh - 0.26, 0],
      s: [1.01, 1, 1.03],
    });
    k.at({ p: [0, 0, hd / 2 - taper / 2] }, () => door(k, 0.36, 0.62, 'square', '#7a2e22'));
    for (const x of [-hw * 0.3, hw * 0.3]) {
      k.at({ p: [x, hh * 0.55, hd / 2 - taper * 0.6] }, () => {
        k.add(
          'matte',
          prism(
            polyShape([
              [-0.15, -0.2],
              [0.15, -0.2],
              [0.12, 0.16],
              [-0.12, 0.16],
            ]),
            0.04,
          ),
          '#2a2420',
          { p: [0, 0, 0.01] },
        );
        windowAt(k, 0.14, 0.2, { frame: '#2a2420' });
      });
    }
    k.at({ p: [0, hh, 0] }, () => {
      if (P.roof.style === 'curved')
        towerRoof(k, 'curved', (hw / 2) * Math.SQRT2 * 0.92, P.roof.colour, {
          sides: 4,
          tall: 0.8,
        });
      else if (P.roof.style === 'hip') hipRoof(k, hw, hd, 0.5, P.roof.colour);
      else {
        k.add('matte', rbox(hw + 0.08, 0.1, hd + 0.08, 0.02), '#5a2a22');
        for (const [sx, sz] of [
          [-1, 1],
          [1, 1],
        ] as const) {
          k.add(
            'metal',
            lathe(
              [
                [0, 0],
                [0.08, 0],
                [0.1, 0.1],
                [0.05, 0.2],
                [0.07, 0.28],
                [0, 0.4],
              ],
              8,
            ),
            P.metal,
            {
              p: [(sx * hw) / 2 - sx * 0.08, 0.1, (sz * hd) / 2 - 0.08],
            },
          );
        }
        k.add(
          'metal',
          lathe(
            [
              [0, 0],
              [0.16, 0],
              [0.2, 0.16],
              [0.1, 0.3],
              [0.12, 0.42],
              [0, 0.6],
            ],
            10,
          ),
          P.metal,
          { p: [0, 0.1, 0] },
        );
      }
    });
  });
  // Stupa beside the hall.
  if (P.variant === 1) {
    k.at({ p: [1.35 * P.width, y - 0.42 * P.height * (n > 1 ? 1 : 0), 0.7] }, () => {
      k.add('matte', rbox(0.55, 0.2, 0.55, 0.03), '#f2efe8');
      k.add(
        'matte',
        lathe(
          [
            [0, 0],
            [0.26, 0],
            [0.26, 0.05],
            [0.24, 0.2],
            [0.16, 0.36],
            [0, 0.4],
          ],
          14,
        ),
        '#f7f4ee',
        { p: [0, 0.18, 0] },
      );
      k.add('metal', cyl(0.04, 0.08, 0.5, 8), P.metal, { p: [0, 0.55, 0] });
      for (let i = 0; i < 4; i++)
        k.add('metal', ring(0.07 - i * 0.01, 0.015, 4, 8), P.metal, { p: [0, 0.65 + i * 0.09, 0] });
    });
  }
  // Prayer flags strung from the roof to a pole.
  const prayer = ['#3f6fb0', '#f7f4ee', '#d64541', '#2e8b57', '#f0c419'];
  const a: V3 = [-1.35 * P.width + 0.2, 0, 0.6];
  const poleH = y + 0.9;
  k.add('wood', cyl(0.025, 0.03, poleH, 6), C.woodDark, { p: [a[0], 0, a[2]] });
  const from = new THREE.Vector3(a[0], poleH, a[2]);
  const to = new THREE.Vector3(0, y + hh + 0.3, z - 0.1);
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const p = from.clone().lerp(to, t);
    p.y -= Math.sin(t * Math.PI) * 0.25;
    k.add('matte', box(0.1, 0.12, 0.008), prayer[i % 5]!, {
      p: [p.x, p.y - 0.12, p.z],
      r: [0, Math.atan2(to.x - from.x, to.z - from.z) + Math.PI / 2, 0],
    });
  }
  k.add('metal', beam([from.x, from.y, from.z], [to.x, to.y, to.z], 0.006, 3), C.iron);
  k.at({ p: [1.3 * P.width, y - 0.42 * P.height, -0.55] }, () => flag(k, 1.6));
};

const observatory: Builder = (k) => {
  const P = k.P;
  const dome = (x: number, z: number, r: number, h: number, scopeAngle: number) =>
    k.at({ p: [x, 0, z] }, () => {
      k.add('matte', cyl(r + 0.12, r + 0.16, 0.18, 24), stoneTrim(P));
      k.add('matte', cyl(r, r, h, 24), P.wall.colour, { p: [0, 0.16, 0] });
      k.add('matte', cyl(r + 0.05, r + 0.05, 0.1, 24), stoneTrim(P), {
        p: [0, 0.16 + h - 0.02, 0],
      });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.5;
        k.add('matte', box(0.06, h, 0.06), shade(P.wall.colour, 0.9), {
          p: [Math.sin(a) * (r + 0.01), 0.16, Math.cos(a) * (r + 0.01)],
          r: [0, a, 0],
        });
      }
      k.at({ p: [0, 0.16, r] }, () => door(k, 0.32, 0.6, 'round'));
      for (const a of [0.7, -0.7]) {
        k.at({ p: [Math.sin(a) * r, 0.16 + h * 0.62, Math.cos(a) * r], r: [0, a, 0] }, () =>
          windowAt(k, 0.16, 0.22, { arch: 'round', mullions: false }),
        );
      }
      const dy = 0.16 + h + 0.06;
      k.at({ p: [0, dy, 0], r: [0, scopeAngle, 0] }, () => {
        const R = r + 0.03;
        k.add('metal', new THREE.SphereGeometry(R, 28, 12, 0, TAU, 0, Math.PI / 2), P.roof.colour);
        // Ribs.
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + Math.PI / 8;
          k.add(
            'metal',
            new THREE.TorusGeometry(R + 0.005, 0.012, 3, 16, Math.PI / 2),
            shade(P.roof.colour, 0.8),
            { r: [0, a + Math.PI / 2, 0] },
          );
        }
        // Slit and telescope.
        const slit = new THREE.SphereGeometry(R + 0.01, 4, 10, -0.14, 0.28, 0.0, Math.PI / 2);
        k.add('matte', slit, '#1f2530');
        for (const sx of [-1, 1]) {
          k.add('metal', new THREE.TorusGeometry(R + 0.02, 0.018, 3, 14, Math.PI / 2), P.metal, {
            r: [0, sx * 0.16 - Math.PI / 2, 0],
          });
        }
        k.add('metal', new THREE.CylinderGeometry(0.09, 0.12, 1.1, 12), P.metal, {
          p: [0, R * 0.55, R * 0.55],
          r: [0.75, 0, 0],
        });
        k.add('metal', ring(0.1, 0.025, 4, 12).rotateX(Math.PI / 2), shade(P.metal, 0.7), {
          p: [0, R * 0.55 + 0.4, R * 0.55 + 0.38],
          r: [0.75, 0, 0],
        });
      });
    });
  const r = 0.88 * P.width;
  const h = 1.25 * P.height;
  dome(-0.25, -0.15, r, h, k.rng.range(-0.5, 0.5));
  if (P.count > 1) dome(1.35, -0.6, 0.48, 0.8 * P.height, k.rng.range(-0.6, 0.2));
  else {
    k.at({ p: [1.3, 0, -0.35], r: [0, -0.35, 0], s: 0.62 }, () =>
      house(k, {
        w: 1.2,
        d: 1.1,
        h: 1.0,
        wall: P.wall.colour,
        roof: 'flat',
        roofColour: P.roof.colour,
        chimney: false,
        windows: 2,
      }),
    );
  }
  if (P.variant === 1) {
    // Sundial in front.
    k.add('matte', cyl(0.28, 0.3, 0.3, 14), C.stone, { p: [-1.2, 0, 1.05] });
    k.add(
      'metal',
      prism(
        polyShape([
          [0, 0],
          [0.22, 0],
          [0, 0.18],
        ]),
        0.015,
      ),
      P.metal,
      { p: [-1.2, 0.3, 1.05] },
    );
  }
  k.at({ p: [-1.3, 0, -0.9] }, () => flag(k, 2.4));
};

const wizardTower: Builder = (k) => {
  const P = k.P;
  const segs = P.count;
  const total = 3.3 * P.height;
  const segH = total / segs;
  let y = 0.18;
  let x = 0;
  let z = 0;
  let r = 0.7 * P.width;
  k.add(
    'matte',
    lathe(
      [
        [0, 0],
        [r + 0.35, 0],
        [r + 0.3, 0.12],
        [r + 0.2, 0.2],
        [0, 0.2],
      ],
      10,
    ),
    shade(C.stone, 0.85),
    undefined,
    { jitter: 0.04 },
  );
  const glow = GLOW[P.glow].base;
  for (let i = 0; i < segs; i++) {
    const rTop = r * 0.9;
    const lean = (i % 2 ? -1 : 1) * 0.05;
    k.at({ p: [x, y, z], r: [lean * 0.6, i * 0.7, lean] }, () => {
      k.add(
        'matte',
        lathe(
          [
            [0, 0],
            [r, 0],
            [rTop, segH],
            [0, segH],
          ],
          12,
        ),
        shade(P.wall.colour, 1 - i * 0.03),
      );
      k.add(
        'matte',
        lathe(
          [
            [0, segH - 0.02],
            [rTop + 0.02, segH - 0.02],
            [rTop + 0.12, segH + 0.06],
            [rTop + 0.12, segH + 0.12],
            [0, segH + 0.12],
          ],
          12,
        ),
        stoneTrim(P),
        undefined,
        {
          flat: true,
        },
      );
      // Windows face the camera.
      const a = -i * 0.7 + (i % 2 ? 0.35 : -0.25);
      const rm = (r + rTop) / 2;
      k.at({ p: [Math.sin(a) * rm, segH * 0.5, Math.cos(a) * rm], r: [0, a, 0] }, () =>
        windowAt(k, 0.18, 0.26, { arch: 'pointed', mullions: false }),
      );
      if (i === 0)
        k.at({ p: [Math.sin(-0.0) * r, 0, r - 0.02], r: [0, 0, 0] }, () =>
          door(k, 0.32, Math.min(0.64, segH * 0.8), 'pointed'),
        );
    });
    if (i === 1) {
      // Balcony.
      const br = r + 0.22;
      k.add('wood', cyl(br, br - 0.05, 0.06, 14), P.trim, { p: [x, y + segH * 0.25, z] });
      for (let j = 0; j < 10; j++) {
        const a = (j / 10) * TAU;
        k.add('metal', cyl(0.01, 0.01, 0.24, 3), C.iron, {
          p: [x + Math.sin(a) * (br - 0.03), y + segH * 0.25 + 0.05, z + Math.cos(a) * (br - 0.03)],
        });
      }
      k.add('metal', ring(br - 0.03, 0.012, 3, 20), C.iron, { p: [x, y + segH * 0.25 + 0.29, z] });
    }
    y += segH + 0.1;
    x += (i % 2 ? -1 : 1) * 0.07;
    z += 0.03;
    r = rTop;
  }
  // Crooked hat roof.
  const hatH = 1.7 * Math.min(1.1, P.height);
  const R = r + 0.3;
  const pts: Array<[number, number]> = [
    [0, 0],
    [R, 0],
    [R + 0.05, 0.05],
  ];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    pts.push([R * Math.pow(1 - t, P.roof.style === 'spire' ? 1.8 : 1.3), 0.05 + hatH * t]);
  }
  const hat = lathe(pts, 14);
  const bend = (P.variant === 1 ? -1 : 1) * 0.5;
  const hp = hat.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < hp.count; i++) {
    const t = hp.getY(i) / hatH;
    hp.setX(i, hp.getX(i) + bend * t * t * t);
  }
  hat.computeVertexNormals();
  k.add('tile', hat, P.roof.colour, { p: [x, y - 0.06, z] });
  k.add('metal', ring(R * 0.75, 0.04, 4, 18), P.metal, { p: [x, y + 0.2, z] });
  k.add('glow', new THREE.OctahedronGeometry(0.12, 0), '#fff1a8', {
    p: [x + bend, y + hatH + 0.05, z],
    s: [1, 1.5, 1],
  });
  // Side turret.
  if (P.variant !== 0) {
    const ty = 0.18 + segH * 1.2;
    const side = P.variant === 1 ? 1 : -1;
    k.add('matte', strut([side * 0.45, ty - 0.5, 0], [side * 0.85, ty, 0.1], 0.12), stoneTrim(P));
    k.at({ p: [side * 0.9, ty, 0.1] }, () => {
      k.add('matte', cyl(0.24, 0.2, 0.7, 10), P.wall.colour);
      k.at({ p: [0, 0.35, 0.23] }, () =>
        windowAt(k, 0.1, 0.14, { arch: 'round', mullions: false }),
      );
      k.at({ p: [0, 0.7, 0] }, () =>
        towerRoof(k, 'cone', 0.28, P.roof.colour, { sides: 10, tall: 1.4 }),
      );
    });
  }
  // Floating orbs.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    const rr = 1.15 + i * 0.08;
    k.add('glow', sphere(0.08 + i * 0.015, 10, 8), glow, {
      p: [Math.sin(a) * rr, 1.6 + i * 0.7, Math.cos(a) * rr * 0.8],
    });
  }
  k.at({ p: [-0.55, 0.18, -0.55] }, () => flag(k, total + 0.8));
};

const dwarfGate: Builder = (k) => {
  const P = k.P;
  const stone = P.wall.colour;
  // Mountain flank behind the gate.
  const masses: Array<[number, number, number, number]> = [
    [0, 1.9, -1.25, 1.55],
    [-1.15, 1.2, -0.95, 0.95],
    [1.18, 1.3, -1.0, 0.98],
    [-0.75, 2.8, -1.55, 1.0],
    [0.8, 2.6, -1.5, 1.05],
    [0.1, 3.4, -1.7, 0.8],
  ];
  for (const [x, y, z, r] of masses) {
    k.add(
      'matte',
      new THREE.IcosahedronGeometry(r * P.height, 1),
      shade(stone, k.rng.range(0.8, 1.0)),
      {
        p: [x * P.width, y * P.height * 0.9, z],
        s: [1.1, 1.0, 0.75],
      },
      { jitter: r * 0.35 },
    );
  }
  // Snow caps on the peak.
  k.add(
    'matte',
    new THREE.IcosahedronGeometry(0.55, 1),
    C.snow,
    { p: [0.1 * P.width, 3.4 * P.height * 0.9 + 0.45, -1.6], s: [1.2, 0.5, 0.9] },
    { jitter: 0.12 },
  );
  // Carved façade.
  const fw = 2.4 * P.width;
  const fh = 2.5 * P.height;
  const fz = -0.25;
  k.add('matte', rbox(fw, fh, 0.5, 0.04), shade(stone, 1.08), { p: [0, 0, fz] });
  k.add(
    'matte',
    prism(
      polyShape([
        [-fw / 2 - 0.1, 0],
        [fw / 2 + 0.1, 0],
        [0, 0.6],
      ]),
      0.56,
      0.02,
    ),
    shade(stone, 1.0),
    { p: [0, fh, fz] },
  );
  // Stepped door frame and doors.
  const dw = 1.0;
  const dh = 1.5 * Math.min(1.1, P.height);
  for (let i = 0; i < 3; i++) {
    k.add(
      'matte',
      rbox(dw + 0.5 - i * 0.16, dh + 0.3 - i * 0.1, 0.12, 0.02),
      shade(stone, 1.15 - i * 0.12),
      { p: [0, 0.18, fz + 0.27 + i * 0.03] },
    );
  }
  for (const sx of [-1, 1]) {
    k.add('metal', rbox(dw / 2 - 0.02, dh - 0.05, 0.08, 0.02), P.metal, {
      p: [(sx * dw) / 4, 0.2, fz + 0.36],
    });
    for (let j = 1; j < 4; j++)
      k.add('metal', box(dw / 2 - 0.06, 0.03, 0.02), shade(P.metal, 0.7), {
        p: [(sx * dw) / 4, 0.2 + (dh * j) / 4, fz + 0.41],
      });
    k.add('metal', ring(0.06, 0.012, 4, 10).rotateX(Math.PI / 2), C.iron, {
      p: [sx * 0.08, 0.2 + dh * 0.45, fz + 0.42],
    });
  }
  // Glowing rune band over the door.
  const glow = GLOW[P.glow].base;
  for (let i = 0; i < 7; i++) {
    const x = -0.45 + i * 0.15;
    k.add('glow', box(0.03, 0.14, 0.02), glow, { p: [x, 0.18 + dh + 0.08, fz + 0.37] });
    k.add('glow', box(0.08, 0.025, 0.02), glow, {
      p: [x + (i % 2 ? 0.02 : -0.02), 0.18 + dh + 0.15 - (i % 3) * 0.04, fz + 0.375],
    });
  }
  // Pillars and statues.
  const pillarXs = P.count >= 4 ? [-1.05, -0.72, 0.72, 1.05] : [-0.82, 0.82];
  for (const px of pillarXs) {
    const x = px * P.width;
    const ph = fh * (Math.abs(px) > 0.9 ? 0.75 : 0.95);
    k.add('matte', rbox(0.26, 0.14, 0.3, 0.02), shade(stone, 0.9), { p: [x, 0, fz + 0.38] });
    k.add('matte', rbox(0.2, ph, 0.24, 0.02), shade(stone, 1.12), { p: [x, 0.12, fz + 0.38] });
    for (let j = 1; j < 4; j++)
      k.add('matte', box(0.22, 0.03, 0.26), shade(stone, 0.95), {
        p: [x, 0.12 + (ph * j) / 4, fz + 0.38],
      });
    k.add('matte', rbox(0.3, 0.12, 0.32, 0.02), shade(stone, 0.9), {
      p: [x, 0.12 + ph, fz + 0.38],
    });
    if (P.variant === 1 && Math.abs(px) > 0.7) {
      // A stern dwarf head with a braided beard.
      k.at({ p: [x, 0.24 + ph, fz + 0.4] }, () => {
        k.add('matte', rbox(0.26, 0.26, 0.24, 0.04), shade(stone, 1.2));
        k.add(
          'matte',
          prism(
            polyShape([
              [-0.13, 0],
              [0.13, 0],
              [0, -0.3],
            ]),
            0.1,
          ),
          shade(stone, 1.1),
          { p: [0, 0.06, 0.1] },
        );
        k.add('metal', new THREE.SphereGeometry(0.15, 10, 6, 0, TAU, 0, Math.PI / 2), P.metal, {
          p: [0, 0.22, 0],
        });
        for (const sx of [-1, 1])
          k.add('metal', cone(0.04, 0.16, 6), P.metal, {
            p: [sx * 0.14, 0.28, 0],
            r: [0, 0, -sx * 0.9],
          });
      });
    }
  }
  // Wide stairs.
  for (let i = 0; i < 3; i++)
    k.add('matte', rbox(1.7 - i * 0.2, 0.08, 0.3, 0.02), shade(stone, 1.1 - i * 0.04), {
      p: [0, i * 0.06, fz + 0.75 - i * 0.18],
    });
  k.at({ p: [fw / 2 - 0.3, fh + 0.1, fz] }, () => flag(k, 1.2));
};

const cableCarStation: Builder = (k) => {
  const P = k.P;
  // Rocky outcrop.
  for (const [x, z, r] of [
    [-1.4, -1.2, 0.7],
    [-0.6, -1.6, 0.6],
    [1.7, -0.3, 0.5],
  ] as const) {
    k.add(
      'matte',
      rock(r),
      shade(C.rock, k.rng.range(0.8, 1.0)),
      { p: [x, r * 0.4, z], s: [1.2, 0.8, 1] },
      { jitter: r * 0.3 },
    );
  }
  // Station building.
  const w = 1.6 * P.width;
  const d = 1.25 * P.depth;
  const h = 1.15 * P.height;
  k.at({ p: [-0.6, 0, 0.2] }, () => {
    house(k, {
      w,
      d,
      h,
      wall: P.wall.colour,
      roof: P.roof.style,
      roofColour: P.roof.colour,
      chimney: P.roof.style !== 'flat',
      windows: 2,
      shutters: P.wall.material === 'timber',
      timberFrame: P.wall.material === 'plaster',
    });
    // Sign board.
    k.add('wood', box(0.8, 0.18, 0.04), P.accent, { p: [0, 0.14 + h + 0.04, d / 2 + 0.1] });
    k.add('wood', box(0.7, 0.04, 0.02), '#f7f4ee', { p: [0, 0.14 + h + 0.11, d / 2 + 0.13] });
  });
  // Bull-wheel gantry on the station's right.
  const gx = -0.6 + w / 2 + 0.25;
  const gy = 1.55 * P.height;
  for (const z of [-0.25, 0.55]) k.add('metal', box(0.08, gy, 0.08), C.iron, { p: [gx, 0, z] });
  k.add('metal', box(0.12, 0.1, 0.95), C.iron, { p: [gx, gy, 0.15] });
  k.add('metal', new THREE.TorusGeometry(0.32, 0.04, 5, 18).rotateX(Math.PI / 2), P.metal, {
    p: [gx, gy + 0.12, 0.15],
  });
  // Pylon (lattice tower).
  const px = 1.0;
  const pz = -1.2;
  const ph = 3.1 * P.height;
  const legs: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const at = (y: number) => 0.38 - (y / ph) * 0.24;
  for (const [sx, sz] of legs)
    k.add(
      'metal',
      strut([px + sx * at(0), 0, pz + sz * at(0)], [px + sx * at(ph), ph, pz + sz * at(ph)], 0.05),
      C.iron,
    );
  for (let lvl = 0; lvl < 4; lvl++) {
    const y0 = (lvl / 4) * ph;
    const y1 = ((lvl + 1) / 4) * ph;
    for (let e = 0; e < 4; e++) {
      const [ax, az] = legs[e]!;
      const [bx, bz] = legs[(e + 1) % 4]!;
      k.add(
        'metal',
        strut(
          [px + ax * at(y0), y0, pz + az * at(y0)],
          [px + bx * at(y1), y1, pz + bz * at(y1)],
          0.025,
        ),
        C.iron,
      );
      k.add(
        'metal',
        strut(
          [px + ax * at(y1), y1, pz + az * at(y1)],
          [px + bx * at(y1), y1, pz + bz * at(y1)],
          0.025,
        ),
        C.iron,
      );
    }
  }
  k.add('metal', box(0.12, 0.1, 1.1), C.iron, { p: [px, ph, pz] });
  // Cables up the mountain.
  const top: V3 = [px, ph + 0.08, pz];
  const far: V3 = [px + 0.45, ph + 0.7, pz - 0.75];
  for (const dz of [-0.4, 0.4]) {
    k.add(
      'metal',
      beam([gx, gy + 0.14, 0.15 + dz], [top[0], top[1], top[2] + dz], 0.012, 4),
      '#2a2d33',
    );
    k.add(
      'metal',
      beam([top[0], top[1], top[2] + dz], [far[0], far[1], far[2] + dz], 0.012, 4),
      '#2a2d33',
    );
  }
  // Gondolas.
  for (let i = 0; i < P.count; i++) {
    const t = i === 0 ? 0.52 : 0.25;
    const dz = i === 0 ? 0.4 : -0.4;
    const cx = gx + (top[0] - gx) * t;
    const cy = gy + 0.14 + (top[1] - gy - 0.14) * t;
    const cz = 0.15 + (top[2] - 0.15) * t + dz;
    k.add('metal', box(0.03, 0.42, 0.03), C.iron, { p: [cx, cy - 0.42, cz] });
    k.add('metal', new THREE.TorusGeometry(0.06, 0.015, 4, 10), C.iron, { p: [cx, cy, cz] });
    k.at({ p: [cx, cy - 0.98, cz], r: [0, 0.3, 0] }, () => {
      const colour = i === 0 ? P.accent : shade(P.accent, 1.3);
      k.add('tile', rbox(0.5, 0.56, 0.42, 0.06), colour);
      k.add('glass', box(0.42, 0.22, 0.44), '#bcd6e6', { p: [0, 0.26, 0] });
      k.add('glass', box(0.52, 0.22, 0.34), '#bcd6e6', { p: [0, 0.26, 0] });
      k.add('metal', rbox(0.56, 0.06, 0.48, 0.02), shade(colour, 0.7), { p: [0, 0.54, 0] });
    });
  }
  k.at({ p: [-0.6 - w / 2 + 0.1, 0, 0.2 + d / 2 + 0.2] }, () => flag(k, 2.0));
};

const runeCircle: Builder = (k) => {
  const P = k.P;
  const n = P.count;
  const R = 1.75 * Math.min(P.width, 1.08);
  const glow = GLOW[P.glow].base;
  // Worn earth disc and inner ring of flagstones.
  k.add(
    'matte',
    cyl(R + 0.3, R + 0.36, 0.04, 32),
    shade(P.tier === 'extreme' ? '#6e6460' : '#8a8f6a', 1),
  );
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    k.add('matte', rbox(0.3, 0.05, 0.2, 0.02), shade(C.stone, 0.95 + (i % 3) * 0.05), {
      p: [Math.sin(a) * 0.75, 0.03, Math.cos(a) * 0.75],
      r: [0, a, 0],
    });
  }
  k.add('glow', ring(0.75, 0.025, 3, 40), glow, { p: [0, 0.07, 0] });
  // Standing stones, leaving a gap at the front to look in. Variant 1 has a trilithon at the back.
  const trilithon = P.variant === 1;
  const from = 28;
  const to = trilithon ? 150 : 332;
  const angles: number[] = [];
  const perSide = trilithon ? Math.ceil(n / 2) : n;
  for (let i = 0; i < perSide; i++) {
    const deg = from + ((to - from) * i) / Math.max(1, perSide - 1);
    angles.push((deg * Math.PI) / 180);
    if (trilithon) angles.push(((360 - deg) * Math.PI) / 180);
  }
  const standingStone = (x: number, z: number, yaw: number, h: number, i: number, face: number) =>
    k.at({ p: [x, 0, z], r: [k.rng.range(-0.05, 0.05), yaw, k.rng.range(-0.05, 0.05)] }, () => {
      k.add(
        'matte',
        lathe(
          [
            [0, -0.05],
            [0.28, -0.05],
            [0.26, h * 0.6],
            [0.17, h],
            [0, h + 0.05],
          ],
          5,
          k.rng.range(0, 1),
        ),
        shade(P.wall.colour, k.rng.range(0.9, 1.1)),
        { s: [1, 1, 0.62] },
        { jitter: 0.05 },
      );
      // Carved runes on the face that looks towards the camera.
      for (let j = 0; j < 3; j++) {
        const y = h * (0.3 + j * 0.2);
        k.add('glow', box(0.04, 0.2, 0.03), glow, {
          p: [-0.05 + ((i + j) % 2) * 0.1, y, face * 0.15],
        });
        k.add('glow', box(0.15, 0.035, 0.03), glow, {
          p: [0, y + 0.06 + (j % 2) * 0.06, face * 0.155],
          r: [0, 0, ((i + j) % 3) * 0.5 - 0.5],
        });
      }
    });
  angles.forEach((a, i) => {
    const h = (1.3 + k.rng.range(0, 0.5)) * P.height;
    standingStone(Math.sin(a) * R, Math.cos(a) * R, a, h, i, Math.cos(a) > 0 ? 1 : -1);
  });
  if (trilithon) {
    const hT = 1.9 * P.height;
    for (const sx of [-1, 1]) standingStone(sx * 0.42, -R, Math.PI, hT, sx + 2, -1);
    k.add(
      'matte',
      rbox(1.4, 0.3, 0.42, 0.05),
      shade(P.wall.colour, 1.05),
      { p: [0, hT - 0.06, -R] },
      { jitter: 0.03 },
    );
  }
  // Altar and floating crystal.
  k.add(
    'matte',
    rbox(0.7, 0.45, 0.5, 0.05),
    shade(P.wall.colour, 1.1),
    { p: [0, 0, -0.05] },
    { jitter: 0.02 },
  );
  k.add('matte', rbox(0.8, 0.08, 0.6, 0.03), shade(P.wall.colour, 0.9), { p: [0, 0.45, -0.05] });
  k.add('glow', new THREE.OctahedronGeometry(0.22, 0), glow, {
    p: [0, 1.3, -0.05],
    s: [0.8, 1.6, 0.8],
    r: [0, 0.4, 0],
  });
  k.add('metal', ring(0.42, 0.018, 3, 28), P.metal, { p: [0, 1.3, -0.05], r: [0.4, 0, 0.25] });
  k.add('metal', ring(0.34, 0.014, 3, 24), P.metal, { p: [0, 1.3, -0.05], r: [-0.3, 0, -0.4] });
};

/** Height of the volcano surface at distance r from its axis. */
function volcanoHeight(P: LandmarkParams, r: number): number {
  const R = Math.min(3.0, 2.7 * P.width);
  const H = 3.1 * P.height;
  if (r >= R) return 0;
  const t = 1 - r / R;
  return H * Math.min(1, Math.pow(t / 0.76, 1.6));
}

const volcanoForge: Builder = (k) => {
  const P = k.P;
  const R = Math.min(3.0, 2.7 * P.width);
  const H = 3.1 * P.height;
  const rim = R * 0.24;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 8; i++) {
    const r = R - (i / 8) * (R - rim);
    pts.push([r, volcanoHeight(P, r)]);
  }
  pts.push([rim * 0.85, H - 0.12], [rim * 0.6, H - 0.35], [0, H - 0.4]);
  k.add('matte', lathe(pts, 16), P.wall.colour, { p: [0, -0.04, 0] }, { jitter: 0.12 });
  // Ash and scorched bands.
  k.add(
    'matte',
    lathe(
      [
        [rim + 0.25, H - 0.32],
        [rim + 0.05, H - 0.02],
        [rim - 0.02, H - 0.02],
      ],
      16,
    ),
    shade(P.wall.colour, 0.6),
    undefined,
    { jitter: 0.06 },
  );
  k.add('glow', cyl(rim * 0.9, rim * 0.9, 0.05, 14), GLOW.lava.base, { p: [0, H - 0.38, 0] });
  // Lava flows down the front.
  const flows = P.count;
  for (let f = 0; f < flows; f++) {
    const a = (f - (flows - 1) / 2) * 0.55 + k.rng.range(-0.12, 0.12) + (flows === 1 ? 0.5 : 0);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const r = rim + (i / 8) * (R * 0.74 - rim);
      const wiggle = Math.sin(i * 1.4 + f * 2) * 0.12 * (i / 8);
      pts.push(
        new THREE.Vector3(
          Math.sin(a + wiggle) * r,
          volcanoHeight(P, r) + 0.07,
          Math.cos(a + wiggle) * r,
        ),
      );
    }
    const flow = new THREE.CatmullRomCurve3(pts);
    k.add(
      'glow',
      taperedTube(flow, 24, 5, (t) => 0.07 + t * 0.09),
      '#e0521c',
      { s: [1, 1, 1] },
    );
  }
  // Smoke plume.
  for (let i = 0; i < 3; i++) {
    k.add(
      'matte',
      new THREE.IcosahedronGeometry(0.2 + i * 0.07, 1),
      shade('#6d6a6a', 1 + i * 0.12),
      {
        p: [i * 0.16 - 0.1, H + 0.1 + i * 0.3, -i * 0.12],
      },
      { jitter: 0.08 },
    );
  }
  // Forge at the foot, built into the flank.
  const fz = R * 0.62;
  const fy = volcanoHeight(P, fz + 0.4);
  k.at({ p: [-0.55, fy - 0.05, fz], r: [0, -0.18, 0] }, () => {
    const w = 1.3;
    const d = 0.9;
    const h = 0.85;
    k.add('matte', rbox(w, h, d, 0.04), shade(C.stoneDark, 0.95));
    for (let i = 0; i < 5; i++) {
      k.add('matte', rbox(0.24, 0.16, 0.06, 0.02), shade(C.stoneDark, 1.2 - (i % 2) * 0.15), {
        p: [-w / 2 + 0.16 + i * 0.25, 0.05 + (i % 3) * 0.22, d / 2],
      });
    }
    k.add('matte', prism(archShape(0.5, 0.5), 0.06), '#2a1a14', { p: [0, 0.02, d / 2 + 0.01] });
    k.add('fire', prism(archShape(0.4, 0.38), 0.04), FIRE.base, { p: [0, 0.02, d / 2 + 0.03] });
    k.at({ p: [0, h, 0] }, () =>
      houseRoof(
        k,
        P.roof.style === 'gable' ? 'gable' : 'flat',
        w,
        d,
        0.35,
        '#3a3434',
        shade(C.stoneDark, 0.95),
      ),
    );
    k.add('matte', cyl(0.14, 0.18, 1.2, 8), C.stoneDark, { p: [w / 2 - 0.25, h, -0.2] });
    smokePuffs(k, w / 2 - 0.25, h + 1.35, -0.2, 3, '#7c7878');
    // Anvil and quench trough.
    k.at({ p: [w / 2 + 0.25, 0, d / 2 + 0.25] }, () => {
      k.add('wood', cyl(0.12, 0.14, 0.24, 8), C.woodDark);
      k.add('metal', box(0.3, 0.1, 0.12), C.iron, { p: [0, 0.24, 0] });
      k.add('metal', cone(0.06, 0.14, 4).rotateZ(-Math.PI / 2), C.iron, { p: [0.21, 0.29, 0] });
    });
    k.add('wood', box(0.5, 0.2, 0.26), C.wood, { p: [-w / 2 - 0.15, 0, d / 2 + 0.2] });
    k.add('glass', box(0.44, 0.02, 0.2), '#3d6f8a', { p: [-w / 2 - 0.15, 0.18, d / 2 + 0.2] });
  });
  k.at({ p: [0.6, fy - 0.05, fz + 0.1] }, () => flag(k, 1.6));
};

const icePalace: Builder = (k) => {
  const P = k.P;
  const ice = P.wall.colour;
  // Snowy plinth.
  k.add(
    'matte',
    lathe(
      [
        [0, 0.22],
        [2.05, 0.22],
        [2.3, 0.05],
        [2.35, -0.02],
        [0, -0.02],
      ],
      20,
    ),
    C.snow,
    undefined,
    { jitter: 0.05 },
  );
  k.add(
    'ice',
    lathe(
      [
        [0, 0.24],
        [1.75, 0.24],
        [1.8, 0.4],
        [0, 0.4],
      ],
      8,
      Math.PI / 8,
    ),
    shade(ice, 0.95),
    undefined,
    { flat: true },
  );
  const y0 = 0.4;
  const tower = (x: number, z: number, r: number, h: number, sides: number) =>
    k.at({ p: [x, y0, z] }, () => {
      k.add(
        'ice',
        lathe(
          [
            [0, 0],
            [r, 0],
            [r * 0.92, h],
            [0, h],
          ],
          sides,
          Math.PI / sides,
        ),
        ice,
        undefined,
        { flat: true },
      );
      for (const f of [0.35, 0.7])
        k.add('ice', ring(r * (1 - f * 0.08) + 0.02, 0.035, 3, sides), shade(ice, 1.1), {
          p: [0, h * f, 0],
        });
      k.at({ p: [0, h * 0.7, r * 0.92] }, () =>
        windowAt(k, 0.12, 0.24, { arch: 'pointed', mullions: false, frame: shade(ice, 1.1) }),
      );
      k.add(
        'ice',
        lathe(
          [
            [0, 0],
            [r + 0.1, 0],
            [r + 0.1, 0.1],
            [0, 0.1],
          ],
          sides,
          Math.PI / sides,
        ),
        shade(ice, 1.12),
        { p: [0, h, 0] },
        { flat: true },
      );
      // Crenels of ice spikes.
      for (let i = 0; i < sides; i++) {
        const a = ((i + 0.5) / sides) * TAU + Math.PI / sides;
        k.add('ice', cone(0.05, 0.18, 4), shade(ice, 1.08), {
          p: [Math.sin(a) * (r + 0.05), h + 0.1, Math.cos(a) * (r + 0.05)],
        });
      }
      k.at({ p: [0, h + 0.1, 0] }, () =>
        towerRoof(k, P.roof.style, r * 0.78, P.roof.colour, {
          sides: P.roof.style === 'spire' ? 8 : 16,
          tall: 1.05,
        }),
      );
    });
  // Central keep and side towers.
  const kh = 3.3 * P.height;
  tower(0, -0.45, 0.62 * P.width, kh, 8);
  const side = P.count - 1;
  const spots: Array<[number, number, number]> = [
    [-1.25, 0.25, 0.62],
    [1.25, 0.25, 0.62],
    [-0.9, -1.25, 0.75],
    [0.9, -1.25, 0.75],
  ];
  for (let i = 0; i < side; i++) {
    const [x, z, f] = spots[i]!;
    tower(x * P.width, z, 0.36, kh * f, 8);
  }
  // Curtain walls of ice between the front towers with the gate.
  const wz = 0.55;
  const wallH = 0.95 * P.height;
  for (const sx of [-1, 1]) {
    k.add('ice', rbox(0.75, wallH, 0.3, 0.04), shade(ice, 0.97), {
      p: [sx * 0.68 * P.width, y0, wz],
    });
    for (let i = 0; i < 4; i++) {
      k.add('ice', cone(0.06, 0.2, 4), shade(ice, 1.08), {
        p: [sx * (0.4 + i * 0.18) * P.width, y0 + wallH, wz],
      });
    }
  }
  k.add('ice', prism(pointedArchShape(0.7, 1.35 * P.height), 0.4, 0.02), shade(ice, 1.05), {
    p: [0, y0, wz],
  });
  k.add('glow', prism(pointedArchShape(0.48, 1.05 * P.height), 0.05), GLOW[P.glow].base, {
    p: [0, y0, wz + 0.19],
  });
  // Ice crystals jutting from the snow.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    const d = 1.75 + (i % 2) * 0.2;
    k.add('ice', new THREE.OctahedronGeometry(0.16, 0).scale(0.7, 2.4, 0.7), shade(ice, 1.05), {
      p: [Math.sin(a) * d, 0.35, Math.cos(a) * d],
      r: [0.35 * Math.cos(a), 0, -0.35 * Math.sin(a)],
    });
  }
  if (side > 0)
    k.at({ p: [-1.25 * P.width, y0 + kh * 0.62 + 0.1 + 0.36 * 0.78 * 2.4, 0.25] }, () =>
      flag(k, 0.9),
    );
};

const obsidianSpire: Builder = (k) => {
  const P = k.P;
  const glow = GLOW[P.glow].base;
  // Jagged base.
  k.add(
    'matte',
    lathe(
      [
        [0, 0.26],
        [1.0, 0.26],
        [1.35, 0.1],
        [1.55, -0.02],
        [0, -0.02],
      ],
      9,
    ),
    '#5a5052',
    undefined,
    {
      jitter: 0.14,
    },
  );
  // Twisted faceted spire.
  const h = Math.min(5.4, 5.0 * P.height);
  const r = 0.62 * P.width;
  const sides = 5 + P.variant;
  const pts: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push([r * (1 - t) * (1 + 0.25 * Math.sin(t * Math.PI * 2)) + 0.02, h * t]);
  }
  pts.push([0, h]);
  const spire = lathe(pts, sides);
  const sp = spire.getAttribute('position') as THREE.BufferAttribute;
  const twist = 1.1;
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i);
    const a = (y / h) * twist;
    const x = sp.getX(i);
    const z = sp.getZ(i);
    sp.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
  }
  k.add('glass', spire, P.wall.colour, { p: [0, 0.28, 0] }, { flat: true });
  // Tip in the roof colour.
  k.add('glass', new THREE.OctahedronGeometry(0.2, 0).scale(1, 2.4, 1), P.roof.colour, {
    p: [0, h + 0.4, 0],
  });
  // Glowing seams.
  for (const f of [0.18, 0.42, 0.66]) {
    const rr = r * (1 - f) * (1 + 0.25 * Math.sin(f * Math.PI * 2)) + 0.04;
    k.add('glow', ring(rr, 0.035, 3, sides * 2), glow, {
      p: [0, 0.28 + h * f, 0],
      r: [0, f * twist, 0],
    });
  }
  k.add('glow', new THREE.OctahedronGeometry(0.16, 0), glow, {
    p: [0, 0.28 + h * 0.83, r * 0.32],
    s: [1, 1.3, 0.6],
  });
  // Satellite shards.
  for (let i = 0; i < P.count; i++) {
    const a = (i / P.count) * TAU + 0.35;
    const d = 1.05 + (i % 2) * 0.35;
    const sh = (1.0 + ((i * 5) % 4) * 0.35) * P.height;
    k.add(
      'glass',
      cone(0.22, sh, 5),
      shade(P.wall.colour, 1.1),
      {
        p: [Math.sin(a) * d, 0.1, Math.cos(a) * d],
        r: [0.28 * Math.cos(a), i, -0.28 * Math.sin(a)],
      },
      { flat: true },
    );
    k.add('glow', box(0.03, sh * 0.5, 0.03), glow, {
      p: [Math.sin(a) * d, 0.2, Math.cos(a) * d],
      r: [0.28 * Math.cos(a), i, -0.28 * Math.sin(a)],
    });
  }
  // Floating ring or rocks.
  if (P.variant === 0) {
    k.add('metal', ring(r + 0.55, 0.05, 4, 32), P.metal, {
      p: [0, 0.28 + h * 0.5, 0],
      r: [0.35, 0, 0.15],
    });
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      k.add(
        'matte',
        rock(0.16 + (i % 2) * 0.06),
        '#2f2a2e',
        { p: [Math.sin(a) * 1.2, 0.28 + h * (0.35 + (i % 3) * 0.12), Math.cos(a) * 1.2] },
        { jitter: 0.06 },
      );
    }
  }
};

const dragonShrine: Builder = (k) => {
  const P = k.P;
  const stone = P.wall.material === 'painted' ? '#5a5256' : P.wall.colour;
  // Stepped plinth.
  k.add('matte', rbox(3.6 * Math.min(1.05, P.width), 0.2, 3.0, 0.04), shade(stone, 0.95));
  k.add('matte', rbox(3.1 * Math.min(1.05, P.width), 0.2, 2.5, 0.04), shade(stone, 1.08), {
    p: [0, 0.18, 0],
  });
  for (let i = 0; i < 3; i++)
    k.add('matte', box(0.8, 0.1, 0.18), shade(stone, 1.0), {
      p: [0.7, i * 0.12, 1.35 + (2 - i) * 0.14],
    });
  const y0 = 0.38;
  // Shrine hall at the back.
  const hall = P.wall.material === 'painted' ? P.wall.colour : '#a8322a';
  k.at({ p: [0.55, y0, -0.55] }, () => {
    const w = 1.5;
    let y = 0;
    for (let t = 0; t < P.count; t++) {
      const s = 1 - t * 0.3;
      const th = 0.85 * s;
      k.add('matte', rbox(w * s, th, w * 0.8 * s, 0.03), hall, { p: [0, y, 0] });
      for (const [sx, sz] of [
        [-1, 1],
        [1, 1],
      ] as const) {
        k.add('wood', box(0.08, th, 0.08), '#2a2420', {
          p: [(sx * w * s) / 2, y, (sz * w * 0.8 * s) / 2],
        });
      }
      if (t === 0) {
        k.add('glow', box(0.5, 0.55, 0.02), GLOW[P.glow].base, {
          p: [0, 0.05, (w * 0.8) / 2 + 0.01],
        });
        for (let i = 0; i < 3; i++)
          k.add('wood', box(0.03, 0.55, 0.02), '#2a2420', {
            p: [-0.12 + i * 0.12, 0.05, (w * 0.8) / 2 + 0.025],
          });
      }
      k.at({ p: [0, y + th, 0] }, () =>
        towerRoof(k, 'curved', ((w * s) / 2) * Math.SQRT2 * 0.95, P.roof.colour, {
          sides: 4,
          tall: 0.6,
        }),
      );
      y += th + 0.45 * s;
    }
    k.add('metal', cyl(0.03, 0.05, 0.5, 6), P.metal, { p: [0, y - 0.25, 0] });
    k.add('metal', sphere(0.07, 8, 6), P.metal, { p: [0, y + 0.28, 0] });
  });
  // Dragon coiled around a pillar.
  const dragonColours = ['#2e8b57', '#b8322a', '#d4a73a'];
  const body = dragonColours[P.variant % 3]!;
  const belly = shade(body, 1.35);
  const cx = -0.85;
  const cz = 0.35;
  const ph = 2.3 * P.height;
  k.add(
    'matte',
    lathe(
      [
        [0, 0],
        [0.3, 0],
        [0.3, 0.12],
        [0.2, 0.18],
        [0.2, 0.24],
      ],
      12,
    ),
    shade(stone, 1.15),
    { p: [cx, y0, cz] },
  );
  k.add('tile', cyl(0.14, 0.15, ph - 0.2, 12), '#9e2a22', { p: [cx, y0 + 0.22, cz] });
  for (const f of [0.3, 0.65])
    k.add('metal', ring(0.15, 0.025, 4, 14), P.metal, { p: [cx, y0 + 0.22 + (ph - 0.2) * f, cz] });
  k.add(
    'metal',
    lathe(
      [
        [0, 0],
        [0.24, 0],
        [0.24, 0.08],
        [0.1, 0.16],
        [0.05, 0.3],
        [0, 0.36],
      ],
      12,
    ),
    P.metal,
    { p: [cx, y0 + ph, cz] },
  );
  const pts: THREE.Vector3[] = [];
  const turns = 1.75;
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = -Math.PI / 2 + t * turns * TAU;
    pts.push(
      new THREE.Vector3(cx + Math.sin(a) * 0.3, y0 + 0.15 + t * (ph - 0.1), cz + Math.cos(a) * 0.3),
    );
  }
  const last = pts[pts.length - 1]!;
  pts.push(new THREE.Vector3(last.x + 0.35, last.y + 0.3, last.z + 0.3));
  const curve = new THREE.CatmullRomCurve3(pts);
  k.add(
    'matte',
    taperedTube(
      curve,
      72,
      8,
      (t) => 0.05 + 0.12 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62),
    ),
    body,
  );
  // Dorsal spines.
  const frames = curve.computeFrenetFrames(24, false);
  for (let i = 3; i < 23; i++) {
    const t = i / 24;
    const p = curve.getPointAt(t);
    const up = frames.binormals[i]!.clone();
    if (up.y < 0) up.negate();
    const r = 0.05 + 0.11 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    const e = new THREE.Euler().setFromQuaternion(q);
    k.add('metal', cone(0.04, 0.12, 4), P.metal, {
      p: [p.x + up.x * r * 0.8, p.y + up.y * r * 0.8, p.z + up.z * r * 0.8],
      r: [e.x, e.y, e.z],
    });
  }
  // Head.
  const tip = curve.getPointAt(1);
  const dir = curve.getTangentAt(1);
  const look = new THREE.Matrix4().lookAt(
    new THREE.Vector3(0, 0, 0),
    dir.clone().negate(),
    new THREE.Vector3(0, 1, 0),
  );
  look.setPosition(tip);
  k.at(look, () => {
    k.add('matte', rbox(0.34, 0.26, 0.42, 0.07), body, { p: [0, -0.13, 0.05] });
    k.add('matte', rbox(0.22, 0.14, 0.32, 0.05), body, { p: [0, -0.1, 0.36] });
    k.add('matte', rbox(0.2, 0.06, 0.3, 0.02), belly, { p: [0, -0.18, 0.3], r: [0.2, 0, 0] });
    for (const sx of [-1, 1]) {
      k.add('glow', sphere(0.04, 8, 6), GLOW[P.glow].base, { p: [sx * 0.12, 0.04, 0.18] });
      k.add('metal', cone(0.04, 0.3, 6), P.metal, {
        p: [sx * 0.1, 0.08, -0.05],
        r: [-1.1, 0, -sx * 0.3],
      });
      k.add('metal', cyl(0.008, 0.012, 0.4, 4), P.metal, {
        p: [sx * 0.08, -0.14, 0.5],
        r: [1.3, 0, sx * 0.6],
      });
    }
    k.add('metal', sphere(0.035, 6, 4), '#f7f4ee', { p: [0.08, -0.18, 0.5] });
    k.add('metal', sphere(0.035, 6, 4), '#f7f4ee', { p: [-0.08, -0.18, 0.5] });
  });
  // Pearl in the dragon's gaze.
  k.add('glow', sphere(0.12, 14, 10), GLOW[P.glow].base, {
    p: [tip.x + dir.x * 0.75, tip.y + dir.y * 0.45, tip.z + dir.z * 0.75],
  });
};

const BUILDERS: Record<LandmarkParams['archetype'], Builder> = {
  windmill,
  'cottage-village': cottageVillage,
  barn,
  'clock-tower': clockTower,
  'village-well': villageWell,
  chapel,
  lighthouse,
  watermill,
  treehouse,
  'stone-bridge': stoneBridge,
  'ranger-lodge': rangerLodge,
  pagoda,
  'elven-arch': elvenArch,
  castle,
  monastery,
  observatory,
  'wizard-tower': wizardTower,
  'dwarf-gate': dwarfGate,
  'cable-car-station': cableCarStation,
  'rune-circle': runeCircle,
  'volcano-forge': volcanoForge,
  'ice-palace': icePalace,
  'obsidian-spire': obsidianSpire,
  'frost-lighthouse': frostLighthouse,
  'dragon-shrine': dragonShrine,
};

function extent(group: THREE.Group): { radius: number; height: number } {
  let radius = 0;
  let height = 0;
  const v = new THREE.Vector3();
  for (const child of group.children) {
    const pos = (child as THREE.Mesh).geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      radius = Math.max(radius, Math.hypot(v.x, v.z));
      height = Math.max(height, v.y);
    }
  }
  return { radius, height };
}

/** Builds the landmark for a stop. The caller owns the result; see `disposeLandmark`. */
export function buildLandmark(params: LandmarkParams): THREE.Group {
  const kit = new Kit(params, createRng(params.detailSeed));
  BUILDERS[params.archetype](kit);
  props(kit);
  const group = new THREE.Group();
  group.name = `landmark-${params.level}`;
  for (const mesh of kit.meshes()) group.add(mesh);
  // Keep every landmark inside its footprint and height budget, whatever the variation.
  const { radius, height } = extent(group);
  const maxRadius = params.archetype === 'volcano-forge' ? 3.0 : 2.6;
  const fit = Math.min(1, maxRadius / (radius * params.scale), 7 / (height * params.scale));
  group.rotation.y = params.yaw;
  group.scale.setScalar(params.scale * fit);
  group.userData = { level: params.level, archetype: params.archetype, name: params.name };
  return group;
}
