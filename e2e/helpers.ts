import type { Page } from '@playwright/test';
import { generateLevel } from '../src/generator/level';

export type Panel = 'original' | 'altered';

/** Clicks a viewBox point on one of the two images. */
export async function clickAt(page: Page, panel: Panel, x: number, y: number) {
  const svg = page.locator(`svg[data-panel="${panel}"]`);
  const box = await svg.boundingBox();
  if (!box) throw new Error(`no ${panel} panel`);
  await page.mouse.click(box.x + (x / 800) * box.width, box.y + (y / 600) * box.height);
}

export function differenceCentres(level: number) {
  return generateLevel(level).differences.map((d) => ({
    id: d.id,
    x: d.bounds.x + d.bounds.w / 2,
    y: d.bounds.y + d.bounds.h / 2,
  }));
}

/** A point no difference's hit area covers. */
export function missPoint(level: number): { x: number; y: number } {
  const diffs = generateLevel(level).differences;
  for (let y = 30; y < 600; y += 20) {
    for (let x = 30; x < 800; x += 20) {
      const clear = diffs.every(
        (d) =>
          x < d.hitArea.x - 40 ||
          x > d.hitArea.x + d.hitArea.w + 40 ||
          y < d.hitArea.y - 40 ||
          y > d.hitArea.y + d.hitArea.h + 40,
      );
      if (clear) return { x, y };
    }
  }
  throw new Error('no clear point');
}

/** Seeds a save so tests can start mid-game. */
export async function seedSave(page: Page, save: Record<string, unknown>) {
  await page.addInitScript((data) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('spot-the-difference/save', JSON.stringify(data));
      sessionStorage.setItem('seeded', '1');
    }
  }, save);
}

/** A new player who has chosen a hero (AV4) but not yet seen How to play. */
export const HERO_CHOSEN = {
  schemaVersion: 1,
  generatorVersion: 1,
  avatar: { version: 1, options: { theme: 'theme-explorer' } },
};

export const SEEN_HOW_TO = {
  schemaVersion: 1,
  generatorVersion: 1,
  flags: { howToPlaySeen: true },
  avatar: { version: 1, options: { theme: 'theme-explorer' } },
};

/** Plays a level to completion by clicking every difference on the Original image. */
export async function completeLevel(page: Page, level: number) {
  for (const d of differenceCentres(level)) await clickAt(page, 'original', d.x, d.y);
  await page.waitForURL(new RegExp(`#/complete/${level}$`));
}
