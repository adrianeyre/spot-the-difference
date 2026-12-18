/**
 * The rules behind the asset checks (ADR-0016, issue #25), kept free of the file system so they
 * can be tested: check-assets.mjs, check-site.mjs and publish-renders.mjs apply them.
 */

/** The fields every manifest entry records (issue #25: source, author, licence, date, store). */
export const REQUIRED_FIELDS = [
  'id',
  'name',
  'type',
  'store',
  'sourceUrl',
  'author',
  'licence',
  'licenceUrl',
  'acquired',
];
export const STORE_KINDS = new Set(['cc0', 'private', 'procedural']);

/** Model, scene and sky files: level assets only ever ship as rendered images. */
export const MODEL_FILE =
  /\.(blend|blend1|glb|gltf|fbx|obj|usd[az]?|hdr|exr|abc|max|ma|mb|c4d|3ds)$/i;
/** The game's own 3D files (the avatar's and the map's scenery, ADR-0007, ADR-0008). */
export const ALLOWED_SITE_MODELS = [/^assets\/avatar\//, /^assets\/scenery\//];
/** What a render store holds: images and their JSON, never a model or texture. */
export const RENDER_FILE = /\.(avif|webp|json)$/;

/**
 * Everything wrong with the manifest, given which levels use which assets.
 *
 * @param {{assets: object[]}} manifest
 * @param {Map<string, string[]>} usedBy asset id → the level ids whose scenes use it
 * @param {object} files
 * @param {boolean} files.privateStorePresent whether the private store is checked out
 * @param {(entry: object) => boolean} files.exists whether a stored asset's file is present
 * @param {(entry: object) => string} files.hash its recorded-style sha256
 * @returns {string[]}
 */
export function manifestProblems(manifest, usedBy, { privateStorePresent, exists, hash }) {
  const problems = [];
  const byId = new Map(manifest.assets.map((a) => [a.id, a]));
  for (const [asset, levels] of [...usedBy].sort(([a], [b]) => a.localeCompare(b))) {
    if (!byId.has(asset)) {
      const some = `${levels.slice(0, 3).join(', ')}${levels.length > 3 ? ', …' : ''}`;
      problems.push(
        `${asset} is used by ${levels.length} level(s) (${some}) but has no manifest entry`,
      );
    }
  }
  const seen = new Set();
  for (const a of manifest.assets) {
    if (a.id && seen.has(a.id)) problems.push(`${a.id}: listed more than once`);
    seen.add(a.id);
    const missing = REQUIRED_FIELDS.filter((k) => !a[k]);
    if (missing.length) {
      problems.push(`${a.id ?? '(no id)'}: manifest entry lacks ${missing.join(', ')}`);
    }
    if (a.acquired && !/^\d{4}-\d{2}-\d{2}$/.test(a.acquired)) {
      problems.push(`${a.id}: acquired "${a.acquired}" is not a YYYY-MM-DD date`);
    }
    if (!STORE_KINDS.has(a.store)) {
      problems.push(`${a.id}: unknown store "${a.store}"`);
      continue;
    }
    if (a.store === 'procedural') continue;
    if (a.store === 'cc0' && !/^CC0/.test(a.licence ?? '')) {
      problems.push(`${a.id}: in the CC0 store but licensed ${a.licence}`);
    }
    if (!a.path) {
      problems.push(`${a.id}: a ${a.store} asset needs a path`);
      continue;
    }
    if (a.store === 'private' && !privateStorePresent) continue;
    if (!exists(a)) {
      problems.push(`${a.id}: ${a.store} file ${a.path} is missing (run pnpm render:assets)`);
    } else if (a.sha256 && hash(a) !== a.sha256) {
      problems.push(`${a.id}: ${a.path} does not match its recorded sha256`);
    }
  }
  return problems;
}

/**
 * Which private-store assets this checkout can read. With `expect`, a missing store or an
 * unreadable private asset is a problem: the render workflow sets it when it was meant to check
 * the store out, so a broken credential fails the run instead of quietly rendering CC0 only.
 */
export function privateStoreReport(manifest, { present, exists, expect = false }) {
  const priv = manifest.assets.filter((a) => a.store === 'private');
  const readable = present ? priv.filter((a) => exists(a)) : [];
  const message = present
    ? `Private asset store present: ${readable.length} of ${priv.length} private asset(s) readable.`
    : `No private asset store: only CC0 and procedural assets (${priv.length} private asset(s) unavailable).`;
  const problems = [];
  if (expect && !present) {
    problems.push('the private asset store was expected but is not checked out');
  } else if (expect) {
    for (const a of priv) if (!exists(a)) problems.push(`${a.id}: ${a.path} is not readable`);
  }
  return { message, problems, readable: readable.map((a) => a.id) };
}

/** Files in a built site that must not ship: level source models, scenes and skies. */
export function forbiddenSiteFiles(relPaths) {
  return relPaths.filter(
    (rel) => MODEL_FILE.test(rel) && !ALLOWED_SITE_MODELS.some((r) => r.test(rel)),
  );
}

/** Files in a render store that are not renders, which publishing refuses. */
export function nonRenderFiles(relPaths) {
  return relPaths.filter((f) => !RENDER_FILE.test(f));
}

/**
 * Credits for a set of asset ids: name, author, licence and source, sorted by name. Fails
 * naming any id the manifest lacks, so a shipped level can never go uncredited.
 */
export function creditsFor(manifest, ids) {
  const byId = new Map(manifest.assets.map((a) => [a.id, a]));
  const unknown = [...ids].filter((id) => !byId.has(id)).sort();
  if (unknown.length) {
    throw new Error(`No manifest entry to credit: ${unknown.join(', ')}`);
  }
  return [...ids]
    .map((id) => byId.get(id))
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
 * The manifest Blender renders a scene with: only the entries of the assets the scene declares.
 * A level's credits are made from its declared assets, so the renderer, which refuses an asset
 * with no manifest entry, can't use one that would go uncredited.
 */
export function declaredManifest(manifest, ids) {
  const declared = new Set(ids);
  return { ...manifest, assets: manifest.assets.filter((a) => declared.has(a.id)) };
}

/**
 * Assets a shipped level uses that the shipped credits.json doesn't list (PRD 0003 RO3): Settings
 * must credit every asset of every level the site ships.
 *
 * @param {Iterable<string[]>} levelAssets each shipped level's asset ids
 * @param {{id: string}[]} credits the entries of the shipped credits.json
 */
export function uncreditedAssets(levelAssets, credits) {
  const credited = new Set(credits.map((c) => c.id));
  const missing = new Set();
  for (const assets of levelAssets) for (const a of assets) if (!credited.has(a)) missing.add(a);
  return [...missing].sort();
}

/** The files a render store release carries (scripts/render/store.mjs). */
export const RENDER_RELEASE_FILES = ['renders-manifest.json', 'renders.tar.gz'];

/**
 * What is wrong with one GitHub release's attached files (ADR-0016): a release may only ever
 * carry renders, never a model. A render store release (`renders-<version>`) holds exactly
 * the tarball and its manifest, and every file in either must be a render (an image or its
 * JSON). The game's own releases attach nothing; a file attached to one is reported, so the
 * check is extended to inspect it before it is allowed.
 *
 * @param {{tag: string, assets: {name: string, entries?: string[]}[]}} release each asset's
 *   name and, for the render store's, the files it lists (the tarball's entries, the
 *   manifest's files)
 */
export function releaseProblems({ tag, assets }) {
  const problems = [];
  if (!tag.startsWith('renders-')) {
    for (const a of assets) problems.push(`${tag}: ${a.name}: the game's releases attach no files`);
    return problems;
  }
  const names = assets.map((a) => a.name);
  for (const name of names) {
    if (!RENDER_RELEASE_FILES.includes(name)) {
      problems.push(`${tag}: ${name}: not a render store file`);
    }
  }
  for (const name of RENDER_RELEASE_FILES) {
    if (!names.includes(name)) problems.push(`${tag}: ${name} is missing`);
  }
  for (const a of assets) {
    if (!RENDER_RELEASE_FILES.includes(a.name)) continue;
    if (!a.entries) {
      problems.push(`${tag}: ${a.name} was not inspected`);
      continue;
    }
    for (const f of nonRenderFiles(a.entries)) {
      problems.push(`${tag}: ${a.name} holds ${f}, which is not a render`);
    }
  }
  return problems;
}

/**
 * Files in a tagged source tree (the archives GitHub attaches to every release) that come from
 * the private store: anything under its checkout folder, or any file whose content is one of the
 * store's files wherever it sits (matched by git blob id). A match that is a CC0 asset's own file
 * is allowed: the same content is published under CC0 (the store's test asset is such a copy).
 *
 * @param {{path: string, blob: string}[]} tree the tag's files
 * @param {Set<string>} privateBlobs the git blob ids of the private store's files, when it is here
 * @param {string[]} cc0Paths repository paths of the CC0 assets' files and folders
 */
export function privateFilesInTree(tree, privateBlobs = new Set(), cc0Paths = []) {
  const isCc0 = (path) => cc0Paths.some((p) => path === p || path.startsWith(`${p}/`));
  return tree
    .filter(
      (f) =>
        f.path.startsWith('render/assets/private/') || (privateBlobs.has(f.blob) && !isCc0(f.path)),
    )
    .map((f) => f.path);
}
