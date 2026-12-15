import { LEVEL_COUNT, TIERS } from '../generator/constants';
import type { TierId } from '../generator/types';
import type { SaveData } from '../persistence/schema';
import { completedCount, totalScore } from '../progress/progression';

/**
 * Every badge and its criteria, defined in one place (PRD BG1). Criteria are tunable constants;
 * each badge measures its own progress so the Progress page can show "34 / 50 levels" (BG5).
 *
 * The original groups read Classic progress only, so their wording and progress are as they were
 * before modes (PRD 0002 PBG1). The Perspective group reads Perspective progress only (PBG2). The
 * lifetime counters, and the Skill badge built on them (Steady Hand, which counts zero-miss
 * completions in a row), count play in both modes (PBG3).
 */

export type BadgeGroup = 'tier' | 'mastery' | 'milestone' | 'skill' | 'score' | 'perspective';
export type BadgeMaterial = 'bronze' | 'silver' | 'gold' | 'platinum';

export const BADGE_GROUPS: ReadonlyArray<{ id: BadgeGroup; name: string }> = [
  { id: 'tier', name: 'Tier completion' },
  { id: 'mastery', name: 'Tier mastery' },
  { id: 'milestone', name: 'Milestones' },
  { id: 'skill', name: 'Skill' },
  { id: 'score', name: 'Score' },
  { id: 'perspective', name: 'Perspective' },
];

export const MATERIAL_NAMES: Record<BadgeMaterial, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
};

export interface BadgeProgress {
  current: number;
  target: number;
  /** Unit for the progress count, e.g. "levels" in "34 / 50 levels". */
  unit: string;
}

export interface BadgeDef {
  /** Stable id: stored in saves, never reused (BG6). */
  id: string;
  name: string;
  group: BadgeGroup;
  material: BadgeMaterial;
  /** How to earn it, shown for locked and earned badges alike (BG5). */
  criteria: string;
  /** Key into the emblem library (src/badges/emblems.ts). */
  emblem: string;
  /** Measurable progress; the badge is earned when current ≥ target. */
  progress: (save: SaveData) => BadgeProgress;
  /** Whether to show a progress bar (BG5). Single-event badges show none. */
  showProgress: boolean;
}

/** Tunable criteria constants (BG1). */
export const BADGE_CRITERIA = {
  milestones: [1, 10, 25, 50, 100, 200] as const,
  perfectLevels: 10,
  quickFraction: 0.25,
  starStreak: 5,
  cleanStreak: 10,
  scores: [10_000, 50_000, 150_000, 300_000] as const,
} as const;

const tierLevels = (id: TierId): number[] => {
  const t = TIERS.find((x) => x.id === id)!;
  return Array.from({ length: t.last - t.first + 1 }, (_, i) => t.first + i);
};

const tierPar = (level: number): number =>
  TIERS.find((t) => level >= t.first && level <= t.last)?.parTimeSeconds ?? Infinity;

/** Longest run of consecutive level numbers all satisfying `ok`. */
function longestLevelRun(ok: (level: number) => boolean): number {
  let best = 0;
  let run = 0;
  for (let l = 1; l <= LEVEL_COUNT; l++) {
    run = ok(l) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Longest run of consecutive completions (in play order) with zero misses. */
function longestCleanRun(save: SaveData): number {
  let best = 0;
  let run = 0;
  for (const r of save.recent) {
    run = r.misses === 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return Math.max(best, save.stats.cleanStreakBest);
}

const perfectLevels = (save: SaveData) =>
  Object.values(save.levels).filter((r) => r.completed && r.fewestMisses === 0).length;

const TIER_META: Record<TierId, { label: string; emblem: string; material: BadgeMaterial }> = {
  easy: { label: 'Easy', emblem: 'leaf', material: 'bronze' },
  medium: { label: 'Medium', emblem: 'pine', material: 'silver' },
  hard: { label: 'Hard', emblem: 'mountain', material: 'gold' },
  extreme: { label: 'Extremely Hard', emblem: 'flame', material: 'platinum' },
};

const TIER_NAMES: Record<TierId, [string, string]> = {
  easy: ['Meadow Wanderer', 'Meadow Master'],
  medium: ['Forest Pathfinder', 'Forest Master'],
  hard: ['Mountain Climber', 'Mountain Master'],
  extreme: ['Volcano Conqueror', 'Grand Master'],
};

const tierBadges: BadgeDef[] = (['easy', 'medium', 'hard', 'extreme'] as const).flatMap((id) => {
  const meta = TIER_META[id];
  const levels = tierLevels(id);
  return [
    {
      id: `tier-${id}`,
      name: TIER_NAMES[id][0],
      group: 'tier' as const,
      material: meta.material,
      criteria: `Complete every ${meta.label} level.`,
      emblem: meta.emblem,
      showProgress: true,
      progress: (save: SaveData) => ({
        current: levels.filter((l) => save.levels[l]?.completed).length,
        target: levels.length,
        unit: 'levels',
      }),
    },
    {
      id: `mastery-${id}`,
      name: TIER_NAMES[id][1],
      group: 'mastery' as const,
      material: meta.material,
      criteria: `Earn 3 stars on every ${meta.label} level.`,
      emblem: `${meta.emblem}-stars`,
      showProgress: true,
      progress: (save: SaveData) => ({
        current: levels.filter((l) => save.levels[l]?.stars === 3).length,
        target: levels.length,
        unit: 'levels with 3 stars',
      }),
    },
  ];
});

const MILESTONE_META: Record<
  number,
  { id: string; name: string; emblem: string; material: BadgeMaterial }
> = {
  1: { id: 'milestone-1', name: 'First Steps', emblem: 'footprints', material: 'bronze' },
  10: { id: 'milestone-10', name: 'Explorer', emblem: 'flag', material: 'bronze' },
  25: { id: 'milestone-25', name: 'Wayfarer', emblem: 'compass', material: 'silver' },
  50: { id: 'milestone-50', name: 'Voyager', emblem: 'lantern', material: 'silver' },
  100: { id: 'milestone-100', name: 'Pathmaker', emblem: 'tower', material: 'gold' },
  200: { id: 'milestone-200', name: 'Journey’s End', emblem: 'crown', material: 'platinum' },
};

const milestoneBadges: BadgeDef[] = BADGE_CRITERIA.milestones.map((n) => ({
  ...MILESTONE_META[n]!,
  group: 'milestone' as const,
  criteria: n === 1 ? 'Complete your first level.' : `Complete ${n} levels.`,
  showProgress: n > 1,
  progress: (save: SaveData) => ({ current: completedCount(save), target: n, unit: 'levels' }),
}));

const skillBadges: BadgeDef[] = [
  {
    id: 'skill-perfect',
    name: 'Sharp Eye',
    group: 'skill',
    material: 'bronze',
    criteria: 'Complete a level with no misses.',
    emblem: 'eye',
    showProgress: false,
    progress: (save) => ({ current: Math.min(1, perfectLevels(save)), target: 1, unit: 'level' }),
  },
  {
    id: 'skill-perfect-10',
    name: 'Eagle Eye',
    group: 'skill',
    material: 'silver',
    criteria: `Complete ${BADGE_CRITERIA.perfectLevels} different levels with no misses.`,
    emblem: 'magnifier',
    showProgress: true,
    progress: (save) => ({
      current: perfectLevels(save),
      target: BADGE_CRITERIA.perfectLevels,
      unit: 'perfect levels',
    }),
  },
  {
    id: 'skill-quick',
    name: 'Quicksilver',
    group: 'skill',
    material: 'gold',
    criteria: `Complete a level in under ${BADGE_CRITERIA.quickFraction * 100}% of its par time.`,
    emblem: 'bolt',
    showProgress: false,
    progress: (save) => ({
      current: Object.entries(save.levels).some(
        ([l, r]) =>
          r.fastestSeconds !== null &&
          r.fastestSeconds < tierPar(Number(l)) * BADGE_CRITERIA.quickFraction,
      )
        ? 1
        : 0,
      target: 1,
      unit: 'level',
    }),
  },
  {
    id: 'skill-perfect-extreme',
    name: 'Flawless',
    group: 'skill',
    material: 'platinum',
    criteria: 'Complete an Extremely Hard level with no misses.',
    emblem: 'diamond',
    showProgress: false,
    progress: (save) => ({
      current: tierLevels('extreme').some(
        (l) => save.levels[l]?.completed && save.levels[l]?.fewestMisses === 0,
      )
        ? 1
        : 0,
      target: 1,
      unit: 'level',
    }),
  },
  {
    id: 'skill-star-streak',
    name: 'Constellation',
    group: 'skill',
    material: 'gold',
    criteria: `Earn 3 stars on ${BADGE_CRITERIA.starStreak} consecutive levels.`,
    emblem: 'constellation',
    showProgress: true,
    progress: (save) => ({
      current: Math.min(
        BADGE_CRITERIA.starStreak,
        longestLevelRun((l) => save.levels[l]?.stars === 3),
      ),
      target: BADGE_CRITERIA.starStreak,
      unit: 'levels in a row',
    }),
  },
  {
    id: 'skill-clean-streak',
    name: 'Steady Hand',
    group: 'skill',
    material: 'platinum',
    criteria: `Make no misses across ${BADGE_CRITERIA.cleanStreak} level completions in a row.`,
    emblem: 'target',
    showProgress: true,
    progress: (save) => ({
      current: Math.min(BADGE_CRITERIA.cleanStreak, longestCleanRun(save)),
      target: BADGE_CRITERIA.cleanStreak,
      unit: 'completions in a row',
    }),
  },
];

const SCORE_META: Record<
  number,
  { id: string; name: string; emblem: string; material: BadgeMaterial }
> = {
  10_000: { id: 'score-10k', name: 'Collector', emblem: 'coin', material: 'bronze' },
  50_000: { id: 'score-50k', name: 'Treasurer', emblem: 'gem', material: 'silver' },
  150_000: { id: 'score-150k', name: 'Champion', emblem: 'trophy', material: 'gold' },
  300_000: { id: 'score-300k', name: 'Legend', emblem: 'sun', material: 'platinum' },
};

const scoreBadges: BadgeDef[] = BADGE_CRITERIA.scores.map((n) => ({
  ...SCORE_META[n]!,
  group: 'score' as const,
  criteria: `Reach a total score of ${n.toLocaleString('en-GB')}.`,
  showProgress: true,
  progress: (save: SaveData) => ({
    current: Math.min(n, totalScore(save)),
    target: n,
    unit: 'points',
  }),
}));

/** Perspective badges' names: [tier completion, tier mastery] per tier (PBG2). */
const PERSPECTIVE_NAMES: Record<TierId, [string, string]> = {
  easy: ['Meadow Lookout', 'Meadow Visionary'],
  medium: ['Forest Lookout', 'Forest Visionary'],
  hard: ['Mountain Lookout', 'Mountain Visionary'],
  extreme: ['Volcano Lookout', 'Grand Visionary'],
};

/**
 * The Perspective group (PRD 0002 PBG2): tier completion and tier mastery for each tier, in the
 * same materials as the Classic ones (BG2), earned only by Perspective play. Their emblems are the
 * tier's, framed by a viewfinder.
 */
const perspectiveBadges: BadgeDef[] = (['easy', 'medium', 'hard', 'extreme'] as const).flatMap(
  (id) => {
    const meta = TIER_META[id];
    const levels = tierLevels(id);
    const records = (save: SaveData) => save.perspective.levels;
    return [
      {
        id: `perspective-tier-${id}`,
        name: PERSPECTIVE_NAMES[id][0],
        group: 'perspective' as const,
        material: meta.material,
        criteria: `Complete every ${meta.label} level in Perspective mode.`,
        emblem: `${meta.emblem}-view`,
        showProgress: true,
        progress: (save: SaveData) => ({
          current: levels.filter((l) => records(save)[l]?.completed).length,
          target: levels.length,
          unit: 'Perspective levels',
        }),
      },
      {
        id: `perspective-mastery-${id}`,
        name: PERSPECTIVE_NAMES[id][1],
        group: 'perspective' as const,
        material: meta.material,
        criteria: `Earn 3 stars on every ${meta.label} level in Perspective mode.`,
        emblem: `${meta.emblem}-view-stars`,
        showProgress: true,
        progress: (save: SaveData) => ({
          current: levels.filter((l) => records(save)[l]?.stars === 3).length,
          target: levels.length,
          unit: 'Perspective levels with 3 stars',
        }),
      },
    ];
  },
);

export const BADGES: readonly BadgeDef[] = [
  ...tierBadges.filter((b) => b.group === 'tier'),
  ...tierBadges.filter((b) => b.group === 'mastery'),
  ...milestoneBadges,
  ...skillBadges,
  ...scoreBadges,
  ...perspectiveBadges.filter((b) => b.id.startsWith('perspective-tier-')),
  ...perspectiveBadges.filter((b) => b.id.startsWith('perspective-mastery-')),
];

export const BADGES_BY_ID: ReadonlyMap<string, BadgeDef> = new Map(BADGES.map((b) => [b.id, b]));

export function badgeName(id: string): string {
  return BADGES_BY_ID.get(id)?.name ?? id;
}

export function isMet(badge: BadgeDef, save: SaveData): boolean {
  const p = badge.progress(save);
  return p.current >= p.target;
}

/**
 * Awards every badge whose criteria are met and that isn't already earned (BG7). Earned badges
 * are never removed (BG6). Pure: returns the same object when nothing changes.
 */
export function evaluateBadges(
  save: SaveData,
  now: Date = new Date(),
): { save: SaveData; newlyEarned: string[] } {
  const newlyEarned = BADGES.filter((b) => !save.badges[b.id] && isMet(b, save)).map((b) => b.id);
  if (newlyEarned.length === 0) return { save, newlyEarned };
  const earnedAt = now.toISOString();
  const badges = { ...save.badges };
  for (const id of newlyEarned) badges[id] = { earnedAt, seen: false };
  return { save: { ...save, badges }, newlyEarned };
}

/** Marks earned badges as viewed, clearing their 'new' indicators (BG10). */
export function markBadgesSeen(save: SaveData, ids?: readonly string[]): SaveData {
  const targets = ids ?? Object.keys(save.badges);
  if (!targets.some((id) => save.badges[id] && !save.badges[id]!.seen)) return save;
  const badges = { ...save.badges };
  for (const id of targets) {
    const b = badges[id];
    if (b && !b.seen) badges[id] = { ...b, seen: true };
  }
  return { ...save, badges };
}

export function hasUnseenBadges(save: SaveData): boolean {
  return Object.values(save.badges).some((b) => !b.seen);
}

/** Most recently earned badge id, for the Home stats line (H4). */
export function latestBadge(save: SaveData): string | null {
  const e = Object.entries(save.badges).sort((a, b) => b[1].earnedAt.localeCompare(a[1].earnedAt));
  return e[0]?.[0] ?? null;
}
