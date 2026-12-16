/**
 * People in scenes are modelled procedurally by the renderer (render/blender/people.py) from
 * these parameters: realistic proportions, clothing and materials, with stylised faces so they
 * never look uncanny (PRD 0003 AD2).
 */
import { round } from '../src/generator/hash.ts';
import type { Rng } from '../src/generator/prng.ts';
import { FINS, HAIR, LEGWEAR, NEOPRENE, SHOES, SKIN, TANKS } from './catalogue/shared.ts';
import type { PersonParams } from './types.ts';

const STYLES: PersonParams['hairStyle'][] = ['short', 'long', 'bun', 'bald', 'curly'];

export function personParams(
  rng: Rng,
  height: number,
  child: boolean,
  diver = false,
): PersonParams {
  const style = rng.pick(child ? STYLES.filter((s) => s !== 'bald') : STYLES);
  const p: PersonParams = {
    height: round(height, 3),
    build: round(rng.range(child ? 0.2 : 0.1, child ? 0.5 : 0.9), 2),
    skin: rng.pick(SKIN),
    hair: style === 'bald' ? rng.pick(SKIN) : rng.pick(HAIR),
    hairStyle: style,
    pose: rng.chance(0.45) ? 'walk' : 'stand',
    bottom: rng.pick(LEGWEAR),
    shoes: rng.pick(SHOES),
    skirt: !child && rng.chance(0.25),
  };
  if (!diver) return p;
  // A diver stands on the seabed in a wetsuit and fins (drawn after the rest, so everyone
  // else's look is unchanged).
  return {
    ...p,
    pose: 'stand',
    skirt: false,
    bottom: rng.pick(NEOPRENE),
    shoes: rng.pick(FINS),
    wetsuit: { tank: rng.pick(TANKS) },
  };
}
