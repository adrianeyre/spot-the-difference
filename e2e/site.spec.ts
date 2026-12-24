import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { differenceCentres, seedSave, SEEN_HOW_TO } from './helpers';

/** Axe's WCAG 2.2 A/AA rules, as in a11y.spec.ts. */
async function violations(page: Page, exclude: string[] = []) {
  let builder = new AxeBuilder({ page }).withTags([
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
  ]);
  for (const e of exclude) builder = builder.exclude(e);
  const { violations: found } = await builder.analyze();
  return found.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
}

/** `root` shows `count` pictures, each a full-size level render that has loaded (PRD 0003 LI8). */
async function expectRenders(root: Locator, count: number) {
  const images = root.locator('.sd-pic img');
  await expect(images).toHaveCount(count);
  await expect(root.locator('.sd-pic__photo[data-loaded="true"]')).toHaveCount(count);
  for (const img of await images.all()) {
    expect(await img.evaluate((el: HTMLImageElement) => [el.currentSrc, el.naturalWidth])).toEqual([
      expect.stringMatching(/\/renders\/(classic|perspective)\/\d+-(original|altered)\.avif$/),
      1600,
    ]);
  }
}

test.describe('SEO, metadata and icons', () => {
  test('the page carries its title, description, canonical URL, social cards and structured data', async ({
    page,
  }) => {
    await page.goto('./');
    const head = page.locator('head');
    await expect(head.locator('meta[name="description"]')).toHaveAttribute('content', /200 levels/);
    await expect(head.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://spot-the-difference.adrianeyre.co.uk/',
    );
    for (const property of ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']) {
      await expect(head.locator(`meta[property="${property}"]`)).toHaveCount(1);
    }
    await expect(head.locator('meta[name="twitter:card"]')).toHaveAttribute(
      'content',
      'summary_large_image',
    );
    const data = JSON.parse(
      (await head.locator('script[type="application/ld+json"]').textContent()) ?? '{}',
    ) as { '@graph': Array<{ '@type': string | string[]; name: string }> };
    expect(data['@graph'].some((n) => [n['@type']].flat().includes('VideoGame'))).toBe(true);
  });

  test('every icon, the manifest, the sitemap and robots.txt are served', async ({
    page,
    request,
  }) => {
    await page.goto('./');
    const hrefs = await page
      .locator('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')
      .evaluateAll((links) => links.map((l) => (l as HTMLLinkElement).href));
    const manifest = (await (await request.get('manifest.webmanifest')).json()) as {
      icons: Array<{ src: string; purpose: string }>;
    };
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    const urls = [
      ...hrefs,
      ...manifest.icons.map((i) => new URL(i.src, page.url()).href),
      new URL('og-image.png', page.url()).href,
      new URL('browserconfig.xml', page.url()).href,
      new URL('icons/mstile-150x150.png', page.url()).href,
      new URL('sitemap.xml', page.url()).href,
      new URL('robots.txt', page.url()).href,
    ];
    for (const url of urls) expect((await request.get(url)).status(), url).toBe(200);
  });
});

test.describe('site footer', () => {
  test.use({ reducedMotion: 'reduce' });

  test('is on every screen, and its version opens the changelog', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    for (const hash of ['#/', '#/levels', '#/settings', '#/play/1']) {
      await page.goto(`./${hash}`);
      await expect(page.getByTestId('site-footer'), hash).toBeVisible();
    }
    await page.getByRole('button', { name: /^Version: \d+\.\d+\.\d+, changelog$/ }).click();
    await expect(page.getByRole('dialog', { name: 'Changelog' })).toBeVisible();
  });

  test('every footer dialog passes axe, traps nothing behind it, and closes with Escape', async ({
    page,
  }) => {
    await page.goto('./#/settings');
    const footer = page.getByTestId('site-footer');
    const buttons = footer.getByRole('button');
    await expect(buttons).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      const opener = buttons.nth(i);
      const name = (await opener.textContent()) ?? String(i);
      await opener.click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: /^Close / })).toBeFocused();
      expect(await violations(page), name).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
    }
  });

  test('never hides the focused element (WCAG 2.4.11)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('./#/settings');
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeFocused();
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      const covered = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        const footer = document.querySelector('[data-testid="site-footer"]');
        if (!el || !footer || footer.contains(el)) return false;
        const r = el.getBoundingClientRect();
        // Entirely below the footer's top edge, and so entirely hidden behind it.
        return r.top >= footer.getBoundingClientRect().top;
      });
      expect(covered, `Tab ${i + 1}`).toBe(false);
    }
  });

  test('the game board fits above it', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    const board = await page.getByTestId('board').boundingBox();
    const footer = await page.getByTestId('site-footer').boundingBox();
    expect(board!.y + board!.height).toBeLessThanOrEqual(footer!.y + 1);
  });
});

test.describe('keyboard play', () => {
  test('the crosshair moves with the arrow keys and Enter checks the spot (WCAG 2.1.1)', async ({
    page,
  }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    const altered = page.locator('svg[data-panel="altered"]');
    await altered.focus();
    await expect(altered).toBeFocused();
    const [d] = differenceCentres(1);
    // The crosshair starts at the centre (400, 300) and moves 20 units a step.
    const dx = Math.round((d!.x - 400) / 20);
    const dy = Math.round((d!.y - 300) / 20);
    for (let i = 0; i < Math.abs(dx); i++)
      await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    for (let i = 0; i < Math.abs(dy); i++)
      await page.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('hud-found')).toHaveText('1 / 3');
    await expect(page.getByTestId('hud-status')).toHaveText(
      /Found one\. 1 of 3 found\. Score 100\./,
    );
  });
});

test.describe('motion', () => {
  test('the moving home scene can be paused (WCAG 2.2.2)', async ({ page }) => {
    await page.goto('./');
    const toggle = page.getByRole('button', { name: 'Pause animation' });
    await expect(toggle).toBeVisible({ timeout: 15_000 });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  test('the looping showcase demo can be paused, and the showcase passes axe', async ({ page }) => {
    await page.goto('./');
    const showcase = page.getByRole('region', { name: /Two pictures/ });
    await expect(showcase).toBeAttached({ timeout: 15_000 });
    await showcase.scrollIntoViewIfNeeded();
    // The demo is decorative: hidden from assistive technology, described in text.
    await expect(showcase.locator('[aria-hidden="true"] .ss-stage').first()).toBeVisible();
    await expectRenders(showcase.locator('figure').first(), 2);
    const toggle = showcase.getByRole('button', { name: 'Pause demo' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    // Paused, the demo shows its finished round.
    await expect(showcase.getByText('Level complete!')).toBeAttached();
    expect(await violations(page, ['canvas'])).toEqual([]);
  });

  test('How to play and Page not found show their illustrations', async ({ page }) => {
    await page.goto('./#/no-such-page');
    await expect(page.locator('main .ss-stage')).toBeVisible();
    await expectRenders(page.locator('main'), 2);
    await page.goto('./#/settings');
    await page.getByRole('button', { name: 'Show How to play' }).click();
    const dialog = page.getByRole('dialog', { name: 'How to play' });
    for (let step = 0; step < 3; step++) {
      await expect(dialog.locator(`[data-step="${step}"] .ss-stage`)).toBeVisible();
      await expectRenders(dialog, step === 2 ? 1 : 2);
      // Each card's demo plays to its payoff: a ring on the find, then a ring for the hint.
      if (step === 1) await expect(dialog.locator('.sd-ring[data-on="true"]')).toHaveCount(1);
      if (step === 2) await expect(dialog.locator('.sd-hint[data-on="true"]')).toHaveCount(1);
      if (step < 2) await dialog.getByRole('button', { name: 'Next' }).click();
    }
  });
});
