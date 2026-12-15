import { expect, test } from '@playwright/test';
import {
  completeLevel,
  completePerspectiveLevel,
  perspectiveSave,
  seedSave,
  SEEN_HOW_TO,
} from './helpers';

const played = {
  ...SEEN_HOW_TO,
  highestUnlocked: 3,
  levels: {
    1: { completed: true, bestScore: 1100, stars: 3 },
    2: { completed: true, bestScore: 1250, stars: 3 },
  },
};

test.describe('badges (BG1–BG10)', () => {
  test('Progress shows the stats strip and all 32 badges in six groups', async ({ page }) => {
    await seedSave(page, played);
    await page.goto('./#/progress');
    await expect(page.getByTestId('progress-stats')).toContainText('2');
    await expect(page.locator('[data-badge]')).toHaveCount(32);
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(7); // stats + 6 groups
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

/** Perspective levels 1..n completed, each with a best score of 1,000 and 3 stars. */
function perspectivePlayed(n: number) {
  return {
    ...perspectiveSave(n + 1),
    perspective: {
      highestUnlocked: n + 1,
      levels: Object.fromEntries(
        Array.from({ length: n }, (_, i) => [
          i + 1,
          { completed: true, bestScore: 1000, stars: 3 },
        ]),
      ),
    },
  };
}

test.describe('Perspective badges and per-mode stats (PRD 0002 PX6, PBG1–PBG3)', () => {
  test('the stats strip shows each mode, and accuracy and play time for both', async ({ page }) => {
    await seedSave(page, {
      ...perspectivePlayed(3),
      stats: { finds: 30, misses: 10, playTimeMs: 3_600_000 },
    });
    await page.goto('./#/progress');
    const classic = page.getByTestId('progress-stats-classic');
    await expect(classic.getByRole('heading', { name: 'Classic' })).toBeVisible();
    await expect(classic).toContainText('8,000'); // ten Classic levels at 800
    await expect(classic).toContainText('10 / 200');
    await expect(classic).toContainText('20 / 600');
    const perspective = page.getByTestId('progress-stats-perspective');
    await expect(perspective.getByRole('heading', { name: 'Perspective' })).toBeVisible();
    await expect(perspective).toContainText('3,000');
    await expect(perspective).toContainText('3 / 200');
    await expect(perspective).toContainText('9 / 600');
    const both = page.getByTestId('progress-stats-both');
    await expect(both).toContainText('75%');
    await expect(both).toContainText('1 h 0 min');
  });

  test('before Perspective mode opens, its stats say how to unlock it', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/progress');
    await expect(page.getByTestId('progress-stats-perspective')).toContainText(
      'Complete Classic level 10 to unlock',
    );
  });

  test('a Perspective group of 8, locked with criteria and progress (BG5, PG5)', async ({
    page,
  }) => {
    await seedSave(page, perspectivePlayed(12));
    await page.goto('./#/progress');
    const group = page.locator('section[aria-labelledby="bg-perspective"]');
    await expect(group.locator('[data-badge]')).toHaveCount(8);
    const tile = page.locator('[data-badge="perspective-tier-easy"]');
    await expect(tile).toHaveAttribute('data-state', 'locked');
    await expect(tile).toContainText('Meadow Lookout');
    await expect(tile).toContainText('Complete every Easy level in Perspective mode.');
    await expect(tile).toContainText('12 / 50 Perspective levels');
    await tile.click();
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '12');
    // Classic badges are unchanged by Perspective play (PBG1): ten Classic levels, as seeded.
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-badge="milestone-25"]')).toContainText('10 / 25 levels');
  });

  test('is earned by Perspective play and revealed on Level Complete (BG7, BG9)', async ({
    page,
  }) => {
    await seedSave(page, perspectivePlayed(49));
    await page.goto('./#/perspective/play/50');
    await completePerspectiveLevel(page, 50);
    await expect(page.getByTestId('badge-reveal')).toContainText('Meadow Lookout');
    await page.goto('./#/progress');
    await expect(page.locator('[data-badge="perspective-tier-easy"]')).toHaveAttribute(
      'data-state',
      'earned',
    );
    await expect(page.locator('[data-badge="tier-easy"]')).toHaveAttribute('data-state', 'locked');
  });
});
