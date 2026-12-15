import { afterEach, describe, expect, it } from 'vitest';
import { emptySave, type SaveData } from '../persistence/schema';
import { chooseMode, shownMode } from './mode';
import { clearPendingWalk, pendingWalkFrom, setPendingWalk } from './session';

const done = {
  completed: true,
  bestScore: 800,
  stars: 2 as const,
  fingerprint: null,
  fewestMisses: null,
  fastestSeconds: null,
};

/** Classic level 10 completed, so Perspective mode is open (PRD 0002 M3). */
const open: SaveData = {
  ...emptySave(1),
  highestUnlocked: 11,
  levels: { 10: done },
};

afterEach(() => {
  chooseMode(null);
  clearPendingWalk();
});

describe('the shown mode (PRD 0002 PX1–PX3)', () => {
  it('follows the last-played mode until the player switches', () => {
    expect(shownMode({ ...open, lastMode: 'perspective' })).toBe('perspective');
    expect(shownMode({ ...open, lastMode: 'classic' })).toBe('classic');
    chooseMode('classic');
    expect(shownMode({ ...open, lastMode: 'perspective' })).toBe('classic');
    chooseMode(null);
    expect(shownMode({ ...open, lastMode: 'perspective' })).toBe('perspective');
  });

  it('is Classic while Perspective mode is locked, whatever was chosen', () => {
    const locked: SaveData = { ...emptySave(1), lastMode: 'perspective' };
    expect(shownMode(locked)).toBe('classic');
    chooseMode('perspective');
    expect(shownMode(locked)).toBe('classic');
    expect(shownMode(open)).toBe('perspective');
  });
});

describe('the pending walk is in the mode just played (JM11)', () => {
  it('plays only in its own mode', () => {
    setPendingWalk(4, 5, 'perspective');
    expect(pendingWalkFrom(5, 'perspective')).toBe(4);
    expect(pendingWalkFrom(5, 'classic')).toBeNull();
    expect(pendingWalkFrom(6, 'perspective')).toBeNull();
  });

  it('defaults to Classic', () => {
    setPendingWalk(2, 3);
    expect(pendingWalkFrom(3)).toBe(2);
    expect(pendingWalkFrom(3, 'perspective')).toBeNull();
  });
});
