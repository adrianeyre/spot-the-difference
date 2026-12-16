/**
 * Packs public/renders for publishing as a render store version (issue #26):
 *
 *   node scripts/render/publish-renders.mjs <version> [--out render/out/publish]
 *
 * Writes `renders.tar.gz` and `renders-manifest.json` to the out folder and updates
 * render/render-version.json to pin the new version. The render workflow
 * (.github/workflows/render.yml) then uploads both files as the `renders-<version>` release
 * and opens a pull request with the new pin.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCENE_GENERATOR_VERSION } from '../../scenegen/constants.ts';
import { nonRenderFiles } from './asset-checks.mjs';
import { FILE_MANIFEST, listFiles, PIN, sha256, STORE_DIR, TARBALL } from './store.mjs';

const args = process.argv.slice(2);
const version = args.find((a) => !a.startsWith('--'));
const outAt = args.indexOf('--out');
const out = outAt >= 0 ? args[outAt + 1] : 'render/out/publish';
if (!version || !/^[0-9A-Za-z._-]+$/.test(version)) {
  console.error('Usage: publish-renders.mjs <version> [--out dir]');
  process.exit(2);
}
if (!existsSync(join(STORE_DIR, 'index.json'))) {
  console.error(`${STORE_DIR} has no index.json: render first (pnpm render:levels).`);
  process.exit(1);
}

const files = listFiles(STORE_DIR);
// Only renders are ever published: images and their JSON, never a model or texture (ADR-0016).
const notRenders = nonRenderFiles(Object.keys(files));
if (notRenders.length) {
  console.error(
    `Not publishing: the store holds files that are not renders:\n  ${notRenders.join('\n  ')}`,
  );
  process.exit(1);
}
const index = JSON.parse(readFileSync(join(STORE_DIR, 'index.json'), 'utf8'));
const bytes = Object.values(files).reduce((s, f) => s + f.bytes, 0);
const manifest = {
  schema: 1,
  version,
  generatorVersion: SCENE_GENERATOR_VERSION,
  levels: Object.keys(index.levels).length,
  bytes,
  files,
};
mkdirSync(out, { recursive: true });
const manifestText = `${JSON.stringify(manifest, null, 1)}\n`;
writeFileSync(join(out, FILE_MANIFEST), manifestText);
// Sorted names, fixed owner and times, so the same store always packs to the same bytes (GNU
// tar, as in CI; other tars pack the same files without those guarantees).
const tarball = join(out, TARBALL);
const pack = ['-czf', tarball, '-C', STORE_DIR, '.'];
try {
  execFileSync(
    'tar',
    [
      '--sort=name',
      '--owner=0',
      '--group=0',
      '--numeric-owner',
      '--mtime=2026-01-01 00:00Z',
      ...pack,
    ],
    { stdio: 'pipe' },
  );
} catch {
  execFileSync('tar', pack);
}
writeFileSync(
  PIN,
  `${JSON.stringify({ version, manifestSha256: sha256(Buffer.from(manifestText)) }, null, 2)}\n`,
);
console.log(
  `Packed ${Object.keys(files).length} files (${(bytes / 1024 ** 2).toFixed(1)} MB, ${manifest.levels} levels) as ${version}.`,
);
