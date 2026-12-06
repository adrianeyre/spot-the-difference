import { expect, test } from '@playwright/test';
import { seedSave, SEEN_HOW_TO } from './helpers';

test.describe('hints', () => {
  test('ten for the whole game; each one rings an unfound difference', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    const hint = page.getByTestId('hint');
    await expect(hint).toHaveAccessibleName(/^Hint ?, 10 of 10 left$/);
    await hint.click();
    await expect(hint).toHaveAccessibleName(/^Hint ?, 9 of 10 left$/);
    await expect(page.locator('[data-hint]')).toHaveCount(2); // on both images
    await expect(page.getByTestId('hud-status')).toContainText('9 hints left');
    // Only one hint at a time: finding the ringed difference frees the button.
    await expect(hint).toHaveAttribute('aria-disabled', 'true');
    const ring = await page.locator('[data-panel="altered"] [data-hint]').boundingBox();
    await page.mouse.click(ring!.x + ring!.width / 2, ring!.y + ring!.height / 2);
    await expect(page.getByTestId('hud-found')).toHaveText('1 / 3');
    await expect(page.locator('[data-hint]')).toHaveCount(0);
    await expect(hint).toHaveAttribute('aria-disabled', 'false');
    // The H key works too, and hints used are kept across levels and reloads.
    await page.keyboard.press('h');
    await expect(hint).toHaveAccessibleName(/^Hint ?, 8 of 10 left$/);
    await page.goto('./#/play/1');
    await expect(page.getByTestId('hint')).toHaveAccessibleName(/^Hint ?, 8 of 10 left$/);
  });

  test('cannot be used once all ten are gone', async ({ page }) => {
    await seedSave(page, { ...SEEN_HOW_TO, hintsUsed: 10 });
    await page.goto('./#/play/1');
    const hint = page.getByTestId('hint');
    await expect(hint).toHaveAccessibleName(/^Hint ?, 0 of 10 left$/);
    await expect(hint).toHaveAttribute('aria-disabled', 'true');
    await hint.dispatchEvent('click');
    await expect(page.locator('[data-hint]')).toHaveCount(0);
  });
});
