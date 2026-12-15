/**
 * Shared helpers for the render pipeline scripts (ADR-0015, ADR-0016).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const MANIFEST = join(ROOT, 'render/assets/manifest.json');

/** Where each store lives. The private store is a checkout of a private repository (ADR-0016). */
export const STORES = {
  cc0: join(ROOT, 'render/assets/cc0'),
  private: process.env.ASSET_STORE_DIR
    ? resolve(process.env.ASSET_STORE_DIR)
    : join(ROOT, 'render/assets/private'),
};

export function readManifest() {
  return JSON.parse(readFileSync(MANIFEST, 'utf8'));
}

export function writeManifest(manifest) {
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}

/** The prepared file (or folder, for textures) of a stored asset; null for procedural ones. */
export function assetPath(entry) {
  if (entry.store === 'procedural') return null;
  return join(STORES[entry.store], entry.path);
}

/** Blender: $BLENDER, else `blender` on the PATH, else the macOS app bundle. */
export function blenderBinary() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const mac = '/Applications/Blender.app/Contents/MacOS/Blender';
  return existsSync(mac) && !process.env.CI ? mac : 'blender';
}

/** Credits for a set of asset ids: name, author, licence and source, sorted by name. */
export function creditsFor(manifest, ids) {
  return manifest.assets
    .filter((a) => ids.has(a.id))
    .map((a) => ({
      id: a.id,
      name: a.name,
      author: a.author,
      licence: a.licence,
      licenceUrl: a.licenceUrl,
      sourceUrl: a.sourceUrl,
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/**
 * An asset's recorded hash: sha256 over the hex sha256 of each of its files, in name order (a
 * texture is a folder of maps; anything else is one file).
 */
export function hashAsset(path) {
  const files = statSync(path).isDirectory()
    ? readdirSync(path)
        .sort()
        .map((f) => join(path, f))
    : [path];
  const h = createHash('sha256');
  for (const f of files) h.update(createHash('sha256').update(readFileSync(f)).digest('hex'));
  return h.digest('hex');
}
