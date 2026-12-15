/**
 * Writes scene descriptions as JSON (for the renderer, and to inspect).
 *
 *   node scenegen/cli.ts [--out dir] [classic-001 perspective-120 …]   (default: all 400)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateScene } from './generate.ts';
import { parseLevelId, allLevelIds } from './ids.ts';

const argv = process.argv.slice(2);
const outIndex = argv.indexOf('--out');
const out = outIndex >= 0 ? argv[outIndex + 1]! : 'render/out/scenes';
const ids = argv.filter((a, i) => !a.startsWith('--') && !(outIndex >= 0 && i === outIndex + 1));
mkdirSync(out, { recursive: true });
for (const id of ids.length ? ids : allLevelIds()) {
  const { mode, level } = parseLevelId(id);
  const scene = generateScene(mode, level);
  writeFileSync(join(out, `${scene.id}.json`), `${JSON.stringify(scene, null, 1)}\n`);
}
