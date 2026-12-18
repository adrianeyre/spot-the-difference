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
 *   - the whole site is under 1 GB (PRD 0003 N6). While only some levels are rendered, the check
 *     also projects the size with all 400 levels (800 images), from the rendered levels' average;
 *   - the worst case with all 400 levels is under 1 GB too: render validation caps every image
 *     file (LI2), so 800 images in both formats at that cap, plus each level's JSON, bound the
 *     renders whatever the scenes turn out to be.
 *
 *   node scripts/render/check-site.mjs [dist]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { forbiddenSiteFiles, uncreditedAssets } from './asset-checks.mjs';
import { storeProblems } from './check-store.mjs';
import { LIMITS } from './validate.mjs';

const dist = process.argv[2] ?? 'dist';
const MAX_BYTES = 1024 ** 3;

const LEVELS = 400;
/** Each level ships both views in both formats (AVIF and WebP), each capped by validation. */
const IMAGE_FILES_PER_LEVEL = 4;
/** A level's JSON (hit areas and two inline placeholders) when none is rendered to measure. */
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
const levels = existsSync(indexPath)
  ? Object.keys(JSON.parse(readFileSync(indexPath, 'utf8')).levels ?? {}).length
  : 0;
if (levels > 0) {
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
let projection = '';
if (levels > 0 && levels < LEVELS) {
  const projected = total - renders + (renders / levels) * LEVELS;
  projection = `; with all ${LEVELS} levels about ${mb(projected)} (from ${levels} rendered)`;
  if (projected >= MAX_BYTES) {
    problems.push(
      `with all ${LEVELS} levels the site would be about ${mb(projected)}, over 1 GB (N6)`,
    );
  }
}
// The bound with every level at the validation cap. Measured JSON (when there is any) with a
// margin stands in for the levels not rendered yet.
const jsonPerLevel =
  levels > 0 ? Math.max(JSON_ALLOWANCE, (renderJson / levels) * 2) : JSON_ALLOWANCE;
const worst =
  total - renders + LEVELS * (IMAGE_FILES_PER_LEVEL * LIMITS.maxImageBytes + jsonPerLevel);
if (worst >= MAX_BYTES) {
  problems.push(`with all ${LEVELS} levels at the image size cap the site could be ${mb(worst)}`);
}
if (problems.length) {
  console.error(`Site check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `Site check OK: ${mb(total)}${projection}; at most ${mb(worst)} with all ${LEVELS} levels at the image size cap; no level source assets, every level asset credited, ${levels} shipped level(s) valid.`,
);
