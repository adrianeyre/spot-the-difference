import { memo } from 'react';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import type { Scene } from '../generator/types';
import { themeArt } from './themes';

/** Renders a generated scene's objects (and backdrop) as SVG content in the shared viewBox. */
export const SceneContent = memo(function SceneContent({ scene }: { scene: Scene }) {
  // Callers load the art first (loadThemeArt / useThemeArt); render nothing until then.
  const art = themeArt(scene.theme);
  if (!art) return null;
  return (
    <>
      {art.backdrop(scene.backdrop)}
      {scene.objects.map((o) => {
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
