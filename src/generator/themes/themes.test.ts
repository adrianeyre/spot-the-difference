import { describe, expect, it } from 'vitest';
import { relativeLuminance } from '../../design/contrast';
import { THEME_ART } from '../../scene/themes/all';
import { LEVEL_COUNT, THEME_ORDER } from '../constants';
import { generateLevel } from '../level';
import { THEMES } from '.';

/**
 * Kinds whose palette predates the luminance-spread rule. Large colour changes on these fall back
 * to shiftLuminance(), which still meets L7.
 */
describe.each(THEME_ORDER)('theme %s', (id) => {
  const theme = THEMES[id];
  const art = THEME_ART[id];

  it('is its own theme', () => {
    expect(theme.id).toBe(id);
    if (id !== 'park') expect(theme).not.toBe(THEMES.park);
  });

  it('has a draw function for every kind, and unique kind ids', () => {
    const kinds = theme.kinds.map((k) => k.id);
    expect(kinds.filter((k) => !art.draw[k])).toEqual([]);
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it('has enough kinds, with enough asymmetric ones', () => {
    expect(theme.kinds.length).toBeGreaterThanOrEqual(14);
    expect(theme.kinds.filter((k) => k.asymmetric).length).toBeGreaterThanOrEqual(6);
  });

  it('has plenty of ground kinds, something in the sky, and living things', () => {
    expect(theme.kinds.filter((k) => k.zone !== 'sky').length).toBeGreaterThanOrEqual(12);
    expect(theme.kinds.filter((k) => k.zone !== 'ground').length).toBeGreaterThanOrEqual(2);
    for (const k of theme.kinds) {
      expect(k.scale).toBeGreaterThan(0);
      expect(k.variants).toBeGreaterThanOrEqual(1);
    }
  });

  it.each(theme.kinds.map((k) => [k.id, k] as const))('kind %s has usable colours', (_, kind) => {
    expect(kind.palette.length).toBeGreaterThan(0);
    expect(kind.accents.length).toBeGreaterThan(0);
    const lums = kind.palette.map(relativeLuminance);
    expect(Math.max(...lums) - Math.min(...lums)).toBeGreaterThanOrEqual(0.2);
    // Accents draw details on top of the main colour, so they must never equal it.
    const palette = new Set(kind.palette.map((c) => c.toLowerCase()));
    expect(kind.accents.filter((c) => palette.has(c.toLowerCase()))).toEqual([]);
  });
});

describe('level generation with every theme', () => {
  it('generates all levels', () => {
    for (let level = 1; level <= LEVEL_COUNT; level++) {
      const l = generateLevel(level);
      const kinds = new Set(THEMES[l.theme].kinds.map((k) => k.id));
      expect(l.original.objects.every((o) => kinds.has(o.kind))).toBe(true);
      expect(l.differences.length).toBeGreaterThan(0);
    }
  });
});
