/** The game's typefaces, credited on the Settings screen and in the footer's Website design. */
export const FONT_CREDITS = [
  {
    title: 'Fraunces',
    author: 'Undercase Type (Phaedra Charles, Flavia Zimbardi)',
    url: 'https://fonts.google.com/specimen/Fraunces',
    licence: 'SIL Open Font License 1.1',
  },
  {
    title: 'Source Sans 3',
    author: 'Paul D. Hunt, Adobe',
    url: 'https://fonts.google.com/specimen/Source+Sans+3',
    licence: 'SIL Open Font License 1.1',
  },
] as const;

/**
 * The avatar's third-party base (AV1, ADR-0008). CC0 needs no attribution; we credit the author
 * anyway. Keep in step with public/assets/avatar/PROVENANCE.md (written by build-avatar.mjs).
 */
export const AVATAR_CREDITS = [
  {
    title: 'Mini Characters',
    author: 'Kenney (www.kenney.nl)',
    url: 'https://opengameart.org/content/mini-characters',
    licence: 'CC0 1.0',
    detail:
      'skeleton, idle and walk animations, heads and bodies; hair, hats, accessories, faces and companions are original',
  },
] as const;

/** Open-source libraries shipped in the game, with their licences. */
export const SOFTWARE_CREDITS = [
  { title: 'React', url: 'https://react.dev', licence: 'MIT' },
  { title: 'three.js', url: 'https://threejs.org', licence: 'MIT' },
  {
    title: 'React Three Fiber',
    url: 'https://github.com/pmndrs/react-three-fiber',
    licence: 'MIT',
  },
  { title: 'meshoptimizer decoder', url: 'https://github.com/zeux/meshoptimizer', licence: 'MIT' },
  {
    title: 'Stageshow',
    url: 'https://github.com/benjitaylor/skills',
    licence: 'MIT',
  },
  {
    title: 'Fontsource',
    url: 'https://fontsource.org',
    licence: 'MIT (fonts under their own licences)',
  },
] as const;
