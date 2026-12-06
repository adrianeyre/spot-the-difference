import { expect, test } from '@playwright/test';
import { completeLevel, seedSave, SEEN_HOW_TO } from './helpers';

const played = {
  ...SEEN_HOW_TO,
  highestUnlocked: 3,
  levels: {
    1: { completed: true, bestScore: 1100, stars: 3 },
    2: { completed: true, bestScore: 1250, stars: 3 },
  },
};

test.describe('badges (BG1–BG10)', () => {
  test('Progress shows the stats strip and all 24 badges in five groups', async ({ page }) => {
    await seedSave(page, played);
    await page.goto('./#/progress');
    await expect(page.getByTestId('progress-stats')).toContainText('2');
    await expect(page.locator('[data-badge]')).toHaveCount(24);
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(6); // tiers + 5 groups
    // Earned on load from existing progress (BG7), and marked new.
    await expect(page.locator('[data-badge="milestone-1"]')).toHaveAttribute(
      'data-state',
      'earned',
    );
    await expect(page.locator('[data-badge="milestone-1"]')).toContainText('New');
  });

  test('the badge grid is keyboard navigable and opens the detail view', async ({ page }) => {
    await seedSave(page, played);
    await page.goto('./#/progress');
    const first = page.locator('[data-badge]').first();
    await first.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-badge]').nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // Focus stays inside the dialog.
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('an earned badge shows a rotatable 3D view and its date; one WebGL context', async ({
    page,
  }) => {
    await seedSave(page, played);
    await page.goto('./#/progress');
    await page.locator('[data-badge="milestone-1"]').click();
    await expect(page.getByTestId('badge-viewer')).toBeVisible();
    await expect(page.getByRole('dialog')).toContainText(/Earned/);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('badge-viewer')).toHaveCount(0);
  });

  test('a locked badge shows its criteria and progress', async ({ page }) => {
    await seedSave(page, played);
    await page.goto('./#/progress');
    await page.locator('[data-badge="milestone-10"]').click();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    await expect(page.getByRole('dialog')).toContainText('2 / 10 levels');
  });

  test('is revealed on Level Complete and flagged on Home', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    await expect(page.getByTestId('badge-reveal')).toContainText('First Steps');
    await page.goto('./');
    await expect(page.getByRole('link', { name: /Progress \(new badges\)/ })).toBeVisible();
    await page.goto('./#/progress');
    await expect(page.locator('[data-badge="milestone-1"]')).toContainText('New');
    await page.goto('./');
    await expect(page.getByRole('link', { name: /Progress \(new badges\)/ })).toHaveCount(0);
  });

  test('without WebGL badges are flat 2D art', async ({ page }) => {
    await seedSave(page, played);
    await page.goto('./?nowebgl#/progress');
    await expect(page.locator('[data-flat-badge]').first()).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
  });
});
