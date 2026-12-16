/**
 * Theme catalogues. Park, City Street, Beach and Underwater are built out (issues #30–#32, #34).
 * Farm uses a provisional set (the Park's models on its own ground) until its own issue (#33)
 * builds its models, so every one of the 400 levels can already be generated, snapshot-tested
 * and sample-rendered.
 */
import type { ThemeId } from '../types.ts';
import { beach } from './beach.ts';
import { city } from './city.ts';
import { park } from './park.ts';
import { underwater } from './underwater.ts';
import type { ThemeCatalogue } from './types.ts';

function provisional(id: ThemeId, name: string, ground: string, path: string | null) {
  return { ...park, id, name, final: false, ground, path } satisfies ThemeCatalogue;
}

export const CATALOGUES: Record<ThemeId, ThemeCatalogue> = {
  park,
  city,
  beach,
  farm: provisional('farm', 'Farm', 'ph:farm_soil', 'ph:park_dirt'),
  underwater,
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
