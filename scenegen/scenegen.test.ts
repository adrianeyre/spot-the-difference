import { describe, expect, it, vi } from 'vitest';
import { generateScene } from './generate.ts';
import { allLevelIds, parseLevelId } from './ids.ts';
import { introducedAt, levelRamp, tierOf } from './ramp.ts';
import { rampTable } from './ramp-table.ts';
import { buildSnapshot, snapshotProblems } from './snapshot.ts';
import { estimateView } from './visibility.ts';
import { hashString, stableStringify } from '../src/generator/hash.ts';
import { GENERATOR_VERSION as SVG_GENERATOR_VERSION } from '../src/generator/constants.ts';
import { LAST_SVG_GENERATOR_VERSION } from '../src/realistic/version.ts';
import snapshot from './snapshot.json' with { type: 'json' };
import {
  KIND_VIEWS,
  KINDS_BY_TIER,
  RAMP,
  GENERATOR_VERSION,
  VIEW_LADDER,
  VIEW_WIDTH,
  viewClassOf,
} from './constants.ts';
import { DIFFERENCE_KINDS, type DifferenceKind, type SceneDescription } from './types.ts';
import { CATALOGUES } from './catalogue/index.ts';
import manifest from '../render/assets/manifest.json' with { type: 'json' };
import attempts from './attempts.json' with { type: 'json' };

const all = (): SceneDescription[] =>
  allLevelIds().map((id) => {
    const { mode, level } = parseLevelId(id);
    return generateScene(mode, level);
  });

const scenes = all();
const play = (s: SceneDescription) => s.objects.filter((o) => o.role === 'play');
const tierStart = { easy: 1, medium: 51, hard: 101, extreme: 151 } as const;

describe('scene descriptions (PRD 0003 LI1, LI5, N5)', () => {
  it('are byte-identical when generated twice from scratch', async () => {
    const ids = ['classic-001', 'perspective-001', 'classic-137', 'perspective-200'];
    const first = ids.map((id) => JSON.stringify(scenes.find((s) => s.id === id)));
    vi.resetModules();
    const fresh = await import('./generate.ts');
    const second = ids.map((id) => {
      const { mode, level } = parseLevelId(id);
      return JSON.stringify(fresh.generateScene(mode, level));
    });
    expect(second).toEqual(first);
  });

  it('recompose deterministically from the next seed in a fixed sequence, as recorded (#27)', async () => {
    const recorded = Object.entries(attempts as Record<string, number>).slice(0, 5);
    expect(recorded.length).toBeGreaterThan(0);
    vi.resetModules();
    const fresh = await import('./generate.ts');
    for (const [id, attempt] of recorded) {
      const { mode, level } = parseLevelId(id);
      // A level starts from its recorded attempt, and the snapshot records it.
      const scene = generateScene(mode, level);
      expect(scene.attempt).toBe(attempt);
      expect((snapshot.levels as Record<string, string>)[id]).toBe(
        `${attempt}:${scene.fingerprint}`,
      );
      // The next composition, as a render that fails validation asks for it: the same every
      // time, and a different scene from a later seed.
      const next = generateScene(mode, level, { attempt: attempt + 1 });
      expect(JSON.stringify(fresh.generateScene(mode, level, { attempt: attempt + 1 }))).toBe(
        JSON.stringify(next),
      );
      expect(next.attempt).toBeGreaterThan(attempt);
      expect(next.fingerprint).not.toBe(scene.fingerprint);
    }
  });

  it('match the snapshot; any change needs a generator version bump', () => {
    const current = buildSnapshot();
    if (current.generatorVersion !== snapshot.generatorVersion) {
      throw new Error(
        `GENERATOR_VERSION is ${current.generatorVersion} but the snapshot is for ` +
          `${snapshot.generatorVersion}: run pnpm scenegen:snapshot and commit it.`,
      );
    }
    // A level's scene may only change with a version bump (ADR-0003), or when the render
    // pipeline recomposed it (its new attempt is then recorded in attempts.json and here).
    expect(snapshotProblems(current, snapshot)).toEqual([]);
  });

  it('GENERATOR_VERSION covers the asset set and the render settings (ADR-0003, ADR-0015)', () => {
    const current = buildSnapshot();
    expect(current.assets, 'the asset set changed: bump GENERATOR_VERSION').toBe(snapshot.assets);
    expect(current.render, 'the render settings changed: bump GENERATOR_VERSION').toBe(
      snapshot.render,
    );
  });

  it('fingerprints come from the scene description alone, not the generator version', () => {
    const s = generateScene('classic', 7);
    const { fingerprint, generatorVersion, ...scene } = s;
    // Unchanged by the version: a bump keeps best scores on levels whose scene is the same.
    expect(fingerprint).toBe(hashString(stableStringify(scene)));
    expect(fingerprint).not.toBe(hashString(stableStringify({ ...scene, generatorVersion })));
    // ...and changed by any change to the scene.
    const moved = {
      ...scene,
      objects: scene.objects.map((o, i) => (i ? o : { ...o, x: o.x + 1 })),
    };
    expect(hashString(stableStringify(moved))).not.toBe(fingerprint);
  });

  it('every asset a scene uses is in the manifest', () => {
    const known = new Set(manifest.assets.map((a) => a.id));
    const missing = new Set(scenes.flatMap((s) => s.assets.filter((a) => !known.has(a))));
    expect([...missing]).toEqual([]);
  });
});

describe('difficulty ramp (DR1, DR2)', () => {
  it('level 1 is simple in both modes: 6–10 objects, 3 large obvious differences', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const s = generateScene(mode, 1);
      expect(play(s).length).toBeGreaterThanOrEqual(6);
      expect(play(s).length).toBeLessThanOrEqual(10);
      expect(s.differences).toHaveLength(3);
      expect(s.ramp.minDifferenceFraction).toBeCloseTo(RAMP.minDifferenceFraction.from);
      expect(s.ramp.busyness).toBe(0);
      for (const d of s.differences) expect(['add', 'remove', 'swap']).toContain(d.kind);
    }
  });

  it('level 1 has large, well-separated objects on a clean background', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const s = generateScene(mode, 1);
      const objects = play(s);
      // Large: every object is at least 0.8 m tall or across.
      for (const o of objects)
        expect(Math.max(o.height, 2 * o.radius), o.kind).toBeGreaterThan(0.8);
      // Well separated: at least half a metre of clear ground between any two, and their
      // centres at least one and a half times their radii apart.
      expect(s.ramp.spacing).toBe(RAMP.spacing.from);
      for (const [i, a] of objects.entries()) {
        for (const b of objects.slice(i + 1)) {
          const apart = Math.hypot(a.x - b.x, a.y - b.y);
          expect(apart - a.radius - b.radius, `${a.kind}, ${b.kind}`).toBeGreaterThan(0.5);
          expect(apart / (a.radius + b.radius), `${a.kind}, ${b.kind}`).toBeGreaterThan(1.5);
        }
      }
      // Clean: daylight, no path, and nothing on the ground among the objects; the only
      // scenery is the ring of trees round the scene.
      expect(s.environment.dusk).toBe(false);
      expect(s.environment.path).toBeNull();
      const xs = objects.map((o) => o.x);
      const ys = objects.map((o) => o.y);
      const among = s.objects.filter(
        (o) =>
          o.role === 'scenery' &&
          o.x > Math.min(...xs) - 1 &&
          o.x < Math.max(...xs) + 1 &&
          o.y > Math.min(...ys) - 1 &&
          o.y < Math.max(...ys) + 1,
      );
      expect(among.map((o) => o.kind)).toEqual([]);
    }
  });

  it('level 1’s differences are large and obvious in both views', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const s = generateScene(mode, 1);
      const smallest = RAMP.minDifferenceFraction.from * VIEW_WIDTH;
      for (const cam of [s.views.original, s.views.altered]) {
        const seen = [s.objects, s.altered].map((state) => estimateView(cam, state));
        for (const d of s.differences) {
          expect(d.strength).toBe(1);
          const ids = d.change.op === 'swap' ? [d.objectId, d.change.object.id] : [d.objectId];
          // The changed region: the object (or what replaces it) in whichever image shows it.
          const size = Math.max(
            ...seen.flatMap((m) =>
              ids.map((id) => {
                const b = m.get(id)?.bounds;
                return b ? Math.max(b.w, b.h) : 0;
              }),
            ),
          );
          expect(size, `${s.id} ${d.kind}`).toBeGreaterThanOrEqual(smallest);
        }
      }
    }
  });

  it('lists every level’s parameters, taken from the tunable constants', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const rows = rampTable(mode);
      expect(rows.map((r) => r.level)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
      for (const row of rows) {
        const r = levelRamp(row.level, mode);
        expect(row).toMatchObject({
          mode,
          tier: r.tier,
          theme: r.theme,
          differences: r.differences,
          objects: r.objects,
          busyness: r.busyness,
        });
        // To a tenth of a percent.
        expect(Math.abs(row.smallestPercent - r.minDifferenceFraction * 100)).toBeLessThan(0.051);
      }
      const [first, last] = [rows[0]!, rows[199]!];
      expect(first).toMatchObject({ differences: RAMP.differences.from, busyness: 0 });
      expect(first.objects).toBe(RAMP.objects.from);
      expect(first.smallestPercent).toBe(RAMP.minDifferenceFraction.from * 100);
      expect(last).toMatchObject({ differences: RAMP.differences.to, objects: RAMP.objects.to });
      expect(last.smallestPercent).toBe(RAMP.minDifferenceFraction.to * 100);
      expect(last.busyness).toBe(RAMP.busyness.to);
    }
  });

  it('climbs smoothly to level 200', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      let prev = levelRamp(1, mode);
      for (let level = 2; level <= 200; level++) {
        const r = levelRamp(level, mode);
        expect(r.differences).toBeGreaterThanOrEqual(prev.differences);
        expect(r.differences - prev.differences).toBeLessThanOrEqual(1);
        expect(r.objects).toBeGreaterThanOrEqual(prev.objects);
        expect(r.minDifferenceFraction).toBeLessThanOrEqual(prev.minDifferenceFraction);
        expect(r.busyness).toBeGreaterThanOrEqual(prev.busyness);
        // Smoothly: no level jumps ahead of its neighbour.
        expect(r.objects - prev.objects).toBeLessThanOrEqual(2);
        // The smallest difference shrinks by the same ratio at every level (to its rounding).
        const step = (RAMP.minDifferenceFraction.to / RAMP.minDifferenceFraction.from) ** (1 / 199);
        expect(
          Math.abs(r.minDifferenceFraction - prev.minDifferenceFraction * step),
        ).toBeLessThanOrEqual(0.0001);
        expect(r.busyness - prev.busyness).toBeLessThanOrEqual(0.01);
        prev = r;
      }
      expect(prev.differences).toBe(RAMP.differences.to);
      expect(prev.objects).toBeCloseTo(RAMP.objects.to, -1);
      expect(prev.minDifferenceFraction).toBeCloseTo(RAMP.minDifferenceFraction.to);
    }
  });

  it('every level has its ramp’s number of differences and objects', () => {
    for (const s of scenes) {
      expect(s.differences, s.id).toHaveLength(s.ramp.differences);
      expect(play(s), s.id).toHaveLength(s.ramp.objects);
    }
  });

  it('backgrounds grow busier tier by tier in every theme', () => {
    const tiers = ['easy', 'medium', 'hard', 'extreme'] as const;
    for (const mode of ['classic', 'perspective'] as const) {
      for (const theme of Object.keys(CATALOGUES)) {
        const scenery = tiers.map((tier) => {
          const own = scenes.filter((s) => s.mode === mode && s.theme === theme && s.tier === tier);
          const counts = own.map((s) => s.objects.filter((o) => o.role === 'scenery').length);
          return counts.reduce((a, b) => a + b, 0) / counts.length;
        });
        for (let i = 1; i < tiers.length; i++) {
          expect(scenery[i], `${mode} ${theme} ${tiers[i]}`).toBeGreaterThan(scenery[i - 1]!);
        }
      }
    }
    // Paths cross only busier scenes, never the plain early ones.
    for (const s of scenes) if (s.environment.path) expect(s.ramp.busyness).toBeGreaterThan(0.1);
  });
});

describe('difference kinds (DR3, DR4)', () => {
  const allowed = (level: number) => {
    const tiers = ['easy', 'medium', 'hard', 'extreme'] as const;
    const upTo = tiers.slice(0, tiers.indexOf(tierOf(level).id) + 1);
    return new Set<DifferenceKind>(upTo.flatMap((t) => KINDS_BY_TIER[t]));
  };

  it('groups the kinds by tier as DR3 does, listed from blatant to subtle', () => {
    expect(Object.keys(KINDS_BY_TIER)).toEqual(['easy', 'medium', 'hard', 'extreme']);
    const groups = Object.values(KINDS_BY_TIER).map((kinds) => [...kinds].sort());
    expect(groups).toEqual([
      ['add', 'colour-large', 'remove', 'swap'],
      ['move', 'rotate', 'scale'],
      ['colour-small', 'material', 'texture'],
      ['detail', 'light', 'reflection', 'shadow'],
    ]);
    // DIFFERENCE_KINDS runs through the tiers in order.
    const tierOfKind = (k: DifferenceKind) =>
      Object.values(KINDS_BY_TIER).findIndex((kinds) => kinds.includes(k));
    const order = DIFFERENCE_KINDS.map(tierOfKind);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).not.toContain(-1);
  });

  it('introduces each tier’s kinds over its first two levels only', () => {
    for (const [tier, kinds] of Object.entries(KINDS_BY_TIER)) {
      const first = tierStart[tier as keyof typeof tierStart];
      expect([...introducedAt(first), ...introducedAt(first + 1)].sort()).toEqual(
        [...kinds].sort(),
      );
    }
    const introduced = Array.from({ length: 200 }, (_, i) => introducedAt(i + 1)).flat();
    expect(introduced.sort()).toEqual([...DIFFERENCE_KINDS].sort());
  });

  it('uses kinds in tier order: none before the start of its tier', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const firstUse = (kind: DifferenceKind) =>
        scenes.find((s) => s.mode === mode && s.differences.some((d) => d.kind === kind))!.level;
      const tiers = Object.values(KINDS_BY_TIER);
      for (let i = 1; i < tiers.length; i++) {
        const earlier = Math.max(...tiers[i - 1]!.map(firstUse));
        const later = Math.min(...tiers[i]!.map(firstUse));
        expect(later, mode).toBeGreaterThan(earlier);
      }
    }
  });

  it('uses only kinds from this and earlier tiers', () => {
    for (const s of scenes)
      for (const d of s.differences) expect(allowed(s.level).has(d.kind), s.id).toBe(true);
  });

  it('introduces each kind at the start of its tier, in its easy form', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      for (const [tier, kinds] of Object.entries(KINDS_BY_TIER)) {
        for (const kind of kinds) {
          const first = scenes.find(
            (s) => s.mode === mode && s.differences.some((d) => d.kind === kind),
          )!;
          // Within the first two levels of its tier (a tier may bring more kinds than an
          // early level has differences).
          expect(first.level, `${mode} ${kind}`).toBeGreaterThanOrEqual(
            tierStart[tier as keyof typeof tierStart],
          );
          expect(first.level, `${mode} ${kind}`).toBeLessThanOrEqual(
            tierStart[tier as keyof typeof tierStart] + 1,
          );
          const d = first.differences.find((x) => x.kind === kind)!;
          expect(d.strength).toBeGreaterThan(0.95);
        }
      }
    }
  });

  it('never uses a kind where one of the views can’t show it', () => {
    for (const s of scenes)
      for (const d of s.differences) {
        expect(KIND_VIEWS[d.kind], `${s.id} ${d.kind}`).toContain(s.views.original.viewClass);
        expect(KIND_VIEWS[d.kind], `${s.id} ${d.kind}`).toContain(s.views.altered.viewClass);
      }
  });

  it('every kind declares its views', () => {
    for (const k of DIFFERENCE_KINDS) expect(KIND_VIEWS[k].length).toBeGreaterThan(0);
  });

  it('keeps kinds an overhead view can’t show out of overhead levels', () => {
    // A pattern on an upright face, or a reflection in a puddle, can't be seen from above.
    const hidden = DIFFERENCE_KINDS.filter((k) => !KIND_VIEWS[k].includes('overhead'));
    expect(hidden.sort()).toEqual(['reflection', 'texture']);
    const overhead = scenes.filter((s) => s.views.altered.viewClass === 'overhead');
    expect(overhead.length).toBeGreaterThan(20);
    for (const s of overhead)
      for (const d of s.differences) expect(hidden, s.id).not.toContain(d.kind);
    // ...while the same kinds are used in the tiers' other views.
    const late = scenes.filter((s) => s.mode === 'perspective' && s.level > 150);
    for (const k of hidden)
      expect(
        late.some((s) => s.differences.some((d) => d.kind === k)),
        k,
      ).toBe(true);
  });
});

describe('the ramp and the snapshots (ADR-0003)', () => {
  it('a change to the ramp’s constants changes the scenes, so it needs a version bump', async () => {
    // Early levels, where one more object at level 1 changes the count.
    const ids = ['classic-001', 'classic-002', 'perspective-001'];
    expect(snapshotProblems(buildSnapshot(ids), snapshot)).toEqual([]);
    vi.resetModules();
    vi.doMock('./constants.ts', async (importOriginal) => {
      const actual = await importOriginal<typeof import('./constants.ts')>();
      return {
        ...actual,
        RAMP: { ...actual.RAMP, objects: { ...actual.RAMP.objects, from: 9 } },
      };
    });
    try {
      const ramp = await import('./ramp.ts');
      expect(ramp.levelRamp(1, 'classic').objects).toBe(9);
      const { buildSnapshot: rebuild } = await import('./snapshot.ts');
      const retuned = rebuild(ids);
      // Every level's scene moved with the ramp, and the snapshot test says so...
      expect(snapshotProblems(retuned, snapshot)).toEqual(
        ids.map((id) => `${id}: scene changed without a GENERATOR_VERSION bump`),
      );
      // ...until the version is bumped and the snapshot rewritten for it.
      const bumped = { ...retuned, generatorVersion: retuned.generatorVersion + 1 };
      expect(snapshotProblems(bumped, snapshot)).toHaveLength(1);
      expect(snapshotProblems(bumped, snapshot)[0]).toMatch(/run pnpm scenegen:snapshot/);
      expect(snapshotProblems(bumped, bumped)).toEqual([]);
    } finally {
      vi.doUnmock('./constants.ts');
      vi.resetModules();
    }
  });
});

describe('views (PRD 0002 V3, ADR-0014 amended)', () => {
  it('the Original camera is always straight on', () => {
    for (const s of scenes) {
      expect(s.views.original.yaw).toBe(0);
      expect(s.views.original.viewClass).toBe('front');
    }
  });

  it('Classic levels show the Altered image from the same camera', () => {
    for (const s of scenes.filter((x) => x.mode === 'classic'))
      expect(s.views.altered).toEqual(s.views.original);
  });

  it('Perspective views follow the ladder for their tier', () => {
    const per = scenes.filter((x) => x.mode === 'perspective');
    for (const s of per) {
      const cam = s.views.altered;
      const ladder = VIEW_LADDER[s.tier];
      // Straight down, a deep scene is turned a quarter so it fills the picture's width.
      const quarter = cam.pitch >= 80 && Math.abs(cam.yaw) >= 89.5;
      const turn = quarter ? Math.abs(cam.yaw) - 90 : Math.abs(cam.yaw);
      const fits = ladder.some(
        (m) =>
          turn >= Math.min(m.yaw.from, m.yaw.to) - 0.5 &&
          turn <= Math.max(m.yaw.from, m.yaw.to) + 0.5 &&
          (m.pitch === null
            ? Math.abs(cam.pitch - s.views.original.pitch) < 0.5
            : cam.pitch >= m.pitch.from - 0.5 && cam.pitch <= m.pitch.to + 0.5),
      );
      expect(fits, `${s.id} yaw ${cam.yaw} pitch ${cam.pitch}`).toBe(true);
      expect(cam.viewClass).toBe(viewClassOf(cam.yaw, cam.pitch));
    }
    const classes = (tier: string) =>
      new Set(per.filter((s) => s.tier === tier).map((s) => s.views.altered.viewClass));
    expect(classes('easy')).toEqual(new Set(['turned']));
    expect(classes('medium').has('overhead')).toBe(false);
    expect(classes('hard').has('overhead')).toBe(true);
    expect(classes('extreme').has('overhead')).toBe(true);
    expect(classes('extreme').has('behind')).toBe(true);
    const ext = per.filter((s) => s.tier === 'extreme');
    const overheadOrBehind = ext.filter((s) =>
      ['overhead', 'behind'].includes(s.views.altered.viewClass),
    );
    expect(overheadOrBehind.length / ext.length).toBeGreaterThan(0.6);
  });

  it('Extremely Hard levels see every theme from overhead and from behind, in the ladder’s mix', () => {
    const ext = scenes.filter((s) => s.mode === 'perspective' && s.tier === 'extreme');
    for (const theme of Object.keys(CATALOGUES))
      for (const cls of ['overhead', 'behind'])
        expect(
          ext.some((s) => s.theme === theme && s.views.altered.viewClass === cls),
          `${theme} ${cls}`,
        ).toBe(true);
    // Overhead and from behind each weigh 0.42–0.45 on the ladder: neither crowds out the other.
    const share = (cls: string) =>
      ext.filter((s) => s.views.altered.viewClass === cls).length / ext.length;
    expect(share('overhead')).toBeGreaterThan(0.25);
    expect(share('behind')).toBeGreaterThan(0.25);
  });

  it('a recomposed level keeps its move on the ladder (from behind stays from behind)', () => {
    const per = scenes.filter((s) => s.mode === 'perspective');
    const pick = (cls: string) =>
      per
        .filter((s) => s.views.altered.viewClass === cls)
        .sort((a, b) => a.attempt - b.attempt)[0]!;
    for (const s of [pick('behind'), pick('overhead'), pick('side')]) {
      const next = generateScene('perspective', s.level, { attempt: s.attempt + 1 });
      expect(next.fingerprint).not.toBe(s.fingerprint);
      expect(next.views.altered.viewClass, s.id).toBe(s.views.altered.viewClass);
    }
  });
});

describe('Park (issue #30)', () => {
  it('the Park catalogue is final', () => {
    expect(CATALOGUES.park.final).toBe(true);
  });
  it('Extremely Hard Park scenes are busy: about 120 objects', () => {
    const s = generateScene('classic', 196);
    expect(s.theme).toBe('park');
    expect(play(s).length).toBeGreaterThanOrEqual(100);
    expect(s.objects.length).toBeGreaterThan(play(s).length);
  });
});

describe('Underwater (issue #34)', () => {
  const underwater = scenes.filter((s) => s.theme === 'underwater');

  it('the Underwater catalogue is final, with its own models', () => {
    const cat = CATALOGUES.underwater;
    expect(cat.final).toBe(true);
    const parkAssets = new Set(CATALOGUES.park.kinds.map((k) => k.asset));
    const own = cat.kinds.filter((k) => !parkAssets.has(k.asset));
    // Only people are shared with the Park (as divers); everything else is the sea's own.
    expect(cat.kinds.length - own.length).toBe(1);
  });

  it('Easy Underwater levels start simple: 6–10 objects (DR1)', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const first = underwater.filter((s) => s.mode === mode).sort((a, b) => a.level - b.level)[0]!;
      expect(first.tier).toBe('easy');
      expect(play(first).length).toBeGreaterThanOrEqual(6);
      expect(play(first).length).toBeLessThanOrEqual(10);
    }
  });

  it('Extremely Hard Underwater scenes are busy: about 120 objects (DR2)', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const s = generateScene(mode, 200);
      expect(s.theme).toBe('underwater');
      expect(play(s).length).toBeGreaterThanOrEqual(110);
      expect(s.objects.length).toBeGreaterThan(play(s).length);
    }
  });

  it('every Underwater scene is in water that hazes more as scenes get busier (AD4)', () => {
    for (const s of scenes) {
      if (s.theme !== 'underwater') {
        expect(s.environment.water, s.id).toBeUndefined();
        continue;
      }
      const w = s.environment.water!;
      expect(w.surface).toBeGreaterThanOrEqual(9);
      expect(w.surface).toBeLessThanOrEqual(14);
      expect(w.haze).toBeCloseTo(0.012 + (0.022 - 0.012) * s.ramp.busyness, 3);
      expect(s.assets).toContain('proc:water');
      expect(s.environment.path).toBeNull();
    }
  });

  it('keeps its beacons lit in the evening: a lit one never changes (V6)', () => {
    let evenings = 0;
    for (const s of underwater.filter((x) => x.environment.dusk)) {
      evenings++;
      const lit = (objects: typeof s.objects) => objects.filter((o) => o.lit);
      expect(lit(s.objects).length, s.id).toBeGreaterThan(0);
      expect(lit(s.altered), s.id).toEqual(lit(s.objects));
    }
    expect(evenings).toBeGreaterThan(0);
  });

  it('has no reflection differences and no puddles: there is no still water to reflect in', () => {
    for (const s of underwater) {
      expect(s.differences.map((d) => d.kind)).not.toContain('light');
      expect(s.differences.map((d) => d.kind)).not.toContain('reflection');
      expect(s.objects.map((o) => o.kind)).not.toContain('puddle');
    }
  });

  it('never swaps one metal finish for another: both mirror the dark water alike (LI7)', () => {
    const metals = ['painted-metal', 'brushed-metal', 'bronze'];
    let material = 0;
    for (const s of underwater) {
      for (const d of s.differences) {
        if (d.change.op !== 'material') continue;
        material++;
        expect(metals.includes(d.change.from) && metals.includes(d.change.to), s.id).toBe(false);
      }
    }
    // Enough material differences to exercise the rule; the exact count follows the
    // compositions recorded in scenegen/attempts.json, so it moves when a level is recomposed.
    expect(material).toBeGreaterThanOrEqual(5);
  });

  it('its people are divers in wetsuits, with fins and a tank (AD2, AD4)', () => {
    const people = underwater.flatMap((s) => [...s.objects, ...s.altered]).filter((o) => o.person);
    expect(people.length).toBeGreaterThan(50);
    for (const o of people) {
      expect(o.kind).toBe('diver');
      expect(o.person!.wetsuit?.tank).toMatch(/^#[0-9a-f]{6}$/);
      expect(o.person!.skirt).toBe(false);
      expect(o.person!.pose).toBe('stand');
    }
    for (const s of underwater) {
      if (s.objects.some((o) => o.person)) expect(s.assets).toContain('proc:dive-gear');
    }
    // Nobody else wears one.
    for (const s of scenes.filter((x) => x.theme !== 'underwater'))
      for (const o of s.objects) expect(o.person?.wetsuit, s.id).toBeUndefined();
  });

  it('recolours divers and sea fans only in Classic mode: Perspective measures them too faint (LI7)', () => {
    const recoloured = { classic: 0, perspective: 0 };
    for (const s of underwater) {
      for (const d of s.differences) {
        if (d.change.op !== 'colour') continue;
        const { kind } = s.objects.find((o) => o.id === d.objectId)!;
        if (kind === 'diver' || kind === 'sea-fan') recoloured[s.mode]++;
      }
    }
    expect(recoloured.perspective).toBe(0);
    expect(recoloured.classic).toBeGreaterThan(0);
  });

  it('uses every kind of reef life, wreck and statue across its levels', () => {
    const used = new Set(underwater.flatMap((s) => play(s).map((o) => o.kind)));
    for (const k of CATALOGUES.underwater.kinds) expect(used.has(k.id), k.id).toBe(true);
  });
});

it('the renderer knows every detail part the generator can add', async () => {
  const { readFileSync } = await import('node:fs');
  const { PART_SIZE } = await import('./catalogue/index.ts');
  const py = readFileSync('render/blender/scene.py', 'utf8');
  const order = /PART_ORDER = \[([^\]]*)\]/.exec(py)![1]!;
  const known = [...order.matchAll(/"(\w+)"/g)].map((m) => m[1]);
  expect(new Set(known)).toEqual(new Set(Object.keys(PART_SIZE)));
  // Each part's pass index is id × 16 + its place in the order (scene.part_index).
  expect(known.length).toBeLessThanOrEqual(16);
});

describe('Farm (issue #33)', () => {
  const farmLevels = (mode: 'classic' | 'perspective') =>
    scenes.filter((s) => s.mode === mode && s.theme === 'farm');

  it('the Farm catalogue is final', () => {
    expect(CATALOGUES.farm.final).toBe(true);
  });

  it('Easy Farm levels start with 6–10 large objects (DR1)', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const first = farmLevels(mode)[0]!;
      expect(first.level).toBe(4);
      expect(play(first).length).toBeGreaterThanOrEqual(6);
      expect(play(first).length).toBeLessThanOrEqual(10);
      // Every object is large (at least 0.8 m tall or across): small props arrive from Medium.
      const size = (o: { height: number; radius: number }) => Math.max(o.height, 2 * o.radius);
      expect(Math.min(...play(first).map(size))).toBeGreaterThanOrEqual(0.8);
    }
  });

  it('Extremely Hard Farm scenes are busy: about 120 objects (DR2)', () => {
    const s = generateScene('classic', 199);
    expect(s.theme).toBe('farm');
    expect(play(s).length).toBeGreaterThanOrEqual(110);
    expect(s.objects.length).toBeGreaterThan(play(s).length);
  });

  it('Farm scenes are farmyards: livestock, bales and machinery, with people', () => {
    const own = new Set(CATALOGUES.farm.kinds.map((k) => k.id));
    const used = new Set(
      [...farmLevels('classic'), ...farmLevels('perspective')].flatMap((s) =>
        play(s).map((o) => o.kind),
      ),
    );
    expect([...used].filter((k) => !own.has(k))).toEqual([]);
    for (const kind of ['cow', 'sheep', 'pig', 'hen', 'round-bale', 'tractor', 'person']) {
      expect(used.has(kind), kind).toBe(true);
    }
  });

  it('metal only changes to a finish that shows: never a trough to bare steel, or mid-toned paint (LI7)', () => {
    let checked = 0;
    for (const s of [...farmLevels('classic'), ...farmLevels('perspective')]) {
      for (const d of s.differences) {
        if (d.change.op !== 'material' || !d.change.from.endsWith('metal')) continue;
        const o = s.objects.find((p) => p.id === d.objectId)!;
        checked++;
        if (o.kind === 'trough') expect(d.change.to, s.id).not.toBe('brushed-metal');
        expect(['#8a9096', '#d9661f', '#b83a2e'], `${s.id} ${o.kind}`).not.toContain(o.color);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('every procedural Farm model is built by the renderer and can be tinted', async () => {
    const { readFileSync } = await import('node:fs');
    const farmPy = readFileSync('render/blender/farm.py', 'utf8');
    const materialsPy = readFileSync('render/blender/materials.py', 'utf8');
    const cat = CATALOGUES.farm;
    const procedural = new Set(
      [...cat.kinds, ...cat.backdrop, ...cat.clutter]
        .map((k) => k.asset)
        .filter((a) => a.startsWith('proc:') && !['proc:person', 'proc:puddle'].includes(a)),
    );
    for (const asset of procedural) {
      expect(farmPy, asset).toContain(`"${asset}":`);
      expect(materialsPy, asset).toContain(`"${asset}":`);
    }
  });
});

it('the generator version is the one the snapshot records', () => {
  expect(GENERATOR_VERSION).toBe(snapshot.generatorVersion);
});

it('the generator version is above the SVG levels’ (PRD 0003 RO2)', () => {
  // Saves from the SVG levels are recognised by their version, so this must stay above it.
  expect(GENERATOR_VERSION).toBeGreaterThan(LAST_SVG_GENERATOR_VERSION);
  expect(LAST_SVG_GENERATOR_VERSION).toBe(SVG_GENERATOR_VERSION);
});

it('the generator’s material colours match the renderer’s presets', async () => {
  const { readFileSync } = await import('node:fs');
  const { MATERIAL_ALBEDO } = await import('./generate.ts');
  const py = readFileSync('render/blender/materials.py', 'utf8');
  for (const [preset, color] of Object.entries(MATERIAL_ALBEDO)) {
    const m = new RegExp(`"${preset}": \\{"color": (None|"(#[0-9a-f]{6})")`).exec(py);
    expect(m, preset).not.toBeNull();
    expect(m![2] ?? null, preset).toBe(color);
  }
});

describe('Park colour and material changes (LI7, #30)', () => {
  const park = scenes.filter((s) => s.theme === 'park');
  const foliage = new Set(['oak', 'young-tree', 'shrub']);

  it('never recolours foliage, which keeps its seasonal colours scene to scene', () => {
    const colours = new Set<string>();
    for (const s of park) {
      for (const o of s.objects) if (foliage.has(o.kind) && o.color) colours.add(o.color);
      for (const d of s.differences) {
        if (d.change.op !== 'colour') continue;
        const o = s.objects.find((x) => x.id === d.objectId)!;
        expect(foliage.has(o.kind), `${s.id}: ${o.kind}`).toBe(false);
      }
    }
    expect(colours.size).toBeGreaterThan(3);
    // City's street trees are Park's young tree, still recolourable there.
    const city = CATALOGUES.city.kinds.find((k) => k.name === 'street tree')!;
    expect(city.recolour).toBeUndefined();
  });

  it('plans every material swap at 1.3 times the usual margin, never on the coffee cart', async () => {
    const { MATERIAL_ALBEDO } = await import('./generate.ts');
    const { relativeLuminance } = await import('./color.ts');
    const { MIN_LUMINANCE_DELTA } = await import('./constants.ts');
    let material = 0;
    for (const s of park) {
      for (const d of s.differences) {
        if (d.change.op !== 'material') continue;
        material++;
        const o = s.objects.find((x) => x.id === d.objectId)!;
        // A coffee cart turned bare wood measured under 0.08 in 30 of 35 renders.
        expect(o.kind, s.id).not.toBe('coffee-cart');
        const albedo = (m: keyof typeof MATERIAL_ALBEDO) => MATERIAL_ALBEDO[m] ?? o.color!;
        const shift = Math.abs(
          relativeLuminance(albedo(d.change.from)) - relativeLuminance(albedo(d.change.to)),
        );
        expect(shift, `${s.id}: ${o.kind}`).toBeGreaterThanOrEqual(
          MIN_LUMINANCE_DELTA * 2.75 * 1.3,
        );
      }
    }
    expect(material).toBeGreaterThanOrEqual(5);
  });
});

describe('City, Beach, Farm and Underwater shadow, reflection and lamp-light room (L10, #31–#34)', () => {
  it.each(['city', 'beach', 'farm', 'underwater'])(
    '%s plans the renderer’s whole neighbourhood round their objects, clear of every other difference',
    async (theme) => {
      const { rectsOverlap } = await import('./visibility.ts');
      const { hitRect, NEIGHBOURHOOD } = await import('./generate.ts');
      const reach = new Set(['shadow', 'reflection', 'light']);
      let checked = 0;
      for (const s of scenes.filter((x) => x.theme === theme)) {
        for (const cam of [s.views.original, s.views.altered]) {
          const est = estimateView(cam, s.objects);
          for (const a of s.differences) {
            if (!reach.has(a.kind)) continue;
            const ba = est.get(a.objectId)?.bounds;
            if (!ba) continue;
            const g = Math.max(NEIGHBOURHOOD.factor * Math.max(ba.w, ba.h), NEIGHBOURHOOD.least);
            const room = { x: ba.x - g, y: ba.y - g, w: ba.w + 2 * g, h: ba.h + 2 * g };
            for (const b of s.differences) {
              if (b === a) continue;
              const bb = est.get(b.objectId)?.bounds;
              if (!bb) continue;
              checked++;
              expect(
                rectsOverlap(hitRect(room), hitRect(bb)),
                `${s.id}: ${a.kind} ${a.id} and ${b.kind} ${b.id}`,
              ).toBe(false);
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(100);
    },
  );

  it('is the neighbourhood the renderer measures in (render_level.py near)', async () => {
    const { readFileSync } = await import('node:fs');
    const { NEIGHBOURHOOD } = await import('./generate.ts');
    const py = readFileSync('render/blender/render_level.py', 'utf8');
    expect(py).toContain('W, H = 800, 600');
    expect(py).toContain(
      `grow = max(${NEIGHBOURHOOD.least}, int(${NEIGHBOURHOOD.factor} * max(bx["w"], bx["h"])))`,
    );
  });

  it('every theme but the Park plans it, whose scenes are unchanged', () => {
    for (const [id, cat] of Object.entries(CATALOGUES)) {
      expect(cat.planNeighbourhood, id).toBe(id === 'park' ? undefined : true);
    }
  });
});

describe('Beach (issue #32)', () => {
  const beach = scenes.filter((s) => s.theme === 'beach');
  const DIM_ONLY = ['beach', 'farm', 'underwater'];
  const lampThemes = scenes.filter((s) => DIM_ONLY.includes(s.theme));

  it('the Beach catalogue is final', () => {
    expect(CATALOGUES.beach.final).toBe(true);
  });

  it('Easy Beach levels start with 6–10 large objects (DR1)', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      const n = play(generateScene(mode, 3)).length;
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(10);
    }
  });

  it('Extremely Hard Beach scenes are busy: about 120 objects (DR2)', () => {
    for (const mode of ['classic', 'perspective'] as const) {
      expect(play(generateScene(mode, 198)).length).toBeGreaterThanOrEqual(110);
    }
  });

  it('never recolours the scrub trees’ foliage (LI7)', () => {
    for (const s of beach) {
      for (const d of s.differences) {
        if (d.change.op !== 'colour') continue;
        const o = s.objects.find((p) => p.id === d.objectId)!;
        expect(o.kind, `${s.id} difference ${d.id}`).not.toBe('scrub-tree');
      }
    }
  });

  it('a lit lamp only ever goes out: nothing else shifts its light (V6), on the Beach, the Farm or the seabed', () => {
    let lit = 0;
    for (const s of lampThemes) {
      lit += s.objects.filter((o) => o.lit).length;
      for (const d of s.differences) {
        if (d.kind === 'light') continue;
        const o = s.objects.find((p) => p.id === d.objectId);
        expect(o?.lit ?? false, `${s.id}: ${d.kind} ${d.id}`).toBe(false);
      }
    }
    expect(lit).toBeGreaterThan(0);
    for (const [id, cat] of Object.entries(CATALOGUES)) {
      expect(cat.litLampsOnlyDim, id).toBe(DIM_ONLY.includes(id) ? true : undefined);
    }
  });
});
