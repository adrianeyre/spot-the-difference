import { describe, expect, it } from 'vitest';
import { emptySave, type LevelRecord, type SaveData } from '../persistence/schema';
import { scoreLevel, type Stars } from '../game/scoring';
import { recordCompletion } from '../progress/progression';
import {
  BADGE_GROUPS,
  BADGES,
  BADGES_BY_ID,
  evaluateBadges,
  hasUnseenBadges,
  isMet,
  latestBadge,
  markBadgesSeen,
} from './badges';
import { EMBLEMS } from './emblems';

const rec = (over: Partial<LevelRecord> = {}): LevelRecord => ({
  completed: true,
  bestScore: 900,
  stars: 2,
  fingerprint: 'fp',
  fewestMisses: 1,
  fastestSeconds: 40,
  ...over,
});

/** A save with levels 1..n completed, each customised by `f`. */
function withLevels(n: number, f: (l: number) => Partial<LevelRecord> = () => ({})): SaveData {
  const s = emptySave(1);
  const levels: SaveData['levels'] = {};
  for (let l = 1; l <= n; l++) levels[l] = rec(f(l));
  return { ...s, levels, highestUnlocked: Math.min(200, n + 1) };
}

const badge = (id: string) => {
  const b = BADGES_BY_ID.get(id);
  if (!b) throw new Error(`no badge ${id}`);
  return b;
};

describe('badge catalogue (BG1, BG2)', () => {
  it('has 32 badges in six groups with unique ids (24 Classic, 8 Perspective)', () => {
    expect(BADGES).toHaveLength(32);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(32);
    const counts = Object.fromEntries(
      BADGE_GROUPS.map((g) => [g.id, BADGES.filter((b) => b.group === g.id).length]),
    );
    expect(counts).toEqual({
      tier: 4,
      mastery: 4,
      milestone: 6,
      skill: 6,
      score: 4,
      perspective: 8,
    });
  });

  it('gives every badge a material, criteria and a known emblem', () => {
    for (const b of BADGES) {
      expect(['bronze', 'silver', 'gold', 'platinum']).toContain(b.material);
      expect(b.criteria.length).toBeGreaterThan(5);
      expect(EMBLEMS[b.emblem], b.emblem).toBeDefined();
    }
  });

  it('nothing is earned on a fresh save', () => {
    expect(evaluateBadges(emptySave(1)).newlyEarned).toEqual([]);
  });
});

describe('tier completion and mastery', () => {
  it('Easy completion needs all 50 Easy levels', () => {
    expect(isMet(badge('tier-easy'), withLevels(49))).toBe(false);
    expect(badge('tier-easy').progress(withLevels(49))).toMatchObject({ current: 49, target: 50 });
    expect(isMet(badge('tier-easy'), withLevels(50))).toBe(true);
    expect(isMet(badge('tier-medium'), withLevels(50))).toBe(false);
  });

  it('each tier counts only its own levels', () => {
    const all = withLevels(200);
    for (const id of ['tier-easy', 'tier-medium', 'tier-hard', 'tier-extreme'])
      expect(isMet(badge(id), all), id).toBe(true);
    const missingOneHard = withLevels(200, (l) => (l === 120 ? { completed: false } : {}));
    expect(isMet(badge('tier-hard'), missingOneHard)).toBe(false);
    expect(isMet(badge('tier-extreme'), missingOneHard)).toBe(true);
  });

  it('mastery needs 3 stars on every level in the tier', () => {
    const three = withLevels(200, () => ({ stars: 3 as Stars }));
    for (const id of ['mastery-easy', 'mastery-medium', 'mastery-hard', 'mastery-extreme'])
      expect(isMet(badge(id), three), id).toBe(true);
    const oneTwo = withLevels(200, (l) => ({ stars: (l === 77 ? 2 : 3) as Stars }));
    expect(isMet(badge('mastery-medium'), oneTwo)).toBe(false);
    expect(badge('mastery-medium').progress(oneTwo).current).toBe(49);
  });
});

describe('milestones', () => {
  it.each([1, 10, 25, 50, 100, 200])('milestone-%i needs that many completed levels', (n) => {
    expect(isMet(badge(`milestone-${n}`), withLevels(n - 1))).toBe(false);
    expect(isMet(badge(`milestone-${n}`), withLevels(n))).toBe(true);
  });
});

describe('skill', () => {
  it('first perfect level', () => {
    expect(isMet(badge('skill-perfect'), withLevels(5))).toBe(false);
    expect(
      isMet(
        badge('skill-perfect'),
        withLevels(5, (l) => (l === 3 ? { fewestMisses: 0 } : {})),
      ),
    ).toBe(true);
  });

  it('10 different perfect levels', () => {
    const nine = withLevels(20, (l) => (l <= 9 ? { fewestMisses: 0 } : {}));
    expect(isMet(badge('skill-perfect-10'), nine)).toBe(false);
    const ten = withLevels(20, (l) => (l <= 10 ? { fewestMisses: 0 } : {}));
    expect(isMet(badge('skill-perfect-10'), ten)).toBe(true);
  });

  it('a level under 25% of par time', () => {
    // Easy par is 60 s, so under 15 s qualifies; Medium par 90 s, so under 22.5 s.
    expect(
      isMet(
        badge('skill-quick'),
        withLevels(1, () => ({ fastestSeconds: 15 })),
      ),
    ).toBe(false);
    expect(
      isMet(
        badge('skill-quick'),
        withLevels(1, () => ({ fastestSeconds: 14.9 })),
      ),
    ).toBe(true);
    const medium = withLevels(60, (l) => ({ fastestSeconds: l === 60 ? 22 : 50 }));
    expect(isMet(badge('skill-quick'), medium)).toBe(true);
  });

  it('a perfect Extremely Hard level', () => {
    const perfectEasy = withLevels(160, (l) => ({ fewestMisses: l === 5 ? 0 : 2 }));
    expect(isMet(badge('skill-perfect-extreme'), perfectEasy)).toBe(false);
    const perfectExtreme = withLevels(160, (l) => ({ fewestMisses: l === 155 ? 0 : 2 }));
    expect(isMet(badge('skill-perfect-extreme'), perfectExtreme)).toBe(true);
  });

  it('3 stars on 5 consecutive levels', () => {
    const broken = withLevels(10, (l) => ({ stars: (l === 4 ? 2 : 3) as Stars }));
    // 1–3 and 5–10: the 5–10 run is 6 long.
    expect(isMet(badge('skill-star-streak'), broken)).toBe(true);
    const short = withLevels(10, (l) => ({ stars: (l % 4 === 0 ? 2 : 3) as Stars }));
    expect(isMet(badge('skill-star-streak'), short)).toBe(false);
    expect(badge('skill-star-streak').progress(short).current).toBe(3);
  });

  it('zero misses across 10 consecutive completions', () => {
    const result = (misses: number) =>
      scoreLevel({ finds: 3, misses, elapsedSeconds: 30, parTimeSeconds: 60, differences: 3 });
    let s = emptySave(1);
    for (let i = 0; i < 9; i++) s = recordCompletion(s, 1, result(0), 'fp', 1).save;
    expect(isMet(badge('skill-clean-streak'), s)).toBe(false);
    s = recordCompletion(s, 1, result(1), 'fp', 1).save; // breaks the run
    for (let i = 0; i < 9; i++) s = recordCompletion(s, 1, result(0), 'fp', 1).save;
    expect(isMet(badge('skill-clean-streak'), s)).toBe(false);
    s = recordCompletion(s, 1, result(0), 'fp', 1).save;
    expect(isMet(badge('skill-clean-streak'), s)).toBe(true);
  });

  it('the clean run is also backfilled from recent completions', () => {
    const s = {
      ...emptySave(1),
      recent: Array.from({ length: 10 }, (_, i) => ({
        level: i + 1,
        misses: 0,
        stars: 3 as const,
      })),
    };
    expect(isMet(badge('skill-clean-streak'), s)).toBe(true);
  });
});

describe('score', () => {
  it.each([
    ['score-10k', 10_000],
    ['score-50k', 50_000],
    ['score-150k', 150_000],
    ['score-300k', 300_000],
  ])('%s needs a total score of %i', (id, target) => {
    expect(
      isMet(
        badge(id),
        withLevels(1, () => ({ bestScore: target - 1 })),
      ),
    ).toBe(false);
    expect(
      isMet(
        badge(id),
        withLevels(1, () => ({ bestScore: target })),
      ),
    ).toBe(true);
    expect(
      isMet(
        badge(id),
        withLevels(2, () => ({ bestScore: target / 2 })),
      ),
    ).toBe(true);
  });
});

describe('evaluation, permanence and new indicators (BG6, BG7, BG10)', () => {
  it('awards newly met badges with a date, unseen', () => {
    const now = new Date('2026-12-06T10:00:00Z');
    const { save, newlyEarned } = evaluateBadges(withLevels(10), now);
    expect(newlyEarned).toEqual(['milestone-1', 'milestone-10']);
    expect(save.badges['milestone-10']).toEqual({
      earnedAt: '2026-12-06T10:00:00.000Z',
      seen: false,
    });
    expect(hasUnseenBadges(save)).toBe(true);
  });

  it('never re-awards or revokes, even when progress drops', () => {
    const first = evaluateBadges(withLevels(10), new Date('2026-01-01')).save;
    const again = evaluateBadges(first, new Date('2026-02-01'));
    expect(again.newlyEarned).toEqual([]);
    expect(again.save).toBe(first);
    const dropped = { ...first, levels: {} };
    expect(evaluateBadges(dropped).save.badges['milestone-10']?.earnedAt).toBe(
      '2026-01-01T00:00:00.000Z',
    );
  });

  it('backfills badges whose criteria are already met on load', () => {
    const s = withLevels(25, () => ({ fewestMisses: 0 }));
    const ids = evaluateBadges(s).newlyEarned;
    expect(ids).toEqual(
      expect.arrayContaining(['milestone-1', 'milestone-10', 'milestone-25', 'skill-perfect']),
    );
  });

  it('marks badges seen', () => {
    const s = evaluateBadges(withLevels(10)).save;
    const one = markBadgesSeen(s, ['milestone-1']);
    expect(one.badges['milestone-1']!.seen).toBe(true);
    expect(hasUnseenBadges(one)).toBe(true);
    const all = markBadgesSeen(one);
    expect(hasUnseenBadges(all)).toBe(false);
    expect(markBadgesSeen(all)).toBe(all);
  });

  it('reports the latest badge', () => {
    let s = evaluateBadges(withLevels(1), new Date('2026-01-01')).save;
    s = evaluateBadges({ ...s, levels: withLevels(10).levels }, new Date('2026-03-01')).save;
    expect(latestBadge(s)).toBe('milestone-10');
    expect(latestBadge(emptySave(1))).toBeNull();
  });
});
