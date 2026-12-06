import { describe, expect, it } from 'vitest';
import {
  FrameMonitor,
  initialQuality,
  lowerQuality,
  QUALITY_SETTINGS,
  targetFrameMs,
} from './quality';

describe('quality tiers (JM12)', () => {
  it('starts high on capable desktops and lower on weak or software-rendered devices', () => {
    expect(initialQuality({ cores: 12, memoryGb: 16, mobile: false, renderer: 'Apple M3' })).toBe(
      'high',
    );
    expect(initialQuality({ cores: 8, memoryGb: 4, mobile: true })).toBe('medium');
    expect(initialQuality({ cores: 2, memoryGb: 2, mobile: true })).toBe('low');
    expect(initialQuality({ cores: 16, renderer: 'Google SwiftShader' })).toBe('low');
  });

  it('caps pixel ratio and reduces shadows and LOD distances as quality drops', () => {
    expect(QUALITY_SETTINGS.high.dpr[1]).toBeLessThanOrEqual(2);
    expect(QUALITY_SETTINGS.low.shadows).toBe(false);
    expect(QUALITY_SETTINGS.medium.shadowMapSize).toBeLessThan(QUALITY_SETTINGS.high.shadowMapSize);
    expect(QUALITY_SETTINGS.low.lodDistance).toBeLessThan(QUALITY_SETTINGS.medium.lodDistance);
    expect(lowerQuality('high')).toBe('medium');
    expect(lowerQuality('low')).toBe('low');
  });

  it('recommends a downgrade only after a full window of slow frames', () => {
    const m = new FrameMonitor(targetFrameMs(false), 10);
    let t = 0;
    let drop = false;
    for (let i = 0; i < 11; i++) drop = m.frame((t += 16)) || drop;
    expect(drop).toBe(false);
    for (let i = 0; i < 11; i++) drop = m.frame((t += 50)) || drop;
    expect(drop).toBe(true);
  });

  it('ignores idle gaps between on-demand frames', () => {
    const m = new FrameMonitor(targetFrameMs(true), 5);
    let t = 0;
    let drop = false;
    for (let i = 0; i < 20; i++) drop = m.frame((t += 2000)) || drop;
    expect(drop).toBe(false);
  });
});
