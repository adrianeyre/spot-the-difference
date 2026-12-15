import {
  LARGE_LUMINANCE_DELTA,
  MIN_BOARD_WIDTH_PX,
  MIN_LUMINANCE_DELTA,
  VIEW_HEIGHT,
  VIEW_WIDTH,
} from './constants';
import { luminanceDelta, shiftLuminance } from './color';
import {
  effectiveHitArea,
  hitAreaFor,
  objectBounds,
  rectsOverlap,
  roundRect,
  union,
} from './geometry';
import { round } from './hash';
import type { Rng } from './prng';
import {
  baseOf,
  bodyOf,
  drawOrder,
  footprintFor,
  makeObject,
  pickKind,
  placeFree,
  type Layout,
} from './scene';
import { THEMES } from './themes';
import { cameraFor, isIdentityView, placeObject, visibleShare, type View } from './view';
import type { ObjectKindDef } from './themes/types';
import {
  DIFFERENCE_TYPES,
  type Difference,
  type DifferenceType,
  type LevelParams,
  type Rect,
  type Scene,
  type SceneObject,
} from './types';

/** First id used for objects that only exist in the Altered image. */
export const ADDED_ID_BASE = 1000;

/** A changed object must stay at least this visible (not hidden behind nearer things). */
export const MIN_VISIBLE = 0.7;

interface Candidate {
  type: DifferenceType;
  objectId: number;
  /** Replace (or with null, remove) the object with this id in the Altered scene. */
  replacement: SceneObject | null;
  /** True when the object is new in the Altered scene. */
  added: boolean;
  bounds: Rect;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Hit area grown to its minimum size at the narrowest supported board (L10 invariant). */
export function guardArea(hitArea: Rect): Rect {
  return effectiveHitArea(hitArea, MIN_BOARD_WIDTH_PX);
}

function inView(r: Rect): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= VIEW_WIDTH && r.y + r.h <= VIEW_HEIGHT;
}

/**
 * Fraction of `target`'s body not covered by the bodies of objects drawn after it, sampled on a
 * grid. Used so a difference is never hidden behind a passer-by.
 */
export function visibleFraction(
  target: SceneObject,
  objects: Iterable<SceneObject>,
  body: (o: SceneObject) => Rect,
): number {
  const r = body(target);
  const front: Rect[] = [];
  for (const o of objects) {
    if (o.id === target.id) continue;
    const b = body(o);
    if (rectsOverlap(b, r) && drawOrder(o, target) > 0) front.push(b);
  }
  if (!front.length) return 1;
  const N = 6;
  let seen = 0;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const px = r.x + ((i + 0.5) / N) * r.w;
      const py = r.y + ((j + 0.5) / N) * r.h;
      if (!front.some((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)) seen++;
    }
  }
  return seen / (N * N);
}

/**
 * Applies differences to the Original scene to produce the Altered scene (PRD L6–L10).
 *
 * With a shifted `view` (Perspective mode, PRD 0002 V6, V7, ADR-0014) every difference must also
 * work in the Altered image's view: its object at least 70% visible there (not cropped by the
 * frame or hidden behind nearer things), at least the minimum size, and with a hit area that
 * doesn't overlap another's in that view. Each difference then records its Altered-view bounds
 * and hit area. Without a view the result is exactly the Classic one.
 */
export function applyDifferences(
  original: Scene,
  layout: Layout,
  params: LevelParams,
  rng: Rng,
  view?: View,
): { altered: Scene; differences: Difference[] } {
  const theme = THEMES[original.theme];
  const kinds = new Map(theme.kinds.map((k) => [k.id, k]));
  const kindOf = (o: SceneObject): ObjectKindDef => kinds.get(o.kind)!;
  const { horizonY, zoom } = layout;
  const isSky = (o: SceneObject) => {
    const z = kindOf(o).zone;
    return z === 'sky' || (z === 'any' && baseOf(o) < horizonY);
  };
  // Scene objects are never mutated (a change makes a new object), so each object's body and
  // footprint are computed once: the overlap checks below ask for them many times per attempt.
  const bodies = new WeakMap<SceneObject, Rect>();
  const footprints = new WeakMap<SceneObject, Rect>();
  const body = (o: SceneObject) => {
    let r = bodies.get(o);
    if (!r) bodies.set(o, (r = bodyOf(o, kindOf(o), isSky(o))));
    return r;
  };
  const footprint = (o: SceneObject) => {
    let r = footprints.get(o);
    if (!r) footprints.set(o, (r = footprintFor(o, kindOf(o), horizonY)));
    return r;
  };

  const t = params.progress;
  const cam = view && !isIdentityView(view) ? cameraFor(original.theme, view) : null;
  /** An object's place in the Altered view (null if behind the camera). */
  const placed = new WeakMap<SceneObject, (SceneObject & { depth: number }) | null>();
  const inAltered = (o: SceneObject) => {
    let p = placed.get(o);
    if (p === undefined) placed.set(o, (p = placeObject(cam!, o, kindOf(o))));
    return p;
  };
  const altBodies = new WeakMap<SceneObject, Rect>();
  /** Body of `o` in the Altered view. */
  const altBody = (o: SceneObject) => {
    let r = altBodies.get(o);
    if (!r) {
      const p = inAltered(o);
      r = p ? bodyOf(p, kindOf(o), isSky(o)) : { x: -1e6, y: -1e6, w: 0, h: 0 };
      altBodies.set(o, r);
    }
    return r;
  };
  /** Bounds of `o` in the Altered view, or null if it isn't fully in the frame there. */
  const altBounds = (o: SceneObject): Rect | null => {
    const p = inAltered(o);
    if (!p) return null;
    const r = objectBounds(p);
    return inView(r) ? r : null;
  };
  /**
   * Is `o` at least MIN_VISIBLE visible in the Altered view, among `list` (the Altered scene;
   * `o`'s own id is skipped, so a replacement needs no copied list)?
   */
  const clearInAlteredView = (o: SceneObject, list: Iterable<SceneObject>) => {
    const p = inAltered(o);
    if (!p || !altBounds(o)) return false;
    const body = altBody(o);
    const front: Rect[] = [];
    for (const other of list) {
      if (other.id === o.id) continue;
      const q = inAltered(other);
      if (!q) continue;
      const nearer = q.depth < p.depth || (q.depth === p.depth && drawOrder(other, o) > 0);
      if (!nearer) continue;
      const b = altBody(other);
      if (rectsOverlap(b, body)) front.push(b);
    }
    return visibleShare(body, front) >= MIN_VISIBLE;
  };
  const altGuards: Rect[] = [];
  const originalById = new Map(original.objects.map((o) => [o.id, o]));
  const minUnits = params.minDifferenceFraction * VIEW_WIDTH;
  const altered = new Map<number, SceneObject>(original.objects.map((o) => [o.id, o]));
  const used = new Set<number>();
  const guards: Rect[] = [];
  const differences: Difference[] = [];
  const allowed = DIFFERENCE_TYPES.filter((d) => params.typeWeights[d] > 0);
  const usage = new Map<string, number>();
  for (const o of original.objects) usage.set(o.kind, (usage.get(o.kind) ?? 0) + 1);

  // Prefer smaller (further away) objects as the game gets harder (L4b).
  const targetWeight = (o: SceneObject) => (minUnits / o.size) ** (0.4 + 2.6 * t);

  /** Is any other object in the Altered scene standing on this patch of ground? */
  const crowded = (o: SceneObject) => {
    const fp = footprint(o);
    for (const other of altered.values()) {
      if (other.id !== o.id && rectsOverlap(footprint(other), fp)) return true;
    }
    return false;
  };

  /** Visible enough in the Altered scene with `o` in place (or the Original when o is null). */
  const visibleIn = (o: SceneObject, scene: 'original' | 'altered') => {
    // visibleFraction skips the target's own id, so the Altered scene needs no copy with `o` swapped in.
    const list = scene === 'original' ? original.objects : altered.values();
    return visibleFraction(o, list, body) >= MIN_VISIBLE;
  };

  // Which Original objects are clear enough to be targets; refreshed when the Altered scene changes.
  let eligible = new Map<number, boolean>();
  // The Original scene never changes, so this part of eligibility is worked out once per object.
  const clearInOriginal = new Map<number, boolean>();
  const isEligible = (o: SceneObject) => {
    let ok = eligible.get(o.id);
    if (ok === undefined) {
      let clear = clearInOriginal.get(o.id);
      if (clear === undefined) {
        clear = o.size >= minUnits && inView(objectBounds(o)) && visibleIn(o, 'original');
        clearInOriginal.set(o.id, clear);
      }
      ok = clear && visibleIn(o, 'altered');
      // Perspective: the object must also be clear in the Altered image's view (V6).
      if (ok && cam) ok = clearInAlteredView(altered.get(o.id) ?? o, altered.values());
      eligible.set(o.id, ok);
    }
    return ok;
  };

  /**
   * Perspective: is there still room for a difference on `o` in both views? Checked before
   * picking, because with fewer objects clear in both views a blind pick keeps landing beside an
   * earlier difference.
   */
  const hasRoom = (o: SceneObject) => {
    if (!cam) return true;
    const own = guardArea(hitAreaFor(objectBounds(o)));
    if (guards.some((g) => rectsOverlap(g, own))) return false;
    const alt = altBounds(o);
    if (!alt) return false;
    const altOwn = guardArea(hitAreaFor(alt));
    return !altGuards.some((g) => rectsOverlap(g, altOwn));
  };

  const pickTarget = (filter: (o: SceneObject) => boolean): SceneObject | null => {
    const options = original.objects.filter(
      (o) => !used.has(o.id) && o.size >= minUnits && filter(o) && isEligible(o) && hasRoom(o),
    );
    return options.length ? rng.weighted(options, targetWeight) : null;
  };

  /** Wraps a changed object, checking it still reads well in the Altered image. */
  const changed = (
    type: DifferenceType,
    o: SceneObject,
    replacement: SceneObject,
    moved: boolean,
  ): Candidate | null => {
    const after = objectBounds(replacement);
    if (moved && (!inView(after) || crowded(replacement))) return null;
    if (!visibleIn(replacement, 'altered')) return null;
    if (cam && !clearInAlteredView(replacement, altered.values())) return null;
    // Keep painter's order: a resized or moved object must not jump in front of a neighbour.
    return {
      type,
      objectId: o.id,
      replacement,
      added: false,
      bounds: union(objectBounds(o), after),
    };
  };

  /** Resize keeping the feet on the ground. */
  const resized = (o: SceneObject, size: number): SceneObject =>
    isSky(o)
      ? { ...o, size: round(size) }
      : { ...o, size: round(size), y: round(baseOf(o) - size / 2) };

  const build = (type: DifferenceType): Candidate | null => {
    switch (type) {
      case 'removed-added': {
        if (rng.chance(0.5)) {
          const o = pickTarget(() => true);
          if (!o) return null;
          return { type, objectId: o.id, replacement: null, added: false, bounds: objectBounds(o) };
        }
        const kind = pickKind(rng, theme, usage);
        if (!kind) return null;
        const id = ADDED_ID_BASE + differences.length;
        const footprints = [...altered.values()].map(footprint);
        const at = placeFree(rng, kind, horizonY, zoom, footprints, 40, (p) => {
          if (p.size < minUnits) return false;
          return inView(objectBounds({ ...p, rotation: 0 }));
        });
        if (!at) return null;
        const obj = makeObject(rng, kind, at, id);
        if (!inView(objectBounds(obj)) || !visibleIn(obj, 'altered')) return null;
        // Perspective: clear in the Altered view, and where it would stand in the Original (V6).
        if (cam && (!clearInAlteredView(obj, altered.values()) || !visibleIn(obj, 'original')))
          return null;
        return { type, objectId: id, replacement: obj, added: true, bounds: objectBounds(obj) };
      }
      case 'swapped': {
        const o = pickTarget(() => true);
        if (!o) return null;
        const from = kindOf(o);
        const others = theme.kinds.filter(
          (k) =>
            k.id !== o.kind &&
            (k.zone === from.zone || k.zone === 'any' || from.zone === 'any') &&
            k.scale / from.scale < 1.8 &&
            from.scale / k.scale < 1.8,
        );
        if (!others.length) return null;
        const k = rng.pick(others);
        const size = (o.size * k.scale) / from.scale;
        const replacement: SceneObject = {
          ...resized(o, size),
          kind: k.id,
          color: rng.pick(k.palette),
          accent: rng.pick(k.accents),
          variant: Math.min(o.variant, Math.max(1, k.variants) - 1),
          rotation: k.zone === 'ground' ? 0 : o.rotation,
        };
        const after = objectBounds(replacement);
        if (!inView(after)) return null;
        const fp = footprintFor(replacement, k, horizonY);
        if ([...altered.values()].some((x) => x.id !== o.id && rectsOverlap(footprint(x), fp)))
          return null;
        if (
          visibleFraction(
            replacement,
            [...altered.values()].filter((x) => x.id !== o.id).concat(replacement),
            (x) => (x.id === o.id ? bodyOf(x, k, isSky(o)) : body(x)),
          ) < MIN_VISIBLE
        )
          return null;
        if (cam && !clearInAlteredView(replacement, altered.values())) return null;
        return {
          type,
          objectId: o.id,
          replacement,
          added: false,
          bounds: union(objectBounds(o), after),
        };
      }
      case 'colour-large': {
        const o = pickTarget(() => true);
        if (!o) return null;
        const palette = kindOf(o).palette;
        const far = palette.filter((c) => luminanceDelta(c, o.color) >= LARGE_LUMINANCE_DELTA);
        const color = far.length
          ? rng.pick(far)
          : shiftLuminance(o.color, LARGE_LUMINANCE_DELTA, rng.chance(0.5));
        if (!color) return null;
        return changed(type, o, { ...o, color }, false);
      }
      case 'colour-small': {
        const o = pickTarget(() => true);
        if (!o) return null;
        // The slightest change the eye can still be expected to see (L7), a little more early on.
        const delta = lerp(MIN_LUMINANCE_DELTA * 1.6, MIN_LUMINANCE_DELTA, t);
        const color = shiftLuminance(o.color, delta, rng.chance(0.5));
        if (!color) return null;
        return changed(type, o, { ...o, color }, false);
      }
      case 'size': {
        const o = pickTarget(() => true);
        if (!o) return null;
        const up = lerp(1.45, 1.18, t);
        const down = lerp(0.6, 0.8, t);
        const factor = rng.chance(0.5) ? up : down;
        if (o.size * factor < minUnits * 0.8) return null;
        return changed(type, o, resized(o, o.size * factor), true);
      }
      case 'position': {
        const o = pickTarget(() => true);
        if (!o) return null;
        const amount = lerp(0.6, 0.3, t) * o.size;
        // Ground objects walk sideways (moving in depth would change their size too).
        const dirs: ReadonlyArray<readonly [number, number]> = isSky(o)
          ? [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]
          : [
              [1, 0],
              [-1, 0],
            ];
        for (const [dx, dy] of rng.shuffle([...dirs])) {
          const replacement = { ...o, x: round(o.x + dx * amount), y: round(o.y + dy * amount) };
          const c = changed(type, o, replacement, true);
          if (c) return c;
        }
        return null;
      }
      case 'rotation': {
        const o = pickTarget((x) => kindOf(x).asymmetric);
        if (!o) return null;
        if (!isSky(o)) {
          // Standing things don't tilt: they face the other way instead.
          return changed(type, o, { ...o, flip: !o.flip }, false);
        }
        const delta = lerp(45, 20, t) * (rng.chance(0.5) ? 1 : -1);
        return changed(type, o, { ...o, rotation: round(o.rotation + delta) }, true);
      }
      case 'detail': {
        const o = pickTarget(() => true);
        if (!o) return null;
        return changed(type, o, { ...o, detail: o.detail === 1 ? 0 : 1 }, false);
      }
    }
  };

  for (let i = 0; i < params.differences; i++) {
    let done = false;
    for (let attempt = 0; attempt < 150 && !done; attempt++) {
      const type = rng.weighted(allowed, (d) => params.typeWeights[d]);
      const c = build(type);
      if (!c) continue;
      const bounds = roundRect(c.bounds);
      if (bounds.w < minUnits || bounds.h < minUnits) continue;
      const hitArea = hitAreaFor(bounds);
      const guard = guardArea(hitArea);
      if (guards.some((g) => rectsOverlap(g, guard))) continue;
      // Perspective: the same rules in the Altered view (V7).
      let alteredView: { bounds: Rect; hitArea: Rect } | undefined;
      let altGuard: Rect | undefined;
      if (cam) {
        const before = originalById.get(c.objectId);
        const parts = [before, c.replacement ?? undefined].filter(
          (o): o is SceneObject => o !== undefined,
        );
        const rects = parts.map(altBounds);
        if (rects.some((r) => r === null)) continue;
        const altB = roundRect((rects as Rect[]).reduce(union));
        if (altB.w < minUnits || altB.h < minUnits) continue;
        const altHit = hitAreaFor(altB);
        altGuard = guardArea(altHit);
        if (altGuards.some((g) => rectsOverlap(g, altGuard!))) continue;
        alteredView = { bounds: altB, hitArea: altHit };
      }
      const previous = altered.get(c.objectId);
      if (c.replacement) altered.set(c.objectId, c.replacement);
      else altered.delete(c.objectId);
      // The change must not hide an earlier difference behind it.
      const list = [...altered.values()];
      const hides = differences.some((d) => {
        const o = altered.get(d.objectId);
        if (o === undefined) {
          // Perspective: where a removed object stood must stay clear in the Altered view too.
          const gone = cam ? originalById.get(d.objectId) : undefined;
          return gone !== undefined && !clearInAlteredView(gone, list);
        }
        if (visibleFraction(o, list, body) < MIN_VISIBLE) return true;
        return cam !== null && !clearInAlteredView(o, list);
      });
      if (hides) {
        if (previous) altered.set(c.objectId, previous);
        else altered.delete(c.objectId);
        continue;
      }
      eligible = new Map();
      guards.push(guard);
      if (altGuard) altGuards.push(altGuard);
      used.add(c.objectId);
      differences.push({
        id: differences.length,
        type: c.type,
        objectId: c.objectId,
        bounds,
        hitArea,
        ...(alteredView ? { altered: alteredView } : {}),
      });
      done = true;
    }
    if (!done) {
      throw new Error(
        `Level ${params.level}: could not place difference ${i + 1} of ${params.differences}`,
      );
    }
  }

  const objects = [...altered.values()].sort(drawOrder);
  return { altered: { ...original, objects }, differences };
}
