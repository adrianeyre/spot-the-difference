import { describe, expect, it, vi } from 'vitest';
import { LEVEL_COUNT } from '../generator/constants';
import { stableStringify } from '../generator/hash';
import { regionForLevel } from './world';
import {
  ARCHETYPES,
  archetypesForTier,
  landmarkName,
  landmarkParams,
  type LandmarkParams,
} from './landmarks';

const levels = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);

/** The parameters that decide what a landmark looks like. */
function visual(p: LandmarkParams): string {
  return stableStringify({ ...p, level: undefined, name: undefined, detailSeed: undefined });
}

describe('landmark archetypes', () => {
  it('has about 25 archetypes with unique ids', () => {
    expect(ARCHETYPES.length).toBeGreaterThanOrEqual(22);
    expect(ARCHETYPES.length).toBeLessThanOrEqual(28);
    expect(new Set(ARCHETYPES.map((a) => a.id)).size).toBe(ARCHETYPES.length);
  });

  it('gives every region at least six archetypes', () => {
    for (const tier of ['easy', 'medium', 'hard', 'extreme'] as const) {
      expect(archetypesForTier(tier).length).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('landmark parameters', () => {
  it('are distinct for all 200 stops (JM2)', () => {
    const seen = new Set(levels.map((l) => visual(landmarkParams(l))));
    expect(seen.size).toBe(LEVEL_COUNT);
  });

  it('give all 200 stops distinct names', () => {
    const names = levels.map(landmarkName);
    expect(new Set(names).size).toBe(LEVEL_COUNT);
    for (const n of names) expect(n).toMatch(/^[A-Z][A-Za-z' ]+$/);
  });

  it("use an archetype suited to each stop's region (JM3)", () => {
    for (const level of levels) {
      const p = landmarkParams(level);
      const archetype = ARCHETYPES.find((a) => a.id === p.archetype)!;
      expect(archetype.tiers).toContain(regionForLevel(level).tier);
      expect(p.tier).toBe(regionForLevel(level).tier);
    }
  });

  it('never repeat an archetype at neighbouring stops', () => {
    for (let level = 2; level <= LEVEL_COUNT; level++) {
      expect(landmarkParams(level).archetype).not.toBe(landmarkParams(level - 1).archetype);
    }
  });

  it('use every archetype', () => {
    const used = new Set(levels.map((l) => landmarkParams(l).archetype));
    expect(used.size).toBe(ARCHETYPES.length);
  });

  it('are deterministic', async () => {
    const a = levels.map((l) => stableStringify(landmarkParams(l)));
    // A fresh copy of the module recomputes everything from the seeds.
    vi.resetModules();
    const fresh = await import('./landmarks');
    const b = levels.map((l) => stableStringify(fresh.landmarkParams(l)));
    expect(b).toEqual(a);
    expect(fresh.landmarkName(37)).toBe(landmarkName(37));
  });

  it('round every number so the output is byte-stable (ADR-0003)', () => {
    const json = stableStringify(levels.map(landmarkParams));
    for (const m of json.matchAll(/-?\d+\.(\d+)/g)) expect(m[1]!.length).toBeLessThanOrEqual(3);
  });

  it('rejects levels outside 1–200', () => {
    expect(() => landmarkParams(0)).toThrow(RangeError);
    expect(() => landmarkParams(201)).toThrow(RangeError);
  });

  it('match the snapshot (ADR-0003, ADR-0007)', () => {
    expect(levels.map(landmarkParams)).toMatchSnapshot();
  });
});
