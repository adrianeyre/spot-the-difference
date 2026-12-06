import { expect, test } from '@playwright/test';

/**
 * Screenshot tests for a sample of landmarks from every region (ADR-0007). Landmarks are product
 * art generated in code, so a refactor must not silently change how a stop looks.
 *
 * Run or skip these with `--grep @visual` / `--grep-invert @visual`.
 */
const SAMPLE = [1, 7, 23, 51, 64, 88, 101, 117, 140, 151, 175, 200];

test.describe('landmarks @visual', () => {
  for (const level of SAMPLE) {
    test(`landmark ${level}`, async ({ page }) => {
      await page.goto(`/spot-the-difference/#/dev/landmark/${level}`);
      // `attached`: the body itself has no layout box of its own to be "visible".
      await page.waitForSelector('body[data-landmark-ready="true"]', { state: 'attached' });
      await expect(page).toHaveScreenshot(`landmark-${level}.png`, { maxDiffPixelRatio: 0.02 });
    });
  }
});
