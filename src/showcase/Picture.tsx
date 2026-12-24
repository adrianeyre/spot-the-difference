import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../generator/constants';
import { areaIn, type Panel } from '../game/hitTest';
import { imageUrl, type RenderedLevel } from '../realistic/rendered';
import { pictureSettled, type Crop } from './demoLevel';
import './picture.css';

const WHOLE: Crop = { x: 0, y: 0, w: VIEW_WIDTH, h: VIEW_HEIGHT };

/**
 * One of a level's two pictures, for a Stageshow stage: the flat image rendered for the level
 * (PRD 0003 LI8), at the game's own quality, with 2D overlays. Found rings and the hint ring are
 * placed from the level's exported hit areas exactly as the Board places them, and stay mounted
 * so they ease in and out. Each difference also gets an invisible `data-target` box
 * (`<name>-d<index>`) for the stage's cursor to aim at. In a Perspective level, each picture's
 * rings and targets are where the differences stand in its own view (PRD 0002 PB2, PB4).
 */
export function Picture({
  level,
  which,
  name,
  found = [],
  rings,
  hint = null,
  miss = null,
  view: v = WHOLE,
  marks = true,
  className,
  style,
}: {
  level: RenderedLevel;
  which: Panel;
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
  /** A close crop of the picture, in viewBox units (defaults to all of it). */
  view?: Crop;
  /** Draw the ring, hint and target layers. Off for a picture that is only ever looked at. */
  marks?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  /** Places a box given in viewBox units, whatever the crop. */
  const place = (b: Crop): CSSProperties => ({
    left: `${((b.x - v.x) / v.w) * 100}%`,
    top: `${((b.y - v.y) / v.h) * 100}%`,
    width: `${(b.w / v.w) * 100}%`,
    height: `${(b.h / v.h) * 100}%`,
  });
  // The differences centred in this crop; one it only cuts through is never marked.
  const shown = level.differences
    .map((d, i) => ({ id: d.id, i, b: areaIn(d, which).bounds }))
    .filter(({ b }) => {
      const x = b.x + b.w / 2 - v.x;
      const y = b.y + b.h / 2 - v.y;
      return x >= 0 && x <= v.w && y >= 0 && y <= v.h;
    });
  return (
    <div
      className={['sd-pic', className].filter(Boolean).join(' ')}
      style={style}
      data-target={name}
      data-cursor="crosshair"
    >
      <Render level={level} which={which} style={place(WHOLE)} />
      <svg viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} className="sd-pic__svg" aria-hidden="true">
        {marks &&
          shown.map(({ id, i, b }) => (
            <g key={id}>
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
          ))}
        {miss && (
          <g className="sd-miss" data-on={miss.show} transform={`translate(${miss.x} ${miss.y})`}>
            <path d="M-16 -16L16 16M16 -16L-16 16" />
          </g>
        )}
      </svg>
      {marks &&
        shown.map(({ id, i, b }) => (
          <span
            key={id}
            className="sd-pic__target"
            data-target={`${name}-d${i}`}
            style={place(b)}
          />
        ))}
    </div>
  );
}

/**
 * The rendered image itself: AVIF where the browser takes it, WebP otherwise, over its blurred
 * placeholder until it arrives (LI2). It is only fetched as it nears the screen and at low
 * priority, so an illustration never competes with a level's own images or Home's first paint.
 */
function Render({
  level,
  which,
  style,
}: {
  level: RenderedLevel;
  which: Panel;
  style: CSSProperties;
}) {
  const image = level.images[which];
  const img = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const onLoad = useCallback(() => {
    setLoaded(true);
    pictureSettled(level, which);
  }, [level, which]);
  // An image already in the cache may finish before React listens for its load event.
  useLayoutEffect(() => {
    if (img.current?.complete && img.current.naturalWidth > 0) onLoad();
  }, [onLoad]);
  return (
    <picture
      className="sd-pic__photo"
      style={{ ...style, backgroundImage: `url("${image.placeholder}")` }}
      data-loaded={loaded}
    >
      <source type="image/avif" srcSet={imageUrl(level, image.avif)} />
      <img
        ref={img}
        loading="lazy"
        fetchPriority="low"
        decoding="async"
        src={imageUrl(level, image.webp)}
        alt=""
        width={1600}
        height={1200}
        draggable={false}
        onLoad={onLoad}
        onError={() => pictureSettled(level, which)}
      />
    </picture>
  );
}
