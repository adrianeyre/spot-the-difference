/**
 * After merging render shards (.github/workflows/render.yml): removes from public/renders every
 * level a shard's report lists as failed, since the store the shards started from may still
 * hold images of that level's earlier scene. Prints them for the run's summary.
 *
 *   node scripts/render/drop-failed.mjs <report.json>…
 */
import { existsSync, readFileSync } from 'node:fs';
import { dropLevel, STORE_DIR } from './store.mjs';

const failed = [];
for (const path of process.argv.slice(2)) {
  if (!existsSync(path)) continue;
  for (const r of JSON.parse(readFileSync(path, 'utf8')).results ?? []) {
    if (!r.error) continue;
    dropLevel(STORE_DIR, r.id);
    failed.push(`${r.id}: ${r.error.join('; ')}`);
  }
}
if (failed.length) {
  console.log(`Left out of the store (${failed.length}, not valid):`);
  for (const f of failed.sort()) console.log(`- ${f}`);
} else {
  console.log('Every level rendered is valid.');
}
