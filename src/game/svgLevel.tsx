import { generateLevel } from '../generator/level';
import { themeOf } from '../generator/difficulty';
import type { Level, Mode } from '../generator/types';
import { loadThemeArt } from '../scene/themes';
import { SceneContent } from '../scene/SceneSvg';
import { SceneDefs } from '../scene/SceneDefs';
import type { BoardArt } from './board/Board';

/**
 * SVG levels, generated in the browser (ADR-0001, ADR-0014), for every level the render store
 * doesn't hold: all of them while realistic levels are off (PRD 0003 RO1). The Game screen only
 * loads this module, the scene generator and the theme art for such a level, so a rendered
 * level never fetches them (ADR-0015). Removed with the switch to rendered levels (issue #38).
 */
export async function loadSvgLevel(
  mode: Mode,
  level: number,
): Promise<{ data: Level; art: BoardArt }> {
  // A level's theme art is code-split; it must be in before its scene is drawn.
  await loadThemeArt(themeOf(level));
  performance.mark(`level-${level}-generate-start`);
  const data = generateLevel(mode, level);
  performance.mark(`level-${level}-generate-end`);
  return {
    data,
    art: {
      defs: <SceneDefs />,
      original: { inside: <SceneContent scene={data.original} /> },
      altered: { inside: <SceneContent scene={data.altered} view={data.view} /> },
    },
  };
}

/** Warms the next level's theme art, so moving on is instant. */
export function warmSvgLevel(level: number): void {
  loadThemeArt(themeOf(level)).catch(() => {});
}
