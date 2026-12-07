/**
 * Credits for the journey map's CC0 scenery, shown on the Settings credits screen (PRD JM4,
 * ADR-0007). CC0 needs no attribution; we credit the author anyway. Keep in step with
 * public/assets/scenery/PROVENANCE.md (written by scripts/build-scenery.mjs).
 */
export interface SceneryCredit {
  title: string;
  author: string;
  url: string;
  licence: 'CC0 1.0';
}

export const SCENERY_CREDITS: readonly SceneryCredit[] = [
  {
    title: 'Nature Kit',
    author: 'Kenney (www.kenney.nl)',
    url: 'https://opengameart.org/content/nature-kit',
    licence: 'CC0 1.0',
  },
  {
    title: 'Survival Kit',
    author: 'Kenney (www.kenney.nl)',
    url: 'https://opengameart.org/content/survival-kit',
    licence: 'CC0 1.0',
  },
  {
    title: 'Holiday Kit',
    author: 'Kenney (www.kenney.nl)',
    url: 'https://opengameart.org/content/holiday-kit',
    licence: 'CC0 1.0',
  },
  {
    title: 'Platformer Kit',
    author: 'Kenney (www.kenney.nl)',
    url: 'https://opengameart.org/content/platformer-kit',
    licence: 'CC0 1.0',
  },
  {
    title: 'Graveyard Kit',
    author: 'Kenney (www.kenney.nl)',
    url: 'https://opengameart.org/content/graveyard-kit',
    licence: 'CC0 1.0',
  },
];
