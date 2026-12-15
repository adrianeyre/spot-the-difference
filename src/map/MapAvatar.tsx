import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { AvatarConfig } from '../avatar/config';
import { pathPolyline, stopPosition, terrainHeight } from '../world/world';
import { useAvatar } from '../three/avatar/AvatarStage';
import type { CameraState } from './camera';

/** World scale of the avatar on the map (model units → world units). */
const SCALE = 4.2;
/** How far in front of the path (towards the camera) the avatar walks, clear of the landmarks. */
const FRONT = 4.2;
/** Walking speed in world units per second. */
const SPEED = 3.4;

let cumulative: number[] | null = null;
function arcLengths(): number[] {
  if (cumulative) return cumulative;
  const pts = pathPolyline();
  cumulative = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    cumulative.push(cumulative[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return cumulative;
}

/** Arc length along the path of a stop. */
function stopArc(level: number): number {
  const p = stopPosition(level);
  const pts = pathPolyline();
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = (pts[i]!.x - p.x) ** 2 + (pts[i]!.z - p.z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return arcLengths()[best]!;
}

/** Point on the path at an arc length. */
export function pointOnPath(s: number, out: THREE.Vector3): THREE.Vector3 {
  const cum = arcLengths();
  const pts = pathPolyline();
  s = Math.max(0, Math.min(cum[cum.length - 1]!, s));
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid]! < s) lo = mid;
    else hi = mid;
  }
  const f = (s - cum[lo]!) / Math.max(1e-6, cum[hi]! - cum[lo]!);
  const a = pts[lo]!;
  const b = pts[hi]!;
  const x = a.x + (b.x - a.x) * f;
  const z = a.z + (b.z - a.z) * f + FRONT;
  return out.set(x, terrainHeight(x, z), z);
}

/** Where the avatar stands at a stop (just in front of its landmark). */
export function standArc(level: number): number {
  return stopArc(level);
}

/**
 * The player's avatar on the journey map (AV8): idles at the current stop; after a completion
 * unlocks a new stop it walks along the path with the camera following, then cheers on
 * arrival. Its pet follows. Under reduced motion it simply appears at the new stop. Only renders
 * extra frames while it's animating and on screen, so the on-demand map stays cheap (JM12).
 */
export function MapAvatar({
  config,
  level,
  walkFrom,
  reducedMotion,
  cam,
  onArrive,
}: {
  config: AvatarConfig;
  level: number;
  walkFrom: number | null;
  reducedMotion: boolean;
  cam: React.RefObject<CameraState>;
  onArrive: () => void;
}) {
  const avatar = useAvatar(config, [0.5, -0.35]);
  const { invalidate, camera } = useThree();
  const group = useRef<THREE.Group>(null);
  const walk = useRef<{ from: number; to: number; s: number; delay: number } | null>(null);
  const done = useRef(false);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const ahead = useMemo(() => new THREE.Vector3(), []);
  const frustum = useMemo(() => new THREE.Frustum(), []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const sphere = useMemo(() => new THREE.Sphere(new THREE.Vector3(), 3), []);

  useEffect(
    () => () => {
      delete document.body.dataset.mapAvatar;
    },
    [],
  );

  const startArc = walkFrom !== null && !reducedMotion ? standArc(walkFrom) : standArc(level);

  // Place the avatar facing along the path.
  const place = (s: number) => {
    const g = group.current;
    if (!g) return;
    pointOnPath(s, tmp);
    pointOnPath(s + 0.8, ahead);
    g.position.copy(tmp);
    g.rotation.y = Math.atan2(ahead.x - tmp.x, ahead.z - tmp.z);
  };

  useEffect(() => {
    if (!avatar) return;
    place(startArc);
    document.body.dataset.mapAvatar = walkFrom !== null && !reducedMotion ? 'walking' : 'idle';
    if (walkFrom !== null && !reducedMotion && !done.current) {
      walk.current = { from: startArc, to: standArc(level), s: startArc, delay: 0.7 };
    } else if (walkFrom !== null && !done.current) {
      done.current = true;
      document.body.dataset.mapAvatar = 'arrived';
      onArrive();
    }
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatar]);

  // A mode switch moves the current stop (PRD 0002 PX2): the avatar goes straight there, ending
  // any walk in progress, and idles.
  const placedLevel = useRef(level);
  useEffect(() => {
    if (!avatar || placedLevel.current === level) return;
    placedLevel.current = level;
    const wasWalking = walk.current !== null || (walkFrom !== null && !done.current);
    walk.current = null;
    done.current = true;
    place(standArc(level));
    avatar.play('idle', { fade: 0.2 });
    document.body.dataset.mapAvatar = 'idle';
    if (wasWalking) onArrive();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, avatar]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!avatar || !g) return;
    const dt = Math.min(delta, 0.1);
    const w = walk.current;
    if (w) {
      if (w.delay > 0) {
        w.delay -= dt;
        if (w.delay <= 0) avatar.play('walk', { fade: 0.2 });
      } else {
        w.s = Math.min(w.to, w.s + SPEED * dt);
        place(w.s);
        cam.current = { ...cam.current, x: g.position.x, z: g.position.z - 6 };
        if (w.s >= w.to) {
          walk.current = null;
          done.current = true;
          // Face the camera to celebrate.
          g.rotation.y = Math.atan2(
            camera.position.x - g.position.x,
            camera.position.z - g.position.z,
          );
          avatar.play('cheer', { once: true, fade: 0.2 });
          document.body.dataset.mapAvatar = 'arrived';
          onArrive();
        }
      }
    }
    if (reducedMotion) {
      avatar.update(0);
      return;
    }
    avatar.update(dt);
    // Keep animating only while the avatar is on screen.
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    sphere.center.copy(g.position);
    if (w || frustum.intersectsSphere(sphere)) invalidate();
  });

  return (
    <group ref={group} scale={SCALE}>
      {avatar && <primitive object={avatar.root} />}
    </group>
  );
}
