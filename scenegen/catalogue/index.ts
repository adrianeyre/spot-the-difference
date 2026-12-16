/**
 * Theme catalogues. Park, City Street and Beach are built out (issues #30–#32). Farm and
 * Underwater use a provisional set (the Park's models on their own ground) until their own issues
 * (#33, #34) build their models, so every one of the 400 levels can already be generated,
 * snapshot-tested and sample-rendered.
 */
import type { ThemeId } from '../types.ts';
import { beach } from './beach.ts';
import { city } from './city.ts';
import { park } from './park.ts';
import type { ThemeCatalogue } from './types.ts';

function provisional(id: ThemeId, name: string, ground: string, path: string | null) {
  return { ...park, id, name, final: false, ground, path } satisfies ThemeCatalogue;
}

export const CATALOGUES: Record<ThemeId, ThemeCatalogue> = {
  park,
  city,
  beach,
  farm: provisional('farm', 'Farm', 'ph:farm_soil', 'ph:park_dirt'),
  underwater: provisional('underwater', 'Underwater', 'ph:coast_sand_01', null),
};

export type { KindDef, ThemeCatalogue } from './types.ts';
export { PART_SIZE } from './types.ts';

/** Footprint fractions by kind id (KindDef.footprint), for layout spacing. */
export const FOOTPRINT: ReadonlyMap<string, number> = new Map(
  Object.values(CATALOGUES).flatMap((c) =>
    [...c.kinds, ...c.backdrop, ...c.clutter]
      .filter((k) => k.footprint !== undefined)
      .map((k) => [k.id, k.footprint!] as const),
  ),
);
