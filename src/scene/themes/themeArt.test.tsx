import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { THEME_ORDER } from '../../generator/constants';
import { THEMES } from '../../generator/themes';
import { THEME_ART } from './all';

describe.each(THEME_ORDER)('%s art', (id) => {
  const art = THEME_ART[id];
  const theme = THEMES[id];

  it.each(theme.kinds.map((k) => [k.id, k] as const))(
    '%s changes with the detail toggle',
    (kindId, kind) => {
      const draw = art.draw[kindId]!;
      const c = kind.palette[0]!;
      const a = kind.accents[0]!;
      const off = render(<svg>{draw({ c, a, d: 0, v: 0 })}</svg>).container.innerHTML;
      const on = render(<svg>{draw({ c, a, d: 1, v: 0 })}</svg>).container.innerHTML;
      expect(off).not.toBe('');
      expect(on).not.toBe(off);
    },
  );

  it.each(Array.from({ length: theme.backdrops }, (_, v) => v))('renders backdrop %i', (v) => {
    const { container } = render(<svg>{art.backdrop(v)}</svg>);
    expect(container.querySelector('svg')!.children.length).toBeGreaterThan(0);
    expect(container.querySelector('rect[width="800"][height="600"]')).not.toBeNull();
  });
});
