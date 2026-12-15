import { expect, test } from '@playwright/test';
import { seedSave, SEEN_HOW_TO } from './helpers';

/**
 * Screenshot tests @visual: one badge per material (BG10), every Perspective badge (PRD 0002
 * PBG2) and a representative sample of avatar
 * combinations for a consistent look (AV12). Baselines are Linux-only (see docs/guide/development.md).
 */
const BY_MATERIAL = {
  bronze: 'milestone-1',
  silver: 'milestone-25',
  gold: 'milestone-100',
  platinum: 'score-300k',
} as const;
const BADGE_RENDER_MS = 45_000;

test.describe('badge materials @visual', () => {
  test.use({ reducedMotion: 'reduce' });
  for (const [material, id] of Object.entries(BY_MATERIAL)) {
    test(`${material} badge`, async ({ page }) => {
      await seedSave(page, {
        ...SEEN_HOW_TO,
        badges: { [id]: { earnedAt: '2026-01-01T00:00:00.000Z', seen: true } },
      });
      await page.goto('./#/progress');
      const tile = page.locator(`[data-badge="${id}"]`);
      // Every badge on the page renders in turn; later ones wait their turn on software WebGL.
      await expect(tile.locator('[data-badge-image]')).toBeVisible({ timeout: BADGE_RENDER_MS });
      await expect(tile.locator('[data-badge-image]')).toHaveScreenshot(`badge-${material}.png`);
    });
  }
  test('locked badge', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/progress');
    const tile = page.locator('[data-badge="milestone-200"]');
    await expect(tile.locator('[data-badge-image]')).toBeVisible({ timeout: BADGE_RENDER_MS });
    await expect(tile.locator('[data-badge-image]')).toHaveScreenshot('badge-locked.png');
  });
});

/** The Perspective group (PRD 0002 PBG2): every badge, with its own viewfinder emblem. */
const PERSPECTIVE_BADGES = ['easy', 'medium', 'hard', 'extreme'].flatMap((t) => [
  `perspective-tier-${t}`,
  `perspective-mastery-${t}`,
]);

test.describe('Perspective badges @visual', () => {
  test.use({ reducedMotion: 'reduce' });
  for (const id of PERSPECTIVE_BADGES) {
    test(id, async ({ page }) => {
      await seedSave(page, {
        ...SEEN_HOW_TO,
        badges: { [id]: { earnedAt: '2026-01-01T00:00:00.000Z', seen: true } },
      });
      await page.goto('./#/progress');
      const tile = page.locator(`[data-badge="${id}"]`);
      await expect(tile.locator('[data-badge-image]')).toBeVisible({ timeout: BADGE_RENDER_MS });
      await expect(tile.locator('[data-badge-image]')).toHaveScreenshot(`badge-${id}.png`);
    });
  }
  test('locked Perspective badge', async ({ page }) => {
    await seedSave(page, SEEN_HOW_TO);
    await page.goto('./#/progress');
    const tile = page.locator('[data-badge="perspective-mastery-extreme"]');
    await expect(tile.locator('[data-badge-image]')).toBeVisible({ timeout: BADGE_RENDER_MS });
    await expect(tile.locator('[data-badge-image]')).toHaveScreenshot(
      'badge-perspective-locked.png',
    );
  });
});

const SAMPLES: Record<string, string> = {
  'wizard-default': 'theme-wizard',
  'knight-beard-helm': 'theme-knight,beard-full,hat-knight',
  'pirate-tricorn-owl': 'theme-pirate,hat-tricorn,pet-owl,acc-eyepatch',
  'ninja-tall': 'theme-ninja,body-tall,hair-topbun',
  'astronaut-helmet-penguin': 'theme-astronaut,hat-spacehelmet,pet-penguin',
  'viking-horns-dog': 'theme-viking,hat-horned,beard-braided,pet-dog',
  'royal-crown-cat': 'theme-royal,hat-goldcrown,pet-cat,hair-long',
  'ranger-bucket-backpack': 'theme-ranger,hat-bucket,acc-backpack,skin-9',
  'scientist-glasses': 'theme-scientist,acc-glasses,hair-curls,haircol-grey',
  'explorer-palette': 'theme-explorer,palette-forest,body-broad,face-grin',
};

test.describe('avatar sample matrix @visual', () => {
  for (const [name, ids] of Object.entries(SAMPLES)) {
    test(name, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 420 });
      await page.goto(`./#/dev/avatar/${ids}/idle`);
      await expect(page.locator('main[data-avatar-ready="true"]')).toBeAttached({
        timeout: 20_000,
      });
      await expect(page).toHaveScreenshot(`avatar-${name}.png`);
    });
  }
});
