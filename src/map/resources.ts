/**
 * Counts GPU-backed resources the map creates, so tests can prove everything is disposed when
 * leaving the map (no memory growth over repeated visits, issue #22).
 */
import type { BufferGeometry, Material, Texture } from 'three';

type Disposable = BufferGeometry | Material | Texture;
const live = new Set<Disposable>();

export function track<T extends Disposable>(r: T): T {
  live.add(r);
  return r;
}

export function release(r: Disposable | null | undefined): void {
  if (!r) return;
  r.dispose();
  live.delete(r);
}

export function liveResourceCount(): number {
  return live.size;
}

if (typeof window !== 'undefined') {
  (window as unknown as { __mapLiveResources?: () => number }).__mapLiveResources =
    liveResourceCount;
}
