import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
import { disposeGreyMaterials, setLocked } from './stopStyle';
import {
  applyKey,
  cameraPosition,
  CAMERA_FOV_DEG,
  clampCamera,
  DEFAULT_DISTANCE,
  lerpCamera,
  pan,
  tilt,
  zoom,
  type CameraState,
} from './camera';
import type { AvatarConfig } from '../avatar/config';
import type { Mode } from '../generator/types';
import { MapAvatar } from './MapAvatar';
import { FrameMonitor, QUALITY_SETTINGS, targetFrameMs, type Quality } from './quality';
import styles from './JourneyMap.module.css';

export type StopState = 'completed' | 'current' | 'locked';

export interface StopInfo {
  level: number;
  state: StopState;
  stars: number;
  name: string;
}

export interface JourneyMapHandle {
  /** Re-centres on a stop (JM7 'Jump to current level'). */
  flyTo(level: number): void;
  /**
   * Pans or zooms one step, as the matching key does: the on-screen controls, so the map never
   * needs dragging or pinching (WCAG 2.5.7).
   */
  nudge(key: MapNudge): void;
}

export type MapNudge = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | '+' | '-';

interface Props {
  stops: readonly StopInfo[];
  /** The mode the stops show (PRD 0002 PX2); only their names and states depend on it. */
  mode?: Mode;
  currentLevel: number;
  quality: Quality;
  mobile: boolean;
  reducedMotion: boolean;
  onSelect: (level: number) => void;
  onQualityDrop: () => void;
  onReady?: () => void;
  handle?: Ref<JourneyMapHandle>;
  /** The player's avatar (AV8); null before a hero is chosen. */
  avatar?: AvatarConfig | null;
  /** The stop the avatar walks from after a completion unlocked `currentLevel`. */
  walkFrom?: number | null;
  onWalkDone?: () => void;
}

const SKY = '#bfe6ff';
const LEVELS = 200;
/** Time spent building landmarks per frame: this at least, a quarter of a slow frame at most. */
const BUILD_BUDGET_MS = 10;
const BUILD_BUDGET_MAX_MS = 100;

function groundAt(x: number, z: number): number {
  return Math.max(0, terrainHeight(x, z)) * 0.85;
}

/**
 * The 3D journey map (JM1–JM12): terrain, path, 200 landmarks and scenery, rendered on demand
 * (no frames while idle). Stops get HTML markers projected over the canvas, so they're real
 * buttons with accessible names and keyboard focus.
 */
export default function JourneyMap(props: Props) {
  const { stops, currentLevel, quality, reducedMotion, onSelect, handle } = props;
  const label = props.mode === 'perspective' ? 'Perspective level' : 'Level';
  const settings = QUALITY_SETTINGS[quality];
  const container = useRef<HTMLDivElement>(null);
  const markerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const markerHeights = useRef<number[]>(Array.from({ length: LEVELS }, () => 4));
  const start = stopPosition(props.walkFrom ?? currentLevel);
  const cam = useRef<CameraState>(
    clampCamera({ x: start.x, z: start.z - 6, distance: DEFAULT_DISTANCE }),
  );
  const api = useRef<{ invalidate: () => void; flyTo: (s: CameraState) => void } | null>(null);
  const [focusLevel, setFocusLevel] = useState(currentLevel);

  const flyToLevel = useCallback((level: number) => {
    const p = stopPosition(level);
    api.current?.flyTo(
      clampCamera({
        x: p.x,
        z: p.z - 6,
        distance: Math.min(cam.current.distance, 60),
        tilt: cam.current.tilt,
      }),
    );
  }, []);

  const nudge = useCallback((key: MapNudge) => {
    const next = applyKey(cam.current, key);
    if (!next) return;
    cam.current = next;
    api.current?.invalidate();
  }, []);

  useImperativeHandle(handle, () => ({ flyTo: flyToLevel, nudge }), [flyToLevel, nudge]);

  const onContainerKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== container.current) return;
    const next = applyKey(cam.current, e.key);
    if (!next) return;
    e.preventDefault();
    cam.current = next;
    api.current?.invalidate();
  };

  const onMarkerKey = (e: React.KeyboardEvent<HTMLButtonElement>, level: number) => {
    const moves: Record<string, number> = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: 10,
      PageDown: -10,
    };
    let target: number | null = null;
    if (e.key in moves) target = level + moves[e.key]!;
    if (e.key === 'Home') target = 1;
    if (e.key === 'End') target = LEVELS;
    if (target === null) return;
    e.preventDefault();
    e.stopPropagation();
    target = Math.max(1, Math.min(LEVELS, target));
    setFocusLevel(target);
    markerRefs.current[target - 1]?.focus({ preventScroll: true });
    flyToLevel(target);
  };

  return (
    <div
      ref={container}
      className={styles.map}
      tabIndex={0}
      role="application"
      aria-roledescription="map"
      aria-label="Journey map. Drag to pan, drag with the right mouse button to tilt, scroll to zoom. With the keyboard: arrow keys pan, plus and minus zoom, Page Up and Page Down tilt. Tab to reach the stops; arrow keys move between stops."
      onKeyDown={onContainerKey}
      data-testid="journey-map"
    >
      <Canvas
        frameloop="demand"
        shadows={settings.shadows ? { type: THREE.PCFShadowMap } : false}
        dpr={settings.dpr}
        gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
        camera={{ fov: CAMERA_FOV_DEG, near: 0.5, far: 700, position: cameraPosition(cam.current) }}
        onCreated={({ gl }) => {
          gl.setClearColor(SKY);
          (window as unknown as { __mapRenderer?: THREE.WebGLRenderer }).__mapRenderer = gl;
        }}
        aria-hidden="true"
      >
        <MapScene
          {...props}
          cam={cam}
          api={api}
          markerRefs={markerRefs}
          markerHeights={markerHeights}
        />
      </Canvas>
      <div className={styles.markers}>
        {stops.map((s) => (
          <button
            key={s.level}
            ref={(el) => {
              markerRefs.current[s.level - 1] = el;
            }}
            type="button"
            className={[styles.marker, styles[s.state]].join(' ')}
            data-level={s.level}
            data-state={s.state}
            tabIndex={s.level === focusLevel ? 0 : -1}
            aria-label={
              s.state === 'locked'
                ? `${label} ${s.level}, ${s.name}. Locked.`
                : s.state === 'current'
                  ? `${label} ${s.level}, ${s.name}. Current level.`
                  : `${label} ${s.level}, ${s.name}. Completed, ${s.stars} of 3 stars.`
            }
            onClick={() => onSelect(s.level)}
            onKeyDown={(e) => onMarkerKey(e, s.level)}
            onFocus={(e) => {
              setFocusLevel(s.level);
              // A stop reached by Tab while out of view is brought into view (WCAG 2.4.11).
              if (e.currentTarget.dataset.offscreen === 'true') flyToLevel(s.level);
            }}
            data-offscreen="true"
          >
            <span className={styles.num} aria-hidden="true">
              {s.level}
            </span>
            {s.state === 'completed' && (
              <span className={styles.stars} aria-hidden="true">
                {'★'.repeat(s.stars)}
                <span className={styles.starsOff}>{'★'.repeat(3 - s.stars)}</span>
              </span>
            )}
            {s.state === 'locked' && (
              <svg
                className={styles.lock}
                width="12"
                height="14"
                viewBox="0 0 12 14"
                aria-hidden="true"
              >
                <rect x="1" y="6" width="10" height="8" rx="2" fill="currentColor" />
                <path
                  d="M3.5 6V4.5a2.5 2.5 0 0 1 5 0V6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  fill="none"
                />
              </svg>
            )}
            {s.state === 'current' && !reducedMotion && (
              <span className={styles.pulse} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

function MapScene({
  stops,
  quality,
  mobile,
  reducedMotion,
  onSelect,
  onQualityDrop,
  onReady,
  currentLevel,
  avatar,
  walkFrom,
  onWalkDone,
  cam,
  api,
  markerRefs,
  markerHeights,
}: Props & {
  cam: React.RefObject<CameraState>;
  api: React.RefObject<{ invalidate: () => void; flyTo: (s: CameraState) => void } | null>;
  markerRefs: React.RefObject<Array<HTMLButtonElement | null>>;
  markerHeights: React.RefObject<number[]>;
}) {
  const { camera, gl, scene, invalidate, size } = useThree();
  const settings = QUALITY_SETTINGS[quality];
  const sun = useRef<THREE.DirectionalLight>(null);
  // While the avatar walks to a newly unlocked stop, it stays unlit until the avatar arrives (AV8).
  const walking = !!avatar && walkFrom != null && !reducedMotion;
  const [arrived, setArrived] = useState(!walking);

  // --- camera application, fly-to and controls ------------------------------------------
  const applyCamera = useCallback(() => {
    const s = cam.current;
    const gy = groundAt(s.x, s.z);
    const [x, y, z] = cameraPosition(s, gy);
    camera.position.set(x, y, z);
    camera.lookAt(s.x, gy, s.z);
    camera.updateMatrixWorld();
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = s.distance * 1.6;
      fog.far = s.distance * 4.2 + 60;
    }
    if (sun.current) {
      sun.current.position.set(s.x + 30, gy + 60, s.z + 22);
      sun.current.target.position.set(s.x, gy, s.z);
      sun.current.target.updateMatrixWorld();
      const half = Math.max(30, s.distance * 1.1);
      const sc = sun.current.shadow.camera;
      sc.left = -half;
      sc.right = half;
      sc.top = half;
      sc.bottom = -half;
      sc.updateProjectionMatrix();
    }
  }, [cam, camera, scene]);

  const anim = useRef<number | null>(null);
  useEffect(() => {
    api.current = {
      invalidate: () => invalidate(),
      flyTo: (target) => {
        if (anim.current) cancelAnimationFrame(anim.current);
        if (reducedMotion) {
          cam.current = target;
          invalidate();
          return;
        }
        const from = { ...cam.current };
        const t0 = performance.now();
        const step = () => {
          const t = Math.min(1, (performance.now() - t0) / 700);
          cam.current = lerpCamera(from, target, t);
          invalidate();
          anim.current = t < 1 ? requestAnimationFrame(step) : null;
        };
        anim.current = requestAnimationFrame(step);
      },
    };
    return () => {
      if (anim.current) cancelAnimationFrame(anim.current);
      api.current = null;
    };
  }, [api, cam, invalidate, reducedMotion]);

  useEffect(() => {
    const el = gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const ndc = new THREE.Vector2();
    const ground = (cx: number, cy: number): THREE.Vector3 | null => {
      const r = el.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      plane.constant = -groundAt(cam.current.x, cam.current.z);
      return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
    };
    let pinch: { dist: number; mid: { x: number; y: number } } | null = null;
    // Dragging with the right mouse button tilts instead of panning.
    let tilting = false;
    const mid = () => {
      const [a, b] = [...pointers.values()];
      return {
        x: (a!.x + b!.x) / 2,
        y: (a!.y + b!.y) / 2,
        dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
      };
    };
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      tilting = pointers.size === 1 && e.pointerType === 'mouse' && e.button === 2;
      if (pointers.size === 2) {
        const m = mid();
        pinch = { dist: m.dist, mid: { x: m.x, y: m.y } };
      }
    };
    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      if (pointers.size === 1 && tilting) {
        cam.current = tilt(cam.current, (e.clientY - prev.y) * 0.25);
      } else if (pointers.size === 1) {
        const a = ground(prev.x, prev.y);
        const b = ground(e.clientX, e.clientY);
        if (a && b) cam.current = pan(cam.current, a.x - b.x, a.z - b.z);
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinch) {
        const m = mid();
        const at = ground(m.x, m.y);
        cam.current = zoom(
          cam.current,
          pinch.dist / Math.max(1, m.dist),
          at ? { x: at.x, z: at.z } : undefined,
        );
        const a = ground(pinch.mid.x, pinch.mid.y);
        const b = ground(m.x, m.y);
        if (a && b) cam.current = pan(cam.current, a.x - b.x, a.z - b.z);
        pinch = { dist: m.dist, mid: { x: m.x, y: m.y } };
      }
      invalidate();
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) tilting = false;
    };
    const menu = (e: MouseEvent) => e.preventDefault();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const at = ground(e.clientX, e.clientY);
      cam.current = zoom(
        cam.current,
        Math.exp(e.deltaY * 0.0015),
        at ? { x: at.x, z: at.z } : undefined,
      );
      invalidate();
    };
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('contextmenu', menu);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, camera, cam, invalidate]);

  // --- frame: camera, markers, quality monitor -----------------------------------------
  const monitor = useMemo(() => new FrameMonitor(targetFrameMs(mobile)), [mobile]);
  const projected = useMemo(() => new THREE.Vector3(), []);
  const stopGround = useMemo(
    () =>
      Array.from({ length: LEVELS }, (_, i) => {
        const p = stopPosition(i + 1);
        return terrainHeight(p.x, p.z);
      }),
    [],
  );
  useFrame(() => {
    applyCamera();
    const refs = markerRefs.current;
    const heights = markerHeights.current;
    const far = cam.current.distance > 75;
    for (let i = 0; i < LEVELS; i++) {
      const el = refs[i];
      if (!el) continue;
      const p = stopPosition(i + 1);
      projected.set(p.x, stopGround[i]! + (heights[i] ?? 4) + 0.6, p.z).project(camera);
      const visible = projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
      const show = visible && (!far || stops[i]?.state !== 'locked' || i + 1 === currentLevel);
      // Out-of-view stops fade out but stay in the Tab order, so keyboard users can always
      // reach the roving stop (WCAG 2.4.3); focusing one flies the camera to it.
      if (!show && document.activeElement !== el) {
        if (el.dataset.offscreen !== 'true') el.dataset.offscreen = 'true';
        continue;
      }
      const sx = ((projected.x + 1) / 2) * size.width;
      const sy = ((1 - projected.y) / 2) * size.height;
      if (el.dataset.offscreen !== 'false') el.dataset.offscreen = 'false';
      const t = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      if (el.style.transform !== t) el.style.transform = t;
    }
    if (monitor.frame(performance.now())) onQualityDrop();
  });

  // --- static world --------------------------------------------------------------------
  const terrain = useMemo(() => buildTerrainGeometry(settings.terrainStep), [settings.terrainStep]);
  const path = useMemo(() => buildPathGeometry(), []);
  const terrainMat = useMemo(
    () =>
      track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })),
    [],
  );
  const pathMat = useMemo(
    () =>
      track(
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 1,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      ),
    [],
  );
  useEffect(() => () => release(terrain), [terrain]);
  useEffect(
    () => () => {
      release(path);
      release(terrainMat);
      release(pathMat);
    },
    [path, terrainMat, pathMat],
  );

  // Environment lighting (JM5).
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const rt = pmrem.fromScene(env, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.55;
    scene.fog = new THREE.Fog(SKY, 80, 220);
    env.dispose();
    pmrem.dispose();
    invalidate();
    return () => {
      scene.environment = null;
      scene.fog = null;
      rt.dispose();
    };
  }, [gl, scene, invalidate]);

  // --- landmarks, built nearest-first a few per frame so the map is interactive at once ---
  // They are built once per map visit, nearest the first current stop. Landmarks are shared by
  // both modes, so a mode switch, which moves the current stop, never rebuilds them (PRD 0002
  // PX2, JM12).
  const landmarkRoot = useRef<THREE.Group>(null);
  const built = useRef(new Map<number, THREE.Group>());
  const [readyCount, setReadyCount] = useState(0);
  const [buildFrom] = useState(currentLevel);
  useEffect(() => {
    const root = landmarkRoot.current;
    if (!root) return;
    const order = Array.from({ length: LEVELS }, (_, i) => i + 1).sort(
      (a, b) => Math.abs(a - buildFrom) - Math.abs(b - buildFrom),
    );
    let i = 0;
    let handle = 0;
    let cancelled = false;
    let lastPump = 0;
    const pump = () => {
      const t0 = performance.now();
      // A slice takes a fixed share of each frame, so a slow GPU (long frames) builds more per
      // frame rather than spreading the same work over many more seconds.
      const frameMs = lastPump ? t0 - lastPump : 0;
      const budget = Math.min(BUILD_BUDGET_MAX_MS, Math.max(BUILD_BUDGET_MS, frameMs * 0.25));
      lastPump = t0;
      while (i < order.length && performance.now() - t0 < budget) {
        const level = order[i++]!;
        const group = buildLandmark(landmarkParams(level));
        const p = stopPosition(level);
        group.position.set(p.x, terrainHeight(p.x, p.z), p.z);
        group.userData.level = level;
        const box = new THREE.Box3().setFromObject(group);
        markerHeights.current[level - 1] = Math.max(2, box.max.y - group.position.y);
        root.add(group);
        built.current.set(level, group);
        // Counted for the tests that check a mode switch builds nothing (JM12).
        const w = window as unknown as { __mapLandmarksBuilt?: number };
        w.__mapLandmarksBuilt = (w.__mapLandmarksBuilt ?? 0) + 1;
      }
      setReadyCount(i);
      invalidate();
      if (i < order.length && !cancelled) handle = requestAnimationFrame(pump);
    };
    handle = requestAnimationFrame(pump);
    const map = built.current;
    return () => {
      cancelled = true;
      cancelAnimationFrame(handle);
      for (const g of map.values()) {
        root.remove(g);
        disposeLandmark(g);
      }
      map.clear();
      disposeGreyMaterials();
      disposeLandmarkMaterials();
    };
  }, [buildFrom, invalidate, markerHeights]);

  // Stop states: locked stops are desaturated (JM8).
  useEffect(() => {
    for (const [level, g] of built.current)
      setLocked(g, stops[level - 1]?.state === 'locked' || (!arrived && level === currentLevel));
    invalidate();
  }, [stops, readyCount, invalidate, arrived, currentLevel]);

  const [sceneryReady, setSceneryReady] = useState(false);
  const reported = useRef(false);
  useEffect(() => {
    if (!reported.current && sceneryReady && readyCount >= LEVELS) {
      reported.current = true;
      onReady?.();
      document.body.dataset.mapReady = 'true';
    }
  }, [sceneryReady, readyCount, onReady]);
  useEffect(
    () => () => {
      delete document.body.dataset.mapReady;
    },
    [],
  );

  // Live quality changes without remounting (JM12).
  useEffect(() => {
    gl.shadowMap.enabled = settings.shadows;
    if (sun.current) {
      sun.current.castShadow = settings.shadows;
      sun.current.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
      sun.current.shadow.map?.dispose();
      sun.current.shadow.map = null;
    }
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) m.needsUpdate = true;
    });
    invalidate();
  }, [settings, gl, scene, invalidate]);

  const litLevel = arrived ? currentLevel : (walkFrom ?? currentLevel);
  const current = stopPosition(litLevel);
  const currentY = terrainHeight(current.x, current.z);
  const ring = useRef<THREE.Mesh>(null);
  const pop = useRef(arrived ? 1 : 0);
  useFrame((_, dt) => {
    const r = ring.current;
    if (!r) return;
    if (pop.current < 1) {
      pop.current = Math.min(1, pop.current + dt * 2.2);
      const t = pop.current;
      r.scale.setScalar(0.3 + 0.7 * (1 + Math.sin(t * Math.PI) * 0.25) * t);
      invalidate();
    } else if (r.scale.x !== 1) r.scale.setScalar(1);
  });
  const ringGeo = useMemo(() => track(new THREE.TorusGeometry(2.9, 0.16, 12, 64)), []);
  const ringMat = useMemo(
    () =>
      track(
        new THREE.MeshStandardMaterial({
          color: '#ffd43b',
          emissive: '#ffb300',
          emissiveIntensity: 1.4,
        }),
      ),
    [],
  );
  useEffect(
    () => () => {
      release(ringGeo);
      release(ringMat);
    },
    [ringGeo, ringMat],
  );

  return (
    <>
      <hemisphereLight args={['#fff4d6', '#6a8f4e', 0.9]} />
      <directionalLight
        ref={sun}
        color="#fff1cf"
        intensity={2.4}
        castShadow={settings.shadows}
        shadow-mapSize-width={settings.shadowMapSize}
        shadow-mapSize-height={settings.shadowMapSize}
        shadow-bias={-0.0004}
        shadow-radius={4}
        shadow-normalBias={0.04}
        shadow-camera-near={1}
        shadow-camera-far={220}
      />
      <mesh geometry={terrain} material={terrainMat} receiveShadow />
      <mesh geometry={path} material={pathMat} receiveShadow />
      <group
        ref={landmarkRoot}
        onClick={(e) => {
          if (e.delta > 6) return; // a drag, not a tap
          let o: THREE.Object3D | null = e.object;
          while (o && o.userData.level === undefined) o = o.parent;
          if (o) {
            e.stopPropagation();
            onSelect(o.userData.level as number);
          }
        }}
      />
      <mesh
        ref={ring}
        geometry={ringGeo}
        material={ringMat}
        position={[current.x, currentY + 0.12, current.z]}
        rotation-x={-Math.PI / 2}
      />
      {avatar && (
        <MapAvatar
          config={avatar}
          level={currentLevel}
          walkFrom={walkFrom ?? null}
          reducedMotion={reducedMotion}
          cam={cam}
          onArrive={() => {
            if (!arrived) {
              pop.current = 0;
              setArrived(true);
            }
            onWalkDone?.();
          }}
        />
      )}
      <Scenery
        lodDistance={settings.lodDistance}
        shadows={settings.shadows}
        onReady={() => setSceneryReady(true)}
      />
    </>
  );
}
