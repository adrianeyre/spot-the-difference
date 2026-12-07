import { describe, expect, it } from 'vitest';
import { parseHash, routeToHash, type Route } from './router';

describe('hash router', () => {
  it.each<[string, Route]>([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/map', { name: 'map' }],
    ['#/levels/', { name: 'levels' }],
    ['#/play/12', { name: 'play', level: 12 }],
    ['#/complete/3', { name: 'complete', level: 3 }],
    ['#/progress', { name: 'progress' }],
    ['#/hero', { name: 'hero' }],
    ['#/avatar', { name: 'avatar' }],
    ['#/hero/1', { name: 'hero', next: 1 }],
    ['#/avatar/5', { name: 'avatar', next: 5 }],
    [
      '#/dev/avatar/theme-knight,pet-cat/wave',
      { name: 'dev-avatar', ids: 'theme-knight,pet-cat', animation: 'wave' },
    ],
    ['#/dev/showcase/gameplay', { name: 'dev-showcase', demo: 'gameplay' }],
    ['#/dev/showcase', { name: 'not-found', path: '/dev/showcase' }],
    ['#/settings', { name: 'settings' }],
    ['#/play/abc', { name: 'not-found', path: '/play/abc' }],
    ['#/nope', { name: 'not-found', path: '/nope' }],
  ])('parses %s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route);
  });

  it('round-trips routes', () => {
    const routes: Route[] = [
      { name: 'home' },
      { name: 'play', level: 7 },
      { name: 'settings' },
      { name: 'hero', next: 1 },
      { name: 'avatar' },
      { name: 'dev-showcase', demo: 'howto-2' },
    ];
    for (const r of routes) expect(parseHash(routeToHash(r))).toEqual(r);
  });
});
