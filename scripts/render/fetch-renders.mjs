/**
 * Fetches the render store version pinned in render/render-version.json into public/renders,
 * checking every file against the version's manifest (issue #26). With no version pinned yet it
 * does nothing, and the site builds with SVG levels only.
 *
 *   node scripts/render/fetch-renders.mjs [--version <v>] [--optional]
 *
 * `--optional` (the render workflow, fetching the last version to re-use its unchanged levels)
 * succeeds when there is nothing to fetch.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FILE_MANIFEST, PIN, sha256, STORE_DIR, TARBALL, verifyFiles } from './store.mjs';

const REPO = process.env.RENDER_STORE_REPO ?? 'adrianeyre/spot-the-difference';
const args = process.argv.slice(2);
const optional = args.includes('--optional');
const at = args.indexOf('--version');
const pin = existsSync(PIN) ? JSON.parse(readFileSync(PIN, 'utf8')) : { version: null };
const version = at >= 0 ? args[at + 1] : pin.version;

if (!version) {
  console.log('No render store version pinned: building without rendered levels.');
  process.exit(0);
}

const tag = `renders-${version}`;
const tmp = join(tmpdir(), `renders-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const download = async (name) => {
  const url = `https://github.com/${REPO}/releases/download/${tag}/${name}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(join(tmp, name), buf);
  return buf;
};

try {
  const manifestBuf = await download(FILE_MANIFEST);
  if (at < 0 && pin.manifestSha256 && sha256(manifestBuf) !== pin.manifestSha256) {
    throw new Error(`${tag}: its manifest does not match the pinned hash`);
  }
  await download(TARBALL);
  rmSync(STORE_DIR, { recursive: true, force: true });
  mkdirSync(STORE_DIR, { recursive: true });
  execFileSync('tar', ['-xzf', join(tmp, TARBALL), '-C', STORE_DIR]);
  const problems = verifyFiles(STORE_DIR, JSON.parse(manifestBuf.toString('utf8')));
  if (problems.length) throw new Error(`${tag} failed its check:\n  ${problems.join('\n  ')}`);
  console.log(`Fetched render store ${tag} into ${STORE_DIR}.`);
} catch (e) {
  if (optional) {
    console.log(`No render store fetched (${e.message}); every level will render.`);
  } else {
    console.error(String(e.message ?? e));
    process.exitCode = 1;
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
