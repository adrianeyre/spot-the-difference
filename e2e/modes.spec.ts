import { expect, test, type Page } from '@playwright/test';
import {
  completeLevel,
  completePerspectiveLevel,
  perspectiveSave,
  seedSave,
  SEEN_HOW_TO,
} from './helpers';

/**
 * The mode switch on Home, the journey map and the level list (PRD 0002 PX1–PX3, issue #16),
 * the Perspective How to play (PX5, PX7, issue #17) and the Perspective showcase tile (PX8,
 * issue #19).
 */

/**
 * Classic levels 1–10 done (Classic total 8,000, current stop 11) and Perspective levels 1–3
 * done with 3 stars (Perspective total 3,000, current stop 4); Perspective was played last.
 */
const bothModes = {
  ...perspectiveSave(4),
  perspective: {
    highestUnlocked: 4,
    levels: Object.fromEntries(
      [1, 2, 3].map((l) => [l, { completed: true, bestScore: 1000, stars: 3 }]),
    ),
  },
  lastMode: 'perspective',
};

/** Classic levels 1–2 done: Perspective mode is still locked. */
const early = {
  ...SEEN_HOW_TO,
  highestUnlocked: 3,
  levels: {
    1: { completed: true, bestScore: 1100, stars: 2 },
    2: { completed: true, bestScore: 1250, stars: 3 },
  },
};

const modeGroup = (page: Page) => page.getByRole('radiogroup', { name: 'Mode' });

test.describe('Home mode switch (PX1)', () => {
  test('Continue opens the last-played mode and names it', async ({ page }) => {
    await seedSave(page, bothModes);
    await page.goto('./');
    const cont = page.getByRole('link', { name: /^Continue/ });
    await expect(cont).toHaveText(/Continue: Perspective 4/);
    await expect(modeGroup(page).getByRole('radio', { name: 'Perspective' })).toBeChecked();
    await expect(page.getByTestId('home-stats')).toContainText('3,000');
    await expect(page.getByTestId('home-stats')).toContainText('Perspective mode');
    await cont.click();
    await expect(page).toHaveURL(/#\/perspective\/play\/4$/);
    await expect(page.getByTestId('hud-mode')).toHaveText('Perspective');
  });

  test('the switch changes what Continue and the stats line refer to, by keyboard', async ({
    page,
  }) => {
    await seedSave(page, bothModes);
    await page.goto('./');
    // Native radios: focus the checked one, and the arrow keys move between modes.
    await modeGroup(page).getByRole('radio', { name: 'Perspective' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(modeGroup(page).getByRole('radio', { name: 'Classic' })).toBeChecked();
    await expect(modeGroup(page).getByRole('radio', { name: 'Classic' })).toBeFocused();
    await expect(page.getByRole('link', { name: /^Continue/ })).toHaveText(/Continue: Level 11/);
    await expect(page.getByTestId('home-stats')).toContainText('8,000');
    await expect(page.getByRole('link', { name: /^Continue/ })).toHaveAttribute(
      'href',
      '#/play/11',
    );
    // The choice carries to the level list.
    await page.goto('./#/levels');
    await expect(modeGroup(page).getByRole('radio', { name: 'Classic' })).toBeChecked();
    await expect(page.locator('a[data-level="11"]')).toBeVisible();
  });

  test('before Classic level 10, Perspective is shown but locked, with how to unlock it', async ({
    page,
  }) => {
    await seedSave(page, early);
    await page.goto('./');
    await expect(page.getByRole('link', { name: /^Continue/ })).toHaveText(/Continue: Level 3/);
    const perspective = modeGroup(page).getByRole('radio', { name: 'Perspective' });
    await expect(perspective).toBeVisible();
    await expect(perspective).toBeDisabled();
    await expect(perspective).toHaveAccessibleDescription('Complete Classic level 10 to unlock');
    await expect(page.getByTestId('mode-locked')).toHaveText('Complete Classic level 10 to unlock');
  });

  test('completing a level makes its mode the one Continue opens', async ({ page }) => {
    await seedSave(page, { ...bothModes, lastMode: 'classic' });
    await page.goto('./');
    await expect(page.getByRole('link', { name: /^Continue/ })).toHaveText(/Continue: Level 11/);
    await page.goto('./#/perspective/play/4');
    await completePerspectiveLevel(page, 4);
    await page.goto('./');
    await expect(page.getByRole('link', { name: /^Continue/ })).toHaveText(
      /Continue: Perspective 5/,
    );
  });
});

test.describe('Level list mode switch (PX3)', () => {
  test('shows each mode’s progress with the same lock and play rules', async ({ page }) => {
    await seedSave(page, bothModes);
    await page.goto('./#/levels');
    const list = page.getByTestId('level-list');
    await expect(list).toHaveAttribute('data-mode', 'perspective');
    await expect(page.getByTestId('total-score')).toHaveText('3,000');
    await expect(page.locator('a[data-perspective-level="3"]')).toContainText('1000');
    await expect(page.locator('a[data-perspective-level="4"]')).toContainText('Play');
    await expect(page.locator('a[data-perspective-level="5"]')).toHaveCount(0);
    await expect(page.locator('a[data-level]')).toHaveCount(0);

    await modeGroup(page).getByRole('radio', { name: 'Classic' }).check();
    await expect(list).toHaveAttribute('data-mode', 'classic');
    await expect(page.getByTestId('total-score')).toHaveText('8,000');
    await expect(page.locator('a[data-level="11"]')).toContainText('Play');
    await expect(page.locator('a[data-level="12"]')).toHaveCount(0);
    await expect(page.locator('a[data-perspective-level]')).toHaveCount(0);
  });

  test('is the fallback without WebGL, with the map screen’s switch', async ({ page }) => {
    await seedSave(page, bothModes);
    await page.goto('./?nowebgl#/map');
    await expect(page.getByText('can’t show the 3D map')).toBeVisible();
    await expect(modeGroup(page)).toHaveCount(1);
    await expect(page.locator('a[data-perspective-level="4"]')).toBeVisible();
    await modeGroup(page).getByRole('radio', { name: 'Classic' }).check();
    await expect(page.locator('a[data-level="11"]')).toBeVisible();
  });
});

test.describe('Journey map mode switch (PX2)', () => {
  test('switching mode changes stops, stars and the current stop, but builds no landmarks', async ({
    page,
  }) => {
    // A full map load on CI's software WebGL.
    test.slow();
    await seedSave(page, bothModes);
    await page.goto('./#/map');
    await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
    const built = () =>
      page.evaluate(
        () => (window as unknown as { __mapLandmarksBuilt: number }).__mapLandmarksBuilt,
      );
    expect(await built()).toBe(200);

    const stop = (n: number) => page.locator(`button[data-level="${n}"]`);
    // Perspective, the last-played mode: stops 1–3 done with 3 stars, 4 current, 5 locked.
    await expect(stop(3)).toHaveAttribute('data-state', 'completed');
    await expect(stop(3)).toHaveAccessibleName(/^Perspective level 3, .*3 of 3 stars/);
    await expect(stop(4)).toHaveAttribute('data-state', 'current');
    await expect(stop(5)).toHaveAttribute('data-state', 'locked');
    await expect(page.getByTestId('map-total-score')).toHaveText('3,000');

    await modeGroup(page).getByRole('radio', { name: 'Classic' }).check();
    await expect(stop(3)).toHaveAccessibleName(/^Level 3, .*2 of 3 stars/);
    await expect(stop(4)).toHaveAttribute('data-state', 'completed');
    await expect(stop(11)).toHaveAttribute('data-state', 'current');
    await expect(stop(12)).toHaveAttribute('data-state', 'locked');
    await expect(page.getByTestId('map-total-score')).toHaveText('8,000');

    // The stop card plays the shown mode's level.
    await stop(11).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog').getByRole('link', { name: 'Play' })).toHaveAttribute(
      'href',
      '#/play/11',
    );
    await page.keyboard.press('Escape');
    await modeGroup(page).getByRole('radio', { name: 'Perspective' }).check();
    await stop(4).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toContainText('Perspective level 4');
    await expect(page.getByRole('dialog').getByRole('link', { name: 'Play' })).toHaveAttribute(
      'href',
      '#/perspective/play/4',
    );
    await page.keyboard.press('Escape');

    // Landmarks are shared: switching rebuilt none of them (JM12).
    expect(await built()).toBe(200);
    await expect(page.locator('body[data-map-avatar="idle"]')).toBeAttached();
  });

  test('after a Perspective completion the avatar walks on in Perspective mode (JM11)', async ({
    page,
  }) => {
    // A level, then a map load and a walk, on CI's software WebGL.
    test.slow();
    await seedSave(page, { ...bothModes, lastMode: 'classic' });
    await page.goto('./#/perspective/play/4');
    await completePerspectiveLevel(page, 4);
    await page.getByRole('link', { name: 'Map' }).last().click();
    await expect(modeGroup(page).getByRole('radio', { name: 'Perspective' })).toBeChecked();
    await expect(page.locator('button[data-level="5"]')).toHaveAttribute('data-state', 'current');
    await expect(page.locator('body[data-map-avatar="walking"]')).toBeAttached({
      timeout: 45_000,
    });
    await expect(page.locator('body[data-map-avatar="arrived"]')).toBeAttached({
      timeout: 90_000,
    });
  });

  test('a Classic completion still walks on in Classic mode', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedSave(page, { ...bothModes, highestUnlocked: 11 });
    await page.goto('./#/play/11');
    await completeLevel(page, 11);
    await page.getByRole('link', { name: 'Map' }).last().click();
    await expect(modeGroup(page).getByRole('radio', { name: 'Classic' })).toBeChecked();
    await expect(page.locator('button[data-level="12"]')).toHaveAttribute('data-state', 'current');
    await expect(page.locator('body[data-map-avatar="arrived"]')).toBeAttached({
      timeout: 20_000,
    });
  });
});

test.describe('Perspective How to play (PX5, PX7)', () => {
  /** Perspective open, but its How to play not yet seen. */
  const unseen = { ...perspectiveSave(2), flags: { howToPlaySeen: true } };

  test('shows on the first Perspective level entered, not the second; the timer waits', async ({
    page,
  }) => {
    await seedSave(page, unseen);
    await page.goto('./#/perspective/play/2');
    const dialog = page.getByRole('dialog', { name: 'Perspective How to play' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: /Same scene, new angle/ })).toBeVisible();
    await expect(dialog.locator('[data-step="0"] .ss-stage')).toBeVisible();
    // The timer doesn't run while it is open (HP2).
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('hud-time')).toHaveText('0:00');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.getByRole('heading', { name: /Only real changes count/ })).toBeVisible();
    await expect(dialog).toContainText('hides');
    await expect(dialog.locator('[data-step="1"] .ss-stage')).toBeVisible();
    await dialog.getByRole('button', { name: 'Let’s play!' }).click();
    await expect(dialog).toBeHidden();

    // Remembered in the save: the next Perspective level starts straight away.
    const save = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('spot-the-difference/save')!),
    );
    expect(save.flags.perspectiveHowToPlaySeen).toBe(true);
    await page.goto('./#/perspective/play/1');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('can be skipped, and the Classic How to play is not shown instead', async ({ page }) => {
    await seedSave(page, unseen);
    await page.goto('./#/perspective/play/1');
    const dialog = page.getByRole('dialog', { name: 'Perspective How to play' });
    await dialog.getByRole('button', { name: 'Skip' }).click();
    await expect(dialog).toBeHidden();
    await page.goto('./#/play/1');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('Settings offers both introductions again', async ({ page }) => {
    await seedSave(page, perspectiveSave(1));
    await page.goto('./#/settings');
    const replay = page.getByRole('button', { name: 'Show Perspective How to play' });
    await replay.click();
    const dialog = page.getByRole('dialog', { name: 'Perspective How to play' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-mode="perspective"] .ss-stage')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(replay).toBeFocused();
    await page.getByRole('button', { name: 'Show How to play', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'How to play', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Find the differences/ })).toBeVisible();
  });
});

test.describe('Perspective showcase tile (PX8)', () => {
  test('shows a real Perspective level, decoratively, described in text', async ({ page }) => {
    await page.goto('./');
    const tile = page.getByTestId('perspective-tile');
    await tile.scrollIntoViewIfNeeded();
    await expect(tile.getByRole('heading', { name: 'Perspective mode.' })).toBeVisible();
    await expect(tile).toContainText('from a different angle');
    // The picture is hidden from assistive technology and holds both images.
    const picture = tile.locator('[aria-hidden="true"]').first();
    await expect(picture.locator('.ss-stage')).toBeVisible();
    await expect(picture.locator('.sd-pic')).toHaveCount(3);
    await expect(tile.getByRole('img')).toHaveCount(0);
    // The straight-on view, then the level's own overhead one, crossfaded in over it.
    await expect(picture.locator('.sd-pic img').last()).toHaveAttribute(
      'src',
      /perspective\/144-altered/,
    );
    await expect(picture.locator('[data-shifted="true"]')).toBeAttached();
  });
});
