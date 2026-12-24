import { GENERATOR_VERSION as SVG_GENERATOR_VERSION } from '../generator/constants';
import type { Mode } from '../generator/types';
import { REALISTIC_LEVELS } from '../realistic/flag';
import { renderedFingerprints } from '../realistic/rendered';
import { GENERATOR_VERSION as RENDERED_GENERATOR_VERSION } from '../realistic/version';
import {
  checkGeneratorVersion,
  dropBest,
  emptySave,
  FutureSchemaError,
  migrate,
  STORAGE_KEY,
  type CurrentFingerprint,
  type SaveData,
} from './schema';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The current fingerprint of a level in a mode (ADR-0003); undefined if it isn't known. */
export type Fingerprint = CurrentFingerprint;

export interface StoreOptions {
  storage?: StorageLike | null;
  /**
   * The current fingerprint of a level in a mode (ADR-0003), checked when a save from another
   * generator version loads. Without it, `loadFingerprint` is used.
   */
  fingerprint?: Fingerprint;
  /**
   * Loads the current fingerprints when a save from another generator version needs them.
   * Defaults to the levels' own, loaded on demand so they stay off the Game screen's path
   * (PRD 0003, ADR-0015): the render store's index with realistic levels on, the SVG
   * generator's otherwise. Until it resolves the save is kept as it was.
   */
  loadFingerprint?: () => Promise<Fingerprint>;
  /** Defaults to the levels' generator version: the rendered levels' or the SVG levels'. */
  generatorVersion?: number;
}

/** The generator version the app's levels come from (ADR-0003; PRD 0003 RO1, RO2). */
export const APP_GENERATOR_VERSION = REALISTIC_LEVELS
  ? RENDERED_GENERATOR_VERSION
  : SVG_GENERATOR_VERSION;

/**
 * The levels' fingerprints: the rendered levels' (from the render store's index) with realistic
 * levels on, otherwise the SVG generator's, in its own chunk.
 */
const loadLevelFingerprint = (): Promise<Fingerprint> =>
  REALISTIC_LEVELS
    ? renderedFingerprints()
    : import('../generator/level').then((m) => m.levelFingerprint);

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
  private readonly loadFingerprint: () => Promise<Fingerprint>;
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
    this.loadFingerprint = opts.loadFingerprint ?? loadLevelFingerprint;
    this.generatorVersion = opts.generatorVersion ?? APP_GENERATOR_VERSION;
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
        save = checkGeneratorVersion(save, this.fingerprint, this.generatorVersion);
      } else {
        // Checked as soon as the levels' fingerprints arrive; until then the save is kept as
        // it was (and not rewritten), so nothing is lost if the page closes first, or if they
        // can't be loaded (it is checked again next time).
        this.invalidateWhenLoaded();
        return save;
      }
    }
    this.persist(save);
    return save;
  }

  /** Resolves once a save from another generator version has been checked (or couldn't be). */
  ready: Promise<void> = Promise.resolve();
  /** Whether that check is still waiting for the fingerprints. */
  private checking = false;

  private invalidateWhenLoaded(): void {
    this.checking = true;
    this.ready = this.loadFingerprint()
      .then((fingerprint) =>
        this.update((d) =>
          d.generatorVersion === this.generatorVersion
            ? d
            : checkGeneratorVersion(d, fingerprint, this.generatorVersion),
        ),
      )
      .catch(() => {})
      .finally(() => {
        this.checking = false;
      });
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
   * caller has: the level it is about to play. A save not yet checked against this generator
   * version isn't judged by this one level: across the switch to rendered levels its results are
   * kept by level number (PRD 0003 RO2), not dropped because the fingerprints differ. Instead
   * the whole save's check is tried again if it failed when the page loaded (offline, say), so a
   * replay can't keep a best score earned on a scene that has since changed.
   */
  revalidateLevel(level: number, mode: Mode, current: string): void {
    if (this.data.generatorVersion !== this.generatorVersion) {
      if (!this.checking) this.invalidateWhenLoaded();
      return;
    }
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
