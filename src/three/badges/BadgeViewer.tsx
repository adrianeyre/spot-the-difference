import { useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BADGES_BY_ID } from '../../badges/badges';
import { buildMedallion, medallionLighting } from './medallion';

/**
 * The badge detail view's interactive medallion (BG8): the only live WebGL context for badges,
 * created when the detail view opens and disposed when it closes (ADR-0006). Drag, or use the
 * arrow keys, to turn and tilt it.
 */
export default function BadgeViewer({
  id,
  reducedMotion,
  label,
}: {
  id: string;
  reducedMotion: boolean;
  label: string;
}) {
  const target = useRef({ x: 0.12, y: -0.35 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const invalidateRef = useRef<() => void>(() => {});

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const t = target.current;
    t.y += (e.clientX - drag.current.x) * 0.012;
    t.x = Math.max(-0.9, Math.min(0.9, t.x + (e.clientY - drag.current.y) * 0.01));
    drag.current = { x: e.clientX, y: e.clientY };
    invalidateRef.current();
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = target.current;
    const step = 0.3;
    if (e.key === 'ArrowLeft') t.y -= step;
    else if (e.key === 'ArrowRight') t.y += step;
    else if (e.key === 'ArrowUp') t.x = Math.max(-0.9, t.x - step);
    else if (e.key === 'ArrowDown') t.x = Math.min(0.9, t.x + step);
    else return;
    e.preventDefault();
    invalidateRef.current();
  };

  return (
    <div
      role="img"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{ width: '100%', height: '100%', touchAction: 'none', cursor: 'grab' }}
      data-testid="badge-viewer"
    >
      <Canvas
        frameloop={reducedMotion ? 'demand' : 'always'}
        dpr={[1, 2]}
        camera={{ fov: 22, position: [0, 0, 6.4], near: 0.1, far: 50 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        onCreated={({ gl }) => {
          gl.setClearColor(0x000000, 0);
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <Medallion
          id={id}
          target={target}
          reducedMotion={reducedMotion}
          dragging={drag}
          invalidateRef={invalidateRef}
        />
      </Canvas>
    </div>
  );
}

function Medallion({
  id,
  target,
  reducedMotion,
  dragging,
  invalidateRef,
}: {
  id: string;
  target: React.RefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
  dragging: React.RefObject<{ x: number; y: number } | null>;
  invalidateRef: React.RefObject<() => void>;
}) {
  const { gl, scene, invalidate } = useThree();
  const def = BADGES_BY_ID.get(id)!;
  const parts = useMemo(() => buildMedallion(def.emblem, def.material), [def]);
  useEffect(() => () => parts.dispose(), [parts]);
  useEffect(() => medallionLighting(gl, scene), [gl, scene]);
  useEffect(() => {
    invalidateRef.current = invalidate;
  }, [invalidate, invalidateRef]);

  /* eslint-disable react-hooks/immutability -- per-frame three.js object and ref updates */
  useFrame((state, dt) => {
    const g = parts.group;
    const t = target.current;
    // A slow idle sway when untouched; none under reduced motion.
    if (!reducedMotion && !dragging.current) t.y += dt * 0.25;
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 10);
    g.rotation.x += (t.x - g.rotation.x) * k;
    g.rotation.y += (t.y - g.rotation.y) * k;
    if (reducedMotion && Math.abs(t.y - g.rotation.y) > 1e-3) state.invalidate();
  });
  /* eslint-enable react-hooks/immutability */
  return <primitive object={parts.group} />;
}
