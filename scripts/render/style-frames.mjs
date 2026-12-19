/**
 * Style frames (PRD 0003 AD3, issue #30): before a theme is mass-rendered, one Easy and one
 * Extremely Hard level of it, in both modes, at full quality, with at least one overhead view,
 * for the product owner to approve.
 *
 *   node scripts/render/style-frames.mjs --theme park [--quality full] [--recompose 24]
 *
 * Picks the theme's first level, its first Extremely Hard level whose Perspective view is
 * directly overhead, and its last level (the busiest scene, about 120 objects); renders them (reusing the store's renders when they are current); and
 * copies the images, with a page listing them, to docs/images/style-frames/<theme>/ for review.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateScene } from '../../scenegen/generate.ts';
import { levelId } from '../../scenegen/ids.ts';
import { themeOf, tierOf } from '../../scenegen/ramp.ts';
import { ROOT } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const theme = opt('theme', 'park');
const quality = opt('quality', 'full');
const store = opt('store', 'public/renders');
const recompose = opt('recompose');

const levels = Array.from({ length: 200 }, (_, i) => i + 1).filter((l) => themeOf(l) === theme);
const easy = levels[0];
const extremes = levels.filter((l) => tierOf(l).id === 'extreme');
const extreme =
  extremes.find((l) => generateScene('perspective', l).views.altered.viewClass === 'overhead') ??
  extremes[0];
const busiest = levels[levels.length - 1];
const picked = [...new Set([easy, extreme, busiest])];
const ids = picked.flatMap((l) => [levelId('classic', l), levelId('perspective', l)]);

console.log(`Style frames for ${theme}: ${ids.join(', ')}`);
execFileSync(
  process.execPath,
  [
    join(ROOT, 'scripts/render/render-levels.mjs'),
    ...ids,
    '--quality',
    quality,
    '--store',
    store,
    ...(recompose ? ['--recompose', recompose] : []),
  ],
  { stdio: 'inherit' },
);

const out = join(ROOT, 'docs/images/style-frames', theme);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const rows = [];
for (const id of ids) {
  const [mode] = id.split('-');
  const json = JSON.parse(
    readFileSync(join(ROOT, store, mode, `${Number(id.split('-')[1])}.json`), 'utf8'),
  );
  const scene = generateScene(mode, json.level);
  for (const view of ['original', 'altered']) {
    copyFileSync(join(ROOT, store, mode, json.images[view].webp), join(out, `${id}-${view}.webp`));
  }
  rows.push(
    `## ${id}: ${tierOf(json.level).name}, ${mode === 'classic' ? 'Classic' : 'Perspective'}\n\n` +
      `Altered view: ${scene.views.altered.viewClass} (yaw ${scene.views.altered.yaw}°, pitch ` +
      `${scene.views.altered.pitch}°). ${json.differences.length} differences: ` +
      `${json.differences.map((d) => d.kind).join(', ')}. ` +
      `${scene.objects.filter((o) => o.role === 'play').length} objects.\n\n` +
      `| Original | Altered |\n| --- | --- |\n` +
      `| ![${id} original](${id}-original.webp) | ![${id} altered](${id}-altered.webp) |\n`,
  );
}
writeFileSync(
  join(out, 'README.md'),
  `# ${theme[0].toUpperCase()}${theme.slice(1)} style frames\n\n` +
    `Rendered at ${quality} quality by \`pnpm render:style-frames --theme ${theme}\` for the ` +
    `product owner's review (PRD 0003 AD3). The theme is mass-rendered only once they are ` +
    `approved.\n\n${rows.join('\n')}`,
);
console.log(`Style frames written to ${out}`);
