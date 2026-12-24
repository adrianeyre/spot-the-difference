import { levelRamp } from '../../scenegen/ramp';
import { createRng, type Rng } from '../../src/levels/prng';
import type { Difference, Mode, Rect } from '../../src/levels/types';

/**
 * Where each level of the e2e fixture store (renders.ts) has its differences: as many as the
 * real level, at made-up places a test can work out (helpers.ts) without reading the store. The
 * pictures don't show them; the tests check play, not the art.
 */

/** Each difference has a cell of a 4 × 3 grid to itself, so hit areas never overlap. */
const CELL = 200;
const CELLS = Array.from({ length: 12 }, (_, i) => ({
  x: (i % 4) * CELL,
  y: Math.floor(i / 4) * CELL,
}));
const MARGIN = 16;

function place(rng: Rng, cell: { x: number; y: number }): { bounds: Rect; hitArea: Rect } {
  const size = rng.int(50, 100);
  const slack = CELL - size - 2 * MARGIN;
  const x = cell.x + MARGIN + rng.int(0, slack);
  const y = cell.y + MARGIN + rng.int(0, slack);
  return {
    bounds: { x, y, w: size, h: size },
    hitArea: { x: x - MARGIN, y: y - MARGIN, w: size + 2 * MARGIN, h: size + 2 * MARGIN },
  };
}

/** A Perspective level's differences stand elsewhere in the Altered image (PRD 0002 PB1). */
export function fixtureDifferences(mode: Mode, level: number): Difference[] {
  const rng = createRng(`e2e/${mode}/${level}`);
  const count = levelRamp(level, mode).differences;
  const original = rng.shuffle(CELLS).slice(0, count);
  const altered = rng.shuffle(CELLS).slice(0, count);
  return original.map((cell, id) => ({
    id,
    ...place(rng, cell),
    ...(mode === 'perspective' ? { altered: place(rng, altered[id]!) } : {}),
  }));
}
