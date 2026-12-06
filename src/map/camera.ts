/**
 * Journey map camera model (JM6): a fixed heading (no rotation), panned over the ground, zoomed
 * by distance and tilted between a low and a top-down view, always clamped to the map bounds.
 * Pure maths, no three.js.
 */
import { MAP_BOUNDS } from '../world/world';

/** Default tilt (degrees above the horizon). */
export const CAMERA_TILT_DEG = 52;
export const MIN_TILT_DEG = 24;
export const MAX_TILT_DEG = 86;
export const CAMERA_FOV_DEG = 40;
export const MIN_DISTANCE = 14;
export const MAX_DISTANCE = 120;
export const DEFAULT_DISTANCE = 42;
/** Keep the view target this far inside the land edge. */
const EDGE = 6;

export interface CameraState {
  x: number;
  z: number;
  distance: number;
  /** Tilt in degrees above the horizon; defaults to CAMERA_TILT_DEG. */
  tilt?: number;
}

const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function clampCamera(s: CameraState): CameraState {
  return {
    x: clampN(s.x, MAP_BOUNDS.minX + EDGE, MAP_BOUNDS.maxX - EDGE),
    z: clampN(s.z, MAP_BOUNDS.minZ + EDGE, MAP_BOUNDS.maxZ - EDGE),
    distance: clampN(s.distance, MIN_DISTANCE, MAX_DISTANCE),
    tilt: clampN(s.tilt ?? CAMERA_TILT_DEG, MIN_TILT_DEG, MAX_TILT_DEG),
  };
}

/** Camera position for a state: behind (+z) and above the target at its tilt. */
export function cameraPosition(s: CameraState, groundY = 0): [number, number, number] {
  const t = ((s.tilt ?? CAMERA_TILT_DEG) * Math.PI) / 180;
  return [s.x, groundY + s.distance * Math.sin(t), s.z + s.distance * Math.cos(t)];
}

export function pan(s: CameraState, dx: number, dz: number): CameraState {
  return clampCamera({ ...s, x: s.x + dx, z: s.z + dz });
}

/** Zoom by a factor (>1 zooms out), optionally towards a ground point under the pointer. */
export function zoom(
  s: CameraState,
  factor: number,
  towards?: { x: number; z: number },
): CameraState {
  const distance = clampN(s.distance * factor, MIN_DISTANCE, MAX_DISTANCE);
  const applied = distance / s.distance;
  if (!towards) return clampCamera({ ...s, distance });
  return clampCamera({
    ...s,
    x: towards.x + (s.x - towards.x) * applied,
    z: towards.z + (s.z - towards.z) * applied,
    distance,
  });
}

/** Tilts by a number of degrees (positive looks more straight down). */
export function tilt(s: CameraState, deg: number): CameraState {
  return clampCamera({ ...s, tilt: (s.tilt ?? CAMERA_TILT_DEG) + deg });
}

/** Ground units covered by one keyboard pan step at the current zoom. */
export function keyStep(s: CameraState): number {
  return s.distance * 0.18;
}

/** Applies a key press; returns null for keys the map doesn't handle. */
export function applyKey(s: CameraState, key: string): CameraState | null {
  const step = keyStep(s);
  switch (key) {
    case 'ArrowUp':
      return pan(s, 0, -step);
    case 'ArrowDown':
      return pan(s, 0, step);
    case 'ArrowLeft':
      return pan(s, -step, 0);
    case 'ArrowRight':
      return pan(s, step, 0);
    case '+':
    case '=':
      return zoom(s, 1 / 1.2);
    case '-':
    case '_':
      return zoom(s, 1.2);
    case 'PageUp':
      return tilt(s, 6);
    case 'PageDown':
      return tilt(s, -6);
    default:
      return null;
  }
}

export function lerpCamera(a: CameraState, b: CameraState, t: number): CameraState {
  const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  return {
    x: a.x + (b.x - a.x) * e,
    z: a.z + (b.z - a.z) * e,
    distance: a.distance + (b.distance - a.distance) * e,
    tilt:
      (a.tilt ?? CAMERA_TILT_DEG) + ((b.tilt ?? CAMERA_TILT_DEG) - (a.tilt ?? CAMERA_TILT_DEG)) * e,
  };
}
