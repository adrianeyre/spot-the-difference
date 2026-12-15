import { expect, test } from '@playwright/test';
import { perspectiveSave, seedSave } from './helpers';

/**
 * Performance budgets (N4). A 4× CPU slowdown approximates a mid-range phone; numbers are
 * logged so they can be recorded in PRs. Chromium only (uses the DevTools protocol).
 */
// Tagged @perf: CI runs these in their own job with one worker, so nothing else competes for the
// CPU while they measure (see .github/workflows/ci.yml).
test.describe('performance @desktop-only @perf', () => {
  test('level generation + first render < 200 ms with 4× CPU throttling', async ({ browser }) => {
    // Best of several rounds: CI runs another (often WebGL-heavy) test beside this one, and its
    // load only ever adds time. Each round is a fresh browser context, so it starts as cold as
    // the first: no cached levels and no warm code cache.
    const ROUNDS = 5;
    const results: Record<string, number> = {};
    for (let round = 0; round < ROUNDS; round++) {
      const context = await browser.newContext();
      const page = await context.newPage();
      // Both modes unlocked to level 200; Perspective levels are measured too (PRD 0002 PB6).
      await seedSave(page, { ...perspectiveSave(200), highestUnlocked: 200 });
      const cdp = await context.newCDPSession(page);
      await page.goto('./');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      for (const path of [
        'play/1',
        'play/100',
        'play/200',
        'perspective/play/1',
        'perspective/play/100',
        'perspective/play/200',
      ]) {
        await page.goto(`./#/${path}`);
        await page.waitForFunction(
          () => (window as unknown as { __levelRenderMs?: number }).__levelRenderMs !== undefined,
        );
        const ms = await page.evaluate(
          () => (window as unknown as { __levelRenderMs: number }).__levelRenderMs,
        );
        await page.evaluate(
          () => delete (window as unknown as { __levelRenderMs?: number }).__levelRenderMs,
        );
        results[path] = Math.min(results[path] ?? Infinity, ms);
      }
      await context.close();
    }
    console.log(`level render ms (4x CPU, best of ${ROUNDS}):`, JSON.stringify(results));
    for (const ms of Object.values(results)) expect(ms).toBeLessThan(200);
  });

  test('Home first contentful paint < 1.5 s with 4× CPU and slow network', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 40,
      downloadThroughput: (10 * 1024 * 1024) / 8,
      uploadThroughput: (5 * 1024 * 1024) / 8,
    });
    await page.goto('./');
    const fcp = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          new PerformanceObserver((list) => {
            const e = list.getEntriesByName('first-contentful-paint')[0];
            if (e) resolve(e.startTime);
          }).observe({ type: 'paint', buffered: true });
        }),
    );
    console.log('home FCP ms (4x CPU, 10 Mbps, 40 ms RTT):', Math.round(fcp));
    expect(fcp).toBeLessThan(1500);
  });
});
