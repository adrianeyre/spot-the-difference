/**
 * The difficulty ramp of the realistic levels (PRD 0003 DR1–DR3), for both modes.
 */
import { LEVEL_COUNT, THEME_ORDER, TIERS } from '../src/generator/constants.ts';
import { round } from '../src/generator/hash.ts';
import { KIND_WEIGHT, KINDS_BY_TIER, PAR_TIME, PERSPECTIVE_PAR_FACTOR, RAMP } from './constants.ts';
import type { DifferenceKind, LevelRamp, Mode, ThemeId, TierId } from './types.ts';

export { LEVEL_COUNT, TIERS };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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

export function themeOf(level: number): ThemeId {
  assertLevel(level);
  return THEME_ORDER[(level - 1) % THEME_ORDER.length] as ThemeId;
}

/** How far through its tier a level is: 0 at the tier's first level, 1 at its last. */
export function tierProgressOf(level: number): number {
  const tier = tierOf(level);
  return (level - tier.first) / (tier.last - tier.first);
}

/** How far through the game a level is: 0 at level 1, 1 at level 200 (linear). */
export function positionOf(level: number): number {
  assertLevel(level);
  return (level - 1) / (LEVEL_COUNT - 1);
}

type Dimension = {
  from: number;
  to: number;
  curve: number;
  perspective: number;
  geometric?: boolean;
};

/** A ramp dimension's value at a level, on the mode's curve (DR2, PRD 0002 V4). */
export function rampValue(dim: Dimension, level: number, mode: Mode): number {
  const curve = dim.curve * (mode === 'perspective' ? dim.perspective : 1);
  const t = positionOf(level) ** curve;
  return dim.geometric ? dim.from * (dim.to / dim.from) ** t : lerp(dim.from, dim.to, t);
}

const TIER_ORDER: readonly TierId[] = ['easy', 'medium', 'hard', 'extreme'];

/** The tier that introduces a difference kind (DR3). */
export function tierIntroducing(kind: DifferenceKind): TierId {
  for (const tier of TIER_ORDER) if (KINDS_BY_TIER[tier].includes(kind)) return tier;
  throw new Error(`Unknown difference kind ${kind}`);
}

/** The first level that may use a difference kind. */
export function firstLevelOf(kind: DifferenceKind): number {
  const tier = tierIntroducing(kind);
  return TIERS.find((t) => t.id === tier)!.first;
}

/**
 * How blatant a kind is at a level: 1 (its easy form) at the first level of the tier that
 * introduces it, falling to 0 at level 200 (DR3).
 */
export function strengthOf(kind: DifferenceKind, level: number): number {
  const first = firstLevelOf(kind);
  if (level < first) return 0;
  return round(1 - (level - first) / (LEVEL_COUNT - first), 3);
}

/**
 * The kinds a tier introduces at a level (DR3): at its first level the first half of the tier's
 * new kinds, at its second the rest, each in its easy form; none elsewhere. `excluded` are kinds
 * a theme can't show (Underwater has no still water to reflect in).
 */
export function introducedAt(
  level: number,
  excluded: readonly DifferenceKind[] = [],
): DifferenceKind[] {
  const tier = tierOf(level);
  const offset = level - tier.first;
  if (offset > 1) return [];
  const fresh = KINDS_BY_TIER[tier.id].filter((k) => !excluded.includes(k));
  const per = Math.ceil(fresh.length / 2);
  return fresh.slice(offset * per, offset * per + per);
}

/** The kinds a level may use and their weights: this tier's and earlier tiers' only (DR3). */
export function kindWeightsFor(level: number): Partial<Record<DifferenceKind, number>> {
  const tier = tierOf(level).id;
  const t = (level - 1) / (LEVEL_COUNT - 1);
  const out: Partial<Record<DifferenceKind, number>> = {};
  for (const id of TIER_ORDER.slice(0, TIER_ORDER.indexOf(tier) + 1)) {
    for (const kind of KINDS_BY_TIER[id]) {
      const base =
        id === tier
          ? KIND_WEIGHT.newInTier
          : lerp(KIND_WEIGHT.earlier.from, KIND_WEIGHT.earlier.to, t);
      out[kind] = round(base * (KIND_WEIGHT.factor[kind] ?? 1), 3);
    }
  }
  return out;
}

/** The generation settings for a level of either mode (DR1, DR2). */
export function levelRamp(level: number, mode: Mode): LevelRamp {
  const tier = tierOf(level);
  return {
    level,
    mode,
    tier: tier.id,
    theme: themeOf(level),
    progress: round(rampValue({ from: 0, to: 1, curve: 1.1, perspective: 1.2 }, level, mode), 4),
    differences: Math.round(rampValue(RAMP.differences, level, mode)),
    objects: Math.round(rampValue(RAMP.objects, level, mode)),
    minDifferenceFraction: round(rampValue(RAMP.minDifferenceFraction, level, mode), 4),
    busyness: round(rampValue(RAMP.busyness, level, mode), 3),
    spacing: round(rampValue(RAMP.spacing, level, mode), 3),
    kindWeights: kindWeightsFor(level),
    parTimeSeconds:
      mode === 'perspective' ? PAR_TIME[tier.id] * PERSPECTIVE_PAR_FACTOR : PAR_TIME[tier.id],
  };
}
