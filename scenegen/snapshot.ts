/**
 * The scene snapshot (PRD 0003 N5): every level's composition attempt and the fingerprint of its
 * scene description, and hashes of the asset set and render settings, kept in
 * scenegen/snapshot.json. The snapshot test fails whenever any of the 400 levels, the asset set
 * or the render settings changes, so such a change must come with a bump of GENERATOR_VERSION
 * (ADR-0003, as amended by ADR-0015). A level the render pipeline recomposed (its render failed
 * validation) is recorded here and in attempts.json with its new attempt.
 */
import { GENERATOR_VERSION } from './constants.ts';
import { generateScene } from './generate.ts';
import { allLevelIds, parseLevelId } from './ids.ts';
import { assetSetHash, renderSettingsHash } from './inputs.ts';

export interface SceneSnapshot {
  generatorVersion: number;
  /** Hash of the asset set (scenegen/inputs.ts). */
  assets: string;
  /** Hash of the render settings (scenegen/inputs.ts). */
  render: string;
  /** id → "attempt:fingerprint". */
  levels: Record<string, string>;
}

export const snapshotEntry = (attempt: number, fingerprint: string) => `${attempt}:${fingerprint}`;

export function buildSnapshot(): SceneSnapshot {
  const levels: Record<string, string> = {};
  for (const id of allLevelIds()) {
    const { mode, level } = parseLevelId(id);
    const scene = generateScene(mode, level);
    levels[id] = snapshotEntry(scene.attempt, scene.fingerprint);
  }
  return {
    generatorVersion: GENERATOR_VERSION,
    assets: assetSetHash(),
    render: renderSettingsHash(),
    levels,
  };
}
