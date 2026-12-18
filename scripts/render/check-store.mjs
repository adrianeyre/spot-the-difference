#!/usr/bin/env node
/**
 * Validates the levels a render store holds, as they will ship (PRD 0003 LI2, LI3, LI6; PRD 0001
 * L8, L10; issue #27): each level's JSON and image files, with validateStoredLevel. The render
 * re-checks a level before reusing it, and the site check runs this over the built site, so a
 * level rendered under older rules, or a store edited by hand, can't ship unchecked.
 *
 *   pnpm render:check-store [store]      (default public/renders)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { levelRamp } from '../../scenegen/ramp.ts';
import { validateStoredLevel } from './validate.mjs';

/** The facts validateImages needs about each of a level's image files that exist. */
async function imageFacts(dir, level) {
  const files = {};
  for (const view of ['original', 'altered']) {
    for (const format of ['avif', 'webp']) {
      const name = level.images?.[view]?.[format];
      const p = name && join(dir, name);
      if (!p || !existsSync(p)) continue;
      const meta = await sharp(p).metadata();
      files[`${view}.${format}`] = {
        width: meta.width,
        height: meta.height,
        bytes: statSync(p).size,
      };
    }
  }
  return files;
}

/** Problems with one stored level; `dir` is its mode's folder in the store. */
export async function storedLevelProblems(dir, level) {
  const ramp = levelRamp(level.level, level.mode);
  return validateStoredLevel(level, await imageFacts(dir, level), ramp.minDifferenceFraction);
}

/** Problems with every level in a store folder, and how many levels it holds. */
export async function storeProblems(store) {
  const problems = [];
  let levels = 0;
  for (const mode of ['classic', 'perspective']) {
    const dir = join(store, mode);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort()) {
      levels++;
      const level = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      problems.push(...(await storedLevelProblems(dir, level)));
    }
  }
  return { levels, problems };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const store = resolve(process.argv[2] ?? 'public/renders');
  const { levels, problems } = await storeProblems(store);
  if (problems.length) {
    console.error(`${problems.length} problem(s) in ${store}:`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`${levels} level(s) in ${store} pass validation`);
}
