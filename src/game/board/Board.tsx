import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../../generator/constants';
import type { Difference } from '../../generator/types';
import { areaIn, hitTest, toViewBox, type HitOutcome } from '../hitTest';
import { imageUrl, type RenderedLevel } from '../../realistic/rendered';
import styles from './Board.module.css';
import { fitPanels } from './layout';
import type { Feedback, Panel } from './feedback';

export type { Feedback, Panel } from './feedback';

const VIEW_BOX = `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`;

/**
 * What each image shows. A rendered level (PRD 0003) puts a <Photo> `under` each image's SVG
 * overlay; an SVG level draws its scene `inside` it, with its shared `defs`. The board itself
 * only draws the overlay (clicks, rings, hints, misses and the crosshair), so it carries no
 * scene code (ADR-0015).
 */
export interface BoardArt {
  defs?: ReactNode;
  original: { under?: ReactNode; inside?: ReactNode };
  altered: { under?: ReactNode; inside?: ReactNode };
}

/**
 * The game board: Original and Altered images, side by side on landscape viewports and stacked
 * on portrait ones (B1, B2). Finds are circled on the Altered image only (B5); misses show a
 * transient ✗ on whichever image was clicked (B7).
 *
 * In Perspective mode the Altered image shows the scene from its level's shifted view
 * (ADR-0014), and every difference has a hit area in each image: a click is tested against the
 * clicked image's own, finds are circled where the difference is in the Altered view, and a hint
 * rings it where it is in each image (PRD 0002 PB1–PB4).
 *
 * Either image can also be played from the keyboard (WCAG 2.1.1): it takes focus, the arrow keys
 * move a crosshair (Shift for bigger steps, Home to re-centre) and Enter or Space checks the spot
 * under it, exactly as a click there would. The crosshair keeps its place across both images.
 */
const STEP = 20;
const BIG_STEP = 80;
const CENTRE = { x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 };
const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));

export function Board({
  level,
  art,
  found,
  feedback,
  hidden,
  hint = null,
  onClick,
}: {
  /** The level's differences, with each image's hit areas. */
  level: { differences: readonly Difference[] };
  /** The two pictures (see BoardArt). */
  art: BoardArt;
  found: ReadonlySet<number>;
  feedback: readonly Feedback[];
  /** Blurs and hides both images while paused (T3). */
  hidden: boolean;
  /** A difference revealed by a hint, ringed on both images (each at its own place) until found. */
  hint?: Difference | null;
  onClick: (outcome: HitOutcome, panel: Panel, point: { x: number; y: number }) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const landscape = box.width >= box.height;

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setBox({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const size = fitPanels(box.width, box.height, landscape);
  const [cursor, setCursor] = useState(CENTRE);
  const helpId = useId();

  const handle = useCallback(
    (panel: Panel) => (e: PointerEvent<SVGSVGElement>) => {
      if (hidden || e.button !== 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const point = toViewBox(e.clientX, e.clientY, rect);
      onClick(hitTest(level.differences, found, point, rect.width, panel), panel, point);
    },
    [hidden, level.differences, found, onClick],
  );

  const keyDown = useCallback(
    (panel: Panel) => (e: KeyboardEvent<SVGSVGElement>) => {
      if (hidden || e.altKey || e.ctrlKey || e.metaKey) return;
      const step = e.shiftKey ? BIG_STEP : STEP;
      let { x, y } = cursor;
      switch (e.key) {
        case 'ArrowLeft':
          x -= step;
          break;
        case 'ArrowRight':
          x += step;
          break;
        case 'ArrowUp':
          y -= step;
          break;
        case 'ArrowDown':
          y += step;
          break;
        case 'Home':
          ({ x, y } = CENTRE);
          break;
        case 'Enter':
        case ' ': {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          onClick(hitTest(level.differences, found, cursor, rect.width, panel), panel, cursor);
          return;
        }
        default:
          return;
      }
      e.preventDefault();
      setCursor({ x: clamp(x, VIEW_WIDTH), y: clamp(y, VIEW_HEIGHT) });
    },
    [hidden, cursor, level.differences, found, onClick],
  );

  const panelProps = (panel: Panel) => ({
    viewBox: VIEW_BOX,
    width: size.w,
    height: size.h,
    className: styles.image,
    // An application region: screen readers pass the arrow keys through to it.
    role: 'application' as const,
    'aria-roledescription': 'picture',
    'aria-label': panel === 'original' ? 'Original image' : 'Altered image',
    'aria-describedby': helpId,
    tabIndex: hidden ? -1 : 0,
    'data-panel': panel,
    onPointerDown: handle(panel),
    onKeyDown: keyDown(panel),
    preserveAspectRatio: 'xMidYMid meet',
  });

  return (
    <div ref={wrap} className={styles.wrap}>
      <div
        className={[
          styles.board,
          landscape ? styles.landscape : styles.portrait,
          hidden ? styles.hidden : '',
        ].join(' ')}
        data-testid="board"
        data-orientation={landscape ? 'landscape' : 'portrait'}
        aria-hidden={hidden || undefined}
      >
        {art.defs}
        <div className={styles.panel} style={{ width: size.w, height: size.h }}>
          {art.original.under}
          <svg {...panelProps('original')}>
            {art.original.inside}
            <HintRing hint={hint} panel="original" />
            <Marks feedback={feedback} panel="original" />
            <Crosshair at={cursor} />
          </svg>
          <Floaters feedback={feedback} panel="original" />
        </div>
        <div className={styles.panel} style={{ width: size.w, height: size.h }}>
          {art.altered.under}
          <svg {...panelProps('altered')}>
            {art.altered.inside}
            <g data-testid="circles">
              {level.differences
                .filter((d) => found.has(d.id))
                .map((d) => {
                  const { bounds } = areaIn(d, 'altered');
                  return (
                    <ellipse
                      key={d.id}
                      data-difference={d.id}
                      className={styles.circle}
                      cx={bounds.x + bounds.w / 2}
                      cy={bounds.y + bounds.h / 2}
                      rx={bounds.w / 2 + 10}
                      ry={bounds.h / 2 + 10}
                      pathLength={1}
                    />
                  );
                })}
            </g>
            <HintRing hint={hint} panel="altered" />
            <Marks feedback={feedback} panel="altered" />
            <Crosshair at={cursor} />
          </svg>
          <Floaters feedback={feedback} panel="altered" />
        </div>
      </div>
      <p id={helpId} className="visually-hidden">
        Use the arrow keys to move the crosshair, with Shift for bigger steps, and Enter or Space to
        check that spot.
      </p>
      {hidden && (
        <div className={styles.pausedCover} aria-hidden="true">
          Paused
        </div>
      )}
    </div>
  );
}

/**
 * A rendered image under the panel's SVG overlay: AVIF where the browser takes it, WebP
 * otherwise (PRD 0003 LI2). Its blurred placeholder shows at once, filling the panel, and the
 * full image fades in over it when it arrives; the panel's size never depends on either, so
 * nothing moves (no layout shift). The overlay keeps clicks, rings, hints and the crosshair
 * exactly as with SVG levels. `onShown` is called once the full image is in, and `onSettled`
 * once it has either arrived or failed. Until `load` is set, only the placeholder shows: the
 * Game screen asks for the Original image first, so it shows sooner than if the two shared the
 * connection (PRD 0003 N4), and the Altered image straight after.
 */
export function Photo({
  level,
  view,
  load = true,
  onShown,
  onSettled,
}: {
  level: RenderedLevel;
  view: Panel;
  load?: boolean;
  onShown?: (view: Panel) => void;
  onSettled?: (view: Panel) => void;
}) {
  const image = level.images[view];
  const img = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const callbacks = useRef({ onShown, onSettled });
  useLayoutEffect(() => {
    callbacks.current = { onShown, onSettled };
  });
  const onLoad = useCallback(() => {
    setLoaded(true);
    callbacks.current.onShown?.(view);
    callbacks.current.onSettled?.(view);
  }, [view]);
  const onError = useCallback(() => callbacks.current.onSettled?.(view), [view]);
  // An image already in the cache may finish before React listens for its load event.
  useLayoutEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth > 0) onLoad();
  }, [onLoad, load]);
  return (
    <picture
      className={styles.photo}
      style={{ backgroundImage: `url("${image.placeholder}")` }}
      data-loaded={loaded ? 'true' : 'false'}
    >
      {load && (
        <>
          <source type="image/avif" srcSet={imageUrl(level, image.avif)} />
          <img
            ref={img}
            src={imageUrl(level, image.webp)}
            alt=""
            width={1600}
            height={1200}
            draggable={false}
            decoding="async"
            fetchPriority="high"
            className={loaded ? styles.loaded : undefined}
            onLoad={loaded ? undefined : onLoad}
            onError={onError}
          />
        </>
      )}
    </picture>
  );
}

/** The ring a hint draws around an unfound difference, where it is in this image (PB4). */
function HintRing({ hint, panel }: { hint: Difference | null; panel: Panel }) {
  if (!hint) return null;
  const { x, y, w, h } = areaIn(hint, panel).bounds;
  return (
    <ellipse
      className={styles.hint}
      cx={x + w / 2}
      cy={y + h / 2}
      rx={w / 2 + 16}
      ry={h / 2 + 16}
      data-hint={hint.id}
      aria-hidden="true"
    />
  );
}

/** The keyboard crosshair; CSS shows it only while its image has keyboard focus. */
function Crosshair({ at }: { at: { x: number; y: number } }) {
  return (
    <g className={styles.crosshair} transform={`translate(${at.x} ${at.y})`} aria-hidden="true">
      {[styles.under, styles.over].map((layer) => (
        <g key={layer} className={layer}>
          <circle r="22" />
          <path d="M-34 0H-12M12 0H34M0 -34V-12M0 12V34" />
        </g>
      ))}
    </g>
  );
}

function Marks({ feedback, panel }: { feedback: readonly Feedback[]; panel: Panel }) {
  return (
    <g data-testid={`marks-${panel}`}>
      {feedback
        .filter((f) => f.kind === 'miss' && f.panel === panel)
        .map((f) => (
          <g
            key={f.key}
            className={styles.miss}
            transform={`translate(${f.x} ${f.y})`}
            data-miss="true"
          >
            <path d="M-16 -16 L16 16 M16 -16 L-16 16" />
          </g>
        ))}
    </g>
  );
}

function Floaters({ feedback, panel }: { feedback: readonly Feedback[]; panel: Panel }) {
  return (
    <>
      {feedback
        .filter((f) => f.panel === panel)
        .map((f) => (
          <span
            key={f.key}
            className={[styles.floater, f.kind === 'find' ? styles.plus : styles.minus].join(' ')}
            style={{ left: `${(f.x / 800) * 100}%`, top: `${(f.y / 600) * 100}%` }}
            aria-hidden="true"
          >
            {f.label}
          </span>
        ))}
    </>
  );
}
