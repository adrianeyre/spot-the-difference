/**
 * Merges the render shards of a Render levels run (.github/workflows/render.yml) into
 * public/renders and scenegen/, after the store they started from has been fetched there:
 *
 *   node scripts/render/merge-shards.mjs <shards dir>
 *
 * Each shard folder is an artifact holding its public/renders/<mode>/, render/out/report.json
 * and scenegen/ records. From each shard it takes only the levels its report lists as rendered
 * or reused (every shard also carries an untouched copy of the starting store, which must not
 * overwrite a level another shard re-rendered), leaves out every level that failed, and merges
 * the recomposed levels' records (merge-attempts.mjs). Prints the failures for the run summary.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';
import { mergeRecords } from './merge-attempts.mjs';
import { dropLevel, STORE_DIR } from './store.mjs';

const shardsDir = process.argv[2];
if (!shardsDir) {
  console.error('Usage: merge-shards.mjs <shards dir>');
  process.exit(2);
}
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const atHead = (f) =>
  JSON.parse(execFileSync('git', ['show', `HEAD:scenegen/${f}`], { cwd: ROOT, encoding: 'utf8' }));

const failed = [];
const records = [];
let copied = 0;
for (const name of readdirSync(shardsDir).sort()) {
  const shard = join(shardsDir, name);
  const reportPath = join(shard, 'render/out/report.json');
  if (!existsSync(reportPath)) continue;
  for (const r of read(reportPath).results ?? []) {
    if (r.error) {
      dropLevel(STORE_DIR, r.id);
      failed.push(`${r.id}: ${r.error.join('; ')}`);
      continue;
    }
    const [mode, num] = r.id.split('-');
    const from = join(shard, 'public/renders', mode);
    const json = read(join(from, `${Number(num)}.json`));
    mkdirSync(join(STORE_DIR, mode), { recursive: true });
    for (const f of [
      `${Number(num)}.json`,
      ...Object.values(json.images).flatMap((i) => [i.avif, i.webp]),
    ]) {
      copyFileSync(join(from, f), join(STORE_DIR, mode, f));
    }
    copied++;
  }
  if (existsSync(join(shard, 'scenegen/attempts.json'))) {
    records.push({
      attempts: read(join(shard, 'scenegen/attempts.json')),
      snapshot: read(join(shard, 'scenegen/snapshot.json')),
    });
  }
}

const mine = {
  attempts: read(join(ROOT, 'scenegen/attempts.json')),
  snapshot: read(join(ROOT, 'scenegen/snapshot.json')),
};
const base = { attempts: atHead('attempts.json'), snapshot: atHead('snapshot.json') };
const merged = mergeRecords(base, mine, records);
writeFileSync(
  join(ROOT, 'scenegen/attempts.json'),
  `${JSON.stringify(merged.attempts, null, 2)}\n`,
);
writeFileSync(
  join(ROOT, 'scenegen/snapshot.json'),
  `${JSON.stringify(merged.snapshot, null, 2)}\n`,
);

console.log(`Merged ${copied} levels from ${records.length} shards.`);
if (failed.length) {
  console.log(`\nLeft out of the store (${failed.length}, not valid):`);
  for (const f of failed.sort()) console.log(`- ${f}`);
}
