import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { AvatarConfig } from '../../avatar/config';
import { buildAvatar, type AvatarAnimation, type AvatarInstance } from './assemble';

/**
 * A live 3D avatar preview (AV5, AV7): one WebGL canvas showing the assembled avatar with soft
 * studio light. Optionally rotatable by drag or arrow keys. Used by the avatar editor and the
 * Level Complete screen.
 */
export default function AvatarStage({
  config,
  animation = 'idle',
  animationKey = 0,
  rotatable = false,
  label,
  reducedMotion = false,
  showPet = true,
  onReady,
}: {
  config: AvatarConfig;
  animation?: AvatarAnimation;
  /** Change to replay a one-shot animation. */
  animationKey?: number;
  rotatable?: boolean;
  label: string;
  reducedMotion?: boolean;
  showPet?: boolean;
  onReady?: () => void;
}) {
  const yaw = useRef(-0.25);
  const drag = useRef<number | null>(null);
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!rotatable) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = e.clientX;
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current === null) return;
    yaw.current += (e.clientX - drag.current) * 0.012;
    drag.current = e.clientX;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!rotatable) return;
    if (e.key === 'ArrowLeft') yaw.current -= 0.35;
    else if (e.key === 'ArrowRight') yaw.current += 0.35;
    else return;
    e.preventDefault();
  };
  return (
    <div
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      tabIndex={rotatable ? 0 : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      style={{
        width: '100%',
        height: '100%',
        touchAction: rotatable ? 'pan-y' : 'auto',
        cursor: rotatable ? 'grab' : 'default',
      }}
      data-testid="avatar-stage"
    >
      <Canvas
        dpr={[1, 2]}
        shadows={{ type: THREE.PCFShadowMap }}
        camera={{ fov: 26, position: [0, 0.55, 2.6], near: 0.05, far: 20 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <StageScene
          config={config}
          animation={animation}
          animationKey={animationKey}
          yaw={yaw}
          reducedMotion={reducedMotion}
          showPet={showPet}
          onReady={onReady}
        />
      </Canvas>
    </div>
  );
}

export function StudioLights() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const rt = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    // three.js scene state is mutable by design.
    // eslint-disable-next-line react-hooks/immutability
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      rt.dispose();
    };
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={['#fff6e6', '#b9b2a2', 1.1]} />
      <directionalLight
        position={[1.6, 3, 2.4]}
        intensity={2.1}
        color="#fff1dc"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-1}
        shadow-camera-right={1}
        shadow-camera-top={1}
        shadow-camera-bottom={-1}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-2, 1.2, -1]} intensity={0.5} color="#dfe8ff" />
    </>
  );
}

function StageScene({
  config,
  animation,
  animationKey,
  yaw,
  reducedMotion,
  showPet,
  onReady,
}: {
  config: AvatarConfig;
  animation: AvatarAnimation;
  animationKey: number;
  yaw: React.RefObject<number>;
  reducedMotion: boolean;
  showPet: boolean;
  onReady?: () => void;
}) {
  const avatar = useAvatar(config, showPet ? [0.42, 0.14] : null);
  const group = useRef<THREE.Group>(null);
  const { camera, size } = useThree();
  // Framed for a 4:5 box; narrower boxes move the camera back so the avatar and pet still fit.
  const fit = Math.max(1, 0.8 / Math.max(0.1, size.width / Math.max(1, size.height)));

  useEffect(() => {
    if (!avatar) return;
    avatar.play(reducedMotion ? 'idle' : animation, {
      once: animation === 'cheer' || animation === 'wave',
    });
  }, [avatar, animation, animationKey, reducedMotion]);
  useEffect(() => {
    if (avatar) onReady?.();
  }, [avatar, onReady]);

  useEffect(() => {
    const pet = showPet && config.pet !== 'pet-none';
    camera.position.set(pet ? 0.2 : 0, 0.55, (pet ? 3.6 : 3.2) * fit);
    camera.lookAt(pet ? 0.2 : 0, 0.42, 0);
  }, [camera, showPet, config.pet, fit]);

  useFrame((_, dt) => {
    if (!avatar) return;
    avatar.update(reducedMotion ? 0 : Math.min(dt, 0.1));
    const g = group.current;
    if (g) g.rotation.y += (yaw.current - g.rotation.y) * Math.min(1, dt * 10);
  });

  return (
    <>
      <StudioLights />
      <group ref={group}>{avatar && <primitive object={avatar.root} />}</group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[0, 0, 0]}>
        <circleGeometry args={[1.2, 48]} />
        <shadowMaterial opacity={0.16} />
      </mesh>
    </>
  );
}

/**
 * Builds (and rebuilds on change) an avatar instance. The previous avatar stays on screen until
 * its replacement is ready, and the last one is disposed on unmount.
 */
export function useAvatar(
  config: AvatarConfig,
  petOffset: [number, number] | null = [0.42, 0.14],
): AvatarInstance | null {
  const [instance, setInstance] = useState<AvatarInstance | null>(null);
  const current = useRef<AvatarInstance | null>(null);
  const key = JSON.stringify(config) + JSON.stringify(petOffset);
  useEffect(
    () => () => {
      current.current?.dispose();
      current.current = null;
    },
    [],
  );
  useEffect(() => {
    let live = true;
    buildAvatar(config, { petOffset })
      .then((a) => {
        if (!live) return a.dispose();
        current.current?.dispose();
        current.current = a;
        setInstance(a);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return instance;
}
