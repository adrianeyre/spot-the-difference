import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A store holding Classic levels 1–3, with one AVIF and one WebP per image. */
function store(): Record<string, unknown> {
  const out: Record<string, unknown> = {
    '/renders/index.json': {
      levels: { 'classic-001': {}, 'classic-002': {}, 'classic-003': {} },
    },
  };
  for (const n of [1, 2, 3]) {
    const image = (view: string) => ({
      avif: `${n}-${view}.avif`,
      webp: `${n}-${view}.webp`,
      placeholder: 'data:image/webp;base64,AAAA',
    });
    out[`/renders/classic/${n}.json`] = {
      schema: 1,
      id: `classic-00${n}`,
      mode: 'classic',
      level: n,
      tier: 'easy',
      theme: 'park',
      parTimeSeconds: 60,
      generatorVersion: 1,
      fingerprint: `fp-${n}`,
      images: { original: image('original'), altered: image('altered') },
      differences: [],
    };
  }
  return out;
}

/** Every URL an image was asked for, and whether the AVIF probe decodes. */
let images: string[] = [];
let avif = true;

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  width = 0;
  fetchPriority = '';
  decoding = '';
  set src(url: string) {
    if (url.startsWith('data:image/avif')) {
      this.width = avif ? 2 : 0;
      queueMicrotask(() => (avif ? this.onload?.() : this.onerror?.()));
      return;
    }
    images.push(url);
    queueMicrotask(() => this.onload?.());
  }
}

async function load() {
  vi.resetModules();
  vi.stubEnv('VITE_REALISTIC_LEVELS', '1');
  return import('./rendered');
}

describe('rendered levels (PRD 0003 LI4)', () => {
  let fetched: string[];
  beforeEach(() => {
    images = [];
    fetched = [];
    avif = true;
    const files = store();
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        fetched.push(url);
        const body = files[url];
        return { ok: body !== undefined, json: async () => body };
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('loads a level the store holds, and none it does not', async () => {
    const r = await load();
    expect((await r.loadRenderedLevel('classic', 2))?.fingerprint).toBe('fp-2');
    expect(await r.loadRenderedLevel('classic', 4)).toBeNull();
    // The index is asked for once, alongside each level's JSON (PRD 0003 N4).
    expect(fetched.filter((u) => u.endsWith('index.json'))).toHaveLength(1);
  });

  it('uses a level’s JSON only if the index lists it', async () => {
    const r = await load();
    vi.mocked(fetch).mockImplementation(async (url) => {
      fetched.push(String(url));
      const body = String(url).endsWith('index.json')
        ? { levels: {} }
        : store()['/renders/classic/2.json'];
      return { ok: true, json: async () => body } as Response;
    });
    expect(await r.loadRenderedLevel('classic', 2)).toBeNull();
  });

  describe('when the connection fails (issue #35)', () => {
    /** Answers from the store, except for the URLs `fail` names. */
    const failing = (fail: (url: string) => 'drop' | number | null) =>
      vi.mocked(fetch).mockImplementation(async (input) => {
        const url = String(input);
        fetched.push(url);
        const how = fail(url);
        if (how === 'drop') throw new TypeError('Failed to fetch');
        const body = store()[url];
        const status = how ?? (body === undefined ? 404 : 200);
        return { ok: status === 200, status, json: async () => body } as Response;
      });

    it.each([
      ['its JSON is dropped', /classic\/2\.json$/, 'drop'],
      ['its JSON is missing, though the index lists it', /classic\/2\.json$/, 404],
      ['the index is dropped', /index\.json$/, 'drop'],
      ['the index’s server fails', /index\.json$/, 503],
    ] as const)('rejects, and asking again tries again: %s', async (_, url, how) => {
      const r = await load();
      failing((u) => (url.test(u) ? how : null));
      await expect(r.loadRenderedLevel('classic', 2)).rejects.toThrow();
      failing(() => null);
      expect((await r.loadRenderedLevel('classic', 2))?.fingerprint).toBe('fp-2');
    });

    it('takes a site with no store as holding no levels', async () => {
      const r = await load();
      failing(() => 404);
      expect(await r.loadRenderedLevel('classic', 2)).toBeNull();
    });

    it('takes a dev server’s index.html for a missing index as no store', async () => {
      const r = await load();
      vi.mocked(fetch).mockImplementation(async () => new Response('<!doctype html>'));
      expect(await r.loadRenderedLevel('classic', 2)).toBeNull();
    });

    it('a prefetch that fails is quiet, and the level still loads when it is opened', async () => {
      const r = await load();
      failing((u) => (u.endsWith('/2.json') ? 'drop' : null));
      await r.prefetchRenderedLevel('classic', 2);
      expect(images).toEqual([]);
      failing(() => null);
      expect((await r.loadRenderedLevel('classic', 2))?.fingerprint).toBe('fp-2');
    });
  });

  it('prefetches only the level asked for: its JSON and both images, in AVIF', async () => {
    const r = await load();
    await r.prefetchRenderedLevel('classic', 2);
    await new Promise((res) => setTimeout(res));
    expect(images.sort()).toEqual([
      '/renders/classic/2-altered.avif',
      '/renders/classic/2-original.avif',
    ]);
    expect(fetched.filter((u) => u.endsWith('.json')).sort()).toEqual([
      '/renders/classic/2.json',
      '/renders/index.json',
    ]);
  });

  it('prefetches WebP where AVIF does not show', async () => {
    avif = false;
    const r = await load();
    await r.prefetchRenderedLevel('classic', 3);
    expect(images.sort()).toEqual([
      '/renders/classic/3-altered.webp',
      '/renders/classic/3-original.webp',
    ]);
  });

  it('warms each level at most once', async () => {
    const r = await load();
    await r.prefetchRenderedLevel('classic', 2);
    await r.prefetchRenderedLevel('classic', 2);
    expect(images).toHaveLength(2);
  });

  it('does nothing with the flag off', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_REALISTIC_LEVELS', '');
    const r = await import('./rendered');
    await r.prefetchRenderedLevel('classic', 2);
    expect(await r.loadRenderedLevel('classic', 2)).toBeNull();
    expect(fetched).toEqual([]);
    expect(images).toEqual([]);
  });

  describe('fingerprints (issue #36, ADR-0003)', () => {
    const indexed = (body: unknown, ok = true) =>
      vi.mocked(fetch).mockImplementation(async () => ({ ok, json: async () => body }) as Response);

    it('are the render store index’s, by mode and level; none for a level it doesn’t hold', async () => {
      const r = await load();
      indexed({
        schema: 1,
        levels: {
          'classic-002': { fingerprint: 'c2' },
          'perspective-117': { fingerprint: 'p117' },
        },
      });
      const fp = await r.renderedFingerprints();
      expect(fp(2, 'classic')).toBe('c2');
      expect(fp(117, 'perspective')).toBe('p117');
      expect(fp(117, 'classic')).toBeUndefined();
      expect(fp(3, 'classic')).toBeUndefined();
    });

    it('are unavailable without an index to check against', async () => {
      let r = await load();
      indexed(null, false);
      await expect(r.renderedFingerprints()).rejects.toThrow();
      r = await load();
      indexed({ schema: 1, levels: {} });
      await expect(r.renderedFingerprints()).rejects.toThrow();
      r = await load();
      vi.mocked(fetch).mockRejectedValue(new Error('offline'));
      await expect(r.renderedFingerprints()).rejects.toThrow();
    });
  });
});
