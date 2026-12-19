/**
 * Cameras: the Original image's straight-on view and the Altered image's view from the
 * Perspective ladder (PRD 0002 V1–V3), plus the pinhole projection the generator uses to plan
 * a scene before it is rendered. Blender builds the same camera from `position`, `yaw`, `pitch`
 * and `fov` (render/blender/scene.py), so a point projects to the same place in both.
 */
import { round } from '../src/generator/hash.ts';
import type { Rng } from '../src/generator/prng.ts';
import {
  ORIGINAL_CAMERA,
  VIEW_HEIGHT,
  VIEW_LADDER,
  VIEW_WIDTH,
  viewClassOf,
  type ViewMove,
} from './constants.ts';
import { tierOf, tierProgressOf } from './ramp.ts';
import type { CameraSpec, Vec3 } from './types.ts';

const RAD = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ASPECT = VIEW_HEIGHT / VIEW_WIDTH;

export interface Basis {
  position: Vec3;
  right: Vec3;
  up: Vec3;
  forward: Vec3;
  /** tan of half the horizontal field of view. */
  tanX: number;
}

/**
 * The camera's axes. Yaw orbits round the vertical axis (0 = looking along +y from the front),
 * pitch tilts the view down (90 = straight down, with +y at the top of the image).
 */
export function basisOf(cam: Pick<CameraSpec, 'position' | 'yaw' | 'pitch' | 'fov'>): Basis {
  const y = cam.yaw * RAD;
  const p = cam.pitch * RAD;
  const forward: Vec3 = [-Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), -Math.sin(p)];
  const right: Vec3 = [Math.cos(y), Math.sin(y), 0];
  // up = right × forward
  const up: Vec3 = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  return { position: cam.position, right, up, forward, tanX: Math.tan((cam.fov / 2) * RAD) };
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Projects a world point to viewBox units (800 × 600); `depth` ≤ 0 is behind the camera. */
export function project(b: Basis, p: Vec3): { x: number; y: number; depth: number } {
  const d: Vec3 = [p[0] - b.position[0], p[1] - b.position[1], p[2] - b.position[2]];
  const depth = dot(d, b.forward);
  const sx = dot(d, b.right) / (depth * b.tanX);
  const sy = dot(d, b.up) / (depth * b.tanX * ASPECT);
  return { x: (0.5 + sx / 2) * VIEW_WIDTH, y: (0.5 - sy / 2) * VIEW_HEIGHT, depth };
}

/** A camera orbiting `target` at `distance`, with the given yaw and pitch (degrees). */
export function orbitCamera(
  target: Vec3,
  distance: number,
  yaw: number,
  pitch: number,
  fov: number,
): CameraSpec {
  const y = yaw * RAD;
  const p = pitch * RAD;
  const position: Vec3 = [
    round(target[0] + distance * Math.sin(y) * Math.cos(p), 3),
    round(target[1] - distance * Math.cos(y) * Math.cos(p), 3),
    round(target[2] + distance * Math.sin(p), 3),
  ];
  return {
    position,
    target: target.map((v) => round(v, 3)) as Vec3,
    fov: round(fov, 2),
    yaw: round(yaw, 2),
    pitch: round(pitch, 2),
    viewClass: viewClassOf(yaw, pitch),
  };
}

/**
 * The smallest orbit distance at which every point projects inside the frame (with `margin`, a
 * fraction of the frame on each side).
 */
export function fitDistance(
  target: Vec3,
  yaw: number,
  pitch: number,
  fov: number,
  points: readonly Vec3[],
  margin = 0.04,
): number {
  const fits = (d: number) => {
    const b = basisOf(orbitCamera(target, d, yaw, pitch, fov));
    return points.every((pt) => {
      const q = project(b, pt);
      return (
        q.depth > 0.5 &&
        q.x >= VIEW_WIDTH * margin &&
        q.x <= VIEW_WIDTH * (1 - margin) &&
        q.y >= VIEW_HEIGHT * margin &&
        q.y <= VIEW_HEIGHT * (1 - margin)
      );
    });
  };
  let lo = 1;
  let hi = 400;
  if (!fits(hi)) return hi;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return round(hi, 3);
}

/**
 * The Original image's camera: straight on (yaw 0), framing the play area (V1). With `low`, the
 * content sits low in the picture, its nearest objects near the bottom edge and the tree line
 * above, as a photographer frames a scene, instead of floating in the middle over empty
 * foreground (Classic, where no other view orbits round this camera's aim).
 */
export function originalCamera(
  target: Vec3,
  frame: readonly Vec3[],
  progress: number,
  low = false,
): CameraSpec {
  const pitch = round(lerp(ORIGINAL_CAMERA.pitch.from, ORIGINAL_CAMERA.pitch.to, progress), 2);
  return centred(target, 0, pitch, ORIGINAL_CAMERA.fov, frame, low ? LOW_CONTENT_BOTTOM : null);
}

/** Where a low-framed picture's content ends, as a fraction of the picture's height. */
const LOW_CONTENT_BOTTOM = 0.95;

/**
 * Fits the camera to the frame points, then slides its aim along the ground until the content
 * sits in the middle of the picture (or, with `bottom`, ends that far down it), refitting each
 * time.
 */
function centred(
  target: Vec3,
  yaw: number,
  pitch: number,
  fov: number,
  frame: readonly Vec3[],
  bottom: number | null = null,
): CameraSpec {
  let aim: Vec3 = [...target];
  let cam = orbitCamera(aim, fitDistance(aim, yaw, pitch, fov, frame, 0.02), yaw, pitch, fov);
  if (pitch >= 80) return cam;
  const along: [number, number] = [
    -Math.sin((yaw * Math.PI) / 180),
    Math.cos((yaw * Math.PI) / 180),
  ];
  for (let i = 0; i < 8; i++) {
    const b = basisOf(cam);
    const ys = frame.map((p) => project(b, p).y);
    const offset =
      bottom === null
        ? (Math.min(...ys) + Math.max(...ys)) / 2 - VIEW_HEIGHT / 2
        : Math.max(...ys) - VIEW_HEIGHT * bottom;
    if (Math.abs(offset) < 4) break;
    const d = Math.hypot(
      ...([0, 1, 2].map((k) => cam.position[k]! - aim[k]!) as [number, number, number]),
    );
    // Content too low (offset > 0): aim nearer the camera.
    const step = -(offset / VIEW_HEIGHT) * d * 0.6;
    aim = [aim[0] + along[0] * step, aim[1] + along[1] * step, aim[2]];
    cam = orbitCamera(aim, fitDistance(aim, yaw, pitch, fov, frame, 0.02), yaw, pitch, fov);
  }
  return cam;
}

/**
 * The move a Perspective level's Altered camera makes, from the view ladder for its tier (V3),
 * weighted by how far through the tier the level is. The generator seeds it from the level
 * alone, not the composition attempt, so a level keeps its move when it is recomposed: moves
 * that are harder to compose for (from behind, where fewer objects show in both views) keep
 * their share of the ladder instead of giving way to the easier ones.
 */
export function viewMoveOf(level: number, rng: Rng): ViewMove {
  const u = tierProgressOf(level);
  return rng.weighted(VIEW_LADDER[tierOf(level).id], (m) => lerp(m.weight.from, m.weight.to, u));
}

/**
 * The Altered image's camera for a Perspective level making `move` (V3): the seeded `rng` picks
 * the turn's direction, and the tier progress sets how far it goes. A move that keeps the
 * Original height orbits at the Original's distance and pitch; a raised one is refitted so the
 * play area stays in frame.
 */
export function alteredCamera(
  level: number,
  original: CameraSpec,
  frame: readonly Vec3[],
  rng: Rng,
  move: ViewMove,
): CameraSpec {
  const u = tierProgressOf(level);
  const side = rng.chance(0.5) ? 1 : -1;
  const yaw = lerp(move.yaw.from, move.yaw.to, rng.range(Math.max(0, u - 0.25), u)) * side;
  const target = original.target;
  const distance = Math.hypot(
    original.position[0] - target[0],
    original.position[1] - target[1],
    original.position[2] - target[2],
  );
  if (!move.pitch) return orbitCamera(target, distance, yaw, original.pitch, original.fov);
  const pitch = lerp(move.pitch.from, move.pitch.to, u);
  const fov = pitch >= 80 ? ORIGINAL_CAMERA.overheadFov : original.fov;
  if (pitch < 80) return centred(target, yaw, pitch, fov, frame);
  // Straight down, the play area's longer side runs across the picture's wider side (a deep
  // scene is turned a quarter), framed on the ground, where everything is seen from above.
  const ground = frame.filter((p) => p[2] === 0);
  const [square, turned] = [yaw, yaw + 90 * side].map((y) =>
    centred(target, y, pitch, fov, ground),
  );
  return distanceOf(square!) <= distanceOf(turned!) ? square! : turned!;
}

const distanceOf = (c: CameraSpec) =>
  Math.hypot(c.position[0] - c.target[0], c.position[1] - c.target[1], c.position[2] - c.target[2]);

/** Classic levels: the Altered image uses the Original camera unchanged. */
export function sameCamera(original: CameraSpec): CameraSpec {
  return { ...original, position: [...original.position], target: [...original.target] };
}
