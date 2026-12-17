import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { dropLevel, listFiles, verifyFiles } from './store.mjs';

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
    writeFileSync(join(dir, 'classic', `${n}.json`), JSON.stringify({ images }));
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
});
