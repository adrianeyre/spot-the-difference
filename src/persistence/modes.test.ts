import { describe, expect, it } from 'vitest';
import v1Save from './fixtures/save-v1.json';
import {
  emptySave,
  invalidateStale,
  migrate,
  SCHEMA_VERSION,
  STORAGE_KEY,
  type SaveData,
} from './schema';
import { MemoryStorage, SaveStore, type StorageLike } from './storage';
import { scoreLevel } from '../game/scoring';
import {
  completedCount,
  currentLevel,
  isModeUnlocked,
  isPlayable,
  levelState,
  modeProgress,
  PERSPECTIVE_UNLOCK_LEVEL,
  recordCompletion,
  totalScore,
  totalStars,
} from '../progress/progression';
import type { Mode } from '../generator/types';

/** The fixture's Classic results, typed as a save's. */
const v1Levels = () => structuredClone(v1Save.levels) as SaveData['levels'];
const fp = (level: number, mode: Mode = 'classic') => `fp-${mode}-${level}`;
const result = (elapsedSeconds: number, misses = 0) =>
  scoreLevel({ finds: 3, misses, elapsedSeconds, parTimeSeconds: 90, differences: 3 });
const saved = (storage: StorageLike) => JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');

describe('modes in the save (PRD 0002 PP1, PP2)', () => {
  it('bumps the schema version and keeps the same storage key', () => {
    expect(SCHEMA_VERSION).toBe(2);
    expect(STORAGE_KEY).toBe('spot-the-difference/save');
  });

  it('loads a save written before modes as Classic progress, losing nothing (PP2)', () => {
    const out = migrate(structuredClone(v1Save), 1);
    expect(out.schemaVersion).toBe(2);
    // Everything that was there is still there, unchanged.
    const { perspective, lastMode, flags } = out;
    for (const key of Object.keys(v1Save) as Array<keyof typeof v1Save>) {
      if (key === 'schemaVersion' || key === 'flags') continue;
      expect(out[key]).toEqual(v1Save[key]);
    }
    expect(flags).toMatchObject(v1Save.flags);
    expect(flags).toEqual({ howToPlaySeen: true, perspectiveHowToPlaySeen: false });
    // ...as Classic progress; Perspective mode starts fresh, and Continue still means Classic.
    expect(totalScore(out)).toBe(11_575);
    expect(completedCount(out)).toBe(11);
    expect(totalStars(out)).toBe(27);
    expect(currentLevel(out)).toBe(12);
    expect(perspective).toEqual({ highestUnlocked: 1, levels: {} });
    expect(lastMode).toBe('classic');
    expect(totalScore(out, 'perspective')).toBe(0);
    // Classic level 10 is complete in this save, so Perspective mode is unlocked.
    expect(isModeUnlocked(out, 'perspective')).toBe(true);
  });

  it('migrates a v1 save in storage on load and writes it back as v2, under the same key', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify(v1Save));
    const store = new SaveStore({
      storage,
      fingerprint: (l, m) => (m === 'classic' ? (v1Save.levels[l as 1]?.fingerprint ?? 'x') : 'x'),
      generatorVersion: 1,
    });
    const s = store.getSnapshot();
    expect(s.levels).toEqual(v1Save.levels);
    expect(s.badges).toEqual(v1Save.badges);
    expect(s.avatar).toEqual(v1Save.avatar);
    expect(s.hintsUsed).toBe(3);
    expect(saved(storage).schemaVersion).toBe(2);
    expect(saved(storage).perspective).toEqual({ highestUnlocked: 1, levels: {} });
  });

  it('keeps progress, best scores, stars and fingerprints per (mode, level) (PP1, M1)', () => {
    let s = { ...emptySave(1), highestUnlocked: 11, levels: v1Levels() };
    s = recordCompletion(s, 1, result(10), fp(1, 'perspective'), 10_000, 'perspective').save;
    s = recordCompletion(s, 2, result(80, 2), fp(2, 'perspective'), 80_000, 'perspective').save;
    expect(modeProgress(s, 'perspective').highestUnlocked).toBe(3);
    expect(s.perspective.levels[1]).toMatchObject({
      completed: true,
      fingerprint: 'fp-perspective-1',
    });
    // Classic level 1 is untouched by Perspective level 1.
    expect(s.levels[1]).toEqual(v1Save.levels[1]);
    expect(s.highestUnlocked).toBe(11);
    expect(totalScore(s, 'perspective')).toBe(
      s.perspective.levels[1]!.bestScore! + s.perspective.levels[2]!.bestScore!,
    );
    expect(totalScore(s)).toBe(11_575);
    expect(completedCount(s, 'perspective')).toBe(2);
    expect(totalStars(s, 'perspective')).toBe(
      (s.perspective.levels[1]!.stars ?? 0) + (s.perspective.levels[2]!.stars ?? 0),
    );
    expect(levelState(s, 1, 'perspective')).toBe('completed');
    expect(levelState(s, 3, 'perspective')).toBe('current');
    expect(levelState(s, 4, 'perspective')).toBe('locked');
    expect(isPlayable(s, 3, 'perspective')).toBe(true);
    expect(isPlayable(s, 4, 'perspective')).toBe(false);
  });

  it('records the last-played mode with each completion', () => {
    let s = { ...emptySave(1), highestUnlocked: 11, levels: v1Levels() };
    s = recordCompletion(s, 1, result(10), 'a', 1, 'perspective').save;
    expect(s.lastMode).toBe('perspective');
    s = recordCompletion(s, 11, result(10), 'b', 1).save;
    expect(s.lastMode).toBe('classic');
  });

  it('counts lifetime finds, misses and play time in both modes', () => {
    let s = emptySave(1);
    s = recordCompletion(s, 1, result(10, 1), 'a', 5_000).save;
    s = recordCompletion(s, 1, result(10, 2), 'b', 7_000, 'perspective').save;
    expect(s.stats).toMatchObject({ finds: 6, misses: 3, playTimeMs: 12_000, completions: 2 });
  });

  it('locks Perspective mode until Classic level 10 is completed (M3)', () => {
    expect(PERSPECTIVE_UNLOCK_LEVEL).toBe(10);
    let s = { ...emptySave(1), highestUnlocked: 10 };
    expect(isModeUnlocked(s, 'perspective')).toBe(false);
    expect(isPlayable(s, 1, 'perspective')).toBe(false);
    expect(levelState(s, 1, 'perspective')).toBe('locked');
    s = recordCompletion(s, 10, result(10), 'x', 1).save;
    expect(isModeUnlocked(s, 'perspective')).toBe(true);
    expect(isPlayable(s, 1, 'perspective')).toBe(true);
    expect(levelState(s, 1, 'perspective')).toBe('current');
  });

  it('invalidates stale best scores per mode, so a Perspective change only drops Perspective results', () => {
    let s = { ...emptySave(1), highestUnlocked: 11, levels: v1Levels() };
    s = recordCompletion(s, 1, result(10), 'old', 1, 'perspective').save;
    const current = (level: number, mode: Mode) =>
      mode === 'classic' ? v1Save.levels[level as 1]!.fingerprint : 'new';
    const { save, dropped, droppedPerspective } = invalidateStale(s, current, 2);
    expect(dropped).toEqual([]);
    expect(droppedPerspective).toEqual([1]);
    expect(save.perspective.levels[1]).toMatchObject({ completed: true, bestScore: null });
    expect(save.levels).toEqual(v1Save.levels);
  });

  it('resets both modes (PX7)', () => {
    const storage = new MemoryStorage();
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    store.update(
      (d) =>
        recordCompletion(
          { ...d, highestUnlocked: 11, levels: v1Levels() },
          1,
          result(5),
          'a',
          1,
          'perspective',
        ).save,
    );
    store.update((d) => ({ ...d, flags: { ...d.flags, perspectiveHowToPlaySeen: true } }));
    store.reset();
    expect(store.getSnapshot()).toEqual(emptySave(1));
    expect(store.getSnapshot().perspective).toEqual({ highestUnlocked: 1, levels: {} });
    expect(saved(storage).perspective).toEqual({ highestUnlocked: 1, levels: {} });
  });

  it('revalidates a single Perspective level on demand', () => {
    const storage = new MemoryStorage();
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    store.update((d) => recordCompletion(d, 3, result(5), 'stale', 1, 'perspective').save);
    store.revalidateLevel(3, 'perspective', fp(3, 'perspective'));
    expect(store.getSnapshot().perspective.levels[3]).toMatchObject({
      completed: true,
      bestScore: null,
    });
  });

  it('still plays in memory when localStorage is unavailable (P6)', () => {
    const store = new SaveStore({ storage: null, fingerprint: fp, generatorVersion: 1 });
    expect(store.storageUnavailable).toBe(true);
    store.update((d) => recordCompletion(d, 1, result(5), 'a', 1, 'perspective').save);
    expect(store.getSnapshot().perspective.highestUnlocked).toBe(2);
    expect(store.getSnapshot().lastMode).toBe('perspective');
  });

  it('remembers whether the Perspective How to play has been seen', () => {
    const storage = new MemoryStorage();
    const a = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    expect(a.getSnapshot().flags.perspectiveHowToPlaySeen).toBe(false);
    a.update((d) => ({ ...d, flags: { ...d.flags, perspectiveHowToPlaySeen: true } }));
    const b = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    expect(b.getSnapshot().flags).toEqual({ howToPlaySeen: false, perspectiveHowToPlaySeen: true });
  });
});
