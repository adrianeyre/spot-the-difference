import { GENERATOR_VERSION } from './constants';
import { applyDifferences } from './differences';
import { levelParams } from './difficulty';
import { hashString, stableStringify } from './hash';
import { createRng } from './prng';
import { generateScene } from './scene';
import type { Level, LevelParams } from './types';

const cache = new Map<number, Level>();

/** Deterministically generates a level from its number (PRD L3, ADR-0003). */
export function generateLevel(level: number): Level {
  const hit = cache.get(level);
  if (hit) return hit;
  const params = levelParams(level);
  const content = compose(level, params);
  const result: Level = {
    level,
    tier: params.tier,
    theme: params.theme,
    parTimeSeconds: params.parTimeSeconds,
    ...content,
    generatorVersion: GENERATOR_VERSION,
    fingerprint: hashString(stableStringify(content)),
  };
  cache.set(level, result);
  return result;
}

/**
 * Builds the scene and its differences. A crowded composition occasionally has no room for every
 * difference; then the level is recomposed from the next seed in a fixed sequence, so the result
 * is still fully deterministic.
 */
function compose(level: number, params: LevelParams) {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_COMPOSE_ATTEMPTS; attempt++) {
    const seed = `spot-the-difference/level/${level}` + (attempt ? `/${attempt}` : '');
    const rng = createRng(seed);
    const { scene, layout } = generateScene(params, rng.fork('scene'));
    try {
      const { altered, differences } = applyDifferences(
        scene,
        layout,
        params,
        rng.fork('differences'),
      );
      return { original: scene, altered, differences };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

const MAX_COMPOSE_ATTEMPTS = 40;

/** The fingerprint of a level's current content (used to validate saved best scores). */
export function levelFingerprint(level: number): string {
  return generateLevel(level).fingerprint;
}
