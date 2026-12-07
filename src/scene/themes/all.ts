import type { ThemeId } from '../../generator/types';
import type { ThemeArt } from '../types';
import { beachArt } from './beach';
import { cityArt } from './city';
import { farmArt } from './farm';
import { parkArt } from './park';
import { underwaterArt } from './underwater';

/** Every theme's art, statically imported (tests and tools only; the app loads art lazily). */
export const THEME_ART: Record<ThemeId, ThemeArt> = {
  park: parkArt,
  city: cityArt,
  beach: beachArt,
  farm: farmArt,
  underwater: underwaterArt,
};
