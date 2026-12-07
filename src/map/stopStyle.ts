import * as THREE from 'three';

/** Greyscale, dimmed copies of landmark materials for locked stops (JM8). Cached per material. */
const greyCache = new Map<string, THREE.Material>();

function greyOf(m: THREE.Material): THREE.Material {
  const hit = greyCache.get(m.uuid);
  if (hit) return hit;
  const g = m.clone();
  const anyG = g as THREE.MeshStandardMaterial;
  if (anyG.color) {
    const l = anyG.color.r * 0.2126 + anyG.color.g * 0.7152 + anyG.color.b * 0.0722;
    anyG.color.setRGB(l, l, l).lerp(new THREE.Color('#8a8f99'), 0.35).multiplyScalar(0.8);
  }
  if (anyG.emissive) anyG.emissive.setRGB(0, 0, 0);
  if ('emissiveIntensity' in anyG) anyG.emissiveIntensity = 0;
  if (anyG.map) anyG.map = null;
  greyCache.set(m.uuid, g);
  return g;
}

/** Swaps every mesh in a landmark to (or back from) the locked look. */
export function setLocked(group: THREE.Object3D, locked: boolean): void {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const ud = mesh.userData as { original?: THREE.Material | THREE.Material[] };
    if (locked) {
      if (!ud.original) ud.original = mesh.material;
      mesh.material = Array.isArray(ud.original) ? ud.original.map(greyOf) : greyOf(ud.original);
    } else if (ud.original) {
      mesh.material = ud.original;
      delete ud.original;
    }
  });
}

export function disposeGreyMaterials(): void {
  for (const m of greyCache.values()) m.dispose();
  greyCache.clear();
}
