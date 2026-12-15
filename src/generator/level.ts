import { GENERATOR_VERSION } from './constants';
import { applyDifferences } from './differences';
import { levelParams, viewShiftFor } from './difficulty';
import { MIN_VISIBLE } from './differences';
import { frameView, type View } from './view';
import { VIEW_WIDTH } from './constants';
import { hashString, stableStringify } from './hash';
import { createRng } from './prng';
import { generateScene } from './scene';
import type { Level, LevelParams, Mode } from './types';

const cache = new Map<string, Level>();

/**
 * Deterministically generates a level from its mode and number (PRD L3, ADR-0003). The mode may
 * be left out for a Classic level: `generateLevel(12)` is `generateLevel('classic', 12)`.
 */
export function generateLevel(level: number): Level;
export function generateLevel(mode: Mode, level: number): Level;
export function generateLevel(a: number | Mode, b?: unknown): Level {
  // A number first is a Classic level (also when passed straight to Array.map).
  const mode: Mode = typeof a === 'number' ? 'classic' : a;
  const level = typeof a === 'number' ? a : (b as number);
  const key = `${mode}/${level}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const params = levelParams(level, mode);
  const content = compose(level, params);
  const result: Level = {
    mode,
    level,
    tier: params.tier,
    theme: params.theme,
    parTimeSeconds: params.parTimeSeconds,
    ...content,
    generatorVersion: GENERATOR_VERSION,
    fingerprint: hashString(stableStringify(content)),
  };
  cache.set(key, result);
  return result;
}

/**
 * The seed of a level's composition attempt. Classic seeds are unchanged; Perspective levels have
 * their own namespace, so Perspective level N is a different scene from Classic level N (V5).
 */
export function levelSeed(mode: Mode, level: number, attempt = 0): string {
  const base =
    mode === 'classic'
      ? `spot-the-difference/level/${level}`
      : `spot-the-difference/perspective/level/${level}`;
  return base + (attempt ? `/${attempt}` : '');
}

/**
 * Builds the scene, the Altered image's view (Perspective mode) and the differences. A crowded
 * composition occasionally has no room for every difference (or, in Perspective mode, for every
 * difference to be clear in both views, V6, V7); then the level is recomposed from the next seed
 * in a fixed sequence, so the result is still fully deterministic. A Perspective composition that
 * plainly lacks room is skipped before its differences are tried, which keeps generation fast.
 */
function compose(level: number, params: LevelParams) {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_COMPOSE_ATTEMPTS; attempt++) {
    const rng = createRng(levelSeed(params.mode, level, attempt));
    const { scene, layout } = generateScene(params, rng.fork('scene'));
    let view: View | undefined;
    if (params.mode === 'perspective') {
      const framed = frameView(
        scene,
        viewShiftFor(level, rng.fork('view')),
        params.minDifferenceFraction * VIEW_WIDTH,
        MIN_VISIBLE,
      );
      // Too little room for the differences in both views: don't spend time trying (PB6).
      if (framed.capacity < params.differences - MAX_CAPACITY_SHORTFALL) continue;
      view = framed.view;
    }
    try {
      const { altered, differences } = applyDifferences(
        scene,
        layout,
        params,
        rng.fork('differences'),
        view,
      );
      return view
        ? { original: scene, altered, differences, view }
        : { original: scene, altered, differences };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error(`${params.mode} level ${level}: no composition fits`);
}

/** Classic levels need at most a few; crowded Perspective levels occasionally a few dozen. */
const MAX_COMPOSE_ATTEMPTS = 400;
/**
 * A Perspective composition whose framed view has room for this many fewer differences than it
 * needs is skipped at once: added objects rarely make up more than one (measured).
 */
const MAX_CAPACITY_SHORTFALL = 1;

/** The fingerprint of a level's current content (used to validate saved best scores). */
export function levelFingerprint(level: number, mode: Mode = 'classic'): string {
  return generateLevel(mode, level).fingerprint;
}
