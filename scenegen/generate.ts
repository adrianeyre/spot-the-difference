/**
 * The realistic level generator (ADR-0015): builds a level's 3D scene description from its seed.
 *
 * 1. Lays out the scene's objects on the ground, large and well separated early on (DR1, DR2).
 * 2. Frames the Original camera straight on, and in Perspective mode picks the Altered camera
 *    from the view ladder (PRD 0002 V1–V3).
 * 3. Adds scenery that never carries a difference: a ring of trees and shrubs, a path and ground
 *    clutter, more of it as busyness grows.
 * 4. Plans the differences: only this tier's and earlier tiers' kinds (DR3), only kinds both
 *    views can show (DR4), only on objects that look big enough and clear enough in both views,
 *    with hit areas apart (V6, V7, L10). The renderer measures the real values afterwards.
 *
 * A composition that can't be planned is recomposed from the next seed in a fixed sequence;
 * a level whose render failed validation starts from the attempt recorded in attempts.json.
 * Everything is deterministic: the same level, mode and generator version always give
 * byte-identical output (N5).
 */
import { hashString, round, stableStringify } from '../src/generator/hash.ts';
import { createRng, type Rng } from '../src/generator/prng.ts';
import { alteredCamera, originalCamera, sameCamera, viewMoveOf } from './camera.ts';
import {
  CATALOGUES,
  FOOTPRINT,
  PART_SIZE,
  type KindDef,
  type ThemeCatalogue,
} from './catalogue/index.ts';
import { personParams } from './people.ts';
import { relativeLuminance } from './color.ts';
import {
  HIT_MARGIN,
  KIND_VIEWS,
  MIN_BOARD_WIDTH_PX,
  MIN_HIT_CSS_PX,
  LARGE_LUMINANCE_DELTA,
  MIN_LUMINANCE_DELTA,
  ORIGINAL_CAMERA,
  PLANNED_VISIBLE,
  GENERATOR_VERSION,
  VIEW_WIDTH,
} from './constants.ts';
import { introducedAt, levelRamp, strengthOf, tierOf } from './ramp.ts';
import {
  buildView,
  estimateView,
  probe,
  rectsOverlap,
  type ObjectView,
  type Rect,
  type ViewBuffer,
} from './visibility.ts';
import type {
  CameraSpec,
  DetailPart,
  DifferenceKind,
  DifferenceOp,
  DifferenceSpec,
  Environment,
  LevelRamp,
  MaterialPreset,
  Mode,
  SceneDescription,
  SceneObject,
  Vec3,
} from './types.ts';
import attempts from './attempts.json' with { type: 'json' };

/** How many compositions to try before giving up (crowded scenes occasionally need a few). */
const MAX_ATTEMPTS = 400;
/**
 * Attempts from this one on plan with a looser margin (the estimate is rough; the renders are
 * measured against the real limits, MIN_VISIBLE and the hit-area rules, either way).
 */
const RELAXED_FROM = 200;
const TIER_ORDER = ['easy', 'medium', 'hard', 'extreme'] as const;

export function sceneId(mode: Mode, level: number): string {
  return `${mode}-${String(level).padStart(3, '0')}`;
}

/** The seed of one composition attempt; realistic levels have their own namespace. */
export function sceneSeed(mode: Mode, level: number, attempt: number): string {
  return `spot-the-difference/realistic/${mode}/${level}${attempt ? `/${attempt}` : ''}`;
}

/** The attempt a level starts from: 0, or the one recorded after a failed render. */
export function recordedAttempt(mode: Mode, level: number): number {
  return (attempts as Record<string, number>)[sceneId(mode, level)] ?? 0;
}

const cache = new Map<string, SceneDescription>();

/** Generates a level's scene description (deterministic; cached). */
export function generateScene(
  mode: Mode,
  level: number,
  options: { attempt?: number } = {},
): SceneDescription {
  const start = options.attempt ?? recordedAttempt(mode, level);
  const key = `${mode}/${level}/${start}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let lastReason = '';
  for (let attempt = start; attempt < start + MAX_ATTEMPTS; attempt++) {
    const result = compose(mode, level, attempt);
    if (typeof result === 'string') {
      lastReason = result;
      continue;
    }
    cache.set(key, result);
    return result;
  }
  throw new Error(`${sceneId(mode, level)}: no composition fits (${lastReason})`);
}

// ---------------------------------------------------------------------------------------------
// Objects

function makeObject(
  rng: Rng,
  kind: KindDef,
  id: number,
  x: number,
  y: number,
  role: SceneObject['role'],
): SceneObject {
  const [s0, s1] = kind.scale ?? [0.92, 1.08];
  const scale = round(rng.range(s0, s1), 3);
  const facing = kind.facing ?? 30;
  const obj: SceneObject = {
    id,
    kind: kind.id,
    asset: kind.asset,
    variant: kind.variant ?? rng.int(0, kind.variants - 1),
    x: round(x, 3),
    y: round(y, 3),
    rotation: round(rng.range(-facing, facing), 1),
    scale,
    role,
    radius: round(kind.radius * scale, 3),
    height: round(kind.height * scale, 3),
  };
  if (kind.colours) obj.color = rng.pick(kind.colours);
  if (kind.materials) obj.material = kind.materials[0];
  if (kind.patterns) obj.pattern = 'plain';
  if (kind.lamp) obj.lit = false;
  if (kind.person) {
    obj.person = personParams(rng, obj.height, kind.person === 'child', kind.diver);
  }
  return obj;
}

/** Picks a kind, favouring weighted kinds and ones used least so far (variety). */
function pickKind(rng: Rng, kinds: readonly KindDef[], usage: Map<string, number>): KindDef {
  const kind = rng.weighted(
    kinds,
    (k) => (k.weight ?? 1) / (1 + (usage.get(k.id) ?? 0) / (k.weight ?? 1)) ** 1.5,
  );
  usage.set(kind.id, (usage.get(kind.id) ?? 0) + 1);
  return kind;
}

/**
 * The ground an object keeps to itself, metres: its footprint, except that a tree's canopy
 * spreads over its neighbours (a bench under a tree), so only its trunk area counts.
 */
const footprintOf = (o: { kind: string; radius: number }) =>
  o.radius * (FOOTPRINT.get(o.kind) ?? 1);

const clearance = (
  a: { kind: string; radius: number },
  b: { kind: string; radius: number },
  spacing: number,
) => (footprintOf(a) + footprintOf(b)) * (1 + spacing * 0.5) + 0.1;

function isClear(
  o: Pick<SceneObject, 'kind' | 'x' | 'y' | 'radius'>,
  others: readonly SceneObject[],
  spacing: number,
  ignore = -1,
): boolean {
  return others.every(
    (p) => p.id === ignore || Math.hypot(p.x - o.x, p.y - o.y) >= clearance(o, p, spacing),
  );
}

function kindsFor(cat: ThemeCatalogue, ramp: LevelRamp): KindDef[] {
  const tier = TIER_ORDER.indexOf(ramp.tier);
  return cat.kinds.filter((k) => !k.fromTier || TIER_ORDER.indexOf(k.fromTier) <= tier);
}

/**
 * How deep the play area is for its width: the Original camera looks down at its pitch, so a
 * deeper area fills the 4:3 picture instead of a thin band across it.
 */
function depthRatio(ramp: LevelRamp): number {
  const pitch =
    ORIGINAL_CAMERA.pitch.from +
    (ORIGINAL_CAMERA.pitch.to - ORIGINAL_CAMERA.pitch.from) * ramp.progress;
  return Math.min(2.4, Math.max(0.6, 0.7 / Math.sin((pitch * Math.PI) / 180)));
}

interface Area {
  w: number;
  d: number;
}

/** Lays out the scene's objects; the area grows until they all fit. */
function layOut(ramp: LevelRamp, cat: ThemeCatalogue, rng: Rng, dusk: boolean) {
  const kinds = kindsFor(cat, ramp);
  // At dusk a few lamps light the scene. Where a tier's new kinds must appear, the scene has
  // objects that show their easy form: a patterned cart, a table to put a parasol on.
  const forced: KindDef[] = dusk
    ? cat.kinds.filter((k) => k.lamp).flatMap((k) => [k, k, k, k])
    : [];
  const required = requiredKinds(ramp);
  if (required.includes('material')) {
    // Objects whose finishes visibly differ in brightness (a dark painted post, bare metal).
    const two = kinds.filter(
      (k) => materialOptions(k, k.colours?.[0] ?? '#808080', undefined, cat).length,
    );
    forced.push(...two.slice(0, 4));
  }
  if (required.includes('texture')) {
    const patterned = kinds.filter((k) => k.patterns && k.height > 0.5);
    forced.push(...patterned, ...patterned);
  }
  if (required.includes('detail')) {
    // Big parts (a parasol, an umbrella) on a few objects, so a blatant one can be seen.
    const big = kinds.filter((k) => k.parts?.parasol || k.parts?.umbrella);
    forced.push(...big, ...big);
  }
  let w = 3 + Math.sqrt(ramp.objects) * 1.35;
  for (let grow = 0; grow < 14; grow++, w *= 1.12) {
    const area: Area = { w: round(w, 2), d: round(w * depthRatio(ramp), 2) };
    const usage = new Map<string, number>();
    const objects: SceneObject[] = [];
    while (objects.length < ramp.objects) {
      const isForced = objects.length < forced.length;
      const kind = forced[objects.length] ?? pickKind(rng, kinds, usage);
      let placed: SceneObject | null = null;
      for (let t = 0; t < 150 && !placed; t++) {
        const r = kind.radius;
        const x = rng.range(-area.w / 2 + r, area.w / 2 - r);
        // Objects that must show a tier's new kinds stand in the front half, where they are
        // big enough to carry one and nothing stands in front of them.
        const y = rng.range(r, (isForced ? area.d * 0.45 : area.d) - r);
        const o = makeObject(rng, kind, objects.length, x, y, 'play');
        if (dusk && kind.lamp) o.lit = true;
        if (isClear(o, objects, ramp.spacing)) placed = o;
      }
      if (!placed) break;
      objects.push(placed);
    }
    if (objects.length === ramp.objects) return { objects, area };
  }
  return null;
}

/**
 * What a camera must frame: every object's footprint up to head height. Tall things (trees, lamp
 * posts) may run out of the top of the frame, as in a photograph, so the scene stays large.
 */
function framePoints(objects: readonly SceneObject[]): Vec3[] {
  const out: Vec3[] = [];
  for (const o of objects) {
    const top = Math.min(o.height, 1.8);
    for (const dx of [-1, 1])
      for (const dy of [-1, 1])
        for (const z of [0, top]) out.push([o.x + dx * o.radius, o.y + dy * o.radius, z]);
  }
  return out;
}

function azimuth(cam: CameraSpec, cx: number, cy: number): number {
  return (Math.atan2(cam.position[0] - cx, -(cam.position[1] - cy)) * 180) / Math.PI;
}

const angleGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The ring of trees round the scene, clutter on the ground and the path (busyness, DR2). */
function addScenery(
  ramp: LevelRamp,
  cat: ThemeCatalogue,
  rng: Rng,
  area: Area,
  play: readonly SceneObject[],
  cams: readonly CameraSpec[],
  env: Environment,
): SceneObject[] {
  const out: SceneObject[] = [];
  let id = 1000;
  const cx = 0;
  const cy = area.d / 2;
  // Nothing stands in the sea.
  const onLand = (o: SceneObject) => !env.sea || o.y + o.radius < env.sea.shore - 1;
  // Buildings face the scene; trees and rocks turn any way.
  const turn = (o: SceneObject, kind: KindDef) => {
    o.rotation = kind.faceCentre
      ? round((Math.atan2(cx - o.x, o.y - cy) * 180) / Math.PI + rng.range(-6, 6), 1)
      : round(rng.range(-180, 180), 1);
  };
  // Keep clear of the line between each low camera and the scene.
  const lanes = cams.filter((c) => c.pitch < 50).map((c) => azimuth(c, cx, cy));
  const ringCount = Math.round(12 + 22 * ramp.busyness);
  const r0 = Math.hypot(area.w / 2, area.d / 2) + 3;
  const usage = new Map<string, number>();
  for (let i = 0, guard = 0; i < ringCount && guard < ringCount * 30; guard++) {
    const a = rng.range(0, 360);
    if (lanes.some((l) => angleGap(a, l) < 38)) continue;
    const dist = r0 + rng.range(0, 9);
    const kind = pickKind(rng, cat.backdrop, usage);
    const rad = (a * Math.PI) / 180;
    const o = makeObject(
      rng,
      kind,
      id,
      cx + Math.sin(rad) * dist,
      cy - Math.cos(rad) * dist,
      'scenery',
    );
    turn(o, kind);
    if (!onLand(o) || !isClear(o, out, 0)) continue;
    out.push(o);
    id++;
    i++;
  }
  // A far ring of trees all round, beyond both cameras: a tree line on every horizon, from any
  // view, that can never stand in front of the scene.
  const reach = Math.max(
    ...cams.map((c) => Math.hypot(c.position[0] - cx, c.position[1] - cy)),
    r0 + 10,
  );
  const treeLine = cat.treeLine ?? 1;
  const farCount = Math.round((40 + 30 * ramp.busyness) * treeLine);
  // A dense tree line also has a deeper band of bigger trees beyond it, closing the horizon.
  const bandCount = Math.round(60 * (treeLine - 1));
  const tall = cat.backdrop.filter((k) => k.height > 2);
  for (let i = 0; i < farCount + bandCount; i++) {
    const band = i >= farCount;
    const n = band ? bandCount : farCount;
    const a = (360 * ((band ? i - farCount : i) + rng.range(0, 0.8))) / n;
    const dist = band ? reach + 40 + rng.range(0, 40) : reach + 8 + rng.range(0, 30);
    const base = pickKind(rng, tall, usage);
    const [s0, s1] = base.scale ?? [0.92, 1.08];
    const kind = band ? { ...base, scale: [s0 * 1.4, s1 * 1.5] as [number, number] } : base;
    const rad = (a * Math.PI) / 180;
    const o = makeObject(
      rng,
      kind,
      id,
      cx + Math.sin(rad) * dist,
      cy - Math.cos(rad) * dist,
      'scenery',
    );
    turn(o, kind);
    if (!onLand(o)) continue;
    out.push(o);
    id++;
  }
  const clutterCount = Math.round(70 * ramp.busyness * (cat.clutterDensity ?? 1));
  for (let i = 0, guard = 0; i < clutterCount && guard < clutterCount * 20; guard++) {
    const kind = rng.pick(cat.clutter);
    const o = makeObject(
      rng,
      kind,
      id,
      rng.range(-area.w / 2 - 2, area.w / 2 + 2),
      rng.range(-1, area.d + 2),
      'scenery',
    );
    o.rotation = round(rng.range(-180, 180), 1);
    if (!onLand(o) || !isClear(o, play, 0)) continue;
    out.push(o);
    id++;
    i++;
  }
  return out;
}

/**
 * Extremely Hard scenes are sometimes set at dusk, with the lamps lit, so lighting differences
 * can show (DR3): always the tier's first level, where light differences first appear, and never
 * its second, where shadows and reflections do (they need the sun).
 */
export function isDusk(ramp: LevelRamp, rng: Rng): boolean {
  if (ramp.tier !== 'extreme') return false;
  const offset = ramp.level - tierOf(ramp.level).first;
  if (offset <= 1) return offset === 0;
  return offset === 2 || rng.chance(0.35);
}

function environmentFor(
  ramp: LevelRamp,
  cat: ThemeCatalogue,
  rng: Rng,
  area: Area,
  dusk: boolean,
): Environment {
  const hasPath = cat.path !== null && ramp.busyness >= 0.15;
  const [w0, w1] = cat.pathWidth ?? [1.6, 3.0];
  return {
    dusk,
    sky: rng.pick(dusk ? cat.duskSkies : cat.skies),
    skyRotation: round(rng.range(0, 360), 1),
    ground: cat.ground,
    path: hasPath ? cat.path : null,
    pathWidth: hasPath ? round(w0 + ramp.busyness * (w1 - w0), 2) : 0,
    pathOffset: hasPath ? round(rng.range(area.d * 0.2, area.d * 0.8), 2) : 0,
    pathAngle: hasPath ? round(rng.range(-25, 25), 1) : 0,
    // The shoreline runs across beyond the back of the scene, the sea past it.
    sea: cat.sea ? { shore: round(area.d + rng.range(5, 8), 2), sand: cat.sea.sand } : null,
    // Underwater, the water hazes more as scenes get busier and deeper (DR2).
    ...(cat.underwater && {
      water: {
        surface: round(rng.range(...cat.underwater.surface), 2),
        haze: round(
          cat.underwater.haze[0] +
            (cat.underwater.haze[1] - cat.underwater.haze[0]) * ramp.busyness,
          4,
        ),
      },
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// Differences

interface Plan {
  ramp: LevelRamp;
  cat: ThemeCatalogue;
  area: Area;
  cams: [CameraSpec, CameraSpec];
  objects: SceneObject[];
  scenery: SceneObject[];
  /** Estimated views of the Original scene, per camera. */
  views: [ViewBuffer, ViewBuffer];
  minSize: number;
  /** Planned visibility and the gap kept between hit areas (looser on late attempts). */
  planned: number;
  gap: number;
  /** The tier's new kinds this level must show (DR3). */
  required: ReadonlySet<DifferenceKind>;
  dusk: boolean;
  /** Bounds already taken by planned differences, per camera. */
  taken: [Rect[], Rect[]];
  used: Set<number>;
  nextId: number;
}

const kindOf = (cat: ThemeCatalogue, id: string) =>
  [...cat.kinds, ...cat.backdrop, ...cat.clutter].find((k) => k.id === id)!;

/** Planned sizes and colour changes keep this margin over the validated minimums. */
const SIZE_MARGIN = 1.4;
/** A tier's new kinds plan with a wider margin: they must survive validation on few objects. */
const NEW_KIND_SIZE_MARGIN = 1.5;
/**
 * Shading, textures and tone mapping roughly halve a planned luminance change on screen, so
 * small colour shifts and material swaps aim at this multiple of the validated minimum (LI7).
 */
const LUMINANCE_MARGIN = 2.75;
/** Kinds that need daylight to show (never planned at dusk). */
const DAYLIGHT_KINDS = new Set<DifferenceKind>([
  'shadow',
  'reflection',
  'colour-large',
  'colour-small',
  'material',
  'texture',
]);
/** A small colour change (a top, a bin) loses more to texture and shading than a large one. */
const SMALL_COLOUR_MARGIN = 3.75;

/**
 * The base colour each finish renders with (render/blender/materials.py PRESETS); null means
 * the object's own colour.
 */
export const MATERIAL_ALBEDO: Record<MaterialPreset, string | null> = {
  wood: '#8a5e3c',
  'painted-wood': null,
  'painted-metal': null,
  'brushed-metal': '#b9bcc0',
  stone: '#a8a29a',
  bronze: '#6b4f2c',
  plastic: null,
  fabric: null,
  leather: null,
};
const albedoOf = (preset: MaterialPreset, color: string) => MATERIAL_ALBEDO[preset] ?? color;
/**
 * The finishes an object can change to that visibly change its brightness (LI7), from its
 * current finish (by default its usual one, the first).
 */
function materialOptions(
  def: KindDef,
  color: string,
  from = def.materials?.[0],
  cat?: ThemeCatalogue,
): MaterialPreset[] {
  if (!from || !def.materials || def.materials.length < 2) return [];
  return def.materials.filter(
    (m) =>
      m !== from &&
      luminanceShift(albedoOf(from, color), albedoOf(m, color)) >=
        MIN_LUMINANCE_DELTA *
          LUMINANCE_MARGIN *
          (cat?.luminanceMargin ?? 1) *
          (METALS.has(from) && METALS.has(m) ? (cat?.metalMargin ?? 1) : 1),
  );
}

/** Finishes that mirror their surroundings (render/blender/materials.py PRESETS metallic). */
const METALS = new Set<MaterialPreset>(['painted-metal', 'brushed-metal', 'bronze']);
/** The extra margin a colour change on this object needs (ThemeCatalogue.metalMargin). */
const metalMarginOf = (o: SceneObject, cat: ThemeCatalogue) =>
  o.material && METALS.has(o.material) ? (cat.metalMargin ?? 1) : 1;

/** Whether an object's colour shows: its finish doesn't bring a colour of its own. */
const showsColour = (o: SceneObject) => !o.material || MATERIAL_ALBEDO[o.material] === null;

/** The smallest hit area the game uses on the narrowest board, viewBox units (L8, B9). */
const MIN_HIT = (MIN_HIT_CSS_PX * VIEW_WIDTH) / MIN_BOARD_WIDTH_PX;

/**
 * The hit area a difference's bounds become in the game, as validation checks it: the outline
 * grown by the hit margin, and never smaller than the minimum hit size about its centre (LI3).
 */
export function hitRect(r: Rect): Rect {
  const g = {
    x: r.x - HIT_MARGIN,
    y: r.y - HIT_MARGIN,
    w: r.w + 2 * HIT_MARGIN,
    h: r.h + 2 * HIT_MARGIN,
  };
  const w = Math.max(g.w, MIN_HIT);
  const h = Math.max(g.h, MIN_HIT);
  return { x: g.x + (g.w - w) / 2, y: g.y + (g.h - h) / 2, w, h };
}

/** Whether two differences' hit areas come closer than `gap` (viewBox units). */
const hitsClash = (a: Rect, b: Rect, gap: number) => rectsOverlap(hitRect(a), hitRect(b), gap / 2);

/**
 * The planned minimum size. Box estimates run larger than rendered silhouettes, so plan with a
 * margin and the measured size still clears the tier's minimum (#27). A tier's new kinds, which
 * only a few objects can show, get a wider one, so a level isn't lost to re-rendering.
 */
function minSizeFor(plan: Plan, kind: DifferenceKind): number {
  return plan.minSize * (plan.required.has(kind) ? NEW_KIND_SIZE_MARGIN : SIZE_MARGIN);
}

/**
 * The neighbourhood round an object where the renderer looks for its shadow, reflection or lamp
 * light (render/blender/render_level.py `near`): 1.5 times its size each side, at least 60
 * viewBox units. Every visible change there becomes the difference's hit area, a neighbouring
 * difference's change included.
 */
export const NEIGHBOURHOOD = { factor: 1.5, least: 60 };

/**
 * The room a difference takes in the picture: shadows, reflections and lamp light reach beyond
 * the object, and their hit areas include that reach: half the object's size, or the renderer's
 * whole neighbourhood where the theme plans for it (`ThemeCatalogue.planNeighbourhood`).
 */
function spread(r: Rect, kind: DifferenceKind, cat: ThemeCatalogue): Rect {
  if (kind !== 'shadow' && kind !== 'reflection' && kind !== 'light') return r;
  const size = Math.max(r.w, r.h);
  const g = cat.planNeighbourhood
    ? Math.max(NEIGHBOURHOOD.factor * size, NEIGHBOURHOOD.least)
    : 0.5 * size;
  return { x: r.x - g, y: r.y - g, w: r.w + 2 * g, h: r.h + 2 * g };
}

/** Projected scale of an object in a view: viewBox units per metre (roughly). */
function unitsPerMetre(v: ObjectView, o: SceneObject): number {
  return Math.hypot(v.width, v.height) / Math.hypot(2 * o.radius, o.height);
}

/** How big the changed region of a difference kind on this object is, viewBox units. */
function changedSize(
  kind: DifferenceKind,
  o: SceneObject,
  v: ObjectView,
  part?: DetailPart,
  fill = 1,
) {
  const upm = unitsPerMetre(v, o);
  if (kind === 'detail' && part) return PART_SIZE[part] * upm;
  // A lit lamp at dusk throws a pool of light about this wide.
  if (kind === 'light') return 3.5 * upm;
  // Everything else, a new pattern included, is measured on the object's whole silhouette (which
  // an open or slender object only partly fills).
  return Math.max(v.width, v.height) * fill;
}

/** The share of its box an object's silhouette fills (KindDef.fill). */
const fillOf = (plan: Plan, o: SceneObject) => kindOf(plan.cat, o.kind).fill ?? 1;

function clearView(plan: Plan, o: SceneObject, kind: DifferenceKind, part?: DetailPart) {
  const minArea = plan.ramp.mode === 'classic' ? (plan.cat.classicMinArea?.[kind] ?? 0) : 0;
  return plan.cams.every((_, i) => {
    const v = plan.views[i]!.results.get(o.id);
    if (!v?.bounds || v.visible < plan.planned) return false;
    if (v.bounds.w * v.bounds.h < minArea) return false;
    if (changedSize(kind, o, v, part, fillOf(plan, o)) < minSizeFor(plan, kind)) return false;
    return !plan.taken[i]!.some((r) => hitsClash(r, spread(v.bounds!, kind, plan.cat), plan.gap));
  });
}

const luminanceShift = (from: string, to: string) =>
  Math.abs(relativeLuminance(from) - relativeLuminance(to));

/** Mixes a colour towards white or black until its luminance has moved by `delta`. */
function shade(hex: string, delta: number): string | null {
  const base = relativeLuminance(hex);
  for (const towards of base > 0.5 ? [0, 255] : [255, 0]) {
    let lo = 0;
    let hi = 1;
    let found: string | null = null;
    for (let i = 0; i < 20; i++) {
      const t = (lo + hi) / 2;
      const c = mix(hex, towards, t);
      if (luminanceShift(hex, c) >= delta) {
        found = c;
        hi = t;
      } else lo = t;
    }
    if (found) return found;
  }
  return null;
}

function mix(hex: string, towards: number, t: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(c + (towards - c) * t),
  );
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** The detail parts a difference may add or remove, blatant ones first (DR3). */
const PARTS_BY_SIZE: readonly DetailPart[] = [
  'parasol',
  'umbrella',
  'bag',
  'hat',
  'ball',
  'scarf',
  'book',
  'bird',
  'cup',
  'glasses',
];

/** Detail parts that can't be seen from some views (DR4). */
const PART_HIDDEN_FROM: Partial<Record<DetailPart, readonly string[]>> = {
  glasses: ['overhead', 'behind'],
  book: [],
};

/**
 * Tries to build one difference of `kind` on a fitting object. Returns null when no object can
 * carry it in both views.
 */
function tryDifference(plan: Plan, kind: DifferenceKind, rng: Rng): DifferenceSpec | null {
  const strength = strengthOf(kind, plan.ramp.level);
  const id = plan.nextId;
  const pool = plan.objects.filter((o) => !plan.used.has(o.id));
  const candidates = rng.shuffle(pool);

  if (kind === 'add') {
    const kinds = kindsFor(plan.cat, plan.ramp);
    for (let t = 0; t < 40; t++) {
      const k = rng.pick(kinds);
      const x = rng.range(-plan.area.w / 2 + k.radius, plan.area.w / 2 - k.radius);
      const y = rng.range(k.radius, plan.area.d - k.radius);
      const o = makeObject(rng, k, 500 + id, x, y, 'play');
      if (!isClear(o, plan.objects, Math.min(plan.ramp.spacing, 0.4))) continue;
      const views = plan.views.map((v) => probe(v, o));
      if (!fits(plan, o, kind, views)) continue;
      return { id, kind, objectId: o.id, strength, change: { op: 'add', object: o } };
    }
    return null;
  }

  for (const o of candidates) {
    if (plan.cat.litLampsOnlyDim && o.lit && kind !== 'light') continue;
    const def = kindOf(plan.cat, o.kind);
    let change: DifferenceOp | null = null;
    let part: DetailPart | undefined;
    switch (kind) {
      case 'remove':
        change = { op: 'remove' };
        break;
      case 'swap': {
        const others = plan.cat.kinds.filter(
          (k) => k.swapGroup === def.swapGroup && k.id !== def.id && k.radius <= o.radius * 1.4,
        );
        // People swap with a different-looking person.
        const k = others.length ? rng.pick(others) : def.person ? def : null;
        if (!k) break;
        const next = makeObject(rng, k, 500 + id, o.x, o.y, 'play');
        if (k.person) {
          next.person = personParams(rng, next.height, k.person === 'child', k.diver);
        }
        if (!isClear(next, plan.objects, 0, o.id)) break;
        change = { op: 'swap', object: next };
        break;
      }
      case 'colour-large':
      case 'colour-small': {
        // A finish with its own colour (bare wood, stone, bronze) hides the paint colour.
        if (!o.color || !def.colours || !showsColour(o) || def.recolour === false) break;
        if (def.recolour === 'classic' && plan.ramp.mode !== 'classic') break;
        const from = o.color;
        let to: string | null;
        if (kind === 'colour-large') {
          const options = def.colours.filter(
            (c) =>
              luminanceShift(from, c) >=
              (LARGE_LUMINANCE_DELTA + 0.08 + 0.05 * strength) *
                (plan.cat.luminanceMargin ?? 1) *
                metalMarginOf(o, plan.cat),
          );
          to = options.length ? rng.pick(options) : null;
        } else {
          // Shading and texture dull a colour change on screen: aim well above the minimum.
          to = shade(
            from,
            (MIN_LUMINANCE_DELTA * SMALL_COLOUR_MARGIN + 0.06 * strength) *
              (plan.cat.luminanceMargin ?? 1) *
              metalMarginOf(o, plan.cat),
          );
        }
        if (to) change = { op: 'colour', from, to };
        break;
      }
      case 'scale': {
        const grow = rng.chance(0.5);
        const by = 0.2 + 0.35 * strength;
        const factor = round(grow ? 1 + by : 1 / (1 + by), 3);
        if (!isClear({ ...o, radius: o.radius * factor }, plan.objects, 0, o.id)) break;
        change = { op: 'scale', factor };
        break;
      }
      case 'move': {
        const dist = o.radius * (1 + 2 * strength) + 0.4;
        const a = rng.range(0, Math.PI * 2);
        const dx = round(Math.cos(a) * dist, 3);
        const dy = round(Math.sin(a) * dist, 3);
        const moved = { ...o, x: o.x + dx, y: o.y + dy };
        const inArea =
          Math.abs(moved.x) <= plan.area.w / 2 && moved.y >= 0 && moved.y <= plan.area.d;
        if (!inArea || !isClear(moved, plan.objects, 0, o.id)) break;
        change = { op: 'move', dx, dy };
        break;
      }
      case 'rotate':
        if (!def.asymmetric) break;
        change = {
          op: 'rotate',
          degrees: round((25 + 65 * strength) * (rng.chance(0.5) ? 1 : -1), 1),
        };
        break;
      case 'material': {
        if (!o.material) break;
        const options = materialOptions(def, o.color ?? '#808080', o.material, plan.cat);
        if (!options.length) break;
        change = { op: 'material', from: o.material, to: rng.pick(options) };
        break;
      }
      case 'texture':
        if (!def.patterns || !o.pattern) break;
        change = {
          op: 'texture',
          from: o.pattern,
          to: strength > 0.5 ? 'stripes' : rng.pick(['checks', 'spots'] as const),
        };
        break;
      case 'light':
        // At dusk every lamp is lit; a light difference puts one out.
        if (!def.lamp || !plan.dusk) break;
        change = { op: 'light', lit: false };
        break;
      case 'shadow':
        if (o.height < 0.5) break;
        change = { op: 'shadow' };
        break;
      case 'reflection':
        if (o.height < 0.5 || o.radius > 1.3) break;
        change = { op: 'reflection' };
        break;
      case 'detail': {
        const parts = Object.keys(def.parts ?? {}) as DetailPart[];
        const views = plan.cams.map((c) => c.viewClass);
        const ok = PARTS_BY_SIZE.filter(
          (p) => parts.includes(p) && !views.some((v) => PART_HIDDEN_FROM[p]?.includes(v) ?? false),
        );
        if (!ok.length) break;
        // Blatant (big) parts while the kind is new, subtle (small) ones later.
        const lo = Math.floor((1 - strength) * (ok.length - 1) * 0.7);
        part = rng.pick(ok.slice(lo, lo + Math.max(1, Math.ceil(ok.length / 2))));
        change = { op: 'detail', part, present: rng.chance(0.5) };
        break;
      }
    }
    if (!change) continue;
    if (!clearView(plan, o, kind, part)) continue;
    return { id, kind, objectId: o.id, strength, change };
  }
  return null;
}

function fits(plan: Plan, o: SceneObject, kind: DifferenceKind, views: ObjectView[]): boolean {
  return views.every((v, i) => {
    if (!v?.bounds || v.visible < plan.planned) return false;
    if (changedSize(kind, o, v, undefined, fillOf(plan, o)) < minSizeFor(plan, kind)) return false;
    return !plan.taken[i]!.some((r) => hitsClash(r, spread(v.bounds!, kind, plan.cat), plan.gap));
  });
}

/** Applies the differences to the Original scene. */
export function applyDifferences(
  objects: readonly SceneObject[],
  differences: readonly DifferenceSpec[],
): SceneObject[] {
  let out = objects.map((o) => ({ ...o }));
  for (const d of differences) {
    const c = d.change;
    if (c.op === 'add') {
      out.push({ ...c.object });
      continue;
    }
    if (c.op === 'remove') {
      out = out.filter((o) => o.id !== d.objectId);
      continue;
    }
    if (c.op === 'swap') {
      out = out.map((o) => (o.id === d.objectId ? { ...c.object } : o));
      continue;
    }
    out = out.map((o) => {
      if (o.id !== d.objectId) return o;
      switch (c.op) {
        case 'colour':
          return { ...o, color: c.to };
        case 'scale':
          return {
            ...o,
            scale: round(o.scale * c.factor, 4),
            radius: round(o.radius * c.factor, 3),
            height: round(o.height * c.factor, 3),
          };
        case 'move':
          return { ...o, x: round(o.x + c.dx, 3), y: round(o.y + c.dy, 3) };
        case 'rotate':
          return { ...o, rotation: round(o.rotation + c.degrees, 1) };
        case 'material':
          return { ...o, material: c.to };
        case 'texture':
          return { ...o, pattern: c.to };
        case 'light':
          return { ...o, lit: c.lit };
        case 'shadow':
          return { ...o, noShadow: true };
        case 'reflection':
          return { ...o, noReflection: true };
        case 'detail': {
          const parts = new Set(o.parts ?? []);
          if (c.present) parts.add(c.part);
          else parts.delete(c.part);
          const list = [...parts].sort();
          return list.length ? { ...o, parts: list } : { ...o, parts: undefined };
        }
      }
      return o;
    });
  }
  return out.map(clean);
}

function clean(o: SceneObject): SceneObject {
  const out = { ...o };
  for (const k of Object.keys(out) as (keyof SceneObject)[]) {
    if (out[k] === undefined) delete out[k];
  }
  return out;
}

/**
 * Kinds that must appear at the start of a tier (DR3): the tier's new kinds, split over its
 * first two levels, so each level's views and objects only have to suit a couple of them.
 */
function requiredKinds(ramp: LevelRamp): DifferenceKind[] {
  return introducedAt(ramp.level, CATALOGUES[ramp.theme].excludedKinds).slice(0, ramp.differences);
}

function planDifferences(plan: Plan, rng: Rng): DifferenceSpec[] | string {
  const classes = plan.cams.map((c) => c.viewClass);
  const excluded = plan.cat.excludedKinds ?? [];
  const allowed = (Object.keys(plan.ramp.kindWeights) as DifferenceKind[]).filter(
    (k) =>
      !excluded.includes(k) &&
      classes.every((v) => KIND_VIEWS[k].includes(v)) &&
      // Lamps only show lit at dusk. Shadows and reflections need the sun, and in the evening
      // light a new colour, finish or pattern is too dim to see.
      (k === 'light' ? plan.dusk : !(plan.dusk && DAYLIGHT_KINDS.has(k))),
  );
  const out: DifferenceSpec[] = [];
  const required = requiredKinds(plan.ramp);
  // The first level of a tier must be able to show all its new kinds: recompose (another view,
  // another time of day) until it can.
  if (required.some((k) => !allowed.includes(k))) return 'views hide a new kind';
  const queue = [...required];
  let guard = 0;
  while (out.length < plan.ramp.differences && guard++ < plan.ramp.differences * 16) {
    const kind = queue.shift() ?? rng.weighted(allowed, (k) => plan.ramp.kindWeights[k] ?? 0);
    const diff = tryDifference(plan, kind, rng.fork(`d${out.length}-${guard}`));
    if (!diff) {
      // A tier's new kind must appear: if no object can carry it, recompose.
      if (required.includes(kind) && out.length < required.length) return `no object for ${kind}`;
      continue;
    }
    // Reflections need water: a puddle round the object, in both images (never a difference).
    if (diff.kind === 'reflection') {
      const o = plan.objects.find((p) => p.id === diff.objectId)!;
      plan.scenery.push({
        id: 900 + diff.id,
        kind: 'puddle',
        asset: 'proc:puddle',
        variant: 0,
        x: o.x,
        y: o.y,
        rotation: round(rng.range(0, 360), 1),
        scale: 1,
        role: 'scenery',
        radius: round(o.radius + 1.1, 3),
        height: 0.01,
      });
    }
    out.push(diff);
    plan.nextId++;
    plan.used.add(diff.objectId);
    const target =
      diff.change.op === 'add' || diff.change.op === 'swap' ? diff.change.object : null;
    if (target) plan.used.add(target.id);
    const original = plan.objects.find((o) => o.id === diff.objectId);
    const changed = original && applyDifferences([original], [diff])[0];
    plan.cams.forEach((_, i) => {
      // The hit area covers the object in both scenes (a moved or grown object's old and new
      // places, a swapped object and its replacement).
      const boxes = [
        original && plan.views[i]!.results.get(original.id)?.bounds,
        target && probe(plan.views[i]!, target).bounds,
        changed && changed !== original && probe(plan.views[i]!, changed, [changed.id]).bounds,
      ].filter((b): b is Rect => !!b);
      if (boxes.length) plan.taken[i]!.push(spread(boxes.reduce(unionRect), diff.kind, plan.cat));
    });
  }
  if (out.length < plan.ramp.differences) return `only ${out.length} differences fit`;
  if (required.some((k) => !out.some((d) => d.kind === k))) return 'a new kind found no object';
  return out;
}

/** Checks the planned scene in both states: every difference still clear in both views. */
function verify(
  plan: Plan,
  diffs: readonly DifferenceSpec[],
  altered: SceneObject[],
): string | null {
  const states = [
    [...plan.objects, ...plan.scenery],
    [...altered, ...plan.scenery],
  ];
  for (const cam of plan.cams) {
    const est = states.map((s) => estimateView(cam, s));
    const boxes: Rect[] = [];
    for (const d of diffs) {
      const ids = [d.objectId];
      if (d.change.op === 'swap') ids.push(d.change.object.id);
      let box: Rect | null = null;
      for (const [si, m] of est.entries()) {
        for (const id of ids) {
          const v = m.get(id);
          if (!v) continue;
          const present = states[si]!.some((o) => o.id === id);
          if (!present) continue;
          if (!v.bounds || v.visible < plan.planned - 0.05) {
            return `difference ${d.id} (${d.kind}) hidden in a view`;
          }
          box = box ? unionRect(box, v.bounds) : v.bounds;
        }
      }
      if (!box) return `difference ${d.id} not in frame`;
      box = spread(box, d.kind, plan.cat);
      if (boxes.some((b) => hitsClash(b, box!, 0))) {
        return `difference ${d.id} overlaps another`;
      }
      boxes.push(box);
    }
  }
  return null;
}

function unionRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/**
 * The Altered camera for a Perspective level. Its move on the view ladder is seeded by the
 * level alone, so every composition attempt makes the same move (V3); only its direction and
 * extent vary with the attempt. At the start of a tier, where the tier's new kinds must appear
 * (DR3), the move is re-picked (deterministically) until both views can show them (DR4): a
 * reflection can't be seen from overhead.
 */
function pickView(
  level: number,
  ramp: LevelRamp,
  original: CameraSpec,
  frame: readonly Vec3[],
  rng: Rng,
): CameraSpec {
  const required = requiredKinds(ramp);
  const shows = (cam: CameraSpec) =>
    required.every((k) => [original, cam].every((c) => KIND_VIEWS[k].includes(c.viewClass)));
  const levelRng = createRng(sceneSeed('perspective', level, 0));
  let move = viewMoveOf(level, levelRng.fork('view-move'));
  let cam = alteredCamera(level, original, frame, rng.fork('view'), move);
  for (let i = 1; i < 12 && !shows(cam); i++) {
    move = viewMoveOf(level, levelRng.fork(`view-move-${i}`));
    cam = alteredCamera(level, original, frame, rng.fork(`view-${i}`), move);
  }
  return cam;
}

// ---------------------------------------------------------------------------------------------

export function compose(mode: Mode, level: number, attempt: number): SceneDescription | string {
  const ramp = levelRamp(level, mode);
  const cat = CATALOGUES[ramp.theme];
  const rng = createRng(sceneSeed(mode, level, attempt));
  const dusk = isDusk(ramp, rng.fork('dusk'));
  const laid = layOut(ramp, cat, rng.fork('layout'), dusk);
  if (!laid) return 'layout';
  const { objects, area } = laid;
  const target: Vec3 = [0, round(area.d / 2, 3), 0.4];
  const frame = framePoints(objects);
  const original = originalCamera(target, frame, ramp.progress, mode === 'classic');
  const altered =
    mode === 'perspective' ? pickView(level, ramp, original, frame, rng) : sameCamera(original);
  const environment = environmentFor(ramp, cat, rng.fork('environment'), area, dusk);
  const scenery = addScenery(
    ramp,
    cat,
    rng.fork('scenery'),
    area,
    objects,
    [original, altered],
    environment,
  );
  const all = [...objects, ...scenery];
  const plan: Plan = {
    ramp,
    cat,
    area,
    cams: [original, altered],
    objects,
    scenery,
    views: [buildView(original, all), buildView(altered, all)],
    minSize: ramp.minDifferenceFraction * VIEW_WIDTH,
    required: new Set(requiredKinds(ramp)),
    planned: attempt < RELAXED_FROM ? PLANNED_VISIBLE : PLANNED_VISIBLE - 0.06,
    gap: attempt < RELAXED_FROM ? 12 : 4,
    dusk,
    taken: [[], []],
    used: new Set(),
    nextId: 0,
  };
  const diffs = planDifferences(plan, rng.fork('differences'));
  if (typeof diffs === 'string') return diffs;
  // Details that are removed must be there to begin with.
  for (const d of diffs) {
    if (d.change.op === 'detail' && !d.change.present) {
      const o = objects.find((p) => p.id === d.objectId)!;
      o.parts = [...new Set([...(o.parts ?? []), d.change.part])].sort();
    }
  }
  const alteredObjects = applyDifferences(objects, diffs);
  const problem = verify(plan, diffs, alteredObjects);
  if (problem) return problem;

  const content = {
    schema: 1 as const,
    generatorVersion: GENERATOR_VERSION,
    id: sceneId(mode, level),
    mode,
    level,
    tier: ramp.tier,
    theme: ramp.theme,
    attempt,
    parTimeSeconds: ramp.parTimeSeconds,
    ramp,
    environment,
    objects: [...objects, ...plan.scenery].map(clean),
    altered: [...alteredObjects, ...plan.scenery].map(clean),
    differences: diffs,
    views: { original, altered },
  };
  const assets = new Set<string>([environment.sky, environment.ground]);
  if (environment.path) assets.add(environment.path);
  if (environment.sea) assets.add(environment.sea.sand).add('proc:sea');
  for (const o of [...content.objects, ...content.altered]) {
    assets.add(o.asset);
    // People are built on Blender Studio's base meshes (credited, ADR-0016).
    if (o.asset === 'proc:person') assets.add('bs:human-base-meshes');
    if (o.person?.wetsuit) assets.add('proc:dive-gear');
    if (o.parts?.length) assets.add('proc:parts');
    if (o.lit) assets.add('proc:lamp-light');
  }
  const kinds: SceneDescription['kinds'] = {};
  for (const o of [...content.objects, ...content.altered]) {
    if (kinds[o.kind]) continue;
    if (o.kind === 'puddle') {
      kinds[o.kind] = { height: 0.01 };
      continue;
    }
    const def = kindOf(cat, o.kind);
    kinds[o.kind] = def.parts ? { height: def.height, parts: def.parts } : { height: def.height };
  }
  const withAssets = { ...content, kinds, assets: [...assets].sort() };
  // The fingerprint is the scene's, not the version's (ADR-0003): a bump that leaves a level's
  // scene as it was keeps its players' best scores.
  const scene = stableStringify({ ...withAssets, generatorVersion: undefined });
  return { ...withAssets, fingerprint: hashString(scene) };
}
