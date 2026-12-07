import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ThumbFocus, ThumbRequest } from '../../avatar/thumbs';
import { buildAvatar, type AvatarInstance } from './assemble';

/**
 * 3D option thumbnails for the avatar editor (AV5): every option button shows its item rendered
 * in 3D: the outfit on the avatar, the hair style on the avatar's head, the hat or accessory on
 * its own, the companion on its own, and so on.
 *
 * One off-screen WebGL renderer draws every thumbnail in turn at a high resolution (so they stay
 * sharp on high-density screens) under the same studio light as the live preview, and each image
 * is kept as an object URL. Queued requests that are no longer wanted (the player switched tabs)
 * are skipped, and the renderer is released when no thumbnail has been shown for a while.
 */

/** Rendered size in device pixels; buttons show them at about 100 CSS pixels. */
export const THUMB_SIZE = 320;
const MAX_CACHED = 600;
const FOV = 20;

interface Job {
  request: ThumbRequest;
  listeners: Set<(url: string) => void>;
}

const urls = new Map<string, string>();
const jobs = new Map<string, Job>();
const queue: string[] = [];
let running = false;
let mounted = 0;
let releaseTimer: number | undefined;

interface Studio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  pivot: THREE.Group;
  camera: THREE.PerspectiveCamera;
  env: THREE.WebGLRenderTarget;
}
let studio: Studio | null = null;

/** The cached image for a request, if it has been rendered. */
export function cachedThumbnail(key: string): string | undefined {
  const url = urls.get(key);
  if (url) {
    // Refresh its place in the LRU order.
    urls.delete(key);
    urls.set(key, url);
  }
  return url;
}

/**
 * Asks for a thumbnail; `onReady` is called with its URL once rendered. Returns a function that
 * withdraws the request (the job is skipped if nobody else still wants it).
 */
export function requestThumbnail(
  request: ThumbRequest,
  onReady: (url: string) => void,
): () => void {
  const hit = cachedThumbnail(request.key);
  if (hit) {
    onReady(hit);
    return () => {};
  }
  let job = jobs.get(request.key);
  if (!job) {
    job = { request, listeners: new Set() };
    jobs.set(request.key, job);
    queue.push(request.key);
  }
  job.listeners.add(onReady);
  void pump();
  const j = job;
  return () => {
    j.listeners.delete(onReady);
  };
}

/** Thumbnail components call this while mounted, so the renderer is freed once none are. */
export function retainThumbnails(): () => void {
  mounted++;
  window.clearTimeout(releaseTimer);
  return () => {
    mounted--;
    if (mounted === 0) releaseTimer = window.setTimeout(releaseStudio, 4000);
  };
}

async function pump(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const key = queue.shift()!;
      const job = jobs.get(key);
      if (!job) continue;
      if (job.listeners.size === 0) {
        jobs.delete(key);
        continue;
      }
      let url: string | null = null;
      try {
        url = await render(job.request);
      } catch {
        url = null;
      }
      jobs.delete(key);
      if (!url) continue;
      remember(key, url);
      for (const l of job.listeners) l(url);
      // Let the page breathe between renders.
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    running = false;
  }
}

function remember(key: string, url: string): void {
  urls.set(key, url);
  while (urls.size > MAX_CACHED) {
    const [oldest, old] = urls.entries().next().value as [string, string];
    urls.delete(oldest);
    URL.revokeObjectURL(old);
  }
}

function getStudio(): Studio {
  if (studio) return studio;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(THUMB_SIZE, THUMB_SIZE, false);
  // Match the live preview (React Three Fiber's defaults).
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();

  const scene = new THREE.Scene();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight('#fff6e6', '#b9b2a2', 1.1));
  const key = new THREE.DirectionalLight('#fff1dc', 2.2);
  key.position.set(1.6, 3, 2.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.55);
  fill.position.set(-2, 1.2, 1);
  scene.add(fill);
  // A cool rim light from behind separates the silhouette from the button's background.
  const rim = new THREE.DirectionalLight('#e6efff', 1.3);
  rim.position.set(-1.2, 2, -2.6);
  scene.add(rim);
  const pivot = new THREE.Group();
  scene.add(pivot);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 20);
  studio = { renderer, scene, pivot, camera, env };
  return studio;
}

function releaseStudio(): void {
  if (!studio || mounted > 0) return;
  studio.env.dispose();
  studio.renderer.dispose();
  studio.renderer.forceContextLoss();
  studio = null;
}

const UP_TILT = 0.22;
/** Extra room around the subject, per focus. */
const PAD: Record<ThumbFocus, number> = {
  figure: 1.08,
  head: 1.06,
  eyes: 1.0,
  item: 1.14,
  pet: 1.1,
};

async function render(req: ThumbRequest): Promise<string | null> {
  const avatar = await buildAvatar(req.config, { petOffset: req.focus === 'pet' ? [0, 0] : null });
  try {
    const s = getStudio();
    pose(avatar, req);
    s.pivot.add(avatar.root);
    const points = framePoints(avatar, req);
    if (points.length === 0) return null;
    aim(s.camera, points, PAD[req.focus]);
    s.renderer.render(s.scene, s.camera);
    const blob = await new Promise<Blob | null>((r) =>
      s.renderer.domElement.toBlob(r, 'image/png'),
    );
    return blob ? URL.createObjectURL(blob) : null;
  } finally {
    avatar.dispose();
  }
}

const onHead = (m: THREE.Mesh) => m.parent?.name === 'head';

/** Shows only what the thumbnail is about and turns it to its best side. */
function pose(avatar: AvatarInstance, req: ThumbRequest): void {
  avatar.update(0);
  if (req.focus === 'pet') avatar.figure.visible = false;
  let faceItem = false;
  if (req.focus === 'item')
    avatar.figure.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.visible = m.userData.part === req.part;
      if (m.visible && onHead(m)) faceItem = true;
    });
  avatar.root.rotation.y = 0;
  avatar.root.updateMatrixWorld(true);
  let yaw = req.focus === 'eyes' ? -0.12 : req.focus === 'figure' ? -0.42 : -0.5;
  // Glasses, patches and the like read best nearly face-on.
  if (faceItem && req.part?.startsWith('acc-')) yaw = -0.28;
  // Items worn on the back (capes, wings, backpacks) are shown from behind.
  if (req.focus === 'item') {
    const c = boxOf(corners(avatar.figure)).getCenter(new THREE.Vector3());
    const torso = new THREE.Vector3();
    avatar.figure.getObjectByName('torso')?.getWorldPosition(torso);
    if (c.z < torso.z - 0.06) yaw = Math.PI - 0.55;
  }
  avatar.root.rotation.y = yaw;
  avatar.root.updateMatrixWorld(true);
}

/** World-space corners of each visible mesh's own bounding box (tighter than one world box). */
function corners(
  root: THREE.Object3D,
  keep: (m: THREE.Mesh) => boolean = () => true,
): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !keep(m)) return;
    m.geometry.computeBoundingBox();
    const { min, max } = m.geometry.boundingBox!;
    for (const x of [min.x, max.x])
      for (const y of [min.y, max.y])
        for (const z of [min.z, max.z])
          out.push(new THREE.Vector3(x, y, z).applyMatrix4(m.matrixWorld));
  });
  return out;
}

const boxOf = (points: THREE.Vector3[]) => new THREE.Box3().setFromPoints(points);

function framePoints(avatar: AvatarInstance, req: ThumbRequest): THREE.Vector3[] {
  switch (req.focus) {
    case 'pet':
      return avatar.pet ? corners(avatar.pet) : [];
    case 'item':
    case 'figure':
      return corners(avatar.figure);
    case 'head':
      return corners(avatar.figure, onHead);
    case 'eyes': {
      // A close-up of the eyes: centred on the irises, as wide as most of the face.
      const head = boxOf(corners(avatar.figure, (m) => onHead(m) && m.userData.part === 'head'));
      const iris = boxOf(corners(avatar.figure, (m) => m.userData.slot === 'iris'));
      if (iris.isEmpty()) return corners(avatar.figure, onHead);
      const w = head.getSize(new THREE.Vector3()).x * 0.6;
      const box = new THREE.Box3().setFromCenterAndSize(
        iris.getCenter(new THREE.Vector3()),
        new THREE.Vector3(w, w * 0.8, 0.02),
      );
      return [box.min, box.max];
    }
  }
}

/**
 * Points the camera (from the front, slightly above) so the points fill the square view as
 * tightly as possible: the camera is placed by solving, per screen axis, for the nearest
 * distance and the sideways offset at which every point is inside the field of view.
 */
function aim(camera: THREE.PerspectiveCamera, points: THREE.Vector3[], pad: number): void {
  const dir = new THREE.Vector3(0, UP_TILT, 1).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right);
  const origin = boxOf(points).getCenter(new THREE.Vector3());
  const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / pad;
  const rel = new THREE.Vector3();
  let ax = -Infinity,
    bx = -Infinity,
    ay = -Infinity,
    by = -Infinity,
    zMax = -Infinity;
  for (const p of points) {
    rel.subVectors(p, origin);
    const x = rel.dot(right),
      y = rel.dot(up),
      z = rel.dot(dir);
    ax = Math.max(ax, z + x / tan);
    bx = Math.max(bx, z - x / tan);
    ay = Math.max(ay, z + y / tan);
    by = Math.max(by, z - y / tan);
    zMax = Math.max(zMax, z);
  }
  const cx = ((ax - bx) * tan) / 2;
  const cy = ((ay - by) * tan) / 2;
  const dist = Math.max((ax + bx) / 2, (ay + by) / 2);
  const target = origin.clone().addScaledVector(right, cx).addScaledVector(up, cy);
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.near = Math.max(0.005, (dist - zMax) * 0.5);
  camera.far = dist + 10;
  camera.up.set(0, 1, 0);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
