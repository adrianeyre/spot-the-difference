import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { storeProblems } from './check-store.mjs';
import { exportedArea } from './validate.mjs';

const square = (x, y, s) => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
];
const view = (x, y, s) => ({
  outline: square(x, y, s),
  bounds: { x, y, w: s, h: s },
  visible: 0.95,
});

let store;

async function image(path, width, height) {
  await sharp({ create: { width, height, channels: 3, background: '#5a7a3a' } })
    .avif({ quality: 40 })
    .toFile(`${path}.avif`);
  await sharp({ create: { width, height, channels: 3, background: '#5a7a3a' } })
    .webp({ quality: 40 })
    .toFile(`${path}.webp`);
}

/** A stored Classic level 1 (Easy: the smallest difference is 15% of the width). */
function level(id, n, differences) {
  const ph = `data:image/webp;base64,${Buffer.alloc(200).toString('base64')}`;
  return {
    schema: 1,
    id,
    mode: 'classic',
    level: n,
    width: 1600,
    height: 1200,
    images: {
      original: { avif: `${n}-original.avif`, webp: `${n}-original.webp`, placeholder: ph },
      altered: { avif: `${n}-altered.avif`, webp: `${n}-altered.webp`, placeholder: ph },
    },
    differences: differences.map((v, i) => ({
      id: i,
      kind: 'add',
      ...exportedArea(v),
      altered: exportedArea(v),
    })),
  };
}

beforeAll(async () => {
  store = mkdtempSync(join(tmpdir(), 'check-store-'));
  const dir = join(store, 'classic');
  mkdirSync(dir);
  // Level 1 is valid; level 2 has a small Altered image and a hidden difference.
  for (const view of ['original', 'altered']) await image(join(dir, `1-${view}`), 1600, 1200);
  await image(join(dir, '2-original'), 1600, 1200);
  await image(join(dir, '2-altered'), 800, 600);
  writeFileSync(
    join(dir, '1.json'),
    JSON.stringify(level('classic-001', 1, [view(100, 100, 150), view(500, 300, 150)])),
  );
  const bad = level('classic-002', 2, [view(100, 100, 150)]);
  bad.differences[0].altered.visible = 0.4;
  writeFileSync(join(dir, '2.json'), JSON.stringify(bad));
});

afterAll(() => rmSync(store, { recursive: true, force: true }));

describe('render store check (issue #27)', () => {
  it('checks every level as it ships: images, visibility and hit areas', async () => {
    const { levels, problems } = await storeProblems(store);
    expect(levels).toBe(2);
    expect(problems).toEqual([
      'classic-002: altered.avif: 800×600, not 1600×1200',
      'classic-002: altered.webp: 800×600, not 1600×1200',
      'classic-002: difference 0 (add), altered view: only 40% visible (LI6)',
    ]);
  });
});
