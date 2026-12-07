import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { relativeLuminance } from '../../design/contrast';
import { FIGURE_KINDS, figureKinds, type FigureKindId } from '../../generator/themes/figures';
import type { DrawProps } from '../types';
import { FIGURE_ART } from '.';

const ids = Object.keys(FIGURE_KINDS) as FigureKindId[];

function draw(id: FigureKindId, p: Partial<DrawProps> = {}) {
  const kind = FIGURE_KINDS[id];
  const props: DrawProps = { c: kind.palette[0]!, a: kind.accents[0]!, d: 0, v: 0, ...p };
  const { container } = render(<svg>{FIGURE_ART[id](props)}</svg>);
  const svg = container.querySelector('svg')!;
  return { html: svg.innerHTML, count: svg.querySelectorAll('*').length };
}

describe('figure kinds', () => {
  it('every kind has art and every drawing has a kind', () => {
    expect(Object.keys(FIGURE_ART).sort()).toEqual([...ids].sort());
    for (const id of ids) expect(FIGURE_KINDS[id].id).toBe(id);
  });

  it.each(ids)('%s palette spans light and dark; accents differ from the palette', (id) => {
    const { palette, accents } = FIGURE_KINDS[id];
    const lum = palette.map(relativeLuminance);
    expect(Math.max(...lum) - Math.min(...lum)).toBeGreaterThanOrEqual(0.2);
    const main = new Set(palette.map((p) => p.toLowerCase()));
    for (const a of accents) expect(main.has(a.toLowerCase())).toBe(false);
  });

  it('figureKinds() picks kinds and overrides weights', () => {
    const kinds = figureKinds('person', 'cow', { cow: 3 });
    expect(kinds.map((k) => k.id)).toEqual(['person', 'cow']);
    expect(kinds[0]).toBe(FIGURE_KINDS.person);
    expect(kinds[1]!.weight).toBe(3);
    expect(FIGURE_KINDS.cow.weight).toBeUndefined();
  });
});

describe.each(ids)('%s art', (id) => {
  const variants = Array.from({ length: FIGURE_KINDS[id].variants }, (_, v) => v);

  it.each(variants)('variant %i renders, stays small and changes with the detail toggle', (v) => {
    const off = draw(id, { v, d: 0 });
    const on = draw(id, { v, d: 1 });
    expect(off.count).toBeGreaterThan(0);
    expect(off.count).toBeLessThanOrEqual(40);
    expect(on.count).toBeLessThanOrEqual(40);
    expect(on.html).not.toBe(off.html);
  });

  it('uses the main colour and every variant looks different', () => {
    const kind = FIGURE_KINDS[id];
    const looks = variants.map((v) => draw(id, { v }).html);
    expect(new Set(looks).size).toBe(variants.length);
    const recoloured = draw(id, { c: kind.palette[1]! }).html;
    expect(recoloured).not.toBe(looks[0]);
    expect(looks[0]).toContain(kind.palette[0]!);
  });
});
