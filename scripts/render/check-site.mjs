/**
 * Checks the built site (dist/) after `vite build` (ADR-0015, ADR-0016; issues #25, #26):
 *
 *   - no source model, scene or sky file from the render pipeline is in it: level assets (and
 *     anything bought, from the private store) only ever ship as rendered images. The game's
 *     own 3D files (the avatar's and the map's scenery, ADR-0007, ADR-0008) are allowed;
 *   - every asset a shipped level uses is in the shipped credits.json, which Settings lists
 *     (PRD 0003 RO3);
 *   - every shipped level passes render validation as it ships (check-store.mjs, issue #27):
 *     its images 1600 × 1200 and within the byte limits, its placeholders too, every difference
 *     at least 70% visible in both views and the tier's size, and its hit areas apart;
 *   - all 400 levels ship (issue #38): there is nothing else to play in a missing one's place;
 *   - the whole site is under 1 GB (PRD 0003 N6), and would be with every image at the size cap
 *     render validation sets (LI2), whatever later renders turn out to be.
 *
 *   node scripts/render/check-site.mjs [dist]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { forbiddenSiteFiles, uncreditedAssets } from './asset-checks.mjs';
import { storeProblems } from './check-store.mjs';
import { allLevelIds } from '../../scenegen/ids.ts';
import { LIMITS } from './validate.mjs';

const dist = process.argv[2] ?? 'dist';
const MAX_BYTES = 1024 ** 3;

const LEVEL_IDS = allLevelIds();
/** Each level ships both views in both formats (AVIF and WebP), each capped by validation. */
const IMAGE_FILES_PER_LEVEL = 4;
/** Room for a level's JSON (hit areas and two inline placeholders). */
const JSON_ALLOWANCE = 64 * 1024;

let total = 0;
let renders = 0;
let renderJson = 0;
const problems = [];
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      walk(p);
      continue;
    }
    total += st.size;
    const rel = relative(dist, p).split('\\').join('/');
    if (rel.startsWith('renders/')) {
      renders += st.size;
      if (/^renders\/(classic|perspective)\/[^/]+\.json$/.test(rel)) renderJson += st.size;
    }
    files.push(rel);
  }
};
walk(dist);
for (const rel of forbiddenSiteFiles(files)) {
  problems.push(`${rel}: a model, scene or sky file must not ship with the site`);
}
const mb = (b) => `${(b / 1024 ** 2).toFixed(1)} MB`;
if (total >= MAX_BYTES) {
  problems.push(`the site is ${mb(total)}, over the 1 GB limit (N6)`);
}
const indexPath = join(dist, 'renders/index.json');
const shipped = existsSync(indexPath)
  ? (JSON.parse(readFileSync(indexPath, 'utf8')).levels ?? {})
  : {};
const missing = LEVEL_IDS.filter((id) => !(id in shipped));
if (missing.length === LEVEL_IDS.length) {
  problems.push('no level renders: run `pnpm render:fetch` before the build');
} else {
  if (missing.length) problems.push(`no renders for ${missing.join(', ')}`);
  const creditsPath = join(dist, 'renders/credits.json');
  const credits = existsSync(creditsPath)
    ? (JSON.parse(readFileSync(creditsPath, 'utf8')).assets ?? [])
    : [];
  const levelAssets = files
    .filter((rel) => /^renders\/(classic|perspective)\/[^/]+\.json$/.test(rel))
    .map((rel) => JSON.parse(readFileSync(join(dist, rel), 'utf8')).assets ?? []);
  const uncredited = uncreditedAssets(levelAssets, credits);
  if (uncredited.length) {
    problems.push(
      `renders/credits.json does not credit ${uncredited.join(', ')}, used by shipped levels`,
    );
  }
  problems.push(...(await storeProblems(join(dist, 'renders'))).problems);
}
// The bound with every image at the validation cap, and room for each level's JSON to grow.
const jsonPerLevel = Math.max(JSON_ALLOWANCE, (renderJson / LEVEL_IDS.length) * 2);
const worst =
  total -
  renders +
  LEVEL_IDS.length * (IMAGE_FILES_PER_LEVEL * LIMITS.maxImageBytes + jsonPerLevel);
if (worst >= MAX_BYTES) {
  problems.push(`with every image at its size cap the site could be ${mb(worst)}, over 1 GB (N6)`);
}
if (problems.length) {
  console.error(`Site check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `Site check OK: ${mb(total)}, at most ${mb(worst)} with every image at its size cap; all ${LEVEL_IDS.length} levels shipped and valid, every level asset credited, no level source assets.`,
);
