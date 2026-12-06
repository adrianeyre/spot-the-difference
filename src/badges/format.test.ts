import { describe, expect, it } from 'vitest';
import { emptySave } from '../persistence/schema';
import { BADGES_BY_ID } from './badges';
import { badgeLabel, formatPlayTime, progressText } from './format';

describe('badge formatting', () => {
  it('formats play time', () => {
    expect(formatPlayTime(0)).toBe('0 min');
    expect(formatPlayTime(20_000)).toBe('under a minute');
    expect(formatPlayTime(12 * 60_000)).toBe('12 min');
    expect(formatPlayTime(125 * 60_000)).toBe('2 h 5 min');
  });

  it('formats progress counts', () => {
    expect(progressText({ current: 34, target: 50, unit: 'levels' })).toBe('34 / 50 levels');
  });

  it('names state and progress in the accessible label (PG5)', () => {
    const b = BADGES_BY_ID.get('milestone-50')!;
    const s = emptySave(1);
    expect(badgeLabel(b, s)).toMatch(
      /^Voyager, Silver badge\. Locked\. Progress: 0 of 50 levels\./,
    );
    const earned = {
      ...s,
      badges: { 'milestone-50': { earnedAt: '2026-12-06T10:00:00Z', seen: false } },
    };
    expect(badgeLabel(b, earned)).toMatch(/Earned 6 December 2026\. New\./);
  });
});
