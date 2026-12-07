import { useEffect, useState } from 'react';
import type { ThemeId } from '../../generator/types';
import type { ThemeArt } from '../types';

/**
 * Theme art is code-split per theme: a level only needs its own theme, so the Game path stays
 * small (N4). Load with `loadThemeArt` (or `useThemeArt`) before rendering a scene.
 */
const LOADERS: Record<ThemeId, () => Promise<ThemeArt>> = {
  park: () => import('./park').then((m) => m.parkArt),
  city: () => import('./city').then((m) => m.cityArt),
  beach: () => import('./beach').then((m) => m.beachArt),
  farm: () => import('./farm').then((m) => m.farmArt),
  underwater: () => import('./underwater').then((m) => m.underwaterArt),
};

const loaded = new Map<ThemeId, ThemeArt>();
const pending = new Map<ThemeId, Promise<ThemeArt>>();

/** The theme's art if it has already been loaded. */
export function themeArt(id: ThemeId): ThemeArt | undefined {
  return loaded.get(id);
}

export function loadThemeArt(id: ThemeId): Promise<ThemeArt> {
  const hit = loaded.get(id);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(id);
  if (!p) {
    p = LOADERS[id]().then(
      (art) => {
        loaded.set(id, art);
        pending.delete(id);
        return art;
      },
      (e: unknown) => {
        pending.delete(id);
        throw e;
      },
    );
    pending.set(id, p);
  }
  return p;
}

/** The theme's art, or null while it loads; `error` is set if loading failed. */
export function useThemeArt(id: ThemeId): { art: ThemeArt | null; error: boolean } {
  const [state, setState] = useState<{ id: ThemeId; art: ThemeArt | null; error: boolean }>(() => ({
    id,
    art: themeArt(id) ?? null,
    error: false,
  }));
  useEffect(() => {
    if (themeArt(id)) return;
    let live = true;
    loadThemeArt(id).then(
      (art) => live && setState({ id, art, error: false }),
      () => live && setState({ id, art: null, error: true }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  const art = themeArt(id) ?? (state.id === id ? state.art : null);
  return { art, error: state.id === id && state.error };
}
