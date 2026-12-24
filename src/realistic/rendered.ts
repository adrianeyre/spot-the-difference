import { useEffect, useState } from 'react';
import type { Difference, Mode, ThemeId, TierId } from '../levels/types';

/**
 * The levels (PRD 0003, ADR-0015): each is a pair of pre-rendered images and a JSON file of hit
 * areas, made offline by the render pipeline (scripts/render/render-levels.mjs) and served from
 * `renders/` (the render store, fetched into the build by `pnpm render:fetch`).
 */

export interface RenderedImage {
  avif: string;
  webp: string;
  /** A tiny blurred image (data URI) shown until the full image arrives (LI2). */
  placeholder: string;
}

/** One level as the render pipeline exports it (scripts/render/encode.mjs). */
export interface RenderedLevel {
  schema: 1;
  id: string;
  mode: Mode;
  level: number;
  tier: TierId;
  theme: ThemeId;
  parTimeSeconds: number;
  generatorVersion: number;
  fingerprint: string;
  images: { original: RenderedImage; altered: RenderedImage };
  /**
   * Hit areas measured from the renders, in viewBox units (800 × 600): the Original image's at
   * the top level, the Altered image's under `altered` (LI3).
   */
  differences: (Difference & {
    kind: string;
    /** Visible fraction in the Original image (and under `altered`, the Altered). */
    visible?: number;
  })[];
}

const base = () => `${import.meta.env.BASE_URL}renders/`;

/** The render store's index (renders/index.json): every level it holds, by id. */
type RenderIndex = Record<string, { fingerprint: string }>;

let index: Promise<RenderIndex> | null = null;

/** The render store's index. Rejects if it couldn't be loaded; the next call asks again. */
function renderIndex(): Promise<RenderIndex> {
  index ??= fetch(`${base()}index.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`Render store index: HTTP ${r.status}`);
      return r.json() as Promise<{ levels?: RenderIndex }>;
    })
    .then(({ levels }) => {
      if (!levels || !Object.keys(levels).length) throw new Error('Empty render store index');
      return levels;
    })
    .catch((e: unknown) => {
      index = null;
      throw e;
    });
  return index;
}

const levelId = (mode: Mode, level: number) => `${mode}-${String(level).padStart(3, '0')}`;

/**
 * The current fingerprint of each rendered level, from the render store's index: the fingerprint
 * of its scene description (ADR-0003, amended by ADR-0015), which is what its level JSON carries
 * and a best score earned on it records. A level the store doesn't hold has none (undefined).
 * Rejects when there is no index to check against, so a save waits rather than being checked
 * against nothing.
 */
export function renderedFingerprints(): Promise<(level: number, mode: Mode) => string | undefined> {
  return renderIndex().then((levels) => (level, mode) => levels[levelId(mode, level)]?.fingerprint);
}

const cache = new Map<string, Promise<RenderedLevel>>();

/** Resolves an image file name in the level's folder to a URL. */
export function imageUrl(level: Pick<RenderedLevel, 'mode'>, file: string): string {
  return `${base()}${level.mode}/${file}`;
}

/**
 * A level's data: its images and hit areas. Rejects if it couldn't be loaded; a failure isn't
 * kept, so asking again tries again.
 */
export function loadRenderedLevel(mode: Mode, level: number): Promise<RenderedLevel> {
  const key = levelId(mode, level);
  let p = cache.get(key);
  if (!p) {
    // The level's JSON is asked for alongside the index, not after it, to save a round trip
    // (PRD 0003 N4); it is only used if the index lists the level.
    const json = fetch(`${base()}${mode}/${level}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<RenderedLevel>) : null))
      .catch(() => null);
    p = Promise.all([renderIndex(), json])
      .then(([levels, json]) => {
        if (!levels[key] || !json) throw new Error(`Couldn't load ${key}`);
        return json;
      })
      .catch((e: unknown) => {
        cache.delete(key);
        throw e;
      });
    cache.set(key, p);
  }
  return p;
}

/** A 2 × 2 AVIF: whether it decodes says whether the browser takes AVIF. */
const AVIF_PROBE =
  'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=';

let avif: Promise<boolean> | null = null;

/** Whether the browser shows AVIF, so a prefetch fetches the file its <picture> will choose. */
export function supportsAvif(): Promise<boolean> {
  avif ??= new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.width > 0);
    img.onerror = () => resolve(false);
    img.src = AVIF_PROBE;
  });
  return avif;
}

const prefetched = new Set<string>();
/** Kept so a prefetch in flight isn't collected before it finishes. */
const warming: HTMLImageElement[] = [];

/**
 * Warms the next level in the same mode (LI4): its JSON, then both of its images, in the one
 * format its <picture> will choose (AVIF, or WebP where AVIF doesn't show), at low priority.
 * Only ever called with the next level, once the current one's images are in, so it never
 * competes with them and no other level is fetched. Each level is warmed at most once; one whose
 * JSON couldn't be loaded is left for when it is opened.
 */
export function prefetchRenderedLevel(mode: Mode, level: number): Promise<void> {
  const key = levelId(mode, level);
  if (prefetched.has(key)) return Promise.resolve();
  prefetched.add(key);
  const next = loadRenderedLevel(mode, level).catch(() => null);
  return Promise.all([next, supportsAvif()]).then(([l, useAvif]) => {
    if (!l) return;
    for (const view of ['original', 'altered'] as const) {
      const img = new Image();
      img.fetchPriority = 'low';
      img.decoding = 'async';
      const done = () => warming.splice(warming.indexOf(img), 1);
      img.onload = done;
      img.onerror = done;
      warming.push(img);
      img.src = imageUrl(l, useAvif ? l.images[view].avif : l.images[view].webp);
    }
  });
}

/** `undefined` while loading, then the level, or 'error' if it couldn't be loaded. */
export function useRenderedLevel(mode: Mode, level: number): RenderedLevel | 'error' | undefined {
  const [state, setState] = useState<{ key: string; level: RenderedLevel | 'error' } | null>(null);
  const key = levelId(mode, level);
  useEffect(() => {
    let live = true;
    loadRenderedLevel(mode, level).then(
      (l) => live && setState({ key, level: l }),
      () => live && setState({ key, level: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [mode, level, key]);
  return state?.key === key ? state.level : undefined;
}

/** One asset credit, from the render store's credits.json (PRD 0003 RO3, ADR-0016). */
export interface AssetCredit {
  id: string;
  name: string;
  author: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
}

/**
 * Credits for every asset the shipped level images use, generated from the asset manifest by
 * the render pipeline. Empty until they load, or if they can't be loaded.
 */
export function useAssetCredits(): AssetCredit[] {
  const [credits, setCredits] = useState<AssetCredit[]>([]);
  useEffect(() => {
    let live = true;
    fetch(`${base()}credits.json`)
      .then((r) => (r.ok ? r.json() : { assets: [] }))
      .then((j: { assets?: AssetCredit[] }) => live && setCredits(j.assets ?? []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return credits;
}
