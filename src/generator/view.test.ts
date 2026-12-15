import { describe, expect, it } from 'vitest';
import { VIEW_HEIGHT, VIEW_WIDTH } from './constants';
import { generateLevel } from './level';
import { THEMES } from './themes';
import type { Scene, SceneObject } from './types';
import {
  createCamera,
  IDENTITY_VIEW,
  isIdentityView,
  projectScene,
  visibilityInView,
  viewDrawOrder,
  type View,
} from './view';

const HORIZON = THEMES.park.horizon * VIEW_HEIGHT;
const view = (v: Partial<View>): View => ({ ...IDENTITY_VIEW, ...v });

/** A plain ground object (park kinds are all ground or sky). */
const obj = (
  id: number,
  x: number,
  base: number,
  size: number,
  kind = 'oak-tree',
): SceneObject => ({
  id,
  kind,
  x,
  y: base - size / 2,
  size,
  rotation: 0,
  color: '#2f4a2c',
  accent: '#4a3a2e',
  detail: 0,
  variant: 0,
  flip: false,
});

describe('2.5D view model (ADR-0014, PRD 0002 V2)', () => {
  it('round-trips screen → ground → screen exactly with the identity view', () => {
    const cam = createCamera(IDENTITY_VIEW, HORIZON);
    for (const [x, baseY] of [
      [0, HORIZON + 1],
      [400, 300],
      [123.45, 452.1],
      [800, 600],
      [-60, 580],
    ] as const) {
      const g = cam.toGround(x, baseY);
      const back = cam.toScreen(g.X, g.Z)!;
      expect(back.x).toBeCloseTo(x, 9);
      expect(back.baseY).toBeCloseTo(baseY, 9);
    }
  });

  it('puts nearer things lower on the screen and further things nearer the horizon', () => {
    const cam = createCamera(IDENTITY_VIEW, HORIZON);
    expect(cam.toGround(400, 590).Z).toBeLessThan(cam.toGround(400, 300).Z);
    // Lateral offset grows with depth for the same screen offset (perspective).
    expect(cam.toGround(700, 300).X).toBeGreaterThan(cam.toGround(700, 590).X);
  });

  it('leaves Classic scenes untouched: the identity view returns the same objects (V9)', () => {
    const level = generateLevel(7);
    const p = projectScene(level.original, IDENTITY_VIEW);
    expect(p.objects).toBe(level.original.objects);
    expect(p.backdrop).toBeNull();
    expect(projectScene(level.original, undefined).objects).toBe(level.original.objects);
    expect(isIdentityView(IDENTITY_VIEW)).toBe(true);
    expect(isIdentityView(view({ yaw: 1 }))).toBe(false);
  });

  it('slides: everything on the ground moves the other way, near things more than far ones', () => {
    const cam = createCamera(view({ slide: 0.3 }), HORIZON);
    const near = cam.ground(obj(0, 400, 590, 150))!;
    const far = cam.ground(obj(1, 400, 300, 50))!;
    expect(near.x).toBeLessThan(400);
    expect(far.x).toBeLessThan(400);
    expect(400 - near.x).toBeGreaterThan(400 - far.x);
    // A slide doesn't change distances, so sizes stay the same.
    expect(near.size).toBeCloseTo(150, 6);
  });

  it('turns (yaw) about the middle of the scene: near and far sides move opposite ways', () => {
    const cam = createCamera(view({ yaw: 20 }), HORIZON);
    const near = cam.ground(obj(0, 400, 595, 150))!;
    const far = cam.ground(obj(1, 400, HORIZON + 15, 40))!;
    expect(Math.sign(near.x - 400)).toBe(-Math.sign(far.x - 400));
    // Turning brings one side of the scene nearer (bigger) and the other further (smaller).
    const left = cam.ground(obj(2, 80, 450, 100))!;
    const right = cam.ground(obj(3, 720, 450, 100))!;
    expect(Math.sign(left.size - 100)).toBe(-Math.sign(right.size - 100));
  });

  it('changes height: a higher camera spreads the ground out and lifts the horizon', () => {
    const cam = createCamera(view({ height: 1.2 }), HORIZON);
    expect(cam.horizonInView).toBeLessThan(HORIZON);
    const near = cam.ground(obj(0, 400, 590, 150))!;
    expect(near.y + near.size / 2).toBeGreaterThan(590);
    expect(near.size).toBeCloseTo(150, 6);
  });

  it('zooms: everything grows about the middle of the frame', () => {
    const cam = createCamera(view({ zoom: 1.1 }), HORIZON);
    const o = cam.ground(obj(0, 600, 500, 100))!;
    expect(o.size).toBeCloseTo(110, 6);
    expect(o.x).toBeGreaterThan(600);
    const sky = cam.sky(obj(1, 600, 100, 40, 'cloud'));
    expect(sky.size).toBeCloseTo(44, 6);
  });

  it('hides anything the camera has walked past', () => {
    const cam = createCamera(view({ yaw: 40 }), HORIZON);
    const pivot = cam.toGround(400, HORIZON + 0.75 * (VIEW_HEIGHT - HORIZON));
    // Far off to the side the camera turned towards, at the pivot's depth: now behind it.
    expect(cam.toScreen(-3 * pivot.Z, pivot.Z)).toBeNull();
    expect(cam.toScreen(0, pivot.Z)).not.toBeNull();
  });

  it('draws in depth order in the shifted view, so overlaps change as the camera moves', () => {
    // Two objects at nearly the same depth, side by side: turning brings one in front.
    const scene: Scene = {
      theme: 'park',
      backdrop: 0,
      objects: [obj(0, 250, 450, 120), obj(1, 550, 452, 120)],
    };
    const ids = (v: View) => projectScene(scene, v).objects.map((o) => o.id);
    expect(ids(IDENTITY_VIEW)).toEqual([0, 1]);
    // In each turned view, the nearer one (in that view) is drawn last.
    for (const yaw of [-25, 25]) {
      const cam = createCamera(view({ yaw }), HORIZON);
      const d0 = cam.ground(scene.objects[0]!)!.depth;
      const d1 = cam.ground(scene.objects[1]!)!.depth;
      expect(ids(view({ yaw }))).toEqual(d0 > d1 ? [0, 1] : [1, 0]);
    }
    expect(ids(view({ yaw: -25 }))).not.toEqual(ids(view({ yaw: 25 })));
    // Sky objects are always behind the ground.
    expect(viewDrawOrder({ depth: Infinity, order: 5 }, { depth: 3, order: 0 })).toBeLessThan(0);
  });

  it('works out how visible each object is in a view: hidden or cropped is less visible', () => {
    const scene: Scene = {
      theme: 'park',
      backdrop: 0,
      objects: [
        obj(0, 400, 400, 120, 'hedge'),
        obj(1, 400, 420, 160, 'hedge'),
        obj(2, 30, 560, 140, 'hedge'),
      ],
    };
    const standard = visibilityInView(scene, IDENTITY_VIEW);
    // The hedge behind another is mostly hidden.
    expect(standard.get(0)).toBeLessThan(0.5);
    expect(standard.get(1)).toBe(1);
    // The one at the left edge is partly cropped by the frame.
    expect(standard.get(2)).toBeLessThan(1);
    // Sliding the camera left (scene moves right) uncovers it; sliding right crops it more.
    const left = visibilityInView(scene, view({ slide: -0.4 }));
    const right = visibilityInView(scene, view({ slide: 0.4 }));
    expect(left.get(2)).toBeGreaterThan(right.get(2)!);
  });

  it('moves distant backdrop layers less than near ones, for parallax (V8)', () => {
    for (const theme of Object.values(THEMES)) {
      const horizon = theme.horizon * VIEW_HEIGHT;
      for (const v of [view({ yaw: 12 }), view({ yaw: -30, slide: -0.15, height: 1.15 })]) {
        const cam = createCamera(v, horizon);
        const { sky, far, ground } = cam.shifts;
        expect(Math.abs(sky)).toBeGreaterThan(0);
        expect(Math.abs(sky)).toBeLessThan(Math.abs(far));
        expect(Math.abs(far)).toBeLessThan(Math.abs(ground));
        // Every layer still covers the whole frame.
        const parse = (m: string) => m.slice(7, -1).split(' ').map(Number);
        for (const layer of [cam.backdrop!.sky, cam.backdrop!.far]) {
          const [a, , , d, e, f] = parse(layer);
          expect(e!).toBeLessThanOrEqual(0);
          expect(a! * VIEW_WIDTH + e!).toBeGreaterThanOrEqual(VIEW_WIDTH);
          expect(f!).toBeLessThanOrEqual(0);
          expect(d! * horizon + f!).toBeCloseTo(cam.horizonInView, 1);
        }
        const [ga, , gc, gd, ge, gf] = parse(cam.backdrop!.ground);
        for (const [x, y] of [
          [0, horizon],
          [VIEW_WIDTH, horizon],
          [0, VIEW_HEIGHT],
          [VIEW_WIDTH, VIEW_HEIGHT],
        ] as const) {
          const px = ga! * x + gc! * y + ge!;
          if (x === 0) expect(px).toBeLessThanOrEqual(0.01);
          else expect(px).toBeGreaterThanOrEqual(VIEW_WIDTH - 0.01);
          if (y === VIEW_HEIGHT) expect(gd! * y + gf!).toBeGreaterThanOrEqual(VIEW_HEIGHT - 0.01);
        }
      }
    }
    expect(createCamera(IDENTITY_VIEW, HORIZON).backdrop).toBeNull();
  });
});
