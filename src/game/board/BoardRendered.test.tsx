import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { Board, Photo, type BoardArt } from './Board';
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

const art = (onShown = vi.fn()): BoardArt => ({
  original: { under: <Photo level={level} view="original" onShown={onShown} /> },
  altered: { under: <Photo level={level} view="altered" onShown={onShown} /> },
});

describe('Board with a rendered level (PRD 0003 LI1, LI2)', () => {
  it('shows each image as AVIF with a WebP fallback, under the SVG overlay', () => {
    const { container } = render(
      <Board
        level={level}
        art={art()}
        found={new Set([1])}
        feedback={[]}
        hidden={false}
        onClick={vi.fn()}
      />,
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
    // No SVG scene is drawn for a rendered level.
    expect(container.querySelectorAll('svg[data-panel] > :not(g, ellipse)')).toHaveLength(0);
  });

  it('shows the blurred placeholder at once, then the full image over it at its own size (LI2)', () => {
    const onShown = vi.fn();
    const { container } = render(
      <Board
        level={level}
        art={art(onShown)}
        found={new Set()}
        feedback={[]}
        hidden={false}
        onClick={vi.fn()}
      />,
    );
    const [original, altered] = [...container.querySelectorAll('picture')];
    // Until it arrives, the image is hidden over its placeholder; it has its size up front, so
    // nothing moves when it does.
    expect(original).toHaveAttribute('data-loaded', 'false');
    const img = original!.querySelector('img')!;
    expect(img).toHaveAttribute('width', '1600');
    expect(img).toHaveAttribute('height', '1200');
    expect(img).toHaveAttribute('fetchpriority', 'high');
    fireEvent.load(img);
    expect(original).toHaveAttribute('data-loaded', 'true');
    expect(altered).toHaveAttribute('data-loaded', 'false');
    expect(onShown).toHaveBeenCalledWith('original');
    fireEvent.load(altered!.querySelector('img')!);
    expect(onShown).toHaveBeenCalledWith('altered');
    expect(onShown).toHaveBeenCalledTimes(2);
  });

  it('asks for an image only once it may load; until then its placeholder shows (N4)', () => {
    const onSettled = vi.fn();
    const props = { level, view: 'altered' as const, onSettled };
    const { container, rerender } = render(<Photo {...props} load={false} />);
    const picture = container.querySelector('picture')!;
    expect(picture.querySelector('img, source')).toBeNull();
    expect(picture.getAttribute('style')).toContain('data:image/webp;base64,AAAA');
    rerender(<Photo {...props} load />);
    // A failed image settles too, so nothing waits on it for ever.
    fireEvent.error(picture.querySelector('img')!);
    expect(onSettled).toHaveBeenCalledWith('altered');
    expect(picture).toHaveAttribute('data-loaded', 'false');
  });
});
