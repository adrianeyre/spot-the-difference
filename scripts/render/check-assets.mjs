/**
 * The asset manifest check (ADR-0016, issue #25), run in CI:
 *
 *   - every asset any of the 400 scene descriptions uses has a manifest entry, else it fails
 *     naming the asset and the levels that use it;
 *   - every entry records its source, author, licence, date acquired and store;
 *   - every CC0 asset's prepared file is in the repository with the recorded hash. Private-store
 *     assets are only checked when the store is present (forks and PRs without the secret don't
 *     have it).
 *
 *   node scripts/render/check-assets.mjs
 *   node scripts/render/check-assets.mjs --private-report   (only lists which private-store
 *                                                            assets this checkout can read)
 */
import { existsSync } from 'node:fs';
import { generateScene } from '../../scenegen/generate.ts';
import { allLevelIds, parseLevelId } from '../../scenegen/ids.ts';
import { assetPath, hashAsset, readManifest, STORES } from './lib.mjs';

const REQUIRED = ['id', 'name', 'type', 'store', 'sourceUrl', 'author', 'licence', 'acquired'];
const STORE_KINDS = new Set(['cc0', 'private', 'procedural']);

const manifest = readManifest();

if (process.argv.includes('--private-report')) {
  const priv = manifest.assets.filter((a) => a.store === 'private');
  const here = existsSync(STORES.private);
  console.log(
    here
      ? `Private asset store present: ${priv.filter((a) => existsSync(assetPath(a))).length} of ${priv.length} private asset(s) readable.`
      : `No private asset store: only CC0 and procedural assets (${priv.length} private asset(s) unavailable).`,
  );
  process.exit(0);
}

const problems = [];
const byId = new Map(manifest.assets.map((a) => [a.id, a]));

const usedBy = new Map();
for (const id of allLevelIds()) {
  const { mode, level } = parseLevelId(id);
  for (const a of generateScene(mode, level).assets) {
    if (!usedBy.has(a)) usedBy.set(a, []);
    usedBy.get(a).push(id);
  }
}
for (const [asset, levels] of [...usedBy].sort()) {
  if (!byId.has(asset)) {
    problems.push(
      `${asset} is used by ${levels.length} level(s) (${levels.slice(0, 3).join(', ')}${levels.length > 3 ? ', …' : ''}) but has no manifest entry`,
    );
  }
}

for (const a of manifest.assets) {
  const missing = REQUIRED.filter((k) => !a[k]);
  if (missing.length)
    problems.push(`${a.id ?? '(no id)'}: manifest entry lacks ${missing.join(', ')}`);
  if (!STORE_KINDS.has(a.store)) problems.push(`${a.id}: unknown store "${a.store}"`);
  if (a.store === 'procedural') continue;
  const path = assetPath(a);
  if (a.store === 'private' && !existsSync(STORES.private)) continue;
  if (!existsSync(path)) {
    problems.push(`${a.id}: ${a.store} file ${a.path} is missing (run pnpm render:assets)`);
  } else if (a.sha256 && hashAsset(path) !== a.sha256) {
    problems.push(`${a.id}: ${a.path} does not match its recorded sha256`);
  }
  if (a.store === 'cc0' && !/^CC0/.test(a.licence)) {
    problems.push(`${a.id}: in the CC0 store but licensed ${a.licence}`);
  }
}

if (problems.length) {
  console.error(`Asset manifest check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `Asset manifest OK: ${manifest.assets.length} entries, ${usedBy.size} used by the 400 scenes.`,
);
