import { useEffect, useState } from 'react';
import type { Difference, Mode, ThemeId, TierId } from '../generator/types';

/**
 * Realistic levels (PRD 0003, ADR-0015): each level is a pair of pre-rendered images and a JSON
 * file of hit areas, made offline by the render pipeline (scripts/render/render-levels.mjs) and
 * served from `renders/` (the render store).
 *
 * Built behind a build-time flag (PRD 0003 RO1): with VITE_REALISTIC_LEVELS unset, nothing
 * changes for players and the SVG levels are used. With it set to 1, any level the render
 * store holds is played from its renders; levels it doesn't hold yet still use SVG.
 */
export const REALISTIC_LEVELS = import.meta.env.VITE_REALISTIC_LEVELS === '1';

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

let index: Promise<Set<string>> | null = null;

/** The levels the render store holds (renders/index.json); empty if there is none. */
function renderedIds(): Promise<Set<string>> {
  index ??= fetch(`${base()}index.json`)
    .then((r) => (r.ok ? r.json() : { levels: {} }))
    .then((j: { levels: Record<string, unknown> }) => new Set(Object.keys(j.levels ?? {})))
    .catch(() => new Set<string>());
  return index;
}

const levelId = (mode: Mode, level: number) => `${mode}-${String(level).padStart(3, '0')}`;

const cache = new Map<string, Promise<RenderedLevel | null>>();

/** Resolves an image file name in the level's folder to a URL. */
export function imageUrl(level: Pick<RenderedLevel, 'mode'>, file: string): string {
  return `${base()}${level.mode}/${file}`;
}

/**
 * The rendered level, or null when the flag is off or the store doesn't hold it. The level
 * JSON's differences are adapted to the game's Difference shape (they already carry both
 * images' hit areas and outlines).
 */
export function loadRenderedLevel(mode: Mode, level: number): Promise<RenderedLevel | null> {
  if (!REALISTIC_LEVELS) return Promise.resolve(null);
  const key = levelId(mode, level);
  let p = cache.get(key);
  if (!p) {
    // The level's JSON is asked for alongside the index, not after it, to save a round trip
    // (PRD 0003 N4); it is only used if the index lists the level.
    const json = fetch(`${base()}${mode}/${level}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<RenderedLevel>) : null))
      .catch(() => null);
    p = Promise.all([renderedIds(), json])
      .then(([ids, json]) =>
        json && ids.has(key)
          ? {
              ...json,
              // The game's Difference also names the SVG generator's object and type, which
              // a rendered difference doesn't have; nothing in play reads them.
              differences: json.differences.map((d) => ({
                ...d,
                objectId: d.id,
                type: 'swapped' as const,
              })),
            }
          : null,
      )
      .catch(() => null);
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
 * competes with them and no other level is fetched. Each level is warmed at most once.
 */
export function prefetchRenderedLevel(mode: Mode, level: number): Promise<void> {
  const key = levelId(mode, level);
  if (!REALISTIC_LEVELS || prefetched.has(key)) return Promise.resolve();
  prefetched.add(key);
  return Promise.all([loadRenderedLevel(mode, level), supportsAvif()]).then(([l, useAvif]) => {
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

/** `undefined` while loading, then the rendered level or null. */
export function useRenderedLevel(mode: Mode, level: number): RenderedLevel | null | undefined {
  const [state, setState] = useState<{ key: string; level: RenderedLevel | null } | null>(null);
  const key = levelId(mode, level);
  useEffect(() => {
    if (!REALISTIC_LEVELS) return;
    let live = true;
    loadRenderedLevel(mode, level).then((l) => live && setState({ key, level: l }));
    return () => {
      live = false;
    };
  }, [mode, level, key]);
  if (!REALISTIC_LEVELS) return null;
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
 * the render pipeline. Empty with the flag off or no store.
 */
export function useAssetCredits(): AssetCredit[] {
  const [credits, setCredits] = useState<AssetCredit[]>([]);
  useEffect(() => {
    if (!REALISTIC_LEVELS) return;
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
