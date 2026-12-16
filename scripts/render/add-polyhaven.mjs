#!/usr/bin/env node
/**
 * Adds Poly Haven assets to render/assets/manifest.json (ADR-0016), with their name, authors,
 * licence, source and today's date from Poly Haven's API; then `pnpm render:assets` fetches and
 * prepares them.
 *
 *   pnpm render:add-asset <polyhaven id> [--simplify 0.5] [--join] [--resolution 1k] [--date 2026-12-16]
 *
 * The type (model, texture or sky) comes from Poly Haven. Entries already in the manifest are
 * left as they are. Poly Haven asks automated clients for a descriptive User-Agent; this uses a
 * generic one.
 */
import { readManifest, writeManifest } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const valued = new Set(['--simplify', '--resolution', '--date']);
const ids = argv.filter((a, i) => !a.startsWith('--') && !valued.has(argv[i - 1]));
const UA = { 'User-Agent': 'spot-the-difference-asset-fetch/1.0' };
const TYPES = { 0: 'hdri', 1: 'texture', 2: 'model' };
const DIRS = { hdri: 'hdri', texture: 'textures', model: 'models' };

const manifest = readManifest();
const known = new Set(manifest.assets.map((a) => a.id));
for (const id of ids) {
  const key = `ph:${id}`;
  if (known.has(key)) {
    console.log(`${key}: already in the manifest`);
    continue;
  }
  const res = await fetch(`https://api.polyhaven.com/info/${id}`, { headers: UA });
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`);
  const info = await res.json();
  const type = TYPES[info.type];
  const fetchSpec = {
    provider: 'polyhaven',
    id,
    resolution: opt('resolution', type === 'hdri' ? '2k' : '1k'),
  };
  if (opt('simplify')) fetchSpec.simplify = Number(opt('simplify'));
  if (argv.includes('--join')) fetchSpec.join = true;
  const entry = {
    id: key,
    name: info.name,
    type,
    store: 'cc0',
    sourceUrl: `https://polyhaven.com/a/${id}`,
    author: Object.keys(info.authors).join(', '),
    licence: 'CC0 1.0',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    acquired: opt('date', new Date().toISOString().slice(0, 10)),
    fetch: fetchSpec,
  };
  if (type === 'model') entry.dimensionsMm = info.dimensions.map((d) => Math.round(d));
  entry.path = `${DIRS[type]}/${id}${type === 'model' ? '.blend' : type === 'hdri' ? '.hdr' : ''}`;
  manifest.assets.push(entry);
  console.log(`${key}: added (${type}, by ${entry.author})`);
}
writeManifest(manifest);
