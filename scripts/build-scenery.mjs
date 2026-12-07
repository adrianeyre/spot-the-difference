#!/usr/bin/env node
/**
 * Builds the journey map's CC0 scenery (PRD JM4, ADR-0007).
 *
 *   pnpm assets:scenery
 *
 * 1. Downloads the source packs into scripts/.cache/ (gitignored) unless already cached, and
 *    checks each archive against a pinned SHA-256.
 * 2. Extracts only the models it needs (system `unzip`).
 * 3. For each scenery asset, bakes every source material / palette-texture colour into vertex
 *    colours, recolours to the map's palette, merges everything into ONE mesh with ONE material
 *    (so the renderer draws each asset with one InstancedMesh), normalises it to world units
 *    (base on y = 0, centred on x/z) and writes:
 *      public/assets/scenery/<id>.glb       (LOD 0)
 *      public/assets/scenery/<id>.lod1.glb  (LOD 1, meshopt-simplified to ~30% of triangles)
 *    Both are compressed with EXT_meshopt_compression (+ KHR_mesh_quantization).
 * 4. Writes public/assets/scenery/PROVENANCE.md.
 *
 * The output is deterministic: running it twice produces byte-identical files.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'scripts/.cache');
const OUT = join(ROOT, 'public/assets/scenery');
const LOD1_RATIO = 0.3;

// --- Sources -------------------------------------------------------------------------------
// All packs are by Kenney (www.kenney.nl), CC0 1.0, mirrored by the author on OpenGameArt
// (kenney.nl blocks scripted downloads). Each archive contains a License.txt stating CC0.

const RETRIEVED = '2026-12-06';
const SOURCES = {
  nature: {
    title: 'Nature Kit (2.1)',
    page: 'https://opengameart.org/content/nature-kit',
    url: 'https://opengameart.org/sites/default/files/Nature%20Kit%20%282.1%29.zip',
    sha256: 'fa7974a0d342bfe63c38664ba9f8ec1a4aab8ea25f099bdc56870e33588c4d9d',
    modelDir: 'Models/GLTF format',
  },
  survival: {
    title: 'Survival Kit (2.0)',
    page: 'https://opengameart.org/content/survival-kit',
    url: 'https://opengameart.org/sites/default/files/kenney_survival-kit.zip',
    sha256: 'c3586341b5932c87eb43d75d915434f47daed168b17ed36a03e8ca9977c7443e',
    modelDir: 'Models/GLB format',
  },
  holiday: {
    title: 'Holiday Kit (2.0)',
    page: 'https://opengameart.org/content/holiday-kit',
    url: 'https://opengameart.org/sites/default/files/kenney_holiday-kit.zip',
    sha256: 'fde4d514d7297388d98058e8933ff614e071886f7ce57f9aea4b00d7698dd769',
    modelDir: 'Models/GLB format',
  },
  platformer: {
    title: 'Platformer Kit (1.1)',
    page: 'https://opengameart.org/content/platformer-kit',
    url: 'https://opengameart.org/sites/default/files/kenney_platformerKit_0.zip',
    sha256: 'f25eca0c70ce0b5ea4075547ad84e386cb3999c30eb9f4c95133bea5d7e1bd39',
    modelDir: 'Models/GLTF format',
  },
  graveyard: {
    title: 'Graveyard Kit (5.0)',
    page: 'https://opengameart.org/content/graveyard-kit',
    url: 'https://opengameart.org/sites/default/files/kenney_graveyard-kit_5.0.zip',
    sha256: '1a93613f2e5675f3310acf49ec9ef13ae7adeb756ac3b205bfb6cc9311a81062',
    modelDir: 'Models/GLB format',
  },
};

// --- Palette -------------------------------------------------------------------------------
// Kenney's Nature Kit ships in a teal/orange palette; these sRGB colours retint it to match the
// map's ground colours (src/world/world.ts) and the code-built landmarks.

const NATURE_PALETTE = {
  leafsGreen: '#5da84a',
  leafsDark: '#2f7d4f',
  leafsFall: '#e58a3a',
  woodBark: '#8a5a3b',
  woodBarkDark: '#6b4532',
  woodBirch: '#e3dccd',
  woodInner: '#e6c495',
  grass: '#6cbb4c',
  dirt: '#8b6a4a',
  stone: '#a7a39b',
  colorRed: '#e04f4a',
  colorPurple: '#9a6fdb',
  colorYellow: '#f4c84a',
  wood: '#b67d4d',
  woodDark: '#7d5534',
  gold: '#f2c14e',
  _defaultMat: '#f1e9d8',
};

const ICE = '#cdeffa';
const CHARCOAL = '#2f2a28';
const STONE = '#9d998f';

/**
 * Scenery assets. `size` normalises the model to world units: `height` (y extent) or `width`
 * (largest horizontal extent). `parts` are merged into one mesh; `drop` removes primitives by
 * material name; `colors` overrides the palette by material name; `tint` maps a sampled
 * texture colour; `shade(rgb, p)` recolours per vertex after normalising (p.yFrac is 0 at the
 * base, 1 at the top).
 */
const ASSETS = [
  // Trees
  { id: 'tree-oak', title: 'Oak tree', size: { height: 3.6 }, parts: [{ src: 'nature:tree_oak' }] },
  {
    id: 'tree-round',
    title: 'Round tree',
    size: { height: 4.2 },
    parts: [{ src: 'nature:tree_default' }],
  },
  {
    id: 'tree-detailed',
    title: 'Leafy tree',
    size: { height: 3.9 },
    parts: [{ src: 'nature:tree_detailed', drop: ['_defaultMat'] }],
  },
  {
    id: 'tree-fat',
    title: 'Bushy tree',
    size: { height: 3.2 },
    parts: [{ src: 'nature:tree_fat' }],
  },
  {
    id: 'tree-autumn',
    title: 'Autumn birch',
    size: { height: 3.7 },
    parts: [{ src: 'nature:tree_oak_fall' }],
  },
  {
    id: 'pine-tall',
    title: 'Tall pine',
    size: { height: 5.4 },
    parts: [{ src: 'nature:tree_pineTallA_detailed' }],
  },
  {
    id: 'pine-round',
    title: 'Round pine',
    size: { height: 4.4 },
    parts: [{ src: 'nature:tree_pineRoundC' }],
  },
  {
    id: 'pine-small',
    title: 'Small pine',
    size: { height: 2.6 },
    parts: [{ src: 'nature:tree_pineSmallA' }],
  },
  {
    id: 'pine-snowy',
    title: 'Snowy pine',
    size: { height: 4.8 },
    parts: [{ src: 'holiday:tree-snow-a' }],
  },
  {
    id: 'pine-snowy-small',
    title: 'Small snowy pine',
    size: { height: 3.3 },
    parts: [{ src: 'holiday:tree-snow-c' }],
  },
  {
    id: 'tree-dead',
    title: 'Dead tree',
    size: { height: 3.8 },
    parts: [
      { src: 'nature:tree_default_fall', drop: ['leafsFall'], colors: { woodBirch: '#8f877b' } },
    ],
  },
  {
    id: 'tree-burnt',
    title: 'Burnt tree',
    size: { height: 3.5 },
    parts: [{ src: 'nature:tree_oak_fall', drop: ['leafsFall'], colors: { woodBirch: CHARCOAL } }],
    shade: (rgb, p) => (p.yFrac < 0.08 ? mix(rgb, hex('#ff6a1f'), 0.55) : rgb),
  },
  {
    id: 'tree-snag',
    title: 'Charred stump',
    size: { height: 2.2 },
    parts: [{ src: 'graveyard:trunk-long', tint: (rgb) => mix(grey(rgb), hex(CHARCOAL), 0.7) }],
  },
  // Bushes and ground cover
  {
    id: 'bush',
    title: 'Bush',
    size: { height: 0.9 },
    parts: [{ src: 'nature:plant_bushDetailed' }],
  },
  {
    id: 'bush-large',
    title: 'Large bush',
    size: { height: 1.4 },
    parts: [{ src: 'nature:plant_bushLarge' }],
  },
  {
    id: 'grass-tuft',
    title: 'Grass tuft',
    size: { height: 0.6 },
    parts: [{ src: 'nature:grass_large', colors: { grass: '#7cc65a' } }],
  },
  {
    id: 'flowers-red',
    title: 'Red flowers',
    size: { height: 0.85 },
    parts: [{ src: 'nature:flower_redA' }],
  },
  {
    id: 'flowers-yellow',
    title: 'Yellow flowers',
    size: { height: 0.85 },
    parts: [{ src: 'nature:flower_yellowA' }],
  },
  {
    id: 'flowers-purple',
    title: 'Purple flowers',
    size: { height: 0.85 },
    parts: [{ src: 'nature:flower_purpleA' }],
  },
  {
    id: 'mushrooms',
    title: 'Mushrooms',
    size: { height: 0.5 },
    parts: [{ src: 'nature:mushroom_redGroup' }],
  },
  // Rocks
  {
    id: 'rock-mossy',
    title: 'Mossy rock',
    size: { width: 2.2 },
    parts: [
      {
        src: 'nature:rock_largeB',
        colors: { dirt: '#8f8a80', grass: '#6aa84a', _defaultMat: STONE },
      },
    ],
  },
  {
    id: 'boulder',
    title: 'Boulder',
    size: { width: 2.4 },
    parts: [{ src: 'nature:stone_largeD', colors: { _defaultMat: STONE } }],
  },
  {
    id: 'rock-tall',
    title: 'Tall rock',
    size: { height: 2.6 },
    parts: [{ src: 'nature:stone_tallB', colors: { _defaultMat: STONE } }],
  },
  {
    id: 'rock-small',
    title: 'Small rock',
    size: { width: 0.9 },
    parts: [{ src: 'nature:stone_smallA', colors: { _defaultMat: STONE } }],
  },
  {
    id: 'lava-rock',
    title: 'Lava rock',
    size: { width: 2.1 },
    parts: [{ src: 'nature:stone_largeF', colors: { stone: '#3a302e', _defaultMat: '#3a302e' } }],
    shade: (rgb, p) => (p.yFrac < 0.22 ? mix(hex('#ff5a1a'), rgb, p.yFrac / 0.22) : rgb),
  },
  {
    id: 'cinder-rock',
    title: 'Cinder rock',
    size: { width: 1.0 },
    parts: [{ src: 'nature:stone_smallB', colors: { stone: '#3a302e', _defaultMat: '#3a302e' } }],
    shade: (rgb, p) => (p.yFrac < 0.15 ? mix(hex('#ff5a1a'), rgb, p.yFrac / 0.15) : rgb),
  },
  {
    id: 'ice-shards',
    title: 'Ice shards',
    size: { height: 2.4 },
    parts: [
      { src: 'platformer:jewel', colors: { gold: ICE }, s: [1.7, 3.2, 1.7] },
      {
        src: 'platformer:jewel',
        colors: { gold: '#d8f3fb' },
        s: [1.36, 2.2, 1.36],
        t: [0.32, 0, 0.1],
        r: [0, 30, -22],
      },
      {
        src: 'platformer:jewel',
        colors: { gold: '#a6dcf2' },
        s: [1.19, 1.7, 1.19],
        t: [-0.28, 0, 0.18],
        r: [10, 70, 25],
      },
      {
        src: 'platformer:jewel',
        colors: { gold: ICE },
        s: [1.02, 1.3, 1.02],
        t: [0.02, 0, -0.32],
        r: [-24, 15, 0],
      },
    ],
  },
  {
    id: 'crystals',
    title: 'Crystals',
    size: { height: 1.8 },
    parts: [
      { src: 'platformer:jewel', colors: { gold: '#a98bf5' }, s: [1.4, 2.0, 1.4] },
      {
        src: 'platformer:jewel',
        colors: { gold: '#c3adfa' },
        s: [0.98, 1.4, 0.98],
        t: [0.3, 0, 0.05],
        r: [0, 20, -25],
      },
      {
        src: 'platformer:jewel',
        colors: { gold: '#8c6ee6' },
        s: [0.84, 1.1, 0.84],
        t: [-0.25, 0, 0.15],
        r: [15, 60, 28],
      },
    ],
  },
  {
    id: 'snow-pile',
    title: 'Snow drift',
    size: { width: 1.9 },
    parts: [{ src: 'holiday:snow-pile' }],
  },
  // Wood
  { id: 'log', title: 'Fallen log', size: { width: 2.0 }, parts: [{ src: 'nature:log' }] },
  {
    id: 'stump',
    title: 'Tree stump',
    size: { height: 0.55 },
    parts: [{ src: 'nature:stump_round' }],
  },
  {
    id: 'log-stack',
    title: 'Log pile',
    size: { width: 1.7 },
    parts: [{ src: 'nature:log_stack' }],
  },
  // Village props
  { id: 'fence', title: 'Fence', size: { width: 2.4 }, parts: [{ src: 'nature:fence_simple' }] },
  { id: 'barrel', title: 'Barrel', size: { height: 0.9 }, parts: [{ src: 'survival:barrel' }] },
  { id: 'crate', title: 'Crate', size: { height: 0.8 }, parts: [{ src: 'survival:box' }] },
  {
    id: 'signpost',
    title: 'Signpost',
    size: { height: 1.5 },
    parts: [{ src: 'survival:signpost' }],
  },
];

// --- Colour helpers ------------------------------------------------------------------------

function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function mix(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}
function grey(rgb) {
  const l = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
  return [l, l, l];
}
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

// --- Minimal PNG decoder (8-bit truecolour / RGBA / palette) for Kenney's colormaps ----------

function decodePng(buf) {
  const sig = '89504e470d0a1a0a';
  if (buf.subarray(0, 8).toString('hex') !== sig) throw new Error('not a PNG');
  let off = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = 0;
  let palette = null;
  let trns = null;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const kind = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      if (data[12] !== 0) throw new Error('interlaced PNG not supported');
    } else if (kind === 'PLTE') palette = data;
    else if (kind === 'tRNS') trns = data;
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    off += 12 + len;
  }
  if (depth !== 8) throw new Error(`PNG bit depth ${depth} not supported`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? px[y * stride + x - channels] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? px[(y - 1) * stride + x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + x] = v & 255;
    }
  }
  /** sRGB colour (0–1) at integer pixel. */
  const at = (x, y) => {
    const i = y * stride + x * channels;
    if (type === 3) {
      const p = px[i];
      void trns;
      return [palette[p * 3] / 255, palette[p * 3 + 1] / 255, palette[p * 3 + 2] / 255];
    }
    if (type === 0 || type === 4) return [px[i] / 255, px[i] / 255, px[i] / 255];
    return [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255];
  };
  return { width, height, at };
}

// --- Download / extract --------------------------------------------------------------------

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

async function ensureSource(key) {
  const src = SOURCES[key];
  const downloads = join(CACHE, 'downloads');
  mkdirSync(downloads, { recursive: true });
  const archive = join(
    downloads,
    decodeURIComponent(src.url.split('/').pop()).replace(/[^\w.-]+/g, '_'),
  );
  if (!existsSync(archive) || sha256(archive) !== src.sha256) {
    console.log(`Downloading ${src.title} …`);
    const res = await fetch(src.url);
    if (!res.ok) throw new Error(`Download failed (${res.status}): ${src.url}`);
    writeFileSync(archive, Buffer.from(await res.arrayBuffer()));
  }
  const digest = sha256(archive);
  if (digest !== src.sha256) {
    throw new Error(`SHA-256 mismatch for ${src.title}: expected ${src.sha256}, got ${digest}`);
  }
  const dir = join(CACHE, 'extracted', key);
  mkdirSync(dir, { recursive: true });
  return { ...src, archive, dir };
}

const extracted = new Set();
function extract(source, file) {
  const entry = `${source.modelDir}/${file}`;
  const out = join(source.dir, entry);
  if (!extracted.has(out)) {
    // GLB models in the newer kits reference a shared palette texture next to them.
    const entries = execFileSync('unzip', ['-Z1', source.archive]).toString().split('\n');
    const wanted = [
      entry,
      ...entries.filter((e) => e.startsWith(`${source.modelDir}/Textures/`) && e.endsWith('.png')),
    ].filter((e) => !existsSync(join(source.dir, e)));
    if (wanted.length)
      execFileSync('unzip', ['-o', '-q', source.archive, ...wanted, '-d', source.dir]);
  }
  extracted.add(out);
  return out;
}

function checkLicence(source) {
  const text = execFileSync('unzip', ['-p', source.archive, 'License.txt']).toString();
  if (!/Creative Commons Zero, CC0/.test(text) || !/publicdomain\/zero\/1\.0/.test(text)) {
    throw new Error(`${source.title}: License.txt does not state CC0 1.0`);
  }
  return text.match(/Created\/distributed by ([^\n(]+)/)?.[1]?.trim() ?? 'Kenney';
}

// --- Geometry ------------------------------------------------------------------------------

const logger = new Logger(Logger.Verbosity.ERROR);
const io = new NodeIO()
  .setLogger(logger)
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

function mat4FromTRS(t = [0, 0, 0], rDeg = [0, 0, 0], s = 1) {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
  const [rx, ry, rz] = rDeg.map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(rx);
  const snx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sny = Math.sin(ry);
  const cz = Math.cos(rz);
  const snz = Math.sin(rz);
  // R = Ry * Rx * Rz, column-major result with scale applied first.
  const r = [
    cy * cz + sny * snx * snz,
    cx * snz,
    -sny * cz + cy * snx * snz,
    -cy * snz + sny * snx * cz,
    cx * cz,
    sny * snz + cy * snx * cz,
    sny * cx,
    -snx,
    cy * cx,
  ];
  // prettier-ignore
  return [
    r[0] * sx, r[1] * sx, r[2] * sx, 0,
    r[3] * sy, r[4] * sy, r[5] * sy, 0,
    r[6] * sz, r[7] * sz, r[8] * sz, 0,
    t[0], t[1], t[2], 1,
  ];
}

function mul4(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

function applyPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

/** Inverse-transpose of the upper 3×3, for normals. */
function normalMatrix(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  // Inverse of the transpose, laid out so applyNormal() reads it column-major.
  // prettier-ignore
  return [
    A / det, B / det, C / det,
    -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det,
    (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det,
  ];
}

function applyNormal(n3, v) {
  const x = n3[0] * v[0] + n3[3] * v[1] + n3[6] * v[2];
  const y = n3[1] * v[0] + n3[4] * v[1] + n3[7] * v[2];
  const z = n3[2] * v[0] + n3[5] * v[1] + n3[8] * v[2];
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

const pngCache = new Map();
function textureSampler(texInfo, texture) {
  if (!pngCache.has(texture)) pngCache.set(texture, decodePng(Buffer.from(texture.getImage())));
  const img = pngCache.get(texture);
  const tt = texInfo.getExtension('KHR_texture_transform');
  const offset = tt?.getOffset() ?? [0, 0];
  const scale = tt?.getScale() ?? [1, 1];
  if (tt && tt.getRotation() !== 0) throw new Error('rotated texture transforms not supported');
  return (uv) => {
    const u = uv[0] * scale[0] + offset[0];
    const v = uv[1] * scale[1] + offset[1];
    const wrap = (t) => t - Math.floor(t);
    const x = Math.min(img.width - 1, Math.floor(wrap(u) * img.width));
    const y = Math.min(img.height - 1, Math.floor(wrap(v) * img.height));
    return img.at(x, y);
  };
}

/** Reads one source model as a triangle soup: { pos: [x,y,z][], nrm: [][], col: sRGB[][] }. */
async function readPart(sources, part) {
  const [key, name] = part.src.split(':');
  const source = sources[key];
  const file = extract(source, `${name}.glb`);
  const doc = await io.read(file);
  const partMatrix = mat4FromTRS(part.t, part.r, part.s ?? 1);
  const soup = { pos: [], nrm: [], col: [], materials: new Set() };
  for (const scene of doc.getRoot().listScenes()) {
    scene.traverse((node) => {
      const mesh = node.getMesh();
      if (!mesh) return;
      const world = mul4(partMatrix, node.getWorldMatrix());
      const nm = normalMatrix(world);
      for (const prim of mesh.listPrimitives()) {
        if (prim.getMode() !== 4) throw new Error(`${part.src}: non-triangle primitive`);
        const material = prim.getMaterial();
        const matName = material?.getName() ?? '_defaultMat';
        soup.materials.add(matName);
        if (part.drop?.includes(matName)) continue;
        const position = prim.getAttribute('POSITION');
        const normal = prim.getAttribute('NORMAL');
        const tex = material?.getBaseColorTexture();
        let colourAt;
        if (tex) {
          const info = material.getBaseColorTextureInfo();
          const uvAttr = prim.getAttribute(`TEXCOORD_${info.getTexCoord()}`);
          const sample = textureSampler(info, tex);
          const factor = material.getBaseColorFactor().slice(0, 3).map(toSrgb);
          colourAt = (i) => {
            let rgb = sample(uvAttr.getElement(i, [0, 0])).map((v, k) => v * factor[k]);
            if (part.tint) rgb = part.tint(rgb);
            return rgb;
          };
        } else {
          const h = part.colors?.[matName] ?? NATURE_PALETTE[matName];
          if (!h) throw new Error(`${part.src}: no palette colour for material "${matName}"`);
          const rgb = hex(h);
          colourAt = () => rgb;
        }
        const indices = prim.getIndices();
        const count = indices ? indices.getCount() : position.getCount();
        for (let k = 0; k < count; k++) {
          const i = indices ? indices.getScalar(k) : k;
          soup.pos.push(applyPoint(world, position.getElement(i, [0, 0, 0])));
          soup.nrm.push(normal ? applyNormal(nm, normal.getElement(i, [0, 0, 0])) : null);
          soup.col.push(colourAt(i));
        }
      }
    });
  }
  for (const d of part.drop ?? []) {
    if (!soup.materials.has(d)) throw new Error(`${part.src}: cannot drop unknown material ${d}`);
  }
  return soup;
}

function faceNormal(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  return n.map((x) => x / l);
}

/** Merges parts, normalises to world units and applies `shade`. */
async function buildSoup(sources, asset) {
  const all = { pos: [], nrm: [], col: [] };
  for (const part of asset.parts) {
    const s = await readPart(sources, part);
    all.pos.push(...s.pos);
    all.nrm.push(...s.nrm);
    all.col.push(...s.col);
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of all.pos)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[k]);
      max[k] = Math.max(max[k], p[k]);
    }
  const scale = asset.size.height
    ? asset.size.height / (max[1] - min[1])
    : asset.size.width / Math.max(max[0] - min[0], max[2] - min[2]);
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  all.pos = all.pos.map((p) => [(p[0] - cx) * scale, (p[1] - min[1]) * scale, (p[2] - cz) * scale]);
  const height = (max[1] - min[1]) * scale;
  for (let t = 0; t < all.pos.length; t += 3) {
    const fn = faceNormal(all.pos[t], all.pos[t + 1], all.pos[t + 2]);
    for (let k = 0; k < 3; k++) if (!all.nrm[t + k]) all.nrm[t + k] = fn;
  }
  if (asset.shade) {
    all.col = all.col.map((c, i) => asset.shade(c, { yFrac: all.pos[i][1] / height }));
  }
  let footprint = 0;
  for (const p of all.pos) footprint = Math.max(footprint, Math.hypot(p[0], p[2]));
  return { ...all, height, footprint };
}

/** LOD 1: position-welded meshopt simplification, then per-face colour transfer. */
function simplifySoup(soup) {
  const key = (p) => p.map((v) => Math.round(v * 1e4)).join(',');
  const map = new Map();
  const verts = [];
  const indices = new Uint32Array(soup.pos.length);
  soup.pos.forEach((p, i) => {
    const k = key(p);
    if (!map.has(k)) {
      map.set(k, verts.length / 3);
      verts.push(...p);
    }
    indices[i] = map.get(k);
  });
  const positions = new Float32Array(verts);
  const triCount = indices.length / 3;
  const target = Math.max(1, Math.round(triCount * LOD1_RATIO)) * 3;
  let [out] = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.06, ['Prune']);
  if (out.length > target * 1.25) {
    [out] = MeshoptSimplifier.simplifySloppy(indices, positions, 3, null, target, 0.25);
  }
  if (out.length < 3) [out] = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.02);
  // Source face centroids + colours for colour transfer.
  const faces = [];
  for (let t = 0; t < soup.pos.length; t += 3) {
    const [a, b, c] = [soup.pos[t], soup.pos[t + 1], soup.pos[t + 2]];
    faces.push({
      c: [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3),
      n: faceNormal(a, b, c),
      col: [0, 1, 2].map((k) => (soup.col[t][k] + soup.col[t + 1][k] + soup.col[t + 2][k]) / 3),
    });
  }
  const res = { pos: [], nrm: [], col: [] };
  for (let t = 0; t < out.length; t += 3) {
    const tri = [0, 1, 2].map((k) =>
      Array.from(positions.subarray(out[t + k] * 3, out[t + k] * 3 + 3)),
    );
    const n = faceNormal(...tri);
    const c = [0, 1, 2].map((k) => (tri[0][k] + tri[1][k] + tri[2][k]) / 3);
    let best = faces[0];
    let bestScore = Infinity;
    for (const f of faces) {
      const d = Math.hypot(f.c[0] - c[0], f.c[1] - c[1], f.c[2] - c[2]);
      const facing = 1 - (f.n[0] * n[0] + f.n[1] * n[1] + f.n[2] * n[2]);
      const score = d * (1 + facing);
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
    }
    for (const p of tri) {
      res.pos.push(p);
      res.nrm.push(n);
      res.col.push(best.col);
    }
  }
  return res;
}

async function writeGlb(soup, id, file) {
  const doc = new Document().setLogger(logger);
  doc.getRoot().getAsset().generator = 'spot-the-difference/scripts/build-scenery.mjs';
  const buffer = doc.createBuffer();
  const n = soup.pos.length;
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.set(soup.pos[i], i * 3);
    nrm.set(soup.nrm[i], i * 3);
    // glTF vertex colours are linear.
    col.set(
      soup.col[i].map((c) => toLinear(Math.min(1, Math.max(0, c)))),
      i * 3,
    );
  }
  const material = doc
    .createMaterial(id)
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(0.85)
    .setMetallicFactor(0);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nrm).setBuffer(buffer))
    .setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(col).setBuffer(buffer))
    .setMaterial(material);
  const mesh = doc.createMesh(id).addPrimitive(prim);
  const node = doc.createNode(id).setMesh(mesh);
  doc.createScene(id).addChild(node);
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const bytes = await io.writeBinary(doc);
  writeFileSync(file, bytes);
  return { bytes: bytes.byteLength, tris: n / 3 };
}

// --- Main ----------------------------------------------------------------------------------

async function main() {
  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  mkdirSync(OUT, { recursive: true });
  const needed = new Set(ASSETS.flatMap((a) => a.parts.map((p) => p.src.split(':')[0])));
  const sources = {};
  for (const key of Object.keys(SOURCES)) {
    if (!needed.has(key)) continue;
    sources[key] = await ensureSource(key);
    sources[key].author = checkLicence(sources[key]);
  }

  const report = [];
  for (const asset of ASSETS) {
    const soup = await buildSoup(sources, asset);
    const lod0 = await writeGlb(soup, asset.id, join(OUT, `${asset.id}.glb`));
    const lod1 = await writeGlb(simplifySoup(soup), asset.id, join(OUT, `${asset.id}.lod1.glb`));
    report.push({ asset, lod0, lod1, height: soup.height, footprint: soup.footprint });
  }

  let total = 0;
  console.log('\nid                   lod0 tris  bytes   lod1 tris  bytes   height  footprint');
  for (const r of report) {
    total += r.lod0.bytes + r.lod1.bytes;
    console.log(
      `${r.asset.id.padEnd(20)} ${String(r.lod0.tris).padStart(9)} ${String(r.lod0.bytes).padStart(6)}` +
        ` ${String(r.lod1.tris).padStart(11)} ${String(r.lod1.bytes).padStart(6)}` +
        `   ${r.height.toFixed(2).padStart(5)}  ${r.footprint.toFixed(2).padStart(6)}`,
    );
  }
  writeFileSync(join(OUT, 'PROVENANCE.md'), provenance(sources, report));
  total += statSync(join(OUT, 'PROVENANCE.md')).size;
  console.log(`\n${report.length} assets, ${(total / 1024).toFixed(1)} KiB in ${OUT}`);
}

function provenance(sources, report) {
  const lines = [
    '# Scenery provenance',
    '',
    'Generated by `scripts/build-scenery.mjs` (`pnpm assets:scenery`); do not edit by hand.',
    '',
    'All scenery models come from Kenney asset packs, released under',
    '[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). CC0 needs no',
    'attribution; we credit the author in Settings anyway (PRD JM4, ADR-0007). The licence was',
    'verified from the `License.txt` inside each archive, which reads “License: (Creative Commons',
    'Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/”.',
    '',
    '## Source archives',
    '',
    '| Pack | Author | Licence | Source URL | Retrieved | SHA-256 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const s of Object.values(sources)) {
    lines.push(
      `| ${s.title} | ${s.author} (www.kenney.nl) | CC0 1.0 | ${s.url} (page: ${s.page}) | ${RETRIEVED} | \`${s.sha256}\` |`,
    );
  }
  lines.push(
    '',
    '## Processing',
    '',
    'Every asset: all source primitives merged into one mesh with one material; material colours',
    'and palette-texture colours baked into vertex colours (`COLOR_0`) and retinted to the map',
    'palette; normalised to world units (base on y = 0, centred on x/z); then `dedup`, `prune`,',
    '`weld` and `meshopt` (EXT_meshopt_compression + KHR_mesh_quantization, meshoptimizer encoder)',
    `via glTF Transform. LOD 1 (\`<id>.lod1.glb\`) is simplified with meshoptimizer to ~${Math.round(LOD1_RATIO * 100)}% of the`,
    'triangles (position-welded, flat-shaded, colours transferred from the nearest source face).',
    '',
    '## Assets',
    '',
    '| id | Pack | Original file(s) | Author | Licence | Extra processing | LOD 0 tris | LOD 1 tris |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const r of report) {
    const packs = [...new Set(r.asset.parts.map((p) => sources[p.src.split(':')[0]].title))];
    const files = [
      ...new Set(
        r.asset.parts.map(
          (p) => `\`${sources[p.src.split(':')[0]].modelDir}/${p.src.split(':')[1]}.glb\``,
        ),
      ),
    ];
    const extra = [];
    const size = r.asset.size.height
      ? `height ${r.asset.size.height}`
      : `width ${r.asset.size.width}`;
    extra.push(`scaled to ${size}`);
    if (r.asset.parts.length > 1)
      extra.push(`${r.asset.parts.length} copies composed into a cluster`);
    const dropped = r.asset.parts.flatMap((p) => p.drop ?? []);
    if (dropped.length) extra.push(`removed ${[...new Set(dropped)].join(', ')} primitives`);
    if (r.asset.parts.some((p) => p.colors || p.tint) || r.asset.shade) extra.push('recoloured');
    lines.push(
      `| ${r.asset.id} | ${packs.join(', ')} | ${files.join(', ')} | Kenney | CC0 1.0 | ${extra.join('; ')} | ${r.lod0.tris} | ${r.lod1.tris} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

await main();
