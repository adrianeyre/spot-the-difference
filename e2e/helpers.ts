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

/** Centre of a box. */
function centre(b: { x: number; y: number; w: number; h: number }) {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/**
 * Each Perspective difference's centre in each image (PRD 0002 PB1): the Original view's bounds
 * and the Altered view's own bounds.
 */
export function perspectiveCentres(level: number) {
  return generateLevel('perspective', level).differences.map((d) => ({
    id: d.id,
    original: centre(d.bounds),
    altered: centre(d.altered?.bounds ?? d.bounds),
  }));
}

/**
 * A Perspective difference's Altered-view centre that no hit area in the Original image covers,
 * or undefined if every difference's two positions overlap.
 */
export function shiftedPoint(level: number): { x: number; y: number } | undefined {
  const diffs = generateLevel('perspective', level).differences;
  const inside = (p: { x: number; y: number }, a: { x: number; y: number; w: number; h: number }) =>
    p.x >= a.x - 8 && p.x <= a.x + a.w + 8 && p.y >= a.y - 8 && p.y <= a.y + a.h + 8;
  for (const d of diffs) {
    const p = centre(d.altered?.bounds ?? d.bounds);
    if (diffs.every((o) => !inside(p, o.hitArea))) return p;
  }
  return undefined;
}

/**
 * A save where Classic level 10 is done, so Perspective mode is unlocked up to `highest`, and
 * both How to play introductions have been seen.
 */
export function perspectiveSave(highest = 1) {
  return {
    ...SEEN_HOW_TO,
    schemaVersion: 2,
    flags: { howToPlaySeen: true, perspectiveHowToPlaySeen: true },
    highestUnlocked: 11,
    levels: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [i + 1, { completed: true, bestScore: 800, stars: 2 }]),
    ),
    perspective: { highestUnlocked: highest, levels: {} },
  };
}

/** Plays a Perspective level to completion, clicking differences in alternating images. */
export async function completePerspectiveLevel(page: Page, level: number) {
  for (const [i, d] of perspectiveCentres(level).entries()) {
    const panel: Panel = i % 2 === 0 ? 'original' : 'altered';
    await clickAt(page, panel, d[panel].x, d[panel].y);
  }
  await page.waitForURL(new RegExp(`#/perspective/complete/${level}$`));
}
