import { DEFAULTS, type AvatarOption, type CategoryId } from './catalogue';
import type { AvatarConfig } from './config';

/**
 * What each avatar-editor option's 3D thumbnail shows (AV5). Pure data, so it's unit-tested
 * without WebGL; `src/three/avatar/thumbnails.ts` renders it.
 *
 * - `figure`: the whole avatar (themes, outfit colours, body shapes, "no accessory").
 * - `head`:   a head-and-shoulders close-up (hair, skin, expressions, facial hair, "no hat").
 * - `eyes`:   a close-up of the eyes (eye colour).
 * - `item`:   the option's own part on its own (headwear, accessories).
 * - `pet`:    the companion on its own.
 */
export type ThumbFocus = 'figure' | 'head' | 'eyes' | 'item' | 'pet';

export interface ThumbRequest {
  /** Cache key: identical keys render identical images. */
  key: string;
  config: AvatarConfig;
  focus: ThumbFocus;
  /** For `item`: the part to show. */
  part?: string;
}

const FOCUS: Record<CategoryId, ThumbFocus> = {
  theme: 'figure',
  palette: 'figure',
  bodyShape: 'figure',
  hairStyle: 'head',
  hairColour: 'head',
  skinTone: 'head',
  expression: 'head',
  facialHair: 'head',
  eyeColour: 'eyes',
  headwear: 'item',
  accessory: 'item',
  pet: 'pet',
};

/** The categories whose look an `item` thumbnail can depend on (material tints). */
const ITEM_TINTS: readonly CategoryId[] = [
  'theme',
  'palette',
  'hairColour',
  'skinTone',
  'eyeColour',
];

/**
 * The thumbnail for an option given the avatar being edited, or null for options with nothing
 * to draw ("no companion"). Unrelated choices are reset to defaults so thumbnails are shared
 * and only re-render when something they show changes.
 */
export function thumbRequest(option: AvatarOption, draft: AvatarConfig): ThumbRequest | null {
  let focus = FOCUS[option.category];
  const config: Record<CategoryId, string> = {
    ...draft,
    [option.category]: option.id,
    pet: DEFAULTS.pet,
  };

  if (option.category === 'pet') {
    if (!option.part) return null;
    return { key: `pet:${option.id}`, config: { ...DEFAULTS, pet: option.id }, focus: 'pet' };
  }

  // Each theme is shown in its own colours, as on the hero selection screen.
  if (option.category === 'theme') config.palette = DEFAULTS.palette;

  // "No hat" and "no accessory" show the avatar without one.
  if (focus === 'item' && !option.part) focus = option.category === 'headwear' ? 'head' : 'figure';

  if (focus === 'item') {
    const item: Record<CategoryId, string> = { ...DEFAULTS };
    for (const c of ITEM_TINTS) item[c] = draft[c];
    item[option.category] = option.id;
    return { key: `item:${option.id}:${signature(item)}`, config: item, focus, part: option.part };
  }

  if (focus === 'head' || focus === 'eyes') {
    // Faces and hair are shown bare-headed, and the accessory never gets in the way.
    if (option.category !== 'headwear') config.headwear = DEFAULTS.headwear;
    config.accessory = DEFAULTS.accessory;
    config.theme = draft.theme;
    // Hair colour needs some hair to show on.
    if (option.category === 'hairColour' && draft.hairStyle === 'hair-bald')
      config.hairStyle = DEFAULTS.hairStyle;
    // Eye colour is shown with open eyes.
    if (focus === 'eyes') {
      config.expression = DEFAULTS.expression;
      config.facialHair = DEFAULTS.facialHair;
    }
    // Things below the neck don't show in a head close-up.
    config.bodyShape = DEFAULTS.bodyShape;
  }

  return { key: `${focus}:${option.id}:${signature(config)}`, config, focus };
}

function signature(config: AvatarConfig): string {
  return Object.keys(DEFAULTS)
    .map((c) => config[c as CategoryId])
    .join(',');
}
