import { describe, expect, it } from 'vitest';
import {
  MAP_BOUNDS,
  REGIONS,
  distanceToPath,
  regionForLevel,
  regionIndexAtZ,
  stopPositions,
  stopSpacing,
  terrainHeight,
} from './world';

describe('journey map layout', () => {
  it('has 200 stops in level order inside the map bounds', () => {
    const stops = stopPositions();
    expect(stops).toHaveLength(200);
    for (let i = 1; i < stops.length; i++) expect(stops[i]!.z).toBeLessThan(stops[i - 1]!.z);
    for (const s of stops) {
      expect(s.x).toBeGreaterThan(MAP_BOUNDS.minX);
      expect(s.x).toBeLessThan(MAP_BOUNDS.maxX);
      expect(s.z).toBeGreaterThan(MAP_BOUNDS.minZ);
      expect(s.z).toBeLessThan(MAP_BOUNDS.maxZ);
      expect(distanceToPath(s.x, s.z)).toBeLessThan(0.05);
    }
  });

  it('spaces stops evenly enough to fit a landmark each', () => {
    expect(stopSpacing()).toBeGreaterThan(5.5);
  });

  it('puts each tier’s stops in its own region, in path order (JM1)', () => {
    const stops = stopPositions();
    for (let level = 1; level <= 200; level++) {
      const region = regionForLevel(level);
      expect(REGIONS.indexOf(region)).toBe(regionIndexAtZ(stops[level - 1]!.z));
    }
    expect(REGIONS.map((r) => r.landscape)).toEqual([
      'meadows & villages',
      'forest & rivers',
      'mountains',
      'volcanic / frozen wastes',
    ]);
  });

  it('is deterministic and keeps the path flatter than its surroundings', () => {
    expect(terrainHeight(10, -400)).toBe(terrainHeight(10, -400));
    const s = stopPositions()[120]!;
    expect(terrainHeight(s.x, s.z)).toBeLessThan(2);
  });
});
