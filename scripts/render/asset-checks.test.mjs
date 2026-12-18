import { describe, expect, it } from 'vitest';
import {
  creditsFor,
  declaredManifest,
  forbiddenSiteFiles,
  manifestProblems,
  nonRenderFiles,
  privateFilesInTree,
  privateStoreReport,
  releaseProblems,
  REQUIRED_FIELDS,
  uncreditedAssets,
} from './asset-checks.mjs';
import { readManifest } from './lib.mjs';

const entry = (over = {}) => ({
  id: 'ph:rock',
  name: 'Rock',
  type: 'model',
  store: 'cc0',
  sourceUrl: 'https://polyhaven.com/a/rock',
  author: 'A. Author',
  licence: 'CC0 1.0',
  licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  acquired: '2026-12-15',
  path: 'models/rock.blend',
  sha256: 'abc',
  ...over,
});
const files = (over = {}) => ({
  privateStorePresent: false,
  exists: () => true,
  hash: (a) => a.sha256,
  ...over,
});

describe('manifestProblems', () => {
  it('passes a complete manifest whose assets are all present', () => {
    const manifest = { assets: [entry()] };
    expect(manifestProblems(manifest, new Map([['ph:rock', ['classic-001']]]), files())).toEqual(
      [],
    );
  });

  it('fails naming an asset a scene uses that the manifest lacks, and the levels using it', () => {
    const usedBy = new Map([
      ['ph:rock', ['classic-001']],
      ['ph:bench', ['classic-001', 'classic-002', 'perspective-001', 'perspective-002']],
    ]);
    const problems = manifestProblems({ assets: [entry()] }, usedBy, files());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('ph:bench');
    expect(problems[0]).toContain('4 level(s)');
    expect(problems[0]).toContain('classic-001, classic-002, perspective-001, …');
  });

  it('requires source, author, licence, date acquired and store on every entry', () => {
    for (const field of ['sourceUrl', 'author', 'licence', 'acquired', 'store']) {
      const problems = manifestProblems(
        { assets: [entry({ [field]: undefined })] },
        new Map(),
        files(),
      );
      expect(problems.join('\n')).toContain(field);
    }
    expect(REQUIRED_FIELDS).toEqual(
      expect.arrayContaining(['sourceUrl', 'author', 'licence', 'acquired', 'store']),
    );
  });

  it('rejects an unknown store, a malformed date, a duplicate id and a non-CC0 licence in cc0', () => {
    const problems = manifestProblems(
      {
        assets: [
          entry({ store: 'bought' }),
          entry({ id: 'ph:a', acquired: '15/12/2026' }),
          entry({ id: 'ph:a' }),
          entry({ id: 'ph:b', licence: 'CC-BY 4.0' }),
        ],
      },
      new Map(),
      files(),
    ).join('\n');
    expect(problems).toContain('unknown store "bought"');
    expect(problems).toContain('not a YYYY-MM-DD date');
    expect(problems).toContain('ph:a: listed more than once');
    expect(problems).toContain('ph:b: in the CC0 store but licensed CC-BY 4.0');
  });

  it('fails on a missing or altered CC0 file', () => {
    const missing = manifestProblems(
      { assets: [entry()] },
      new Map(),
      files({ exists: () => false }),
    );
    expect(missing.join()).toContain('missing');
    const altered = manifestProblems({ assets: [entry()] }, new Map(), files({ hash: () => 'x' }));
    expect(altered.join()).toContain('does not match its recorded sha256');
  });

  it('skips private files without the store (forks) but checks them when it is present', () => {
    const priv = entry({ id: 'priv:car', store: 'private', licence: 'Royalty free' });
    const absent = { assets: [priv] };
    expect(manifestProblems(absent, new Map(), files({ exists: () => false }))).toEqual([]);
    expect(
      manifestProblems(
        absent,
        new Map(),
        files({ privateStorePresent: true, exists: () => false }),
      ),
    ).toEqual(['priv:car: private file models/rock.blend is missing (run pnpm render:assets)']);
  });

  it('needs no file for a procedural asset', () => {
    const proc = entry({ id: 'proc:umbrella', store: 'procedural', path: undefined });
    expect(manifestProblems({ assets: [proc] }, new Map(), files({ exists: () => false }))).toEqual(
      [],
    );
  });
});

describe('privateStoreReport', () => {
  const manifest = {
    assets: [
      entry(),
      entry({ id: 'priv:a', store: 'private' }),
      entry({ id: 'priv:b', store: 'private' }),
    ],
  };

  it('reports CC0 only without the store, which is fine unless the store was expected', () => {
    const fork = privateStoreReport(manifest, { present: false, exists: () => false });
    expect(fork.message).toContain('No private asset store');
    expect(fork.problems).toEqual([]);
    const broken = privateStoreReport(manifest, {
      present: false,
      exists: () => false,
      expect: true,
    });
    expect(broken.problems).toEqual([
      'the private asset store was expected but is not checked out',
    ]);
  });

  it('counts readable private assets and, when expected, names each unreadable one', () => {
    const exists = (a) => a.id === 'priv:a';
    const report = privateStoreReport(manifest, { present: true, exists, expect: true });
    expect(report.message).toBe('Private asset store present: 1 of 2 private asset(s) readable.');
    expect(report.readable).toEqual(['priv:a']);
    expect(report.problems).toEqual(['priv:b: models/rock.blend is not readable']);
  });
});

describe('forbiddenSiteFiles', () => {
  it('lets no model, scene or sky file ship except the game’s own avatar and scenery', () => {
    expect(
      forbiddenSiteFiles([
        'index.html',
        'renders/classic/001-a.avif',
        'renders/credits.json',
        'assets/avatar/body.glb',
        'assets/scenery/tree.glb',
        'renders/car.blend',
        'assets/priv/car.FBX',
        'sky.hdr',
        'models/thing.gltf',
      ]),
    ).toEqual(['renders/car.blend', 'assets/priv/car.FBX', 'sky.hdr', 'models/thing.gltf']);
  });
});

describe('nonRenderFiles', () => {
  it('only lets images and their JSON into a render store release', () => {
    expect(
      nonRenderFiles([
        'index.json',
        'classic/001-a.avif',
        'classic/001-a.webp',
        'x.blend',
        't.png',
      ]),
    ).toEqual(['x.blend', 't.png']);
  });
});

describe('creditsFor', () => {
  it('lists each used asset once with its author and licence, sorted by name', () => {
    const manifest = {
      assets: [
        entry({ id: 'ph:z', name: 'Zebra crossing' }),
        entry({ id: 'ph:a', name: 'Anchor', author: 'B' }),
        entry({ id: 'ph:u', name: 'Unused' }),
      ],
    };
    expect(creditsFor(manifest, new Set(['ph:z', 'ph:a']))).toEqual([
      {
        id: 'ph:a',
        name: 'Anchor',
        author: 'B',
        licence: 'CC0 1.0',
        licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        sourceUrl: 'https://polyhaven.com/a/rock',
      },
      expect.objectContaining({ id: 'ph:z', name: 'Zebra crossing', author: 'A. Author' }),
    ]);
  });

  it('refuses to credit an asset the manifest lacks, so no shipped level goes uncredited', () => {
    expect(() => creditsFor({ assets: [entry()] }, new Set(['ph:rock', 'ph:ghost']))).toThrow(
      'No manifest entry to credit: ph:ghost',
    );
  });
});

describe('the asset manifest', () => {
  it('records source, author, licence, date acquired and store for every asset', () => {
    const manifest = readManifest();
    const problems = manifestProblems(manifest, new Map(), {
      privateStorePresent: false,
      exists: () => true,
      hash: (a) => a.sha256,
    });
    expect(problems).toEqual([]);
    expect(manifest.assets.some((a) => a.store === 'private')).toBe(true);
  });
});

describe('uncreditedAssets', () => {
  it('names every asset a shipped level uses that the credits leave out', () => {
    const credits = [{ id: 'ph:rock' }, { id: 'ph:bench' }];
    expect(uncreditedAssets([['ph:rock'], ['ph:bench', 'priv:car', 'ph:tree']], credits)).toEqual([
      'ph:tree',
      'priv:car',
    ]);
    expect(uncreditedAssets([['ph:rock', 'ph:bench']], credits)).toEqual([]);
  });
});

describe('releaseProblems', () => {
  const store = (entries) => [
    { name: 'renders-manifest.json', entries },
    { name: 'renders.tar.gz', entries },
  ];

  it('passes a render store release holding only renders, and a game release with no files', () => {
    const renders = ['index.json', 'credits.json', 'classic/1.json', 'classic/1-original.avif'];
    expect(releaseProblems({ tag: 'renders-20261216-4', assets: store(renders) })).toEqual([]);
    expect(releaseProblems({ tag: 'v1.14.0', assets: [] })).toEqual([]);
  });

  it('names a model or texture in a render store release, and any stray or missing file', () => {
    const assets = [
      ...store(['classic/1.json', 'models/car.blend', 'textures/bark.png']),
      { name: 'car.glb' },
    ];
    expect(releaseProblems({ tag: 'renders-1', assets }).sort()).toEqual([
      'renders-1: car.glb: not a render store file',
      'renders-1: renders-manifest.json holds models/car.blend, which is not a render',
      'renders-1: renders-manifest.json holds textures/bark.png, which is not a render',
      'renders-1: renders.tar.gz holds models/car.blend, which is not a render',
      'renders-1: renders.tar.gz holds textures/bark.png, which is not a render',
    ]);
    expect(releaseProblems({ tag: 'renders-2', assets: [{ name: 'renders.tar.gz' }] })).toEqual([
      'renders-2: renders-manifest.json is missing',
      'renders-2: renders.tar.gz was not inspected',
    ]);
  });

  it("reports any file attached to one of the game's releases", () => {
    expect(releaseProblems({ tag: 'v2.0.0', assets: [{ name: 'site.zip' }] })).toEqual([
      "v2.0.0: site.zip: the game's releases attach no files",
    ]);
  });
});

describe('privateFilesInTree', () => {
  it('finds private-store files by folder, and by content wherever they were copied', () => {
    const tree = [
      { path: 'render/assets/cc0/models/rock.blend', blob: 'b1' },
      { path: 'render/assets/private/models/car.blend', blob: 'b2' },
      { path: 'public/car.blend', blob: 'b3' },
    ];
    expect(privateFilesInTree(tree)).toEqual(['render/assets/private/models/car.blend']);
    expect(privateFilesInTree(tree, new Set(['b3']))).toEqual([
      'render/assets/private/models/car.blend',
      'public/car.blend',
    ]);
    // The same content as a CC0 asset's file, at that asset's path, is published under CC0.
    const cc0 = ['render/assets/cc0/models/rock.blend'];
    expect(privateFilesInTree(tree, new Set(['b1', 'b3']), cc0)).toEqual([
      'render/assets/private/models/car.blend',
      'public/car.blend',
    ]);
  });
});

describe('declaredManifest', () => {
  it('keeps only the entries of the assets a scene declares', () => {
    const manifest = {
      schema: 1,
      assets: [entry({ id: 'ph:rock' }), entry({ id: 'ph:bench' }), entry({ id: 'priv:car' })],
    };
    const m = declaredManifest(manifest, ['ph:bench', 'ph:rock']);
    expect(m.schema).toBe(1);
    expect(m.assets.map((a) => a.id)).toEqual(['ph:rock', 'ph:bench']);
  });
});
