import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { Board } from './Board';
import type { RenderedLevel } from '../../realistic/rendered';

// jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as unknown as typeof ResizeObserver;

const image = (view: string) => ({
  avif: `1-${view}.avif`,
  webp: `1-${view}.webp`,
  placeholder: 'data:image/webp;base64,AAAA',
});

const level: RenderedLevel = {
  schema: 1,
  id: 'classic-001',
  mode: 'classic',
  level: 1,
  tier: 'easy',
  theme: 'park',
  parTimeSeconds: 60,
  generatorVersion: 1,
  fingerprint: 'x',
  images: { original: image('original'), altered: image('altered') },
  differences: [
    {
      id: 1,
      kind: 'add',
      type: 'swapped',
      objectId: 1,
      bounds: { x: 100, y: 100, w: 80, h: 80 },
      hitArea: { x: 84, y: 84, w: 112, h: 112 },
    },
  ],
};

describe('Board with a rendered level (PRD 0003 LI1, LI2)', () => {
  it('shows each image as AVIF with a WebP fallback, under the SVG overlay', () => {
    const { container } = render(
      <Board level={level} found={new Set([1])} feedback={[]} hidden={false} onClick={vi.fn()} />,
    );
    const pictures = container.querySelectorAll('picture');
    expect(pictures).toHaveLength(2);
    const [original, altered] = [...pictures];
    expect(original!.querySelector('source')).toHaveAttribute(
      'srcset',
      '/renders/classic/1-original.avif',
    );
    expect(altered!.querySelector('img')).toHaveAttribute('src', '/renders/classic/1-altered.webp');
    expect(original!.getAttribute('style')).toContain('data:image/webp;base64,AAAA');
    // The overlay still circles finds and takes clicks.
    expect(container.querySelector('[data-panel="altered"] [data-difference="1"]')).not.toBeNull();
    expect(container.querySelectorAll('svg[data-panel]')).toHaveLength(2);
  });
});
