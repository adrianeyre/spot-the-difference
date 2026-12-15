import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { completeLevel, HERO_CHOSEN, perspectiveSave, seedSave, SEEN_HOW_TO } from './helpers';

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

/**
 * The mode switch (PRD 0002 §5, N1): a labelled radio group, keyboard operable, with a visible
 * focus ring and AA contrast, in both states: Perspective locked and Perspective open.
 */
test.describe('accessibility: the mode switch (PRD 0002 PX1–PX3, PX5)', () => {
  test.use({ reducedMotion: 'reduce' });

  /** Perspective open with progress in both modes, and played last. */
  const open = {
    ...perspectiveSave(4),
    perspective: {
      highestUnlocked: 4,
      levels: Object.fromEntries(
        [1, 2, 3].map((l) => [l, { completed: true, bestScore: 1000, stars: 3 }]),
      ),
    },
    lastMode: 'perspective',
  };

  /** The switch is a named radio group whose focused option shows a visible ring. */
  async function checkSwitch(page: Page, locked: boolean) {
    const group = page.getByRole('radiogroup', { name: 'Mode' });
    await expect(group).toBeVisible();
    const classic = group.getByRole('radio', { name: 'Classic' });
    const perspective = group.getByRole('radio', { name: 'Perspective' });
    if (locked) {
      await expect(perspective).toBeDisabled();
      await expect(perspective).toHaveAccessibleDescription('Complete Classic level 10 to unlock');
    } else {
      await expect(perspective).toBeEnabled();
    }
    // Reached by Tab, as keyboard users do, so :focus-visible applies.
    await classic.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const focused = locked ? classic : group.getByRole('radio', { checked: true });
    await expect(focused).toBeFocused();
    const outline = await focused.evaluate(
      (el) => getComputedStyle(el.closest('label')!).outlineStyle,
    );
    expect(outline).toBe('solid');
  }

  for (const [state, save] of [
    ['locked', progressed],
    ['open', open],
  ] as const) {
    test(`Home, Perspective ${state}`, async ({ page }) => {
      await seedSave(page, save);
      await page.goto('./');
      await checkSwitch(page, state === 'locked');
      await audit(page, ['canvas']);
    });

    test(`Level list, Perspective ${state}`, async ({ page }) => {
      await seedSave(page, save);
      await page.goto('./#/levels');
      await checkSwitch(page, state === 'locked');
      await audit(page);
    });

    test(`Journey map, Perspective ${state}`, async ({ page }) => {
      await seedSave(page, save);
      await page.goto('./#/map');
      await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
      await checkSwitch(page, state === 'locked');
      await audit(page, ['canvas']);
    });
  }

  test('Level list showing Perspective levels', async ({ page }) => {
    await seedSave(page, open);
    await page.goto('./#/levels');
    await expect(page.locator('a[data-perspective-level="4"]')).toBeVisible();
    await audit(page);
  });

  test('Perspective How to play overlay', async ({ page }) => {
    await seedSave(page, { ...open, flags: { howToPlaySeen: true } });
    await page.goto('./#/perspective/play/4');
    const dialog = page.getByRole('dialog', { name: 'Perspective How to play' });
    await expect(dialog).toBeVisible();
    for (let step = 0; step < 2; step++) {
      await expect(dialog.locator(`[data-step="${step}"] .ss-stage`)).toBeVisible();
      await audit(page, ['[data-testid="board"]']);
      if (step < 1) await dialog.getByRole('button', { name: 'Next' }).click();
    }
    // Focus is trapped inside while it is open.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
  });

  test('Progress with the Perspective badges and per-mode stats', async ({ page }) => {
    await seedSave(page, open);
    await page.goto('./#/progress');
    await expect(page.getByTestId('progress-stats-perspective')).toBeVisible();
    await audit(page);
    await page.locator('[data-badge="perspective-tier-easy"]').click();
    await expect(page.getByRole('progressbar')).toBeVisible();
    await audit(page);
  });
});
