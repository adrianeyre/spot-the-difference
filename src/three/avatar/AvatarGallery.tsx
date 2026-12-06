import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AvatarConfig } from '../../avatar/config';
import { buildAvatar, type AvatarInstance } from './assemble';

export interface GalleryItem {
  key: string;
  config: AvatarConfig;
  /** The on-page box the avatar is drawn into. */
  element: () => HTMLElement | null;
  /** Current yaw (radians); the caller changes it to turn the avatar. */
  yaw: () => number;
}

/**
 * Draws many idling avatars with ONE WebGL context (AV4): a transparent, viewport-sized canvas
 * above the page that renders each avatar into its card's on-screen rectangle with scissor
 * viewports. Pointer events pass through to the cards beneath.
 */
export default function AvatarGallery({
  items,
  reducedMotion,
}: {
  items: readonly GalleryItem[];
  reducedMotion: boolean;
}) {
  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, 2]}
      frameloop="always"
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 2 }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      data-testid="avatar-gallery"
    >
      <Views items={items} reducedMotion={reducedMotion} />
    </Canvas>
  );
}

interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pivot: THREE.Group;
  avatar: AvatarInstance | null;
}

function Views({
  items,
  reducedMotion,
}: {
  items: readonly GalleryItem[];
  reducedMotion: boolean;
}) {
  const { gl } = useThree();
  const env = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    return rt;
  }, [gl]);
  useEffect(() => () => env.dispose(), [env]);

  const views = useRef(new Map<string, View>());
  const signature = items.map((i) => i.key + JSON.stringify(i.config)).join('|');
  useEffect(() => {
    let live = true;
    const map = views.current;
    for (const item of items) {
      if (map.has(item.key)) continue;
      const scene = new THREE.Scene();
      scene.environment = env.texture;
      scene.environmentIntensity = 0.55;
      scene.add(new THREE.HemisphereLight('#fff6e6', '#b9b2a2', 1.1));
      const key = new THREE.DirectionalLight('#fff1dc', 2.0);
      key.position.set(1.6, 3, 2.4);
      scene.add(key);
      const pivot = new THREE.Group();
      scene.add(pivot);
      const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
      camera.position.set(0, 0.5, 2.35);
      camera.lookAt(0, 0.35, 0);
      const view: View = { scene, camera, pivot, avatar: null };
      map.set(item.key, view);
      buildAvatar(item.config, { petOffset: null })
        .then((a) => {
          if (!live || map.get(item.key) !== view) return a.dispose();
          view.avatar = a;
          pivot.add(a.root);
        })
        .catch(() => {});
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, env]);
  useEffect(() => {
    const map = views.current;
    return () => {
      for (const v of map.values()) v.avatar?.dispose();
      map.clear();
    };
  }, []);

  // Take over rendering: one scissored viewport per visible card.
  useFrame((_, dt) => {
    const canvas = gl.domElement;
    const box = canvas.getBoundingClientRect();
    gl.setScissorTest(false);
    gl.clear();
    gl.setScissorTest(true);
    for (const item of items) {
      const v = views.current.get(item.key);
      const el = item.element();
      if (!v || !el) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom < box.top || r.top > box.bottom || r.width < 2 || r.height < 2) continue;
      v.avatar?.update(reducedMotion ? 0 : Math.min(dt, 0.1));
      v.pivot.rotation.y += (item.yaw() - v.pivot.rotation.y) * Math.min(1, dt * 10);
      v.camera.aspect = r.width / r.height;
      v.camera.updateProjectionMatrix();
      const x = r.left - box.left;
      const y = box.bottom - r.bottom;
      gl.setViewport(x, y, r.width, r.height);
      gl.setScissor(x, y, r.width, r.height);
      gl.render(v.scene, v.camera);
    }
    gl.setScissorTest(false);
  }, 1);
  return null;
}
