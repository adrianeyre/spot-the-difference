import { describe, expect, it } from 'vitest';
import { generateLevel } from './level';
import { GENERATOR_VERSION, TIERS } from './constants';
import type { Level, SceneObject } from './types';

/**
 * Snapshot of the generated scene data for every Perspective level (N5, ADR-0003, PRD 0002).
 * Classic levels are in snapshots.test.ts, which this work must not change. If a change to
 * Perspective output is intended: bump GENERATOR_VERSION and run `pnpm test -- -u`.
 */
const obj = (o: SceneObject) =>
  `${o.id}|${o.kind}|${o.x},${o.y}|${o.size}|${o.rotation}|${o.color}|${o.accent}|${o.detail}|v${o.variant}|${o.flip ? 1 : 0}`;
const rect = (r: { x: number; y: number; w: number; h: number }) => `${r.x},${r.y},${r.w},${r.h}`;

function compact(l: Level): string {
  const v = l.view!;
  return [
    `v${l.generatorVersion} ${l.mode} #${l.level} ${l.tier} ${l.theme} par=${l.parTimeSeconds} fp=${l.fingerprint}`,
    `backdrop=${l.original.backdrop} view yaw=${v.yaw} slide=${v.slide} height=${v.height} zoom=${v.zoom}`,
    'original:',
    ...l.original.objects.map(obj),
    'altered:',
    ...l.altered.objects.map(obj),
    'differences:',
    ...l.differences.map(
      (d) =>
        `${d.id}|${d.type}|obj ${d.objectId}|b ${rect(d.bounds)}|h ${rect(d.hitArea)}|altered b ${rect(d.altered!.bounds)}|h ${rect(d.altered!.hitArea)}`,
    ),
  ].join('\n');
}

describe(`generated Perspective level snapshots (GENERATOR_VERSION ${GENERATOR_VERSION})`, () => {
  for (const tier of TIERS) {
    describe(tier.name, () => {
      for (let level = tier.first; level <= tier.last; level++) {
        it(`level ${level}`, () => {
          expect(compact(generateLevel('perspective', level))).toMatchSnapshot();
        });
      }
    });
  }
});
