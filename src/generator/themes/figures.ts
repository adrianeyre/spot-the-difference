import type { ObjectKindDef } from './types';

/**
 * People and animals shared by every outdoor theme. Pure data: the drawings live in
 * src/scene/figures (FIGURE_ART), keyed by the same ids.
 */
export type FigureKindId =
  | 'person'
  | 'child'
  | 'dog'
  | 'cat'
  | 'pigeon'
  | 'songbird'
  | 'gull'
  | 'bird-flying'
  | 'duck'
  | 'horse'
  | 'cow'
  | 'sheep'
  | 'pig'
  | 'chicken';

/** Clothing: navy, charcoal, camel, olive, burgundy, cream, denim, forest, rust, grey, stone. */
const CLOTHING = [
  '#1f2a44',
  '#3a3d42',
  '#b08a5e',
  '#6b6a3a',
  '#6e2a35',
  '#e6dfcf',
  '#4d6b8c',
  '#2f4a3a',
  '#a4552f',
  '#8b8e92',
  '#c9b99a',
] as const;
/** Trousers and skirts: dark denim, black, mid denim, khaki, chino, dark grey, brown. */
const LEGWEAR = ['#2b3448', '#232528', '#5a6f8a', '#7a6c52', '#c2b496', '#4a4a47', '#5a4434'];

const CHILD_CLOTHING = [
  '#24345a',
  '#c4953a',
  '#3f7a7c',
  '#9c3b30',
  '#ece6d8',
  '#6d7f4a',
  '#8a8f96',
  '#5c4a72',
  '#2c2d30',
] as const;

const DOG_COATS = ['#1d1a18', '#d8b57c', '#5a3a26', '#a8733f', '#8b4a2b', '#8f8a82', '#ece4d2'];
const CAT_COATS = ['#1c1a19', '#7f7c78', '#c27a3e', '#e9dfcc', '#6e5843', '#a59a8c'];

export const FIGURE_KINDS: Record<FigureKindId, ObjectKindDef> = {
  person: {
    id: 'person',
    name: 'person',
    zone: 'ground',
    scale: 1,
    width: 0.4,
    variants: 24,
    asymmetric: true,
    palette: CLOTHING,
    accents: LEGWEAR,
    weight: 4,
  },
  child: {
    id: 'child',
    name: 'child',
    zone: 'ground',
    scale: 0.62,
    width: 0.36,
    variants: 12,
    asymmetric: true,
    palette: CHILD_CLOTHING,
    accents: LEGWEAR,
    weight: 1.5,
  },
  dog: {
    id: 'dog',
    name: 'dog',
    zone: 'ground',
    scale: 0.42,
    width: 0.8,
    variants: 6,
    asymmetric: true,
    palette: DOG_COATS,
    // Markings: white, tan, black, grey.
    accents: ['#f2ede3', '#b98a55', '#141210', '#b9b4ab'],
    weight: 1.5,
  },
  cat: {
    id: 'cat',
    name: 'cat',
    zone: 'ground',
    scale: 0.28,
    width: 0.65,
    variants: 4,
    asymmetric: true,
    palette: CAT_COATS,
    // Tabby markings / points.
    accents: ['#2e2721', '#8a5a30', '#4b4744', '#d9c7a8'],
  },
  pigeon: {
    id: 'pigeon',
    name: 'pigeon',
    zone: 'ground',
    scale: 0.16,
    width: 0.85,
    variants: 2,
    asymmetric: true,
    palette: ['#8f949c', '#4e5157', '#c9c7c1', '#8a7466', '#a9aeb6'],
    // Neck sheen: green, purple, teal.
    accents: ['#4f7a66', '#6c5a86', '#3e6e72'],
  },
  songbird: {
    id: 'songbird',
    name: 'small bird',
    zone: 'ground',
    scale: 0.12,
    width: 0.8,
    variants: 4,
    asymmetric: true,
    palette: ['#7a5d40', '#4a3a2c', '#8f8166', '#1f1c1a', '#b9a684', '#6a6e52'],
    // Breast/bib/beak: robin orange, blue-tit yellow, buff, black.
    accents: ['#c8622f', '#d4b13c', '#c9a77a', '#262220'],
  },
  gull: {
    id: 'gull',
    name: 'gull',
    zone: 'ground',
    scale: 0.2,
    width: 0.9,
    variants: 2,
    asymmetric: true,
    palette: ['#e4e8ea', '#aab2b8', '#6f767d', '#33373b'],
    // Beak and legs.
    accents: ['#d9b23a', '#d39a8a', '#d0782f'],
  },
  'bird-flying': {
    id: 'bird-flying',
    name: 'flying bird',
    zone: 'sky',
    scale: 0.15,
    width: 0.9,
    variants: 4,
    asymmetric: true,
    palette: ['#e0e3e5', '#9aa1a8', '#2a2b2e', '#5b5f66', '#2c3550'],
    // Belly / beak.
    accents: ['#f1ede4', '#c45a35', '#d9b23a', '#7c7f84'],
  },
  duck: {
    id: 'duck',
    name: 'duck',
    zone: 'ground',
    scale: 0.22,
    width: 0.9,
    variants: 3,
    asymmetric: true,
    palette: ['#9b8a74', '#7a5c40', '#ece7dc', '#5b5046', '#c2ab88'],
    // Bill.
    accents: ['#d6a23a', '#c87a32', '#6b6a3c'],
  },
  horse: {
    id: 'horse',
    name: 'horse',
    zone: 'ground',
    scale: 1.5,
    width: 0.95,
    variants: 3,
    asymmetric: true,
    // Bay, chestnut, black, grey, palomino, dark bay.
    palette: ['#7a4a2a', '#9c5b32', '#211c19', '#c4bfb6', '#cfa968', '#4a3022'],
    // Mane and tail: black, flaxen, dark brown, silver.
    accents: ['#151210', '#e6d6aa', '#3d2b20', '#9a948c'],
  },
  cow: {
    id: 'cow',
    name: 'cow',
    zone: 'ground',
    scale: 1.3,
    width: 0.85,
    variants: 3,
    asymmetric: true,
    // Black, red-brown, fawn (Jersey), dun, cream.
    palette: ['#1f1c1b', '#7c3f26', '#b98a5a', '#8a7058', '#e6dccb'],
    // Patches / face markings.
    accents: ['#f3efe7', '#2a2522', '#d8c3a2'],
  },
  sheep: {
    id: 'sheep',
    name: 'sheep',
    zone: 'ground',
    scale: 0.75,
    width: 0.85,
    variants: 2,
    asymmetric: true,
    palette: ['#e8e1d0', '#d4c9b2', '#9d968a', '#5a4e44', '#2d2926'],
    // Face and legs: black, white, brown.
    accents: ['#1d1a18', '#efe9dd', '#6a4a34'],
  },
  pig: {
    id: 'pig',
    name: 'pig',
    zone: 'ground',
    scale: 0.6,
    width: 0.88,
    variants: 2,
    asymmetric: true,
    // Pink, deep pink, black, ginger (Tamworth), grey-pink.
    palette: ['#e8bcaa', '#d59a85', '#2e2826', '#b0603a', '#b7a49c'],
    // Saddle band / spots.
    accents: ['#f1e6de', '#1f1a18', '#7a4a36'],
  },
  chicken: {
    id: 'chicken',
    name: 'chicken',
    zone: 'ground',
    scale: 0.3,
    width: 0.7,
    variants: 3,
    asymmetric: true,
    // Brown, white, black, buff, grey.
    palette: ['#8a4f2a', '#ece6da', '#25221f', '#c9995a', '#8d8a84'],
    // Tail and hackles: dark, golden, green-black.
    accents: ['#3a2a22', '#c98d3a', '#1d2a25', '#efe2c4'],
  },
};

/**
 * Figure kinds for a theme, optionally overriding their weights, e.g.
 * `figureKinds('person', 'dog', { cow: 2 })`.
 */
export function figureKinds(
  ...args: (FigureKindId | Partial<Record<FigureKindId, number>>)[]
): ObjectKindDef[] {
  const weights: Partial<Record<FigureKindId, number>> = {};
  const ids: FigureKindId[] = [];
  for (const arg of args) {
    if (typeof arg === 'string') ids.push(arg);
    else Object.assign(weights, arg);
  }
  return ids.map((id) => {
    const kind = FIGURE_KINDS[id];
    const weight = weights[id];
    return weight === undefined ? kind : { ...kind, weight };
  });
}
