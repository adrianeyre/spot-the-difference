import { expect, test } from '@playwright/test';
import {
  clickAt,
  completeLevel,
  completePerspectiveLevel,
  perspectiveCentres,
  perspectiveSave,
  seedSave,
  SEEN_HOW_TO,
  shiftedPoint,
} from './helpers';

/** The first Perspective level with a difference whose two positions are clearly apart. */
const SHIFTED_LEVEL = (() => {
  for (let n = 1; n <= 200; n++) if (shiftedPoint(n)) return n;
  throw new Error('no Perspective level with a clearly shifted difference');
})();

test.describe('Perspective mode on the board (PRD 0002 PB1–PB5)', () => {
  test('plays a level to completion, finding differences in alternating images', async ({
    page,
  }) => {
    await seedSave(page, perspectiveSave(SHIFTED_LEVEL));
    await page.goto(`./#/perspective/play/${SHIFTED_LEVEL}`);
    await expect(page.getByTestId('hud-mode')).toHaveText('Perspective');

    // A click on the Original image at a difference's Altered-view position is a miss there.
    const p = shiftedPoint(SHIFTED_LEVEL)!;
    await clickAt(page, 'original', p.x, p.y);
    await expect(page.locator('svg[data-panel="original"] [data-miss]')).toHaveCount(1);
    await expect(page.locator('svg[data-panel="altered"] [data-miss]')).toHaveCount(0);
    await expect(page.getByTestId('hud-found')).toHaveText(/^0 \//);

    // A find on the Original circles it on the Altered image only (PB2).
    const centres = perspectiveCentres(SHIFTED_LEVEL);
    const [first] = centres;
    await clickAt(page, 'original', first!.original.x, first!.original.y);
    await expect(page.locator('svg[data-panel="altered"] [data-difference]')).toHaveCount(1);
    await expect(page.locator('svg[data-panel="original"] [data-difference]')).toHaveCount(0);
    await expect(page.getByTestId('hud-found')).toHaveText(new RegExp(`^1 / ${centres.length}$`));

    // Clicking it again in the Altered image, at its Altered position, is ignored (PB3).
    await clickAt(page, 'altered', first!.altered.x, first!.altered.y);
    await expect(page.getByTestId('hud-found')).toHaveText(new RegExp(`^1 / ${centres.length}$`));

    // The rest, alternating between the images, each at that image's own position.
    for (const [i, d] of centres.slice(1).entries()) {
      const panel = i % 2 === 0 ? 'altered' : 'original';
      await clickAt(page, panel, d[panel].x, d[panel].y);
    }
    await page.waitForURL(new RegExp(`#/perspective/complete/${SHIFTED_LEVEL}$`));
    await expect(page.getByRole('heading', { name: 'Level complete!' })).toBeVisible();
  });

  test('a hint rings the difference in each view (PB4)', async ({ page }) => {
    await seedSave(page, perspectiveSave(SHIFTED_LEVEL));
    await page.goto(`./#/perspective/play/${SHIFTED_LEVEL}`);
    await page.getByTestId('hint').click();
    await expect(page.locator('[data-hint]')).toHaveCount(2);
    await expect(page.getByTestId('hint')).toHaveAccessibleName(/^Hint ?, 9 of 10 left$/);
  });

  test('Classic mode shows no mode label', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('hud-mode')).toHaveCount(0);
  });
});

test.describe('Perspective routes and unlocking (PRD 0002 M3–M5, PX4)', () => {
  test('is locked until Classic level 10 is completed; then level 1 can be played and completed', async ({
    page,
  }) => {
    await seedSave(page, {
      ...SEEN_HOW_TO,
      highestUnlocked: 10,
      levels: Object.fromEntries(
        Array.from({ length: 9 }, (_, i) => [i + 1, { completed: true, bestScore: 800, stars: 2 }]),
      ),
    });

    // Locked: Perspective routes go to the journey map, and the level list's mode switch says
    // how to unlock.
    await page.goto('./#/perspective/play/1');
    await expect(page).toHaveURL(/#\/map$/);
    await page.goto('./#/levels');
    await expect(page.getByRole('radio', { name: 'Perspective' })).toBeDisabled();
    await expect(page.getByTestId('mode-locked')).toHaveText('Complete Classic level 10 to unlock');
    await expect(page.locator('a[data-perspective-level]')).toHaveCount(0);

    // Complete Classic level 10.
    await page.goto('./#/play/10');
    await completeLevel(page, 10);

    // Perspective level 1 is now open from the level list; level 2 is not.
    await page.goto('./#/levels');
    await page.getByRole('radio', { name: 'Perspective' }).check();
    await page.locator('a[data-perspective-level="1"]').click();
    await expect(page).toHaveURL(/#\/perspective\/play\/1$/);
    await page.goto('./#/perspective/play/2');
    await expect(page).toHaveURL(/#\/map$/);

    await page.goto('./#/perspective/play/1');
    // The first Perspective level opens with its How to play (PRD 0002 PX5).
    await page
      .getByRole('dialog', { name: 'Perspective How to play' })
      .getByRole('button', { name: 'Skip' })
      .click();
    await completePerspectiveLevel(page, 1);
    await expect(page.getByRole('heading', { name: 'Level complete!' })).toBeVisible();
    await expect(page.getByText('New best!')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Next level' })).toHaveAttribute(
      'href',
      '#/perspective/play/2',
    );
    await expect(page.getByRole('link', { name: 'Replay' })).toHaveAttribute(
      'href',
      '#/perspective/play/1',
    );

    // Completing level 1 unlocks level 2 (M4), and is recorded as the last-played mode.
    await page.getByRole('link', { name: 'Next level' }).click();
    await expect(page).toHaveURL(/#\/perspective\/play\/2$/);
    await expect(page.getByTestId('board')).toBeVisible();
    const save = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('spot-the-difference/save')!),
    );
    expect(save.lastMode).toBe('perspective');
    expect(save.perspective.levels['1'].completed).toBe(true);
    expect(save.perspective.highestUnlocked).toBe(2);
    // Classic progress is kept separately (PP1).
    expect(save.levels['1'].completed).toBe(true);
  });
});
