import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameTimer } from './timer';

describe('GameTimer (PRD T1, T2)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const make = () => new GameTimer(() => Date.now());

  it('does not run until started', () => {
    const t = make();
    vi.advanceTimersByTime(5000);
    expect(t.elapsedMs()).toBe(0);
    t.resume('not-started');
    vi.advanceTimersByTime(1500);
    expect(t.elapsedMs()).toBe(1500);
  });

  it('excludes time spent paused by the menu', () => {
    const t = make();
    t.resume('not-started');
    vi.advanceTimersByTime(1000);
    t.pause('menu');
    vi.advanceTimersByTime(10_000);
    expect(t.elapsedMs()).toBe(1000);
    t.resume('menu');
    vi.advanceTimersByTime(500);
    expect(t.elapsedMs()).toBe(1500);
  });

  it('stays paused until every reason clears (menu + hidden tab)', () => {
    const t = make();
    t.resume('not-started');
    vi.advanceTimersByTime(1000);
    t.pause('hidden');
    t.pause('menu');
    vi.advanceTimersByTime(3000);
    t.resume('hidden');
    vi.advanceTimersByTime(3000);
    expect(t.running).toBe(false);
    t.resume('menu');
    vi.advanceTimersByTime(250);
    expect(t.elapsedMs()).toBe(1250);
  });

  it('ignores repeated pause/resume calls', () => {
    const t = make();
    t.resume('not-started');
    t.resume('not-started');
    vi.advanceTimersByTime(100);
    t.pause('menu');
    t.pause('menu');
    vi.advanceTimersByTime(100);
    t.resume('menu');
    vi.advanceTimersByTime(100);
    expect(t.elapsedMs()).toBe(200);
  });

  it('resets to zero and waits to be started again', () => {
    const t = make();
    t.resume('not-started');
    vi.advanceTimersByTime(700);
    t.reset();
    vi.advanceTimersByTime(700);
    expect(t.elapsedMs()).toBe(0);
  });
});
