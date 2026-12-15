import { MIN_BOARD_WIDTH_PX, PERSON_FAR, PERSON_NEAR, VIEW_HEIGHT, VIEW_WIDTH } from './constants';
import { round } from './hash';
import { bodyOf } from './scene';
import { THEMES } from './themes';
import type { ObjectKindDef } from './themes/types';
import { effectiveHitArea, hitAreaFor, rectsOverlap } from './geometry';
import type { Rect, Scene, SceneObject, ThemeId } from './types';

/**
 * The 2.5D view model (ADR-0014). Scenes are flat SVG, but every ground object's screen position
 * already implies a place on the ground: the lower its feet, the nearer it is. A camera turns that
 * screen position back into a ground-plane position (lateral offset X, depth Z) and projects it
 * again from a shifted camera that can slide sideways, turn (yaw) around the middle of the scene,
 * rise or fall, and zoom. Objects stay front-facing billboards: only their position, size, draw
 * order and framing change, never their artwork.
 *
 * The standard (identity) view reproduces the Classic picture exactly: `projectScene` returns the
 * scene's own objects untouched, and backdrops get no transform (PRD 0002 V9).
 */
export interface View {
  /** Sideways slide, as a fraction of the frame's half-width at the pivot depth (+ = right). */
  slide: number;
  /** Turn around the pivot in degrees (+ = the camera walks to the right and looks back in). */
  yaw: number;
  /** Camera height relative to the standard camera (1 = unchanged, > 1 = higher). */
  height: number;
  /** Zoom relative to the standard camera (1 = unchanged, > 1 = closer). */
  zoom: number;
}

export const IDENTITY_VIEW: View = Object.freeze({ slide: 0, yaw: 0, height: 1, zoom: 1 });

export function isIdentityView(view: View | null | undefined): boolean {
  return !view || (view.slide === 0 && view.yaw === 0 && view.height === 1 && view.zoom === 1);
}

/**
 * Focal length in viewBox units. It sets how wide the ground is compared with how deep it is. A
 * long (telephoto) lens keeps a turn from bringing one side of the scene right up to the camera,
 * so more of the scene stays in both pictures (measured: 1400 leaves the most objects able to
 * carry a difference in both views).
 */
export const FOCAL = 1400;
/**
 * Where the camera turns about: this fraction of the way from the horizon to the bottom edge. Near
 * the front, so the larger, nearer objects (the ones big enough to carry a difference) stay in
 * the frame while the distance swings past.
 */
export const PIVOT_DEPTH = 0.75;
/** Nothing nearer than this fraction of the bottom edge's depth is drawn (behind the camera). */
const NEAR_CLIP = 0.35;
/**
 * Parallax (PRD 0002 V8): how far the backdrop's distant layers slide, as a share of how far the
 * ground just in front of them slides. The sky slides least, the horizon scenery more, the ground
 * most; the most any backdrop layer slides is capped so the picture never sweeps away.
 */
export const PARALLAX = { sky: 0.25, far: 0.55 } as const;
const MAX_BACKDROP_SHIFT = 160;

const CX = VIEW_WIDTH / 2;

/** One object's place in a view. */
export interface Placed {
  x: number;
  y: number;
  size: number;
  /** Distance from the camera (larger = further); sky objects are behind every ground object. */
  depth: number;
}

/**
 * SVG transforms for a theme backdrop's layers in a shifted view (V8): distant layers move less
 * than near ones.
 */
export interface BackdropTransform {
  /** The sky (and anything in it painted on the backdrop): moves least. */
  sky: string;
  /** Scenery at or beyond the horizon (skyline, tree line, sea): moves more. */
  far: string;
  /** The ground plane in front of the horizon: moves with the objects standing on it. */
  ground: string;
}

interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

const apply = (m: Affine, x: number, y: number) => ({
  x: m.a * x + m.c * y + m.e,
  y: m.b * x + m.d * y + m.f,
});
const matrix = (m: Affine) =>
  `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map((n) => round(n, 4)).join(' ')})`;
/** m ∘ n: apply n first, then m. */
const compose = (m: Affine, n: Affine): Affine => ({
  a: m.a * n.a + m.c * n.b,
  b: m.b * n.a + m.d * n.b,
  c: m.a * n.c + m.c * n.d,
  d: m.b * n.c + m.d * n.d,
  e: m.a * n.e + m.c * n.f + m.e,
  f: m.b * n.e + m.d * n.f + m.f,
});
/** Scale about (cx, cy). */
const scaleAbout = (sx: number, sy: number, cx: number, cy: number): Affine => ({
  a: sx,
  b: 0,
  c: 0,
  d: sy,
  e: cx - sx * cx,
  f: cy - sy * cy,
});

export interface Camera {
  readonly view: View;
  readonly horizonY: number;
  /** Where the horizon is drawn in this view. */
  readonly horizonInView: number;
  /** A ground object's place in this view, or null if it's behind the camera. */
  ground(o: Pick<SceneObject, 'x' | 'y' | 'size'>): Placed | null;
  /** A sky object's place in this view (it moves with the sky layer). */
  sky(o: Pick<SceneObject, 'x' | 'y' | 'size'>): Placed;
  /** Backdrop layer transforms, or null for the identity view. */
  readonly backdrop: BackdropTransform | null;
  /** How far each backdrop layer slides sideways at the horizon (0 for the identity view). */
  readonly shifts: { sky: number; far: number; ground: number };
  /** The ground-plane position (lateral X, depth Z) of a base point on the standard screen. */
  toGround(x: number, baseY: number): { X: number; Z: number };
  /** Where a ground-plane point appears in this view (its base point), or null if behind. */
  toScreen(X: number, Z: number): { x: number; baseY: number } | null;
}

/**
 * The camera for a view of a scene whose horizon is at `horizonY`. The scene's perspective rule
 * (src/generator/scene.ts: a person's box grows linearly from PERSON_FAR at the horizon to
 * PERSON_NEAR at the bottom edge) is a pinhole camera whose vanishing line sits a little above
 * the drawn horizon, so screen positions invert exactly to the ground plane.
 */
export function createCamera(view: View, horizonY: number): Camera {
  const identity = isIdentityView(view);
  // Growth of a box per unit of screen y, and the vanishing line where it would reach zero.
  const k = (PERSON_NEAR - PERSON_FAR) / (VIEW_HEIGHT - horizonY);
  const vanish = horizonY - PERSON_FAR / k;
  /** Depth of a base line at screen y (camera height 1). */
  const depthOf = (y: number) => FOCAL / Math.max(1e-6, y - vanish);
  const pivotY = horizonY + PIVOT_DEPTH * (VIEW_HEIGHT - horizonY);
  const zc = depthOf(pivotY);
  const zHorizon = depthOf(horizonY);
  const zNear = depthOf(VIEW_HEIGHT) * NEAR_CLIP;
  const theta = (view.yaw * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const tx = view.slide * ((CX * zc) / FOCAL);
  const zoom = view.zoom;
  const lift = view.height;

  /** Camera-space position of a ground point. */
  const toCamera = (X: number, Z: number) => ({
    x: X * cos - (Z - zc) * sin - tx,
    z: zc + X * sin + (Z - zc) * cos,
  });
  const screenX = (xr: number, zr: number) => CX + (zoom * FOCAL * xr) / zr;
  const screenY = (zr: number) => pivotY + zoom * lift * FOCAL * (1 / zr - 1 / zc);

  const horizonInView = identity ? horizonY : screenY(zHorizon);
  // How far the ground at the middle of the horizon slides; the distant layers slide a share of
  // that (V8).
  const groundShift = (() => {
    if (identity) return 0;
    const c = toCamera(0, zHorizon);
    return screenX(c.x, Math.max(c.z, zNear)) - CX;
  })();
  const cap = (dx: number) => Math.max(-MAX_BACKDROP_SHIFT, Math.min(MAX_BACKDROP_SHIFT, dx));
  const shifts = {
    sky: cap(groundShift * PARALLAX.sky),
    far: cap(groundShift * PARALLAX.far),
    ground: groundShift,
  };

  const ground = (o: Pick<SceneObject, 'x' | 'y' | 'size'>): Placed | null => {
    const base = o.y + o.size / 2;
    if (identity) return { x: o.x, y: o.y, size: o.size, depth: depthOf(base) };
    const Z = depthOf(base);
    const X = ((o.x - CX) * Z) / FOCAL;
    const c = toCamera(X, Z);
    if (c.z < zNear) return null;
    // Nothing on the ground is ever pushed beyond the drawn horizon (it would stand in the sky).
    const zr = Math.min(c.z, zHorizon * 0.995);
    const size = (o.size * zoom * Z) / zr;
    const y = screenY(zr) - size / 2;
    return { x: screenX(c.x, zr), y, size, depth: zr };
  };

  const sky = (o: Pick<SceneObject, 'x' | 'y' | 'size'>): Placed => {
    if (identity) return { x: o.x, y: o.y, size: o.size, depth: Infinity };
    return {
      x: CX + shifts.sky + (o.x - CX) * zoom,
      y: horizonInView + (o.y - horizonY) * zoom,
      size: o.size * zoom,
      depth: Infinity,
    };
  };

  const backdrop = identity ? null : backdropTransform();

  function backdropTransform(): BackdropTransform {
    // Distant layers: slide a little, follow the horizon up or down, and zoom about the middle;
    // stretched just enough that their edges never show.
    const distant = (dx: number): Affine => {
      // A couple of units to spare, so rounding never leaves a hairline at the edge.
      const ox = Math.max(1, (CX + Math.abs(dx) + 2) / (CX * zoom));
      const oy = Math.max(1, (horizonInView + 2) / (horizonY * zoom));
      return {
        a: zoom * ox,
        b: 0,
        c: 0,
        d: zoom * oy,
        e: CX + dx - CX * zoom * ox,
        f: horizonInView - horizonY * zoom * oy,
      };
    };
    // Ground layer: an affine fit of the ground plane's projection (it is really a homography):
    // the horizon stays level, the middle of the ground shears with the turn, and the near edge
    // keeps its projected width.
    const bottomZ = depthOf(VIEW_HEIGHT);
    const at = (X: number, Z: number) => {
      const c = toCamera(X, Z);
      const zr = Math.max(c.z, zNear);
      return { x: screenX(c.x, zr), y: screenY(zr) };
    };
    const nearMid = at(0, bottomZ);
    const halfWidth = (CX * bottomZ) / FOCAL;
    const nearLeft = at(-halfWidth, bottomZ);
    const nearRight = at(halfWidth, bottomZ);
    const sxGround = (nearRight.x - nearLeft.x) / VIEW_WIDTH;
    const syGround = (nearMid.y - horizonInView) / (VIEW_HEIGHT - horizonY);
    const farX = CX + groundShift;
    const shear = (nearMid.x - farX) / (VIEW_HEIGHT - horizonY);
    let groundM: Affine = {
      a: sxGround,
      b: 0,
      c: shear,
      d: syGround,
      e: farX - sxGround * CX - shear * horizonY,
      f: horizonInView - syGround * horizonY,
    };
    // Stretch the ground about the middle of the horizon until it covers the frame.
    let sx = 1;
    let sy = 1;
    for (let i = 0; i < 200; i++) {
      const m = compose(groundM, scaleAbout(sx, sy, CX, horizonY));
      const corners = [
        apply(m, 0, horizonY),
        apply(m, VIEW_WIDTH, horizonY),
        apply(m, 0, VIEW_HEIGHT),
        apply(m, VIEW_WIDTH, VIEW_HEIGHT),
      ];
      const coversX =
        corners[0]!.x <= 0 &&
        corners[2]!.x <= 0 &&
        corners[1]!.x >= VIEW_WIDTH &&
        corners[3]!.x >= VIEW_WIDTH;
      const coversY = corners[2]!.y >= VIEW_HEIGHT && corners[3]!.y >= VIEW_HEIGHT;
      if (coversX && coversY) {
        groundM = m;
        break;
      }
      if (!coversX) sx += 0.02;
      if (!coversY) sy += 0.02;
    }
    return {
      sky: matrix(distant(shifts.sky)),
      far: matrix(distant(shifts.far)),
      ground: matrix(groundM),
    };
  }

  const toGround = (x: number, baseY: number) => {
    const Z = depthOf(baseY);
    return { X: ((x - CX) * Z) / FOCAL, Z };
  };
  const toScreen = (X: number, Z: number) => {
    const c = toCamera(X, Z);
    if (c.z < zNear) return null;
    return { x: screenX(c.x, c.z), baseY: screenY(c.z) };
  };

  return { view, horizonY, horizonInView, ground, sky, backdrop, shifts, toGround, toScreen };
}

const cameras = new Map<string, Camera>();

/** The (cached) camera for a view of a theme's scenes. */
export function cameraFor(theme: ThemeId, view: View): Camera {
  const key = `${theme}|${view.slide}|${view.yaw}|${view.height}|${view.zoom}`;
  let cam = cameras.get(key);
  if (!cam) {
    cam = createCamera(view, THEMES[theme].horizon * VIEW_HEIGHT);
    cameras.set(key, cam);
  }
  return cam;
}

/** True if an object floats in the sky band rather than standing on the ground. */
export function isSkyObject(
  o: Pick<SceneObject, 'y' | 'size'>,
  kind: Pick<ObjectKindDef, 'zone'>,
  horizonY: number,
): boolean {
  return kind.zone === 'sky' || (kind.zone === 'any' && o.y + o.size / 2 < horizonY);
}

/** An object moved to its place in a view (rounded to the generator's fixed precision). */
export function placeObject(
  cam: Camera,
  o: SceneObject,
  kind: Pick<ObjectKindDef, 'zone'>,
): (SceneObject & { depth: number }) | null {
  const sky = isSkyObject(o, kind, cam.horizonY);
  const p = sky ? cam.sky(o) : cam.ground(o);
  if (!p) return null;
  if (isIdentityView(cam.view)) return { ...o, depth: p.depth };
  return { ...o, x: round(p.x), y: round(p.y), size: round(p.size), depth: p.depth };
}

export interface ProjectedScene {
  /** The scene's objects in this view, in painter's order (furthest first). */
  objects: SceneObject[];
  /** Backdrop layer transforms (null in the identity view). */
  backdrop: BackdropTransform | null;
  /** Where the horizon is drawn in this view. */
  horizonY: number;
}

const projections = new WeakMap<Scene, Map<string, ProjectedScene>>();

/**
 * A scene seen through a view: each object's position, size and draw order (V2). The identity
 * view returns the scene's own objects, so Classic rendering is unchanged (V9). Objects behind the
 * camera are left out. Results are cached per scene and view.
 */
export function projectScene(scene: Scene, view: View | null | undefined): ProjectedScene {
  const theme = THEMES[scene.theme];
  const horizonY = theme.horizon * VIEW_HEIGHT;
  if (!view || isIdentityView(view)) return { objects: scene.objects, backdrop: null, horizonY };
  const key = `${view.slide}|${view.yaw}|${view.height}|${view.zoom}`;
  let byView = projections.get(scene);
  const hit = byView?.get(key);
  if (hit) return hit;
  const cam = cameraFor(scene.theme, view);
  const kinds = new Map(theme.kinds.map((k) => [k.id, k]));
  const placed: Array<SceneObject & { depth: number; order: number }> = [];
  scene.objects.forEach((o, order) => {
    const kind = kinds.get(o.kind);
    if (!kind) return;
    const p = placeObject(cam, o, kind);
    if (p) placed.push({ ...p, order });
  });
  placed.sort(viewDrawOrder);
  const result: ProjectedScene = {
    objects: placed.map(({ depth: _d, order: _o, ...o }) => o),
    backdrop: cam.backdrop,
    horizonY: cam.horizonInView,
  };
  if (!byView) projections.set(scene, (byView = new Map()));
  byView.set(key, result);
  return result;
}

/** Painter's order in a view: furthest first (sky before ground), then the scene's own order. */
export function viewDrawOrder(
  a: { depth: number; order: number },
  b: { depth: number; order: number },
): number {
  if (a.depth !== b.depth) {
    if (a.depth === Infinity) return -1;
    if (b.depth === Infinity) return 1;
    return b.depth - a.depth;
  }
  return a.order - b.order;
}

/**
 * Share of `body` that is inside the frame and not covered by any of `front` (the bodies of
 * things drawn in front of it), sampled on a grid. Used for "at least 70% visible in both views"
 * (V6): a change the camera hides or crops is never a difference.
 */
export function visibleShare(body: Rect, front: readonly Rect[]): number {
  const N = 6;
  let seen = 0;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const px = body.x + ((i + 0.5) / N) * body.w;
      const py = body.y + ((j + 0.5) / N) * body.h;
      if (px < 0 || px > VIEW_WIDTH || py < 0 || py > VIEW_HEIGHT) continue;
      if (!front.some((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)) seen++;
    }
  }
  return seen / (N * N);
}

/**
 * How visible each object is in a view (V6): the share of its body inside the frame and not
 * hidden behind anything drawn in front of it. Objects behind the camera are 0.
 */
export function visibilityInView(scene: Scene, view: View | null | undefined): Map<number, number> {
  const theme = THEMES[scene.theme];
  const kinds = new Map(theme.kinds.map((k) => [k.id, k]));
  const projected = projectScene(scene, view);
  const horizonY = theme.horizon * VIEW_HEIGHT;
  const original = new Map(scene.objects.map((o) => [o.id, o]));
  const bodies = projected.objects.map((o) => {
    const kind = kinds.get(o.kind)!;
    return bodyOf(o, kind, isSkyObject(original.get(o.id)!, kind, horizonY));
  });
  const out = new Map<number, number>();
  for (const o of scene.objects) out.set(o.id, 0);
  projected.objects.forEach((o, i) => {
    const body = bodies[i]!;
    const front = bodies.slice(i + 1).filter((b) => rectsOverlap(b, body));
    out.set(o.id, visibleShare(body, front));
  });
  return out;
}

/** Sideways slides tried around a view's own slide when framing it (fractions of the half-width). */
const FRAMING_SLIDES = [0, -0.15, 0.15, -0.3, 0.3] as const;

/**
 * Frames a shifted view the way a photographer would after walking round. Of the view and its
 * variations (turning, rising or zooming the other way, sliding a little sideways), picks the one
 * with the most `capacity`: how many of the scene's larger objects (at least `minSize`) could
 * carry a difference at once, being fully in the frame and at least `minVisible` visible in both
 * views, with hit areas that don't overlap in either. Deterministic: ties keep the earliest.
 */
export function frameView(
  scene: Scene,
  base: View,
  minSize: number,
  minVisible: number,
): { view: View; capacity: number } {
  if (isIdentityView(base)) return { view: base, capacity: Infinity };
  const theme = THEMES[scene.theme];
  const horizonY = theme.horizon * VIEW_HEIGHT;
  const kinds = scene.objects.map((o) => THEMES[scene.theme].kinds.find((k) => k.id === o.kind)!);
  const sky = scene.objects.map((o, i) => isSkyObject(o, kinds[i]!, horizonY));
  const inFrame = (b: Rect) =>
    b.x >= 0 && b.y >= 0 && b.x + b.w <= VIEW_WIDTH && b.y + b.h <= VIEW_HEIGHT;
  const share = (
    i: number,
    bodies: readonly (Rect | null)[],
    nearer: (j: number) => boolean,
  ): number => {
    const body = bodies[i]!;
    const front: Rect[] = [];
    bodies.forEach((b, j) => {
      if (j !== i && b && nearer(j) && rectsOverlap(b, body)) front.push(b);
    });
    return visibleShare(body, front);
  };
  // Candidates: big enough, fully in the frame and clear in the Original view.
  const origBodies = scene.objects.map((o, i) => bodyOf(o, kinds[i]!, sky[i]!));
  const big: number[] = [];
  scene.objects.forEach((o, i) => {
    if (o.size < minSize || !inFrame(objectBoundsOf(o))) return;
    // Scene objects are in painter's order, so everything after `i` is drawn in front of it.
    if (share(i, origBodies, (j) => j > i) >= minVisible) big.push(i);
  });
  let best = base;
  let bestScore = -1;
  const seen = new Set<string>();
  for (const view of framings(base)) {
    const key = `${view.yaw}|${view.slide}|${view.height}|${view.zoom}`;
    if (seen.has(key)) continue;
    seen.add(key);
    {
      const cam = cameraFor(scene.theme, view);
      const placed = scene.objects.map((o, i) => placeObject(cam, o, kinds[i]!));
      const bodies = placed.map((p, i) => (p ? bodyOf(p, kinds[i]!, sky[i]!) : null));
      // How many clear objects could carry a difference at once: greedily, nearest first, each
      // whose hit area overlaps no already-counted one's in either view.
      const taken: Rect[] = [];
      const takenAlt: Rect[] = [];
      let score = 0;
      for (const i of [...big].reverse()) {
        const p = placed[i];
        if (!p) continue;
        const altBox = objectBoundsOf(p);
        if (!inFrame(altBox)) continue;
        const nearer = (j: number) => {
          const q = placed[j];
          return !!q && (q.depth < p.depth || (q.depth === p.depth && j > i));
        };
        if (share(i, bodies, nearer) < minVisible) continue;
        const own = guardOf(objectBoundsOf(scene.objects[i]!));
        const alt = guardOf(altBox);
        if (taken.some((g) => rectsOverlap(g, own)) || takenAlt.some((g) => rectsOverlap(g, alt)))
          continue;
        taken.push(own);
        takenAlt.push(alt);
        score++;
      }
      if (score > bestScore) {
        best = view;
        bestScore = score;
      }
    }
  }
  return { view: best, capacity: bestScore };
}

/**
 * The framings `frameView` tries, in order: the view as drawn, then turning, rising and zooming
 * the other way, each with a few sideways slides. Every one keeps the view shift's size.
 */
function* framings(base: View): Generator<View> {
  for (const turn of [1, -1]) {
    for (const rise of [1, -1]) {
      for (const zoomSign of [1, -1]) {
        for (const extra of FRAMING_SLIDES) {
          yield {
            yaw: round(base.yaw * turn, 2),
            slide: round(base.slide * turn + extra, 3),
            height: round(1 + (base.height - 1) * rise, 3),
            zoom: round(1 + (base.zoom - 1) * zoomSign, 3),
          };
        }
      }
    }
  }
}

/** A difference's hit area at the narrowest board, as differences.guardArea(hitAreaFor(bounds)). */
function guardOf(bounds: Rect): Rect {
  return effectiveHitArea(hitAreaFor(bounds), MIN_BOARD_WIDTH_PX);
}

/** Axis-aligned bounds of an object's drawing square after rotation (as geometry.objectBounds). */
function objectBoundsOf(o: Pick<SceneObject, 'x' | 'y' | 'size' | 'rotation'>): Rect {
  const rad = (o.rotation * Math.PI) / 180;
  const side = o.size * (Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)));
  return { x: o.x - side / 2, y: o.y - side / 2, w: side, h: side };
}
