import {
  LEVEL_COUNT,
  MAX_VIEW_YAW,
  PERSPECTIVE_EASE,
  PERSPECTIVE_PAR_FACTOR,
  RAMP,
  THEME_ORDER,
  TIERS,
  TYPE_SCHEDULE,
  VIEW_SHIFT,
} from './constants';
import {
  DIFFERENCE_TYPES,
  type DifferenceType,
  type LevelParams,
  type Mode,
  type ThemeId,
  type TierId,
} from './types';
import { round } from './hash';
import type { Rng } from './prng';
import type { View } from './view';

export function assertLevel(level: number): void {
  if (!Number.isInteger(level) || level < 1 || level > LEVEL_COUNT) {
    throw new RangeError(`Level must be an integer 1–${LEVEL_COUNT}, got ${level}`);
  }
}

export function tierOf(level: number) {
  assertLevel(level);
  const tier = TIERS.find((t) => level >= t.first && level <= t.last);
  if (!tier) throw new RangeError(`No tier for level ${level}`);
  return tier;
}

export function tierName(id: TierId): string {
  return TIERS.find((t) => t.id === id)?.name ?? id;
}

export function themeOf(level: number): ThemeId {
  assertLevel(level);
  return THEME_ORDER[(level - 1) % THEME_ORDER.length] as ThemeId;
}

/** Progress through the whole game, 0 at level 1 and 1 at level 200, shaped by RAMP.exponent. */
export function progressOf(level: number): number {
  assertLevel(level);
  return ((level - 1) / (LEVEL_COUNT - 1)) ** RAMP.exponent;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The generation parameters for a level. Perspective levels follow the Classic curve, eased a
 * little on each dimension (PRD 0002 V4), with 1.5× the par time (PS2).
 */
export function levelParams(level: number): LevelParams;
export function levelParams(level: number, mode: Mode): LevelParams;
export function levelParams(level: number, modeArg?: unknown): LevelParams {
  // Anything but 'perspective' is Classic (e.g. when passed straight to Array.map).
  const mode: Mode = modeArg === 'perspective' ? 'perspective' : 'classic';
  const tier = tierOf(level);
  const t = progressOf(level);
  const ease =
    mode === 'perspective'
      ? PERSPECTIVE_EASE
      : { differences: 1, size: 1, clutter: 1, subtlety: 1 };
  const subtlety = t * ease.subtlety;
  const typeWeights = {} as Record<DifferenceType, number>;
  for (const type of DIFFERENCE_TYPES) {
    const s = TYPE_SCHEDULE[type];
    if (subtlety < s.introducedAt) {
      typeWeights[type] = 0;
    } else {
      const local = s.introducedAt >= 1 ? 1 : (subtlety - s.introducedAt) / (1 - s.introducedAt);
      typeWeights[type] = round(lerp(s.startWeight, s.endWeight, local), 3);
    }
  }
  return {
    level,
    mode,
    progress: subtlety,
    tier: tier.id,
    theme: themeOf(level),
    differences: Math.round(lerp(RAMP.differences.from, RAMP.differences.to, t * ease.differences)),
    objects: Math.round(lerp(RAMP.objects.from, RAMP.objects.to, t * ease.clutter)),
    minDifferenceFraction: round(
      lerp(RAMP.minDifferenceFraction.from, RAMP.minDifferenceFraction.to, t * ease.size),
      4,
    ),
    zoom: round(lerp(RAMP.zoom.from, RAMP.zoom.to, t * ease.clutter), 4),
    typeWeights,
    parTimeSeconds:
      mode === 'perspective' ? tier.parTimeSeconds * PERSPECTIVE_PAR_FACTOR : tier.parTimeSeconds,
  };
}

/** How far through its tier a level is: 0 at the tier's first level, 1 at its last. */
export function tierProgressOf(level: number): number {
  const tier = tierOf(level);
  return (level - tier.first) / (tier.last - tier.first);
}

/**
 * The Altered image's view for a Perspective level (PRD 0002 V3): the view shift ramps smoothly
 * through each tier, and the seeded `rng` picks the direction of each part (turn left or right,
 * rise or fall, zoom in or out). The turn never passes MAX_VIEW_YAW (ADR-0014).
 */
export function viewShiftFor(level: number, rng: Rng): View {
  const shift = VIEW_SHIFT[tierOf(level).id];
  const u = tierProgressOf(level);
  const sign = () => (rng.chance(0.5) ? 1 : -1);
  const yawSign = sign();
  // Slide the same way as the turn walks the camera, so the two add up to one coherent move.
  const yaw = Math.min(MAX_VIEW_YAW, lerp(shift.yaw.from, shift.yaw.to, u)) * yawSign;
  const slide = lerp(shift.slide.from, shift.slide.to, u) * yawSign;
  const height = 1 + lerp(shift.height.from, shift.height.to, u) * sign();
  const zoom = 1 + lerp(shift.zoom.from, shift.zoom.to, u) * sign();
  return {
    yaw: round(yaw, 2),
    slide: round(slide, 3),
    height: round(height, 3),
    zoom: round(zoom, 3),
  };
}
