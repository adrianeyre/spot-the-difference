import { expect, test, type Page } from '@playwright/test';
import { completeLevel, HERO_CHOSEN, seedSave, SEEN_HOW_TO } from './helpers';

/** Collects failed requests and 4xx/5xx responses, e.g. a missing avatar part. */
function watchRequests(page: Page) {
  const failed: string[] = [];
  page.on('requestfailed', (r) => failed.push(`failed ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  return failed;
}

test.describe('choose your hero (AV4)', () => {
  test('first play goes Play → hero → How to play → level 1', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('link', { name: 'Play' }).click();
    await expect(page).toHaveURL(/#\/hero\/1$/);
    await expect(page.getByRole('heading', { name: 'Choose your hero' })).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(12);
    // A theme is required (the button is aria-disabled, so force the click).
    await page.getByRole('button', { name: 'Start playing' }).dispatchEvent('click');
    await expect(page.getByText('Choose a theme first.')).toBeVisible();
    await expect(page).toHaveURL(/#\/hero\/1$/);
    await page.getByRole('radio', { name: /Pirate/ }).click();
    await page.getByRole('button', { name: 'Start playing' }).click();
    await expect(page).toHaveURL(/#\/play\/1$/);
    await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
    const save = await page.evaluate(() => localStorage.getItem('spot-the-difference/save'));
    expect(JSON.parse(save!).avatar.options.theme).toBe('theme-pirate');
  });

  test('a deep link to a level still asks for a hero first', async ({ page }) => {
    await page.goto('./#/play/1');
    await expect(page).toHaveURL(/#\/hero\/1$/);
  });

  test('is keyboard operable: arrow keys choose, the choice is announced', async ({ page }) => {
    await page.goto('./#/hero/1');
    const first = page.getByRole('radio').first();
    await first.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio').nth(1)).toBeFocused();
    await expect(page.getByRole('radio').nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('status')).toContainText('chosen');
  });

  test('shows idling 3D previews in a single canvas, with no failed asset requests', async ({
    page,
  }) => {
    const failed = watchRequests(page);
    await page.goto('./#/hero/1');
    await expect(page.getByTestId('avatar-gallery')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(1);
    await page.waitForLoadState('networkidle');
    expect(failed).toEqual([]);
  });

  test('without WebGL shows 2D portraits', async ({ page }) => {
    await page.goto('./?nowebgl#/hero/1');
    await expect(page.locator('[data-avatar-portrait]')).toHaveCount(12);
    await expect(page.locator('canvas')).toHaveCount(0);
  });

  test('"Customise more" opens the editor', async ({ page }) => {
    await page.goto('./#/hero/1');
    await page.getByRole('radio', { name: /Viking/ }).click();
    await page.getByRole('button', { name: 'Customise more' }).click();
    await expect(page.getByRole('heading', { name: 'Avatar' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Viking' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});

test.describe('avatar editor (AV5, AV3)', () => {
  test.beforeEach(async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
  });

  test('one tab per category, with arrow-key navigation', async ({ page }) => {
    await page.goto('./#/avatar');
    await expect(page.getByRole('tab')).toHaveCount(12);
    await page.getByRole('tab', { name: 'Theme' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Hair style' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Hair style' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  test('change, undo and save', async ({ page }) => {
    await page.goto('./#/avatar');
    await page.getByRole('tab', { name: 'Hair colour' }).click();
    await page.getByRole('radio', { name: 'Platinum blonde' }).click();
    await expect(page.getByRole('radio', { name: 'Platinum blonde' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('radio', { name: 'Platinum blonde' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await page.getByRole('radio', { name: 'Platinum blonde' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Avatar saved.' })).toBeVisible();
    await page.reload();
    await page.getByRole('tab', { name: 'Hair colour' }).click();
    await expect(page.getByRole('radio', { name: 'Platinum blonde' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('locked options show how to earn them and cannot be chosen or randomised', async ({
    page,
  }) => {
    await page.goto('./#/avatar');
    await page.getByRole('tab', { name: 'Headwear' }).click();
    const top = page.getByRole('radio', { name: /Top hat\. Locked/ });
    await expect(top).toHaveAttribute('aria-disabled', 'true');
    await expect(top).toContainText('Earn by completing 10 levels');
    await top.dispatchEvent('click');
    await expect(top).toHaveAttribute('aria-checked', 'false');
    for (let i = 0; i < 15; i++) {
      await page.getByRole('button', { name: 'Randomise' }).click();
      await expect(
        page.locator('[role="radio"][aria-disabled="true"][aria-checked="true"]'),
      ).toHaveCount(0);
    }
  });

  test('asks before leaving with unsaved changes', async ({ page }) => {
    await page.goto('./#/avatar');
    await page.getByRole('tab', { name: 'Skin tone' }).click();
    await page.getByRole('radio').nth(9).click();
    await page.getByRole('link', { name: 'Home' }).click();
    const dialog = page.getByRole('dialog', { name: 'Leave without saving?' });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/#\/avatar$/);
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('link', { name: 'Home' }).click();
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page).toHaveURL(/#\/$/);
  });

  test('is reachable from Home and from the journey map', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('link', { name: 'Avatar' }).click();
    await expect(page).toHaveURL(/#\/avatar$/);
    await page.goto('./#/map');
    await page.getByRole('link', { name: 'Avatar' }).click();
    await expect(page).toHaveURL(/#\/avatar$/);
  });

  test('every option button shows its item rendered in 3D, without extra canvases', async ({
    page,
  }) => {
    // Dozens of off-screen renders: CI's software WebGL takes a couple of seconds for each.
    test.slow();
    const failed = watchRequests(page);
    await page.goto('./#/avatar');
    for (const tab of ['Theme', 'Headwear', 'Companion']) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      const options = page.getByRole('radio');
      const count = await options.count();
      // "No companion" has nothing to draw; every other option gets a render.
      const expected = tab === 'Companion' ? count - 1 : count;
      await expect(page.locator('[role="radio"] img[data-thumb="ready"]')).toHaveCount(expected, {
        timeout: 90_000,
      });
    }
    // Thumbnails come from one off-screen renderer: only the live preview is on the page.
    await expect(page.locator('canvas')).toHaveCount(1);
    expect(failed).toEqual([]);
  });

  test('uses the width and fits the screen on desktop @desktop-only', async ({ page }) => {
    await page.goto('./#/avatar');
    await expect(page.getByRole('radio').first()).toBeVisible();
    const { scroll, inner, width } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollHeight,
      inner: window.innerHeight,
      width: document.getElementById('main')!.getBoundingClientRect().width,
    }));
    expect(scroll).toBeLessThanOrEqual(inner);
    expect(width).toBeGreaterThan(1180);
    // The option grid scrolls inside its panel instead of the page.
    const last = page.getByRole('radio').last();
    await last.focus();
    await expect(last).toBeInViewport();
  });

  test('without WebGL lists the options with a 2D portrait', async ({ page }) => {
    await page.goto('./?nowebgl#/avatar');
    await expect(page.getByRole('tab')).toHaveCount(12);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByRole('img', { name: /^Avatar:/ })).toBeVisible();
  });
});

test.describe('earned options (AV3)', () => {
  test('earned options unlock as soon as their milestone is reached', async ({ page }) => {
    await seedSave(page, {
      ...SEEN_HOW_TO,
      highestUnlocked: 11,
      levels: Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [
          i + 1,
          { completed: true, bestScore: 800, stars: 2 },
        ]),
      ),
    });
    await page.goto('./#/avatar');
    await page.getByRole('tab', { name: 'Headwear' }).click();
    await page.getByRole('radio', { name: 'Top hat' }).click();
    await expect(page.getByRole('radio', { name: 'Top hat' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});

test.describe('avatar around the game (AV8, AV9, AV10)', () => {
  test('never loads on the Game screen', async ({ page }) => {
    const avatarRequests: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/assets/avatar/')) avatarRequests.push(r.url());
    });
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await expect(page.getByTestId('board')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(avatarRequests).toEqual([]);
    await expect(page.getByTestId('avatar-stage')).toHaveCount(0);
  });

  test('cheers on Level Complete, without holding up the results', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    await expect(page.getByTestId('level-total')).toBeVisible();
    await expect(page.getByTestId('complete-avatar')).toBeVisible();
    await expect(page.getByTestId('avatar-stage')).toBeAttached();
  });

  test('Level Complete uses the width and fits on one screen @desktop-only', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    // The first completion also reveals a badge: the tallest version of the screen.
    await expect(page.getByTestId('badge-reveal')).toBeVisible();
    const { scroll, inner } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollHeight,
      inner: window.innerHeight,
    }));
    expect(scroll).toBeLessThanOrEqual(inner);
    for (const name of ['Next level', 'Replay', 'Map'])
      await expect(page.getByRole('link', { name, exact: true }).last()).toBeInViewport();
  });

  test('walks to the newly unlocked stop on the map, then cheers', async ({ page }) => {
    // The walk caps each frame's step, so on slow frames (CI's software WebGL) it takes far longer.
    test.slow();
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    await page.getByRole('link', { name: 'Map' }).last().click();
    await expect(page.locator('body[data-map-avatar="walking"]')).toBeAttached({
      timeout: 45_000,
    });
    await expect(page.locator('body[data-map-avatar="arrived"]')).toBeAttached({
      timeout: 90_000,
    });
  });

  test('appears straight at the new stop under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/play/1');
    await completeLevel(page, 1);
    await page.getByRole('link', { name: 'Map' }).last().click();
    await expect(page.locator('body[data-map-avatar="arrived"]')).toBeAttached({
      timeout: 20_000,
    });
  });

  test('idles at the current stop and waves on Home', async ({ page }) => {
    await seedSave(page, HERO_CHOSEN);
    await page.goto('./#/map');
    await expect(page.locator('body[data-map-avatar="idle"]')).toBeAttached({ timeout: 20_000 });
    await page.goto('./');
    await expect(page.locator('body[data-home-avatar="ready"]')).toBeAttached({
      timeout: 20_000,
    });
  });
});
