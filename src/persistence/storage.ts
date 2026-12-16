import { GENERATOR_VERSION } from '../generator/constants';
import type { Mode } from '../generator/types';
import {
  dropBest,
  emptySave,
  FutureSchemaError,
  invalidateStale,
  migrate,
  STORAGE_KEY,
  type SaveData,
} from './schema';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The current fingerprint of a level in a mode (ADR-0003). */
export type Fingerprint = (level: number, mode: Mode) => string;

export interface StoreOptions {
  storage?: StorageLike | null;
  /**
   * The current fingerprint of a level in a mode (ADR-0003), checked when a save from another
   * generator version loads. Defaults to the generator's, loaded on demand: the generator stays
   * off the Game screen's path (PRD 0003, ADR-0015), and is only fetched for a save that needs it.
   */
  fingerprint?: Fingerprint;
  generatorVersion?: number;
}

/** The generator's fingerprints, in their own chunk. */
const loadGeneratorFingerprint = (): Promise<Fingerprint> =>
  import('../generator/level').then((m) => m.levelFingerprint);

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * The single module that owns all player data (P3). Holds the data in memory and mirrors it to
 * localStorage; if storage is missing or throws, play continues in memory only (P6).
 */
export class SaveStore {
  private data: SaveData;
  private readonly listeners = new Set<() => void>();
  private storage: StorageLike | null;
  private readonly fingerprint: Fingerprint | null;
  private readonly generatorVersion: number;
  /** True when progress can't be saved; the UI shows a one-time notice. */
  storageUnavailable = false;
  /** Whether the 'progress won't be saved' notice still needs showing this session. */
  noticePending = false;
  /** True if the save came from a newer app version; we then never overwrite it. */
  readOnly = false;

  constructor(opts: StoreOptions = {}) {
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.fingerprint = opts.fingerprint ?? null;
    this.generatorVersion = opts.generatorVersion ?? GENERATOR_VERSION;
    this.data = this.load();
  }

  private markUnavailable(): void {
    this.storage = null;
    if (!this.storageUnavailable) {
      this.storageUnavailable = true;
      this.noticePending = true;
    }
  }

  private load(): SaveData {
    let raw: string | null;
    try {
      if (!this.storage) throw new Error('no storage');
      // Probe writes too: Safari private mode historically allowed reads but threw on writes.
      this.storage.setItem(`${STORAGE_KEY}/probe`, '1');
      this.storage.removeItem(`${STORAGE_KEY}/probe`);
      raw = this.storage.getItem(STORAGE_KEY);
    } catch {
      this.markUnavailable();
      return emptySave(this.generatorVersion);
    }
    let parsed: unknown;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null; // Corrupt data: start fresh rather than crash.
    }
    let save: SaveData;
    try {
      save = migrate(parsed, this.generatorVersion);
    } catch (e) {
      if (e instanceof FutureSchemaError) this.readOnly = true;
      return emptySave(this.generatorVersion);
    }
    if (save.generatorVersion !== this.generatorVersion) {
      if (this.fingerprint) {
        save = invalidateStale(save, this.fingerprint, this.generatorVersion).save;
      } else {
        // Checked as soon as the generator's fingerprints arrive; until then the save is kept
        // as it was (and not rewritten), so nothing is lost if the page closes first.
        this.invalidateWhenLoaded();
        return save;
      }
    }
    this.persist(save);
    return save;
  }

  /** Resolves once a stale save has been checked against the generator's fingerprints. */
  ready: Promise<void> = Promise.resolve();

  private invalidateWhenLoaded(): void {
    this.ready = loadGeneratorFingerprint()
      .then((fingerprint) =>
        this.update((d) =>
          d.generatorVersion === this.generatorVersion
            ? d
            : invalidateStale(d, fingerprint, this.generatorVersion).save,
        ),
      )
      .catch(() => {});
  }

  private persist(save: SaveData): void {
    if (!this.storage || this.readOnly) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      this.markUnavailable();
    }
  }

  getSnapshot = (): SaveData => this.data;

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  private emit(): void {
    for (const l of this.listeners) l();
  }

  update(fn: (d: SaveData) => SaveData): void {
    const next = fn(this.data);
    if (next === this.data) return;
    this.data = next;
    this.persist(next);
    this.emit();
  }

  /**
   * Validates one level's best score against its current fingerprint (ADR-0003), which the
   * caller has: the level it is about to play.
   */
  revalidateLevel(level: number, mode: Mode, current: string): void {
    const records = mode === 'classic' ? this.data.levels : this.data.perspective.levels;
    const r = records[level];
    if (!r || r.fingerprint === null || r.fingerprint === current) return;
    this.update((d) =>
      mode === 'classic'
        ? { ...d, levels: { ...d.levels, [level]: dropBest(r) } }
        : {
            ...d,
            perspective: {
              ...d.perspective,
              levels: { ...d.perspective.levels, [level]: dropBest(r) },
            },
          },
    );
  }

  dismissNotice(): void {
    if (!this.noticePending) return;
    this.noticePending = false;
    this.emit();
  }

  /** Clears all player data, in both modes (P5, PRD 0002 PX7). */
  reset(): void {
    try {
      this.storage?.removeItem(STORAGE_KEY);
    } catch {
      this.markUnavailable();
    }
    this.readOnly = false;
    this.data = emptySave(this.generatorVersion);
    this.persist(this.data);
    this.emit();
  }
}

export class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}
