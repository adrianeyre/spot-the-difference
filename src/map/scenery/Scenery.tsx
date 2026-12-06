/**
 * Draws the journey map's CC0 scenery (PRD JM4, JM12, ADR-0007): every placement from
 * src/world/scenery.ts as THREE.InstancedMesh, partitioned into chunks along z, each with a
 * near (LOD 0) and far (LOD 1) instanced set, plus the water bodies built in code.
 *
 * The map renders on demand, so LOD is only re-evaluated when a frame happens anyway (camera
 * moves, etc.); this component never requests frames itself except once when loading finishes.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  SCENERY_ASSETS,
  WATER_BODIES,
  sceneryPlacements,
  type Pool,
  type River,
  type SceneryAsset,
  type ScenePlacement,
  type ScenerySurface,
} from '../../world/scenery';
import { MAP_BOUNDS } from '../../world/world';

export interface SceneryProps {
  /** Chunks nearer than this (world units, camera to chunk bounds) use LOD 0. */
  lodDistance?: number;
  /** Trees and rocks cast shadows; scenery receives them. */
  shadows?: boolean;
  /** Called once every model has loaded and the instances are in the scene. */
  onReady?: () => void;
}

/** Chunk depth along z. */
export const SCENERY_CHUNK = 48;
/** Hysteresis so chunks don't flicker between LODs at the threshold. */
const LOD_HYSTERESIS = 4;

interface Part {
  geometry: THREE.BufferGeometry;
  /** Node transform inside the GLB (includes meshopt dequantisation). */
  matrix: THREE.Matrix4;
}

interface Chunk {
  near: THREE.Group;
  far: THREE.Group;
  box: THREE.Box3;
  isNear: boolean;
}

interface Built {
  root: THREE.Group;
  /** Picks each chunk's LOD from its distance to the camera; only toggles `.visible`. */
  updateLod: (camera: THREE.Vector3, lodDistance: number) => void;
  dispose: () => void;
}

// --- Materials -----------------------------------------------------------------------------

/** Ember-coloured vertices (red well above blue) glow; everything else is lit normally. */
function addEmberGlow(material: THREE.MeshStandardMaterial, strength: number) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        totalEmissiveRadiance += vColor.rgb * smoothstep( 0.25, 0.6, vColor.r - vColor.b ) * ${strength.toFixed(2)};
      #endif`,
    );
  };
  material.customProgramCacheKey = () => `scenery-ember-${strength}`;
}

function createSurfaceMaterials(): Record<ScenerySurface, THREE.MeshStandardMaterial> {
  const matte = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0,
  });
  const glossy = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.22,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.3,
  });
  const glow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  addEmberGlow(glow, 2.2);
  return { matte, glossy, glow };
}

// --- Loading -------------------------------------------------------------------------------

function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

/** Loads a GLB and keeps only its mesh geometry; its own materials and textures are disposed. */
async function loadParts(loader: GLTFLoader, path: string): Promise<Part[]> {
  const gltf = await loader.loadAsync(assetUrl(path));
  gltf.scene.updateMatrixWorld(true);
  const parts: Part[] = [];
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    parts.push({ geometry: mesh.geometry, matrix: mesh.matrixWorld.clone() });
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const value of Object.values(m)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      m.dispose();
    }
  });
  return parts;
}

// --- Instancing ----------------------------------------------------------------------------

function chunkIndex(z: number): number {
  return Math.max(0, Math.floor((MAP_BOUNDS.maxZ - z) / SCENERY_CHUNK));
}

function buildInstances(
  placements: readonly ScenePlacement[],
  parts: Map<string, { lod0: Part[]; lod1: Part[] }>,
  materials: Record<ScenerySurface, THREE.Material>,
  shadows: boolean,
): Built {
  const assets = new Map<string, SceneryAsset>(SCENERY_ASSETS.map((a) => [a.id, a]));
  // chunk -> asset -> placements
  const byChunk = new Map<number, Map<string, ScenePlacement[]>>();
  for (const p of placements) {
    const c = chunkIndex(p.z);
    let m = byChunk.get(c);
    if (!m) byChunk.set(c, (m = new Map()));
    const list = m.get(p.asset);
    if (list) list.push(p);
    else m.set(p.asset, [p]);
  }

  const root = new THREE.Group();
  root.name = 'scenery';
  const chunks: Chunk[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  const placementMatrix = new THREE.Matrix4();
  const instanceMatrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();

  for (const [c, byAsset] of [...byChunk.entries()].sort((a, b) => a[0] - b[0])) {
    const near = new THREE.Group();
    const far = new THREE.Group();
    near.name = `scenery-chunk-${c}-lod0`;
    far.name = `scenery-chunk-${c}-lod1`;
    const box = new THREE.Box3();
    for (const [id, list] of byAsset) {
      const asset = assets.get(id)!;
      const lods = parts.get(id)!;
      for (const p of list) {
        const r = asset.footprint * p.scale;
        box.expandByPoint(pos.set(p.x - r, p.y, p.z - r));
        box.expandByPoint(pos.set(p.x + r, p.y + 4 * p.scale, p.z + r));
      }
      for (const [lod, group] of [
        ['lod0', near],
        ['lod1', far],
      ] as const) {
        if (lod === 'lod1' && !asset.far) continue;
        for (const part of lods[lod]) {
          const mesh = new THREE.InstancedMesh(
            part.geometry,
            materials[asset.surface],
            list.length,
          );
          mesh.name = `${id}-${lod}`;
          list.forEach((p, i) => {
            q.setFromAxisAngle(up, p.rotationY);
            placementMatrix.compose(pos.set(p.x, p.y, p.z), q, scl.setScalar(p.scale));
            instanceMatrix.multiplyMatrices(placementMatrix, part.matrix);
            mesh.setMatrixAt(i, instanceMatrix);
          });
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
          mesh.castShadow = shadows && asset.castShadow;
          mesh.receiveShadow = shadows;
          group.add(mesh);
          meshes.push(mesh);
        }
      }
    }
    far.visible = false;
    root.add(near, far);
    chunks.push({ near, far, box, isNear: true });
  }

  return {
    root,
    updateLod: (camera, lodDistance) => {
      for (const chunk of chunks) {
        const d = chunk.box.distanceToPoint(camera);
        const near = chunk.isNear
          ? d < lodDistance + LOD_HYSTERESIS
          : d < lodDistance - LOD_HYSTERESIS;
        if (near !== chunk.isNear) {
          chunk.isNear = near;
          chunk.near.visible = near;
          chunk.far.visible = !near;
        }
      }
    },
    dispose: () => {
      for (const m of meshes) m.dispose();
    },
  };
}

// --- Water ---------------------------------------------------------------------------------

const WATER_COLOURS = {
  pond: { deep: '#2f86c2', shallow: '#7fd0e6' },
  river: { deep: '#3592c8', shallow: '#86d4e8' },
  ice: { deep: '#bfe4f4', shallow: '#f2fbff' },
  lava: { deep: '#ffd23a', shallow: '#c2280c' },
} as const;

function riverGeometry(river: River): THREE.BufferGeometry {
  const { deep, shallow } = WATER_COLOURS.river;
  const cDeep = new THREE.Color(deep);
  const cShallow = new THREE.Color(shallow);
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const pts = river.points;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / len;
    const nz = (b.x - a.x) / len;
    for (const [s, c] of [
      [-1, cShallow],
      [0, cDeep],
      [1, cShallow],
    ] as const) {
      positions.push(p.x + nx * s * p.halfWidth, p.y, p.z + nz * s * p.halfWidth);
      colours.push(c.r, c.g, c.b);
    }
    if (i > 0) {
      const o = (i - 1) * 3;
      for (let k = 0; k < 2; k++) {
        const v0 = o + k;
        const v1 = o + k + 1;
        const v2 = o + 3 + k;
        const v3 = o + 3 + k + 1;
        index.push(v0, v1, v2, v1, v3, v2);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.setIndex(index);
  // Wound counter-clockwise seen from above; flat water faces straight up.
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      Array.from({ length: positions.length / 3 }, () => [0, 1, 0]).flat(),
      3,
    ),
  );
  return g;
}

/** A fan of rings from the centre to the outline, coloured deep → shallow. */
function poolGeometry(pool: Pool): THREE.BufferGeometry {
  const { deep, shallow } = WATER_COLOURS[pool.kind];
  const cDeep = new THREE.Color(deep);
  const cShallow = new THREE.Color(shallow);
  const rings = [0.35, 0.7, 1];
  const positions: number[] = [pool.centre.x, pool.y, pool.centre.z];
  const colours: number[] = [cDeep.r, cDeep.g, cDeep.b];
  const c = new THREE.Color();
  const n = pool.outline.length;
  for (const f of rings) {
    c.copy(cDeep).lerp(cShallow, f * f);
    for (const p of pool.outline) {
      positions.push(
        pool.centre.x + (p.x - pool.centre.x) * f,
        pool.y,
        pool.centre.z + (p.z - pool.centre.z) * f,
      );
      colours.push(c.r, c.g, c.b);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < n; i++) index.push(0, 1 + i, 1 + ((i + 1) % n));
  for (let r = 1; r < rings.length; r++) {
    const a = 1 + (r - 1) * n;
    const b = 1 + r * n;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      index.push(a + i, b + i, b + j, a + i, b + j, a + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      Array.from({ length: positions.length / 3 }, () => [0, 1, 0]).flat(),
      3,
    ),
  );
  g.setIndex(index);
  return g;
}

function createWater(shadows: boolean) {
  const group = new THREE.Group();
  group.name = 'scenery-water';
  const base = {
    vertexColors: true,

    polygonOffset: true,
    polygonOffsetFactor: -2,
  };
  const water = new THREE.MeshPhysicalMaterial({
    ...base,
    roughness: 0.06,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.4,
  });
  const ice = new THREE.MeshPhysicalMaterial({
    ...base,
    roughness: 0.14,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.2,
  });
  const lava = new THREE.MeshStandardMaterial({ ...base, roughness: 0.55, metalness: 0 });
  addEmberGlow(lava, 1.6);
  const materials = [water, ice, lava];
  const geometries: THREE.BufferGeometry[] = [];
  for (const body of WATER_BODIES) {
    const geometry = body.kind === 'river' ? riverGeometry(body) : poolGeometry(body);
    const material = body.kind === 'ice' ? ice : body.kind === 'lava' ? lava : water;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `water-${body.id}`;
    mesh.receiveShadow = shadows && body.kind !== 'lava';
    mesh.renderOrder = 1;
    group.add(mesh);
    geometries.push(geometry);
  }
  return {
    group,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

// --- Component -----------------------------------------------------------------------------

export function Scenery({ lodDistance = 90, shadows = true, onReady }: SceneryProps) {
  const invalidate = useThree((s) => s.invalidate);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  const water = useMemo(() => createWater(shadows), [shadows]);
  useEffect(() => () => water.dispose(), [water]);

  const materials = useMemo(() => createSurfaceMaterials(), []);
  useEffect(
    () => () => {
      for (const m of Object.values(materials)) m.dispose();
    },
    [materials],
  );

  // Geometry loads once; instances are rebuilt if the shadow setting changes.
  const [parts, setParts] = useState<Map<string, { lod0: Part[]; lod1: Part[] }> | null>(null);
  useEffect(() => {
    let cancelled = false;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const loaded: Part[] = [];
    const keep = (list: Part[]) => {
      // Anything that finishes after unmount is freed straight away.
      if (cancelled) list.forEach((p) => p.geometry.dispose());
      else loaded.push(...list);
      return list;
    };
    Promise.all(
      SCENERY_ASSETS.map(async (a) => {
        const [lod0, lod1] = await Promise.all([
          loadParts(loader, a.lod0).then(keep),
          loadParts(loader, a.lod1).then(keep),
        ]);
        return [a.id, { lod0, lod1 }] as const;
      }),
    )
      .then((entries) => {
        if (!cancelled) setParts(new Map(entries));
      })
      .catch((err: unknown) => {
        console.error('Scenery failed to load', err);
      });
    return () => {
      cancelled = true;
      loaded.forEach((p) => p.geometry.dispose());
    };
  }, []);

  const built = useMemo(
    () => (parts ? buildInstances(sceneryPlacements(), parts, materials, shadows) : null),
    [parts, materials, shadows],
  );
  useEffect(() => {
    if (!built) return;
    invalidate();
    return () => built.dispose();
  }, [built, invalidate]);

  const readyCalled = useRef(false);
  useEffect(() => {
    if (built && !readyCalled.current) {
      readyCalled.current = true;
      onReadyRef.current?.();
    }
  }, [built]);

  useFrame(({ camera }) => built?.updateLod(camera.position, lodDistance));

  return (
    <group name="scenery-root">
      <primitive object={water.group} />
      {built && <primitive object={built.root} />}
    </group>
  );
}
