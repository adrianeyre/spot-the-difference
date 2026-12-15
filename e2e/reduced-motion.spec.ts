import { expect, test, type Locator, type Page } from '@playwright/test';
import { completeLevel, HERO_CHOSEN, perspectiveSave, seedSave, SEEN_HOW_TO } from './helpers';

/*
 * Issue #36 / H6 / WCAG 2.3.3: with `prefers-reduced-motion: reduce`, nothing on any screen
 * keeps moving. Each screen is given time to load and settle, no CSS animation or transition
 * may still be running, and once two frames match the screen must still match 1.5 s later.
 * This covers CSS, the Stageshow demos and the three.js canvases (Home hero, journey map,
 * avatars, badges) alike. The game timer is the only thing allowed to change; it is masked.
 */

test.use({ reducedMotion: 'reduce' });

const progressed = {
  ...SEEN_HOW_TO,
  highestUnlocked: 3,
  levels: {
    1: { completed: true, bestScore: 1100, stars: 2 },
    2: { completed: true, bestScore: 1250, stars: 3 },
  },
};

async function expectStill(page: Page, mask: Locator[] = []) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);

  const running = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.playState === 'running')
      .map((a) => {
        const target = (a.effect as KeyframeEffect | null)?.target as Element | null;
        const name = (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty;
        return `${name ?? 'animation'} on ${target?.className || target?.tagName || '?'}`;
      }),
  );
  expect(running, 'animations still running under reduced motion').toEqual([]);

  // Thumbnails and 3D views may still be loading in, and under load one can stall for a
  // second: wait for three matching frames in a row (loading ends; perpetual motion never
  // does), then require the screen to stay still.
  const frame = () => page.screenshot({ mask, animations: 'allow' });
  let previous = await frame();
  let stable = 0;
  await expect
    .poll(
      async () => {
        const next = await frame();
        stable = next.equals(previous) ? stable + 1 : 0;
        previous = next;
        return stable >= 2;
      },
      { timeout: 30_000, intervals: [1000] },
    )
    .toBe(true);
  await page.waitForTimeout(1500);
  expect((await frame()).equals(previous), 'the screen kept changing under reduced motion').toBe(
    true,
  );
}

test('Home, including the 3D hero and the logo puzzle', async ({ page }) => {
  await seedSave(page, progressed);
  await page.goto('./');
  await expect(page.getByTestId('home-hero')).toBeVisible();
  await expectStill(page);
  await page.getByRole('button', { name: 'Show me' }).click();
  await expectStill(page);
});

test('Home showcase demo and feature cards', async ({ page }) => {
  await page.goto('./');
  const showcase = page.getByRole('region', { name: /Two pictures/ });
  await showcase.scrollIntoViewIfNeeded();
  await expect(showcase.locator('.ss-stage').first()).toBeVisible();
  await expectStill(page);
  await page.locator('ul[aria-label="Features"]').scrollIntoViewIfNeeded();
  await expectStill(page);
  // The Perspective tile shows its shifted view at once (PRD 0002 PX8).
  const tile = page.getByTestId('perspective-tile');
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('[data-shifted="true"]')).toBeAttached();
  await expectStill(page);
});

test('How to play cards', async ({ page }) => {
  await seedSave(page, HERO_CHOSEN);
  await page.goto('./#/play/1');
  const dialog = page.getByRole('dialog', { name: 'How to play' });
  for (let step = 0; step < 3; step++) {
    await expect(dialog.locator(`[data-step="${step}"] .ss-stage`)).toBeVisible();
    await expectStill(page, [page.getByTestId('hud-time')]);
    if (step < 2) await dialog.getByRole('button', { name: 'Next' }).click();
  }
});

test('Perspective How to play cards', async ({ page }) => {
  await seedSave(page, { ...perspectiveSave(1), flags: { howToPlaySeen: true } });
  await page.goto('./#/perspective/play/1');
  const dialog = page.getByRole('dialog', { name: 'Perspective How to play' });
  for (let step = 0; step < 2; step++) {
    await expect(dialog.locator(`[data-step="${step}"] .ss-stage`)).toBeVisible();
    await expectStill(page, [page.getByTestId('hud-time')]);
    if (step < 1) await dialog.getByRole('button', { name: 'Next' }).click();
  }
});

test('Game with a hint ring showing', async ({ page }) => {
  await seedSave(page, SEEN_HOW_TO);
  await page.goto('./#/play/1');
  await page.locator('svg[data-panel="altered"]').waitFor();
  await page.keyboard.press('h');
  await expectStill(page, [page.getByTestId('hud-time')]);
});

test('Level Complete with the badge reveal and avatar', async ({ page }) => {
  await seedSave(page, SEEN_HOW_TO);
  await page.goto('./#/play/1');
  await completeLevel(page, 1);
  await expect(page.getByTestId('badge-reveal')).toBeVisible();
  await expectStill(page);
});

test('Journey map', async ({ page }) => {
  await seedSave(page, progressed);
  await page.goto('./#/map');
  await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
  await expectStill(page);
});

test('Choose your hero and the avatar editor', async ({ page }) => {
  await page.goto('./#/hero/1');
  await expect(page.getByRole('radiogroup', { name: 'Avatar theme' })).toBeVisible();
  await expectStill(page);
  await seedSave(page, SEEN_HOW_TO);
  await page.goto('./#/avatar');
  await expect(page.getByRole('tab', { name: 'Theme' })).toBeVisible();
  await expectStill(page);
});

test('Progress and badge detail', async ({ page }) => {
  await seedSave(page, progressed);
  await page.goto('./#/progress');
  await expect(page.getByTestId('progress-stats')).toBeVisible();
  await expectStill(page);
  await page.locator('[data-badge="milestone-1"]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectStill(page);
});

test('Page not found', async ({ page }) => {
  await page.goto('./#/no-such-page');
  await expect(page.locator('main .ss-stage')).toBeVisible();
  await expectStill(page);
});
