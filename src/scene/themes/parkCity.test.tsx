import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { relativeLuminance } from '../../design/contrast';
import { city } from '../../generator/themes/city';
import { FIGURE_KINDS } from '../../generator/themes/figures';
import { park } from '../../generator/themes/park';
import type { ThemeDef } from '../../generator/themes/types';
import { FIGURE_ART } from '../figures';
import type { ThemeArt } from '../types';
import { cityArt } from './city';
import { parkArt } from './park';

const isFigure = (id: string) => id in FIGURE_KINDS;

const cases: [string, ThemeDef, ThemeArt][] = [
  ['park', park, parkArt],
  ['city', city, cityArt],
];

describe.each(cases)('%s theme', (_name, theme, art) => {
  const own = theme.kinds.filter((k) => !isFigure(k.id));

  it('has art for every kind and a kind for every own drawing', () => {
    for (const k of theme.kinds) expect(art.draw[k.id], k.id).toBeTypeOf('function');
    const ids = new Set(theme.kinds.map((k) => k.id));
    for (const key of Object.keys(art.draw)) {
      if (!(key in FIGURE_ART)) expect(ids.has(key), key).toBe(true);
    }
  });

  it('has at least 14 own kinds and enough sky and ground kinds', () => {
    expect(own.length).toBeGreaterThanOrEqual(14);
    for (const zone of ['sky', 'ground'] as const) {
      const fitting = theme.kinds.filter((k) => k.zone === zone || k.zone === 'any');
      expect(fitting.length, zone).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(own.map((k) => [k.id, k] as const))(
    '%s has a varied palette and distinct accents',
    (_id, k) => {
      const lum = k.palette.map(relativeLuminance);
      expect(Math.max(...lum) - Math.min(...lum)).toBeGreaterThanOrEqual(0.2);
      const palette = new Set(k.palette.map((c) => c.toLowerCase()));
      for (const a of k.accents) expect(palette.has(a.toLowerCase()), a).toBe(false);
      expect(k.scale).toBeGreaterThan(0);
      expect(k.variants).toBeGreaterThanOrEqual(1);
    },
  );

  it.each(own.map((k) => [k.id, k] as const))(
    '%s renders every variant, compactly, with a visible detail toggle',
    (_id, k) => {
      const draw = art.draw[k.id]!;
      const c = k.palette[0]!;
      const a = k.accents[0]!;
      for (let v = 0; v < k.variants; v++) {
        const off = render(<svg>{draw({ c, a, d: 0, v })}</svg>).container;
        const on = render(<svg>{draw({ c, a, d: 1, v })}</svg>).container;
        expect(off.querySelectorAll('svg *').length, `v${v}`).toBeGreaterThan(0);
        expect(off.querySelectorAll('svg *').length, `v${v} d0`).toBeLessThanOrEqual(40);
        expect(on.querySelectorAll('svg *').length, `v${v} d1`).toBeLessThanOrEqual(40);
        expect(on.innerHTML, `v${v}`).not.toBe(off.innerHTML);
      }
    },
  );

  it.each(Array.from({ length: theme.backdrops }, (_, v) => v))(
    'renders backdrop %i as a full picture',
    (v) => {
      const { container } = render(<svg>{art.backdrop(v)}</svg>);
      expect(container.querySelector('rect[width="800"][height="600"]')).not.toBeNull();
      expect(container.querySelectorAll('svg path').length).toBeGreaterThan(5);
    },
  );
});
