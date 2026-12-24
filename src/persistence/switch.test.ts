/**
 * Keeping progress through the switch from SVG to rendered levels (issue #36; PRD 0003 RO2;
 * ADR-0003, amended by ADR-0015), with a real save shape: a schema v2 save written by the SVG
 * levels (fixtures/save-v2.json, real SVG fingerprints, progress in both modes), loaded against
 * the real rendered levels' fingerprints (the scene snapshot's, which the render store's index
 * carries).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import v1Save from './fixtures/save-v1.json';
import v2Save from './fixtures/save-v2.json';
import sceneSnapshot from '../../scenegen/snapshot.json';
import {
  checkGeneratorVersion,
  keepThroughSwitch,
  migrate,
  SCHEMA_VERSION,
  STORAGE_KEY,
  type SaveData,
} from './schema';
import { MemoryStorage, SaveStore, type Fingerprint, type StorageLike } from './storage';
import {
  completedCount,
  currentLevel,
  recordCompletion,
  totalScore,
  totalStars,
} from '../progress/progression';
import { scoreLevel } from '../game/scoring';
import { GENERATOR_VERSION as SVG_GENERATOR_VERSION } from '../generator/constants';
import { levelFingerprint } from '../generator/level';
import { crossesSwitch, GENERATOR_VERSION, LAST_SVG_GENERATOR_VERSION } from '../realistic/version';
import type { Mode } from '../generator/types';

const id = (mode: Mode, level: number) => `${mode}-${String(level).padStart(3, '0')}`;

/** The rendered levels' fingerprints: each level's scene description's. */
const sceneFingerprint: Fingerprint = (level, mode) =>
  (sceneSnapshot.levels as Record<string, string>)[id(mode, level)]?.split(':')[1];

/** The fixture as it loads: a schema v2 save from the SVG levels. */
const before = (): SaveData => migrate(structuredClone(v2Save), SVG_GENERATOR_VERSION);

function storageWith(save: unknown): MemoryStorage {
  const storage = new MemoryStorage();
  storage.setItem(STORAGE_KEY, JSON.stringify(save));
  return storage;
}

const saved = (storage: StorageLike): SaveData => JSON.parse(storage.getItem(STORAGE_KEY)!);

/** `o` without the given fields. */
const omit = <T extends object>(o: T, ...keys: string[]) =>
  Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

/** A save's records with the fingerprints left out: what the player sees. */
function results(save: SaveData) {
  const strip = (levels: SaveData['levels']) =>
    Object.fromEntries(Object.entries(levels).map(([k, r]) => [k, omit(r, 'fingerprint')]));
  return {
    classic: { highestUnlocked: save.highestUnlocked, levels: strip(save.levels) },
    perspective: {
      highestUnlocked: save.perspective.highestUnlocked,
      levels: strip(save.perspective.levels),
    },
  };
}

/** Everything in a save apart from its levels' fingerprints and its generator version. */
function progress(save: SaveData) {
  return { ...results(save), ...omit(save, 'levels', 'perspective', 'generatorVersion') };
}

describe('the fixture is a real save from before the switch', () => {
  it('is schema v2, checked against the SVG levels, with progress in both modes', () => {
    expect(v2Save.schemaVersion).toBe(SCHEMA_VERSION);
    expect(v2Save.generatorVersion).toBe(LAST_SVG_GENERATOR_VERSION);
    const s = before();
    expect(completedCount(s, 'classic')).toBe(11);
    expect(completedCount(s, 'perspective')).toBe(4);
    expect(Object.keys(s.badges)).toHaveLength(4);
    // Its fingerprints are the SVG levels' own, which no rendered level shares.
    for (const mode of ['classic', 'perspective'] as const) {
      const levels = mode === 'classic' ? s.levels : s.perspective.levels;
      for (const [k, r] of Object.entries(levels)) {
        if (r.fingerprint === null) continue;
        expect(r.fingerprint).toBe(levelFingerprint(Number(k), mode));
        expect(r.fingerprint).not.toBe(sceneFingerprint(Number(k), mode));
      }
    }
  });

  it('crosses the switch only between the SVG levels’ version and a rendered one', () => {
    expect(crossesSwitch(LAST_SVG_GENERATOR_VERSION, GENERATOR_VERSION)).toBe(true);
    expect(crossesSwitch(GENERATOR_VERSION, LAST_SVG_GENERATOR_VERSION)).toBe(true);
    expect(crossesSwitch(LAST_SVG_GENERATOR_VERSION, LAST_SVG_GENERATOR_VERSION)).toBe(false);
    expect(crossesSwitch(GENERATOR_VERSION, GENERATOR_VERSION + 1)).toBe(false);
  });
});

describe('loading a save from before the switch (PRD 0003 RO2)', () => {
  it('keeps every unlock, completion, best score, star and badge, in both modes', () => {
    const storage = storageWith(v2Save);
    const store = new SaveStore({
      storage,
      fingerprint: sceneFingerprint,
      generatorVersion: GENERATOR_VERSION,
    });
    const s = store.getSnapshot();
    const was = before();
    expect(progress(s)).toEqual(progress(was));
    for (const mode of ['classic', 'perspective'] as const) {
      expect(totalScore(s, mode)).toBe(totalScore(was, mode));
      expect(totalStars(s, mode)).toBe(totalStars(was, mode));
      expect(completedCount(s, mode)).toBe(completedCount(was, mode));
      expect(currentLevel(s, mode)).toBe(currentLevel(was, mode));
    }
    expect(totalScore(s, 'classic')).toBe(11_575);
    expect(totalScore(s, 'perspective')).toBe(2_905);
    expect(s.badges).toEqual(v2Save.badges);
    // ...and is written back, checked against the rendered levels.
    expect(s.generatorVersion).toBe(GENERATOR_VERSION);
    expect(saved(storage)).toEqual(s);
  });

  it('keeps a save from before modes (schema v1) too, as Classic progress', () => {
    const storage = storageWith(v1Save);
    const s = new SaveStore({
      storage,
      fingerprint: sceneFingerprint,
      generatorVersion: GENERATOR_VERSION,
    }).getSnapshot();
    const was = migrate(structuredClone(v1Save), SVG_GENERATOR_VERSION);
    expect(totalScore(was, 'classic')).toBeGreaterThan(0);
    expect(progress(s)).toEqual(progress(was));
    expect(s.generatorVersion).toBe(GENERATOR_VERSION);
  });

  it('keeps everything if the switch is rolled back to the SVG levels, and made again', () => {
    const storage = storageWith(v2Save);
    const load = (fingerprint: Fingerprint, generatorVersion: number) =>
      new SaveStore({ storage, fingerprint, generatorVersion }).getSnapshot();
    load(sceneFingerprint, GENERATOR_VERSION);
    // Back on the SVG levels: the save is just as it was before the switch.
    expect(load(levelFingerprint, SVG_GENERATOR_VERSION)).toEqual(before());
    const again = load(sceneFingerprint, GENERATOR_VERSION);
    expect(progress(again)).toEqual(progress(before()));
    expect(again.levels[1]!.fingerprint).toBe(sceneFingerprint(1, 'classic'));
  });

  it('rebinds each kept result to its rendered level’s fingerprint', () => {
    const s = keepThroughSwitch(before(), sceneFingerprint, GENERATOR_VERSION);
    expect(s.levels[1]!.fingerprint).toBe(sceneFingerprint(1, 'classic'));
    expect(s.levels[11]!.fingerprint).toBe(sceneFingerprint(11, 'classic'));
    expect(s.perspective.levels[4]!.fingerprint).toBe(sceneFingerprint(4, 'perspective'));
    // A result dropped before the switch stays dropped; the level stays complete.
    expect(s.perspective.levels[3]).toEqual({
      completed: true,
      bestScore: null,
      stars: null,
      fingerprint: null,
      fewestMisses: null,
      fastestSeconds: null,
    });
  });

  it('is what the generator version check does across the switch, and only there', () => {
    expect(checkGeneratorVersion(before(), sceneFingerprint, GENERATOR_VERSION)).toEqual(
      keepThroughSwitch(before(), sceneFingerprint, GENERATOR_VERSION),
    );
    // A build still on the SVG levels checks fingerprints as before: here nothing changed.
    const svg = new SaveStore({
      storage: storageWith(v2Save),
      fingerprint: levelFingerprint,
      generatorVersion: SVG_GENERATOR_VERSION,
    });
    expect(svg.getSnapshot()).toEqual(before());
  });

  it('leaves a level the render store doesn’t hold yet as it was', () => {
    const partial: Fingerprint = (level, mode) =>
      level === 2 ? undefined : sceneFingerprint(level, mode);
    const s = keepThroughSwitch(before(), partial, GENERATOR_VERSION);
    expect(s.levels[2]).toEqual(before().levels[2]);
    expect(s.perspective.levels[2]).toEqual(before().perspective.levels[2]);
    expect(s.levels[1]!.fingerprint).toBe(sceneFingerprint(1, 'classic'));
  });

  it('waits for the rendered levels’ fingerprints, keeping the save as it was until then', async () => {
    const storage = storageWith(v2Save);
    let resolve!: (fp: Fingerprint) => void;
    const store = new SaveStore({
      storage,
      loadFingerprint: () => new Promise((r) => (resolve = r)),
      generatorVersion: GENERATOR_VERSION,
    });
    expect(store.getSnapshot()).toEqual(before());
    // Not rewritten, so nothing is lost if the page closes now.
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toEqual(v2Save);
    // Opening a rendered level meanwhile doesn't drop its SVG best score.
    store.revalidateLevel(1, 'classic', sceneFingerprint(1, 'classic')!);
    store.revalidateLevel(1, 'perspective', sceneFingerprint(1, 'perspective')!);
    expect(store.getSnapshot()).toEqual(before());
    resolve(sceneFingerprint);
    await store.ready;
    expect(progress(store.getSnapshot())).toEqual(progress(before()));
    expect(store.getSnapshot().generatorVersion).toBe(GENERATOR_VERSION);
    expect(saved(storage).levels[1]!.fingerprint).toBe(sceneFingerprint(1, 'classic'));
  });

  it('keeps the save untouched when the fingerprints can’t be loaded, and checks it next time', async () => {
    const storage = storageWith(v2Save);
    const offline = new SaveStore({
      storage,
      loadFingerprint: () => Promise.reject(new Error('offline')),
      generatorVersion: GENERATOR_VERSION,
    });
    await offline.ready;
    offline.revalidateLevel(5, 'classic', sceneFingerprint(5, 'classic')!);
    expect(offline.getSnapshot()).toEqual(before());
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toEqual(v2Save);
    const online = new SaveStore({
      storage,
      loadFingerprint: async () => sceneFingerprint,
      generatorVersion: GENERATOR_VERSION,
    });
    await online.ready;
    expect(progress(online.getSnapshot())).toEqual(progress(before()));
    expect(saved(storage).generatorVersion).toBe(GENERATOR_VERSION);
  });
});

describe('a later change to a level’s scene, after the switch (ADR-0003)', () => {
  /** The fixture once it has loaded across the switch. */
  const afterSwitch = () => keepThroughSwitch(before(), sceneFingerprint, GENERATOR_VERSION);
  /** The next generator version, which changed Classic level 5's and Perspective level 2's scenes. */
  const changed: Fingerprint = (level, mode) =>
    (mode === 'classic' && level === 5) || (mode === 'perspective' && level === 2)
      ? 'changed-scene'
      : sceneFingerprint(level, mode);

  it('drops only those levels’ best scores and stars; they stay complete and unlocked', () => {
    const storage = storageWith(afterSwitch());
    const store = new SaveStore({
      storage,
      fingerprint: changed,
      generatorVersion: GENERATOR_VERSION + 1,
    });
    const s = store.getSnapshot();
    const was = afterSwitch();
    for (const [mode, level] of [
      ['classic', 5],
      ['perspective', 2],
    ] as const) {
      const r = mode === 'classic' ? s.levels[level]! : s.perspective.levels[level]!;
      expect(r).toMatchObject({ completed: true, bestScore: null, stars: null, fingerprint: null });
    }
    expect(s.highestUnlocked).toBe(was.highestUnlocked);
    expect(s.perspective.highestUnlocked).toBe(was.perspective.highestUnlocked);
    expect(currentLevel(s, 'classic')).toBe(12);
    expect(currentLevel(s, 'perspective')).toBe(5);
    // Every other level keeps its results, and badges are never revoked (BG6).
    expect(totalScore(s, 'classic')).toBe(11_575 - was.levels[5]!.bestScore!);
    expect(totalScore(s, 'perspective')).toBe(2_905 - was.perspective.levels[2]!.bestScore!);
    expect(s.levels[4]).toEqual(was.levels[4]);
    expect(s.perspective.levels[1]).toEqual(was.perspective.levels[1]);
    expect(s.badges).toEqual(v2Save.badges);
    expect(saved(storage)).toEqual(s);
  });

  it('drops a changed level’s best score when it is opened, too', () => {
    const store = new SaveStore({
      storage: storageWith(afterSwitch()),
      fingerprint: sceneFingerprint,
      generatorVersion: GENERATOR_VERSION,
    });
    store.revalidateLevel(4, 'perspective', 'changed-scene');
    const r = store.getSnapshot().perspective.levels[4]!;
    expect(r).toMatchObject({ completed: true, bestScore: null, stars: null });
    store.revalidateLevel(1, 'classic', sceneFingerprint(1, 'classic')!);
    expect(store.getSnapshot().levels[1]).toEqual(afterSwitch().levels[1]);
  });

  it('drops it when it is opened after the check on load failed, before a replay can keep it', async () => {
    let online = false;
    const store = new SaveStore({
      storage: storageWith(afterSwitch()),
      loadFingerprint: () =>
        online ? Promise.resolve(changed) : Promise.reject(new Error('offline')),
      generatorVersion: GENERATOR_VERSION + 1,
    });
    await store.ready;
    expect(store.getSnapshot()).toEqual(afterSwitch());
    // Back online, the player opens the changed level: the whole save is checked now.
    online = true;
    store.revalidateLevel(5, 'classic', 'changed-scene');
    await store.ready;
    expect(store.getSnapshot().generatorVersion).toBe(GENERATOR_VERSION + 1);
    expect(store.getSnapshot().levels[5]).toMatchObject({ completed: true, bestScore: null });
    expect(store.getSnapshot().perspective.levels[2]).toMatchObject({ bestScore: null });
    expect(store.getSnapshot().levels[4]).toEqual(afterSwitch().levels[4]);
    // A poor replay is then the best score, not the one earned on the old scene.
    const poor = scoreLevel({
      finds: 3,
      misses: 5,
      elapsedSeconds: 600,
      parTimeSeconds: 60,
      differences: 3,
    });
    expect(poor.score).toBeLessThan(afterSwitch().levels[5]!.bestScore!);
    const { save } = recordCompletion(store.getSnapshot(), 5, poor, 'changed-scene', 600_000);
    expect(save.levels[5]!.bestScore).toBe(poor.score);
  });

  it('never applies the switch twice: a save already switched is checked by fingerprint', () => {
    expect(crossesSwitch(afterSwitch().generatorVersion, GENERATOR_VERSION + 1)).toBe(false);
  });
});

describe('the save store in a build with realistic levels on', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('checks saves against the rendered levels, with fingerprints from the render store’s index', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_REALISTIC_LEVELS', '1');
    const levels = Object.fromEntries(
      Object.entries(sceneSnapshot.levels).map(([k, v]) => [k, { fingerprint: v.split(':')[1] }]),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: url.endsWith('/renders/index.json'),
        json: async () => ({ schema: 1, levels }),
      })),
    );
    const { SaveStore: Store, APP_GENERATOR_VERSION } = await import('./storage');
    expect(APP_GENERATOR_VERSION).toBe(GENERATOR_VERSION);
    const storage = storageWith(v2Save);
    const store = new Store({ storage });
    await store.ready;
    const s = store.getSnapshot();
    expect(progress(s)).toEqual(progress(before()));
    expect(s.generatorVersion).toBe(GENERATOR_VERSION);
    expect(s.levels[1]!.fingerprint).toBe(sceneFingerprint(1, 'classic'));
  });

  it('checks saves against the SVG levels with the flag off', async () => {
    vi.resetModules();
    const { APP_GENERATOR_VERSION } = await import('./storage');
    expect(APP_GENERATOR_VERSION).toBe(SVG_GENERATOR_VERSION);
  });
});
