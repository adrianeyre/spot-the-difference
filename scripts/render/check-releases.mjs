/**
 * Checks what the repository's GitHub releases publish (ADR-0016, issue #25): no paid model
 * file ever leaves through a release, only renders.
 *
 *   - Every release's attached files: a render store release (`renders-<version>`) holds only
 *     its tarball and manifest, and both list nothing but images and their JSON (the tarball is
 *     downloaded and its entries listed). The game's own releases (`v*`) attach no files.
 *   - Every release tag's source tree, which GitHub serves as the release's source archives:
 *     nothing from the private asset store is in it. With the store checked out, a store file
 *     is found by its content wherever it sits, not only under render/assets/private (unless it
 *     is a CC0 asset's own file: the store's test asset is a copy of one).
 *
 *   node scripts/render/check-releases.mjs [--tag <tag>]   (one release; default all of them)
 *
 * The rules are in asset-checks.mjs. Downloads go through the GitHub API with a token, as
 * fetch-renders.mjs does: GH_TOKEN or GITHUB_TOKEN, else the GitHub CLI's login.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { privateFilesInTree, releaseProblems, RENDER_RELEASE_FILES } from './asset-checks.mjs';
import { readManifest, ROOT, STORES } from './lib.mjs';

const REPO = process.env.RENDER_STORE_REPO ?? 'adrianeyre/spot-the-difference';
const args = process.argv.slice(2);
const at = args.indexOf('--tag');
const onlyTag = at >= 0 ? args[at + 1] : null;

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
const auth = {
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
  'X-GitHub-Api-Version': '2022-11-28',
};

async function api(path) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    headers: { ...auth, Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

async function allReleases() {
  if (onlyTag) return [await api(`releases/tags/${onlyTag}`)];
  const out = [];
  for (let page = 1; ; page++) {
    const batch = await api(`releases?per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}

async function downloadAsset(asset) {
  const res = await fetch(asset.url, { headers: { ...auth, Accept: 'application/octet-stream' } });
  if (!res.ok) throw new Error(`${asset.name}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** The files a render store release asset lists: the tarball's entries, the manifest's files. */
async function entriesOf(asset, tmp) {
  const buf = await downloadAsset(asset);
  if (asset.name === 'renders-manifest.json') return Object.keys(JSON.parse(buf).files ?? {});
  const file = join(tmp, asset.name);
  writeFileSync(file, buf);
  return execFileSync('tar', ['-tzf', file], { encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\n')
    .map((e) => e.replace(/^\.\//, ''))
    .filter((e) => e && !e.endsWith('/'));
}

/** The git blob id of every file in the private store, when it is checked out here. */
function privateBlobs() {
  const blobs = new Set();
  if (!existsSync(STORES.private)) return blobs;
  const files = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      if (name === '.git') continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(STORES.private);
  if (!files.length) return blobs;
  const ids = execFileSync('git', ['hash-object', '--no-filters', '--stdin-paths'], {
    input: files.join('\n'),
    encoding: 'utf8',
  });
  for (const id of ids.split('\n').filter(Boolean)) blobs.add(id);
  return blobs;
}

/** A tag's files with their blob ids (fetching the tag if this clone lacks it). */
function treeOf(tag) {
  const ls = () =>
    execFileSync('git', ['ls-tree', '-r', '--full-tree', `refs/tags/${tag}`], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  let out;
  try {
    out = ls();
  } catch {
    execFileSync('git', ['fetch', '--quiet', 'origin', `refs/tags/${tag}:refs/tags/${tag}`], {
      cwd: ROOT,
    });
    out = ls();
  }
  return out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');
      return { path, blob: meta.split(' ')[2] };
    });
}

const tmp = mkdtempSync(join(tmpdir(), 'check-releases-'));
const problems = [];
let renderFiles = 0;
try {
  const releases = await allReleases();
  const blobs = privateBlobs();
  const cc0Paths = readManifest()
    .assets.filter((a) => a.store === 'cc0' && a.path)
    .map((a) => `render/assets/cc0/${a.path}`);
  for (const r of releases) {
    const assets = [];
    for (const a of r.assets ?? []) {
      const entries =
        RENDER_RELEASE_FILES.includes(a.name) && r.tag_name.startsWith('renders-')
          ? await entriesOf(a, tmp)
          : undefined;
      if (a.name === 'renders.tar.gz' && entries) renderFiles += entries.length;
      assets.push({ name: a.name, entries });
    }
    problems.push(...releaseProblems({ tag: r.tag_name, assets }));
    for (const path of privateFilesInTree(treeOf(r.tag_name), blobs, cc0Paths)) {
      problems.push(`${r.tag_name}: its source archive holds ${path}, from the private store`);
    }
  }
  if (problems.length) {
    console.error(`Release check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    process.exitCode = 1;
  } else {
    const stores = releases.filter((r) => r.tag_name.startsWith('renders-')).length;
    console.log(
      `Release check OK: ${releases.length} release(s) (${stores} render store, ${renderFiles} rendered files), ` +
        `no model files attached and no private-store file in any source archive` +
        (blobs.size ? ` (compared with the ${blobs.size} files of the private store).` : '.'),
    );
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
