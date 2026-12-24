/**
 * Objects every outdoor theme can use: people (procedural, realistic proportions and clothing,
 * stylised faces; PRD 0003 AD2) and puddles.
 */
import type { KindDef } from './types.ts';

/** Clothing: navy, charcoal, camel, olive, burgundy, cream, denim, forest, rust, grey, mustard. */
export const CLOTHING = [
  '#1f2a44',
  '#3a3d42',
  '#b08a5e',
  '#6b6a3a',
  '#7a2433',
  '#e6dfcf',
  '#4d6b8c',
  '#2f4a3a',
  '#b0502a',
  '#8b8e92',
  '#d0a23a',
  '#c23b3b',
  '#f2f0ea',
] as const;

/** Trousers and skirts: dark denim, black, mid denim, khaki, chino, dark grey, brown. */
export const LEGWEAR = [
  '#2b3448',
  '#232528',
  '#5a6f8a',
  '#7a6c52',
  '#c2b496',
  '#4a4a47',
  '#5a4434',
];
export const SKIN = ['#f1d3bd', '#e2b598', '#c98e6b', '#a46a4a', '#7a4a32', '#55321f'];
export const HAIR = ['#1c1714', '#3b2a1e', '#6a4a2e', '#a77b4a', '#d6b27a', '#8a8580', '#b5532d'];
export const SHOES = ['#1d1d1f', '#5a3a26', '#e9e6df', '#2b3448', '#7a6a58'];

export const person: KindDef = {
  id: 'person',
  name: 'person',
  asset: 'proc:person',
  variants: 1,
  height: 1.72,
  radius: 0.32,
  scale: [0.92, 1.08],
  weight: 3,
  asymmetric: true,
  facing: 70,
  colours: CLOTHING,
  materials: ['fabric', 'leather'],
  patterns: 0.55,
  parts: {
    umbrella: [0.2, 0, 2.0],
    hat: [0, 0, 1.68],
    glasses: [0, -0.1, 1.58],
    bag: [0.26, 0, 0.98],
    scarf: [0, 0, 1.42],
  },
  swapGroup: 'person',
  person: 'adult',
};

export const child: KindDef = {
  ...person,
  id: 'child',
  name: 'child',
  height: 1.25,
  radius: 0.25,
  weight: 1.2,
  person: 'child',
};

export const puddle: KindDef = {
  id: 'puddle',
  name: 'puddle',
  asset: 'proc:puddle',
  variants: 1,
  height: 0.01,
  radius: 1,
  asymmetric: false,
};

export const blanket: KindDef = {
  id: 'picnic-blanket',
  name: 'picnic blanket',
  asset: 'proc:blanket',
  variants: 1,
  height: 0.02,
  radius: 1.0,
  scale: [0.9, 1.1],
  weight: 0.7,
  asymmetric: true,
  facing: 40,
  colours: ['#b83a2e', '#2b4f8a', '#3f6e4f', '#d0a23a', '#e6dfcf', '#7a2433'],
  materials: ['fabric', 'plastic'],
  patterns: 1.8,
  parts: {
    cup: [0.3, -0.2, 0.02],
    book: [-0.4, 0.2, 0.02],
    ball: [0.5, 0.4, 0.12],
    bag: [-0.3, -0.4, 0.02],
  },
  swapGroup: 'blanket',
};

/** Wetsuits: mostly black neoprene, some navy, charcoal or graphite. */
export const NEOPRENE = ['#16181b', '#1c1f24', '#1f2a44', '#2b2e33'];
/** Wetsuit tops (the diver's colour): black, navy, royal blue, red, teal, yellow, orange, grey. */
export const WETSUIT = [
  '#16181b',
  '#1f2a44',
  '#2f5fb3',
  '#c23b3b',
  '#2a9d8f',
  '#e3c13a',
  '#e07a1f',
  '#8b8e92',
] as const;
/** Fins: black, yellow, blue, white, red. */
export const FINS = ['#17191c', '#e3c13a', '#2f5fb3', '#e9e6df', '#c23b3b'];
/** Air tanks: yellow, silver, white, red, blue. */
export const TANKS = ['#e3b23a', '#b9bcc0', '#e9e6df', '#b8392f', '#2f5fb3'];

/** A scuba diver standing on the seabed (Underwater): realistic gear, a stylised face (AD2). */
export const diver: KindDef = {
  ...person,
  id: 'diver',
  name: 'diver',
  // Fins reach forward past the toes.
  radius: 0.4,
  // The fins widen its box more than its silhouette.
  fill: 0.85,
  weight: 2.2,
  colours: WETSUIT,
  // In Perspective mode a new wetsuit top measures too faint: 7 of 8 fell short (LI7, #34).
  recolour: 'classic',
  materials: ['leather', 'fabric'],
  patterns: 0.55,
  parts: { bag: [0.26, 0, 0.98], torch: [0.2, -0.1, 0.85] },
  swapGroup: 'person',
  diver: true,
};
