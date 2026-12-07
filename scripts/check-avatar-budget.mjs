// Fails if the avatar's assets exceed their download budget (AV1, ADR-0008), or if any part the
// catalogue names is missing. The avatar loads lazily part by part, so two numbers matter:
// everything on disk (all 200 options) and the heaviest single avatar a player can assemble.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { OPTIONS, CATEGORIES } from '../src/avatar/catalogue.ts';

const DIR = 'public/assets/avatar';
const TOTAL_BUDGET = 4 * 1024 * 1024; // ~4 MB for the whole avatar system
const SINGLE_BUDGET = 400 * 1024; // the heaviest one-avatar download

const walk = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const total = walk(DIR).reduce((s, f) => s + statSync(f).size, 0);

const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const missing = [];
const sizeOf = (part) => {
  const file = join(DIR, 'parts', `${part}.glb`);
  if (!existsSync(file)) {
    missing.push(part);
    return 0;
  }
  return statSync(file).size;
};
// Heaviest option per category (themes bring their outfit), plus the rig and the shared head.
let single = statSync(join(DIR, 'rig.glb')).size + (manifest.parts.head ? sizeOf('head') : 0);
for (const c of CATEGORIES) {
  const parts = OPTIONS.filter((o) => o.category === c.id && o.part).map((o) => sizeOf(o.part));
  single += Math.max(0, ...parts);
}

const kib = (b) => `${(b / 1024).toFixed(0)} KiB`;
console.log(`Avatar assets: ${kib(total)} on disk; heaviest single avatar ${kib(single)}`);
if (missing.length) {
  console.error(`Missing avatar parts: ${[...new Set(missing)].join(', ')}`);
  process.exit(1);
}
if (total > TOTAL_BUDGET) {
  console.error(`Avatar assets exceed the ${kib(TOTAL_BUDGET)} budget`);
  process.exit(1);
}
if (single > SINGLE_BUDGET) {
  console.error(`A single avatar exceeds the ${kib(SINGLE_BUDGET)} budget`);
  process.exit(1);
}
console.log('Avatar budget check passed.');
