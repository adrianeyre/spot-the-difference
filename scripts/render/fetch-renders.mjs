/**
 * Fetches the render store version pinned in render/render-version.json into public/renders,
 * checking every file against the version's manifest (issue #26). With no version pinned it does
 * nothing: a site built then has no levels to play, and fails the site check.
 *
 *   node scripts/render/fetch-renders.mjs [--version <v>]
 *
 * A pinned version that can't be fetched, or fails its check, always fails: the render workflow
 * starts from it to reuse its unchanged levels and publishes on top of it, so carrying on
 * without it would re-render every level, and publish a store without the levels it didn't
 * render (another theme's, say). To render from nothing, set the pin's version to null.
 *
 * The repository is private, so the files are downloaded through the GitHub API with a token:
 * GH_TOKEN or GITHUB_TOKEN (the workflows pass theirs), else the GitHub CLI's login.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FILE_MANIFEST, PIN, sha256, STORE_DIR, TARBALL, verifyFiles } from './store.mjs';

const REPO = process.env.RENDER_STORE_REPO ?? 'adrianeyre/spot-the-difference';
const args = process.argv.slice(2);
const at = args.indexOf('--version');
const pin = existsSync(PIN) ? JSON.parse(readFileSync(PIN, 'utf8')) : { version: null };
const version = at >= 0 ? args[at + 1] : pin.version;

if (!version) {
  console.log('No render store version pinned: nothing to fetch.');
  process.exit(0);
}

const tag = `renders-${version}`;
const tmp = join(tmpdir(), `renders-${process.pid}`);
mkdirSync(tmp, { recursive: true });

/**
 * A GitHub token, if there is one: GH_TOKEN or GITHUB_TOKEN (the workflows), else the GitHub
 * CLI's login (a local checkout). A private repository's release files can only be downloaded
 * with one; a public repository's need none.
 */
function githubToken() {
  const env = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (env) return env;
  try {
    return execFileSync('gh', ['auth', 'token'], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

const token = githubToken();
let release = null;

/**
 * Where to download a release file from, and how. With a token, through the API (the only way
 * into a private repository's releases): the asset's API URL, asked for as a binary. Without
 * one, the public download URL.
 */
async function assetRequest(name) {
  if (!token) return { url: `https://github.com/${REPO}/releases/download/${tag}/${name}` };
  const auth = { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };
  if (!release) {
    const url = `https://api.github.com/repos/${REPO}/releases/tags/${tag}`;
    const res = await fetch(url, { headers: { ...auth, Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    release = await res.json();
  }
  const asset = release.assets?.find((a) => a.name === name);
  if (!asset) throw new Error(`${tag} has no file ${name}`);
  // The API redirects to storage; fetch drops the Authorization header on that cross-origin hop.
  return { url: asset.url, headers: { ...auth, Accept: 'application/octet-stream' } };
}

const download = async (name) => {
  const { url, headers } = await assetRequest(name);
  const res = await fetch(url, { headers });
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
  console.error(String(e.message ?? e));
  process.exitCode = 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
