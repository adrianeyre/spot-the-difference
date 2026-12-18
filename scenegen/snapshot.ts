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

/** The snapshot of every level, or of only the levels given. */
export function buildSnapshot(ids: readonly string[] = allLevelIds()): SceneSnapshot {
  const levels: Record<string, string> = {};
  for (const id of ids) {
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

/**
 * What stops `current` being accepted against the recorded snapshot (ADR-0003): a generator
 * version the snapshot wasn't written for (rewrite it), or, at the same version, any level whose
 * scene changed, or a changed asset set or render settings (bump the version). Only the levels
 * `current` holds are compared.
 */
export function snapshotProblems(current: SceneSnapshot, recorded: SceneSnapshot): string[] {
  if (current.generatorVersion !== recorded.generatorVersion) {
    return [
      `GENERATOR_VERSION is ${current.generatorVersion} but the snapshot is for ` +
        `${recorded.generatorVersion}: run pnpm scenegen:snapshot and commit it.`,
    ];
  }
  const problems = Object.keys(current.levels)
    .filter((id) => current.levels[id] !== recorded.levels[id])
    .map((id) => `${id}: scene changed without a GENERATOR_VERSION bump`);
  if (current.assets !== recorded.assets) {
    problems.push('the asset set changed without a GENERATOR_VERSION bump');
  }
  if (current.render !== recorded.render) {
    problems.push('the render settings changed without a GENERATOR_VERSION bump');
  }
  return problems;
}
