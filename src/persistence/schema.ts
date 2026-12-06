import type { Stars } from '../game/scoring';

/** Bump when the stored shape changes, and add a migration below (ADR-0002). */
export const SCHEMA_VERSION = 1;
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

export interface SaveData {
  schemaVersion: number;
  /** GENERATOR_VERSION the data was last checked against (P4). */
  generatorVersion: number;
  /** Highest unlocked level (P1). Level 1 is always unlocked. */
  highestUnlocked: number;
  levels: Record<string, LevelRecord>;
  /** Earned badges are permanent and never touched by fingerprint invalidation (BG6). */
  badges: Record<string, BadgeRecord>;
  stats: LifetimeStats;
  /** Most recent completions, oldest first, for streak-style badges. */
  recent: Array<{ level: number; misses: number; stars: Stars }>;
  settings: { muted: boolean };
  flags: { howToPlaySeen: boolean };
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
    flags: { howToPlaySeen: false },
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
  const levels: Record<string, LevelRecord> = {};
  for (const [k, v] of Object.entries(obj(data.levels))) {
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
  const badges: Record<string, BadgeRecord> = {};
  for (const [k, v] of Object.entries(obj(data.badges))) {
    const b = obj(v);
    if (typeof b.earnedAt === 'string') badges[k] = { earnedAt: b.earnedAt, seen: b.seen === true };
  }
  const avatar = obj(data.avatar);
  return {
    schemaVersion: SCHEMA_VERSION,
    generatorVersion: num(data.generatorVersion, generatorVersion),
    highestUnlocked: Math.max(1, Math.min(200, Math.floor(num(data.highestUnlocked, 1)))),
    levels,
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
    flags: { howToPlaySeen: flags.howToPlaySeen === true },
    avatar:
      typeof avatar.version === 'number' && avatar.options && typeof avatar.options === 'object'
        ? { version: avatar.version, options: avatar.options as Record<string, string> }
        : d.avatar,
    // Never more than the 10 the game has, never negative.
    hintsUsed: Math.max(0, Math.min(10, Math.floor(num(data.hintsUsed, 0)))),
  };
}

/**
 * Drops best scores and stars whose level fingerprint no longer matches the current generator
 * output. Completion, unlocks and badges are kept (P4, BG6, ADR-0003).
 */
export function invalidateStale(
  save: SaveData,
  currentFingerprint: (level: number) => string,
  generatorVersion: number,
): { save: SaveData; dropped: number[] } {
  const dropped: number[] = [];
  const levels: Record<string, LevelRecord> = {};
  for (const [k, r] of Object.entries(save.levels)) {
    const level = Number(k);
    if (r.fingerprint !== null && r.fingerprint !== currentFingerprint(level)) {
      dropped.push(level);
      levels[k] = dropBest(r);
    } else {
      levels[k] = r;
    }
  }
  return { save: { ...save, levels, generatorVersion }, dropped };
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
