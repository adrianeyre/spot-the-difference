import { describe, expect, it } from 'vitest';
import { fitPanels } from './layout';

describe('fitPanels (B1–B3)', () => {
  it('fits two 4:3 panels side by side on landscape', () => {
    const { w, h } = fitPanels(1200, 500, true);
    expect(w * 2 + 12).toBeLessThanOrEqual(1200);
    expect(h).toBeLessThanOrEqual(500);
    expect(w / h).toBeCloseTo(4 / 3, 1);
  });

  it('stacks two panels on portrait', () => {
    const { w, h } = fitPanels(360, 640, false);
    expect(w).toBeLessThanOrEqual(360);
    expect(h * 2 + 12).toBeLessThanOrEqual(640);
  });
});
