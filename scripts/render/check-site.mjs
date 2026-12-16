/**
 * Checks the built site (dist/) after `vite build` (ADR-0015, ADR-0016; issues #25, #26):
 *
 *   - no source model, scene or sky file from the render pipeline is in it: level assets (and
 *     anything bought, from the private store) only ever ship as rendered images. The game's
 *     own 3D files (the avatar's and the map's scenery, ADR-0007, ADR-0008) are allowed;
 *   - every asset a shipped level uses is in the shipped credits.json, which Settings lists
 *     (PRD 0003 RO3);
 *   - the whole site is under 1 GB (PRD 0003 N6). While only some levels are rendered, the check
 *     also projects the size with all 400 levels (800 images), from the rendered levels' average.
 *
 *   node scripts/render/check-site.mjs [dist]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { forbiddenSiteFiles, uncreditedAssets } from './asset-checks.mjs';

const dist = process.argv[2] ?? 'dist';
const MAX_BYTES = 1024 ** 3;

const LEVELS = 400;

let total = 0;
let renders = 0;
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
    if (rel.startsWith('renders/')) renders += st.size;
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
if (problems.length) {
  console.error(`Site check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `Site check OK: ${mb(total)}${projection}, no level source assets, every level asset credited.`,
);
