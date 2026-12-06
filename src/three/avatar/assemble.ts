import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OPTIONS_BY_ID } from '../../avatar/catalogue';
import { colourOf, outfitColours, type AvatarConfig } from '../../avatar/config';

/**
 * Runtime avatar assembly (ADR-0008, AV1, AV10): clones the rig (skeleton + clips), then sockets
 * each chosen part's per-bone meshes onto the matching bones. Colour options are material tints
 * on shared slots, so changing a colour never loads anything. Parts load lazily, once per session.
 */

export type AvatarAnimation = 'idle' | 'walk' | 'cheer' | 'wave';

const ASSET_BASE = `${import.meta.env.BASE_URL}assets/avatar/`;
let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();

function load(path: string): Promise<GLTF> {
  let hit = cache.get(path);
  if (!hit) {
    loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    hit = loader.loadAsync(`${ASSET_BASE}${path}`);
    cache.set(path, hit);
    hit.catch(() => cache.delete(path));
  }
  return hit;
}

/** Starts fetching a configuration's parts without building anything. */
export function preloadAvatar(config: AvatarConfig): void {
  void load('rig.glb');
  for (const p of partsFor(config)) void load(`parts/${p}.glb`).catch(() => {});
}

/** Headwear that should trim the hair beneath it, as a model-space height (hair above is hidden). */
const HAT_HAIR_LINE: Record<string, number> = {
  'hat-cap': 0.63,
  'hat-beanie': 0.62,
  'hat-bucket': 0.62,
  'hat-flatcap': 0.64,
  'hat-beret': 0.65,
  'hat-fedora': 0.63,
  'hat-bowler': 0.63,
  'hat-straw': 0.62,
  'hat-bandana': 0.62,
  'hat-wizard': 0.62,
  'hat-tricorn': 0.62,
  'hat-pith': 0.6,
  'hat-hood': 0.58,
  'hat-tophat': 0.63,
  'hat-horned': 0.6,
  'hat-feathered': 0.63,
  'hat-goldcrown': 0.66,
  'hat-platinumcrown': 0.66,
};
/** Headwear that hides hair and facial hair altogether. */
const HAT_HIDES_HEAD = new Set(['hat-knight']);

function partsFor(config: AvatarConfig): string[] {
  const ids = [
    config.theme,
    config.expression,
    config.hairStyle,
    config.facialHair,
    config.headwear,
    config.accessory,
  ];
  const parts = ['head'];
  for (const id of ids) {
    const p = OPTIONS_BY_ID.get(id)?.part;
    if (!p) continue;
    if (
      HAT_HIDES_HEAD.has(config.headwear) &&
      (id === config.hairStyle || id === config.facialHair)
    )
      continue;
    parts.push(p);
  }
  return parts;
}

const FIXED: Record<
  string,
  { color: string; metalness?: number; roughness?: number; emissive?: string; opacity?: number }
> = {
  white: { color: '#f2efe8' },
  dark: { color: '#2e2c30' },
  shoes: { color: '#3b2f28' },
  leather: { color: '#6e4b30', roughness: 0.75 },
  wood: { color: '#8a5a35' },
  metal: { color: '#b4bbc3', metalness: 0.65, roughness: 0.38 },
  silver: { color: '#d7dbe0', metalness: 0.8, roughness: 0.3 },
  gold: { color: '#d8ad3c', metalness: 0.75, roughness: 0.32 },
  platinum: { color: '#e6ebf0', metalness: 0.85, roughness: 0.22 },
  gem: { color: '#3fa0c9', roughness: 0.2, emissive: '#0c3346' },
  mouth: { color: '#6b2f2c' },
  glass: { color: '#cfe6f2', opacity: 0.28, roughness: 0.05 },
  halo: { color: '#ffe39a', emissive: '#ffcf5a', metalness: 0.4 },
  orb: { color: '#a9d8f0', emissive: '#3c7aa8', opacity: 0.85, roughness: 0.1 },
};

export interface AvatarInstance {
  /** Add this to a scene. Contains the skeleton and the pet (if any). */
  readonly root: THREE.Group;
  /** The character only (for framing / rotation). */
  readonly figure: THREE.Group;
  readonly pet: THREE.Group | null;
  play(name: AvatarAnimation, opts?: { once?: boolean; fade?: number }): void;
  update(dt: number): void;
  dispose(): void;
}

interface Options {
  /** Where the pet sits relative to the avatar (x, z); null hides the pet. */
  petOffset?: [number, number] | null;
}

/** Builds a fully assembled, animated avatar for a configuration. */
export async function buildAvatar(
  config: AvatarConfig,
  opts: Options = {},
): Promise<AvatarInstance> {
  const petPart = OPTIONS_BY_ID.get(config.pet)?.part;
  const [rig, parts, pet] = await Promise.all([
    load('rig.glb'),
    Promise.all(partsFor(config).map((p) => load(`parts/${p}.glb`))),
    petPart && opts.petOffset !== null ? load(`parts/${petPart}.glb`) : Promise.resolve(null),
  ]);

  const figure = new THREE.Group();
  figure.name = 'avatar';
  const skeleton = rig.scene.clone(true);
  figure.add(skeleton);
  const bones = new Map<string, THREE.Object3D>();
  skeleton.traverse((o) => bones.set(o.name, o));

  const outfit = outfitColours(config);
  const hair = colourOf(config.hairColour, '#6a3f26');
  const skin = colourOf(config.skinTone, '#dda57e');
  const tints: Record<string, string> = {
    skin,
    hair,
    stubble: new THREE.Color(hair).lerp(new THREE.Color(skin), 0.55).getStyle(),
    iris: colourOf(config.eyeColour, '#5a3a22'),
    primary: outfit.primary,
    secondary: outfit.secondary,
    accent: outfit.accent,
  };
  const hairLine = HAT_HAIR_LINE[config.headwear];
  const headY = bones.get('head')!.getWorldPosition(new THREE.Vector3()).y;
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const material = (slot: string, clipHair: boolean) => {
    const key = clipHair ? `${slot}:clip` : slot;
    let m = materials.get(key);
    if (m) return m;
    const fixed = FIXED[slot];
    const color = slot.startsWith('#') ? slot : (tints[slot] ?? fixed?.color ?? '#888888');
    m = new THREE.MeshStandardMaterial({
      color,
      vertexColors: true,
      roughness: fixed?.roughness ?? 0.82,
      metalness: fixed?.metalness ?? 0,
      emissive: fixed?.emissive ?? '#000000',
      transparent: fixed?.opacity !== undefined,
      opacity: fixed?.opacity ?? 1,
      depthWrite: fixed?.opacity === undefined,
    });
    if (clipHair && hairLine !== undefined) clipAbove(m, hairLine - headY);
    materials.set(key, m);
    return m;
  };

  const hairPart = OPTIONS_BY_ID.get(config.hairStyle)?.part;
  for (const [i, gltf] of parts.entries()) {
    const partId = partsFor(config)[i];
    const isHair = partId === hairPart;
    gltf.scene.updateMatrixWorld(true);
    for (const node of gltf.scene.children) {
      const bone = bones.get(node.name);
      if (!bone) continue;
      node.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh) return;
        const src = o as THREE.Mesh;
        const slot = (src.material as THREE.Material).name;
        const mesh = new THREE.Mesh(src.geometry, material(slot, isHair));
        // Which option part and tint slot it came from (used to frame option thumbnails).
        mesh.userData = { part: partId, slot };
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Includes the meshopt dequantisation transform stored on the node.
        mesh.applyMatrix4(src.matrixWorld);
        bone.add(mesh);
      });
    }
  }

  // Body shape: overall height and width; the head keeps its own proportion.
  const shape = OPTIONS_BY_ID.get(config.bodyShape)?.shape ?? { height: 1, width: 1, head: 1 };
  skeleton.scale.set(shape.width, shape.height, shape.width);
  bones
    .get('head')!
    .scale.set(shape.head / shape.width, shape.head / shape.height, shape.head / shape.width);

  const root = new THREE.Group();
  root.add(figure);
  let petGroup: THREE.Group | null = null;
  if (pet) {
    petGroup = new THREE.Group();
    petGroup.name = 'pet';
    pet.scene.updateMatrixWorld(true);
    pet.scene.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const src = o as THREE.Mesh;
      const slot = (src.material as THREE.Material).name;
      const mesh = new THREE.Mesh(src.geometry, material(slot, false));
      mesh.userData = { part: petPart, slot };
      mesh.castShadow = true;
      mesh.applyMatrix4(src.matrixWorld);
      petGroup!.add(mesh);
    });
    const [px, pz] = opts.petOffset ?? [0.42, 0.12];
    petGroup.position.set(px, 0, pz);
    petGroup.rotation.y = -0.35;
    root.add(petGroup);
  }

  const mixer = new THREE.AnimationMixer(skeleton);
  const clips = new Map(rig.animations.map((c) => [c.name as AvatarAnimation, c]));
  let current: THREE.AnimationAction | null = null;
  let currentName: AvatarAnimation | null = null;
  let petClock = 0;
  let petHop = 0;
  const play: AvatarInstance['play'] = (name, o = {}) => {
    const clip = clips.get(name);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    const fade = o.fade ?? 0.25;
    action.reset();
    action.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    if (current && current !== action) action.crossFadeFrom(current, fade, false);
    action.play();
    current = action;
    currentName = name;
    if (name === 'cheer') petHop = 1.2;
  };
  mixer.addEventListener('finished', (e) => {
    if ((e.action as THREE.AnimationAction) === current) play('idle', { fade: 0.3 });
  });
  play('idle', { fade: 0 });

  return {
    root,
    figure,
    pet: petGroup,
    play,
    update(dt) {
      mixer.update(dt);
      if (petGroup) {
        petClock += dt;
        const walking = currentName === 'walk';
        const hop = walking
          ? Math.abs(Math.sin(petClock * 9)) * 0.035
          : petHop > 0
            ? Math.abs(Math.sin(petClock * 8)) * 0.05
            : 0;
        petHop = Math.max(0, petHop - dt);
        petGroup.position.y = hop;
        petGroup.children.forEach(
          (c) => (c.rotation.z = walking ? Math.sin(petClock * 9) * 0.04 : 0),
        );
      }
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(skeleton);
      for (const m of materials.values()) m.dispose();
      root.removeFromParent();
    },
  };
}

/** Discards fragments above a bone-local height, so hats sit over hair instead of through it. */
function clipAbove(m: THREE.MeshStandardMaterial, localY: number): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uClipY = { value: localY };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLocalY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vLocalY;\nuniform float uClipY;',
      )
      .replace('void main() {', 'void main() {\nif (vLocalY > uClipY) discard;');
  };
  m.customProgramCacheKey = () => `clip-${localY.toFixed(3)}`;
}

/** Height of the assembled character (model units) for camera framing. */
export const AVATAR_HEIGHT = 0.7;
