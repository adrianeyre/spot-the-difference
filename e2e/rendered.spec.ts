import { expect, test, type Page } from '@playwright/test';
import {
  clickAt,
  completeLevel,
  completePerspectiveLevel,
  differenceCentres,
  perspectiveSave,
  seedSave,
  SEEN_HOW_TO,
} from './helpers';

/**
 * Rendered levels on the Game screen (PRD 0003 §4.2 LI2–LI4, ADR-0015), played from the e2e
 * build's fixture render store (e2e/fixtures/renders.ts).
 */

/** Every rendered image and level JSON the page asks the network for, in order. */
function watchRenders(page: Page) {
  const images: string[] = [];
  const json: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (!path.startsWith('/renders/')) return;
    if (/\.(avif|webp)$/.test(path)) images.push(path);
    else if (path.endsWith('.json')) json.push(path);
  });
  return { images, json };
}

/** Resolves once both of the level's full images are showing. */
async function playable(page: Page) {
  await expect(page.locator('picture[data-loaded="true"]')).toHaveCount(2);
}

test.describe('rendered levels (PRD 0003)', () => {
  test('a level shows its two rendered images, AVIF with a WebP fallback', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await playable(page);
    const [original, altered] = await page.locator('picture').all();
    await expect(original!.locator('source')).toHaveAttribute(
      'srcset',
      '/renders/classic/1-original.avif',
    );
    await expect(altered!.locator('img')).toHaveAttribute('src', '/renders/classic/1-altered.webp');
    // The board draws no scene over them, only its overlay (misses and the crosshair).
    await expect(page.locator('svg[data-panel="original"] > *')).toHaveCount(2);
  });

  test('a blurred placeholder shows at once; the full images replace it without layout shift (LI2)', async ({
    page,
  }) => {
    await seedSave(page, SEEN_HOW_TO);
    // Hold the level's full images back until the placeholders have been checked.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route(/\/renders\/classic\/1-(original|altered)\.(avif|webp)$/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('./#/play/1');
    // Layout shifts of anything in the game's main region (the board and its images). The web
    // fonts arriving can reflow the site footer, which isn't this.
    await page.evaluate(() => {
      (window as unknown as { __shift: number }).__shift = 0;
      new PerformanceObserver((list) => {
        type Shift = PerformanceEntry & { value: number; sources: { node?: Node }[] };
        const main = document.getElementById('main');
        for (const e of list.getEntries() as Shift[])
          if (e.sources.some((s) => s.node && main?.contains(s.node)))
            (window as unknown as { __shift: number }).__shift += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    const pictures = page.locator('picture');
    await expect(pictures).toHaveCount(2);
    await expect(page.locator('picture[data-loaded="false"]')).toHaveCount(2);
    for (const p of await pictures.all()) {
      // The placeholder is an inline image (no request), at most about 20 KB.
      const bg = await p.evaluate((el) => getComputedStyle(el).backgroundImage);
      expect(bg).toMatch(/^url\("data:image\/webp;base64,/);
      expect(bg.length).toBeLessThan(20 * 1024 * 1.4);
    }
    // The Original image is asked for first and hidden until it arrives; the Altered image is
    // only asked for after it (PRD 0003 N4).
    await expect(pictures.nth(0).locator('img')).toHaveCSS('opacity', '0');
    await expect(pictures.nth(1).locator('img')).toHaveCount(0);
    // The board is already laid out, and takes clicks, before the images arrive.
    const before = await page
      .locator('svg[data-panel]')
      .evaluateAll((els) => els.map((e) => JSON.stringify(e.getBoundingClientRect())));
    release();
    await playable(page);
    for (const img of await page.locator('picture img').all())
      await expect(img).toHaveCSS('opacity', '1');
    const after = await page
      .locator('svg[data-panel]')
      .evaluateAll((els) => els.map((e) => JSON.stringify(e.getBoundingClientRect())));
    expect(after).toEqual(before);
    expect(await page.evaluate(() => (window as unknown as { __shift: number }).__shift)).toBe(0);
  });

  test('the next level in the same mode is prefetched, and no other level (LI4)', async ({
    page,
  }) => {
    await seedSave(page, { ...SEEN_HOW_TO, highestUnlocked: 4 });
    const { images, json } = watchRenders(page);
    await page.goto('./#/play/2');
    await playable(page);
    await expect.poll(() => images.length).toBe(4);
    // Give any stray request time to show up.
    await page.waitForTimeout(1000);
    expect(images.sort()).toEqual([
      '/renders/classic/2-altered.avif',
      '/renders/classic/2-original.avif',
      '/renders/classic/3-altered.avif',
      '/renders/classic/3-original.avif',
    ]);
    expect(json.sort()).toEqual([
      '/renders/classic/2.json',
      '/renders/classic/3.json',
      '/renders/index.json',
    ]);

    // Moving on: the level after that is warmed in turn, still nothing else.
    images.length = 0;
    json.length = 0;
    await page.evaluate(() => (location.hash = '#/play/3'));
    await playable(page);
    await expect.poll(() => images.filter((u) => u.includes('/4-')).length).toBe(2);
    await page.waitForTimeout(1000);
    expect(images.filter((u) => !/\/classic\/[34]-/.test(u))).toEqual([]);
    expect(json).toEqual(['/renders/classic/4.json']);
  });

  test('a Perspective level prefetches the next Perspective level only (LI4)', async ({ page }) => {
    await seedSave(page, perspectiveSave(5));
    const { images } = watchRenders(page);
    await page.goto('./#/perspective/play/4');
    await playable(page);
    await expect.poll(() => images.length).toBe(4);
    await page.waitForTimeout(1000);
    expect(images.sort()).toEqual([
      '/renders/perspective/4-altered.avif',
      '/renders/perspective/4-original.avif',
      '/renders/perspective/5-altered.avif',
      '/renders/perspective/5-original.avif',
    ]);
  });

  test('a level the render store doesn’t hold is still drawn and played as SVG', async ({
    page,
  }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.route('**/renders/index.json', (route) =>
      route.fulfill({ contentType: 'application/json', body: '{"schema":1,"levels":{}}' }),
    );
    await page.goto('./#/play/1');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.locator('picture')).toHaveCount(0);
    // The SVG scene: its backdrop and objects, under the overlay.
    expect(await page.locator('svg[data-panel="original"] > *').count()).toBeGreaterThan(5);
    const [d] = differenceCentres(1);
    await clickAt(page, 'original', d!.x, d!.y);
    await expect(page.getByTestId('hud-found')).toHaveText('1 / 3');
  });
});

test.describe('without WebGL (PRD 0003 goal 4, ADR-0015)', () => {
  test.beforeEach(async ({ page }) => {
    // No WebGL context of any kind, as on a browser or device without it.
    await page.addInitScript(() => {
      for (const proto of [
        HTMLCanvasElement.prototype,
        ...(typeof OffscreenCanvas === 'undefined' ? [] : [OffscreenCanvas.prototype]),
      ]) {
        const get = proto.getContext as (
          this: unknown,
          type: string,
          ...rest: unknown[]
        ) => unknown;
        Object.defineProperty(proto, 'getContext', {
          value(this: unknown, type: string, ...rest: unknown[]) {
            return /webgl/i.test(type) ? null : get.call(this, type, ...rest);
          },
        });
      }
    });
  });

  test('a Classic level is fully playable, from Home to Level Complete', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./');
    await page.getByRole('link', { name: 'Play' }).first().click();
    await expect(page).toHaveURL(/#\/play\/1$/);
    await playable(page);
    await page.getByTestId('hint').click();
    await expect(page.locator('[data-hint]')).toHaveCount(2);
    await completeLevel(page, 1);
    await expect(page.getByRole('heading', { name: 'Level complete!' })).toBeVisible();
  });

  test('a Perspective level is fully playable', async ({ page }) => {
    await seedSave(page, perspectiveSave(1));
    await page.goto('./#/perspective/play/1');
    await playable(page);
    await completePerspectiveLevel(page, 1);
    await expect(page.getByRole('heading', { name: 'Level complete!' })).toBeVisible();
  });
});
