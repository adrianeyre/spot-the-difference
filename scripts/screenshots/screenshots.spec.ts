import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { GENERATOR_VERSION } from '../../src/realistic/version';
import type { RenderedLevel } from '../../src/realistic/rendered';
import { clickAt } from '../../e2e/helpers';

/*
 * The documentation screenshots (docs/images/), taken from the production build. A returning
 * player is seeded with real fingerprints, so their best scores and backfilled badges are kept.
 */

const OUT = 'docs/images';
/** A Classic level as the build ships it. */
const shipped = (level: number) =>
  JSON.parse(readFileSync(`dist/renders/classic/${level}.json`, 'utf8')) as RenderedLevel;
const differenceCentres = (level: number) =>
  shipped(level).differences.map(({ bounds: b }) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }));
/** Resolves once both of a level's full images are showing. */
const playable = (page: Page) =>
  expect(page.locator('main picture[data-loaded="true"]')).toHaveCount(2);
/** 3D pictures render one at a time, slowly on software WebGL. */
const RENDER_MS = 60_000;
/** Resolves once all 12 themes' 3D thumbnails have replaced their placeholders. */
const themesDrawn = (page: Page) =>
  expect(page.locator('main [data-thumb="ready"]')).toHaveCount(12, { timeout: RENDER_MS });
/** Resolves once at least one badge shows and none is still a placeholder. */
async function badgesDrawn(page: Page) {
  await page.locator('[data-badge-image]').first().waitFor({ timeout: RENDER_MS });
  await expect(page.locator('[data-badge-skeleton]')).toHaveCount(0, { timeout: RENDER_MS });
}
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const COMPLETED = 23;

const AVATAR = {
  version: 1,
  options: { theme: 'theme-explorer', hairStyle: 'hair-quiff', pet: 'pet-dog' },
};

function returningSave() {
  const levels: Record<string, unknown> = {};
  const recent: Array<{ level: number; misses: number; stars: number }> = [];
  for (let n = 1; n <= COMPLETED; n++) {
    const stars = n % 4 === 0 ? 2 : 3;
    levels[n] = {
      completed: true,
      bestScore: stars === 3 ? 1180 + (n % 7) * 9 : 940,
      stars,
      fingerprint: shipped(n).fingerprint,
      fewestMisses: n % 4 === 0 ? 1 : 0,
      fastestSeconds: 21 + (n % 9),
    };
    recent.push({ level: n, misses: n % 4 === 0 ? 1 : 0, stars });
  }
  return {
    schemaVersion: 1,
    generatorVersion: GENERATOR_VERSION,
    highestUnlocked: COMPLETED + 1,
    levels,
    badges: {},
    stats: {
      finds: 92,
      misses: 6,
      playTimeMs: 14 * 60_000,
      completions: COMPLETED,
      perfectLevels: 17,
      cleanStreak: 3,
      cleanStreakBest: 7,
    },
    recent: recent.slice(-10),
    settings: { muted: true },
    flags: { howToPlaySeen: true },
    avatar: AVATAR,
    hintsUsed: 2,
  };
}

const NEW_WITH_HERO = {
  schemaVersion: 1,
  generatorVersion: GENERATOR_VERSION,
  avatar: AVATAR,
};

async function seed(page: Page, save: unknown) {
  await page.addInitScript((data) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('spot-the-difference/save', JSON.stringify(data));
      sessionStorage.setItem('seeded', '1');
    }
  }, save);
}

async function shoot(page: Page, name: string, opts: { fullPage?: boolean } = {}) {
  // Let fonts, pictures and 3D scenes settle.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: opts.fullPage ?? false });
}

test('home', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seed(page, returningSave());
  await page.goto('./');
  await page.getByTestId('home-hero').waitFor();
  await page.waitForTimeout(4000);
  await shoot(page, 'home');
});

test('home on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('./');
  await page.waitForTimeout(4000);
  await shoot(page, 'home-phone');
});

test('home showcase', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const showcase = page.getByRole('region', { name: /Two pictures/ });
  await showcase.waitFor();
  await showcase.locator('.ss-stage').first().waitFor();
  await page.evaluate(() => {
    const el = document.querySelector('[aria-labelledby="showcase-title"]') as HTMLElement;
    window.scrollTo(0, el.offsetTop - 16);
  });
  await shoot(page, 'home-showcase');
  await page.locator('ul[aria-label="Features"]').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -24));
  await shoot(page, 'home-features');
});

test('home perspective tile', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const tile = page.getByTestId('perspective-tile');
  await tile.waitFor();
  await tile.scrollIntoViewIfNeeded();
  await tile.locator('.ss-stage').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500);
  await tile.screenshot({ path: `${OUT}/home-perspective.png` });
});

test('perspective how to play', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // The returning player has completed Classic level 10, so Perspective level 1 is open, and
  // has not yet seen its How to play.
  await seed(page, returningSave());
  await page.goto('./#/perspective/play/1');
  const dialog = page.getByRole('dialog', { name: 'Perspective How to play' });
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Next' }).click();
  await shoot(page, 'how-to-play-perspective');
});

test('how to play', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, NEW_WITH_HERO);
  await page.goto('./#/play/1');
  const dialog = page.getByRole('dialog', { name: 'How to play', exact: true });
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Next' }).click();
  await shoot(page, 'how-to-play');
});

test('a level, with a find and a hint', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seed(page, returningSave());
  await page.goto('./#/play/12');
  await playable(page);
  const [first] = differenceCentres(12);
  await clickAt(page, 'original', first!.x, first!.y);
  await page.keyboard.press('h');
  await page.mouse.move(5, 5);
  await shoot(page, 'level');
});

test('a Perspective level, from overhead', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seed(page, {
    ...returningSave(),
    schemaVersion: 2,
    flags: { howToPlaySeen: true, perspectiveHowToPlaySeen: true },
    perspective: { highestUnlocked: 144, levels: {} },
  });
  await page.goto('./#/perspective/play/144');
  await playable(page);
  await shoot(page, 'level-perspective');
});

test('a level on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page, returningSave());
  await page.goto('./#/play/7');
  await playable(page);
  await shoot(page, 'level-phone');
});

test('level complete', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, returningSave());
  const level = COMPLETED + 1;
  await page.goto(`./#/play/${level}`);
  await playable(page);
  for (const d of differenceCentres(level)) await clickAt(page, 'original', d.x, d.y);
  await page.waitForURL(new RegExp(`#/complete/${level}$`));
  // The live 3D avatar replaces its flat portrait.
  await expect(page.getByTestId('complete-avatar').locator('[data-avatar-portrait]')).toHaveCount(
    0,
    { timeout: RENDER_MS },
  );
  await badgesDrawn(page);
  await shoot(page, 'level-complete');
});

test('journey map', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seed(page, returningSave());
  await page.goto('./#/map');
  await page.locator('canvas').first().waitFor();
  await page.waitForTimeout(5000);
  await shoot(page, 'map');
});

test('progress and badges', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seed(page, returningSave());
  await page.goto('./#/progress');
  await badgesDrawn(page);
  await shoot(page, 'progress');
});

test('choose your hero', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('./#/hero');
  await page.waitForTimeout(4000);
  await shoot(page, 'hero');
});

test('avatar editor', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seed(page, returningSave());
  await page.goto('./#/avatar');
  await themesDrawn(page);
  await shoot(page, 'avatar-editor');
});

test('settings', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await seed(page, returningSave());
  await page.goto('./#/settings');
  await shoot(page, 'settings');
});

test('page not found', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto('./#/no-such-page');
  await page.locator('main .ss-stage').waitFor();
  await shoot(page, 'not-found');
});
