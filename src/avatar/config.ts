import {
  CATEGORIES,
  DEFAULTS,
  OPTIONS,
  OPTIONS_BY_ID,
  RETIRED_IDS,
  optionsIn,
  type AvatarOption,
  type CategoryId,
  type Unlock,
} from './catalogue';
import type { SaveData } from '../persistence/schema';
import { completedCount } from '../progress/progression';

/** Version of the stored avatar configuration (AV9). Bump with a migration if the shape changes. */
export const AVATAR_VERSION = 1;

export type AvatarConfig = Readonly<Record<CategoryId, string>>;

/** Stored form (P3, AV9). */
export interface StoredAvatar {
  version: number;
  options: Record<string, string>;
}

/**
 * Reads a stored configuration. Unknown, removed or wrong-category ids fall back to the
 * category default without error (AV9); retired ids map to their replacement.
 */
export function normaliseConfig(stored: StoredAvatar | null | undefined): AvatarConfig {
  const out = { ...DEFAULTS } as Record<CategoryId, string>;
  const options: Record<string, unknown> =
    stored && stored.options && typeof stored.options === 'object' ? stored.options : {};
  for (const c of CATEGORIES) {
    const raw = options[c.id];
    if (typeof raw !== 'string') continue;
    const id = RETIRED_IDS[raw] ?? raw;
    const opt = OPTIONS_BY_ID.get(id);
    if (opt && opt.category === c.id) out[c.id] = id;
  }
  return out;
}

export function toStored(config: AvatarConfig): StoredAvatar {
  return { version: AVATAR_VERSION, options: { ...config } };
}

/** Whether an earned option's milestone has been reached (AV3). Free options always are. */
export function isUnlocked(option: AvatarOption, save: SaveData): boolean {
  const u = option.unlock;
  if (!u) return true;
  if (u.kind === 'levels') return completedCount(save) >= u.count;
  return save.badges[u.badge] !== undefined;
}

/** "Earn by completing 20 levels" / "Earn the Explorer badge" (AV3). */
export function unlockText(unlock: Unlock, badgeName: (id: string) => string): string {
  return unlock.kind === 'levels'
    ? `Earn by completing ${unlock.count} levels`
    : `Earn by winning the ${badgeName(unlock.badge)} badge`;
}

/**
 * Replaces any option the player can't use (locked earned options) with the category default,
 * so a saved avatar never shows something not yet earned.
 */
export function usableConfig(config: AvatarConfig, save: SaveData): AvatarConfig {
  const out = { ...config } as Record<CategoryId, string>;
  for (const c of CATEGORIES) {
    const opt = OPTIONS_BY_ID.get(out[c.id]);
    if (!opt || !isUnlocked(opt, save)) out[c.id] = DEFAULTS[c.id];
  }
  return out;
}

/** Random choice per category from the options available to the player (AV4, AV5). */
export function randomConfig(
  save: SaveData,
  random: () => number = Math.random,
  keep: Partial<Record<CategoryId, string>> = {},
): AvatarConfig {
  const out = {} as Record<CategoryId, string>;
  for (const c of CATEGORIES) {
    if (keep[c.id]) {
      out[c.id] = keep[c.id]!;
      continue;
    }
    const pool = optionsIn(c.id).filter((o) => isUnlocked(o, save));
    out[c.id] = pool[Math.floor(random() * pool.length)]?.id ?? DEFAULTS[c.id];
  }
  return out;
}

/**
 * What each theme's hero may wear (AV4): the free options that read as that theme. Categories
 * listed here are picked only from their list; the outfit always uses the theme's own colours.
 * Without this a hero could be given another theme's hat, so a Wizard turned up in a pith helmet.
 * Signature items that must be earned (knight's helm, space helmet, crowns) stay earned.
 */
export const HERO_LOOKS: Readonly<Record<string, Partial<Record<CategoryId, readonly string[]>>>> =
  {
    'theme-wizard': { headwear: ['hat-wizard'], accessory: ['acc-book', 'acc-cape', 'acc-none'] },
    'theme-knight': { headwear: ['hat-none'], accessory: ['acc-cape', 'acc-none'] },
    'theme-pirate': {
      headwear: ['hat-tricorn', 'hat-bandana'],
      accessory: ['acc-eyepatch', 'acc-map', 'acc-none'],
    },
    'theme-explorer': {
      headwear: ['hat-pith'],
      accessory: ['acc-map', 'acc-backpack', 'acc-satchel', 'acc-camera'],
    },
    'theme-ninja': { headwear: ['hat-hood', 'hat-headband'], accessory: ['acc-none'] },
    'theme-astronaut': { headwear: ['hat-none'], accessory: ['acc-backpack', 'acc-none'] },
    'theme-viking': {
      headwear: ['hat-none'],
      accessory: ['acc-cape', 'acc-none'],
      facialHair: ['beard-short', 'beard-full', 'beard-long', 'beard-none'],
    },
    'theme-royal': { headwear: ['hat-none'], accessory: ['acc-cape', 'acc-necklace'] },
    'theme-ranger': { headwear: ['hat-hood'], accessory: ['acc-satchel', 'acc-cape', 'acc-none'] },
    'theme-scientist': {
      headwear: ['hat-none'],
      accessory: ['acc-glasses', 'acc-squareglasses', 'acc-none'],
    },
    'theme-samurai': { headwear: ['hat-headband', 'hat-none'], accessory: ['acc-none'] },
    'theme-detective': {
      headwear: ['hat-fedora', 'hat-bowler'],
      accessory: ['acc-magnifier', 'acc-monocle'],
    },
  };

/**
 * Hero selection: the chosen theme, dressed for it (HERO_LOOKS) in the theme's colours, with
 * everything else (hair, skin, eyes, face, build, companion) randomised from free options.
 */
export function heroConfig(theme: string, random: () => number = Math.random): AvatarConfig {
  const look = HERO_LOOKS[theme] ?? {};
  const out = {} as Record<CategoryId, string>;
  for (const c of CATEGORIES) {
    const ids = look[c.id];
    const pool =
      ids ??
      optionsIn(c.id)
        .filter((o) => !o.unlock)
        .map((o) => o.id);
    out[c.id] = pool[Math.floor(random() * pool.length)] ?? DEFAULTS[c.id];
  }
  out.theme = theme;
  out.palette = 'palette-theme';
  return out;
}

export function optionName(id: string): string {
  return OPTIONS_BY_ID.get(id)?.name ?? id;
}

/** Outfit colours for a configuration: the chosen palette, or the theme's own colours. */
export function outfitColours(config: AvatarConfig): {
  primary: string;
  secondary: string;
  accent: string;
} {
  const palette = OPTIONS_BY_ID.get(config.palette)?.colours;
  const theme = OPTIONS_BY_ID.get(config.theme)?.colours;
  return palette ?? theme ?? { primary: '#777777', secondary: '#555555', accent: '#bbbbbb' };
}

export function colourOf(id: string, fallback = '#888888'): string {
  return OPTIONS_BY_ID.get(id)?.colour ?? fallback;
}

export const EARNED_COUNT = OPTIONS.filter((o) => o.unlock).length;
