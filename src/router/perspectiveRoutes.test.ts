import { describe, expect, it } from 'vitest';
import { levelHash, parseHash, redirectFor, routeMode, routeToHash, type Route } from './router';
import { emptySave } from '../persistence/schema';
import { isModeUnlocked, isPlayable, recordCompletion } from '../progress/progression';
import { scoreLevel } from '../game/scoring';
import type { SaveData } from '../persistence/schema';

const result = scoreLevel({
  finds: 3,
  misses: 0,
  elapsedSeconds: 10,
  parTimeSeconds: 60,
  differences: 3,
});
const redirect = (route: Route, save: SaveData) =>
  redirectFor(
    route,
    (level, mode) => isPlayable(save, level, mode),
    (mode) => isModeUnlocked(save, mode),
  );

describe('Perspective routes (PRD 0002 M5)', () => {
  it.each<[string, Route]>([
    ['#/perspective/play/12', { name: 'play', level: 12, mode: 'perspective' }],
    ['#/perspective/complete/3', { name: 'complete', level: 3, mode: 'perspective' }],
    ['#/perspective/play/', { name: 'not-found', path: '/perspective/play' }],
    ['#/perspective/play/abc', { name: 'not-found', path: '/perspective/play/abc' }],
    ['#/perspective', { name: 'not-found', path: '/perspective' }],
    ['#/dev/views/perspective/12', { name: 'dev-views', mode: 'perspective', level: 12 }],
    ['#/dev/views/classic/3', { name: 'dev-views', mode: 'classic', level: 3 }],
  ])('parses %s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route);
  });

  it('keeps #/play/N and #/complete/N as Classic, so existing links work', () => {
    expect(parseHash('#/play/12')).toEqual({ name: 'play', level: 12 });
    expect(routeMode(parseHash('#/play/12') as { mode?: 'perspective' })).toBe('classic');
    expect(routeMode(parseHash('#/perspective/play/12') as { mode?: 'perspective' })).toBe(
      'perspective',
    );
    expect(levelHash('play', 'classic', 4)).toBe('#/play/4');
    expect(levelHash('complete', 'classic', 4)).toBe('#/complete/4');
    expect(levelHash('play', 'perspective', 4)).toBe('#/perspective/play/4');
    expect(levelHash('complete', 'perspective', 4)).toBe('#/perspective/complete/4');
  });

  it('round-trips Perspective routes', () => {
    for (const r of [
      { name: 'play', level: 7, mode: 'perspective' },
      { name: 'complete', level: 200, mode: 'perspective' },
      { name: 'dev-views', mode: 'classic', level: 1 },
    ] as Route[])
      expect(parseHash(routeToHash(r))).toEqual(r);
  });
});

describe('Perspective redirects (PRD 0002 M3, M4, M5)', () => {
  const fresh = { ...emptySave(1), highestUnlocked: 10 };
  const unlocked = recordCompletion(fresh, 10, result, 'fp', 1).save;

  it('sends every Perspective route to the journey map before Classic level 10 is completed', () => {
    for (const route of [
      { name: 'play', level: 1, mode: 'perspective' },
      { name: 'complete', level: 1, mode: 'perspective' },
      { name: 'play', level: 50, mode: 'perspective' },
    ] as Route[])
      expect(redirect(route, fresh)).toEqual({ name: 'map' });
  });

  it('opens Perspective level 1 with the mode, and keeps later levels locked until reached', () => {
    expect(redirect({ name: 'play', level: 1, mode: 'perspective' }, unlocked)).toBeNull();
    expect(redirect({ name: 'play', level: 2, mode: 'perspective' }, unlocked)).toEqual({
      name: 'map',
    });
    const next = recordCompletion(unlocked, 1, result, 'p1', 1, 'perspective').save;
    expect(redirect({ name: 'play', level: 2, mode: 'perspective' }, next)).toBeNull();
    expect(redirect({ name: 'complete', level: 1, mode: 'perspective' }, next)).toBeNull();
    expect(redirect({ name: 'play', level: 3, mode: 'perspective' }, next)).toEqual({
      name: 'map',
    });
  });

  it('never redirects Classic routes (they keep their locked screen) or other screens', () => {
    expect(redirect({ name: 'play', level: 5 }, fresh)).toBeNull();
    expect(redirect({ name: 'play', level: 150 }, fresh)).toBeNull();
    expect(redirect({ name: 'map' }, fresh)).toBeNull();
    expect(redirect({ name: 'levels' }, fresh)).toBeNull();
  });
});
