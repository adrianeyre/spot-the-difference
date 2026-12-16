/**
 * What else, besides the scene descriptions, shapes a level's images: the asset set and the
 * render settings. GENERATOR_VERSION covers both (ADR-0003, as amended by ADR-0015), so the
 * scene snapshot records a hash of each and its test fails when one changes without a bump.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repository root. */
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/** The same text on every platform: a checkout with CRLF line endings hashes the same. */
const text = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

const digest = (h: ReturnType<typeof createHash>) => h.digest('hex').slice(0, 16);

/** Fields of a manifest entry that only credit the asset (ADR-0016); they don't change images. */
const CREDIT_FIELDS = new Set(['name', 'sourceUrl', 'author', 'licence', 'licenceUrl', 'acquired']);

/**
 * The asset set: every asset in render/assets/manifest.json with its prepared file's hash, how
 * it was fetched and its size. Editing an asset's credits doesn't change it.
 */
export function assetSetHash(): string {
  const manifest = JSON.parse(text(join(ROOT, 'render/assets/manifest.json'))) as {
    assets: Record<string, unknown>[];
  };
  const assets = manifest.assets
    .map((a) => Object.fromEntries(Object.entries(a).filter(([k]) => !CREDIT_FIELDS.has(k))))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return digest(createHash('sha256').update(JSON.stringify(assets)));
}

/** The render settings: the renderer's code (render/blender/) and the image encoder's. */
export function renderSettingsHash(): string {
  const h = createHash('sha256');
  const blender = join(ROOT, 'render/blender');
  for (const f of readdirSync(blender)
    .filter((f) => f.endsWith('.py'))
    .sort()) {
    h.update(f).update(text(join(blender, f)));
  }
  h.update('encode.mjs').update(text(join(ROOT, 'scripts/render/encode.mjs')));
  return digest(h);
}
