import { describe, expect, it } from 'vitest';
import { emptySave, migrate, type LevelRecord, type SaveData } from '../persistence/schema';
import { scoreLevel, type Stars } from '../game/scoring';
import { recordCompletion } from '../progress/progression';
import { isUnlocked } from '../avatar/config';
import { OPTIONS as AVATAR_OPTIONS } from '../avatar/catalogue';
import { BADGE_GROUPS, BADGES, BADGES_BY_ID, evaluateBadges, isMet } from './badges';
import { EMBLEMS } from './emblems';
import { badgeLabel, progressText } from './format';

/** Perspective mode's badges and how both modes feed the badges (PRD 0002 PBG1–PBG3). */

const rec = (over: Partial<LevelRecord> = {}): LevelRecord => ({
  completed: true,
  bestScore: 900,
  stars: 2,
  fingerprint: 'fp',
  fewestMisses: 1,
  fastestSeconds: 40,
  ...over,
});

const levelsUpTo = (n: number, f: (l: number) => Partial<LevelRecord> = () => ({})) => {
  const levels: Record<string, LevelRecord> = {};
  for (let l = 1; l <= n; l++) levels[l] = rec(f(l));
  return levels;
};

/** Classic level 10 done (so Perspective is open) and Perspective levels 1..n. */
function perspectiveSave(n: number, f?: (l: number) => Partial<LevelRecord>): SaveData {
  return {
    ...emptySave(1),
    highestUnlocked: 11,
    levels: levelsUpTo(10),
    perspective: { highestUnlocked: Math.min(200, n + 1), levels: levelsUpTo(n, f) },
  };
}

/** Classic levels 1..n, and no Perspective play. */
function classicSave(n: number, f?: (l: number) => Partial<LevelRecord>): SaveData {
  return { ...emptySave(1), highestUnlocked: Math.min(200, n + 1), levels: levelsUpTo(n, f) };
}

const badge = (id: string) => {
  const b = BADGES_BY_ID.get(id);
  if (!b) throw new Error(`no badge ${id}`);
  return b;
};

const TIERS = ['easy', 'medium', 'hard', 'extreme'] as const;
const PERSPECTIVE = BADGES.filter((b) => b.group === 'perspective');
const CLASSIC = BADGES.filter((b) => b.group !== 'perspective');

describe('the Perspective badge group (PBG2)', () => {
  it('is the last group, with tier completion ×4 then tier mastery ×4', () => {
    expect(BADGE_GROUPS.at(-1)).toEqual({ id: 'perspective', name: 'Perspective' });
    expect(PERSPECTIVE.map((b) => b.id)).toEqual([
      ...TIERS.map((t) => `perspective-tier-${t}`),
      ...TIERS.map((t) => `perspective-mastery-${t}`),
    ]);
  });

  it('uses the same material per tier as the Classic tier badges (BG2)', () => {
    for (const t of TIERS) {
      expect(badge(`perspective-tier-${t}`).material).toBe(badge(`tier-${t}`).material);
      expect(badge(`perspective-mastery-${t}`).material).toBe(badge(`mastery-${t}`).material);
    }
    expect(PERSPECTIVE.map((b) => b.material)).toEqual([
      'bronze',
      'silver',
      'gold',
      'platinum',
      'bronze',
      'silver',
      'gold',
      'platinum',
    ]);
  });

  it('gives every badge its own emblem, unlike any Classic one, within the emblem circle', () => {
    const emblems = PERSPECTIVE.map((b) => b.emblem);
    expect(new Set(emblems).size).toBe(8);
    for (const e of emblems) {
      expect(EMBLEMS[e], e).toBeDefined();
      expect(CLASSIC.some((b) => b.emblem === e)).toBe(false);
    }
    // Every coordinate pair of the viewfinder brackets stays inside a radius of about 34.
    for (const part of EMBLEMS['leaf-view']!.slice(0, 4)) {
      const nums = part.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
      const xs = nums.filter((_, i) => i % 2 === 0);
      const ys = nums.filter((_, i) => i % 2 === 1);
      expect(Math.max(...xs.map((x) => Math.abs(x - 50)))).toBeLessThanOrEqual(24);
      expect(Math.max(...ys.map((y) => Math.abs(y - 50)))).toBeLessThanOrEqual(24);
    }
  });

  it('names its badges and says how to earn them in Perspective mode', () => {
    for (const b of PERSPECTIVE) {
      expect(b.name.length).toBeGreaterThan(3);
      expect(b.criteria).toMatch(/in Perspective mode\.$/);
      expect(b.showProgress).toBe(true);
    }
    expect(new Set(BADGES.map((b) => b.name)).size).toBe(BADGES.length);
  });
});

describe('Perspective tier completion and mastery', () => {
  it('Easy completion needs all 50 Easy Perspective levels', () => {
    expect(isMet(badge('perspective-tier-easy'), perspectiveSave(49))).toBe(false);
    expect(badge('perspective-tier-easy').progress(perspectiveSave(49))).toEqual({
      current: 49,
      target: 50,
      unit: 'Perspective levels',
    });
    expect(isMet(badge('perspective-tier-easy'), perspectiveSave(50))).toBe(true);
    expect(isMet(badge('perspective-tier-medium'), perspectiveSave(50))).toBe(false);
  });

  it('each tier counts only its own Perspective levels', () => {
    const all = perspectiveSave(200);
    for (const t of TIERS) expect(isMet(badge(`perspective-tier-${t}`), all), t).toBe(true);
    const missing = perspectiveSave(200, (l) => (l === 160 ? { completed: false } : {}));
    expect(isMet(badge('perspective-tier-extreme'), missing)).toBe(false);
    expect(isMet(badge('perspective-tier-hard'), missing)).toBe(true);
  });

  it('mastery needs 3 stars on every Perspective level in the tier', () => {
    const three = perspectiveSave(200, () => ({ stars: 3 as Stars }));
    for (const t of TIERS) expect(isMet(badge(`perspective-mastery-${t}`), three), t).toBe(true);
    const one = perspectiveSave(200, (l) => ({ stars: (l === 120 ? 2 : 3) as Stars }));
    expect(isMet(badge('perspective-mastery-hard'), one)).toBe(false);
    expect(badge('perspective-mastery-hard').progress(one)).toEqual({
      current: 49,
      target: 50,
      unit: 'Perspective levels with 3 stars',
    });
  });

  it('locked badges show criteria and progress, and have accessible names (BG5, PG5)', () => {
    const save = perspectiveSave(12);
    const b = badge('perspective-tier-easy');
    expect(progressText(b.progress(save))).toBe('12 / 50 Perspective levels');
    expect(badgeLabel(b, save)).toBe(
      'Meadow Lookout, Bronze badge. Locked. Progress: 12 of 50 Perspective levels. Complete every Easy level in Perspective mode.',
    );
  });
});

describe('earned only by Perspective play (PBG1, PBG2)', () => {
  it('Classic progress never earns a Perspective badge', () => {
    const save = classicSave(200, () => ({ stars: 3 as Stars, fewestMisses: 0 }));
    for (const b of PERSPECTIVE) {
      expect(isMet(b, save), b.id).toBe(false);
      expect(b.progress(save).current, b.id).toBe(0);
    }
  });

  it('Perspective progress never moves a Classic badge, a milestone or an earned option', () => {
    const before: SaveData = { ...perspectiveSave(0), levels: {}, highestUnlocked: 1 };
    const after: SaveData = {
      ...before,
      perspective: {
        highestUnlocked: 200,
        levels: levelsUpTo(200, () => ({ stars: 3 as Stars, fewestMisses: 0, bestScore: 2000 })),
      },
    };
    for (const b of CLASSIC.filter((b) => b.id !== 'skill-clean-streak'))
      expect(b.progress(after), b.id).toEqual(b.progress(before));
    for (const o of AVATAR_OPTIONS.filter((o) => o.unlock?.kind === 'levels'))
      expect(isUnlocked(o, after), o.id).toBe(false);
  });

  it('is evaluated after a Perspective completion and revealed as newly earned (BG7, BG9)', () => {
    const save = perspectiveSave(49);
    const result = scoreLevel({
      finds: 3,
      misses: 0,
      elapsedSeconds: 30,
      parTimeSeconds: 90,
      differences: 3,
    });
    const outcome = recordCompletion(save, 50, result, 'fp', 30_000, 'perspective');
    const { newlyEarned, save: next } = evaluateBadges(outcome.save);
    expect(newlyEarned).toContain('perspective-tier-easy');
    expect(newlyEarned).not.toContain('tier-easy');
    expect(next.badges['perspective-tier-easy']?.seen).toBe(false);
  });

  it('is backfilled on load from saved Perspective progress (BG7)', () => {
    const stored = JSON.parse(JSON.stringify({ ...perspectiveSave(50), schemaVersion: 2 }));
    const { newlyEarned } = evaluateBadges(migrate(stored, 1));
    expect(newlyEarned).toEqual(expect.arrayContaining(['perspective-tier-easy']));
    expect(newlyEarned).not.toContain('perspective-mastery-easy');
  });
});

describe('lifetime counters count both modes (PBG3)', () => {
  const clean = scoreLevel({
    finds: 4,
    misses: 0,
    elapsedSeconds: 40,
    parTimeSeconds: 90,
    differences: 4,
  });

  it('finds, misses, play time and completions add up across modes', () => {
    let save = perspectiveSave(0);
    save = recordCompletion(save, 11, clean, 'fp', 40_000, 'classic').save;
    const missy = scoreLevel({
      finds: 3,
      misses: 2,
      elapsedSeconds: 50,
      parTimeSeconds: 90,
      differences: 3,
    });
    save = recordCompletion(save, 1, missy, 'fp', 50_000, 'perspective').save;
    expect(save.stats).toMatchObject({
      finds: 7,
      misses: 2,
      playTimeMs: 90_000,
      completions: 2,
    });
  });

  it('Steady Hand counts zero-miss completions in a row in either mode', () => {
    let save = perspectiveSave(0);
    for (let i = 0; i < 5; i++) {
      save = recordCompletion(save, 11 + i, clean, 'fp', 1000, 'classic').save;
      save = recordCompletion(save, 1 + i, clean, 'fp', 1000, 'perspective').save;
    }
    expect(save.stats.cleanStreakBest).toBe(10);
    expect(isMet(badge('skill-clean-streak'), save)).toBe(true);
    expect(evaluateBadges(save).newlyEarned).toContain('skill-clean-streak');
  });
});
