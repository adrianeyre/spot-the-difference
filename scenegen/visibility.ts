/**
 * A quick estimate of what each camera sees, used to plan a scene before it is rendered: every
 * object is treated as one or two boxes, projected and drawn into a coarse depth buffer. The
 * renderer then measures the real values from its object-ID pass (render validation), and a
 * level that fails is recomposed from the next seed.
 */
import { VIEW_HEIGHT, VIEW_WIDTH } from './constants.ts';
import { basisOf, project, type Basis } from './camera.ts';
import type { CameraSpec, SceneObject, Vec3 } from './types.ts';

const GRID_W = 160;
const GRID_H = 120;
const CELL = VIEW_WIDTH / GRID_W;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ObjectView {
  /** Projected bounds in viewBox units, clipped to the image (null if off screen). */
  bounds: Rect | null;
  /** Fraction of the object's projected area that is in the frame and not hidden. */
  visible: number;
  /** Projected width and height before clipping, viewBox units. */
  width: number;
  height: number;
}

type Pt = { x: number; y: number };
type Placed = Pick<SceneObject, 'id' | 'kind' | 'x' | 'y' | 'radius' | 'height'>;

function hull(points: Pt[]): Pt[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length < 3) return pts;
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0)
      lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (const p of pts.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0)
      upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function polygonArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

function inside(poly: Pt[], x: number, y: number): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const c = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
    if (c === 0) continue;
    const s = c > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/** Kinds whose lower part is a bare trunk: their canopy starts at this fraction of height. */
export const CANOPY_START: Record<string, number> = { oak: 0.38, 'young-tree': 0.3 };

/**
 * The boxes an object occupies, as [radius, bottom, top] (its footprint square times a height
 * range): one box for most things, a thin trunk and a wide canopy for trees.
 */
export function boxesOf(
  o: Pick<SceneObject, 'kind' | 'radius' | 'height'>,
): [number, number, number][] {
  const start = CANOPY_START[o.kind];
  if (start === undefined) return [[o.radius, 0, o.height]];
  return [
    [Math.max(0.12, o.radius * 0.1), 0, o.height * start],
    [o.radius, o.height * start, o.height],
  ];
}

/** Flat things (puddles, ground cover) never hide anything. */
const isFlat = (o: Placed) => o.height <= 0.15;

interface Shape {
  box: Rect;
  cells: number[];
  total: number;
  depth: number;
}

function shapeOf(b: Basis, o: Placed): Shape | null {
  const polys: Pt[][] = [];
  for (const [r, z0, z1] of boxesOf(o)) {
    const pts: Pt[] = [];
    for (const dx of [-1, 1])
      for (const dy of [-1, 1])
        for (const z of [z0, z1]) {
          const q = project(b, [o.x + dx * r, o.y + dy * r, z] as Vec3);
          if (q.depth <= 0.1) return null;
          pts.push(q);
        }
    polys.push(hull(pts));
  }
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of polys.flat()) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  // Sample only the cells on screen; an object reaching off screen counts the rest by area, so
  // a huge near object costs no more than the grid.
  const gx0 = Math.floor(x0 / CELL);
  const gy0 = Math.floor(y0 / CELL);
  const gx1 = Math.ceil(x1 / CELL);
  const gy1 = Math.ceil(y1 / CELL);
  const clipped = gx0 < 0 || gy0 < 0 || gx1 >= GRID_W || gy1 >= GRID_H;
  const cells: number[] = [];
  for (let gy = Math.max(0, gy0); gy <= Math.min(GRID_H - 1, gy1); gy++) {
    for (let gx = Math.max(0, gx0); gx <= Math.min(GRID_W - 1, gx1); gx++) {
      const px = (gx + 0.5) * CELL;
      const py = (gy + 0.5) * CELL;
      if (polys.some((poly) => inside(poly, px, py))) cells.push(gy * GRID_W + gx);
    }
  }
  const area = polys.reduce((sum, poly) => sum + polygonArea(poly), 0) / (CELL * CELL);
  const total = clipped ? Math.max(cells.length, Math.round(area)) : cells.length;
  return {
    box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
    cells,
    total: Math.max(1, total),
    depth: project(b, [o.x, o.y, o.height / 2]).depth,
  };
}

/** One camera's depth buffer over a set of objects. */
export interface ViewBuffer {
  basis: Basis;
  depth: Float64Array;
  owner: Int32Array;
  results: Map<number, ObjectView>;
}

const offScreen: ObjectView = { bounds: null, visible: 0, width: 0, height: 0 };

/** Estimates each object's projected bounds and visible fraction from one camera. */
export function buildView(cam: CameraSpec, objects: readonly Placed[]): ViewBuffer {
  const basis = basisOf(cam);
  const depth = new Float64Array(GRID_W * GRID_H).fill(Infinity);
  const owner = new Int32Array(GRID_W * GRID_H).fill(-1);
  const shapes = new Map<number, Shape>();
  for (const o of objects) {
    const s = shapeOf(basis, o);
    if (!s) continue;
    shapes.set(o.id, s);
    if (isFlat(o)) continue;
    for (const i of s.cells) {
      if (s.depth < depth[i]!) {
        depth[i] = s.depth;
        owner[i] = o.id;
      }
    }
  }
  const results = new Map<number, ObjectView>();
  for (const o of objects) {
    const s = shapes.get(o.id);
    if (!s) {
      results.set(o.id, offScreen);
      continue;
    }
    let seen = 0;
    for (const i of s.cells) {
      if (owner[i] === o.id || (isFlat(o) && (owner[i] === -1 || depth[i]! > s.depth))) seen++;
    }
    results.set(o.id, {
      bounds: clip(s.box),
      visible: seen / s.total,
      width: s.box.w,
      height: s.box.h,
    });
  }
  return { basis, depth, owner, results };
}

/**
 * How a new object would look if it were added to the view: its bounds and the fraction of it
 * nearer than everything already there (`ignore` lists objects treated as absent).
 */
export function probe(view: ViewBuffer, o: Placed, ignore: readonly number[] = []): ObjectView {
  const s = shapeOf(view.basis, o);
  if (!s) return offScreen;
  let seen = 0;
  for (const i of s.cells) {
    const who = view.owner[i]!;
    if (who === -1 || ignore.includes(who) || view.depth[i]! > s.depth) seen++;
  }
  return { bounds: clip(s.box), visible: seen / s.total, width: s.box.w, height: s.box.h };
}

/** Convenience: every object's estimated view from one camera. */
export function estimateView(cam: CameraSpec, objects: readonly Placed[]): Map<number, ObjectView> {
  return buildView(cam, objects).results;
}

function clip(r: Rect): Rect | null {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  const w = Math.min(VIEW_WIDTH, r.x + r.w) - x;
  const h = Math.min(VIEW_HEIGHT, r.y + r.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

export function rectsOverlap(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x - margin < b.x + b.w + margin &&
    b.x - margin < a.x + a.w + margin &&
    a.y - margin < b.y + b.h + margin &&
    b.y - margin < a.y + a.h + margin
  );
}
