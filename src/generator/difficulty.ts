import { LEVEL_COUNT, RAMP, THEME_ORDER, TIERS, TYPE_SCHEDULE } from './constants';
import {
  DIFFERENCE_TYPES,
  type DifferenceType,
  type LevelParams,
  type ThemeId,
  type TierId,
} from './types';
import { round } from './hash';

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

export function levelParams(level: number): LevelParams {
  const tier = tierOf(level);
  const t = progressOf(level);
  const typeWeights = {} as Record<DifferenceType, number>;
  for (const type of DIFFERENCE_TYPES) {
    const s = TYPE_SCHEDULE[type];
    if (t < s.introducedAt) {
      typeWeights[type] = 0;
    } else {
      const local = s.introducedAt >= 1 ? 1 : (t - s.introducedAt) / (1 - s.introducedAt);
      typeWeights[type] = round(lerp(s.startWeight, s.endWeight, local), 3);
    }
  }
  return {
    level,
    tier: tier.id,
    theme: themeOf(level),
    differences: Math.round(lerp(RAMP.differences.from, RAMP.differences.to, t)),
    objects: Math.round(lerp(RAMP.objects.from, RAMP.objects.to, t)),
    minDifferenceFraction: round(
      lerp(RAMP.minDifferenceFraction.from, RAMP.minDifferenceFraction.to, t),
      4,
    ),
    zoom: round(lerp(RAMP.zoom.from, RAMP.zoom.to, t), 4),
    typeWeights,
    parTimeSeconds: tier.parTimeSeconds,
  };
}
