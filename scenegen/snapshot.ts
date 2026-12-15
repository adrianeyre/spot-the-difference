/**
 * The scene snapshot (PRD 0003 N5): every level's composition attempt and the fingerprint of its
 * scene description, kept in scenegen/snapshot.json. The snapshot test fails whenever any of the
 * 400 levels changes, so a change to the generator's output must come with a bump of
 * SCENE_GENERATOR_VERSION (ADR-0003). A level the render pipeline recomposed (its render failed
 * validation) is recorded here and in attempts.json with its new attempt.
 */
import { SCENE_GENERATOR_VERSION } from './constants.ts';
import { generateScene } from './generate.ts';
import { allLevelIds, parseLevelId } from './ids.ts';

export interface SceneSnapshot {
  generatorVersion: number;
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
  return { generatorVersion: SCENE_GENERATOR_VERSION, levels };
}
