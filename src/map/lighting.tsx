/**
 * Shared world lighting for the journey map and landmark previews (PRD JM5): a warm sky/ground
 * hemisphere, a key sun with soft shadows, and image-based environment lighting from three's
 * RoomEnvironment so PBR metals, glass and ice have something to reflect.
 *
 * Soft shadows: three r18x removed PCFSoftShadowMap; PCFShadowMap now filters with
 * `shadow.radius`, so callers should set `shadows="percentage"` (or `{ type: PCFShadowMap }`) on
 * the Canvas.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface WorldLightingProps {
  shadows?: boolean;
  shadowMapSize?: number;
  /** World point the sun aims at; the shadow camera is centred here. */
  target?: readonly [number, number, number];
  /** Half-size of the sun's orthographic shadow camera, in world units. */
  shadowCameraSize?: number;
  /** Direction from the target towards the sun (need not be normalised). */
  sunDirection?: readonly [number, number, number];
  /** Distance from the target to the sun along `sunDirection`. */
  sunDistance?: number;
  /** Strength of the image-based environment lighting. */
  environmentIntensity?: number;
}

const DEFAULT_SUN: readonly [number, number, number] = [-0.55, 1, 0.65];

export function WorldLighting({
  shadows = true,
  shadowMapSize = 2048,
  target = [0, 0, 0],
  shadowCameraSize = 8,
  sunDirection = DEFAULT_SUN,
  sunDistance = 30,
  environmentIntensity = 0.4,
}: WorldLightingProps) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const sun = useRef<THREE.DirectionalLight>(null);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);

  // Environment lighting, disposed on unmount.
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    const previous = scene.environment;
    const previousIntensity = scene.environmentIntensity;
    scene.environment = rt.texture;
    scene.environmentIntensity = environmentIntensity;
    invalidate();
    return () => {
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
      rt.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, invalidate, environmentIntensity]);

  const [tx, ty, tz] = target;
  const [sx, sy, sz] = sunDirection;
  const dir = useMemo(() => new THREE.Vector3(sx, sy, sz).normalize(), [sx, sy, sz]);

  useLayoutEffect(() => {
    const light = sun.current;
    if (!light) return;
    sunTarget.position.set(tx, ty, tz);
    sunTarget.updateMatrixWorld();
    light.target = sunTarget;
    light.position.set(
      tx + dir.x * sunDistance,
      ty + dir.y * sunDistance,
      tz + dir.z * sunDistance,
    );
    const cam = light.shadow.camera;
    cam.left = -shadowCameraSize;
    cam.right = shadowCameraSize;
    cam.top = shadowCameraSize;
    cam.bottom = -shadowCameraSize;
    cam.near = Math.max(0.5, sunDistance - shadowCameraSize * 2);
    cam.far = sunDistance + shadowCameraSize * 2;
    cam.updateProjectionMatrix();
    light.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    // Texel size drives the biases: keep acne away without peter-panning small props.
    const texel = (shadowCameraSize * 2) / shadowMapSize;
    light.shadow.bias = -0.0002;
    light.shadow.normalBias = texel * 1.5;
    light.shadow.radius = 3;
    light.shadow.blurSamples = 12;
    light.shadow.map?.dispose();
    light.shadow.map = null;
    light.shadow.needsUpdate = true;
    invalidate();
  }, [tx, ty, tz, dir, sunDistance, shadowCameraSize, shadowMapSize, sunTarget, invalidate]);

  return (
    <>
      <hemisphereLight args={['#fff1d6', '#5f7a4a', 0.55]} />
      <directionalLight ref={sun} color="#fff0d2" intensity={2.2} castShadow={shadows} />
      <primitive object={sunTarget} />
    </>
  );
}
