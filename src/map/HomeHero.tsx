import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LEVEL_COUNT } from '../generator/constants';
import { createRng } from '../generator/prng';
import { stopPosition, terrainHeight } from '../world/world';
import { landmarkParams } from '../world/landmarks';
import {
  buildLandmark,
  disposeLandmark,
  disposeLandmarkMaterials,
} from './landmarks/buildLandmark';
import { Scenery } from './scenery/Scenery';
import { buildPathGeometry, buildTerrainGeometry } from './terrain';
import { release, track } from './resources';
import { getSessionQuality, initialQuality, QUALITY_SETTINGS, readDeviceHints } from './quality';
import { prefersReducedMotion } from '../platform';
import type { AvatarConfig } from '../avatar/config';
import { useAvatar } from '../three/avatar/AvatarStage';
import { useAvatarConfig } from '../avatar/state';

const SKY = '#ffe2b8';
const NEARBY = 9;

/**
 * Home page 3D hero (H1, H2): a slow camera drift over the journey map around the player's next
 * stop, with gently drifting clouds and warm, bright lighting. Static camera under reduced motion.
 */
export default function HomeHero({
  focusLevel,
  onReady,
  paused = false,
}: {
  focusLevel: number;
  onReady: () => void;
  /** Freezes the drift where it is (the home screen's pause button, WCAG 2.2.2). */
  paused?: boolean;
}) {
  const reduced = useMemo(() => prefersReducedMotion(), []);
  // The player's avatar waves beside the stop (AV9); none before a hero is chosen.
  const avatar = useAvatarConfig();
  const quality = getSessionQuality(() => initialQuality(readDeviceHints()));
  const q = QUALITY_SETTINGS[quality];
  return (
    <Canvas
      frameloop={reduced || paused ? 'demand' : 'always'}
      shadows={q.shadows ? { type: THREE.PCFShadowMap } : false}
      dpr={q.dpr}
      gl={{ antialias: q.antialias, powerPreference: 'high-performance' }}
      camera={{ fov: 38, near: 0.5, far: 500 }}
      onCreated={({ gl }) => gl.setClearColor(SKY)}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0 }}
    >
      <HeroScene
        focusLevel={focusLevel}
        reduced={reduced || paused}
        quality={quality}
        onReady={onReady}
      />
      {avatar && <HeroAvatar config={avatar} level={focusLevel} reduced={reduced || paused} />}
    </Canvas>
  );
}

function HeroScene({
  focusLevel,
  reduced,
  quality,
  onReady,
}: {
  focusLevel: number;
  reduced: boolean;
  quality: keyof typeof QUALITY_SETTINGS;
  onReady: () => void;
}) {
  const { camera, gl, scene, invalidate } = useThree();
  const q = QUALITY_SETTINGS[quality];
  const focus = stopPosition(Math.min(LEVEL_COUNT, focusLevel));
  const fy = terrainHeight(focus.x, focus.z);

  const terrain = useMemo(() => buildTerrainGeometry(Math.max(2, q.terrainStep)), [q.terrainStep]);
  const path = useMemo(() => buildPathGeometry(), []);
  const mats = useMemo(
    () => ({
      terrain: track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })),
      path: track(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 1,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      ),
      cloud: track(
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 1,
          emissive: '#fff4e0',
          emissiveIntensity: 0.25,
        }),
      ),
    }),
    [],
  );
  const cloudGeo = useMemo(() => track(new THREE.SphereGeometry(1, 16, 12)), []);
  useEffect(
    () => () => {
      release(terrain);
      release(path);
      release(cloudGeo);
      Object.values(mats).forEach(release);
    },
    [terrain, path, cloudGeo, mats],
  );

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const rt = pmrem.fromScene(env, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.6;
    scene.fog = new THREE.Fog(SKY, 60, 160);
    env.dispose();
    pmrem.dispose();
    return () => {
      scene.environment = null;
      scene.fog = null;
      rt.dispose();
    };
  }, [gl, scene]);

  // Landmarks around the focus stop only: the hero is a vignette, not the whole map.
  const root = useRef<THREE.Group>(null);
  useEffect(() => {
    const r = root.current;
    if (!r) return;
    const groups: THREE.Group[] = [];
    for (
      let l = Math.max(1, focusLevel - NEARBY);
      l <= Math.min(LEVEL_COUNT, focusLevel + NEARBY);
      l++
    ) {
      const g = buildLandmark(landmarkParams(l));
      const p = stopPosition(l);
      g.position.set(p.x, terrainHeight(p.x, p.z), p.z);
      r.add(g);
      groups.push(g);
    }
    invalidate();
    return () => {
      for (const g of groups) {
        r.remove(g);
        disposeLandmark(g);
      }
      disposeLandmarkMaterials();
    };
  }, [focusLevel, invalidate]);

  const clouds = useMemo(() => {
    const rng = createRng('home-clouds');
    return Array.from({ length: 9 }, () => ({
      x: focus.x + rng.range(-50, 50),
      y: fy + rng.range(16, 24),
      z: focus.z + rng.range(-60, 10),
      s: rng.range(2.2, 4.2),
      speed: rng.range(0.4, 0.9),
      puffs: Array.from(
        { length: 4 },
        () =>
          [
            rng.range(-1.6, 1.6),
            rng.range(-0.3, 0.4),
            rng.range(-0.8, 0.8),
            rng.range(0.7, 1.2),
          ] as const,
      ),
    }));
  }, [focus.x, focus.z, fy]);
  const cloudRefs = useRef<Array<THREE.Group | null>>([]);

  const readyFired = useRef(false);
  const sceneryReady = useRef(false);
  // Time advances only while moving, so pausing freezes the scene and resuming carries on.
  const time = useRef(0);
  useFrame((_, delta) => {
    if (!reduced) time.current += Math.min(delta, 0.1);
    const t = time.current;
    // Slow drift along and across the path; never fast enough to be distracting.
    const dx = Math.sin(t * 0.05) * 10;
    const dz = Math.sin(t * 0.032) * 8 - 6;
    camera.position.set(focus.x + dx + 6, fy + 17 + Math.sin(t * 0.07) * 1.5, focus.z + dz + 26);
    camera.lookAt(focus.x + dx * 0.4, fy + 2, focus.z + dz * 0.5 - 6);
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i]!;
      const g = cloudRefs.current[i];
      if (g) g.position.x = c.x + ((t * c.speed + 50) % 100) - 50;
    }
    if (!readyFired.current && sceneryReady.current) {
      readyFired.current = true;
      requestAnimationFrame(onReady);
    }
  });

  return (
    <>
      <hemisphereLight args={['#fff1d0', '#8fbf6a', 1.0]} />
      <directionalLight
        color="#ffe3b0"
        intensity={2.6}
        position={[focus.x + 30, fy + 50, focus.z + 30]}
        castShadow={q.shadows}
        shadow-mapSize-width={q.shadowMapSize}
        shadow-mapSize-height={q.shadowMapSize}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-bias={-0.0004}
        shadow-radius={4}
        shadow-normalBias={0.04}
        target-position={[focus.x, fy, focus.z]}
      />
      <mesh geometry={terrain} material={mats.terrain} receiveShadow />
      <mesh geometry={path} material={mats.path} receiveShadow />
      <group ref={root} />
      {clouds.map((c, i) => (
        <group
          key={i}
          ref={(g) => {
            cloudRefs.current[i] = g;
          }}
          position={[c.x, c.y, c.z]}
          scale={c.s}
        >
          {c.puffs.map(([px, py, pz, ps], k) => (
            <mesh
              key={k}
              geometry={cloudGeo}
              material={mats.cloud}
              position={[px, py, pz]}
              scale={[ps * 1.3, ps * 0.8, ps]}
            />
          ))}
        </group>
      ))}
      <Scenery
        lodDistance={Math.min(60, q.lodDistance)}
        shadows={q.shadows}
        onReady={() => {
          sceneryReady.current = true;
          invalidate();
        }}
      />
    </>
  );
}

/** The player's avatar beside the next stop, waving every so often (AV9). */
function HeroAvatar({
  config,
  level,
  reduced,
}: {
  config: AvatarConfig;
  level: number;
  reduced: boolean;
}) {
  const avatar = useAvatar(config, [0.55, 0.1]);
  const { camera, invalidate } = useThree();
  const group = useRef<THREE.Group>(null);
  const wave = useRef(1.2);
  // Just beyond the next stop, above the centred call to action, so it stays in view.
  const pos = useMemo(() => {
    const p = stopPosition(Math.min(LEVEL_COUNT, level));
    const x = p.x + 3;
    const z = p.z - 13;
    return new THREE.Vector3(x, terrainHeight(x, z), z);
  }, [level]);
  useEffect(() => {
    if (!avatar) return;
    document.body.dataset.homeAvatar = 'ready';
    invalidate();
    return () => {
      delete document.body.dataset.homeAvatar;
    };
  }, [avatar, invalidate]);
  useFrame((_, delta) => {
    const g = group.current;
    if (!avatar || !g) return;
    // Turn to face the (drifting) camera.
    g.rotation.y = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z);
    if (reduced) {
      avatar.update(0);
      return;
    }
    const dt = Math.min(delta, 0.1);
    wave.current -= dt;
    if (wave.current <= 0) {
      avatar.play('wave', { once: true });
      wave.current = 9;
    }
    avatar.update(dt);
  });
  return (
    <group ref={group} position={pos} scale={4.2}>
      {avatar && <primitive object={avatar.root} />}
    </group>
  );
}
