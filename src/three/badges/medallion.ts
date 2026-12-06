import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EMBLEMS, partTransform } from '../../badges/emblems';
import { MATERIAL_COLOURS } from '../../badges/materials';
import type { BadgeMaterial } from '../../badges/badges';

/**
 * A badge medallion modelled in code (BG3, ADR-0006): a lathed coin with a raised, polished rim
 * and bead, a satin face, and the badge's emblem extruded and bevelled on top. Materials are
 * physically based metals that rely on environment lighting for their reflections.
 *
 * The medallion faces +Z with a radius of 1.
 */

const FACE_Z = 0.05;
const EMBLEM_SCALE = 0.74 / 50; // emblem box half-width (50) → 0.74 world units

function lathe(points: Array<[number, number]>, segments = 96): THREE.LatheGeometry {
  const g = new THREE.LatheGeometry(
    points.map(([r, h]) => new THREE.Vector2(r, h)),
    segments,
  );
  g.rotateX(Math.PI / 2);
  return g;
}

const shapeCache = new Map<string, THREE.Shape[]>();

function emblemShapes(emblemId: string): THREE.Shape[] {
  const hit = shapeCache.get(emblemId);
  if (hit) return hit;
  const emblem = EMBLEMS[emblemId] ?? EMBLEMS.coin!;
  const body = emblem
    .map((p) => {
      const t = partTransform(p);
      return `<path d="${p.d}"${t ? ` transform="${t}"` : ''} fill="#000"/>`;
    })
    .join('');
  const data = new SVGLoader().parse(
    // SVG's y axis points down; flip it so the emblem is upright in 3D.
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="matrix(1 0 0 -1 0 100)">${body}</g></svg>`,
  );
  const shapes = data.paths.flatMap((p) => p.toShapes());
  shapeCache.set(emblemId, shapes);
  return shapes;
}

export interface MedallionParts {
  group: THREE.Group;
  dispose: () => void;
}

export function buildMedallion(emblemId: string, material: BadgeMaterial): MedallionParts {
  const c = MATERIAL_COLOURS[material];
  const polished = new THREE.MeshPhysicalMaterial({
    color: c.metal,
    metalness: 1,
    roughness: c.roughness * 0.7,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
  });
  const satin = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(c.metal).multiplyScalar(0.86),
    metalness: 1,
    roughness: Math.min(0.75, c.roughness + 0.3),
  });
  const emblemMat = new THREE.MeshPhysicalMaterial({
    color: c.emblem,
    metalness: 1,
    roughness: c.roughness * 0.55,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
  });

  // Rim: back, outer edge, raised lip, inner bevel down to the face, plus a fine bead ring.
  const rim = lathe([
    [0.0, -0.1],
    [0.94, -0.1],
    [0.99, -0.085],
    [1.0, -0.05],
    [1.0, 0.07],
    [0.985, 0.105],
    [0.95, 0.12],
    [0.91, 0.115],
    [0.885, 0.09],
    [0.87, FACE_Z],
    [0.87, FACE_Z - 0.01],
  ]);
  const bead = lathe(
    [
      [0.835, FACE_Z],
      [0.83, FACE_Z + 0.016],
      [0.815, FACE_Z + 0.022],
      [0.8, FACE_Z + 0.016],
      [0.795, FACE_Z],
    ],
    96,
  );
  const face = new THREE.CircleGeometry(0.872, 96);
  face.translate(0, 0, FACE_Z);

  const emblem = new THREE.ExtrudeGeometry(emblemShapes(emblemId), {
    depth: 2.4,
    bevelEnabled: true,
    bevelThickness: 1.3,
    bevelSize: 0.9,
    bevelSegments: 3,
    curveSegments: 18,
  });
  emblem.translate(-50, -50, 0);
  emblem.scale(EMBLEM_SCALE, EMBLEM_SCALE, EMBLEM_SCALE);
  emblem.translate(0, 0, FACE_Z - 0.004);

  const group = new THREE.Group();
  group.add(new THREE.Mesh(rim, polished));
  group.add(new THREE.Mesh(bead, polished));
  group.add(new THREE.Mesh(face, satin));
  group.add(new THREE.Mesh(emblem, emblemMat));
  return {
    group,
    dispose: () => {
      for (const g of [rim, bead, face, emblem]) g.dispose();
      for (const m of [polished, satin, emblemMat]) m.dispose();
    },
  };
}

/** Studio lighting for medallions: a neutral environment map plus a warm key light. */
export function medallionLighting(renderer: THREE.WebGLRenderer, scene: THREE.Scene): () => void {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const rt = pmrem.fromScene(room, 0.03);
  room.dispose();
  pmrem.dispose();
  scene.environment = rt.texture;
  scene.environmentIntensity = 1.05;
  const key = new THREE.DirectionalLight('#fff3df', 2.2);
  key.position.set(-2.5, 3, 4);
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.6);
  fill.position.set(3, -1, 2);
  scene.add(key, fill);
  return () => {
    scene.remove(key, fill);
    scene.environment = null;
    rt.dispose();
  };
}
