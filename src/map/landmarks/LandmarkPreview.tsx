/**
 * Developer-only page (`#/dev/landmark/<level>`): renders one landmark on a small patch of its
 * region's ground, from the journey map's camera angle, for Playwright screenshot tests (ADR-0007).
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LEVEL_COUNT } from '../../generator/constants';
import { landmarkParams } from '../../world/landmarks';
import { regionForLevel } from '../../world/world';
import { CAMERA_FOV_DEG, CAMERA_TILT_DEG } from '../camera';
import { WorldLighting } from '../lighting';
import { buildLandmark, disposeLandmark } from './buildLandmark';

const FOCUS: [number, number, number] = [0, 2.1, 0];
const DISTANCE = 11.5;

function Landmark({ level }: { level: number }) {
  const group = useMemo(() => buildLandmark(landmarkParams(level)), [level]);
  useEffect(() => () => disposeLandmark(group), [group]);
  return <primitive object={group} />;
}

function Ground({ colour, alt }: { colour: string; alt: string }) {
  const geometry = useMemo(() => {
    const pts = [
      [0, 0],
      [3.9, 0],
      [4.2, -0.12],
      [4.3, -0.4],
      [0, -0.4],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 64);
  }, []);
  const rim = useMemo(() => new THREE.RingGeometry(3.6, 3.9, 64).rotateX(-Math.PI / 2), []);
  useEffect(
    () => () => {
      geometry.dispose();
      rim.dispose();
    },
    [geometry, rim],
  );
  return (
    <group>
      <mesh geometry={geometry} receiveShadow position={[0, -0.001, 0]}>
        <meshStandardMaterial color={colour} roughness={0.95} />
      </mesh>
      <mesh geometry={rim} receiveShadow position={[0, 0.002, 0]}>
        <meshStandardMaterial color={alt} roughness={0.95} />
      </mesh>
    </group>
  );
}

/** Points the camera at the landmark from the map's fixed tilt (JM6). */
function CameraRig() {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const t = (CAMERA_TILT_DEG * Math.PI) / 180;
    camera.position.set(
      FOCUS[0],
      FOCUS[1] + DISTANCE * Math.sin(t),
      FOCUS[2] + DISTANCE * Math.cos(t),
    );
    camera.lookAt(...FOCUS);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, invalidate]);
  return null;
}

/** Flags the page as ready once a frame has actually been drawn (screenshot tests wait for it). */
function ReadySignal() {
  const done = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(() => {
      document.body.dataset.landmarkReady = 'true';
    });
  });
  useEffect(() => {
    // Ask for a frame after mount so the signal fires even if the first frame came earlier.
    invalidate();
    return () => {
      delete document.body.dataset.landmarkReady;
    };
  }, [invalidate]);
  return null;
}

export default function LandmarkPreview({ level }: { level: number }) {
  if (!Number.isInteger(level) || level < 1 || level > LEVEL_COUNT) {
    return <p style={{ padding: 16 }}>No landmark for level {level}.</p>;
  }
  return <Preview level={level} />;
}

function Preview({ level }: { level: number }) {
  const params = landmarkParams(level);
  const region = regionForLevel(level);
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#cfe6f2' }}>
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        frameloop="demand"
        camera={{ fov: CAMERA_FOV_DEG, near: 0.5, far: 80, position: [0, 13, 10] }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
      >
        <color attach="background" args={['#cfe6f2']} />
        <CameraRig />
        <WorldLighting target={[0, 0, 0]} shadowCameraSize={6} shadowMapSize={2048} />
        <Ground colour={region.ground} alt={region.groundAlt} />
        <Landmark key={level} level={level} />
        <ReadySignal key={`ready-${level}`} />
      </Canvas>
      <div
        style={{
          position: 'absolute',
          left: 16,
          right: 16,
          bottom: 16,
          display: 'flex',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.9)',
            color: '#1f2a33',
            borderRadius: 12,
            padding: '8px 16px',
            fontFamily: 'var(--font-display)',
            textAlign: 'center',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.12)',
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 600 }}>{params.name}</div>
          <div style={{ fontSize: 14, opacity: 0.75 }}>
            Level {level} · {region.name} · {params.archetype}
          </div>
        </div>
      </div>
    </div>
  );
}
