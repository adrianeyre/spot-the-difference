/**
 * The asset manifest check (ADR-0016, issue #25), run in CI:
 *
 *   - every asset any of the 400 scene descriptions uses has a manifest entry, else it fails
 *     naming the asset and the levels that use it;
 *   - every entry records its source, author, licence, date acquired and store;
 *   - nothing from the private store is committed to this repository;
 *   - every CC0 asset's prepared file is in the repository with the recorded hash. Private-store
 *     assets are only checked when the store is present (forks and PRs without the secret don't
 *     have it).
 *
 * The rules are in asset-checks.mjs.
 *
 *   node scripts/render/check-assets.mjs
 *   node scripts/render/check-assets.mjs --private-report   (only lists which private-store
 *                                                            assets this checkout can read)
 *   node scripts/render/check-assets.mjs --private-report --expect-private
 *                                     (and fails unless the store is here and all of it reads)
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { generateScene } from '../../scenegen/generate.ts';
import { allLevelIds, parseLevelId } from '../../scenegen/ids.ts';
import { manifestProblems, privateStoreReport } from './asset-checks.mjs';
import { assetPath, hashAsset, readManifest, ROOT, STORES } from './lib.mjs';

const manifest = readManifest();
const exists = (a) => existsSync(assetPath(a));
const privateStorePresent = existsSync(STORES.private);

if (process.argv.includes('--private-report')) {
  const report = privateStoreReport(manifest, {
    present: privateStorePresent,
    exists,
    expect: process.argv.includes('--expect-private'),
  });
  console.log(report.message);
  if (report.problems.length) {
    console.error(
      `Private asset store check failed:\n${report.problems.map((p) => `  - ${p}`).join('\n')}`,
    );
    process.exit(1);
  }
  process.exit(0);
}

const usedBy = new Map();
for (const id of allLevelIds()) {
  const { mode, level } = parseLevelId(id);
  for (const a of generateScene(mode, level).assets) {
    if (!usedBy.has(a)) usedBy.set(a, []);
    usedBy.get(a).push(id);
  }
}

const problems = manifestProblems(manifest, usedBy, {
  privateStorePresent,
  exists,
  hash: (a) => hashAsset(assetPath(a)),
});
// The private store is a separate checkout, ignored by git: nothing in it may ever be committed,
// or every release's source archive would carry the paid models (ADR-0016).
const tracked = execFileSync('git', ['ls-files', '--', 'render/assets/private'], {
  cwd: ROOT,
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);
for (const f of tracked) problems.push(`${f}: private-store files must never be committed`);

if (problems.length) {
  console.error(`Asset manifest check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `Asset manifest OK: ${manifest.assets.length} entries, ${usedBy.size} used by the 400 scenes.`,
);
