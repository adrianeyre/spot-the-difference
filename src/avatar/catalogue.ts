/**
 * The avatar option catalogue (PRD AV2, AV3, ADR-0008): 216 options across 12 categories.
 *
 * Option ids are a stable public contract (AV9): they are stored in saves, so an id is never
 * renamed or reused. Retire an option by adding a fallback in `RETIRED_IDS` instead.
 *
 * This file is plain data with no imports, so `scripts/build-avatar.mjs` can read it too (Node
 * strips the types).
 */

export type CategoryId =
  | 'theme'
  | 'hairStyle'
  | 'hairColour'
  | 'skinTone'
  | 'eyeColour'
  | 'expression'
  | 'facialHair'
  | 'headwear'
  | 'accessory'
  | 'palette'
  | 'bodyShape'
  | 'pet';

/** How an earned option is unlocked (AV3): completing N levels, or earning a badge. */
export type Unlock = { kind: 'levels'; count: number } | { kind: 'badge'; badge: string };

export interface AvatarOption {
  id: string;
  name: string;
  category: CategoryId;
  /** Absent for options available from the start. */
  unlock?: Unlock;
  /** Swatch colour for colour categories (hair, skin, eyes). */
  colour?: string;
  /** Outfit colours: theme defaults and outfit palettes. */
  colours?: { primary: string; secondary: string; accent: string };
  /** Body shape scales. */
  shape?: { height: number; width: number; head: number };
  /** Mesh part file (public/assets/avatar/parts/<part>.glb); absent for "None" and colours. */
  part?: string;
}

export interface Category {
  id: CategoryId;
  name: string;
  /** Plural label for counts, e.g. "hair styles". */
  plural: string;
  /** Whether the category is a set of colour swatches. */
  swatches: boolean;
}

export const CATEGORIES: readonly Category[] = [
  { id: 'theme', name: 'Theme', plural: 'themes', swatches: false },
  { id: 'hairStyle', name: 'Hair style', plural: 'hair styles', swatches: false },
  { id: 'hairColour', name: 'Hair colour', plural: 'hair colours', swatches: true },
  { id: 'skinTone', name: 'Skin tone', plural: 'skin tones', swatches: true },
  { id: 'eyeColour', name: 'Eye colour', plural: 'eye colours', swatches: true },
  { id: 'expression', name: 'Expression', plural: 'expressions', swatches: false },
  { id: 'facialHair', name: 'Facial hair', plural: 'facial hair styles', swatches: false },
  { id: 'headwear', name: 'Headwear', plural: 'headwear', swatches: false },
  { id: 'accessory', name: 'Accessory', plural: 'accessories', swatches: false },
  { id: 'palette', name: 'Outfit colours', plural: 'outfit palettes', swatches: true },
  { id: 'bodyShape', name: 'Body shape', plural: 'body shapes', swatches: false },
  { id: 'pet', name: 'Companion', plural: 'companions', swatches: false },
];

const L = (count: number): Unlock => ({ kind: 'levels', count });
const B = (badge: string): Unlock => ({ kind: 'badge', badge });

type Row = [id: string, name: string, unlock?: Unlock];

function mesh(
  category: CategoryId,
  rows: Row[],
  partPrefix: string,
  noneId?: string,
): AvatarOption[] {
  return rows.map(([id, name, unlock]) => ({
    id,
    name,
    category,
    ...(unlock ? { unlock } : {}),
    ...(id === noneId ? {} : { part: `${partPrefix}${id.replace(/^[a-z]+-/, '')}` }),
  }));
}

function colours(
  category: CategoryId,
  rows: Array<[string, string, string, Unlock?]>,
): AvatarOption[] {
  return rows.map(([id, name, colour, unlock]) => ({
    id,
    name,
    category,
    colour,
    ...(unlock ? { unlock } : {}),
  }));
}

const THEMES: AvatarOption[] = (
  [
    ['theme-wizard', 'Wizard', '#3e4a8c', '#2a2f52', '#d8b25a'],
    ['theme-knight', 'Knight', '#9aa3ad', '#3d4f7a', '#c4483a'],
    ['theme-pirate', 'Pirate', '#8a2f2f', '#2c3a4f', '#d1a54a'],
    ['theme-explorer', 'Explorer', '#b99a62', '#6b5a3c', '#3f6e5b'],
    ['theme-ninja', 'Ninja', '#2b2d33', '#41454e', '#a3302c'],
    ['theme-astronaut', 'Astronaut', '#e7e9ec', '#7e8a99', '#d9782f'],
    ['theme-viking', 'Viking', '#6c4a2e', '#4d5c45', '#b8bcc2'],
    ['theme-royal', 'Royal', '#6b2e5f', '#f0e6d2', '#d4af37'],
    ['theme-ranger', 'Ranger', '#3f5e3a', '#5b4631', '#a88a55'],
    ['theme-scientist', 'Scientist', '#f2f2ef', '#3c4f66', '#4f9bb8'],
    ['theme-samurai', 'Samurai', '#8e2a2a', '#26272c', '#c9a54a'],
    ['theme-detective', 'Detective', '#b08d5b', '#3a3f47', '#7a2e2a'],
  ] as const
).map(([id, name, primary, secondary, accent]) => ({
  id,
  name,
  category: 'theme' as const,
  colours: { primary, secondary, accent },
  part: `outfit-${id.slice(6)}`,
}));

const HAIR_STYLES = mesh(
  'hairStyle',
  [
    ['hair-bald', 'Bald'],
    ['hair-buzz', 'Buzz cut'],
    ['hair-crew', 'Crew cut'],
    ['hair-sidepart', 'Side part'],
    ['hair-quiff', 'Quiff'],
    ['hair-swept', 'Swept back'],
    ['hair-curtains', 'Curtains'],
    ['hair-messy', 'Tousled'],
    ['hair-spiky', 'Spiky'],
    ['hair-fauxhawk', 'Faux hawk'],
    ['hair-afro', 'Afro'],
    ['hair-curls', 'Short curls'],
    ['hair-bob', 'Bob'],
    ['hair-long', 'Long straight'],
    ['hair-wavy', 'Long waves'],
    ['hair-ponytail', 'Ponytail'],
    ['hair-highpony', 'High ponytail'],
    ['hair-twintails', 'Twin tails'],
    ['hair-topbun', 'Top knot'],
    ['hair-buns', 'Double buns'],
    ['hair-braid', 'Long braid'],
    ['hair-pixie', 'Pixie cut'],
    ['hair-undercut', 'Undercut', L(8)],
    ['hair-shoulder', 'Shoulder length'],
    ['hair-fringe', 'Blunt fringe'],
    ['hair-mohawk', 'Mohawk', L(20)],
    ['hair-mullet', 'Mullet', L(35)],
    ['hair-locs', 'Locs', L(60)],
    ['hair-sidebraid', 'Crown braid', L(90)],
    ['hair-flowing', 'Flowing mane', B('mastery-easy')],
  ],
  'hair-',
  'hair-bald',
);

const HAIR_COLOURS = colours('hairColour', [
  ['haircol-black', 'Black', '#1f1c1b'],
  ['haircol-espresso', 'Espresso', '#3b2a22'],
  ['haircol-chestnut', 'Chestnut', '#6a3f26'],
  ['haircol-auburn', 'Auburn', '#8b3a1f'],
  ['haircol-copper', 'Copper', '#b25a26'],
  ['haircol-ginger', 'Ginger', '#c9772f'],
  ['haircol-honey', 'Honey', '#b8874a'],
  ['haircol-golden', 'Golden blonde', '#d8b265'],
  ['haircol-ash', 'Ash blonde', '#bfae8c'],
  ['haircol-platinum', 'Platinum blonde', '#e7dcc0'],
  ['haircol-strawberry', 'Strawberry blonde', '#d39a6a'],
  ['haircol-mousy', 'Light brown', '#8a6a4c'],
  ['haircol-grey', 'Grey', '#8f8d8a'],
  ['haircol-silver', 'Silver', '#c9cacc'],
  ['haircol-white', 'White', '#ecebe6'],
  ['haircol-charcoal', 'Charcoal', '#3a3c40'],
  ['haircol-burgundy', 'Burgundy', '#5e1f2c'],
  ['haircol-teal', 'Deep teal', '#21545a', L(30)],
  ['haircol-indigo', 'Indigo', '#2d3170', L(70)],
  ['haircol-rose', 'Rose gold', '#c98a83', B('skill-star-streak')],
]);

const SKIN_TONES = colours('skinTone', [
  ['skin-1', 'Porcelain', '#f6dccb'],
  ['skin-2', 'Ivory', '#f1cfb5'],
  ['skin-3', 'Peach', '#eab996'],
  ['skin-4', 'Sand', '#dda57e'],
  ['skin-5', 'Honey', '#cf9466'],
  ['skin-6', 'Golden', '#bb8153'],
  ['skin-7', 'Caramel', '#a66c42'],
  ['skin-8', 'Bronze', '#8f5a35'],
  ['skin-9', 'Chestnut', '#7a4a2c'],
  ['skin-10', 'Mahogany', '#643b24'],
  ['skin-11', 'Umber', '#4f2e1c'],
  ['skin-12', 'Ebony', '#3b2216'],
]);

const EYE_COLOURS = colours('eyeColour', [
  ['eyes-brown', 'Brown', '#5a3a22'],
  ['eyes-dark', 'Dark brown', '#2e1d13'],
  ['eyes-hazel', 'Hazel', '#7d6a35'],
  ['eyes-amber', 'Amber', '#a8701e'],
  ['eyes-green', 'Green', '#3f7040'],
  ['eyes-blue', 'Blue', '#3b6ea5'],
  ['eyes-grey', 'Grey', '#6e7b85'],
  ['eyes-teal', 'Teal', '#2f7f80'],
  ['eyes-violet', 'Violet', '#6a4c9c', L(80)],
  ['eyes-gold', 'Gold', '#c8a032', B('skill-quick')],
]);

const EXPRESSIONS = mesh(
  'expression',
  [
    ['face-smile', 'Smile'],
    ['face-grin', 'Big grin'],
    ['face-calm', 'Calm'],
    ['face-content', 'Content'],
    ['face-curious', 'Curious'],
    ['face-determined', 'Determined'],
    ['face-wink', 'Wink'],
    ['face-surprised', 'Surprised'],
    ['face-thoughtful', 'Thoughtful'],
    ['face-smirk', 'Smirk', L(15)],
    ['face-cheeky', 'Cheeky', L(45)],
    ['face-serene', 'Serene', B('skill-perfect')],
  ],
  'face-',
);

const FACIAL_HAIR = mesh(
  'facialHair',
  [
    ['beard-none', 'None'],
    ['beard-stubble', 'Stubble'],
    ['beard-moustache', 'Moustache'],
    ['beard-handlebar', 'Handlebar'],
    ['beard-goatee', 'Goatee'],
    ['beard-chinstrap', 'Chinstrap'],
    ['beard-short', 'Short beard'],
    ['beard-full', 'Full beard'],
    ['beard-long', 'Long beard'],
    ['beard-sideburns', 'Sideburns'],
    ['beard-soulpatch', 'Soul patch'],
    ['beard-musketeer', 'Musketeer'],
    ['beard-braided', 'Braided beard', L(55)],
    ['beard-wizard', 'Wizard beard', L(100)],
    ['beard-mutton', 'Mutton chops', B('milestone-25')],
  ],
  'beard-',
  'beard-none',
);

const HEADWEAR = mesh(
  'headwear',
  [
    ['hat-none', 'None'],
    ['hat-cap', 'Baseball cap'],
    ['hat-beanie', 'Beanie'],
    ['hat-bucket', 'Bucket hat'],
    ['hat-flatcap', 'Flat cap'],
    ['hat-beret', 'Beret'],
    ['hat-fedora', 'Fedora'],
    ['hat-bowler', 'Bowler'],
    ['hat-straw', 'Straw hat'],
    ['hat-headband', 'Headband'],
    ['hat-bandana', 'Bandana'],
    ['hat-wizard', 'Wizard hat'],
    ['hat-tricorn', 'Tricorn'],
    ['hat-pith', 'Pith helmet'],
    ['hat-hood', 'Hood'],
    ['hat-tophat', 'Top hat', L(10)],
    ['hat-horned', 'Horned helm', L(25)],
    ['hat-knight', 'Knight’s helm', L(40)],
    ['hat-spacehelmet', 'Space helmet', L(65)],
    ['hat-laurel', 'Laurel wreath', L(85)],
    ['hat-tiara', 'Tiara', L(120)],
    ['hat-feathered', 'Feathered cap', B('milestone-50')],
    ['hat-goldcrown', 'Gold crown', B('tier-hard')],
    ['hat-halo', 'Halo', B('skill-perfect-extreme')],
    ['hat-platinumcrown', 'Platinum crown', B('tier-extreme')],
  ],
  'hat-',
  'hat-none',
);

const ACCESSORIES = mesh(
  'accessory',
  [
    ['acc-none', 'None'],
    ['acc-glasses', 'Round glasses'],
    ['acc-squareglasses', 'Square glasses'],
    ['acc-sunglasses', 'Sunglasses'],
    ['acc-monocle', 'Monocle'],
    ['acc-eyepatch', 'Eye patch'],
    ['acc-scarf', 'Scarf'],
    ['acc-bowtie', 'Bow tie'],
    ['acc-necklace', 'Pendant'],
    ['acc-backpack', 'Backpack'],
    ['acc-satchel', 'Satchel'],
    ['acc-cape', 'Cape'],
    ['acc-book', 'Book'],
    ['acc-lantern', 'Lantern', L(12)],
    ['acc-map', 'Map'],
    ['acc-staff', 'Wooden staff', L(5)],
    ['acc-sword', 'Sword', L(30)],
    ['acc-shield', 'Round shield', L(50)],
    ['acc-bow', 'Longbow', L(75)],
    ['acc-wand', 'Wand', L(110)],
    ['acc-telescope', 'Spyglass', L(130)],
    ['acc-wings', 'Feathered wings', L(175)],
    ['acc-medal', 'Champion’s medal', B('score-150k')],
    ['acc-goldcape', 'Golden cape', B('mastery-hard')],
    ['acc-orb', 'Crystal orb', B('milestone-200')],
    ['acc-magnifier', 'Magnifying glass'],
    ['acc-headphones', 'Headphones'],
    ['acc-camera', 'Camera'],
    ['acc-umbrella', 'Umbrella'],
    ['acc-guitar', 'Guitar'],
  ],
  'acc-',
  'acc-none',
);

const PALETTES: AvatarOption[] = (
  [
    ['palette-theme', 'Theme colours', '', '', ''],
    ['palette-forest', 'Forest', '#3d5a40', '#6b4f36', '#c9a45c'],
    ['palette-ocean', 'Ocean', '#2c5d7c', '#1f2f45', '#e0c27a'],
    ['palette-crimson', 'Crimson', '#8c2a2a', '#2e2a2b', '#d6b36a'],
    ['palette-slate', 'Slate', '#55606b', '#2d333a', '#b9c2cb'],
    ['palette-heather', 'Heather', '#7a5c86', '#3c3346', '#d9c6a2'],
    ['palette-ochre', 'Ochre', '#b9832f', '#5b4128', '#efe0bf'],
    ['palette-sage', 'Sage', '#8a9c7c', '#4a5444', '#ece5d3'],
    ['palette-terracotta', 'Terracotta', '#b5643f', '#4f3a31', '#e8c9a0'],
    ['palette-navy', 'Navy', '#283a63', '#c7b78f', '#a7322f'],
    ['palette-charcoal', 'Charcoal', '#34363b', '#5a5d64', '#d2d4d8'],
    ['palette-plum', 'Plum', '#5e2a4c', '#2a2433', '#caa46a'],
    ['palette-teal', 'Teal', '#2d6c6a', '#273b3d', '#e3b866'],
    ['palette-cream', 'Cream', '#e8dfca', '#6a5a46', '#7b2f2c'],
    ['palette-rust', 'Rust', '#8f4426', '#3b302a', '#d8a85b'],
    ['palette-midnight', 'Midnight', '#1e2440', '#3d4570', '#b7c4e6', L(100)],
    ['palette-autumn', 'Autumn', '#a4532c', '#5f6b3a', '#e2b14f', L(140)],
    ['palette-frost', 'Frost', '#cfe3ee', '#5c7d96', '#f4f7fa', L(160)],
    ['palette-ember', 'Ember', '#5b1d14', '#1f1a1a', '#e2702c', L(190)],
    ['palette-gilded', 'Gilded', '#f1e6c8', '#8c6b2c', '#d8b04a', B('score-300k')],
  ] as Array<[string, string, string, string, string, Unlock?]>
).map(([id, name, primary, secondary, accent, unlock]) => ({
  id,
  name,
  category: 'palette' as const,
  ...(primary ? { colours: { primary, secondary, accent } } : {}),
  ...(unlock ? { unlock } : {}),
}));

const BODY_SHAPES: AvatarOption[] = (
  [
    ['body-standard', 'Standard', 1, 1, 1],
    ['body-petite', 'Petite', 0.9, 0.94, 1.03],
    ['body-tall', 'Tall', 1.1, 0.98, 0.97],
    ['body-broad', 'Broad', 1.02, 1.14, 1],
    ['body-slender', 'Slender', 1.05, 0.88, 0.98],
    ['body-sturdy', 'Sturdy', 0.96, 1.1, 1.02],
  ] as const
).map(([id, name, height, width, head]) => ({
  id,
  name,
  category: 'bodyShape' as const,
  shape: { height, width, head },
}));

const PETS = mesh(
  'pet',
  [
    ['pet-none', 'None'],
    ['pet-cat', 'Cat'],
    ['pet-dog', 'Dog'],
    ['pet-rabbit', 'Rabbit'],
    ['pet-fox', 'Fox'],
    ['pet-owl', 'Owl'],
    ['pet-hedgehog', 'Hedgehog', L(25)],
    ['pet-frog', 'Frog'],
    ['pet-chick', 'Chick'],
    ['pet-penguin', 'Penguin', L(15)],
    ['pet-turtle', 'Tortoise', L(45)],
    ['pet-raccoon', 'Raccoon', L(95)],
    ['pet-panda', 'Red panda', L(150)],
    ['pet-dragon', 'Little dragon', B('mastery-extreme')],
    ['pet-unicorn', 'Unicorn', B('milestone-100')],
    ['pet-parrot', 'Parrot', L(110)],
    ['pet-hamster', 'Hamster'],
    ['pet-lamb', 'Lamb'],
    ['pet-piglet', 'Piglet'],
    ['pet-bear', 'Bear cub', L(60)],
    ['pet-koala', 'Koala', L(140)],
    ['pet-duck', 'Duck'],
    ['pet-squirrel', 'Squirrel'],
    ['pet-tiger', 'Tiger cub', L(170)],
  ],
  'pet-',
  'pet-none',
);

export const OPTIONS: readonly AvatarOption[] = [
  ...THEMES,
  ...HAIR_STYLES,
  ...HAIR_COLOURS,
  ...SKIN_TONES,
  ...EYE_COLOURS,
  ...EXPRESSIONS,
  ...FACIAL_HAIR,
  ...HEADWEAR,
  ...ACCESSORIES,
  ...PALETTES,
  ...BODY_SHAPES,
  ...PETS,
];

export const OPTIONS_BY_ID: ReadonlyMap<string, AvatarOption> = new Map(
  OPTIONS.map((o) => [o.id, o]),
);

/** Ids that were renamed or removed, mapped to their replacement (AV9). Never reuse a key. */
export const RETIRED_IDS: Readonly<Record<string, string>> = {};

/** Default option per category; used for missing or unknown ids (AV9). */
export const DEFAULTS: Readonly<Record<CategoryId, string>> = {
  theme: 'theme-explorer',
  hairStyle: 'hair-sidepart',
  hairColour: 'haircol-chestnut',
  skinTone: 'skin-4',
  eyeColour: 'eyes-brown',
  expression: 'face-smile',
  facialHair: 'beard-none',
  headwear: 'hat-none',
  accessory: 'acc-none',
  palette: 'palette-theme',
  bodyShape: 'body-standard',
  pet: 'pet-none',
};

export function optionsIn(category: CategoryId): AvatarOption[] {
  return OPTIONS.filter((o) => o.category === category);
}
