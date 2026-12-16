#!/usr/bin/env node
/**
 * Fetches and prepares the CC0 assets listed in render/assets/manifest.json (ADR-0016).
 *
 *   pnpm render:assets            # fetch anything missing
 *   pnpm render:assets --force    # re-fetch everything
 *
 * For each manifest entry with a `fetch` block (Poly Haven, or a direct URL with its own
 * preparation script, such as Blender Studio's Human Base Meshes for people):
 *
 * - models are downloaded as glTF at the listed resolution into scripts/.cache/, then Blender
 *   (render/blender/prepare_asset.py) imports them, optionally joins their parts into one object
 *   (`join`), optionally decimates them (`simplify`, the fraction of faces kept), puts the origin at the centre of the base, packs the textures and
 *   saves a compressed .blend under render/assets/cc0/models/;
 * - textures (diffuse, OpenGL normal, roughness) are copied to render/assets/cc0/textures/<id>/;
 * - skies (HDRIs) are copied to render/assets/cc0/hdri/<id>.hdr.
 *
 * Then each prepared file's SHA-256 is written back to the manifest (`sha256`), so a render can
 * tell when an asset changed (incremental renders, ADR-0015).
 *
 * Poly Haven asks automated clients for a descriptive User-Agent; this uses a generic one.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { assetPath, blenderBinary, hashAsset, readManifest, ROOT, writeManifest } from './lib.mjs';

const CACHE = join(ROOT, 'scripts/.cache/polyhaven');
const UA = { 'User-Agent': 'spot-the-difference-asset-fetch/1.0' };
const force = process.argv.includes('--force');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);

async function json(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

async function download(url, to, md5) {
  if (existsSync(to) && !force) {
    if (!md5 || createHash('md5').update(readFileSync(to)).digest('hex') === md5) return;
  }
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (md5 && createHash('md5').update(buf).digest('hex') !== md5) {
    throw new Error(`${url}: checksum mismatch`);
  }
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, buf);
}

async function prepareModel(entry) {
  const { id, resolution, simplify, join: joinParts } = entry.fetch;
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  const gltf = files.gltf?.[resolution]?.gltf;
  if (!gltf) throw new Error(`${id}: no glTF at ${resolution}`);
  const dir = join(CACHE, 'models', id);
  await download(gltf.url, join(dir, `${id}.gltf`), gltf.md5);
  for (const [rel, f] of Object.entries(gltf.include ?? {})) {
    await download(f.url, join(dir, rel), f.md5);
  }
  const out = assetPath(entry);
  mkdirSync(dirname(out), { recursive: true });
  execFileSync(
    blenderBinary(),
    [
      '-b',
      '--factory-startup',
      '-noaudio',
      '-P',
      join(ROOT, 'render/blender/prepare_asset.py'),
      '--',
      join(dir, `${id}.gltf`),
      out,
      String(simplify ?? 1),
      ...(joinParts ? ['join'] : []),
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  return out;
}

async function prepareTexture(entry) {
  const { id, resolution } = entry.fetch;
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  const out = assetPath(entry);
  const maps = { diff: 'Diffuse', nor: 'nor_gl', rough: 'Rough' };
  for (const [name, key] of Object.entries(maps)) {
    const f = files[key]?.[resolution]?.jpg;
    if (!f) throw new Error(`${id}: no ${key} at ${resolution}`);
    await download(f.url, join(out, `${name}.jpg`), f.md5);
  }
  return out;
}

async function prepareHdri(entry) {
  const { id, resolution } = entry.fetch;
  const files = await json(`https://api.polyhaven.com/files/${id}`);
  const f = files.hdri?.[resolution]?.hdr;
  if (!f) throw new Error(`${id}: no HDRI at ${resolution}`);
  const out = assetPath(entry);
  await download(f.url, out, f.md5);
  return out;
}

/**
 * A file from a direct URL (an archive is unpacked into the cache), prepared by the entry's own
 * Blender script: `prepare` -- <source file> <out.blend>.
 */
async function prepareFromUrl(entry) {
  const { url, file, prepare } = entry.fetch;
  const dir = join(CACHE, 'url', entry.id.replace(/[^a-z0-9]+/gi, '_'));
  const archive = join(dir, url.split('/').at(-1));
  await download(url, archive);
  if (archive.endsWith('.zip')) execFileSync('unzip', ['-o', '-q', archive, '-d', dir]);
  const out = assetPath(entry);
  mkdirSync(dirname(out), { recursive: true });
  execFileSync(
    blenderBinary(),
    ['-b', '--factory-startup', '-noaudio', '-P', join(ROOT, prepare), '--', join(dir, file), out],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  return out;
}

const manifest = readManifest();
for (const entry of manifest.assets) {
  if (!entry.fetch || entry.store !== 'cc0') continue;
  if (only && entry.id !== only) continue;
  const target = assetPath(entry);
  if (existsSync(target) && !force) continue;
  process.stdout.write(`${entry.id} … `);
  const prepare =
    entry.fetch.provider === 'url'
      ? prepareFromUrl
      : { model: prepareModel, texture: prepareTexture, hdri: prepareHdri }[entry.type];
  await prepare(entry);
  console.log('done');
}

// Record what was prepared, so renders notice when an asset changes.
for (const entry of manifest.assets) {
  if (entry.store !== 'cc0' || !entry.path) continue;
  const p = assetPath(entry);
  if (!existsSync(p)) continue;
  entry.sha256 = hashAsset(p);
}
writeManifest(manifest);
console.log('Manifest checksums updated.');
