import { describe, expect, it } from 'vitest';
import { colors, contrastPairs } from './tokens';
import { contrastRatio } from './contrast';

describe('design token contrast (WCAG 2.2 AA, PRD H7)', () => {
  it.each(contrastPairs)('$fg on $bg ($use) ≥ $min:1', ({ fg, bg, min }) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(min);
  });

  it('computes known reference ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});
