import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { relativeLuminance } from '../../design/contrast';
import { beach } from '../../generator/themes/beach';
import { farm } from '../../generator/themes/farm';
import { FIGURE_KINDS } from '../../generator/themes/figures';
import type { ThemeDef } from '../../generator/themes/types';
import { underwater } from '../../generator/themes/underwater';
import { FIGURE_ART } from '../figures';
import type { ThemeArt } from '../types';
import { beachArt } from './beach';
import { farmArt } from './farm';
import { underwaterArt } from './underwater';

const FIGURE_IDS = new Set<string>(Object.keys(FIGURE_KINDS));
const FIGURE_DRAWS = new Set<string>(Object.keys(FIGURE_ART));

const CASES: ReadonlyArray<readonly [string, ThemeDef, ThemeArt, 'sky' | 'any']> = [
  ['beach', beach, beachArt, 'sky'],
  ['farm', farm, farmArt, 'sky'],
  ['underwater', underwater, underwaterArt, 'any'],
];

/** Element count of a rendered object, excluding the wrapping <svg>. */
const elements = (container: HTMLElement) => container.querySelectorAll('svg *').length;

describe.each(CASES)('%s theme', (_, theme, art, upper) => {
  const own = theme.kinds.filter((k) => !FIGURE_IDS.has(k.id));

  it('has art for every kind and a kind for every own drawing', () => {
    for (const k of theme.kinds) expect(art.draw[k.id], k.id).toBeTypeOf('function');
    const kinds = new Set(theme.kinds.map((k) => k.id));
    const orphans = Object.keys(art.draw).filter((id) => !kinds.has(id) && !FIGURE_DRAWS.has(id));
    expect(orphans).toEqual([]);
    expect(new Set(theme.kinds.map((k) => k.id)).size).toBe(theme.kinds.length);
  });

  it('has at least 14 kinds of its own', () => {
    expect(own.length).toBeGreaterThanOrEqual(14);
  });

  it(`has at least 3 own '${upper}' and 3 own 'ground' kinds`, () => {
    expect(own.filter((k) => k.zone === upper).length).toBeGreaterThanOrEqual(3);
    expect(own.filter((k) => k.zone === 'ground').length).toBeGreaterThanOrEqual(3);
  });

  it.each(own.map((k) => [k.id, k] as const))('%s has usable colours', (_, kind) => {
    const lums = kind.palette.map(relativeLuminance);
    expect(Math.max(...lums) - Math.min(...lums)).toBeGreaterThanOrEqual(0.2);
    const palette = new Set(kind.palette.map((c) => c.toLowerCase()));
    expect(kind.accents.filter((c) => palette.has(c.toLowerCase()))).toEqual([]);
    expect(kind.scale).toBeGreaterThan(0);
    expect(kind.variants).toBeGreaterThanOrEqual(1);
  });

  it.each(own.map((k) => [k.id, k] as const))(
    '%s renders every variant, changes with the detail toggle and stays small',
    (_, kind) => {
      const draw = art.draw[kind.id]!;
      const c = kind.palette[0]!;
      const a = kind.accents[0]!;
      for (let v = 0; v < kind.variants; v++) {
        const off = render(<svg>{draw({ c, a, d: 0, v })}</svg>).container;
        const on = render(<svg>{draw({ c, a, d: 1, v })}</svg>).container;
        expect(off.innerHTML, `v${v}`).not.toBe('<svg></svg>');
        expect(on.innerHTML, `v${v} detail`).not.toBe(off.innerHTML);
        expect(elements(off), `v${v} d0 elements`).toBeLessThanOrEqual(40);
        expect(elements(on), `v${v} d1 elements`).toBeLessThanOrEqual(40);
      }
    },
  );

  it.each(Array.from({ length: theme.backdrops }, (_, v) => v))('renders backdrop %i', (v) => {
    const { container } = render(<svg>{art.backdrop(v)}</svg>);
    expect(container.querySelector('rect[width="800"][height="600"]')).not.toBeNull();
    expect(elements(container)).toBeGreaterThan(10);
  });
});
