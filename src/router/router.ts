import { useSyncExternalStore } from 'react';
import type { Mode } from '../generator/types';

/**
 * Hash-based routing (ADR-0004): GitHub Pages can't rewrite URLs, so every route lives after `#`.
 * Deep links and refreshes therefore always load index.html.
 */
export type Route =
  | { name: 'home' }
  | { name: 'map' }
  | { name: 'levels' }
  /**
   * A level, and its Level Complete screen. Classic keeps `#/play/N` and `#/complete/N`, so
   * existing links still work; Perspective mode is `#/perspective/play/N` (PRD 0002 M5).
   */
  | { name: 'play'; level: number; mode?: 'perspective' }
  | { name: 'complete'; level: number; mode?: 'perspective' }
  | { name: 'progress' }
  /** Hero selection; `next` is the level to start once a hero is chosen (AV4). */
  | { name: 'hero'; next?: number }
  /** Avatar editor; `next` is a level to continue to after saving. */
  | { name: 'avatar'; next?: number }
  | { name: 'settings' }
  /** Developer-only: renders one landmark for screenshot tests (ADR-0007). */
  | { name: 'dev-landmark'; level: number }
  /** Developer-only: renders one avatar for screenshot tests (ADR-0008). */
  | { name: 'dev-avatar'; ids: string; animation: string }
  /** Developer-only: renders one Stageshow demo alone, for filming and screenshot tests. */
  | { name: 'dev-showcase'; demo: string }
  /** Developer-only: one level's scene in several views side by side (ADR-0014). */
  | { name: 'dev-views'; mode: Mode; level: number }
  | { name: 'not-found'; path: string };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  const parts = path.split('/').filter(Boolean);
  const [head, arg] = parts;
  const level = arg !== undefined && /^\d+$/.test(arg) ? Number(arg) : NaN;
  switch (head) {
    case undefined:
      return { name: 'home' };
    case 'map':
      return { name: 'map' };
    case 'levels':
      return { name: 'levels' };
    case 'play':
      return Number.isInteger(level) ? { name: 'play', level } : { name: 'not-found', path };
    case 'complete':
      return Number.isInteger(level) ? { name: 'complete', level } : { name: 'not-found', path };
    case 'perspective': {
      const [, screen, n] = parts;
      if ((screen === 'play' || screen === 'complete') && n !== undefined && /^\d+$/.test(n))
        return { name: screen, level: Number(n), mode: 'perspective' };
      return { name: 'not-found', path };
    }
    case 'progress':
      return { name: 'progress' };
    case 'hero':
    case 'avatar':
      return Number.isInteger(level) ? { name: head, next: level } : { name: head };
    case 'settings':
      return { name: 'settings' };
    case 'dev':
      if (
        parts[1] === 'views' &&
        (parts[2] === 'classic' || parts[2] === 'perspective') &&
        parts[3] !== undefined &&
        /^\d+$/.test(parts[3])
      )
        return { name: 'dev-views', mode: parts[2], level: Number(parts[3]) };
      if (parts[1] === 'showcase' && parts[2] !== undefined)
        return { name: 'dev-showcase', demo: parts[2] };
      if (parts[1] === 'avatar')
        return { name: 'dev-avatar', ids: parts[2] ?? '', animation: parts[3] ?? 'idle' };
      return parts[1] === 'landmark' && parts[2] !== undefined && /^\d+$/.test(parts[2])
        ? { name: 'dev-landmark', level: Number(parts[2]) }
        : { name: 'not-found', path };
    default:
      return { name: 'not-found', path };
  }
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'play':
    case 'complete':
      return route.mode === 'perspective'
        ? `#/perspective/${route.name}/${route.level}`
        : `#/${route.name}/${route.level}`;
    case 'dev-landmark':
      return `#/dev/landmark/${route.level}`;
    case 'dev-showcase':
      return `#/dev/showcase/${route.demo}`;
    case 'dev-views':
      return `#/dev/views/${route.mode}/${route.level}`;
    case 'dev-avatar':
      return `#/dev/avatar/${route.ids}/${route.animation}`;
    case 'hero':
    case 'avatar':
      return route.next !== undefined ? `#/${route.name}/${route.next}` : `#/${route.name}`;
    case 'not-found':
      return `#${route.path}`;
    default:
      return `#/${route.name}`;
  }
}

/** The mode a play or Level Complete route is in (Classic unless it says Perspective). */
export function routeMode(route: { mode?: 'perspective' }): Mode {
  return route.mode ?? 'classic';
}

/** The hash of a level (or its Level Complete screen) in a mode. */
export function levelHash(screen: 'play' | 'complete', mode: Mode, level: number): string {
  return routeToHash(
    mode === 'perspective' ? { name: screen, level, mode } : { name: screen, level },
  );
}

/**
 * Where a route must send the player instead, if anywhere (PRD 0002 M3, M5): a Perspective level
 * before Perspective mode is unlocked, or a locked Perspective level, goes to the journey map.
 * Classic routes keep their own locked screen (JM9).
 */
export function redirectFor(
  route: Route,
  isPlayable: (level: number, mode: Mode) => boolean,
  isModeUnlocked: (mode: Mode) => boolean,
): Route | null {
  if ((route.name === 'play' || route.name === 'complete') && route.mode === 'perspective') {
    if (!isModeUnlocked('perspective') || !isPlayable(route.level, 'perspective'))
      return { name: 'map' };
  }
  return null;
}

/**
 * Optional navigation guard (e.g. unsaved avatar edits, AV5). It runs before the app sees a hash
 * change; returning false restores the current route, and the guard decides what to do next.
 */
type Guard = (toHash: string) => boolean;
let guard: Guard | null = null;
let currentHash = typeof window !== 'undefined' ? window.location.hash : '';
if (typeof window !== 'undefined') {
  // Registered at module load, so it runs before any React subscriber.
  window.addEventListener('hashchange', (e) => {
    const to = window.location.hash;
    if (guard && to !== currentHash && !guard(to)) {
      e.stopImmediatePropagation();
      const url = new URL(window.location.href);
      url.hash = currentHash;
      window.history.replaceState(null, '', url);
      return;
    }
    currentHash = to;
  });
}

export function setNavigationGuard(g: Guard | null): void {
  guard = g;
  currentHash = window.location.hash;
}

function subscribe(cb: () => void): () => void {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => '',
  );
  return parseHash(hash);
}

export function navigate(route: Route, opts: { replace?: boolean } = {}): void {
  const hash = routeToHash(route);
  if (opts.replace) {
    const url = new URL(window.location.href);
    url.hash = hash;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}
