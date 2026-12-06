/**
 * Landmark parameters for every stop on the journey map (PRD JM2, JM3, ADR-0007).
 *
 * Pure and deterministic: no three.js or React here, so the Level list and Home can show landmark
 * names without loading 3D code. Every value is drawn from the seeded PRNG keyed on the level
 * number and rounded so the output is byte-stable (ADR-0003). `src/map/landmarks/buildLandmark.ts`
 * turns these parameters into a three.js model.
 */
import { LEVEL_COUNT, TIERS } from '../generator/constants';
import { round } from '../generator/hash';
import { createRng, type Rng } from '../generator/prng';
import type { TierId } from '../generator/types';

export type ArchetypeId =
  | 'windmill'
  | 'cottage-village'
  | 'barn'
  | 'clock-tower'
  | 'village-well'
  | 'chapel'
  | 'lighthouse'
  | 'watermill'
  | 'treehouse'
  | 'stone-bridge'
  | 'ranger-lodge'
  | 'pagoda'
  | 'elven-arch'
  | 'castle'
  | 'monastery'
  | 'observatory'
  | 'wizard-tower'
  | 'dwarf-gate'
  | 'cable-car-station'
  | 'rune-circle'
  | 'volcano-forge'
  | 'ice-palace'
  | 'obsidian-spire'
  | 'frost-lighthouse'
  | 'dragon-shrine';

export interface LandmarkArchetype {
  id: ArchetypeId;
  name: string;
  /** Tiers (and so regions) whose landscape suits this archetype (JM3). */
  tiers: readonly TierId[];
}

/** The landmark archetypes, grouped by the region whose biome they suit. */
export const ARCHETYPES: readonly LandmarkArchetype[] = [
  // Meadows & villages
  { id: 'windmill', name: 'Windmill', tiers: ['easy'] },
  { id: 'cottage-village', name: 'Cottage village', tiers: ['easy'] },
  { id: 'barn', name: 'Barn and silo', tiers: ['easy'] },
  { id: 'clock-tower', name: 'Clock tower', tiers: ['easy'] },
  { id: 'village-well', name: 'Village well', tiers: ['easy'] },
  { id: 'chapel', name: 'Chapel', tiers: ['easy'] },
  { id: 'lighthouse', name: 'Lakeside lighthouse', tiers: ['easy', 'medium'] },
  { id: 'watermill', name: 'Watermill', tiers: ['easy', 'medium'] },
  // Forest & rivers
  { id: 'treehouse', name: 'Treehouse', tiers: ['medium'] },
  { id: 'stone-bridge', name: 'Stone bridge', tiers: ['medium'] },
  { id: 'ranger-lodge', name: 'Ranger lodge', tiers: ['medium'] },
  { id: 'pagoda', name: 'Pagoda', tiers: ['medium', 'hard'] },
  { id: 'elven-arch', name: 'Elven arch', tiers: ['medium'] },
  // Mountains
  { id: 'castle', name: 'Castle', tiers: ['hard'] },
  { id: 'monastery', name: 'Mountain monastery', tiers: ['hard'] },
  { id: 'observatory', name: 'Observatory', tiers: ['hard'] },
  { id: 'wizard-tower', name: 'Wizard tower', tiers: ['hard', 'extreme'] },
  { id: 'dwarf-gate', name: 'Dwarf gate', tiers: ['hard'] },
  { id: 'cable-car-station', name: 'Cable car station', tiers: ['hard'] },
  { id: 'rune-circle', name: 'Rune circle', tiers: ['hard', 'extreme'] },
  // Volcanic / frozen wastes
  { id: 'volcano-forge', name: 'Volcano forge', tiers: ['extreme'] },
  { id: 'ice-palace', name: 'Ice palace', tiers: ['extreme'] },
  { id: 'obsidian-spire', name: 'Obsidian spire', tiers: ['extreme'] },
  { id: 'frost-lighthouse', name: 'Frost lighthouse', tiers: ['extreme'] },
  { id: 'dragon-shrine', name: 'Dragon shrine', tiers: ['extreme'] },
];

export type WallMaterial =
  | 'plaster'
  | 'stone'
  | 'brick'
  | 'timber'
  | 'whitewash'
  | 'painted'
  | 'basalt'
  | 'obsidian'
  | 'ice'
  | 'marble';
export type RoofStyle =
  'gable' | 'hip' | 'thatch' | 'gambrel' | 'cone' | 'spire' | 'dome' | 'onion' | 'flat' | 'curved';
export type GlowKind = 'warm' | 'magic' | 'lava' | 'ice' | 'jade';
export type FlagShape = 'pennant' | 'swallowtail' | 'banner';
export type PropKind =
  | 'barrels'
  | 'crates'
  | 'fence'
  | 'lantern'
  | 'haybales'
  | 'flowerbed'
  | 'bench'
  | 'cart'
  | 'signpost'
  | 'rocks'
  | 'pine'
  | 'bush'
  | 'torch'
  | 'crystals'
  | 'snowdrift'
  | 'woodpile'
  | 'mushrooms'
  | 'brazier'
  | 'boulders';

export interface LandmarkProp {
  kind: PropKind;
  /** Bearing around the landmark in degrees: 0 is straight towards the camera (+z), positive is +x. */
  angle: number;
  /** Distance from the landmark origin, world units. */
  radius: number;
  /** Rotation of the prop about y, radians. */
  turn: number;
}

export interface LandmarkParams {
  level: number;
  name: string;
  archetype: ArchetypeId;
  tier: TierId;
  /** Seeds small builder details (stone jitter, foliage clumps). Not part of the visual signature. */
  detailSeed: number;
  /** Overall scale. */
  scale: number;
  /** Rotation about y in radians; small, so the front still faces the camera. */
  yaw: number;
  /** Proportion multipliers around 1. */
  width: number;
  depth: number;
  height: number;
  /** Archetype-specific repeat count: towers, sails, tiers, cottages, arches… */
  count: number;
  /** Archetype-specific sub-style, 0-based. */
  variant: number;
  wall: { material: WallMaterial; colour: string };
  roof: { style: RoofStyle; colour: string };
  /** Timber, beams and window frames. */
  trim: string;
  /** Doors, shutters and painted details. */
  accent: string;
  /** Ironwork, finials, bells. */
  metal: string;
  glow: GlowKind;
  flag: { shape: FlagShape; colour: string; stripe: string } | null;
  props: LandmarkProp[];
}

// --- Palettes ------------------------------------------------------------------------------

const WALL_COLOURS: Record<WallMaterial, readonly string[]> = {
  plaster: ['#f4ead5', '#f2dcc0', '#efe2d0', '#e9d3b4', '#f3e0dc', '#e3e8d8', '#f6e3b8', '#e6dccb'],
  stone: ['#b8b0a2', '#a39d92', '#c4b8a0', '#9c9a94', '#b5a58d', '#8f8a80', '#c9c2b4'],
  brick: ['#b5543c', '#a64b36', '#c06a4e', '#9a4a3a', '#b8643f'],
  timber: ['#9b6a43', '#8a5a3b', '#a8784f', '#7a4f33', '#b0855a'],
  whitewash: ['#f7f4ee', '#eef0f2', '#f5efe3', '#eceae4'],
  painted: ['#c0392b', '#b23a2e', '#d0512f', '#a8322a', '#c8463a'],
  basalt: ['#625a5c', '#5a5455', '#6d6467', '#615856', '#57514e'],
  obsidian: ['#3a3344', '#332b3c', '#40344a', '#363645'],
  ice: ['#cfe8f5', '#bfe0f2', '#dff1fa', '#b4d8ee', '#d6ecf7'],
  marble: ['#f1ede6', '#e9e4dc', '#f4f1ec', '#e2e6e4', '#efe6da'],
};

const ROOF_COLOURS: Record<RoofStyle, readonly string[]> = {
  gable: ['#c4553a', '#b5473a', '#a85a3a', '#d0703f', '#8e3b2e', '#4f5866', '#5b6472', '#3f4a59'],
  hip: ['#c4553a', '#b5473a', '#d0703f', '#4f5866', '#6a7180', '#3f6fb0', '#8e3b2e'],
  thatch: ['#d8b46a', '#c9a45a', '#e0bf7a', '#cfa860'],
  gambrel: ['#5b6472', '#4f5866', '#8e3b2e', '#3f4a59', '#6b4a3a'],
  cone: ['#c4553a', '#4f5866', '#3f6fb0', '#5f9e8f', '#8e3b2e', '#6a4c93', '#2f5f9e'],
  spire: ['#4f5866', '#3f4a59', '#5f9e8f', '#2f5f9e', '#6a4c93', '#8e3b2e'],
  dome: ['#5f9e8f', '#4c8b7d', '#d4a73a', '#f2f2ee', '#3f6fb0', '#b87333'],
  onion: ['#5f9e8f', '#d4a73a', '#3f6fb0', '#c0392b', '#2e8b57', '#6a4c93'],
  flat: ['#8f8a80', '#7a756c', '#a39d92', '#6e6a64'],
  curved: ['#2f6b4f', '#3b7d5c', '#2f4f6f', '#3f4a59', '#7a2e2a', '#1f5f6b'],
};

const TRIM_COLOURS = ['#6b4a32', '#5a3d2a', '#7a5638', '#4a3324', '#f1ece2', '#3c3f45', '#8b6a48'];
const ACCENT_COLOURS = [
  '#3f6fb0',
  '#2e8b57',
  '#c0392b',
  '#e0a030',
  '#7d4fa0',
  '#2f4f6f',
  '#d35f8d',
  '#1f8a8a',
];
const METAL_COLOURS = ['#5c6168', '#c9a14a', '#b87333', '#e5b83c', '#9c7a4a', '#7a8088'];
const FLAG_COLOURS = [
  '#d64541',
  '#3f6fb0',
  '#f0c419',
  '#2e8b57',
  '#7d4fa0',
  '#f39c12',
  '#1f8a8a',
  '#e84a8a',
  '#f7f4ee',
];

/** Ice and frost archetypes only use icy colours whatever the shared palette offers. */
const ICY_ROOFS = ['#e8f6ff', '#b4d8ee', '#9cc9e6', '#d6ecf7', '#7fb8de'];

interface ArchetypeSpec {
  walls: readonly WallMaterial[];
  roofs: readonly RoofStyle[];
  roofColours?: readonly string[];
  count: readonly [number, number];
  variants: number;
  props: readonly PropKind[];
  /** Bearings (degrees) where props fit without clipping the main structure. */
  propSlots: readonly number[];
  propRadius: readonly [number, number];
  propCount: readonly [number, number];
  flagChance: number;
  glows: readonly GlowKind[];
  /** Name formats; `{place}` is replaced with a generated place name. */
  names: readonly string[];
}

const FRONT_SLOTS = [-58, -34, 34, 58, 128, -128] as const;

const SPECS: Record<ArchetypeId, ArchetypeSpec> = {
  windmill: {
    walls: ['plaster', 'stone', 'whitewash', 'brick', 'timber'],
    roofs: ['cone', 'dome', 'thatch'],
    count: [4, 6],
    variants: 3,
    props: ['haybales', 'fence', 'flowerbed', 'cart', 'barrels', 'bush'],
    propSlots: [-62, -40, 62, 120, -120, 150],
    propRadius: [1.75, 2.15],
    propCount: [2, 3],
    flagChance: 0.5,
    glows: ['warm'],
    names: ['{place} Windmill', '{place} Mill', 'The {place} Windmill'],
  },
  'cottage-village': {
    walls: ['plaster', 'whitewash', 'brick', 'stone'],
    roofs: ['gable', 'thatch', 'hip'],
    count: [2, 4],
    variants: 3,
    props: ['fence', 'flowerbed', 'bench', 'lantern', 'bush', 'signpost', 'woodpile'],
    propSlots: [-50, 0, 50, 140, -140],
    propRadius: [1.95, 2.15],
    propCount: [2, 3],
    flagChance: 0.15,
    glows: ['warm'],
    names: ['{place} Green', '{place} Cottages', '{place} Village', 'Little {place}'],
  },
  barn: {
    walls: ['painted', 'timber', 'brick'],
    roofs: ['gambrel', 'gable'],
    count: [1, 2],
    variants: 2,
    props: ['haybales', 'fence', 'cart', 'barrels', 'crates', 'pine'],
    propSlots: [-55, 40, 65, -140, 145],
    propRadius: [1.9, 2.15],
    propCount: [2, 3],
    flagChance: 0.25,
    glows: ['warm'],
    names: ['{place} Farm', '{place} Barn', '{place} Homestead'],
  },
  'clock-tower': {
    walls: ['stone', 'brick', 'plaster', 'marble'],
    roofs: ['hip', 'spire', 'onion', 'dome'],
    count: [1, 2],
    variants: 3,
    props: ['bench', 'lantern', 'flowerbed', 'signpost', 'bush', 'cart'],
    propSlots: [...FRONT_SLOTS],
    propRadius: [1.7, 2.15],
    propCount: [2, 3],
    flagChance: 0.4,
    glows: ['warm'],
    names: ['{place} Clock Tower', 'The {place} Clock', '{place} Town Clock'],
  },
  'village-well': {
    walls: ['stone', 'brick', 'marble'],
    roofs: ['gable', 'cone', 'thatch', 'hip'],
    count: [1, 2],
    variants: 3,
    props: ['bench', 'flowerbed', 'lantern', 'barrels', 'crates', 'cart'],
    propSlots: [-70, -40, 40, 70, 150],
    propRadius: [1.6, 2.1],
    propCount: [2, 3],
    flagChance: 0.3,
    glows: ['warm'],
    names: ['{place} Well', 'The Wishing Well of {place}', '{place} Market'],
  },
  chapel: {
    walls: ['stone', 'whitewash', 'plaster', 'brick'],
    roofs: ['gable'],
    count: [1, 3],
    variants: 3,
    props: ['bench', 'lantern', 'flowerbed', 'pine', 'bush', 'fence'],
    propSlots: [-60, -38, 38, 60, 140, -140],
    propRadius: [1.75, 2.15],
    propCount: [2, 3],
    flagChance: 0,
    glows: ['warm', 'magic'],
    names: ['{place} Chapel', 'St {place} Chapel', 'The {place} Kirk'],
  },
  lighthouse: {
    walls: ['whitewash', 'plaster', 'stone'],
    roofs: ['dome', 'cone'],
    count: [2, 4],
    variants: 2,
    props: ['rocks', 'barrels', 'bench', 'lantern', 'crates'],
    propSlots: [-60, -30, 30, 60, 130],
    propRadius: [1.2, 1.45],
    propCount: [1, 3],
    flagChance: 0.35,
    glows: ['warm'],
    names: ['{place} Lighthouse', 'The {place} Light', '{place} Beacon'],
  },
  watermill: {
    walls: ['stone', 'plaster', 'timber', 'brick'],
    roofs: ['gable', 'thatch', 'hip'],
    count: [8, 12],
    variants: 2,
    props: ['barrels', 'crates', 'fence', 'cart', 'flowerbed', 'bush'],
    propSlots: [-60, -30, -140, 0],
    propRadius: [1.85, 2.15],
    propCount: [1, 3],
    flagChance: 0.2,
    glows: ['warm'],
    names: ['{place} Watermill', '{place} Mill', 'The {place} Wheel'],
  },
  treehouse: {
    walls: ['timber', 'plaster'],
    roofs: ['cone', 'gable', 'thatch'],
    count: [1, 2],
    variants: 3,
    props: ['mushrooms', 'lantern', 'bush', 'crates', 'signpost', 'rocks'],
    propSlots: [-60, -30, 30, 60, 140, -140],
    propRadius: [1.65, 2.15],
    propCount: [2, 3],
    flagChance: 0.4,
    glows: ['warm', 'magic'],
    names: ['{place} Treehouse', 'The {place} Hideout', '{place} Canopy'],
  },
  'stone-bridge': {
    walls: ['stone', 'basalt', 'brick'],
    roofs: ['hip', 'gable', 'cone'],
    count: [1, 3],
    variants: 2,
    props: ['pine', 'rocks', 'lantern', 'bush', 'signpost'],
    propSlots: [-150, 150, -30, 30],
    propRadius: [1.9, 2.15],
    propCount: [1, 3],
    flagChance: 0.3,
    glows: ['warm'],
    names: ['{place} Bridge', 'The Old {place} Bridge', '{place} Crossing'],
  },
  'ranger-lodge': {
    walls: ['timber'],
    roofs: ['gable', 'hip'],
    roofColours: ['#4a5a3c', '#5b4636', '#3f4a59', '#6b4a3a', '#2f4f3f', '#7a3b2e'],
    count: [1, 2],
    variants: 2,
    props: ['woodpile', 'pine', 'barrels', 'lantern', 'mushrooms', 'signpost', 'crates'],
    propSlots: [-62, -40, 40, 62, 140, -140],
    propRadius: [1.85, 2.15],
    propCount: [2, 3],
    flagChance: 0.5,
    glows: ['warm'],
    names: ['{place} Lodge', 'The {place} Ranger Post', '{place} Cabin'],
  },
  pagoda: {
    walls: ['painted', 'timber', 'plaster'],
    roofs: ['curved'],
    count: [3, 5],
    variants: 2,
    props: ['lantern', 'pine', 'rocks', 'bush', 'brazier'],
    propSlots: [...FRONT_SLOTS],
    propRadius: [1.85, 2.15],
    propCount: [2, 3],
    flagChance: 0,
    glows: ['warm', 'jade'],
    names: ['{place} Pagoda', 'The {place} Pagoda', '{place} Temple'],
  },
  'elven-arch': {
    walls: ['marble', 'stone'],
    roofs: ['spire', 'dome'],
    count: [1, 3],
    variants: 2,
    props: ['mushrooms', 'bush', 'crystals', 'lantern', 'rocks'],
    propSlots: [-70, -45, 45, 70],
    propRadius: [1.75, 2.15],
    propCount: [2, 3],
    flagChance: 0.3,
    glows: ['magic', 'jade'],
    names: ['The {place} Arch', '{place} Gate', 'The Arches of {place}'],
  },
  castle: {
    walls: ['stone', 'basalt', 'marble'],
    roofs: ['cone', 'flat', 'spire'],
    count: [2, 4],
    variants: 2,
    props: ['torch', 'crates', 'barrels', 'boulders', 'cart'],
    propSlots: [-20, 20, -95, 95],
    propRadius: [1.95, 2.15],
    propCount: [1, 2],
    flagChance: 0.95,
    glows: ['warm'],
    names: ['Castle {place}', '{place} Castle', 'The {place} Keep'],
  },
  monastery: {
    walls: ['whitewash', 'stone', 'plaster'],
    roofs: ['flat', 'curved', 'hip'],
    count: [2, 3],
    variants: 2,
    props: ['boulders', 'pine', 'brazier', 'rocks', 'lantern'],
    propSlots: [-62, -38, 38, 62],
    propRadius: [1.9, 2.15],
    propCount: [1, 3],
    flagChance: 0.4,
    glows: ['warm', 'jade'],
    names: ['{place} Monastery', 'The {place} Temple', '{place} Abbey'],
  },
  observatory: {
    walls: ['stone', 'plaster', 'marble', 'brick'],
    roofs: ['dome'],
    count: [1, 2],
    variants: 2,
    props: ['boulders', 'crates', 'lantern', 'pine', 'signpost'],
    propSlots: [-60, -35, 35, 60, 150],
    propRadius: [1.9, 2.15],
    propCount: [1, 3],
    flagChance: 0.3,
    glows: ['warm', 'magic'],
    names: ['{place} Observatory', 'The {place} Star Watch', '{place} Stargazer'],
  },
  'wizard-tower': {
    walls: ['stone', 'basalt', 'marble', 'plaster'],
    roofs: ['spire', 'cone'],
    roofColours: ['#4a3b8c', '#6a4c93', '#2f5f9e', '#3f4a59', '#7a2e5a', '#1f5f6b'],
    count: [3, 4],
    variants: 3,
    props: ['crystals', 'mushrooms', 'boulders', 'lantern', 'barrels', 'torch'],
    propSlots: [...FRONT_SLOTS],
    propRadius: [1.6, 2.1],
    propCount: [2, 3],
    flagChance: 0.4,
    glows: ['magic', 'jade', 'warm'],
    names: ['{place} Tower', 'The {place} Sanctum', 'The Spire of {place}'],
  },
  'dwarf-gate': {
    walls: ['stone', 'basalt'],
    roofs: ['flat'],
    count: [2, 4],
    variants: 2,
    props: ['brazier', 'barrels', 'crates', 'boulders', 'cart'],
    propSlots: [-62, -45, 45, 62],
    propRadius: [1.95, 2.15],
    propCount: [1, 3],
    flagChance: 0.4,
    glows: ['warm', 'lava'],
    names: ['The {place} Gate', '{place} Hall', 'The Halls of {place}'],
  },
  'cable-car-station': {
    walls: ['timber', 'stone', 'plaster'],
    roofs: ['gable', 'hip', 'flat'],
    count: [1, 2],
    variants: 2,
    props: ['crates', 'barrels', 'pine', 'boulders', 'signpost', 'snowdrift'],
    propSlots: [-60, -35, 35, 140],
    propRadius: [1.9, 2.15],
    propCount: [1, 3],
    flagChance: 0.5,
    glows: ['warm'],
    names: ['{place} Cable Car', '{place} Lift Station', 'The {place} Ropeway'],
  },
  'rune-circle': {
    walls: ['stone', 'basalt', 'obsidian'],
    roofs: ['flat'],
    count: [5, 9],
    variants: 2,
    props: ['crystals', 'boulders', 'brazier', 'mushrooms', 'snowdrift'],
    propSlots: [-14, 14],
    propRadius: [1.95, 2.15],
    propCount: [1, 2],
    flagChance: 0,
    glows: ['magic', 'jade', 'ice', 'lava'],
    names: ['The {place} Stones', '{place} Rune Circle', 'The Ring of {place}'],
  },
  'volcano-forge': {
    walls: ['basalt'],
    roofs: ['flat', 'gable'],
    count: [1, 3],
    variants: 2,
    props: ['brazier', 'boulders', 'barrels', 'crates', 'rocks'],
    propSlots: [-70, 70, 50],
    propRadius: [2.1, 2.4],
    propCount: [1, 2],
    flagChance: 0.4,
    glows: ['lava'],
    names: ['{place} Forge', 'The {place} Furnace', 'Mount {place}'],
  },
  'ice-palace': {
    walls: ['ice'],
    roofs: ['onion', 'spire', 'cone'],
    roofColours: ICY_ROOFS,
    count: [3, 5],
    variants: 2,
    props: ['crystals', 'snowdrift', 'boulders'],
    propSlots: [-20, 20, -80, 80],
    propRadius: [1.95, 2.15],
    propCount: [1, 3],
    flagChance: 0.6,
    glows: ['ice', 'magic'],
    names: ['The {place} Ice Palace', '{place} Palace', 'The {place} Citadel'],
  },
  'obsidian-spire': {
    walls: ['obsidian', 'basalt'],
    roofs: ['spire'],
    roofColours: ['#2b2533', '#3a2c48', '#4a2a2a', '#1f2430'],
    count: [3, 6],
    variants: 2,
    props: ['crystals', 'boulders', 'brazier', 'rocks'],
    propSlots: [-60, -35, 35, 60, 150],
    propRadius: [1.9, 2.15],
    propCount: [1, 3],
    flagChance: 0,
    glows: ['lava', 'magic', 'ice'],
    names: ['The {place} Spire', '{place} Needle', 'The Shard of {place}'],
  },
  'frost-lighthouse': {
    walls: ['whitewash', 'stone', 'ice'],
    roofs: ['dome', 'cone'],
    roofColours: ['#2f5f9e', '#c0392b', '#3f4a59', '#7fb8de', '#1f5f6b'],
    count: [2, 4],
    variants: 2,
    props: ['snowdrift', 'crystals', 'barrels', 'rocks', 'lantern'],
    propSlots: [-60, -30, 30, 60, 140],
    propRadius: [1.2, 1.45],
    propCount: [2, 3],
    flagChance: 0.35,
    glows: ['ice', 'warm'],
    names: ['{place} Frost Light', 'The {place} Lighthouse', '{place} Ice Beacon'],
  },
  'dragon-shrine': {
    walls: ['painted', 'basalt', 'obsidian'],
    roofs: ['curved'],
    count: [1, 2],
    variants: 3,
    props: ['brazier', 'boulders', 'crystals', 'lantern'],
    propSlots: [-62, 62, -40, 40],
    propRadius: [1.95, 2.15],
    propCount: [1, 2],
    flagChance: 0,
    glows: ['lava', 'jade', 'magic', 'ice'],
    names: ['The {place} Dragon Shrine', '{place} Wyrm Shrine', 'The Shrine of {place}'],
  },
};

// --- Place names ---------------------------------------------------------------------------

const PLACE_PARTS: Record<TierId, { first: readonly string[]; last: readonly string[] }> = {
  easy: {
    first: [
      'Bramble',
      'Honey',
      'Clover',
      'Butter',
      'Apple',
      'Thistle',
      'Meadow',
      'Daisy',
      'Willow',
      'Barley',
      'Pepper',
      'Hazel',
      'Primrose',
      'Bluebell',
      'Puddle',
      'Tumble',
      'Marigold',
      'Poppy',
      'Cherry',
      'Plum',
    ],
    last: [
      'wick',
      'ford',
      'dale',
      'combe',
      'field',
      'ton',
      'hollow',
      'stead',
      'bury',
      'well',
      'mere',
      'cott',
      'brook',
      'thorpe',
    ],
  },
  medium: {
    first: [
      'Fern',
      'Moss',
      'Alder',
      'Oak',
      'Birch',
      'Rowan',
      'Elder',
      'Bracken',
      'Mistle',
      'Larch',
      'Otter',
      'Heron',
      'Lichen',
      'Sorrel',
      'Hollin',
      'Badger',
      'Wren',
      'Thorn',
      'Silver',
      'Amber',
    ],
    last: [
      'glen',
      'wood',
      'shade',
      'mere',
      'vale',
      'holt',
      'dell',
      'run',
      'weir',
      'grove',
      'reach',
      'bank',
      'water',
      'hythe',
    ],
  },
  hard: {
    first: [
      'Grey',
      'Storm',
      'Iron',
      'Eagle',
      'High',
      'Crag',
      'Granite',
      'Raven',
      'Cloud',
      'Thunder',
      'Flint',
      'Slate',
      'Wolf',
      'Kestrel',
      'Summit',
      'Hawk',
      'Copper',
      'Stone',
      'Gale',
      'Bright',
    ],
    last: [
      'peak',
      'crag',
      'horn',
      'spire',
      'gard',
      'fell',
      'tor',
      'holm',
      'watch',
      'hold',
      'crest',
      'pike',
      'mont',
      'helm',
    ],
  },
  extreme: {
    first: [
      'Ember',
      'Cinder',
      'Frost',
      'Rime',
      'Blaze',
      'Glacier',
      'Sulphur',
      'Pyre',
      'Shiver',
      'Magma',
      'Winter',
      'Hoar',
      'Scorch',
      'Brimstone',
      'Ash',
      'Sleet',
      'Smoulder',
      'Gloom',
      'Dread',
      'Storm',
    ],
    last: [
      'fang',
      'maw',
      'reach',
      'heart',
      'hollow',
      'waste',
      'gate',
      'fall',
      'scar',
      'deep',
      'veil',
      'rift',
      'crown',
      'ward',
    ],
  },
};

function placeName(rng: Rng, tier: TierId): string {
  const parts = PLACE_PARTS[tier];
  for (;;) {
    const a = rng.pick(parts.first);
    const b = rng.pick(parts.last);
    // Avoid doubled letters at the join and echoes like "Ashash".
    if (a[a.length - 1]!.toLowerCase() === b[0] || a.toLowerCase().includes(b)) continue;
    return a + b;
  }
}

// --- Generation ----------------------------------------------------------------------------

function tierOf(level: number): TierId {
  const t = TIERS.find((x) => level >= x.first && level <= x.last);
  if (!t) throw new RangeError(`No tier for level ${level}`);
  return t.id;
}

export function archetypesForTier(tier: TierId): LandmarkArchetype[] {
  return ARCHETYPES.filter((a) => a.tiers.includes(tier));
}

/**
 * Archetype of every level in order. Each region draws from shuffled bags of its archetypes and
 * never repeats one of the last three stops, so neighbouring stops always differ.
 */
function archetypeSequence(): ArchetypeId[] {
  const out: ArchetypeId[] = [];
  for (const tier of TIERS) {
    const rng = createRng(`spot-the-difference/landmark-order/${tier.id}`);
    const pool = archetypesForTier(tier.id).map((a) => a.id);
    let bag: ArchetypeId[] = [];
    for (let level = tier.first; level <= tier.last; level++) {
      if (bag.length === 0) bag = rng.shuffle(pool);
      const recent = out.slice(-Math.min(3, pool.length - 1));
      let i = bag.findIndex((id) => !recent.includes(id));
      if (i < 0) {
        // Every item left in the bag is recent: start a fresh bag instead.
        bag = bag.concat(rng.shuffle(pool));
        i = bag.findIndex((id) => !recent.includes(id));
      }
      out.push(bag.splice(i, 1)[0]!);
    }
  }
  return out;
}

function signature(p: LandmarkParams): string {
  return [
    p.archetype,
    p.wall.colour,
    p.roof.style,
    p.roof.colour,
    p.count,
    p.variant,
    p.flag?.colour ?? '-',
  ].join('|');
}

function generate(
  level: number,
  archetype: ArchetypeId,
  rng: Rng,
  usedNames: Set<string>,
): LandmarkParams {
  const tier = tierOf(level);
  const spec = SPECS[archetype];
  const wallMaterial = rng.pick(spec.walls);
  const roofStyle = rng.pick(spec.roofs);
  const slots = rng.shuffle(spec.propSlots);
  const kinds = rng.shuffle(spec.props);
  const propCount = rng.int(
    spec.propCount[0],
    Math.min(spec.propCount[1], slots.length, kinds.length),
  );
  const props: LandmarkProp[] = [];
  for (let i = 0; i < propCount; i++) {
    props.push({
      kind: kinds[i]!,
      angle: round(slots[i]! + rng.range(-6, 6), 1),
      radius: round(rng.range(spec.propRadius[0], spec.propRadius[1]), 2),
      turn: round(rng.range(-Math.PI, Math.PI), 2),
    });
  }
  const flagColour = rng.pick(FLAG_COLOURS);
  const flag = rng.chance(spec.flagChance)
    ? {
        shape: rng.pick(['pennant', 'swallowtail', 'banner'] as const),
        colour: flagColour,
        stripe: rng.pick(FLAG_COLOURS.filter((c) => c !== flagColour)),
      }
    : null;
  let name = '';
  for (let attempt = 0; !name || usedNames.has(name); attempt++) {
    name = rng.pick(spec.names).replace('{place}', placeName(rng, tier));
    if (attempt > 200) throw new Error(`Could not name landmark ${level}`);
  }
  return {
    level,
    name,
    archetype,
    tier,
    detailSeed: rng.int(1, 2 ** 31 - 1),
    scale: round(rng.range(0.92, 1.06), 3),
    yaw: round(rng.range(-0.38, 0.38), 3),
    width: round(rng.range(0.86, 1.14), 3),
    depth: round(rng.range(0.86, 1.14), 3),
    height: round(rng.range(0.85, 1.18), 3),
    count: rng.int(spec.count[0], spec.count[1]),
    variant: rng.int(0, spec.variants - 1),
    wall: { material: wallMaterial, colour: rng.pick(WALL_COLOURS[wallMaterial]) },
    roof: { style: roofStyle, colour: rng.pick(spec.roofColours ?? ROOF_COLOURS[roofStyle]) },
    trim: rng.pick(TRIM_COLOURS),
    accent: rng.pick(ACCENT_COLOURS),
    metal: rng.pick(METAL_COLOURS),
    glow: rng.pick(spec.glows),
    flag,
    props,
  };
}

let table: LandmarkParams[] | null = null;

function landmarkTable(): LandmarkParams[] {
  if (table) return table;
  const sequence = archetypeSequence();
  const usedNames = new Set<string>();
  const usedSignatures = new Set<string>();
  const out: LandmarkParams[] = [];
  for (let level = 1; level <= LEVEL_COUNT; level++) {
    const base = createRng(`spot-the-difference/landmark/${level}`);
    let params = generate(level, sequence[level - 1]!, base, usedNames);
    // Re-draw (from an independent stream) in the rare case the colour/style signature repeats,
    // so no two stops look alike even at a glance (JM2).
    for (let retry = 1; usedSignatures.has(signature(params)); retry++) {
      if (retry > 50) throw new Error(`Could not make landmark ${level} unique`);
      params = generate(level, sequence[level - 1]!, base.fork(`retry-${retry}`), usedNames);
    }
    usedNames.add(params.name);
    usedSignatures.add(signature(params));
    out.push(params);
  }
  table = out;
  return out;
}

/** Landmark parameters for a level (1–200). Deterministic and seeded by the level number. */
export function landmarkParams(level: number): LandmarkParams {
  if (!Number.isInteger(level) || level < 1 || level > LEVEL_COUNT)
    throw new RangeError(`No landmark for level ${level}`);
  return landmarkTable()[level - 1]!;
}

/** Human-readable, unique landmark name for stop cards and the Level list. */
export function landmarkName(level: number): string {
  return landmarkParams(level).name;
}

/** The archetype definition for a level's landmark. */
export function landmarkArchetype(level: number): LandmarkArchetype {
  const id = landmarkParams(level).archetype;
  return ARCHETYPES.find((a) => a.id === id)!;
}
