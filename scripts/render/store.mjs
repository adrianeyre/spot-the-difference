/**
 * The render store (ADR-0015, issue #26): each full render is published as a GitHub release
 * named `renders-<version>`, holding `renders.tar.gz` (the contents of public/renders) and
 * `renders-manifest.json` (every file with its size and sha256). The site build fetches the
 * version pinned in render/render-version.json, so the same commit always ships the same images.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { creditsFor } from './asset-checks.mjs';
import { ROOT } from './lib.mjs';

export const PIN = join(ROOT, 'render/render-version.json');
export const STORE_DIR = join(ROOT, 'public/renders');
export const TARBALL = 'renders.tar.gz';
export const FILE_MANIFEST = 'renders-manifest.json';

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** Every file under `dir`, sorted, with its size and sha256. */
export function listFiles(dir) {
  const out = {};
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else {
        const buf = readFileSync(p);
        out[relative(dir, p).split('\\').join('/')] = { bytes: buf.length, sha256: sha256(buf) };
      }
    }
  };
  walk(dir);
  return out;
}

/** Problems with `dir` against a file manifest (missing, changed or unlisted files). */
export function verifyFiles(dir, manifest) {
  const actual = listFiles(dir);
  const problems = [];
  for (const [path, f] of Object.entries(manifest.files)) {
    if (!actual[path]) problems.push(`${path}: missing`);
    else if (actual[path].sha256 !== f.sha256) problems.push(`${path}: hash differs`);
  }
  for (const path of Object.keys(actual)) {
    if (!manifest.files[path]) problems.push(`${path}: not in the manifest`);
  }
  return problems;
}

/**
 * Whether a level already in a render store folder can be reused as it is (issue #26): it is
 * there, it was rendered with the same render key, and all its images are there. Returns
 * `{ reuse: true, json }` with the stored level JSON, or `{ reuse: false, why }`.
 */
export function storedLevel(storeDir, mode, level, key) {
  const jsonPath = join(storeDir, mode, `${level}.json`);
  if (!existsSync(jsonPath)) return { reuse: false, why: 'not in the store' };
  const json = JSON.parse(readFileSync(jsonPath, 'utf8'));
  if (json.renderKey !== key) return { reuse: false, why: 'render key changed' };
  const files = Object.values(json.images ?? {}).flatMap((i) => [i.avif, i.webp]);
  if (!files.length || !files.every((f) => existsSync(join(storeDir, mode, f)))) {
    return { reuse: false, why: 'images missing' };
  }
  return { reuse: true, json };
}

/**
 * Removes a level from a render store folder (its JSON and images), so a level that could not
 * be made valid is never published with images of an earlier scene. Returns whether it was there.
 */
export function dropLevel(storeDir, id) {
  const [mode, num] = id.split('-');
  const jsonPath = join(storeDir, mode, `${Number(num)}.json`);
  if (!existsSync(jsonPath)) return false;
  const json = JSON.parse(readFileSync(jsonPath, 'utf8'));
  for (const image of Object.values(json.images ?? {})) {
    for (const f of [image.avif, image.webp]) rmSync(join(storeDir, mode, f), { force: true });
  }
  rmSync(jsonPath);
  return true;
}

/**
 * The store's credits.json (PRD 0003 RO3, ADR-0016): every asset any level in `storeDir` uses,
 * with its author, licence and source from the asset manifest. Settings lists it. Fails naming
 * any asset the manifest lacks.
 */
export function storeCredits(storeDir, manifest) {
  const used = new Set();
  for (const mode of ['classic', 'perspective']) {
    const dir = join(storeDir, mode);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      for (const a of JSON.parse(readFileSync(join(dir, f), 'utf8')).assets ?? []) used.add(a);
    }
  }
  return { schema: 1, assets: creditsFor(manifest, used) };
}
