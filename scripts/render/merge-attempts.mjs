/**
 * Merges a render shard's recomposed levels (its attempts.json and snapshot.json entries) into
 * this checkout's, after parallel renders (.github/workflows/render.yml).
 *
 *   node scripts/render/merge-attempts.mjs <shard>/scenegen
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const from = process.argv[2];
const read = (dir, f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const mine = join(ROOT, 'scenegen');
const attempts = { ...read(mine, 'attempts.json'), ...read(from, 'attempts.json') };
const snapshot = read(mine, 'snapshot.json');
const theirs = read(from, 'snapshot.json');
for (const id of Object.keys(theirs.levels)) {
  if (theirs.levels[id] !== snapshot.levels[id] && attempts[id] !== undefined) {
    snapshot.levels[id] = theirs.levels[id];
  }
}
const sorted = Object.fromEntries(Object.entries(attempts).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(join(mine, 'attempts.json'), `${JSON.stringify(sorted, null, 2)}\n`);
writeFileSync(join(mine, 'snapshot.json'), `${JSON.stringify(snapshot, null, 2)}\n`);
