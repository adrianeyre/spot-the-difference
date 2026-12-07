import { expect, test } from '@playwright/test';
import { seedSave, SEEN_HOW_TO } from './helpers';

test('home page loads under the base path with no failed requests', async ({ page }) => {
  const failures: string[] = [];
  page.on('response', (r) => {
    if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', (r) => failures.push(`failed ${r.url()}`));
  await page.goto('./');
  await expect(page).toHaveTitle(/Spot the Difference/);
  await expect(page.getByRole('img', { name: 'Spot the Difference' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Play' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(failures).toEqual([]);
});

test('no Google Fonts requests; fonts are self-hosted', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) external.push(r.url());
  });
  await page.goto('./');
  await page.waitForLoadState('networkidle');
  expect(external).toEqual([]);
  // Wait for the face to finish loading (it may still be in flight on a slow device).
  const faces = await page.evaluate(async () =>
    (await document.fonts.load('500 16px "Fraunces Variable"')).map((f) => f.family),
  );
  expect(faces).toContain('Fraunces Variable');
});

test('deep links and refreshes work with hash routes', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  for (const [hash, name] of [
    ['#/levels', 'Levels'],
    ['#/progress', 'Progress'],
    ['#/hero', 'Choose your hero'],
    ['#/avatar', 'Avatar'],
  ] as const) {
    await page.goto(`./${hash}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  }
});

test('no horizontal scroll at 360 px wide', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const hash of ['#/', '#/levels', '#/settings', '#/play/1']) {
    await page.goto(`./${hash}`);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, hash).toBeLessThanOrEqual(0);
  }
});

test('keyboard users can move between screens with visible focus', async ({
  page,
  browserName,
}) => {
  // Safari's Tab skips links unless "Press Tab to highlight each item" is on (Option+Tab does).
  test.skip(browserName === 'webkit', 'WebKit Tab order excludes links by default');
  await page.goto('./');
  const settings = page.getByRole('link', { name: 'Settings' });
  // Tab only once Home has rendered (before that, focus sits on <body>).
  await expect(settings).toBeVisible();
  let found = false;
  for (let i = 0; i < 16 && !found; i++) {
    await page.keyboard.press('Tab');
    found = await settings.evaluate((el) => el === document.activeElement);
  }
  expect(found).toBe(true);
  await expect(settings).toBeFocused();
  await expect(settings).not.toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeFocused();
});

test('no console errors or three.js warnings on Home, the map and a level', async ({ page }) => {
  const problems: string[] = [];
  // Not ours: @react-three/fiber 9 constructs THREE.Clock internally (deprecated in three r18x),
  // and Chromium's GPU driver logs performance notes such as "GPU stall due to ReadPixels".
  const ignored = [/THREE\.Clock: This module has been deprecated/, /GL Driver Message/];
  page.on('console', (m) => {
    if (ignored.some((re) => re.test(m.text()))) return;
    if (m.type() === 'error' || (m.type() === 'warning' && /THREE|WebGL/.test(m.text()))) {
      problems.push(`${m.type()}: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  await seedSave(page, SEEN_HOW_TO);
  await page.goto('./');
  await page.waitForTimeout(2500);
  await page.goto('./#/map');
  await expect(page.locator('body[data-map-ready="true"]')).toBeAttached({ timeout: 45_000 });
  await page.goto('./#/play/1');
  await expect(page.getByTestId('board')).toBeVisible();
  expect(problems).toEqual([]);
});
