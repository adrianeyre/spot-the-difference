import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { dropLevel, listFiles, storeCredits, storedLevel, verifyFiles } from './store.mjs';

let dir;
afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

function store() {
  dir = mkdtempSync(join(tmpdir(), 'store-'));
  mkdirSync(join(dir, 'classic'));
  const level = (n) => {
    const images = {
      original: { avif: `${n}-original.avif`, webp: `${n}-original.webp` },
      altered: { avif: `${n}-altered.avif`, webp: `${n}-altered.webp` },
    };
    writeFileSync(
      join(dir, 'classic', `${n}.json`),
      JSON.stringify({ renderKey: `key-${n}`, images }),
    );
    for (const i of Object.values(images)) {
      writeFileSync(join(dir, 'classic', i.avif), 'a');
      writeFileSync(join(dir, 'classic', i.webp), 'w');
    }
  };
  level(3);
  level(4);
  return dir;
}

describe('render store', () => {
  it('drops a level that failed: its JSON and images, nothing else', () => {
    const s = store();
    expect(dropLevel(s, 'classic-003')).toBe(true);
    expect(readdirSync(join(s, 'classic')).sort()).toEqual([
      '4-altered.avif',
      '4-altered.webp',
      '4-original.avif',
      '4-original.webp',
      '4.json',
    ]);
    expect(dropLevel(s, 'classic-003')).toBe(false);
    expect(dropLevel(s, 'perspective-010')).toBe(false);
  });

  it('reuses a stored level only with the same render key and all its images', () => {
    const s = store();
    const reused = storedLevel(s, 'classic', 3, 'key-3');
    expect(reused.reuse).toBe(true);
    expect(reused.json.renderKey).toBe('key-3');
    expect(storedLevel(s, 'classic', 3, 'key-other')).toEqual({
      reuse: false,
      why: 'render key changed',
    });
    expect(storedLevel(s, 'classic', 5, 'key-5')).toEqual({
      reuse: false,
      why: 'not in the store',
    });
    expect(storedLevel(s, 'perspective', 3, 'key-3').reuse).toBe(false);
    rmSync(join(s, 'classic', '4-altered.avif'));
    expect(storedLevel(s, 'classic', 4, 'key-4')).toEqual({ reuse: false, why: 'images missing' });
  });

  it('checks a store against its manifest: missing, changed and unlisted files', () => {
    const s = store();
    const manifest = { files: listFiles(s) };
    expect(verifyFiles(s, manifest)).toEqual([]);
    writeFileSync(join(s, 'classic', '4.json'), '{}');
    rmSync(join(s, 'classic', '3-altered.webp'));
    writeFileSync(join(s, 'extra.json'), '{}');
    expect(verifyFiles(s, manifest).sort()).toEqual([
      'classic/3-altered.webp: missing',
      'classic/4.json: hash differs',
      'extra.json: not in the manifest',
    ]);
    expect(existsSync(join(s, 'classic', '3.json'))).toBe(true);
  });

  it('credits every asset of every level in both modes, from the manifest', () => {
    const s = store();
    mkdirSync(join(s, 'perspective'));
    writeFileSync(join(s, 'classic', '3.json'), JSON.stringify({ assets: ['ph:bench', 'ph:sky'] }));
    writeFileSync(join(s, 'perspective', '9.json'), JSON.stringify({ assets: ['bs:people'] }));
    const asset = (id, name) => ({
      id,
      name,
      author: `${name} author`,
      licence: 'CC0 1.0',
      licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
      sourceUrl: `https://example.com/${id}`,
    });
    const manifest = {
      assets: [asset('ph:bench', 'Bench'), asset('ph:sky', 'Sky'), asset('bs:people', 'People')],
    };
    const credits = storeCredits(s, manifest);
    expect(credits.assets.map((c) => [c.name, c.author, c.licence])).toEqual([
      ['Bench', 'Bench author', 'CC0 1.0'],
      ['People', 'People author', 'CC0 1.0'],
      ['Sky', 'Sky author', 'CC0 1.0'],
    ]);
    writeFileSync(join(s, 'classic', '4.json'), JSON.stringify({ assets: ['priv:car'] }));
    expect(() => storeCredits(s, manifest)).toThrow('No manifest entry to credit: priv:car');
  });
});
