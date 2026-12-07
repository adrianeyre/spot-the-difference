/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PATH_CLEARANCE,
  SCENERY_ASSETS,
  SCENERY_ZONES,
  STOP_CLEARANCE,
  WATER_BODIES,
  distanceToWater,
  generateSceneryPlacements,
  sceneryPlacements,
  sceneryZoneAt,
} from './scenery';
import { SCENERY_CREDITS } from './sceneryCredits';
import { MAP_BOUNDS, REGIONS, distanceToPath, stopPositions, terrainHeight } from './world';

const PUBLIC = resolve(__dirname, '../../public');

describe('scenery placements', () => {
  const placements = sceneryPlacements();

  it('is deterministic', () => {
    expect(generateSceneryPlacements()).toEqual(generateSceneryPlacements());
    expect(generateSceneryPlacements()).toEqual(placements);
  });

  it('has a reasonable number of instances', () => {
    expect(placements.length).toBeGreaterThanOrEqual(2500);
    expect(placements.length).toBeLessThanOrEqual(5000);
  });

  it('keeps everything off the path, away from stops and inside the map', () => {
    const stops = stopPositions();
    for (const p of placements) {
      expect(distanceToPath(p.x, p.z)).toBeGreaterThan(PATH_CLEARANCE);
      expect(p.x).toBeGreaterThan(MAP_BOUNDS.minX);
      expect(p.x).toBeLessThan(MAP_BOUNDS.maxX);
      expect(p.z).toBeGreaterThan(MAP_BOUNDS.minZ);
      expect(p.z).toBeLessThan(MAP_BOUNDS.maxZ);
      const nearest = Math.min(...stops.map((s) => Math.hypot(s.x - p.x, s.z - p.z)));
      expect(nearest).toBeGreaterThanOrEqual(STOP_CLEARANCE);
    }
  });

  it('keeps scenery out of the water', () => {
    for (const p of placements) expect(distanceToWater(p.x, p.z)).toBeGreaterThan(0);
  });

  it('sits each instance on the terrain', () => {
    for (const p of placements) {
      const h = terrainHeight(p.x, p.z);
      expect(p.y).toBeLessThanOrEqual(h + 1e-3);
      expect(p.y).toBeGreaterThan(h - 3);
    }
  });

  it('fills every region and zone, using only assets that suit it', () => {
    for (let r = 0; r < REGIONS.length; r++) {
      expect(placements.filter((p) => p.region === r).length).toBeGreaterThan(300);
    }
    const byId = new Map(SCENERY_ASSETS.map((a) => [a.id, a]));
    for (const zone of SCENERY_ZONES) {
      expect(placements.filter((p) => p.zone === zone).length).toBeGreaterThan(200);
    }
    for (const p of placements) {
      expect(sceneryZoneAt(p.z)).toBe(p.zone);
      expect(byId.get(p.asset)!.zones).toContain(p.zone);
    }
  });

  it('uses every asset in the catalogue', () => {
    const used = new Set(placements.map((p) => p.asset));
    for (const a of SCENERY_ASSETS) expect(used).toContain(a.id);
  });
});

describe('water bodies', () => {
  it('has a forest river, meadow ponds, an ice lake and a lava pool', () => {
    const kinds = WATER_BODIES.map((w) => `${w.kind}:${w.zone}`);
    expect(kinds).toContain('river:forest');
    expect(kinds.filter((k) => k === 'pond:meadows').length).toBeGreaterThanOrEqual(1);
    expect(kinds).toContain('ice:frozen');
    expect(kinds).toContain('lava:volcanic');
  });

  it('never covers the path or a stop', () => {
    const stops = stopPositions();
    for (const w of WATER_BODIES) {
      const pts =
        w.kind === 'river'
          ? w.points.map((p) => ({ ...p, r: p.halfWidth }))
          : [{ ...w.centre, r: w.radius }];
      for (const p of pts) {
        expect(distanceToPath(p.x, p.z)).toBeGreaterThan(p.r + PATH_CLEARANCE);
        for (const s of stops) expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeGreaterThan(p.r + 2);
        expect(Math.abs(p.x)).toBeLessThan(MAP_BOUNDS.maxX);
      }
    }
  });
});

describe('scenery assets', () => {
  it('has unique ids and a file for every LOD', () => {
    expect(new Set(SCENERY_ASSETS.map((a) => a.id)).size).toBe(SCENERY_ASSETS.length);
    for (const a of SCENERY_ASSETS) {
      expect(existsSync(resolve(PUBLIC, a.lod0)), a.lod0).toBe(true);
      expect(existsSync(resolve(PUBLIC, a.lod1)), a.lod1).toBe(true);
    }
  });

  it('records the provenance of every asset', () => {
    const provenance = readFileSync(resolve(PUBLIC, 'assets/scenery/PROVENANCE.md'), 'utf8');
    for (const a of SCENERY_ASSETS) expect(provenance).toContain(`| ${a.id} |`);
  });

  it('credits every source pack as CC0 1.0', () => {
    expect(SCENERY_CREDITS.length).toBeGreaterThan(0);
    for (const c of SCENERY_CREDITS) {
      expect(c.licence).toBe('CC0 1.0');
      expect(c.url).toMatch(/^https:\/\//);
      expect(c.author).toBeTruthy();
    }
  });
});
