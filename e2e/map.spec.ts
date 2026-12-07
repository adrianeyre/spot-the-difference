import { expect, test } from '@playwright/test';
import { seedSave, SEEN_HOW_TO } from './helpers';

const progressed = {
  ...SEEN_HOW_TO,
  highestUnlocked: 3,
  levels: {
    1: { completed: true, bestScore: 1100, stars: 2, fingerprint: null },
    2: { completed: true, bestScore: 1250, stars: 3, fingerprint: null },
  },
};

test.describe('journey map', () => {
  test.beforeEach(async ({ page }) => {
    await seedSave(page, progressed);
  });

  test('shows stop states and gates play through stop cards (JM8, JM9)', async ({ page }) => {
    await page.goto('./#/map');
    await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
    await expect(page.locator('button[data-level="1"]')).toHaveAttribute('data-state', 'completed');
    await expect(page.locator('button[data-level="3"]')).toHaveAttribute('data-state', 'current');
    await expect(page.locator('button[data-level="4"]')).toHaveAttribute('data-state', 'locked');

    await page.locator('button[data-level="3"]').focus();
    await page.keyboard.press('Enter');
    const card = page.getByRole('dialog');
    await expect(card).toContainText('Level 3');
    await expect(card.getByRole('link', { name: 'Play' })).toBeVisible();
    await page.keyboard.press('Escape');

    await page.locator('button[data-level="3"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('button[data-level="4"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toContainText('Complete level 3 to unlock');
    await expect(page.getByRole('dialog').getByRole('link', { name: /Play/ })).toHaveCount(0);
  });

  test('pans and zooms with the keyboard and re-centres on the current stop (JM6, JM7)', async ({
    page,
  }) => {
    // A map load plus camera moves, animated over many slow frames on CI's software WebGL.
    test.slow();
    await page.goto('./#/map');
    await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
    const map = page.getByTestId('journey-map');
    const marker = page.locator('button[data-level="3"]');
    const transform = () => marker.evaluate((el) => `${el.style.transform}|${el.style.visibility}`);
    const before = await transform();
    await map.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('-');
    await page.waitForTimeout(200);
    // The marker either moved on screen or panned out of view (and was hidden).
    expect(await transform()).not.toBe(before);
    await page.getByRole('button', { name: 'Jump to current level' }).click();
    // Wait for the camera to arrive rather than a fixed time: frames are slow without a GPU.
    const vp = page.viewportSize()!;
    await expect
      .poll(async () => Math.abs((await marker.boundingBox())!.x - vp.width / 2), {
        timeout: 30_000,
      })
      .toBeLessThan(vp.width * 0.25);
  });

  test('toggles to the Level list with the same rules (JM10)', async ({ page }) => {
    await page.goto('./#/map');
    await page.getByRole('button', { name: 'List' }).click();
    await expect(page.locator('a[data-level="3"]')).toBeVisible();
    await expect(page.locator('a[data-level="4"]')).toHaveCount(0);
  });

  test('falls back to the Level list without WebGL (JM10)', async ({ page }) => {
    await page.goto('./?nowebgl#/map');
    await expect(page.getByText('can’t show the 3D map')).toBeVisible();
    await expect(page.locator('a[data-level="3"]')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
  });

  test('releases GPU resources when leaving the map (no growth over visits)', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Measures memory through a Chromium-only CDP session');
    // Four full map loads: each takes tens of seconds on CI's software WebGL.
    test.slow();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const heapMb = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const { metrics } = await cdp.send('Performance.getMetrics');
      return metrics.find((m) => m.name === 'JSHeapUsedSize')!.value / 1024 / 1024;
    };
    await page.goto('./#/map');
    const heaps: number[] = [];
    for (let i = 0; i < 4; i++) {
      await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
      // Leave for a screen with no 3D (Home has its own 3D hero).
      await page.getByRole('button', { name: 'List' }).click();
      await expect(page.locator('a[data-level="3"]')).toBeVisible();
      await page.waitForTimeout(300);
      const live = await page.evaluate(() =>
        (window as unknown as { __mapLiveResources: () => number }).__mapLiveResources(),
      );
      expect(live).toBe(0);
      heaps.push(await heapMb());
      await page.getByRole('button', { name: 'Map' }).click();
    }
    console.log('JS heap after each map visit (MB):', heaps.map((h) => h.toFixed(1)).join(', '));
    // Allow a little noise, but no steady growth from visit 2 to visit 4.
    expect(heaps[3]! - heaps[1]!).toBeLessThan(8);
  });
});

test('Home: returning players see Continue and a stats line (H4, H5)', async ({ page }) => {
  await seedSave(page, progressed);
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Continue: Level 3' })).toBeVisible();
  await expect(page.getByTestId('home-stats')).toContainText('2,350');
  for (const name of [/Map/, /Progress/, /Avatar/, /Settings/]) {
    await expect(
      page.getByRole('navigation', { name: 'More' }).getByRole('link', { name }),
    ).toBeVisible();
  }
});

test('pans and zooms with on-screen buttons, with no dragging (WCAG 2.5.7)', async ({ page }) => {
  // A map load plus six camera moves, each animated over many slow frames on software WebGL.
  test.slow();
  await seedSave(page, progressed);
  await page.goto('./#/map');
  await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
  const controls = page.getByRole('group', { name: 'Pan and zoom' });
  for (const name of ['Zoom in', 'Zoom out', 'Pan north', 'Pan south', 'Pan east', 'Pan west']) {
    await controls.getByRole('button', { name }).click();
  }
  await expect(page.locator('button[data-level="3"]')).toBeAttached();
});
