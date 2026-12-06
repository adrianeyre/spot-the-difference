import { describe, expect, it } from 'vitest';
import { generateLevel } from './level';
import { GENERATOR_VERSION, TIERS } from './constants';
import type { Level, SceneObject } from './types';

/**
 * Snapshot of the generated scene data for every level (N5, ADR-0003). Any change to level
 * output fails CI. If the change is intended: bump GENERATOR_VERSION and run
 * `pnpm test -- -u` to update the snapshots.
 */
const obj = (o: SceneObject) =>
  `${o.id}|${o.kind}|${o.x},${o.y}|${o.size}|${o.rotation}|${o.color}|${o.accent}|${o.detail}|v${o.variant}|${o.flip ? 1 : 0}`;

function compact(l: Level): string {
  return [
    `v${l.generatorVersion} #${l.level} ${l.tier} ${l.theme} par=${l.parTimeSeconds} fp=${l.fingerprint}`,
    `backdrop=${l.original.backdrop}`,
    'original:',
    ...l.original.objects.map(obj),
    'altered:',
    ...l.altered.objects.map(obj),
    'differences:',
    ...l.differences.map(
      (d) =>
        `${d.id}|${d.type}|obj ${d.objectId}|b ${d.bounds.x},${d.bounds.y},${d.bounds.w},${d.bounds.h}|h ${d.hitArea.x},${d.hitArea.y},${d.hitArea.w},${d.hitArea.h}`,
    ),
  ].join('\n');
}

describe(`generated level snapshots (GENERATOR_VERSION ${GENERATOR_VERSION})`, () => {
  for (const tier of TIERS) {
    describe(tier.name, () => {
      for (let level = tier.first; level <= tier.last; level++) {
        it(`level ${level}`, () => {
          expect(compact(generateLevel(level))).toMatchSnapshot();
        });
      }
    });
  }
});
