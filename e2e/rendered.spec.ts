import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { GENERATOR_VERSION } from '../src/realistic/version';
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

test.describe('a rendered level that can’t be loaded (issue #35)', () => {
  /** A best score earned on the rendered level 1, with the fingerprint the store gives it. */
  async function seedBest(page: Page) {
    const { levels } = JSON.parse(readFileSync('dist-e2e/renders/index.json', 'utf8')) as {
      levels: Record<string, { fingerprint: string }>;
    };
    // A fingerprint of its own: the fixture store's are the SVG levels', which a fall back to
    // the SVG level would match.
    const fingerprint = 'rendered-scene';
    levels['classic-001'] = { fingerprint };
    await page.route('**/renders/index.json', (route) =>
      route.fulfill({ json: { schema: 1, levels } }),
    );
    const json = JSON.parse(readFileSync('dist-e2e/renders/classic/1.json', 'utf8')) as object;
    await page.route('**/renders/classic/1.json', (route) =>
      route.fulfill({ json: { ...json, fingerprint } }),
    );
    await seedSave(page, {
      ...SEEN_HOW_TO,
      schemaVersion: 2,
      generatorVersion: GENERATOR_VERSION,
      highestUnlocked: 2,
      levels: { 1: { completed: true, bestScore: 1234, stars: 3, fingerprint } },
    });
  }
  const best = (page: Page) =>
    page.evaluate(
      () =>
        (
          JSON.parse(localStorage.getItem('spot-the-difference/save')!) as {
            levels: Record<string, { bestScore: number | null }>;
          }
        ).levels['1']!.bestScore,
    );

  for (const [what, url] of [
    ['its data', '**/renders/classic/1.json'],
    ['its Original image', '**/renders/classic/1-original.*'],
    ['its Altered image', '**/renders/classic/1-altered.*'],
  ] as const)
    test(`${what}: says so, keeps the best score, and Try again plays it`, async ({ page }) => {
      await seedBest(page);
      let down = true;
      await page.route(url, (route) => (down ? route.abort() : route.fallback()));
      await page.goto('./#/play/1');
      await expect(page.getByRole('heading', { name: "Couldn't load this level" })).toBeVisible();
      // Never the SVG level in its place, whose different scene would drop the score.
      await expect(page.getByTestId('board')).toHaveCount(0);
      expect(await best(page)).toBe(1234);

      down = false;
      await page.getByRole('button', { name: 'Try again' }).click();
      await playable(page);
      expect(await best(page)).toBe(1234);
      await completeLevel(page, 1);
    });
});

test('restarting before the images are in doesn’t start the clock (T1)', async ({ page }) => {
  await seedSave(page, SEEN_HOW_TO);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route(/\/renders\/classic\/1-altered\./, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('./#/play/1');
  await expect(page.locator('picture[data-loaded="true"]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Restart level' }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('hud-time')).toHaveText('0:00');
  release();
  await playable(page);
  await expect(page.getByTestId('hud-time')).not.toHaveText('0:00');
});

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Exported {
  id: string;
  fingerprint: string;
  differences: { id: number; bounds: Box; altered: { bounds: Box } }[];
}

const centreOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/**
 * Serves level 1 of `mode` as the render pipeline exported it: the Park level's JSON from the
 * render store release (renders-20261216-4), with every difference's hit area and outline in each
 * view measured from the object-ID pass (PRD 0003 LI3). The images stay the fixture store's.
 */
async function serveExported(page: Page, mode: 'classic' | 'perspective'): Promise<Exported> {
  const json = JSON.parse(
    readFileSync(`e2e/fixtures/exported/${mode}-001.json`, 'utf8'),
  ) as Exported;
  await page.route(`**/renders/${mode}/1.json`, (route) => route.fulfill({ json }));
  await page.route('**/renders/index.json', async (route) => {
    const response = await route.fetch();
    const index = (await response.json()) as { levels: Record<string, { fingerprint: string }> };
    index.levels[json.id] = { fingerprint: json.fingerprint };
    await route.fulfill({ response, json: index });
  });
  return json;
}

/** Each ellipse's centre, rounded, in a panel's overlay. */
async function centres(page: Page, panel: 'original' | 'altered', selector: string) {
  return page
    .locator(`svg[data-panel="${panel}"] ${selector}`)
    .evaluateAll((els) =>
      els.map((e) => [
        Math.round(Number(e.getAttribute('cx'))),
        Math.round(Number(e.getAttribute('cy'))),
      ]),
    );
}

test.describe('a level exported by the render pipeline (PRD 0003 LI3, issue #24)', () => {
  test('Classic: finds, misses, rings and hints use its exported hit areas', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    const level = await serveExported(page, 'classic');
    await page.goto('./#/play/1');
    await playable(page);

    // Where the SVG level hides a difference is just a miss here: only the renders' areas count.
    const [svg] = differenceCentres(1);
    await clickAt(page, 'original', svg!.x, svg!.y);
    await expect(page.locator('svg[data-panel="original"] [data-miss]')).toHaveCount(1);
    await expect(page.getByTestId('hud-found')).toHaveText('0 / 3');

    // A hint rings an unfound difference where the renders put it, in both images.
    await page.getByTestId('hint').click();
    const hinted = Number(await page.locator('[data-hint]').first().getAttribute('data-hint'));
    const at = centreOf(level.differences.find((x) => x.id === hinted)!.bounds);
    for (const panel of ['original', 'altered'] as const)
      expect(await centres(page, panel, '[data-hint]')).toEqual([
        [Math.round(at.x), Math.round(at.y)],
      ]);

    // Each difference is found at its exported position, on either image, and ringed there.
    for (const [i, d] of level.differences.entries()) {
      const c = centreOf(d.bounds);
      await clickAt(page, i % 2 ? 'altered' : 'original', c.x, c.y);
      if (i < level.differences.length - 1)
        await expect(page.getByTestId('hud-found')).toHaveText(`${i + 1} / 3`);
      else break;
      expect(await centres(page, 'altered', `[data-difference="${d.id}"]`)).toEqual([
        [Math.round(c.x), Math.round(c.y)],
      ]);
    }
    await page.waitForURL(/#\/complete\/1$/);
  });

  test('Perspective: each image is tested against its own exported hit areas', async ({ page }) => {
    await seedSave(page, perspectiveSave(1));
    const level = await serveExported(page, 'perspective');
    await page.goto('./#/perspective/play/1');
    await playable(page);

    // The difference that moves furthest between the two views.
    const d = level.differences.reduce((a, b) =>
      Math.abs(centreOf(b.bounds).x - centreOf(b.altered.bounds).x) >
      Math.abs(centreOf(a.bounds).x - centreOf(a.altered.bounds).x)
        ? b
        : a,
    );
    const inOriginal = centreOf(d.bounds);
    const inAltered = centreOf(d.altered.bounds);
    expect(Math.abs(inOriginal.x - inAltered.x)).toBeGreaterThan(40);

    // On the Altered image, its Original-view position is a miss.
    await clickAt(page, 'altered', inOriginal.x, inOriginal.y);
    await expect(page.locator('svg[data-panel="altered"] [data-miss]')).toHaveCount(1);
    await expect(page.getByTestId('hud-found')).toHaveText('0 / 3');

    // A hint rings its difference at that difference's own position in each image.
    await page.getByTestId('hint').click();
    const hintId = Number(await page.locator('[data-hint]').first().getAttribute('data-hint'));
    const h = level.differences.find((x) => x.id === hintId)!;
    const hO = centreOf(h.bounds);
    const hA = centreOf(h.altered.bounds);
    expect(await centres(page, 'original', '[data-hint]')).toEqual([
      [Math.round(hO.x), Math.round(hO.y)],
    ]);
    expect(await centres(page, 'altered', '[data-hint]')).toEqual([
      [Math.round(hA.x), Math.round(hA.y)],
    ]);

    // Found on the Altered image at its Altered-view position, and ringed there.
    await clickAt(page, 'altered', inAltered.x, inAltered.y);
    await expect(page.getByTestId('hud-found')).toHaveText('1 / 3');
    expect(await centres(page, 'altered', `[data-difference="${d.id}"]`)).toEqual([
      [Math.round(inAltered.x), Math.round(inAltered.y)],
    ]);

    // The rest, one on each image at that image's position, completes the level.
    for (const [i, x] of level.differences.filter((x) => x.id !== d.id).entries()) {
      const panel = i % 2 ? 'altered' : 'original';
      const c = centreOf(panel === 'altered' ? x.altered.bounds : x.bounds);
      await clickAt(page, panel, c.x, c.y);
    }
    await page.waitForURL(/#\/perspective\/complete\/1$/);
  });
});

test.describe('from the keyboard, on exported hit areas (WCAG 2.1.1, issue #35)', () => {
  for (const mode of ['classic', 'perspective'] as const)
    test(`${mode}: the crosshair and Enter complete the level`, async ({ page }) => {
      await seedSave(page, mode === 'classic' ? SEEN_HOW_TO : perspectiveSave(1));
      const level = await serveExported(page, mode);
      await page.goto(mode === 'classic' ? './#/play/1' : './#/perspective/play/1');
      await playable(page);
      const at = { x: 400, y: 300 };
      for (const [i, d] of level.differences.entries()) {
        // One on each image in turn, at that image's own position for it.
        const panel = i % 2 ? 'altered' : 'original';
        const c = centreOf(panel === 'altered' ? (d.altered ?? d).bounds : d.bounds);
        await page.locator(`svg[data-panel="${panel}"]`).focus();
        // The crosshair moves in steps of 20 and keeps its place across both images.
        for (const [axis, less, more] of [
          ['x', 'ArrowLeft', 'ArrowRight'],
          ['y', 'ArrowUp', 'ArrowDown'],
        ] as const) {
          const steps = Math.round((c[axis] - at[axis]) / 20);
          for (let n = 0; n < Math.abs(steps); n++)
            await page.keyboard.press(steps < 0 ? less : more);
          at[axis] += steps * 20;
        }
        await page.keyboard.press('Enter');
        if (i < level.differences.length - 1)
          await expect(page.getByTestId('hud-found')).toHaveText(
            `${i + 1} / ${level.differences.length}`,
          );
      }
      await page.waitForURL(/complete\/1$/);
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

test.describe('level image credits (PRD 0003 RO3, ADR-0016)', () => {
  test('Settings credits every asset of every shipped level, with its author and licence from the manifest', async ({
    page,
  }) => {
    // What the build ships: every level's JSON in its render store, and the asset manifest.
    const store = 'dist-e2e/renders';
    const used = new Set<string>();
    for (const mode of ['classic', 'perspective'])
      for (const f of readdirSync(join(store, mode)).filter((f) => f.endsWith('.json')))
        for (const a of JSON.parse(readFileSync(join(store, mode, f), 'utf8')).assets ?? [])
          used.add(a);
    expect(used.size).toBeGreaterThan(0);
    const manifest = JSON.parse(readFileSync('render/assets/manifest.json', 'utf8')) as {
      assets: { id: string; name: string; author: string; licence: string; sourceUrl: string }[];
    };
    const byId = new Map(manifest.assets.map((a) => [a.id, a]));

    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/settings');
    const credits = page.getByTestId('level-credits');
    await expect(page.getByRole('heading', { name: 'Level images' })).toBeVisible();
    await expect(credits.locator('li')).toHaveCount(used.size);
    for (const id of used) {
      const a = byId.get(id)!;
      expect(a, `${id} has a manifest entry`).toBeDefined();
      const item = credits
        .locator('li')
        .filter({ hasText: `${a.name} by ${a.author} (${a.licence})` });
      await expect(item, id).toHaveCount(1);
      await expect(item.getByRole('link', { name: a.name, exact: true })).toHaveAttribute(
        'href',
        a.sourceUrl,
      );
    }
  });
});
