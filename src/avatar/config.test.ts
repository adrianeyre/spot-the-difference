import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptySave, type SaveData } from '../persistence/schema';
import { BADGES_BY_ID } from '../badges/badges';
import {
  CATEGORIES,
  DEFAULTS,
  OPTIONS,
  OPTIONS_BY_ID,
  optionsIn,
  type CategoryId,
} from './catalogue';
import {
  AVATAR_VERSION,
  EARNED_COUNT,
  HERO_LOOKS,
  heroConfig,
  isUnlocked,
  normaliseConfig,
  outfitColours,
  randomConfig,
  toStored,
  unlockText,
  usableConfig,
} from './config';

const COUNTS = {
  theme: 12,
  hairStyle: 30,
  hairColour: 20,
  skinTone: 12,
  eyeColour: 10,
  expression: 12,
  facialHair: 15,
  headwear: 25,
  accessory: 30,
  palette: 20,
  bodyShape: 6,
  pet: 24,
};

function completed(n: number): SaveData {
  const s = emptySave(1);
  const levels: SaveData['levels'] = {};
  for (let l = 1; l <= n; l++)
    levels[l] = {
      completed: true,
      bestScore: 100,
      stars: 1,
      fingerprint: null,
      fewestMisses: 1,
      fastestSeconds: 50,
    };
  return { ...s, levels };
}

describe('avatar catalogue (AV2, AV3)', () => {
  it('has 216 options across 12 categories with the PRD counts', () => {
    expect(OPTIONS).toHaveLength(216);
    expect(CATEGORIES).toHaveLength(12);
    for (const [cat, n] of Object.entries(COUNTS))
      expect(optionsIn(cat as never), cat).toHaveLength(n);
  });

  it('has unique, stable ids', () => {
    expect(new Set(OPTIONS.map((o) => o.id)).size).toBe(216);
    for (const o of OPTIONS) expect(o.id).toMatch(/^[a-z]+-[a-z0-9]+$/);
  });

  it('lists the twelve themes, all free (AV2, AV3)', () => {
    expect(optionsIn('theme').map((o) => o.name)).toEqual([
      'Wizard',
      'Knight',
      'Pirate',
      'Explorer',
      'Ninja',
      'Astronaut',
      'Viking',
      'Royal',
      'Ranger',
      'Scientist',
      'Samurai',
      'Detective',
    ]);
    expect(optionsIn('theme').every((o) => !o.unlock)).toBe(true);
  });

  it('has about 50 earned options, none of them themes, each mapped to a real milestone', () => {
    expect(EARNED_COUNT).toBeGreaterThanOrEqual(45);
    expect(EARNED_COUNT).toBeLessThanOrEqual(55);
    for (const o of OPTIONS.filter((x) => x.unlock)) {
      expect(o.category).not.toBe('theme');
      const u = o.unlock!;
      if (u.kind === 'badge') expect(BADGES_BY_ID.has(u.badge), `${o.id} → ${u.badge}`).toBe(true);
      else expect(u.count).toBeGreaterThan(0);
    }
  });

  it('defaults are free options of the right category', () => {
    for (const c of CATEGORIES) {
      const o = OPTIONS_BY_ID.get(DEFAULTS[c.id])!;
      expect(o.category).toBe(c.id);
      expect(o.unlock).toBeUndefined();
    }
  });

  it('every mesh option has a built part file (ADR-0008)', () => {
    const manifest = JSON.parse(
      readFileSync(join(__dirname, '../../public/assets/avatar/manifest.json'), 'utf8'),
    ) as { parts: Record<string, { bones: string[] }> };
    for (const o of OPTIONS.filter((x) => x.part)) {
      expect(manifest.parts[o.part!], o.id).toBeDefined();
      expect(existsSync(join(__dirname, `../../public/assets/avatar/parts/${o.part}.glb`))).toBe(
        true,
      );
    }
  });
});

describe('avatar configuration persistence (AV9)', () => {
  it('round-trips a configuration as option ids with a schema version', () => {
    const cfg = heroConfig('theme-pirate', () => 0.5);
    const stored = toStored(cfg);
    expect(stored.version).toBe(AVATAR_VERSION);
    expect(normaliseConfig(JSON.parse(JSON.stringify(stored)))).toEqual(cfg);
  });

  it('falls back to defaults for unknown, removed or wrong-category ids', () => {
    const cfg = normaliseConfig({
      version: 1,
      options: {
        theme: 'theme-dragonrider',
        hairStyle: 'hat-tophat',
        pet: 'pet-cat',
        skinTone: 42 as never,
      },
    });
    expect(cfg.theme).toBe(DEFAULTS.theme);
    expect(cfg.hairStyle).toBe(DEFAULTS.hairStyle);
    expect(cfg.skinTone).toBe(DEFAULTS.skinTone);
    expect(cfg.pet).toBe('pet-cat');
  });

  it('copes with missing or malformed data', () => {
    expect(normaliseConfig(null)).toEqual(DEFAULTS);
    expect(normaliseConfig({ version: 9, options: null as never })).toEqual(DEFAULTS);
  });
});

describe('earned options (AV3, AV5)', () => {
  const mohawk = OPTIONS_BY_ID.get('hair-mohawk')!; // 20 levels
  const crown = OPTIONS_BY_ID.get('hat-platinumcrown')!; // badge tier-extreme

  it('unlocks level milestones as soon as they are reached, and keeps them', () => {
    expect(isUnlocked(mohawk, completed(19))).toBe(false);
    expect(isUnlocked(mohawk, completed(20))).toBe(true);
    expect(isUnlocked(mohawk, completed(150))).toBe(true);
  });

  it('unlocks badge milestones when the badge is earned', () => {
    const s = emptySave(1);
    expect(isUnlocked(crown, s)).toBe(false);
    expect(
      isUnlocked(crown, { ...s, badges: { 'tier-extreme': { earnedAt: 'x', seen: true } } }),
    ).toBe(true);
  });

  it('describes how to earn', () => {
    expect(unlockText(mohawk.unlock!, () => '')).toBe('Earn by completing 20 levels');
    expect(unlockText(crown.unlock!, () => 'Volcano Conqueror')).toBe(
      'Earn by winning the Volcano Conqueror badge',
    );
  });

  it('never randomises a locked option', () => {
    const s = emptySave(1);
    for (let i = 0; i < 200; i++) {
      const cfg = randomConfig(s, Math.random);
      for (const id of Object.values(cfg))
        expect(isUnlocked(OPTIONS_BY_ID.get(id)!, s), id).toBe(true);
    }
  });

  it('randomises only free options in hero selection, keeping the theme', () => {
    for (let i = 0; i < 100; i++) {
      const cfg = heroConfig('theme-ninja');
      expect(cfg.theme).toBe('theme-ninja');
      for (const id of Object.values(cfg))
        expect(OPTIONS_BY_ID.get(id)!.unlock, id).toBeUndefined();
    }
  });

  it('dresses each hero for its theme: theme colours and only that theme’s hats and accessories', () => {
    for (const theme of optionsIn('theme')) {
      const look = HERO_LOOKS[theme.id];
      expect(look, theme.id).toBeDefined();
      for (let i = 0; i < 50; i++) {
        const cfg = heroConfig(theme.id);
        expect(cfg.palette, theme.id).toBe('palette-theme');
        for (const [category, pool] of Object.entries(look!))
          expect(pool, `${theme.id} ${category}`).toContain(cfg[category as CategoryId]);
      }
    }
  });

  it('lists only real, free options in the right category for every hero look', () => {
    for (const [theme, look] of Object.entries(HERO_LOOKS))
      for (const [category, pool] of Object.entries(look))
        for (const id of pool!) {
          const opt = OPTIONS_BY_ID.get(id);
          expect(opt?.category, `${theme} ${id}`).toBe(category);
          expect(opt?.unlock, `${theme} ${id}`).toBeUndefined();
        }
  });

  it('never gives the wizard an explorer’s pith helmet, or anyone else the wizard hat', () => {
    for (let i = 0; i < 100; i++) {
      expect(heroConfig('theme-wizard').headwear).toBe('hat-wizard');
      for (const theme of optionsIn('theme'))
        if (theme.id !== 'theme-wizard')
          expect(heroConfig(theme.id).headwear, theme.id).not.toBe('hat-wizard');
    }
  });

  it('swaps locked options for defaults when shown', () => {
    const cfg = { ...DEFAULTS, hairStyle: 'hair-mohawk' };
    expect(usableConfig(cfg, emptySave(1)).hairStyle).toBe(DEFAULTS.hairStyle);
    expect(usableConfig(cfg, completed(20)).hairStyle).toBe('hair-mohawk');
  });

  it('uses theme colours unless a palette is chosen', () => {
    const theme = OPTIONS_BY_ID.get('theme-royal')!.colours;
    expect(outfitColours({ ...DEFAULTS, theme: 'theme-royal' })).toEqual(theme);
    expect(outfitColours({ ...DEFAULTS, theme: 'theme-royal', palette: 'palette-forest' })).toEqual(
      OPTIONS_BY_ID.get('palette-forest')!.colours,
    );
  });
});
