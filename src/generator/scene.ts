import { PERSON_FAR, PERSON_NEAR, VIEW_HEIGHT, VIEW_WIDTH } from './constants';
import { round } from './hash';
import type { Rng } from './prng';
import { THEMES } from './themes';
import type { ObjectKindDef, ThemeDef } from './themes/types';
import type { LevelParams, Rect, Scene, SceneObject } from './types';
import { rectsOverlap } from './geometry';

/**
 * Scene composition (ADR-0001): a naturalistic view with perspective. Ground objects stand on the
 * ground plane; the further up the image their feet are (towards the horizon), the smaller they
 * are drawn. Sky objects float in the band above the horizon. Every object is a square box centred
 * on (x, y) with side `size`; ground objects have their base on the box's bottom edge.
 */

/** Largest box any single object may have, so a near tree never swallows the picture. */
const MAX_SIZE = VIEW_HEIGHT * 0.52;
/** Top of the sky band (objects never float above this). */
const SKY_TOP = VIEW_HEIGHT * 0.04;

export interface Layout {
  /** y of the horizon in viewBox units. */
  horizonY: number;
  zoom: number;
  /** Ground footprints (personal space) of every placed object, by id. */
  footprints: Map<number, Rect>;
}

export type Placement = 'sky' | 'ground';

/** How far towards the viewer a ground base line is: 0 at the horizon, 1 at the bottom edge. */
export function depthAt(baseY: number, horizonY: number): number {
  return Math.min(1.08, Math.max(0, (baseY - horizonY) / (VIEW_HEIGHT - horizonY)));
}

/** Box size of a kind standing at the given depth. */
export function sizeAt(kind: ObjectKindDef, depth: number, zoom: number): number {
  const person = (PERSON_FAR + (PERSON_NEAR - PERSON_FAR) * depth) * zoom;
  return Math.min(MAX_SIZE, person * kind.scale);
}

/** Fraction of the box width a kind's drawing covers. */
export function widthOf(kind: ObjectKindDef): number {
  return kind.width ?? 0.4;
}

/**
 * The rectangle the drawing mostly fills (used for occlusion): the kind's width, bottom-aligned
 * for ground objects, centred for sky objects.
 */
export function bodyOf(
  o: Pick<SceneObject, 'x' | 'y' | 'size'>,
  kind: ObjectKindDef,
  sky: boolean,
): Rect {
  const w = widthOf(kind) * o.size;
  const h = (sky ? 0.6 : 0.9) * o.size;
  const top = sky ? o.y - h / 2 : o.y + o.size / 2 - h;
  return { x: o.x - w / 2, y: top, w, h };
}

/** The base line (feet) of an object. */
export function baseOf(o: Pick<SceneObject, 'y' | 'size'>): number {
  return o.y + o.size / 2;
}

/**
 * The patch of ground an object occupies; two objects never share one, which keeps crowds
 * believable (people overlap in the picture, but are never standing inside each other).
 */
export function footprintOf(o: Pick<SceneObject, 'x' | 'y' | 'size'>, kind: ObjectKindDef): Rect {
  const w = Math.max(4, widthOf(kind) * 0.85 * o.size);
  const d = Math.max(3, o.size * 0.1);
  const base = baseOf(o);
  return { x: o.x - w / 2, y: base - d, w, h: d };
}

/** Sky objects use their full box as a footprint (they should not overlap each other at all). */
function skyFootprint(o: Pick<SceneObject, 'x' | 'y' | 'size'>): Rect {
  const s = o.size * 0.8;
  return { x: o.x - s / 2, y: o.y - s / 2, w: s, h: s };
}

export function placementsFor(kind: ObjectKindDef): Placement[] {
  if (kind.zone === 'any') return ['ground', 'sky'];
  return [kind.zone];
}

export function footprintFor(
  o: Pick<SceneObject, 'x' | 'y' | 'size'>,
  kind: ObjectKindDef,
  horizonY: number,
): Rect {
  return kind.zone === 'sky' || (kind.zone === 'any' && baseOf(o) < horizonY)
    ? skyFootprint(o)
    : footprintOf(o, kind);
}

/** Proposes a position and size for `kind` (not yet checked against neighbours). */
export function propose(
  rng: Rng,
  kind: ObjectKindDef,
  horizonY: number,
  zoom: number,
): Pick<SceneObject, 'x' | 'y' | 'size'> {
  const placement = rng.pick(placementsFor(kind));
  if (placement === 'sky' && horizonY > VIEW_HEIGHT * 0.12) {
    // A random apparent distance; sky objects keep clear of the image's top and the horizon.
    const room = (horizonY - SKY_TOP - 4) * 0.85;
    const size = Math.max(4, Math.min(room, sizeAt(kind, rng.range(0.05, 0.75), zoom)));
    const top = SKY_TOP + size / 2;
    const bottom = Math.max(top, horizonY - size * 0.5 - 4);
    return { x: rng.range(size / 2, VIEW_WIDTH - size / 2), y: rng.range(top, bottom), size };
  }
  // Feet anywhere between just below the horizon and the bottom edge; big things are kept
  // further away so they fit.
  const minBase = horizonY + 2;
  let maxBase = VIEW_HEIGHT - 1;
  const fullSize = sizeAt(kind, 1, zoom);
  if (fullSize >= MAX_SIZE) {
    const person = MAX_SIZE / (kind.scale * zoom);
    const depth = (person - PERSON_FAR) / (PERSON_NEAR - PERSON_FAR);
    maxBase = Math.max(minBase + 1, Math.min(maxBase, horizonY + depth * (VIEW_HEIGHT - horizonY)));
  }
  // Close-up (easy) scenes favour nearer, bigger things; wide (hard) scenes favour the distance.
  const closeness = Math.min(1, Math.max(0, (zoom - 0.55) / 0.6));
  const base = minBase + (maxBase - minBase) * rng.next() ** (1.25 - 0.6 * closeness);
  const size = Math.max(3, sizeAt(kind, depthAt(base, horizonY), zoom));
  // Mostly inside the frame, with the odd thing cropped at the sides.
  const x = rng.chance(0.85)
    ? rng.range(size / 2, Math.max(size / 2, VIEW_WIDTH - size / 2))
    : rng.range(-size * 0.2, VIEW_WIDTH + size * 0.2);
  return { x, y: base - size / 2, size };
}

/** Creates a fully specified object at a proposed position. */
export function makeObject(
  rng: Rng,
  kind: ObjectKindDef,
  at: Pick<SceneObject, 'x' | 'y' | 'size'>,
  id: number,
): SceneObject {
  return {
    id,
    kind: kind.id,
    x: round(at.x),
    y: round(at.y),
    size: round(at.size),
    // Ground objects stand upright; only a hint of tilt for natural variety.
    rotation: kind.zone === 'ground' ? 0 : round(rng.range(-6, 6)),
    color: rng.pick(kind.palette),
    accent: rng.pick(kind.accents),
    detail: rng.chance(0.5) ? 1 : 0,
    variant: rng.int(0, Math.max(1, kind.variants) - 1),
    flip: rng.chance(0.5),
  };
}

/** Painter's order: further (higher base line) first, so nearer objects overlap them. */
export function drawOrder(a: SceneObject, b: SceneObject): number {
  return baseOf(a) - baseOf(b) || a.x - b.x || a.id - b.id;
}

/** Picks a kind, favouring weighted kinds and ones used least so far (variety). */
export function pickKind(
  rng: Rng,
  theme: ThemeDef,
  usage: Map<string, number>,
  filter: (k: ObjectKindDef) => boolean = () => true,
): ObjectKindDef | null {
  const options = theme.kinds.filter(filter);
  if (!options.length) return null;
  const kind = rng.weighted(
    options,
    (k) => (k.weight ?? 1) / (1 + (usage.get(k.id) ?? 0) / (k.weight ?? 1)) ** 1.5,
  );
  usage.set(kind.id, (usage.get(kind.id) ?? 0) + 1);
  return kind;
}

/**
 * Tries to place an object of `kind` without standing on anyone else's patch of ground. Returns
 * null if no free spot was found in `attempts` tries.
 */
export function placeFree(
  rng: Rng,
  kind: ObjectKindDef,
  horizonY: number,
  zoom: number,
  taken: Iterable<Rect>,
  attempts: number,
  accept: (at: Pick<SceneObject, 'x' | 'y' | 'size'>) => boolean = () => true,
): Pick<SceneObject, 'x' | 'y' | 'size'> | null {
  const list = [...taken];
  for (let i = 0; i < attempts; i++) {
    const at = propose(rng, kind, horizonY, zoom);
    const fp = footprintFor(at, kind, horizonY);
    if (list.some((r) => rectsOverlap(r, fp))) continue;
    if (!accept(at)) continue;
    return at;
  }
  return null;
}

/** Generates the Original image's scene and its layout (ADR-0001). */
export function generateScene(params: LevelParams, rng: Rng): { scene: Scene; layout: Layout } {
  const theme = THEMES[params.theme];
  const horizonY = theme.horizon * VIEW_HEIGHT;
  const zoom = params.zoom;
  const usage = new Map<string, number>();
  const placed: SceneObject[] = [];
  const footprints: Rect[] = [];
  const kindById = new Map(theme.kinds.map((k) => [k.id, k]));

  let guard = 0;
  while (placed.length < params.objects) {
    guard++;
    const kind = pickKind(rng, theme, usage)!;
    // Crowded scenes eventually run out of room: let late objects stand closer together.
    const attempts = guard > params.objects * 6 ? 1 : 30;
    let at = placeFree(rng, kind, horizonY, zoom, footprints, attempts);
    if (!at && guard > params.objects * 8) at = propose(rng, kind, horizonY, zoom);
    if (!at) {
      usage.set(kind.id, (usage.get(kind.id) ?? 0) - 1);
      continue;
    }
    const obj = makeObject(rng, kind, at, placed.length);
    placed.push(obj);
    footprints.push(footprintFor(obj, kind, horizonY));
  }

  placed.sort(drawOrder);
  const objects = placed.map((o, i) => ({ ...o, id: i }));
  const fpMap = new Map<number, Rect>();
  for (const o of objects) fpMap.set(o.id, footprintFor(o, kindById.get(o.kind)!, horizonY));

  return {
    scene: { theme: params.theme, backdrop: rng.int(0, theme.backdrops - 1), objects },
    layout: { horizonY, zoom, footprints: fpMap },
  };
}
