/**
 * Merges render shards' recomposed levels (their attempts.json and snapshot.json entries) into
 * this checkout's, after parallel renders (.github/workflows/render.yml, via merge-shards.mjs).
 *
 *   node scripts/render/merge-attempts.mjs <shard>/scenegen…
 *
 * Every shard starts from the same commit and writes whole files, so only the entries a shard
 * changed from that commit (HEAD) are taken from it: a later shard's untouched copy of an entry
 * must not undo what an earlier shard recorded.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './lib.mjs';

/**
 * The records with every entry each shard changed from `base` applied, in order.
 * Records are `{ attempts, snapshot }`, as in scenegen/.
 */
export function mergeRecords(base, mine, shards) {
  const attempts = { ...mine.attempts };
  const snapshot = { ...mine.snapshot, levels: { ...mine.snapshot.levels } };
  for (const shard of shards) {
    for (const [id, attempt] of Object.entries(shard.attempts)) {
      if (attempt !== base.attempts[id]) attempts[id] = attempt;
    }
    for (const [id, entry] of Object.entries(shard.snapshot.levels)) {
      if (entry !== base.snapshot.levels[id]) snapshot.levels[id] = entry;
    }
  }
  const sorted = Object.fromEntries(
    Object.entries(attempts).sort(([a], [b]) => a.localeCompare(b)),
  );
  return { attempts: sorted, snapshot };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = (dir, f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const mineDir = join(ROOT, 'scenegen');
  const atHead = (f) =>
    JSON.parse(
      execFileSync('git', ['show', `HEAD:scenegen/${f}`], { cwd: ROOT, encoding: 'utf8' }),
    );
  const records = (dir) => ({
    attempts: read(dir, 'attempts.json'),
    snapshot: read(dir, 'snapshot.json'),
  });
  const base = { attempts: atHead('attempts.json'), snapshot: atHead('snapshot.json') };
  const merged = mergeRecords(base, records(mineDir), process.argv.slice(2).map(records));
  writeFileSync(join(mineDir, 'attempts.json'), `${JSON.stringify(merged.attempts, null, 2)}\n`);
  writeFileSync(join(mineDir, 'snapshot.json'), `${JSON.stringify(merged.snapshot, null, 2)}\n`);
}
