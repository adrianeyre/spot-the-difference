/**
 * Theme catalogues: Park, City Street, Beach, Farm and Underwater (issues #30–#34).
 */
import type { ThemeId } from '../types.ts';
import { beach } from './beach.ts';
import { city } from './city.ts';
import { farm } from './farm.ts';
import { park } from './park.ts';
import { underwater } from './underwater.ts';
import type { ThemeCatalogue } from './types.ts';

export const CATALOGUES: Record<ThemeId, ThemeCatalogue> = {
  park,
  city,
  beach,
  farm,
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
