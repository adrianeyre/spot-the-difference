import { render } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { THEME_ORDER } from '../generator/constants';
import { THEMES } from '../generator/themes';
import { generateLevel } from '../generator/level';
import { hashString } from '../generator/hash';
import { IDENTITY_VIEW } from '../generator/view';
import { loadThemeArt } from './themes';
import { THEME_ART } from './themes/all';
import { SceneContent } from './SceneSvg';

const markup = (node: React.ReactNode) => render(<svg>{node}</svg>).container.innerHTML;

/**
 * Classic pictures are byte-identical with the 2.5D view model in place (PRD 0002 V9, ADR-0014).
 * The snapshot holds a hash of the rendered markup of every backdrop and of both images of every
 * Classic level; it was recorded before Perspective mode and must not change.
 */
describe('Classic rendering is unchanged by the view model (V9)', () => {
  beforeAll(async () => {
    await Promise.all(THEME_ORDER.map(loadThemeArt));
  });

  it('renders every backdrop and every Classic level exactly as before', () => {
    const hashes: Record<string, string> = {};
    for (const id of THEME_ORDER) {
      for (let v = 0; v < THEMES[id].backdrops; v++)
        hashes[`backdrop ${id} ${v}`] = hashString(markup(THEME_ART[id].backdrop(v)));
    }
    for (let l = 1; l <= 200; l++) {
      const level = generateLevel(l);
      hashes[`level ${l}`] = hashString(
        markup(
          <>
            <SceneContent scene={level.original} />
            <SceneContent scene={level.altered} />
          </>,
        ),
      );
    }
    expect(hashes).toMatchSnapshot();
  }, 120_000);

  it('renders the identity view exactly as no view at all', () => {
    const level = generateLevel(23);
    expect(markup(<SceneContent scene={level.altered} view={IDENTITY_VIEW} />)).toBe(
      markup(<SceneContent scene={level.altered} />),
    );
  });
});

describe.each(THEME_ORDER)('%s backdrop in a shifted view (V8)', (id) => {
  const layers = {
    sky: 'matrix(1.1 0 0 1 -50 0)',
    far: 'matrix(1.2 0 0 1 -90 0)',
    ground: 'matrix(1 0 0.2 1 -60 0)',
  };

  it.each(Array.from({ length: THEMES[id].backdrops }, (_, v) => v))(
    'variant %i: draws its sky, horizon scenery and ground as separate layers',
    (v) => {
      const art = THEME_ART[id];
      expect(markup(art.backdrop(v, null))).toBe(markup(art.backdrop(v)));
      const { container } = render(<svg>{art.backdrop(v, layers)}</svg>);
      const groups = [...container.querySelectorAll('[data-layer]')];
      expect(groups.map((g) => g.getAttribute('data-layer'))).toEqual(['sky', 'far', 'ground']);
      for (const g of groups) {
        expect(g.getAttribute('transform')).toBe(layers[g.getAttribute('data-layer') as 'sky']);
        expect(g.children.length).toBeGreaterThan(0);
      }
      // Everything drawn is in a layer (only gradient definitions sit outside).
      const root = container.querySelector('svg > g')!;
      for (const child of root.children)
        expect(
          ['defs', 'g'].includes(child.tagName) &&
            (child.tagName === 'defs' || child.hasAttribute('data-layer')),
        ).toBe(true);
    },
  );
});
