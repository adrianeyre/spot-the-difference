import type { CSSProperties } from 'react';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import type { Level } from '../generator/types';
import { SceneContent, VIEW_BOX } from '../scene/SceneSvg';
import { useThemeArt } from '../scene/themes';
import './picture.css';

/**
 * One of a level's two pictures, drawn with the real generator and theme art, for a Stageshow
 * stage. Found rings and the hint ring are drawn in the scene's own viewBox exactly as the Board
 * draws them, and stay mounted so they ease in and out. Each difference also gets an invisible
 * `data-target` box (`<name>-d<index>`) for the stage's cursor to aim at. A Perspective level's
 * Altered picture is drawn from its shifted view, with rings and targets at that view's positions
 * (PRD 0002 PB2, PB4); `standardView` draws it from the standard view instead.
 */
export function Picture({
  level,
  which,
  name,
  found = [],
  rings,
  hint = null,
  miss = null,
  view,
  marks = true,
  standardView = false,
  className,
  style,
}: {
  level: Level;
  which: 'original' | 'altered';
  /** Prefix for the difference targets, and the picture's own target name. */
  name: string;
  /** Indexes of found differences, ringed (on the altered picture, as the game does). */
  found?: readonly number[];
  /**
   * Indexes of differences ringed on this picture, whichever it is (to pair an object up). Pass
   * it, even empty, from the first frame, so a ring eases in.
   */
  rings?: readonly number[];
  /** Index of the difference a hint is ringing, on both pictures. */
  hint?: number | null;
  /** A miss mark, in viewBox units, or null. */
  miss?: { x: number; y: number; show: boolean } | null;
  /** A close crop of the scene, in viewBox units (defaults to the whole picture). */
  view?: { x: number; y: number; w: number; h: number };
  /** Draw the ring, hint and target layers. Off for a picture that is only ever looked at. */
  marks?: boolean;
  /** Draw a Perspective level's Altered picture from the standard view, not its shifted one. */
  standardView?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const { art } = useThemeArt(level.theme);
  const scene = which === 'original' ? level.original : level.altered;
  const v = view ?? { x: 0, y: 0, w: VIEW_WIDTH, h: VIEW_HEIGHT };
  const shifted = which === 'altered' && !standardView;
  const camera = shifted ? level.view : undefined;
  // Each difference's bounds in this picture's view.
  const boundsOf = (d: Level['differences'][number]) =>
    shifted && d.altered ? d.altered.bounds : d.bounds;
  return (
    <div
      className={['sd-pic', className].filter(Boolean).join(' ')}
      style={style}
      data-target={name}
      data-cursor="crosshair"
    >
      <svg
        viewBox={view ? `${v.x} ${v.y} ${v.w} ${v.h}` : VIEW_BOX}
        className="sd-pic__svg"
        aria-hidden="true"
      >
        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} className="sd-pic__paper" />
        {art && <SceneContent scene={scene} view={camera} />}
        {marks &&
          level.differences.map((d, i) => {
            const b = boundsOf(d);
            return (
              <g key={d.id}>
                {(which === 'altered' || rings) && (
                  <ellipse
                    className="sd-ring"
                    data-on={(which === 'altered' && found.includes(i)) || !!rings?.includes(i)}
                    cx={b.x + b.w / 2}
                    cy={b.y + b.h / 2}
                    rx={b.w / 2 + 10}
                    ry={b.h / 2 + 10}
                    pathLength={1}
                  />
                )}
                <ellipse
                  className="sd-hint"
                  data-on={hint === i && !found.includes(i)}
                  cx={b.x + b.w / 2}
                  cy={b.y + b.h / 2}
                  rx={b.w / 2 + 16}
                  ry={b.h / 2 + 16}
                />
              </g>
            );
          })}
        {miss && (
          <g className="sd-miss" data-on={miss.show} transform={`translate(${miss.x} ${miss.y})`}>
            <path d="M-16 -16L16 16M16 -16L-16 16" />
          </g>
        )}
      </svg>
      {marks &&
        level.differences.map((d, i) => {
          const b = boundsOf(d);
          return (
            <span
              key={d.id}
              className="sd-pic__target"
              data-target={`${name}-d${i}`}
              style={{
                left: `${((b.x - v.x) / v.w) * 100}%`,
                top: `${((b.y - v.y) / v.h) * 100}%`,
                width: `${(b.w / v.w) * 100}%`,
                height: `${(b.h / v.h) * 100}%`,
              }}
            />
          );
        })}
    </div>
  );
}
