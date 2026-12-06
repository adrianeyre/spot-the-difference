import { describe, expect, it } from 'vitest';
import {
  applyKey,
  cameraPosition,
  clampCamera,
  MAX_DISTANCE,
  MIN_DISTANCE,
  pan,
  tilt,
  MAX_TILT_DEG,
  MIN_TILT_DEG,
  zoom,
  type CameraState,
} from './camera';
import { MAP_BOUNDS } from '../world/world';

const s: CameraState = { x: 0, z: -100, distance: 40 };

describe('journey map camera (JM6)', () => {
  it('keeps a fixed tilt and heading: the camera is always straight behind the target', () => {
    const [x, y, z] = cameraPosition(s);
    expect(x).toBe(s.x);
    expect(y).toBeGreaterThan(0);
    expect(z).toBeGreaterThan(s.z);
    const [x2, , z2] = cameraPosition(pan(s, 10, -10));
    expect(z2 - (s.z - 10)).toBeCloseTo(z - s.z);
    expect(x2).toBe(10);
  });

  it('tilts between a low view and top-down, keeping the heading', () => {
    const steep = tilt(s, 20);
    const [, y1, z1] = cameraPosition(s);
    const [x2, y2, z2] = cameraPosition(steep);
    expect(x2).toBe(s.x);
    expect(y2).toBeGreaterThan(y1);
    expect(z2).toBeLessThan(z1);
    expect(tilt(s, 1000).tilt).toBe(MAX_TILT_DEG);
    expect(tilt(s, -1000).tilt).toBe(MIN_TILT_DEG);
    expect(applyKey(s, 'PageUp')!.tilt).toBeGreaterThan(applyKey(s, 'PageDown')!.tilt!);
    expect(zoom(steep, 0.5).tilt).toBe(steep.tilt);
    expect(pan(steep, 5, 5).tilt).toBe(steep.tilt);
  });

  it('pans with the arrow keys and zooms with +/−', () => {
    expect(applyKey(s, 'ArrowUp')!.z).toBeLessThan(s.z);
    expect(applyKey(s, 'ArrowDown')!.z).toBeGreaterThan(s.z);
    expect(applyKey(s, 'ArrowLeft')!.x).toBeLessThan(s.x);
    expect(applyKey(s, 'ArrowRight')!.x).toBeGreaterThan(s.x);
    expect(applyKey(s, '+')!.distance).toBeLessThan(s.distance);
    expect(applyKey(s, '-')!.distance).toBeGreaterThan(s.distance);
    expect(applyKey(s, 'r')).toBeNull();
  });

  it('clamps movement and zoom to the map bounds', () => {
    const far = clampCamera({ x: 1e6, z: 1e6, distance: 1e6 });
    expect(far.x).toBeLessThan(MAP_BOUNDS.maxX);
    expect(far.z).toBeLessThan(MAP_BOUNDS.maxZ);
    expect(far.distance).toBe(MAX_DISTANCE);
    const near = clampCamera({ x: -1e6, z: -1e6, distance: 0 });
    expect(near.x).toBeGreaterThan(MAP_BOUNDS.minX);
    expect(near.z).toBeGreaterThan(MAP_BOUNDS.minZ);
    expect(near.distance).toBe(MIN_DISTANCE);
  });

  it('zooms towards the point under the pointer', () => {
    const z = zoom(s, 0.5, { x: 20, z: -100 });
    expect(z.distance).toBe(20);
    expect(z.x).toBeCloseTo(10);
  });

  it('can reach every stop: the whole map is pannable', () => {
    let st = s;
    for (let i = 0; i < 500; i++) st = applyKey(st, 'ArrowUp')!;
    expect(st.z).toBeLessThan(MAP_BOUNDS.minZ + 10);
  });
});
