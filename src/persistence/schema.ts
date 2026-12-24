import type { Stars } from '../game/scoring';
import type { Mode } from '../generator/types';
import { crossesSwitch } from '../realistic/version';

/**
 * Bump when the stored shape changes, and add a migration below (ADR-0002).
 * 2: modes (PRD 0002 PP1, PP2): Perspective progress, the last-played mode and its How to play.
 */
export const SCHEMA_VERSION = 2;
export const STORAGE_KEY = 'spot-the-difference/save';

export interface LevelRecord {
  /** The level has been completed at least once. Never removed by invalidation (P4). */
  completed: boolean;
  /** Highest level score, or null if dropped because the level content changed. */
  bestScore: number | null;
  stars: Stars | null;
  /** Fingerprint of the level the best score was earned on (ADR-0003). */
  fingerprint: string | null;
  /** Fewest misses in a completed attempt (for badge criteria later). */
  fewestMisses: number | null;
  /** Fastest completion in seconds. */
  fastestSeconds: number | null;
}

export interface BadgeRecord {
  earnedAt: string;
  seen: boolean;
}

export interface LifetimeStats {
  finds: number;
  misses: number;
  /** Active (unpaused) play time across all attempts, including abandoned ones (PG3). */
  playTimeMs: number;
  completions: number;
  perfectLevels: number;
  /** Zero-miss completions in a row, ending with the latest completion (BG1 skill). */
  cleanStreak: number;
  /** Longest such run ever. */
  cleanStreakBest: number;
}

/** One mode's progression: its unlocked levels and per-level results (PRD 0002 M1, PP1). */
export interface ModeProgress {
  /** Highest unlocked level (P1, M4). Level 1 is always unlocked (once the mode is). */
  highestUnlocked: number;
  /** Results by level number. */
  levels: Record<string, LevelRecord>;
}

/**
 * The save. Progress, best scores, stars and fingerprints are kept per (mode, level) (PRD 0002
 * PP1): Classic mode's are `highestUnlocked` and `levels`, where they have always been, so saves
 * and code from before modes keep working; Perspective mode's are in `perspective`. Read them
 * through `modeProgress` (src/progress/progression.ts) rather than by field.
 */
export interface SaveData {
  schemaVersion: number;
  /** GENERATOR_VERSION the data was last checked against (P4). */
  generatorVersion: number;
  /** Classic mode: highest unlocked level (P1). Level 1 is always unlocked. */
  highestUnlocked: number;
  /** Classic mode: results by level. */
  levels: Record<string, LevelRecord>;
  /** Perspective mode's progression (PRD 0002 M1). */
  perspective: ModeProgress;
  /** The mode of the most recently completed level; Home's Continue uses it (PX1). */
  lastMode: Mode;
  /** Earned badges are permanent and never touched by fingerprint invalidation (BG6). */
  badges: Record<string, BadgeRecord>;
  stats: LifetimeStats;
  /**
   * Most recent completions in either mode, oldest first, for streak-style badges. `mode` is set
   * for Perspective completions only (entries from before modes are Classic).
   */
  recent: Array<{ level: number; misses: number; stars: Stars; mode?: 'perspective' }>;
  settings: { muted: boolean };
  /**
   * Whether each mode's How to play has been seen (HP3, PRD 0002 PX5). A missing
   * `perspectiveHowToPlaySeen` means not seen; loading always fills it in.
   */
  flags: { howToPlaySeen: boolean; perspectiveHowToPlaySeen?: boolean };
  /** Avatar configuration (stable option ids + its own schema version); null until chosen. */
  avatar: { version: number; options: Record<string, string> } | null;
  /** Hints used so far; the whole game has HINTS_TOTAL (see src/game/hints.ts). */
  hintsUsed: number;
}

export function emptySave(generatorVersion: number): SaveData {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatorVersion,
    highestUnlocked: 1,
    levels: {},
    perspective: { highestUnlocked: 1, levels: {} },
    lastMode: 'classic',
    badges: {},
    stats: {
      finds: 0,
      misses: 0,
      playTimeMs: 0,
      completions: 0,
      perfectLevels: 0,
      cleanStreak: 0,
      cleanStreakBest: 0,
    },
    recent: [],
    settings: { muted: false },
    flags: { howToPlaySeen: false, perspectiveHowToPlaySeen: false },
    avatar: null,
    hintsUsed: 0,
  };
}

/** Migration from version `from` to `from + 1`. */
export type Migration = (data: Record<string, unknown>) => Record<string, unknown>;

/**
 * Migrations keyed by the version they upgrade FROM. Version 0 is any pre-release save without a
 * schemaVersion; there is nothing worth keeping in it, so it is replaced.
 */
export const MIGRATIONS: Record<number, Migration> = {
  0: () => ({ ...emptySave(0) }),
  // Modes (PRD 0002 PP2): everything saved so far is Classic progress, which stays where it is;
  // Perspective mode starts fresh and locked, and Continue keeps meaning Classic.
  1: (d) => ({
    ...d,
    perspective: { highestUnlocked: 1, levels: {} },
    lastMode: 'classic',
    flags: { ...(d.flags as object), perspectiveHowToPlaySeen: false },
  }),
};

export class FutureSchemaError extends Error {}

/** Brings stored data up to SCHEMA_VERSION, filling any missing fields with defaults. */
export function migrate(
  raw: unknown,
  generatorVersion: number,
  migrations: Record<number, Migration> = MIGRATIONS,
  target: number = SCHEMA_VERSION,
): SaveData {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
    return emptySave(generatorVersion);
  let data = raw as Record<string, unknown>;
  let version = typeof data.schemaVersion === 'number' ? data.schemaVersion : 0;
  if (version > target) throw new FutureSchemaError(`Save is from a newer version (${version})`);
  while (version < target) {
    const step = migrations[version];
    if (!step) throw new Error(`No migration from schema ${version}`);
    data = { ...step(data), schemaVersion: version + 1 };
    version += 1;
  }
  return normalise(data, generatorVersion);
}

/** Fills defaults for missing/invalid fields so a partially valid save never crashes the app. */
function normalise(data: Record<string, unknown>, generatorVersion: number): SaveData {
  const d = emptySave(generatorVersion);
  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const num = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const stats = obj(data.stats);
  const settings = obj(data.settings);
  const flags = obj(data.flags);
  const levelsOf = (raw: unknown): Record<string, LevelRecord> => {
    const levels: Record<string, LevelRecord> = {};
    for (const [k, v] of Object.entries(obj(raw))) {
      const r = obj(v);
      const stars = r.stars === 1 || r.stars === 2 || r.stars === 3 ? r.stars : null;
      levels[k] = {
        completed: r.completed === true,
        bestScore: typeof r.bestScore === 'number' ? r.bestScore : null,
        stars,
        fingerprint: typeof r.fingerprint === 'string' ? r.fingerprint : null,
        fewestMisses: typeof r.fewestMisses === 'number' ? r.fewestMisses : null,
        fastestSeconds: typeof r.fastestSeconds === 'number' ? r.fastestSeconds : null,
      };
    }
    return levels;
  };
  const unlocked = (v: unknown) => Math.max(1, Math.min(200, Math.floor(num(v, 1))));
  const levels = levelsOf(data.levels);
  const perspective = obj(data.perspective);
  const badges: Record<string, BadgeRecord> = {};
  for (const [k, v] of Object.entries(obj(data.badges))) {
    const b = obj(v);
    if (typeof b.earnedAt === 'string') badges[k] = { earnedAt: b.earnedAt, seen: b.seen === true };
  }
  const avatar = obj(data.avatar);
  return {
    schemaVersion: SCHEMA_VERSION,
    generatorVersion: num(data.generatorVersion, generatorVersion),
    highestUnlocked: unlocked(data.highestUnlocked),
    levels,
    perspective: {
      highestUnlocked: unlocked(perspective.highestUnlocked),
      levels: levelsOf(perspective.levels),
    },
    lastMode: data.lastMode === 'perspective' ? 'perspective' : 'classic',
    badges,
    stats: {
      finds: num(stats.finds, 0),
      misses: num(stats.misses, 0),
      playTimeMs: num(stats.playTimeMs, 0),
      completions: num(stats.completions, 0),
      perfectLevels: num(stats.perfectLevels, 0),
      cleanStreak: num(stats.cleanStreak, 0),
      cleanStreakBest: num(stats.cleanStreakBest, 0),
    },
    recent: Array.isArray(data.recent) ? (data.recent as SaveData['recent']).slice(-20) : [],
    settings: { muted: settings.muted === true },
    flags: {
      howToPlaySeen: flags.howToPlaySeen === true,
      perspectiveHowToPlaySeen: flags.perspectiveHowToPlaySeen === true,
    },
    avatar:
      typeof avatar.version === 'number' && avatar.options && typeof avatar.options === 'object'
        ? { version: avatar.version, options: avatar.options as Record<string, string> }
        : d.avatar,
    // Never more than the 10 the game has, never negative.
    hintsUsed: Math.max(0, Math.min(10, Math.floor(num(data.hintsUsed, 0)))),
  };
}

/**
 * The current fingerprint of a level in a mode (ADR-0003), or undefined when it isn't known
 * (a level the render store doesn't hold yet): such a level's results are left as they are.
 */
export type CurrentFingerprint = (level: number, mode: Mode) => string | undefined;

/**
 * Checks a save from another generator version against the current levels (ADR-0003), and marks
 * it checked against `generatorVersion`:
 *
 * - across the one-off switch from SVG to rendered levels (or back, if it is rolled back), every
 *   result is kept by level number and rebound to the current level's fingerprint (PRD 0003 RO2,
 *   `keepThroughSwitch`);
 * - otherwise, best scores and stars on levels whose content changed are dropped
 *   (`invalidateStale`).
 */
export function checkGeneratorVersion(
  save: SaveData,
  currentFingerprint: CurrentFingerprint,
  generatorVersion: number,
): SaveData {
  return crossesSwitch(save.generatorVersion, generatorVersion)
    ? keepThroughSwitch(save, currentFingerprint, generatorVersion)
    : invalidateStale(save, currentFingerprint, generatorVersion).save;
}

/**
 * The switch from SVG to rendered levels (PRD 0003 RO2, ADR-0003 amendment): the generator
 * version is bumped, but progress is kept by level number. Every unlock, completion, best score,
 * star and badge stays; each kept result's fingerprint becomes its rendered level's, so a later
 * change to that level's scene drops it as before. A level whose current fingerprint isn't
 * known keeps its record unchanged.
 */
export function keepThroughSwitch(
  save: SaveData,
  currentFingerprint: CurrentFingerprint,
  generatorVersion: number,
): SaveData {
  const rebind = (records: Record<string, LevelRecord>, mode: Mode) => {
    const levels: Record<string, LevelRecord> = {};
    for (const [k, r] of Object.entries(records)) {
      const current = r.fingerprint === null ? undefined : currentFingerprint(Number(k), mode);
      levels[k] = current === undefined ? r : { ...r, fingerprint: current };
    }
    return levels;
  };
  return {
    ...save,
    levels: rebind(save.levels, 'classic'),
    perspective: { ...save.perspective, levels: rebind(save.perspective.levels, 'perspective') },
    generatorVersion,
  };
}

/**
 * Drops best scores and stars whose level fingerprint no longer matches the current generator
 * output, in both modes. Completion, unlocks and badges are kept (P4, BG6, ADR-0003). Because
 * fingerprints are per (mode, level), a change to Perspective levels only drops Perspective
 * results. A level whose current fingerprint isn't known is left as it is. `dropped` lists
 * Classic levels, `droppedPerspective` Perspective ones.
 */
export function invalidateStale(
  save: SaveData,
  currentFingerprint: CurrentFingerprint,
  generatorVersion: number,
): { save: SaveData; dropped: number[]; droppedPerspective: number[] } {
  const check = (records: Record<string, LevelRecord>, mode: Mode) => {
    const dropped: number[] = [];
    const levels: Record<string, LevelRecord> = {};
    for (const [k, r] of Object.entries(records)) {
      const level = Number(k);
      const current = r.fingerprint === null ? undefined : currentFingerprint(level, mode);
      if (current !== undefined && r.fingerprint !== current) {
        dropped.push(level);
        levels[k] = dropBest(r);
      } else {
        levels[k] = r;
      }
    }
    return { levels, dropped };
  };
  const classic = check(save.levels, 'classic');
  const perspective = check(save.perspective.levels, 'perspective');
  return {
    save: {
      ...save,
      levels: classic.levels,
      perspective: { ...save.perspective, levels: perspective.levels },
      generatorVersion,
    },
    dropped: classic.dropped,
    droppedPerspective: perspective.dropped,
  };
}

/** A level record with its fingerprint-bound results removed; completion is kept. */
export function dropBest(r: LevelRecord): LevelRecord {
  return {
    ...r,
    bestScore: null,
    stars: null,
    fingerprint: null,
    fewestMisses: null,
    fastestSeconds: null,
  };
}
