/**
 * Theme catalogues. Park is built out (issue #30). City Street, Beach, Farm and Underwater use a
 * provisional set (the shared CC0 props and people on their own ground) until their own issues
 * (#31–#34) build their models, so every one of the 400 levels can already be generated,
 * snapshot-tested and sample-rendered.
 */
import type { ThemeId } from '../types.ts';
import { park } from './park.ts';
import type { ThemeCatalogue } from './types.ts';

function provisional(id: ThemeId, name: string, ground: string, path: string | null) {
  return { ...park, id, name, final: false, ground, path } satisfies ThemeCatalogue;
}

export const CATALOGUES: Record<ThemeId, ThemeCatalogue> = {
  park,
  city: provisional('city', 'City Street', 'ph:asphalt_02', 'ph:gravel_floor'),
  beach: provisional('beach', 'Beach', 'ph:coast_sand_01', null),
  farm: provisional('farm', 'Farm', 'ph:farm_soil', 'ph:park_dirt'),
  underwater: provisional('underwater', 'Underwater', 'ph:coast_sand_01', null),
};

export type { KindDef, ThemeCatalogue } from './types.ts';
export { PART_SIZE } from './types.ts';
