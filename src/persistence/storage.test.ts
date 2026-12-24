import { describe, expect, it, vi } from 'vitest';
import {
  emptySave,
  invalidateStale,
  migrate,
  STORAGE_KEY,
  type Migration,
  FutureSchemaError,
} from './schema';
import { MemoryStorage, SaveStore, type StorageLike } from './storage';

const fp = (level: number) => `fp-${level}`;

function saved(storage: StorageLike) {
  return JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
}

describe('schema migration (P3)', () => {
  it('returns an empty save for missing or garbage data', () => {
    expect(migrate(null, 1)).toEqual(emptySave(1));
    expect(migrate('nope', 1)).toEqual(emptySave(1));
  });

  it('runs migrations in order up to the target version', () => {
    const migrations: Record<number, Migration> = {
      1: (d) => ({ ...d, settings: { muted: (d as { sound?: string }).sound === 'off' } }),
      2: (d) => ({ ...d, highestUnlocked: 5 }),
    };
    const v1 = { schemaVersion: 1, sound: 'off' };
    const out = migrate(v1, 1, migrations, 3);
    expect(out.settings.muted).toBe(true);
    expect(out.highestUnlocked).toBe(5);
  });

  it('refuses data from a newer schema', () => {
    expect(() => migrate({ schemaVersion: 99 }, 1)).toThrow(FutureSchemaError);
  });

  it('fills missing fields with defaults', () => {
    const out = migrate({ schemaVersion: 1, highestUnlocked: 7 }, 1);
    expect(out.highestUnlocked).toBe(7);
    expect(out.stats.finds).toBe(0);
    expect(out.flags.howToPlaySeen).toBe(false);
  });
});

describe('fingerprint invalidation (P4, ADR-0003, BG6)', () => {
  const save = {
    ...emptySave(1),
    highestUnlocked: 4,
    levels: {
      1: {
        completed: true,
        bestScore: 900,
        stars: 2 as const,
        fingerprint: 'fp-1',
        fewestMisses: 0,
        fastestSeconds: 20,
      },
      2: {
        completed: true,
        bestScore: 1200,
        stars: 3 as const,
        fingerprint: 'old',
        fewestMisses: 1,
        fastestSeconds: 30,
      },
    },
    badges: { 'first-level': { earnedAt: '2026-01-01T00:00:00.000Z', seen: true } },
  };

  it('drops mismatched best scores and stars but keeps completion, unlocks and badges', () => {
    const { save: out, dropped } = invalidateStale(save, fp, 2);
    expect(dropped).toEqual([2]);
    expect(out.levels[1]?.bestScore).toBe(900);
    expect(out.levels[2]).toMatchObject({ completed: true, bestScore: null, stars: null });
    expect(out.highestUnlocked).toBe(4);
    expect(out.badges).toEqual(save.badges);
    expect(out.generatorVersion).toBe(2);
  });

  // Versions after the switch to rendered levels (2 → 3); a save from the SVG levels (1) keeps its
  // results through the switch instead (switch.test.ts, PRD 0003 RO2).
  it('runs on load when the generator version changed', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...save, generatorVersion: 2 }));
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 3 });
    expect(store.getSnapshot().levels[2]?.bestScore).toBeNull();
    expect(store.getSnapshot().levels[1]?.bestScore).toBe(900);
    expect(saved(storage).generatorVersion).toBe(3);
  });

  it('revalidates a single level on demand', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify(save));
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    expect(store.getSnapshot().levels[2]?.bestScore).toBe(1200);
    store.revalidateLevel(1, 'classic', fp(1));
    expect(store.getSnapshot().levels[1]?.bestScore).toBe(900);
    store.revalidateLevel(2, 'classic', fp(2));
    expect(store.getSnapshot().levels[2]?.bestScore).toBeNull();
    expect(store.getSnapshot().levels[2]?.completed).toBe(true);
  });

  it('loads the levels’ fingerprints on demand, only for a save from another version', async () => {
    const loadFingerprint = vi.fn(async () => fp);
    const stale = { ...save, generatorVersion: 2 };
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify(stale));
    const store = new SaveStore({ storage, loadFingerprint, generatorVersion: 3 });
    // Kept as it was until the fingerprints arrive.
    expect(saved(storage).generatorVersion).toBe(2);
    await store.ready;
    expect(store.getSnapshot().levels[1]?.bestScore).toBe(900);
    expect(store.getSnapshot().levels[2]).toMatchObject({ completed: true, bestScore: null });
    expect(saved(storage).generatorVersion).toBe(3);
    new SaveStore({ storage, loadFingerprint, generatorVersion: 3 });
    expect(loadFingerprint).toHaveBeenCalledOnce();
  });
});

describe('SaveStore', () => {
  it('persists updates and reloads them', () => {
    const storage = new MemoryStorage();
    const a = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    a.update((d) => ({ ...d, highestUnlocked: 3, settings: { muted: true } }));
    const b = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    expect(b.getSnapshot().highestUnlocked).toBe(3);
    expect(b.getSnapshot().settings.muted).toBe(true);
  });

  it('notifies subscribers', () => {
    const store = new SaveStore({
      storage: new MemoryStorage(),
      fingerprint: fp,
      generatorVersion: 1,
    });
    let calls = 0;
    store.subscribe(() => calls++);
    store.update((d) => ({ ...d, highestUnlocked: 2 }));
    expect(calls).toBe(1);
  });

  it('resets all player data (P5)', () => {
    const storage = new MemoryStorage();
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    store.update((d) => ({ ...d, highestUnlocked: 9, flags: { howToPlaySeen: true } }));
    store.reset();
    expect(store.getSnapshot()).toEqual(emptySave(1));
    expect(saved(storage)).toEqual(emptySave(1));
  });

  it('recovers from corrupt JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{not json');
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    expect(store.getSnapshot().highestUnlocked).toBe(1);
  });

  it('does not overwrite a save from a newer app version', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 99, keep: true }));
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    store.update((d) => ({ ...d, highestUnlocked: 2 }));
    expect(saved(storage)).toEqual({ schemaVersion: 99, keep: true });
  });
});

describe('storage unavailable (P6)', () => {
  const throwing: StorageLike = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('SecurityError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };

  it('keeps the game playable in memory and flags a one-time notice', () => {
    const store = new SaveStore({ storage: throwing, fingerprint: fp, generatorVersion: 1 });
    expect(store.storageUnavailable).toBe(true);
    expect(store.noticePending).toBe(true);
    store.update((d) => ({ ...d, highestUnlocked: 2 }));
    expect(store.getSnapshot().highestUnlocked).toBe(2);
    store.dismissNotice();
    expect(store.noticePending).toBe(false);
    store.update((d) => ({ ...d, highestUnlocked: 3 }));
    expect(store.noticePending).toBe(false);
  });

  it('treats a missing localStorage the same way', () => {
    const store = new SaveStore({ storage: null, fingerprint: fp, generatorVersion: 1 });
    expect(store.storageUnavailable).toBe(true);
  });

  it('switches to memory-only when a later write fails (e.g. quota)', () => {
    const storage = new MemoryStorage();
    const store = new SaveStore({ storage, fingerprint: fp, generatorVersion: 1 });
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    store.update((d) => ({ ...d, highestUnlocked: 5 }));
    expect(store.getSnapshot().highestUnlocked).toBe(5);
    expect(store.storageUnavailable).toBe(true);
    expect(store.noticePending).toBe(true);
  });
});
