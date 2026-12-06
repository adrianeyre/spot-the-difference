import * as THREE from 'three';
import { BADGES_BY_ID } from '../../badges/badges';
import { buildMedallion, medallionLighting } from './medallion';

/**
 * One offscreen renderer draws each badge once, at 2–3× the device pixel ratio, and caches the
 * image for the session (ADR-0006). The Progress grid, badge detail stills and the Level Complete
 * reveal all show these images, never live canvases. Locked badges reuse the same image with a
 * CSS greyscale filter (BG4).
 */

/** CSS size the image is designed for; the largest place it's shown (detail still). */
export const BADGE_IMAGE_CSS_PX = 280;

const cache = new Map<string, Promise<string | null>>();
const resolved = new Map<string, string | null>();
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let queue: Promise<unknown> = Promise.resolve();
let failed = false;

function pixelSize(): number {
  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  return Math.round(BADGE_IMAGE_CSS_PX * dpr);
}

function setup(): boolean {
  if (renderer) return true;
  if (failed) return false;
  try {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    const px = pixelSize();
    renderer.setPixelRatio(1);
    renderer.setSize(px, px, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    medallionLighting(renderer, scene);
    camera = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
    camera.position.set(0, 0, 6.6);
    camera.lookAt(0, 0, 0);
    canvas.addEventListener('webglcontextlost', () => {
      renderer = null;
      cache.clear();
      resolved.clear();
    });
    return true;
  } catch {
    failed = true;
    renderer = null;
    return false;
  }
}

const nextFrame = () =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });

async function draw(id: string): Promise<string | null> {
  const def = BADGES_BY_ID.get(id);
  if (!def || !setup() || !renderer || !scene || !camera) return null;
  // Yield between badges so the page stays responsive while the grid fills in (PG4).
  await nextFrame();
  const { group, dispose } = buildMedallion(def.emblem, def.material);
  // A slight three-quarter tilt shows the rim's depth.
  group.rotation.set(0.16, -0.32, 0);
  scene.add(group);
  try {
    renderer.render(scene, camera);
    const canvas = renderer.domElement;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png'),
    );
    return blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    scene.remove(group);
    dispose();
  }
}

/** The badge's cached image URL, rendering it on first request. Null without WebGL (BG11). */
export function badgeImage(id: string): Promise<string | null> {
  const hit = cache.get(id);
  if (hit) return hit;
  const job = queue.then(() => draw(id));
  queue = job.catch(() => null);
  const tracked = job.then((url) => {
    resolved.set(id, url);
    return url;
  });
  cache.set(id, tracked);
  return tracked;
}

/** Synchronous lookup of an already-rendered image (avoids a placeholder flash). */
export function cachedBadgeImage(id: string): string | null | undefined {
  return resolved.get(id);
}
