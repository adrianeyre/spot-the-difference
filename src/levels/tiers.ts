import { LEVEL_COUNT, TIERS } from './constants';
import type { TierId } from './types';

export function tierOf(level: number) {
  const tier = TIERS.find((t) => level >= t.first && level <= t.last);
  if (!tier || !Number.isInteger(level)) {
    throw new RangeError(`Level must be an integer 1–${LEVEL_COUNT}, got ${level}`);
  }
  return tier;
}

export function tierName(id: TierId): string {
  return TIERS.find((t) => t.id === id)?.name ?? id;
}
