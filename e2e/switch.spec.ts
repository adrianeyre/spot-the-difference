import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import v2Save from '../src/persistence/fixtures/save-v2.json' with { type: 'json' };
import { GENERATOR_VERSION } from '../src/realistic/version';
import { seedSave } from './helpers';

/**
 * Keeping progress through the switch from SVG to rendered levels (issue #36, PRD 0003 RO2), in
 * the browser: a real schema v2 save written by the SVG levels opens in a build with realistic
 * levels on.
 */

type Index = Record<string, { fingerprint: string }>;
type Records = Record<string, { bestScore: number | null; fingerprint: string | null }>;
interface Save {
  generatorVersion: number;
  highestUnlocked: number;
  levels: Records;
  perspective: { highestUnlocked: number; levels: Records };
  badges: Record<string, unknown>;
}

/**
 * Gives every level in the render store a rendered scene's fingerprint. The fixture store's own
 * are the SVG levels', which the save would match without any switch.
 */
async function renderedStore(page: Page, changed: string[] = []) {
  const { levels } = JSON.parse(readFileSync('dist-e2e/renders/index.json', 'utf8')) as {
    levels: Index;
  };
  const fingerprint = (id: string) => `${changed.includes(id) ? 'changed' : 'scene'}-${id}`;
  for (const id of Object.keys(levels)) levels[id] = { fingerprint: fingerprint(id) };
  await page.route('**/renders/index.json', (route) =>
    route.fulfill({ json: { schema: 1, levels } }),
  );
  await page.route(/\/renders\/(classic|perspective)\/\d+\.json$/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = JSON.parse(readFileSync(`dist-e2e${path}`, 'utf8')) as { id: string };
    await route.fulfill({ json: { ...json, fingerprint: fingerprint(json.id) } });
  });
}

const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('spot-the-difference/save')!) as Save);

/** Waits for the save to be checked against the rendered levels. */
const checked = (page: Page) =>
  expect.poll(async () => (await saved(page)).generatorVersion).toBe(GENERATOR_VERSION);

const bests = (levels: Records) =>
  Object.fromEntries(Object.entries(levels).map(([k, r]) => [k, r.bestScore]));

test('a save from the SVG levels keeps all its progress on the rendered levels', async ({
  page,
}) => {
  await renderedStore(page);
  await seedSave(page, v2Save);
  await page.goto('./#/levels');
  await checked(page);
  await page.getByRole('radio', { name: 'Classic' }).check({ force: true });
  await expect(page.getByTestId('total-score')).toHaveText('11,575');
  await page.getByRole('radio', { name: 'Perspective' }).check({ force: true });
  await expect(page.getByTestId('total-score')).toHaveText('2,905');

  // Playing a kept level doesn't drop its best score either.
  await page.goto('./#/play/1');
  await expect(page.locator('picture[data-loaded="true"]')).toHaveCount(2);
  const s = await saved(page);
  expect(bests(s.levels)).toEqual(bests(v2Save.levels));
  expect(bests(s.perspective.levels)).toEqual(bests(v2Save.perspective.levels));
  expect(s.highestUnlocked).toBe(v2Save.highestUnlocked);
  expect(s.perspective.highestUnlocked).toBe(v2Save.perspective.highestUnlocked);
  expect(s.badges).toMatchObject(v2Save.badges);
  expect(s.levels['1']!.fingerprint).toBe('scene-classic-001');
});

test('a scene changed after the switch drops that level’s best score only; it stays playable', async ({
  page,
}) => {
  await renderedStore(page, ['classic-005']);
  const levels = Object.fromEntries(
    Object.entries(v2Save.levels).map(([k, r]) => [
      k,
      { ...r, fingerprint: `scene-classic-${k.padStart(3, '0')}` },
    ]),
  );
  await seedSave(page, { ...v2Save, generatorVersion: GENERATOR_VERSION - 1, levels });
  await page.goto('./#/levels');
  await checked(page);
  const s = await saved(page);
  expect(bests(s.levels)).toEqual({ ...bests(v2Save.levels), 5: null });
  expect(s.highestUnlocked).toBe(v2Save.highestUnlocked);
  await page.goto('./#/play/5');
  await expect(page.getByTestId('board')).toBeVisible();
});
