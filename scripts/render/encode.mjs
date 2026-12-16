/**
 * Encodes a level's renders for the game (PRD 0003 LI2, LI3): AVIF and WebP at 1600 × 1200,
 * each at most 250 KB (the quality steps down until it fits), a tiny blurred placeholder, and
 * the level's JSON with each difference's hit areas in both views.
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { hitOutline, LIMITS } from './validate.mjs';

/** Encodes `png` to `out`, stepping the quality down until it is within the limit. */
async function fit(png, out, format) {
  const steps = format === 'avif' ? [58, 52, 46, 40, 34, 28] : [82, 76, 70, 62, 54, 46, 38];
  let quality = 0;
  for (quality of steps) {
    // Low-quality renders are half size: scale them up to the game's image size (LI2).
    const img = sharp(png).resize(LIMITS.imageWidth, LIMITS.imageHeight, { kernel: 'lanczos3' });
    const buf =
      format === 'avif'
        ? await img.avif({ quality, effort: 6, chromaSubsampling: '4:2:0' }).toBuffer()
        : await img.webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    if (buf.length <= LIMITS.maxImageBytes || quality === steps.at(-1)) {
      writeFileSync(out, buf);
      break;
    }
  }
  const meta = await sharp(out).metadata();
  return { width: meta.width, height: meta.height, bytes: statSync(out).size, quality };
}

/** A blurred 48 × 36 WebP, inlined as a data URI. */
async function placeholder(png) {
  const buf = await sharp(png).resize(48, 36).blur(1.2).webp({ quality: 40 }).toBuffer();
  return { uri: `data:image/webp;base64,${buf.toString('base64')}`, bytes: buf.length };
}

const clip = (r) => {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  return {
    x,
    y,
    w: Math.min(800, r.x + r.w) - x,
    h: Math.min(600, r.y + r.h) - y,
  };
};

/** The game's view of one difference in one image (LI3). */
function area(v) {
  const outline = hitOutline(v.outline);
  const b = v.bounds;
  const m = LIMITS.hitMargin;
  return {
    bounds: b,
    hitArea: clip({ x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }),
    outline,
    // How much of the difference shows in this image, from the object-ID pass (LI6).
    visible: v.visible,
  };
}

/**
 * Writes `<dir>/<id>-original.avif` … and returns the level JSON (not yet written) plus the
 * image facts for validation.
 */
export async function encodeLevel(desc, measure, renderDir, outDir) {
  mkdirSync(outDir, { recursive: true });
  const files = {};
  const images = {};
  for (const view of ['original', 'altered']) {
    const png = join(renderDir, `${view}.png`);
    const base = `${desc.level}-${view}`;
    files[`${view}.avif`] = await fit(png, join(outDir, `${base}.avif`), 'avif');
    files[`${view}.webp`] = await fit(png, join(outDir, `${base}.webp`), 'webp');
    const ph = await placeholder(png);
    files[`${view}.placeholder`] = { bytes: ph.bytes };
    images[view] = { avif: `${base}.avif`, webp: `${base}.webp`, placeholder: ph.uri };
  }
  const level = {
    schema: 1,
    id: desc.id,
    mode: desc.mode,
    level: desc.level,
    tier: desc.tier,
    theme: desc.theme,
    parTimeSeconds: desc.parTimeSeconds,
    generatorVersion: desc.generatorVersion,
    fingerprint: desc.fingerprint,
    // Every asset the level's scene uses (credits, ADR-0016).
    assets: desc.assets,
    width: LIMITS.imageWidth,
    height: LIMITS.imageHeight,
    images,
    differences: measure.differences.map((d) => {
      const original = area(d.views.original);
      const altered = area(d.views.altered);
      return { id: d.id, kind: d.kind, ...original, altered };
    }),
  };
  return { level, files };
}
