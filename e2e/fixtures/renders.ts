import {
  copyFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { LEVEL_COUNT } from '../../src/generator/constants';
import { generateLevel } from '../../src/generator/level';
import type { Mode } from '../../src/generator/types';
import { generateScene } from '../../scenegen/generate';
import { storeCredits } from '../../scripts/render/store.mjs';

/**
 * A render store for the end-to-end tests (PRD 0003, ADR-0015): every level in both modes, so
 * the suite plays rendered levels exactly as the site will.
 *
 * The images are real renders (the Park style frames in docs/images/style-frames/), encoded as
 * the pipeline encodes them: 1600 × 1200 AVIF and WebP as close to the 250 KB limit as they go,
 * so load times are measured at the worst size a level can ship (LI2). Each level gets its own
 * files, hard-linked to those, so every level's images have their own URLs.
 *
 * The hit areas are the level's SVG generator's, so a test can work out where each difference
 * is (e2e/helpers.ts) without reading the store. The pictures don't show those differences:
 * the tests check play, not the art.
 *
 * Each level lists the assets of the 3D scene its pictures come from, and credits.json is
 * written from those and the asset manifest by the render pipeline's own code (store.mjs), so
 * the Settings test checks the credits as the site ships them.
 */
export const RENDERS_DIR = 'dist-e2e/renders';

const FRAMES = 'docs/images/style-frames/park';
const MAX_BYTES = 250 * 1024;

/**
 * The levels whose style frames the images come from: Park's first (Easy) and last (Extremely
 * Hard). The overhead frame between them moves when the view ladder changes; these two don't.
 */
const EASY_FRAME = 1;
const EXTREME_FRAME = 196;
const frameLevel = (level: number) => (level <= 100 ? EASY_FRAME : EXTREME_FRAME);
const frameId = (mode: Mode, frame: number) => `${mode}-${String(frame).padStart(3, '0')}`;
const FRAME_IDS = (['classic', 'perspective'] as const).flatMap((mode) => [
  frameId(mode, EASY_FRAME),
  frameId(mode, EXTREME_FRAME),
]);
const frameOf = (mode: Mode, level: number) => frameId(mode, frameLevel(level));

/** The assets of the scene a level's pictures come from (its style frame's level). */
const sceneAssets = new Map<string, string[]>();
function assetsOf(mode: Mode, level: number): string[] {
  const frame = frameOf(mode, level);
  if (!sceneAssets.has(frame))
    sceneAssets.set(frame, generateScene(mode, frameLevel(level)).assets);
  return sceneAssets.get(frame)!;
}

/**
 * A level's JSON in the store, in the shape the render pipeline writes (scripts/render/encode.mjs,
 * src/realistic/rendered.ts).
 */
export function fixtureLevel(mode: Mode, level: number, placeholders: Record<string, string>) {
  const l = generateLevel(mode, level);
  const frame = frameOf(mode, level);
  const image = (view: 'original' | 'altered') => ({
    avif: `${level}-${view}.avif`,
    webp: `${level}-${view}.webp`,
    placeholder: placeholders[`${frame}-${view}`] ?? '',
  });
  return {
    schema: 1,
    id: `${mode}-${String(level).padStart(3, '0')}`,
    mode,
    level,
    tier: l.tier,
    theme: l.theme,
    parTimeSeconds: l.parTimeSeconds,
    generatorVersion: l.generatorVersion,
    fingerprint: l.fingerprint,
    assets: assetsOf(mode, level),
    width: 1600,
    height: 1200,
    images: { original: image('original'), altered: image('altered') },
    differences: l.differences.map((d) => ({
      id: d.id,
      kind: d.type,
      bounds: d.bounds,
      hitArea: d.hitArea,
      ...(d.outline ? { outline: d.outline } : {}),
      ...(d.altered ? { altered: d.altered } : {}),
    })),
  };
}

/** Encodes `src` in `format` at the highest quality that fits the limit. */
async function encode(src: string, out: string, format: 'avif' | 'webp') {
  const steps = format === 'avif' ? [80, 72, 64, 58, 52, 46, 40] : [92, 86, 82, 76, 70, 62, 54];
  for (const quality of steps) {
    const img = sharp(src);
    const buf =
      format === 'avif'
        ? await img.avif({ quality, effort: 2, chromaSubsampling: '4:2:0' }).toBuffer()
        : await img.webp({ quality, effort: 4 }).toBuffer();
    if (buf.length <= MAX_BYTES || quality === steps.at(-1)) {
      writeFileSync(out, buf);
      return;
    }
  }
}

/** Writes the store to `dir`, replacing whatever was there. */
export async function buildFixtureRenders(dir = RENDERS_DIR): Promise<void> {
  rmSync(dir, { recursive: true, force: true });
  const base = join(dir, 'frames');
  mkdirSync(base, { recursive: true });
  const placeholders: Record<string, string> = {};
  await Promise.all(
    FRAME_IDS.flatMap((frame) =>
      (['original', 'altered'] as const).map(async (view) => {
        const src = join(FRAMES, `${frame}-${view}.webp`);
        await encode(src, join(base, `${frame}-${view}.avif`), 'avif');
        await encode(src, join(base, `${frame}-${view}.webp`), 'webp');
        const ph = await sharp(src).resize(48, 36).blur(1.2).webp({ quality: 40 }).toBuffer();
        placeholders[`${frame}-${view}`] = `data:image/webp;base64,${ph.toString('base64')}`;
      }),
    ),
  );
  const index: Record<string, { fingerprint: string }> = {};
  for (const mode of ['classic', 'perspective'] as const) {
    mkdirSync(join(dir, mode), { recursive: true });
    for (let level = 1; level <= LEVEL_COUNT; level++) {
      const json = fixtureLevel(mode, level, placeholders);
      writeFileSync(join(dir, mode, `${level}.json`), JSON.stringify(json));
      index[json.id] = { fingerprint: json.fingerprint };
      for (const view of ['original', 'altered'])
        for (const ext of ['avif', 'webp']) {
          const from = join(base, `${frameOf(mode, level)}-${view}.${ext}`);
          const to = join(dir, mode, `${level}-${view}.${ext}`);
          try {
            linkSync(from, to);
          } catch {
            copyFileSync(from, to);
          }
        }
    }
  }
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ schema: 1, levels: index }));
  writeFileSync(
    join(dir, 'credits.json'),
    JSON.stringify(
      storeCredits(dir, JSON.parse(readFileSync('render/assets/manifest.json', 'utf8'))),
    ),
  );
}

/** Sizes of the largest fixture images, for the performance test's log. */
export function largestImageBytes(dir = RENDERS_DIR): number {
  const base = join(dir, 'frames');
  if (!existsSync(base)) return 0;
  let max = 0;
  for (const frame of FRAME_IDS)
    for (const view of ['original', 'altered'])
      max = Math.max(max, statSync(join(base, `${frame}-${view}.avif`)).size);
  return max;
}
