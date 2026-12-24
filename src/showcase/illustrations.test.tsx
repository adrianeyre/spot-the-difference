import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RenderedLevel } from '../realistic/rendered';

/** A rendered level whose Altered hit areas differ from its Original ones. */
function level(mode: 'classic' | 'perspective', n: number): RenderedLevel {
  const image = (view: string) => ({
    avif: `${n}-${view}.avif`,
    webp: `${n}-${view}.webp`,
    placeholder: 'data:image/webp;base64,AAAA',
  });
  const area = (x: number, y: number) => {
    const bounds = { x, y, w: 80, h: 60 };
    return { bounds, hitArea: bounds };
  };
  return {
    schema: 1,
    id: `${mode}-${String(n).padStart(3, '0')}`,
    mode,
    level: n,
    tier: 'easy',
    theme: 'park',
    parTimeSeconds: 60,
    generatorVersion: 1,
    fingerprint: 'fp',
    images: { original: image('original'), altered: image('altered') },
    differences: [0, 1, 2].map((id) => ({
      id,
      objectId: id,
      type: 'swapped' as const,
      kind: 'swap',
      ...area(100 + id * 200, 200),
      altered: area(140 + id * 200, 260),
    })),
  } as unknown as RenderedLevel;
}

const LEVELS = [
  level('classic', 1),
  level('classic', 3),
  level('classic', 12),
  level('perspective', 62),
  level('perspective', 144),
];

function serve(realistic: boolean, up = true) {
  vi.resetModules();
  vi.stubEnv('VITE_REALISTIC_LEVELS', realistic ? '1' : '');
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (!up) return Promise.reject(new TypeError('offline'));
      const l = LEVELS.find((l) => url.endsWith(`/${l.mode}/${l.level}.json`));
      const body = url.endsWith('index.json')
        ? { levels: Object.fromEntries(LEVELS.map((l) => [l.id, {}])) }
        : l;
      return Promise.resolve(new Response(JSON.stringify(body), { status: body ? 200 : 404 }));
    }),
  );
}

beforeEach(() => {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', Observer);
  vi.stubGlobal('IntersectionObserver', Observer);
  // Reduced motion: every stage shows its finished frame.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const sources = (root: Element) =>
  [...root.querySelectorAll('.sd-pic img')].map((i) => i.getAttribute('src'));
const onRings = (root: Element, kind = 'ring') => [
  ...root.querySelectorAll(`.sd-${kind}[data-on="true"]`),
];

describe('illustrations built from the level renders (PRD 0003 LI8)', () => {
  it('Home’s round shows level 12’s images, finished under reduced motion', async () => {
    serve(true);
    const { default: Demo } = await import('./GameplayDemo');
    const { container } = render(<Demo />);
    await waitFor(() =>
      expect(sources(container)).toEqual([
        '/renders/classic/12-original.webp',
        '/renders/classic/12-altered.webp',
      ]),
    );
    expect(container.querySelector('.sd-play__done')).toHaveAttribute('data-on', 'true');
    expect(onRings(container)).toHaveLength(3);
  });

  it('the Perspective tile holds the straight-on image, then the Altered view over it', async () => {
    serve(true);
    const { PerspectiveTile } = await import('./tiles');
    const { container } = render(<PerspectiveTile />);
    await waitFor(() =>
      expect(sources(container)).toEqual([
        '/renders/perspective/144-original.webp',
        '/renders/perspective/144-original.webp',
        '/renders/perspective/144-altered.webp',
      ]),
    );
    expect(container.querySelector('.sd-angle__stack')).toHaveAttribute('data-shifted', 'true');
  });

  it('rings a Perspective object at each image’s own exported hit area', async () => {
    serve(true);
    const { HowToDemo } = await import('./HowToDemos');
    const { container } = render(<HowToDemo step={0} mode="perspective" />);
    await waitFor(() => expect(onRings(container)).toHaveLength(2));
    const at = onRings(container).map((e) => [e.getAttribute('cx'), e.getAttribute('cy')]);
    expect(at).toEqual([
      ['540', '230'],
      ['580', '290'],
    ]);
  });

  it('hints on a Classic level whose images share one hit area', async () => {
    const [shared] = LEVELS;
    const both = shared!.differences;
    shared!.differences = both.map((d) => ({ ...d, altered: undefined }));
    serve(true);
    const { HowToDemo } = await import('./HowToDemos');
    const { container } = render(<HowToDemo step={2} />);
    await waitFor(() => expect(onRings(container, 'hint')).toHaveLength(1));
    expect(onRings(container, 'hint')[0]).toHaveAttribute('cx', '140');
    shared!.differences = both;
  });

  it('a script waits only for the pictures its stage draws', async () => {
    serve(true);
    const { picturesShown, pictureSettled } = await import('./demoLevel');
    const done = vi.fn();
    void picturesShown(LEVELS[0]!, ['altered']).then(done);
    await act(async () => {});
    expect(done).not.toHaveBeenCalled();
    pictureSettled(LEVELS[0]!, 'altered');
    await act(async () => {});
    expect(done).toHaveBeenCalled();
  });

  it('keeps its stage, empty, when the level can’t be loaded', async () => {
    serve(true, false);
    const { NotFoundArt } = await import('./NotFoundArt');
    const { container } = render(<NotFoundArt />);
    await act(async () => {});
    expect(container.querySelector('.ss-stage')).toBeInTheDocument();
    expect(sources(container)).toEqual([]);
  });

  it('a build without realistic levels leaves the level pictures out (RO1)', async () => {
    serve(false);
    const { default: HomeShowcase } = await import('./HomeShowcase');
    const { default: NotFound } = await import('../screens/NotFoundScreen');
    const home = render(<HomeShowcase />).container;
    expect(home.querySelector('.sd-pic, .sd-play, .sd-angle')).toBeNull();
    expect(home).toHaveTextContent('Perspective mode.');
    expect(home).not.toHaveTextContent('Pause demo');
    expect(render(<NotFound />).container.querySelector('.ss-stage')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('crops', () => {
  it('stay 4:3, centred on the difference and inside the picture', async () => {
    const { cropAround } = await import('./demoLevel');
    expect(cropAround({ x: 360, y: 270, w: 80, h: 60 }, 320)).toEqual({
      x: 240,
      y: 180,
      w: 320,
      h: 240,
    });
    expect(cropAround({ x: 760, y: 0, w: 40, h: 40 }, 320)).toMatchObject({ x: 480, y: 0 });
  });
});
