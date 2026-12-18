import { describe, expect, it, vi } from 'vitest';
import { generateScene } from './generate.ts';
import { allLevelIds, parseLevelId } from './ids.ts';
import { levelRamp, tierOf } from './ramp.ts';
import { buildSnapshot } from './snapshot.ts';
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
    const changed = Object.keys(current.levels).filter(
      (id) => current.levels[id] !== (snapshot.levels as Record<string, string>)[id],
    );
    // A level's scene may only change with a version bump (ADR-0003), or when the render
    // pipeline recomposed it (its new attempt is then recorded in attempts.json and here).
    expect(changed, 'scene output changed: bump GENERATOR_VERSION').toEqual([]);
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
        prev = r;
      }
      expect(prev.differences).toBe(RAMP.differences.to);
      expect(prev.objects).toBeCloseTo(RAMP.objects.to, -1);
      expect(prev.minDifferenceFraction).toBeCloseTo(RAMP.minDifferenceFraction.to);
    }
  });

  it('every level has its ramp’s number of differences', () => {
    for (const s of scenes) expect(s.differences).toHaveLength(s.ramp.differences);
  });
});

describe('difference kinds (DR3, DR4)', () => {
  const allowed = (level: number) => {
    const tiers = ['easy', 'medium', 'hard', 'extreme'] as const;
    const upTo = tiers.slice(0, tiers.indexOf(tierOf(level).id) + 1);
    return new Set<DifferenceKind>(upTo.flatMap((t) => KINDS_BY_TIER[t]));
  };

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

  it('has no reflection differences and no puddles: there is no still water to reflect in', () => {
    for (const s of underwater) {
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
    expect(material).toBeGreaterThan(10);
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
