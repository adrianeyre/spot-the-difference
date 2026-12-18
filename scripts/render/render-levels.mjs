#!/usr/bin/env node
/**
 * Renders levels into the render store (ADR-0015, PRD 0003 N7), re-rendering only what changed.
 *
 *   pnpm render:levels [ids…] [--theme park] [--mode classic|perspective] [--sample]
 *                      [--quality full|low] [--store public/renders] [--force] [--shard 1/2]
 *   pnpm render:levels --index-only   (rewrite the store's index.json and credits.json only,
 *                                      after merging stores rendered in parallel)
 *   pnpm render:levels [ids…] [--theme …] [--mode …] [--quality …] --plan
 *                                     (list which levels would be reused and which re-rendered,
 *                                      and why, without running Blender; Markdown, for the
 *                                      render workflow's summary)
 *
 * For each level:
 *
 * 1. Generates its scene description (scenegen/) and its render key (render-key.mjs): a hash
 *    of the scene, the files of every asset it uses, the render settings and the quality. A
 *    level already in the store with the same key is reused (its JSON taking the current
 *    generator version and fingerprint), so a generator version bump only re-renders the levels
 *    whose scene, assets or render settings changed.
 * 2. Runs Blender to measure the scene from object-ID passes and validates that (visibility,
 *    size, hit areas apart, no undeclared changes). A level that fails is recomposed from the
 *    next seed in its fixed sequence, and the attempt is recorded in scenegen/attempts.json, the
 *    scene snapshot's record, so the result stays deterministic (#27).
 * 3. At full quality, first renders both images at low quality and validates their luminance and
 *    pixel changes: a composition that fails them is recomposed without paying for a full
 *    render (on a hosted runner's CPU a full render takes many minutes, and Hard levels often
 *    need several compositions). The low render finds the same problems as the full one.
 * 4. Renders both images, measures luminance and pixel changes (and any visible change no
 *    difference explains), encodes AVIF, WebP and a placeholder, validates everything again
 *    (an image over its size limit is recomposed too) and writes the level JSON and images to
 *    the store. A level the store already holds with the same key is checked against the same
 *    rules (check-store.mjs) before it is reused.
 *
 * Writes a report of timings and sizes to render/out/report.json. Exits non-zero if any level
 * could not be made valid.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { generateScene } from '../../scenegen/generate.ts';
import { renderSettingsHash } from '../../scenegen/inputs.ts';
import { allLevelIds, parseLevelId } from '../../scenegen/ids.ts';
import { sampleLevelIds } from '../../scenegen/sample.ts';
import { themeOf } from '../../scenegen/ramp.ts';
import { declaredManifest } from './asset-checks.mjs';
import { storedLevelProblems } from './check-store.mjs';
import { encodeLevel } from './encode.mjs';
import { refreshedLevel, renderKey as keyOf } from './render-key.mjs';
import { dropLevel, storeCredits, storedLevel } from './store.mjs';
import { assetPath, blenderBinary, readManifest, ROOT, STORES } from './lib.mjs';
import { validateImages, validateMeasurements } from './validate.mjs';

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(`--${name}`);
const quality = opt('quality', 'full');
const store = resolve(ROOT, opt('store', 'public/renders'));
const theme = opt('theme');
const onlyMode = opt('mode');
const maxRecompose = Number(opt('recompose', '8'));
const shard = opt('shard');
const valued = new Set(['--quality', '--store', '--theme', '--mode', '--recompose', '--shard']);
const named = argv.filter((a, i) => !a.startsWith('--') && !valued.has(argv[i - 1]));

let ids = named.length ? named : flag('sample') ? sampleLevelIds() : allLevelIds();
if (theme) ids = ids.filter((id) => themeOf(parseLevelId(id).level) === theme);
if (onlyMode) ids = ids.filter((id) => parseLevelId(id).mode === onlyMode);
if (shard) {
  // Every n-th level from the i-th, so jobs in parallel share the work (CI's sample).
  const [i, n] = shard.split('/').map(Number);
  ids = ids.filter((_, k) => k % n === i - 1);
}

const manifest = readManifest();
const assetById = new Map(manifest.assets.map((a) => [a.id, a]));
const ATTEMPTS = join(ROOT, 'scenegen/attempts.json');
const attempts = JSON.parse(readFileSync(ATTEMPTS, 'utf8'));
const SNAPSHOT = join(ROOT, 'scenegen/snapshot.json');
const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
const OUT = join(ROOT, 'render/out');

/**
 * The render settings (the renderer's and encoder's code): a change to them re-renders
 * everything. GENERATOR_VERSION covers them too (scenegen/inputs.ts).
 */
const renderSettings = renderSettingsHash();

export function renderKey(desc) {
  return keyOf(desc, (id) => assetById.get(id)?.sha256, renderSettings, quality);
}

/**
 * Runs Blender on one scene. A run that dies (a GPU out of memory, or a signal, which happens
 * when several renders share one machine) is retried in place, up to BLENDER_TRIES times in all
 * (default 3), so a level's recompose sequence carries on rather than starting again.
 */
function blender(scenePath, outDir, measureOnly, renderQuality = quality) {
  const tries = Math.max(1, Number(process.env.BLENDER_TRIES ?? 3));
  for (let t = 1; ; t++) {
    try {
      return blenderOnce(scenePath, outDir, measureOnly, renderQuality);
    } catch (err) {
      if (t >= tries) throw err;
      const why = err.signal ?? `exit ${err.status}`;
      console.warn(`  Blender failed (${why}); retrying (${t + 1}/${tries})`);
      execFileSync('sleep', ['10']);
    }
  }
}

function blenderOnce(scenePath, outDir, measureOnly, renderQuality) {
  execFileSync(
    blenderBinary(),
    [
      '-b',
      '--factory-startup',
      '-noaudio',
      '-P',
      join(ROOT, 'render/blender/render_level.py'),
      '--',
      '--scene',
      scenePath,
      '--out',
      outDir,
      '--manifest',
      join(dirname(scenePath), 'manifest.json'),
      '--cc0',
      STORES.cc0,
      '--private',
      STORES.private,
      '--quality',
      renderQuality,
      ...(measureOnly ? ['--measure-only'] : []),
      ...(process.env.RENDER_CPU ? ['--cpu'] : []),
    ],
    { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 1 << 26 },
  );
  return JSON.parse(readFileSync(join(outDir, 'measure.json'), 'utf8'));
}

function checkAssets(desc) {
  for (const id of desc.assets) {
    const entry = assetById.get(id);
    if (!entry) throw new Error(`${desc.id}: asset ${id} has no manifest entry (ADR-0016)`);
    const p = assetPath(entry);
    if (p && !existsSync(p)) {
      throw new Error(
        entry.store === 'private'
          ? `${desc.id}: needs private asset ${id}; the private asset store is not available (ADR-0016)`
          : `${desc.id}: asset ${id} is missing at ${p}; run pnpm render:assets`,
      );
    }
  }
}

async function renderOne(id) {
  const { mode, level } = parseLevelId(id);
  let desc = generateScene(mode, level);
  const report = { id, attempts: [], reused: false };
  for (let tries = 0; tries <= maxRecompose; tries++) {
    const key = renderKey(desc);
    const jsonPath = join(store, mode, `${level}.json`);
    const stored = flag('force') ? { reuse: false } : storedLevel(store, mode, level, key);
    if (stored.reuse) {
      // A stored level is held to today's rules before it is reused (#27): one rendered when
      // validation was looser, or a store edited by hand, is re-rendered instead.
      const stale = await storedLevelProblems(join(store, mode), stored.json);
      if (!stale.length) {
        const refreshed = refreshedLevel(stored.json, desc);
        if (refreshed) writeFileSync(jsonPath, `${JSON.stringify(refreshed)}\n`);
        return { ...report, reused: true, attempt: desc.attempt };
      }
      console.log(`  ${id}: the stored level fails validation, re-rendering`);
      for (const p of stale.slice(0, 4)) console.log(`    - ${p}`);
    }
    checkAssets(desc);
    const dir = join(OUT, 'levels', id);
    mkdirSync(dir, { recursive: true });
    const scenePath = join(dir, 'scene.json');
    writeFileSync(scenePath, `${JSON.stringify(desc, null, 1)}\n`);
    // Blender gets only the entries of the assets the scene declares: the level's credits are
    // made from that list, so an asset outside it fails the render instead of going uncredited.
    writeFileSync(
      join(dir, 'manifest.json'),
      `${JSON.stringify(declaredManifest(manifest, desc.assets), null, 1)}\n`,
    );
    const quick = blender(scenePath, dir, true);
    let problems = validateMeasurements(desc, quick, 'measure');
    let probe = null;
    if (!problems.length && quality !== 'low') {
      probe = blender(scenePath, dir, false, 'low');
      problems = validateMeasurements(desc, probe, 'full');
    }
    let full = null;
    if (!problems.length) {
      full = blender(scenePath, dir, false);
      problems = validateMeasurements(desc, full, 'full');
    }
    let encoded = null;
    if (!problems.length) {
      // Each image 1600 × 1200 and within the byte limits, each placeholder too (LI2). A scene
      // too busy to fit is recomposed like any other failure.
      encoded = await encodeLevel(desc, full, dir, join(store, mode));
      problems = validateImages(encoded.files);
    }
    report.attempts.push({
      attempt: desc.attempt,
      problems,
      seconds: (full ?? probe ?? quick).seconds,
      ...(probe && !full ? { stage: 'low-quality probe' } : {}),
    });
    if (problems.length) {
      console.log(`  ${id} attempt ${desc.attempt}: ${problems.length} problem(s), recomposing`);
      for (const p of problems.slice(0, 4)) console.log(`    - ${p}`);
      desc = generateScene(mode, level, { attempt: desc.attempt + 1 });
      // Record the next attempt now: a run that is interrupted (Blender killed, the GPU out of
      // memory) resumes the level from here instead of re-rendering the failed compositions.
      record(id, desc);
      continue;
    }
    const { level: json, files } = encoded;
    json.renderKey = key;
    json.quality = quality;
    writeFileSync(jsonPath, `${JSON.stringify(json)}\n`);
    record(id, desc);
    return { ...report, attempt: desc.attempt, files, seconds: full.seconds };
  }
  report.error = [`no valid composition after ${maxRecompose + 1} renders`];
  return report;
}

/**
 * Records the attempt a level is on in attempts.json and the scene snapshot (PRD 0003 N5),
 * written at once so an interrupted run loses nothing.
 */
function record(id, desc) {
  if (desc.attempt === (attempts[id] ?? 0)) return;
  attempts[id] = desc.attempt;
  snapshot.levels[id] = `${desc.attempt}:${desc.fingerprint}`;
  const sorted = Object.fromEntries(
    Object.entries(attempts).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(ATTEMPTS, `${JSON.stringify(sorted, null, 2)}\n`);
  writeFileSync(SNAPSHOT, `${JSON.stringify(snapshot, null, 2)}\n`);
}

if (flag('index-only')) {
  writeIndex();
  writeCredits();
  console.log(`Indexed ${store}`);
  process.exit(0);
}

if (flag('plan')) {
  plan();
  process.exit(0);
}

const results = [];
console.log(`Rendering ${ids.length} level(s) at ${quality} quality into ${store}`);
for (const id of ids) {
  const t = Date.now();
  const r = await renderOne(id);
  results.push(r);
  // A level that could not be made valid leaves the store, rather than keep images of an
  // earlier scene: the game plays it as before until a later render makes it valid.
  if (r.error && dropLevel(store, id)) r.dropped = true;
  console.log(
    `${id}: ${r.error ? `FAILED ${r.error.join('; ')}` : r.reused ? 'reused' : `rendered (attempt ${r.attempt})`} ${((Date.now() - t) / 1000).toFixed(1)}s`,
  );
}
writeIndex();
writeCredits();
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'report.json'), `${JSON.stringify({ quality, results }, null, 1)}\n`);
const failed = results.filter((r) => r.error);
console.log(
  `${results.length - failed.length}/${results.length} valid, ${results.filter((r) => r.reused).length} reused`,
);
if (failed.length) process.exit(1);

/** The store's index: which levels it holds (the game only uses rendered levels it lists). */
function writeIndex() {
  // A shard can be given no levels (more shards than levels), and the store may not exist yet.
  mkdirSync(store, { recursive: true });
  const levels = {};
  for (const mode of ['classic', 'perspective']) {
    const dir = join(store, mode);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const json = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      levels[json.id] = {
        fingerprint: json.fingerprint,
        renderKey: json.renderKey,
        quality: json.quality,
      };
    }
  }
  const sorted = Object.fromEntries(Object.entries(levels).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(
    join(store, 'index.json'),
    `${JSON.stringify({ schema: 1, levels: sorted }, null, 1)}\n`,
  );
}

/**
 * The store's credits (PRD 0003 RO3, ADR-0016): every asset any level in the store uses, with
 * its author, licence and source, from the asset manifest. Settings lists it.
 */
function writeCredits() {
  writeFileSync(
    join(store, 'credits.json'),
    `${JSON.stringify(storeCredits(store, manifest), null, 1)}\n`,
  );
}

/**
 * What a render of these levels would do (issue #26), without running Blender: which levels the
 * store already holds with the same render key (reused) and which would be re-rendered, and
 * why. A level that fails validation and is recomposed is re-rendered whatever the plan says.
 */
function plan() {
  const rows = ids.map((id) => {
    const { mode, level } = parseLevelId(id);
    const desc = generateScene(mode, level);
    const stored = flag('force')
      ? { reuse: false, why: '--force' }
      : storedLevel(store, mode, level, renderKey(desc));
    return { id, ...stored };
  });
  const render = rows.filter((r) => !r.reuse);
  console.log(
    `**Render plan** (${quality} quality): ${rows.length} level(s), ` +
      `${rows.length - render.length} reused, ${render.length} to render.`,
  );
  if (!render.length) return;
  const why = new Map();
  for (const r of render) why.set(r.why, [...(why.get(r.why) ?? []), r.id]);
  console.log('');
  for (const [reason, list] of why) {
    console.log(`- ${reason} (${list.length}): ${list.join(', ')}`);
  }
}
