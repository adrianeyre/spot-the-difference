#!/usr/bin/env node
/**
 * Builds the avatar assets (PRD AV1, AV2, AV10; ADR-0008).
 *
 *   pnpm assets:avatar
 *
 * Base character: Kenney "Mini Characters" 2.0 (CC0): a stylised, slightly chibi character whose
 * every model shares one 7-bone skeleton (root, legs, torso, arms, head) with every vertex bound
 * rigidly to a single bone. That lets parts be *socketed* onto bones instead of skinned.
 *
 * Outputs (public/assets/avatar/):
 *   rig.glb               skeleton + idle / walk (Kenney) + cheer / wave (authored here)
 *   parts/<id>.glb        one file per mesh option and per theme outfit; each holds one node per
 *                         bone it attaches to, with meshes in that bone's local space and one
 *                         primitive per material *slot* (skin, hair, primary, …) for tinting.
 *                         Vertex colours (COLOR_0) carry the source palette's shading.
 *   manifest.json         part → bytes, bones and slots (used by the size-budget check)
 *   PROVENANCE.md         sources, licences and processing
 *
 * Every part is meshopt-compressed (EXT_meshopt_compression + KHR_mesh_quantization). Colours are
 * baked into vertex colours and material tints, so there are no textures (and so no KTX2).
 * The output is deterministic.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, Logger, NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { decodePng } from './lib/png.mjs';
import { faceNormal } from './avatar/geometry.mjs';
import {
  accessoryParts,
  beardParts,
  faceParts,
  garmentParts,
  hairParts,
  hatParts,
  petParts,
} from './avatar/parts.mjs';
import { OPTIONS } from '../src/avatar/catalogue.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'scripts/.cache');
const OUT = join(ROOT, 'public/assets/avatar');
const RETRIEVED = '2026-12-06';
const SOURCE = {
  title: 'Mini Characters (2.0)',
  author: 'Kenney',
  page: 'https://opengameart.org/content/mini-characters',
  url: 'https://opengameart.org/sites/default/files/kenney_mini-characters_2.0.zip',
  sha256: '',
  modelDir: 'Models/GLB format',
};
SOURCE.sha256 = readFileSync(join(ROOT, 'scripts/avatar/source.sha256'), 'utf8').trim();

export const BONES = ['root', 'leg-left', 'leg-right', 'torso', 'arm-left', 'arm-right', 'head'];

// --- Themes: which Kenney body each theme starts from, and how its palette cells map to slots.
// Cells are "column,row" of the 16 × 4 palette texture. Hands and neck are detected separately.
const THEME_BODIES = {
  wizard: {
    src: 'character-female-d',
    cells: { '3,3': 'primary', '15,3': 'accent', '7,3': 'shoes' },
  },
  knight: {
    src: 'character-knight',
    cells: { '5,3': 'metal', '3,3': 'secondary', '1,2': 'leather' },
  },
  pirate: {
    src: 'character-raider',
    cells: {
      '9,2': 'white',
      '1,1': 'secondary',
      '3,2': 'leather',
      '1,2': 'primary',
      '5,3': 'gold',
    },
  },
  explorer: {
    src: 'character-worker',
    cells: { '1,1': 'primary', '1,2': 'leather', '5,3': 'metal', '1,3': 'shoes', '15,3': 'dark' },
  },
  // The source is a suit; tie and collar become part of the wrap so it reads as a ninja gi.
  ninja: {
    src: 'character-male-d',
    cells: { '7,3': 'primary', '15,3': 'primary', '15,2': 'primary' },
  },
  astronaut: {
    src: 'character-robot',
    cells: { '5,3': 'primary', '1,3': 'accent', '3,3': 'secondary' },
  },
  viking: {
    src: 'character-male-f',
    cells: {
      '9,2': 'primary',
      '5,2': 'secondary',
      '1,2': 'leather',
      '7,3': 'dark',
      '3,3': 'shoes',
    },
  },
  royal: {
    src: 'character-female-c',
    cells: {
      '1,1': 'primary',
      '15,2': 'accent',
      '15,3': 'white',
      '3,3': 'secondary',
      '1,2': 'shoes',
      '5,2': 'dark',
    },
  },
  ranger: {
    src: 'character-soldier',
    cells: { '9,2': 'primary', '7,3': 'shoes', '5,2': 'dark', '1,2': 'leather', '5,3': 'accent' },
  },
  scientist: {
    src: 'character-female-e',
    cells: {
      '15,3': 'primary',
      '7,3': 'secondary',
      '5,3': 'shoes',
      '1,2': 'accent',
      '1,1': 'accent',
    },
  },
  // A dark suit under lacquered plates: the plates and cords are code-modelled garments.
  samurai: {
    src: 'character-male-c',
    cells: { '7,3': 'secondary', '1,1': 'primary', '1,3': 'leather', '3,3': 'shoes' },
  },
  // A suit becomes a trench coat: jacket and sleeves take the coat colour, trousers stay dark,
  // and the hands wear leather gloves.
  detective: {
    src: 'character-male-e',
    cells: {
      '1,3': 'primary',
      '15,3': 'primary',
      '7,3': 'secondary',
      '3,3': 'shoes',
      __hands: 'leather',
    },
  },
};

// --- Download / extract ----------------------------------------------------------------------

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

async function ensureSource() {
  const downloads = join(CACHE, 'downloads');
  mkdirSync(downloads, { recursive: true });
  const archive = join(downloads, SOURCE.url.split('/').pop());
  if (!existsSync(archive) || sha256(archive) !== SOURCE.sha256) {
    console.log(`Downloading ${SOURCE.title} …`);
    const res = await fetch(SOURCE.url);
    if (!res.ok) throw new Error(`Download failed (${res.status}): ${SOURCE.url}`);
    writeFileSync(archive, Buffer.from(await res.arrayBuffer()));
  }
  const digest = sha256(archive);
  if (digest !== SOURCE.sha256)
    throw new Error(
      `SHA-256 mismatch for ${SOURCE.title}: expected ${SOURCE.sha256}, got ${digest}`,
    );
  const licence = execFileSync('unzip', ['-p', archive, 'License.txt']).toString();
  if (!/Creative Commons Zero, CC0/.test(licence) || !/publicdomain\/zero\/1\.0/.test(licence))
    throw new Error('License.txt does not state CC0 1.0');
  const dir = join(CACHE, 'extracted', 'mini-characters');
  if (!existsSync(join(dir, SOURCE.modelDir, 'character-male-a.glb'))) {
    mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-o', '-q', archive, `${SOURCE.modelDir}/*`, '-d', dir]);
  }
  return { archive, dir: join(dir, SOURCE.modelDir) };
}

// --- Reading Kenney characters ---------------------------------------------------------------

const logger = new Logger(Logger.Verbosity.ERROR);
const io = new NodeIO()
  .setLogger(logger)
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Triangles of a character's meshes in model space, with bone, palette cell and shading. */
async function readCharacter(dir, name) {
  const doc = await io.read(join(dir, `${name}.glb`));
  const root = doc.getRoot();
  const skin = root.listSkins()[0];
  const joints = skin.listJoints().map((j) => j.getName());
  const tex = root.listTextures()[0];
  const img = decodePng(Buffer.from(tex.getImage()));
  const tris = [];
  for (const m of root.listMeshes())
    for (const p of m.listPrimitives()) {
      const pos = p.getAttribute('POSITION');
      const uv = p.getAttribute('TEXCOORD_0');
      const jn = p.getAttribute('JOINTS_0');
      const wt = p.getAttribute('WEIGHTS_0');
      const idx = p.getIndices();
      const vert = (i) => {
        const [u, v] = uv.getElement(i, []);
        const w = wt.getElement(i, []);
        const j = jn.getElement(i, [])[w.indexOf(Math.max(...w))];
        const col = img.at(
          Math.min(img.width - 1, Math.floor(u * img.width)),
          Math.min(img.height - 1, Math.floor(v * img.height)),
        );
        return {
          p: pos.getElement(i, []),
          bone: joints[j],
          cell: `${Math.floor(u * 16)},${Math.floor(v * 4)}`,
          col,
        };
      };
      const n = idx ? idx.getCount() : pos.getCount();
      for (let k = 0; k < n; k += 3) {
        const vs = [0, 1, 2].map((o) => vert(idx ? idx.getScalar(k + o) : k + o));
        tris.push({ mesh: m.getName(), v: vs, bone: vs[0].bone, cell: vs[0].cell });
      }
    }
  // Mean colour per cell, to turn texel colours into a shading factor.
  const sums = new Map();
  for (const t of tris)
    for (const v of t.v) {
      const s = sums.get(v.cell) ?? { l: 0, n: 0 };
      s.l += lum(v.col);
      s.n++;
      sums.set(v.cell, s);
    }
  for (const t of tris)
    for (const v of t.v)
      v.shade = Math.min(1.25, lum(v.col) / (sums.get(v.cell).l / sums.get(v.cell).n));
  return tris;
}

/** Bone origins in model space (bind pose has no rotations), from the skeleton hierarchy. */
async function readRig(dir) {
  const doc = await io.read(join(dir, 'character-male-a.glb'));
  const nodes = new Map(
    doc
      .getRoot()
      .listNodes()
      .map((n) => [n.getName(), n]),
  );
  const world = {};
  const local = {};
  const walk = (n, base) => {
    const t = n.getTranslation();
    const w = [base[0] + t[0], base[1] + t[1], base[2] + t[2]];
    if (BONES.includes(n.getName())) {
      world[n.getName()] = w;
      local[n.getName()] = t;
    }
    for (const c of n.listChildren()) walk(c, w);
  };
  walk(nodes.get('root'), [0, 0, 0]);
  return { doc, world, local };
}

// --- Writing parts ---------------------------------------------------------------------------

/**
 * Writes a part: `byBone` maps bone → array of { p: [v3,v3,v3], slot, shade?: [s,s,s] } in model
 * space. Each bone becomes a node (named after the bone) whose mesh is in bone-local space.
 */
async function writePart(file, byBone, origins) {
  const doc = new Document().setLogger(logger);
  doc.getRoot().getAsset().generator = 'spot-the-difference/scripts/build-avatar.mjs';
  const buffer = doc.createBuffer();
  const scene = doc.createScene('part');
  const mats = new Map();
  const material = (slot) => {
    if (!mats.has(slot))
      mats.set(
        slot,
        doc
          .createMaterial(slot)
          .setBaseColorFactor([1, 1, 1, 1])
          .setRoughnessFactor(0.8)
          .setMetallicFactor(0),
      );
    return mats.get(slot);
  };
  const bones = [];
  const slots = new Set();
  let tris = 0;
  for (const bone of Object.keys(byBone).sort()) {
    const list = byBone[bone];
    if (!list?.length) continue;
    const o = origins[bone] ?? [0, 0, 0];
    const bySlot = new Map();
    for (const t of list) {
      if (!bySlot.has(t.slot)) bySlot.set(t.slot, []);
      bySlot.get(t.slot).push(t);
    }
    const m = doc.createMesh(bone);
    for (const slot of [...bySlot.keys()].sort()) {
      const ts = bySlot.get(slot);
      const pos = new Float32Array(ts.length * 9);
      const nrm = new Float32Array(ts.length * 9);
      const col = new Float32Array(ts.length * 9);
      ts.forEach((t, i) => {
        const n = faceNormal(t);
        t.p.forEach((p, k) => {
          pos.set([p[0] - o[0], p[1] - o[1], p[2] - o[2]], i * 9 + k * 3);
          nrm.set(n, i * 9 + k * 3);
          const s = t.shade?.[k] ?? 1;
          col.set(
            [s, s, s].map((c) => Math.min(1, c * 0.82)),
            i * 9 + k * 3,
          );
        });
      });
      tris += ts.length;
      slots.add(slot);
      m.addPrimitive(
        doc
          .createPrimitive()
          .setAttribute(
            'POSITION',
            doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer),
          )
          .setAttribute(
            'NORMAL',
            doc.createAccessor().setType('VEC3').setArray(nrm).setBuffer(buffer),
          )
          .setAttribute(
            'COLOR_0',
            doc.createAccessor().setType('VEC3').setArray(col).setBuffer(buffer),
          )
          .setMaterial(material(slot)),
      );
    }
    scene.addChild(doc.createNode(bone).setMesh(m));
    bones.push(bone);
  }
  // Materials are deliberately not deduplicated: each one names a tint slot.
  await doc.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH] }),
    prune(),
    weld(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const bytes = await io.writeBinary(doc);
  writeFileSync(file, bytes);
  return { bytes: bytes.byteLength, bones, slots: [...slots].sort(), tris };
}

/** Converts a { bone: Mesh } part from parts.mjs into writePart input. */
function fromMeshes(byBone) {
  const out = {};
  for (const [bone, m] of Object.entries(byBone)) out[bone] = (out[bone] ?? []).concat(m.tris);
  return out;
}

// --- Rig with animations ----------------------------------------------------------------------

const D = Math.PI / 180;
function quat(x = 0, y = 0, z = 0) {
  // XYZ Euler (degrees) → quaternion, matching three.js's default order.
  const [a, b, c] = [x * D * 0.5, y * D * 0.5, z * D * 0.5];
  const [c1, c2, c3] = [Math.cos(a), Math.cos(b), Math.cos(c)];
  const [s1, s2, s3] = [Math.sin(a), Math.sin(b), Math.sin(c)];
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

/** Authored clips: bone → keyframes [t, euler degrees] (rotation) or [t, xyz] (translation). */
const AUTHORED = {
  wave: {
    duration: 1.6,
    rotation: {
      'arm-right': [
        [0, [0, 0, 45]],
        [0.25, [0, -10, -95]],
        [0.5, [0, -10, -70]],
        [0.75, [0, -10, -100]],
        [1.0, [0, -10, -70]],
        [1.25, [0, -10, -100]],
        [1.6, [0, 0, 45]],
      ],
      'arm-left': [
        [0, [0, 0, -45]],
        [0.8, [0, 0, -38]],
        [1.6, [0, 0, -45]],
      ],
      head: [
        [0, [0, 0, 0]],
        [0.4, [0, -6, 4]],
        [1.2, [0, -6, 4]],
        [1.6, [0, 0, 0]],
      ],
      torso: [
        [0, [0, 0, 0]],
        [0.5, [0, 0, 3]],
        [1.1, [0, 0, 3]],
        [1.6, [0, 0, 0]],
      ],
    },
  },
  cheer: {
    duration: 1.2,
    rotation: {
      'arm-left': [
        [0, [0, 0, -45]],
        [0.2, [0, 0, 70]],
        [0.4, [0, 0, 55]],
        [0.6, [0, 0, 72]],
        [0.8, [0, 0, 55]],
        [1.0, [0, 0, 70]],
        [1.2, [0, 0, -45]],
      ],
      'arm-right': [
        [0, [0, 0, 45]],
        [0.2, [0, 0, -70]],
        [0.4, [0, 0, -55]],
        [0.6, [0, 0, -72]],
        [0.8, [0, 0, -55]],
        [1.0, [0, 0, -70]],
        [1.2, [0, 0, 45]],
      ],
      head: [
        [0, [0, 0, 0]],
        [0.3, [-12, 0, 0]],
        [0.9, [-12, 0, 0]],
        [1.2, [0, 0, 0]],
      ],
    },
    translation: {
      root: [
        [0, [0, 0, 0]],
        [0.2, [0, 0.06, 0]],
        [0.4, [0, 0, 0]],
        [0.6, [0, 0.06, 0]],
        [0.8, [0, 0, 0]],
        [1.2, [0, 0, 0]],
      ],
    },
  },
};

async function writeRig(file, rig) {
  const doc = new Document().setLogger(logger);
  doc.getRoot().getAsset().generator = 'spot-the-difference/scripts/build-avatar.mjs';
  const buffer = doc.createBuffer();
  const scene = doc.createScene('rig');
  const nodes = {};
  for (const b of BONES) nodes[b] = doc.createNode(b).setTranslation(rig.local[b]);
  nodes.root.addChild(nodes['leg-left']).addChild(nodes['leg-right']).addChild(nodes.torso);
  nodes.torso.addChild(nodes['arm-left']).addChild(nodes['arm-right']).addChild(nodes.head);
  scene.addChild(nodes.root);
  const acc = (arr, type) =>
    doc.createAccessor().setType(type).setArray(new Float32Array(arr)).setBuffer(buffer);

  // Copy Kenney's idle and walk.
  const src = rig.doc.getRoot().listAnimations();
  for (const name of ['idle', 'walk']) {
    const a = src.find((x) => x.getName() === name);
    const anim = doc.createAnimation(name);
    for (const c of a.listChannels()) {
      const s = c.getSampler();
      const target = nodes[c.getTargetNode().getName()];
      if (!target) continue;
      const out = s.getOutput();
      const sampler = doc
        .createAnimationSampler()
        .setInput(acc(s.getInput().getArray(), 'SCALAR'))
        .setOutput(acc(out.getArray(), out.getType()))
        .setInterpolation(s.getInterpolation());
      anim
        .addSampler(sampler)
        .addChannel(
          doc
            .createAnimationChannel()
            .setTargetNode(target)
            .setTargetPath(c.getTargetPath())
            .setSampler(sampler),
        );
    }
  }
  // Authored clips.
  for (const [name, clip] of Object.entries(AUTHORED)) {
    const anim = doc.createAnimation(name);
    for (const [path, tracks] of Object.entries({
      rotation: clip.rotation ?? {},
      translation: clip.translation ?? {},
    }))
      for (const [bone, keys] of Object.entries(tracks)) {
        const times = keys.map((k) => k[0]);
        const values =
          path === 'rotation'
            ? keys.flatMap((k) => quat(...k[1]))
            : keys.flatMap((k) => [
                rig.local[bone][0] + k[1][0],
                rig.local[bone][1] + k[1][1],
                rig.local[bone][2] + k[1][2],
              ]);
        const sampler = doc
          .createAnimationSampler()
          .setInput(acc(times, 'SCALAR'))
          .setOutput(acc(values, path === 'rotation' ? 'VEC4' : 'VEC3'))
          .setInterpolation('LINEAR');
        anim
          .addSampler(sampler)
          .addChannel(
            doc
              .createAnimationChannel()
              .setTargetNode(nodes[bone])
              .setTargetPath(path)
              .setSampler(sampler),
          );
      }
  }
  await doc.transform(dedup(), prune({ keepLeaves: true }));
  const bytes = await io.writeBinary(doc);
  writeFileSync(file, bytes);
  return bytes.byteLength;
}

// --- Outfits from Kenney bodies --------------------------------------------------------------

/** Hands: the skin-coloured blocks at the end of each arm; neck: tiny block at the collar. */
function bodySlot(t, map) {
  const xs = t.v.map((v) => Math.abs(v.p[0]));
  const ys = t.v.map((v) => v.p[1]);
  if (
    (t.bone === 'arm-left' || t.bone === 'arm-right') &&
    Math.min(...xs) > 0.18 &&
    Math.max(...xs) > 0.3
  )
    return map.__hands ?? (isSkinCell(t.cell) ? 'skin' : (map[t.cell] ?? 'accent'));
  if (t.bone === 'torso' && Math.min(...ys) > 0.27 && Math.max(...xs) < 0.07 && isSkinCell(t.cell))
    return 'skin';
  return map[t.cell] ?? 'secondary';
}
const isSkinCell = (cell) => /^[0-5],2$/.test(cell);

// --- Main ------------------------------------------------------------------------------------

async function main() {
  await MeshoptEncoder.ready;
  const src = await ensureSource();
  const rig = await readRig(src.dir);
  rmSync(join(OUT, 'parts'), { recursive: true, force: true });
  mkdirSync(join(OUT, 'parts'), { recursive: true });
  const manifest = { rig: { bytes: 0 }, parts: {} };
  const record = (id, r, source) => (manifest.parts[id] = { ...r, source });

  manifest.rig.bytes = await writeRig(join(OUT, 'rig.glb'), rig);
  manifest.rig.bones = Object.fromEntries(
    BONES.map((b) => [b, rig.world[b].map((v) => +v.toFixed(4))]),
  );

  // Base head: the skin cube shared by all human Kenney characters (taken from male-b).
  const maleB = await readCharacter(src.dir, 'character-male-b');
  const head = maleB
    .filter((t) => t.mesh === 'head-mesh' && t.cell === '5,2')
    .map((t) => ({ p: t.v.map((v) => v.p), slot: 'skin', shade: t.v.map((v) => v.shade) }));
  record(
    'head',
    await writePart(join(OUT, 'parts/head.glb'), { head }, rig.world),
    'Kenney Mini Characters: character-male-b head (skin block)',
  );

  // Theme outfits: Kenney body + code-modelled theme garments.
  const garments = garmentParts();
  for (const [theme, def] of Object.entries(THEME_BODIES)) {
    const tris = await readCharacter(src.dir, def.src);
    const byBone = {};
    for (const t of tris.filter((x) => x.mesh === 'body-mesh')) {
      (byBone[t.bone] ??= []).push({
        p: t.v.map((v) => v.p),
        slot: bodySlot(t, def.cells),
        shade: t.v.map((v) => v.shade),
      });
    }
    const extra = fromMeshes(garments[theme]?.() ?? {});
    for (const [bone, ts] of Object.entries(extra)) byBone[bone] = (byBone[bone] ?? []).concat(ts);
    record(
      `outfit-${theme}`,
      await writePart(join(OUT, `parts/outfit-${theme}.glb`), byBone, rig.world),
      `Kenney Mini Characters: ${def.src} body (recoloured) + code-modelled ${theme} garments`,
    );
  }

  // Code-modelled parts.
  const groups = [
    [hairParts(), 'hair'],
    [faceParts(), 'face'],
    [beardParts(), 'facial hair'],
    [hatParts(), 'headwear'],
    [accessoryParts(), 'accessory'],
    [petParts(), 'companion'],
  ];
  for (const [parts, kind] of groups)
    for (const [id, byBone] of Object.entries(parts)) {
      const origins = { ...rig.world, pet: [0, 0, 0] };
      record(
        id,
        await writePart(join(OUT, `parts/${id}.glb`), fromMeshes(byBone), origins),
        `code-modelled ${kind} (scripts/avatar/parts.mjs)`,
      );
    }

  // Every catalogue mesh option must have a part file, and no stray files.
  const wanted = new Set(['head', ...OPTIONS.filter((o) => o.part).map((o) => o.part)]);
  const missing = [...wanted].filter((p) => !manifest.parts[p]);
  if (missing.length) throw new Error(`Catalogue parts without a model: ${missing.join(', ')}`);
  for (const f of readdirSync(join(OUT, 'parts'))) {
    const id = f.replace(/\.glb$/, '');
    if (!wanted.has(id)) {
      rmSync(join(OUT, 'parts', f));
      delete manifest.parts[id];
    }
  }

  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(join(OUT, 'PROVENANCE.md'), provenance(manifest));
  const total = manifest.rig.bytes + Object.values(manifest.parts).reduce((s, p) => s + p.bytes, 0);
  console.log(
    `${Object.keys(manifest.parts).length} parts + rig: ${(total / 1024).toFixed(1)} KiB in ${OUT}`,
  );
}

function provenance(manifest) {
  const lines = [
    '# Avatar provenance',
    '',
    'Generated by `scripts/build-avatar.mjs` (`pnpm assets:avatar`); do not edit by hand.',
    '',
    '## Third-party source',
    '',
    '| Pack | Author | Licence | Source URL | Retrieved | SHA-256 |',
    '| --- | --- | --- | --- | --- | --- |',
    `| ${SOURCE.title} | ${SOURCE.author} (www.kenney.nl) | CC0 1.0 | ${SOURCE.url} (page: ${SOURCE.page}) | ${RETRIEVED} | \`${SOURCE.sha256}\` |`,
    '',
    'The licence was verified from `License.txt` inside the archive (“License: (Creative Commons',
    'Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/”). CC0 needs no attribution; the',
    'game credits Kenney in Settings anyway (ADR-0008).',
    '',
    'From the pack we use: the skeleton and the `idle` and `walk` animations of',
    '`character-male-a`; the head block of `character-male-b`; and the body meshes listed below.',
    'Palette-texture colours are baked into vertex shading and material slots for tinting.',
    '',
    '## Original work',
    '',
    'The `cheer` and `wave` animations and every part marked “code-modelled” are original work',
    'made for this project in `scripts/build-avatar.mjs` and `scripts/avatar/parts.mjs`, released',
    'with the game.',
    '',
    '## Parts',
    '',
    '| Part | Source | Bones | Triangles | Bytes |',
    '| --- | --- | --- | --- | --- |',
    `| rig | Kenney Mini Characters: character-male-a skeleton, idle, walk; authored cheer, wave | ${BONES.length} bones | — | ${manifest.rig.bytes} |`,
  ];
  for (const [id, p] of Object.entries(manifest.parts).sort(([a], [b]) => a.localeCompare(b)))
    lines.push(`| ${id} | ${p.source} | ${p.bones.join(', ')} | ${p.tris} | ${p.bytes} |`);
  lines.push('');
  return lines.join('\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
