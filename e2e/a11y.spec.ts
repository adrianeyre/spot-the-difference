import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { completeLevel, HERO_CHOSEN, seedSave, SEEN_HOW_TO } from './helpers';

/** Automated WCAG 2.2 A/AA checks on non-board UI (N1). Manual review is still needed. */
async function audit(page: Page, exclude: string[] = []) {
  let builder = new AxeBuilder({ page }).withTags([
    'wcag2a',
    'wcag2aa',
    'wcag21a',
    'wcag21aa',
    'wcag22aa',
  ]);
  for (const e of exclude) builder = builder.exclude(e);
  const { violations } = await builder.analyze();
  expect(
    violations.flatMap((v) =>
      v.nodes.map(
        (n) => `${v.id}: ${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1] ?? ''}`,
      ),
    ),
  ).toEqual([]);
}

const progressed = {
  ...SEEN_HOW_TO,
  highestUnlocked: 3,
  levels: {
    1: { completed: true, bestScore: 1100, stars: 2 },
    2: { completed: true, bestScore: 1250, stars: 3 },
  },
};

test.describe('accessibility (WCAG 2.2 AA, automated)', () => {
  // Let entrance animations settle instantly so contrast is measured on final colours.
  test.use({ reducedMotion: 'reduce' });

  test('Home', async ({ page }) => {
    await seedSave(page, progressed);
    await page.goto('./');
    await expect(page.getByRole('link', { name: /Continue/ })).toBeVisible();
    // Only the 3D canvas is skipped: the logo puzzle, Pause animation and nav are scanned.
    await audit(page, ['canvas']);
    await page.getByRole('button', { name: 'Show me' }).click();
    await expect(page.getByText('You spotted it!')).toBeVisible();
    await audit(page, ['canvas']);
  });

  test('Page not found', async ({ page }) => {
    await page.goto('./#/no-such-page');
    await expect(page.locator('main .ss-stage')).toBeVisible();
    await audit(page);
  });

  test('Level list', async ({ page }) => {
    await seedSave(page, progressed);
    await page.goto('./#/levels');
    await expect(page.locator('a[data-level="3"]')).toBeVisible();
    await audit(page);
  });

  test('Settings and reset confirmation', async ({ page }) => {
    await page.goto('./#/settings');
    await audit(page);
    await page.getByRole('button', { name: 'Reset progress' }).click();
    await audit(page);
  });

  test('How to play overlay and HUD', async ({ page }) => {
    await seedSave(page, HERO_CHOSEN);
    await page.goto('./#/play/1');
    const dialog = page.getByRole('dialog', { name: 'How to play' });
    await expect(dialog).toBeVisible();
    // Every card, each with its showcase illustration.
    for (let step = 0; step < 3; step++) {
      await expect(dialog.locator(`[data-step="${step}"] .ss-stage`)).toBeVisible();
      await audit(page, ['[data-testid="board"]']);
      if (step < 2) await dialog.getByRole('button', { name: 'Next' }).click();
    }
  });

  test('Pause menu', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await page.getByRole('button', { name: 'Pause' }).click();
    await audit(page, ['[data-testid="board"]']);
  });

  test('Level Complete', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    await expect(page.getByRole('heading', { name: 'Level complete!' })).toBeVisible();
    await audit(page);
  });

  test('Journey map stop markers and stop card', async ({ page }) => {
    await seedSave(page, progressed);
    await page.goto('./#/map');
    await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
    await audit(page, ['canvas']);
    await page.locator('button[data-level="3"]').focus();
    await page.keyboard.press('Enter');
    await audit(page, ['canvas']);
  });
});

test.describe('accessibility: avatar and badges (AV5, BG9, N1)', () => {
  test.use({ reducedMotion: 'reduce' });

  test('Choose your hero', async ({ page }) => {
    await page.goto('./#/hero/1');
    await expect(page.getByRole('radiogroup', { name: 'Avatar theme' })).toBeVisible();
    await page.getByRole('radio', { name: /Wizard/ }).click();
    await audit(page);
  });

  test('Avatar editor, including a locked option and the leave dialog', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/avatar');
    await page.getByRole('tab', { name: 'Headwear' }).click();
    await expect(page.getByRole('radio', { name: /Top hat\. Locked/ })).toBeVisible();
    await audit(page);
    await page.getByRole('radio', { name: 'Beanie' }).click();
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByRole('dialog', { name: 'Leave without saving?' })).toBeVisible();
    await audit(page);
  });

  test('Progress and badge detail', async ({ page }) => {
    await seedSave(page, progressed);
    await page.goto('./#/progress');
    await expect(page.getByTestId('progress-stats')).toBeVisible();
    await audit(page);
    await page.locator('[data-badge="milestone-1"]').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await audit(page);
    await page.keyboard.press('Escape');
    await page.locator('[data-badge="milestone-50"]').click();
    await expect(page.getByRole('progressbar')).toBeVisible();
    await audit(page);
  });

  test('Level Complete with a badge reveal', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    await expect(page.getByTestId('badge-reveal')).toBeVisible();
    await audit(page);
  });
});
