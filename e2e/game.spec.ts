import { expect, test } from '@playwright/test';
import {
  clickAt,
  completeLevel,
  differenceCentres,
  missPoint,
  HERO_CHOSEN,
  seedSave,
  SEEN_HOW_TO,
} from './helpers';

test.describe('playing a level', () => {
  test.beforeEach(async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
  });

  test('a find on the Original image circles it on the Altered image only (B4, B5)', async ({
    page,
  }) => {
    await page.goto('./#/play/1');
    const [d] = differenceCentres(1);
    await clickAt(page, 'original', d!.x, d!.y);
    await expect(page.locator('svg[data-panel="altered"] [data-difference]')).toHaveCount(1);
    await expect(page.locator('svg[data-panel="original"] [data-difference]')).toHaveCount(0);
    await expect(page.getByTestId('hud-found')).toHaveText('1 / 3');
    await expect(page.getByTestId('hud-score')).toHaveText('100');
    await expect(page.getByText('+100')).toBeVisible();
  });

  test('a miss shows ✗ on the clicked image and costs points, then fades (B7)', async ({
    page,
  }) => {
    await page.goto('./#/play/1');
    const [d] = differenceCentres(1);
    await clickAt(page, 'altered', d!.x, d!.y);
    const p = missPoint(1);
    await clickAt(page, 'altered', p.x, p.y);
    await expect(page.locator('svg[data-panel="altered"] [data-miss]')).toHaveCount(1);
    await expect(page.locator('svg[data-panel="original"] [data-miss]')).toHaveCount(0);
    await expect(page.getByTestId('hud-score')).toHaveText('50');
    await expect(page.locator('svg[data-panel="altered"] [data-miss]')).toHaveCount(0, {
      timeout: 2000,
    });
  });

  test('clicking an already-found difference does nothing (B8)', async ({ page }) => {
    await page.goto('./#/play/1');
    const [d] = differenceCentres(1);
    await clickAt(page, 'original', d!.x, d!.y);
    await clickAt(page, 'altered', d!.x, d!.y);
    await expect(page.getByTestId('hud-found')).toHaveText('1 / 3');
    await expect(page.getByTestId('hud-score')).toHaveText('100');
  });

  test('completing a level shows the breakdown and progress survives a reload (B11, §5.6, criterion 5)', async ({
    page,
  }) => {
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    await expect(page.getByRole('heading', { name: 'Level complete!' })).toBeVisible();
    await expect(page.getByText('New best!')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Next level' })).toBeVisible();
    await page.goto('./#/levels');
    await page.reload();
    await expect(page.locator('a[data-level="2"]')).toBeVisible();
    await expect(
      page.getByRole('link', { name: /^Level 1 .* Completed\. [1-3] of 3 stars/ }),
    ).toBeVisible();
    expect(
      Number((await page.getByTestId('total-score').textContent())!.replace(/,/g, '')),
    ).toBeGreaterThan(0);
  });

  test('pausing hides the images and stops the timer (T2, T3, B12)', async ({ page }) => {
    await page.goto('./#/play/1');
    await page.waitForTimeout(1300);
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
    await expect(page.getByTestId('board')).toBeHidden();
    await page.waitForTimeout(400); // let the HUD's 250 ms refresh catch up
    const t1 = await page.getByTestId('hud-time').textContent();
    await page.waitForTimeout(2200);
    expect(await page.getByTestId('hud-time').textContent()).toBe(t1);
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(page.getByTestId('board')).toBeVisible();
  });

  test('restart clears finds and quit returns to the map', async ({ page }) => {
    await page.goto('./#/play/1');
    const [d] = differenceCentres(1);
    await clickAt(page, 'original', d!.x, d!.y);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Restart level' }).click();
    await expect(page.getByTestId('hud-found')).toHaveText('0 / 3');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Quit to map' }).click();
    await expect(page).toHaveURL(/#\/map$/);
  });

  test('locked levels cannot be started by URL (JM9)', async ({ page }) => {
    await page.goto('./#/play/5');
    await expect(page.getByRole('heading', { name: 'Level 5 is locked' })).toBeVisible();
    await expect(page.locator('svg[data-panel]')).toHaveCount(0);
  });
});

test.describe('layout (B1, B2)', () => {
  test('side by side on landscape', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('./#/play/1');
    const a = (await page.locator('svg[data-panel="original"]').boundingBox())!;
    const b = (await page.locator('svg[data-panel="altered"]').boundingBox())!;
    expect(a.x).toBeLessThan(b.x);
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(a.width).toBe(b.width);
    expect(a.height).toBe(b.height);
  });

  test('stacked with Original on top on portrait', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('./#/play/1');
    const a = (await page.locator('svg[data-panel="original"]').boundingBox())!;
    const b = (await page.locator('svg[data-panel="altered"]').boundingBox())!;
    expect(a.y).toBeLessThan(b.y);
    expect(a.width).toBe(b.width);
  });
});

test.describe('How to play (§5.12)', () => {
  test('shows once on level 1, holds the timer and traps focus', async ({ page }) => {
    await seedSave(page, HERO_CHOSEN);
    await page.goto('./#/play/1');
    const dialog = page.getByRole('dialog', { name: 'How to play' });
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('hud-time')).toHaveText('0:00');
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Let’s play!' }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  test('can be replayed from Settings', async ({ page }) => {
    await page.goto('./#/settings');
    await page.getByRole('button', { name: 'Show How to play' }).click();
    await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByRole('dialog', { name: 'How to play' })).toBeHidden();
  });
});

test.describe('storage and settings (P5, P6, A2)', () => {
  test('without storage the game is playable and says progress won’t be saved', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    });
    await page.goto('./#/play/1');
    await expect(page.getByText(/progress won’t be saved/)).toBeVisible();
    await page.getByRole('button', { name: 'Got it' }).click();
    // A hero comes first (AV4), even when progress can't be saved.
    await page.getByRole('radio', { name: /Explorer/ }).click();
    await page.getByRole('button', { name: 'Start playing' }).click();
    await page.getByRole('button', { name: 'Skip' }).click();
    const [d] = differenceCentres(1);
    await clickAt(page, 'original', d!.x, d!.y);
    await expect(page.getByTestId('hud-found')).toHaveText('1 / 3');
  });

  test('reset progress asks for confirmation and clears data', async ({ page }) => {
    await seedSave(page, { ...SEEN_HOW_TO, highestUnlocked: 9 });
    await page.goto('./#/settings');
    await page.getByRole('button', { name: 'Reset progress' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Reset progress' }).click();
    await page.getByRole('button', { name: 'Yes, reset' }).click();
    await expect(page.getByText('Progress reset.')).toBeVisible();
    await page.goto('./#/levels');
    await expect(page.locator('a[data-level="2"]')).toHaveCount(0);
  });

  test('mute is persisted', async ({ page }) => {
    await page.goto('./#/settings');
    const sw = page.getByRole('switch');
    await expect(sw).toBeChecked();
    await sw.click();
    await page.reload();
    await expect(page.getByRole('switch')).not.toBeChecked();
  });
});

test('logo puzzle celebrates the hidden difference and never blocks navigation (H3)', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Show me' }).click();
  await expect(page.getByText('You spotted it!')).toBeVisible();
  await page.getByRole('link', { name: 'Play' }).click();
  // A first-time player chooses a hero before level 1 (AV4).
  await expect(page).toHaveURL(/#\/hero\/1$/);
});
