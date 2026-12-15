import { memo } from 'react';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import type { Scene } from '../generator/types';
import { projectScene, type View } from '../generator/view';
import { themeArt } from './themes';

/**
 * Renders a generated scene's objects (and backdrop) as SVG content in the shared viewBox. With a
 * shifted `view` (Perspective mode, ADR-0014) the scene is re-projected: objects move, resize and
 * re-order as front-facing billboards, and the backdrop's layers move with parallax. Without one
 * (or with the identity view) the output is exactly the Classic picture.
 */
export const SceneContent = memo(function SceneContent({
  scene,
  view,
}: {
  scene: Scene;
  view?: View | null;
}) {
  // Callers load the art first (loadThemeArt / useThemeArt); render nothing until then.
  const art = themeArt(scene.theme);
  if (!art) return null;
  const projected = projectScene(scene, view);
  return (
    <>
      {projected.backdrop
        ? art.backdrop(scene.backdrop, projected.backdrop)
        : art.backdrop(scene.backdrop)}
      {projected.objects.map((o) => {
        const draw = art.draw[o.kind];
        if (!draw) return null;
        const s = o.size / 100;
        return (
          <g
            key={o.id}
            transform={`translate(${o.x} ${o.y}) rotate(${o.rotation}) scale(${o.flip ? -s : s} ${s})`}
          >
            {draw({ c: o.color, a: o.accent, d: o.detail, v: o.variant })}
          </g>
        );
      })}
    </>
  );
});

export const VIEW_BOX = `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`;
