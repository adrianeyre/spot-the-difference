import { FIGURE_ART } from '../figures';
import { DEFS, type DrawFn, type ThemeArt } from '../types';
import { layer } from '../layers';
import type { BackdropTransform } from '../../generator/view';

/* Shared paint (see SceneDefs). Exported helpers are reused by the city theme. */
export const SHADE = `url(#${DEFS.shade})`;
export const SIDE = `url(#${DEFS.side})`;
export const SPHERE = `url(#${DEFS.sphere})`;
export const SHADOW = `url(#${DEFS.shadow})`;
export const SHEEN = `url(#${DEFS.sheen})`;
export const GRAIN = `url(#${DEFS.grain})`;

/** Soft contact shadow on the ground line. */
export const shadow = (rx: number, cx = 0, ry = Math.max(2.2, rx * 0.16), cy = 48.5) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={SHADOW} />
);

/** A filled shape with a shading overlay on top (one base colour, realistic form). */
export const shaded = (d: string, fill: string, overlay = SHADE, extra?: string) => (
  <>
    <path d={d} fill={fill} />
    <path d={d} fill={overlay} />
    {extra && <path d={d} fill={extra} opacity="0.6" />}
  </>
);

/** Many small circles as one path (cheap foliage, blossom, gravel…). */
export const dots = (pts: readonly (readonly [number, number])[], r: number) =>
  pts
    .map(([x, y]) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`)
    .join('');

/** Spoked wheel: tyre, rim and spokes in three elements. */
export const wheel = (cx: number, cy: number, r: number, tyre = '#232325') => (
  <>
    <circle cx={cx} cy={cy} r={r - 1.4} fill="none" stroke={tyre} strokeWidth="2.8" />
    <circle cx={cx} cy={cy} r={r - 3.2} fill="none" stroke="#a7a9a8" strokeWidth="0.9" />
    <path
      d={Array.from({ length: 8 }, (_, i) => {
        const t = (i * Math.PI) / 8;
        const dx = Math.cos(t) * (r - 3.4);
        const dy = Math.sin(t) * (r - 3.4);
        return `M${(cx - dx).toFixed(1)} ${(cy - dy).toFixed(1)}L${(cx + dx).toFixed(1)} ${(cy + dy).toFixed(1)}`;
      }).join('')}
      stroke="#b9bbba"
      strokeWidth="0.45"
    />
  </>
);

/**
 * Cauliflower-like outline (foliage, hedges, clouds): bumps around an ellipse whose top and
 * bottom radii differ. Deterministic jitter from `seed`.
 */
export const lobed = (
  cx: number,
  cy: number,
  rx: number,
  ryTop: number,
  ryBottom: number,
  n: number,
  seed: number,
  jitter = 0.14,
) => {
  const pts = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2 + Math.sin(seed + i * 1.7) * 0.12;
    const k = 1 + Math.sin(seed * 3.1 + i * 2.3) * jitter;
    const ry = Math.sin(t) > 0 ? ryBottom : ryTop;
    return [cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k] as const;
  });
  let p = `M${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`;
  pts.forEach((_, i) => {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[(i + 1) % n]!;
    const r = Math.hypot(x1 - x0, y1 - y0) * (0.56 + ((i * 7 + seed) % 3) * 0.06);
    p += `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  });
  return `${p}Z`;
};

const LIGHT_LEAF = '#f4efc4';
const DARK_LEAF = '#0b1309';

/** Oak: one broad spreading crown with lighter sunlit clumps and shadowed undersides. */
const OAK = [0, 1].map((i) => ({
  crown:
    i === 0
      ? lobed(0, -12, 44, 30, 20, 17, 3)
      : `${lobed(-14, -10, 32, 28, 20, 12, 8)}${lobed(16, -16, 30, 28, 20, 12, 5)}`,
  light:
    i === 0
      ? `${lobed(-16, -24, 13, 9, 7, 8, 2)}${lobed(8, -30, 12, 8, 7, 8, 6)}${lobed(-28, -8, 8, 6, 5, 7, 4)}`
      : `${lobed(-22, -20, 12, 9, 7, 8, 1)}${lobed(12, -28, 12, 8, 7, 8, 9)}`,
  dark:
    i === 0
      ? `${lobed(-20, 1, 14, 4, 4, 8, 5)}${lobed(14, 1, 15, 4, 4, 8, 2)}${lobed(28, -12, 8, 4, 4, 7, 7)}`
      : `${lobed(-20, 2, 13, 4, 4, 8, 3)}${lobed(18, -1, 13, 4, 4, 8, 4)}`,
}));

/** Plane: tall open crown in three masses with the pale branching visible between them. */
const PLANE = [0, 1].map((i) => ({
  crown:
    i === 0
      ? `${lobed(-20, -16, 22, 20, 14, 11, 2)}${lobed(18, -14, 22, 20, 14, 11, 7)}${lobed(-2, -32, 22, 13, 10, 11, 4)}`
      : `${lobed(-14, -10, 20, 22, 14, 10, 6)}${lobed(14, -18, 20, 22, 16, 10, 1)}${lobed(0, -34, 18, 12, 10, 9, 3)}`,
  light: `${lobed(-24, -26, 10, 7, 5, 7, 2)}${lobed(-4, -36, 10, 5, 5, 7, 5)}${lobed(12, -24, 9, 6, 5, 7, 8)}`,
  dark: `${lobed(-18, -6, 12, 4, 4, 7, 3)}${lobed(18, -5, 12, 4, 4, 7, 6)}`,
}));

const PINE_CROWN = `${lobed(-24, -18, 20, 8, 6, 9, 1)}${lobed(6, -30, 22, 10, 6, 9, 4)}${lobed(26, -14, 16, 7, 5, 8, 6)}`;

const SPRUCE =
  'M0-50L-4-42L-7-38L-4-37L-11-26L-14-23L-8-22L-17-10L-20-7L-12-6L-23 8L-27 11L-17 12L-30 28L-34 32L-22 32L-38 44L-24 45L-8 43L0 46L8 43L24 45L38 44L22 32L34 32L30 28L17 12L27 11L23 8L12-6L20-7L17-10L8-22L14-23L11-26L4-37L7-38L4-42Z';
const SPRUCE_DARK =
  'M-23 8L-27 11L-17 12L-6 8L-12-6ZM-30 28L-34 32L-22 32L-6 28L-17 12ZM-38 44L-24 45L-8 43L-4 42L-22 32ZM17 12L27 11L12-6L6 6ZM22 32L34 32L17 12L14 26ZM24 45L38 44L22 32L18 40Z';

const fountainSpray =
  'M0-36C-6-46-16-40-20-30M0-36C6-46 16-40 20-30M0-36C-3-44-9-42-11-34M0-36C3-44 9-42 11-34M-20-14C-28-8-32 2-34 14M20-14C28-8 32 2 34 14M-14-14C-20-6-24 4-25 14M14-14C20-6 24 4 25 14';

const parkDraw: Record<string, DrawFn> = {
  'oak-tree': ({ c, a, d, v }) => {
    const t = OAK[v % 2]!;
    return (
      <g>
        {shadow(36, 2, 4.5)}
        <path
          d="M-8 50C-4 36-6 22-5 8L5 8C5 22 4 36 10 50Z M-4 12C-12 6-20 2-30-2L-29-5C-18-2-10 3-3 8Z M3 10C12 4 20 0 30-2L30 1C20 4 12 9 5 14Z M-1 8C-2 0 0-8 2-14L4-13C3-6 2 0 3 8Z"
          fill={a}
        />
        <path d="M-8 50C-4 36-6 22-5 8L5 8C5 22 4 36 10 50Z" fill={SIDE} />
        {shaded(t.crown, c)}
        <path d={t.dark} fill={DARK_LEAF} opacity="0.2" />
        <path d={t.light} fill={LIGHT_LEAF} opacity="0.16" />
        {d === 1 && (
          <g>
            <path d="M14 7L14.5 35M25 3L25.5 35" stroke="#cbbd9a" strokeWidth="0.8" />
            <rect x="12" y="34" width="15" height="2.6" rx="0.8" fill="#7b5a3a" />
          </g>
        )}
      </g>
    );
  },
  'plane-tree': ({ c, a, d, v }) => {
    const t = PLANE[v % 2]!;
    return (
      <g>
        {shadow(26, 0, 3.5)}
        <path
          d="M-6 50C-3 34-4 18-3 2L3 2C4 18 3 34 7 50Z M-2 6C-8-2-16-8-22-16L-19-18C-13-10-6-4 0 2Z M1 4C8-4 14-10 18-20L21-19C18-8 10 0 3 8Z M0 2C0-10-1-22-2-30L1-30C2-22 3-10 3 2Z"
          fill={a}
        />
        <path
          d="M-3 44C-1 40 3 40 3 36C1 32-3 34-3 30ZM0 22C2 18 3 16 2 12C0 14-2 16 0 22ZM-12-8C-10-10-8-10-8-6Z"
          fill="#e7e0c8"
          opacity="0.75"
        />
        <path d="M-6 50C-3 34-4 18-3 2L3 2C4 18 3 34 7 50Z" fill={SIDE} />
        {shaded(t.crown, c)}
        <path d={t.dark} fill={DARK_LEAF} opacity="0.2" />
        <path d={t.light} fill={LIGHT_LEAF} opacity="0.16" />
        {d === 1 && (
          <g>
            <path d="M-20 44H20L17 40H-17Z" fill="#8a6748" />
            <path d="M-20 44H20V46H-20Z" fill="#5e4330" />
            <path d="M-17 46V50M17 46V50M-6 46V50M6 46V50" stroke="#4a3426" strokeWidth="1.4" />
          </g>
        )}
      </g>
    );
  },
  conifer: ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(22, 0, 3)}
        <path d="M-3 50L-2 42H2L3 50Z" fill={a} />
        {shaded(SPRUCE, c, SIDE)}
        <path d={SPRUCE_DARK} fill={DARK_LEAF} opacity="0.25" />
        <path
          d="M0-50L-4-42L-11-26L-17-10L-23 8L-30 28L-38 44L-24 45L-8 30L-4 6L-2-20Z"
          fill={LIGHT_LEAF}
          opacity="0.08"
        />
        {d === 1 && (
          <path
            d={dots(
              [
                [-8, -16],
                [7, -12],
                [-14, 4],
                [11, 14],
                [-4, 22],
                [-20, 32],
                [16, 34],
                [2, 38],
              ],
              2.2,
            )}
            fill="#7a5638"
          />
        )}
      </g>
    ) : (
      <g>
        {shadow(24, 0, 3)}
        <path
          d="M-4 50C-2 30-2 10 0-12L3-12C2 10 3 30 5 50Z M0-4C-8-10-16-14-24-16L-23-19C-14-16-7-12 1-8Z M2-14C8-20 14-24 20-28L22-26C16-22 10-17 3-11Z"
          fill={a}
        />
        <path d="M-4 50C-2 30-2 10 0-12L3-12C2 10 3 30 5 50Z" fill={SIDE} />
        {shaded(PINE_CROWN, c)}
        <path
          d={`${lobed(-24, -14, 14, 3, 4, 7, 2)}${lobed(8, -24, 14, 3, 4, 7, 5)}${lobed(26, -10, 10, 3, 3, 6, 1)}`}
          fill={DARK_LEAF}
          opacity="0.25"
        />
        {d === 1 && (
          <path
            d={dots(
              [
                [-20, -10],
                [-14, -9],
                [6, -20],
                [12, -20],
                [24, -9],
                [-30, -12],
              ],
              2.2,
            )}
            fill="#7a5638"
          />
        )}
      </g>
    ),
  hedge: ({ c, a, d, v }) => {
    const body =
      v % 2 === 0
        ? 'M-48 47V16C-44 10-40 12-36 12C-32 8-26 10-22 10C-18 8-12 9-8 9C-4 7 2 8 6 8C10 6 16 8 20 8C24 6 30 8 34 9C38 7 44 9 48 13V47Z'
        : lobed(0, 25, 47, 26, 21, 15, 6, 0.08);
    return (
      <g>
        {shadow(50, 0, 3)}
        <path d="M-38 44L-37 50M-16 44L-15 50M8 44L9 50M30 44L31 50" stroke={a} strokeWidth="2.2" />
        {shaded(body, c)}
        <path
          d={`${lobed(-28, 22, 10, 4, 4, 6, 1)}${lobed(6, 20, 12, 4, 4, 6, 3)}${lobed(32, 26, 9, 4, 4, 6, 7)}`}
          fill={LIGHT_LEAF}
          opacity="0.12"
        />
        <path
          d={v % 2 === 0 ? 'M-48 38C-30 42 30 42 48 38V48H-48Z' : lobed(0, 39, 40, 5, 6, 10, 2)}
          fill={DARK_LEAF}
          opacity="0.28"
        />
        {d === 1 && (
          <path
            d={dots(
              [
                [-36, 18],
                [-28, 26],
                [-18, 16],
                [-6, 24],
                [6, 14],
                [16, 22],
                [26, 16],
                [36, 26],
                [-30, 34],
                [22, 34],
                [0, 33],
              ],
              2,
            )}
            fill="#f4f0e6"
          />
        )}
      </g>
    );
  },
  'flower-bed': ({ c, a, d, v }) => {
    const blooms =
      v % 2 === 0
        ? dots(
            [
              [-38, 22],
              [-30, 16],
              [-22, 12],
              [-12, 10],
              [-2, 9],
              [8, 10],
              [18, 12],
              [28, 15],
              [36, 20],
              [-34, 30],
              [-24, 26],
              [-14, 22],
              [-4, 20],
              [6, 21],
              [16, 23],
              [26, 26],
              [38, 30],
              [-28, 36],
              [-16, 32],
              [-4, 31],
              [10, 32],
              [22, 34],
              [32, 37],
            ],
            4.6,
          )
        : 'M-38 26C-40 10-36-10-34-20C-30-10-30 10-32 26ZM-22 24C-24 4-20-22-17-34C-13-22-12 4-15 24ZM-6 24C-8 4-4-26-1-40C3-26 4 4 1 24ZM10 24C8 6 11-18 15-30C18-18 18 6 17 24ZM26 26C24 10 27-8 30-18C33-8 33 10 32 26Z';
    return (
      <g>
        {shadow(48, 0, 6, 44)}
        <path
          d="M-48 40C-48 30-24 24 0 24C24 24 48 30 48 40C48 48 24 50 0 50C-24 50-48 48-48 40Z"
          fill="#4a3a2c"
        />
        <path
          d="M-44 36C-44 22-22 14 0 14C22 14 44 22 44 36C44 42 22 44 0 44C-22 44-44 42-44 36Z"
          fill="#4f6b3a"
        />
        <path d={blooms} fill={c} />
        <path d={blooms} fill={SHADE} />
        <path
          d={dots(
            [
              [-40, 38],
              [-26, 41],
              [-12, 42],
              [2, 42],
              [16, 42],
              [30, 40],
              [42, 37],
            ],
            3.8,
          )}
          fill={a}
        />
        {d === 1 && (
          <g>
            <path d="M28 46L30 34H44L46 46Z" fill="#8e979c" />
            <path
              d="M44 38L50 32M30 37C26 37 26 43 30 44"
              stroke="#8e979c"
              strokeWidth="1.6"
              fill="none"
            />
            <path d="M28 46L30 34H44L46 46Z" fill={SIDE} />
          </g>
        )}
      </g>
    );
  },
  bench: ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(46, 0, 3.5)}
        <path
          d="M-44 50L-42 26C-44 18-44 8-42-6C-46-10-44-14-40-12M44 50L42 26C44 18 44 8 42-6C46-10 44-14 40-12M-46 50L-38 28M46 50L38 28"
          stroke={a}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        {shaded('M-46-10H46V-3H-46Z M-46 0H46V7H-46Z M-46 10H46V17H-46Z', c)}
        <path d="M-48 22L-44 19H44L48 22Z" fill={c} />
        <path d="M-48 22H48V27H-48Z" fill={c} />
        <path d="M-48 22H48V27H-48Z M-48 22L-44 19H44L48 22Z" fill={SHADE} />
        <path
          d="M-46-3H46M-46 7H46M-48 24.5H48"
          stroke="#1d140c"
          strokeOpacity="0.25"
          strokeWidth="0.6"
        />
        {d === 1 && (
          <g>
            <path d="M12 21L14 17H28L26 21Z" fill="#ece7da" />
            <path d="M15 18.5H25M14.5 20H24" stroke="#6b6a66" strokeWidth="0.5" />
            <path d="M-22 21V13H-16V21Z" fill="#f2eee6" />
          </g>
        )}
      </g>
    ) : (
      <g>
        {shadow(46, 0, 3.5)}
        <path d="M-40 50V22H-33V50ZM33 50V22H40V50Z" fill={a} />
        <path d="M-40 50V22H-33V50ZM33 50V22H40V50Z" fill={SIDE} />
        <path d="M-41-6V24H-34V-6ZM34-6V24H41V-6Z" fill={a} />
        {shaded('M-48-12H48V-2H-48Z M-48 2H48V10H-48Z', c)}
        <path d="M-48 20L-45 16H45L48 20Z" fill={c} />
        <path d="M-48 20H48V28H-48Z" fill={c} />
        <path d="M-48 20H48V28H-48Z" fill={SHADE} />
        <path d="M-48 23.5H48M-48-7H48" stroke="#1d140c" strokeOpacity="0.2" strokeWidth="0.6" />
        {d === 1 && <rect x="-7" y="3.5" width="14" height="4" rx="0.6" fill="#b69246" />}
      </g>
    ),
  'lamp-post': ({ c, a, d, v }) => (
    <g>
      {shadow(12, 0, 2.2)}
      {shaded('M-9 50V44L-6 40V34L-3.5 30L-2.5-24H2.5L3.5 30L6 34V40L9 44V50Z', c, SIDE)}
      {v % 2 === 0 ? (
        <g>
          <path d="M-12-26H12V-23H-12Z" fill={c} />
          <path d="M-7-31H7L10-45H-10Z" fill={a} />
          <path d="M-7-31H7L10-45H-10Z" fill={SHEEN} />
          <path d="M-1-31V-45M-8-31H8" stroke={c} strokeWidth="1.2" />
          {shaded('M-12-45L0-50L12-45Z M-8-31H8L6-27H-6Z', c)}
        </g>
      ) : (
        <g>
          <path
            d="M1-24C1-40 6-46 16-46C24-46 28-42 28-36"
            fill="none"
            stroke={c}
            strokeWidth="3"
          />
          {shaded('M20-36H36L33-30H23Z', c)}
          <path d="M23-30H33L31-27H25Z" fill={a} />
          <circle cx="0" cy="-26" r="3" fill={c} />
        </g>
      )}
      {d === 1 && (
        <g>
          <path
            d="M-3-14H-14M-14-14L-18-8M-14-14L-10-8"
            stroke="#2a2a2a"
            strokeWidth="0.7"
            fill="none"
          />
          <path d="M-21-8H-7C-7-1-10 2-14 2C-18 2-21-1-21-8Z" fill="#4f6b3a" />
          <path
            d={dots(
              [
                [-19, -8],
                [-15, -9],
                [-11, -8],
                [-17, -4],
                [-12, -3],
                [-20, -2],
              ],
              2,
            )}
            fill="#c2456b"
          />
        </g>
      )}
    </g>
  ),
  'litter-bin': ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(22, 0, 3)}
        <path d="M-3 50V30H3V50Z" fill="#2b2b2b" />
        {shaded('M-20-30H20L18 28C18 31-18 31-18 28Z', c, SIDE)}
        <path
          d="M-12-26V24M-4-27V26M4-27V26M12-26V24"
          stroke="#000"
          strokeOpacity="0.16"
          strokeWidth="1"
        />
        <path d="M-21-34H21V-27H-21Z" fill={a} />
        <path d="M-21-34H21V-27H-21Z" fill={SIDE} />
        <path d="M-16-6H16V2H-16Z" fill={a} />
        <path d="M-14-30H14" stroke="#111" strokeWidth="2.4" />
        {d === 1 && (
          <path d="M-10-33C-12-42-4-44-2-38C2-44 10-42 8-34C12-38 16-36 14-32Z" fill="#ece8df" />
        )}
      </g>
    ) : (
      <g>
        {shadow(28, 0, 3.5)}
        {shaded('M-26 50V-18H26V50Z', c, SIDE)}
        <path
          d="M-17-18V50M-8-18V50M0-18V50M9-18V50M18-18V50"
          stroke="#000"
          strokeOpacity="0.2"
          strokeWidth="1"
        />
        <path d="M-29-30H29L26-18H-26Z" fill={a} />
        <path d="M-29-30H29L26-18H-26Z" fill={SHADE} />
        <path d="M-14-21H14" stroke="#111" strokeWidth="2.4" />
        {d === 1 && <rect x="-10" y="4" width="20" height="13" rx="1" fill="#e9e2cf" />}
      </g>
    ),
  'picnic-blanket': ({ c, a, d, v }) => (
    <g>
      {shadow(48, 0, 4, 46)}
      {shaded('M-40 14L42 12L50 46L-48 48Z', c)}
      <path
        d="M-30 14L-37 48M-12 13.6L-16 47.6M8 13L7 47M26 12.6L30 46.6M-44 26L45 24M-46 36L47 34"
        stroke={a}
        strokeWidth="1.8"
        strokeOpacity="0.55"
      />
      <path
        d="M-27 14L-33.5 48M-9 13.6L-12.5 47.6M11 13L10.5 47M29 12.6L33.5 46.6M-44.5 29L45.5 27M-47 39L48 37"
        stroke="#000"
        strokeWidth="0.7"
        strokeOpacity="0.25"
      />
      {v % 2 === 0 ? (
        <g>
          {shaded('M-24 40V22H2V40Z', '#a77b4a', SIDE, GRAIN)}
          {shaded('M-26 22L-22 16H0L4 22Z', '#8d6438')}
          <path d="M-20 18C-20 4-4 4-4 18" fill="none" stroke="#6e4a28" strokeWidth="2" />
        </g>
      ) : (
        <g>
          <ellipse cx="-14" cy="33" rx="10" ry="4" fill="#f1ede4" />
          <ellipse cx="-14" cy="32.5" rx="6" ry="2.2" fill="#c8a043" />
          {shaded('M-36 32C-36 22-28 18-24 22L-26 36Z', '#d5c19c', SIDE)}
        </g>
      )}
      {d === 1 && (
        <g>
          <path d="M16 38V24C16 21 18 20 18 16H21C21 20 23 21 23 24V38Z" fill="#2f4a2f" />
          <path d="M16 38V24C16 21 18 20 18 16H21C21 20 23 21 23 24V38Z" fill={SHEEN} />
          <path d="M27 38L26 30H33L32 38Z" fill="#e9e4da" />
        </g>
      )}
    </g>
  ),
  bicycle: ({ c, a, d, v }) => (
    <g>
      {shadow(44, 0, 2.6)}
      {wheel(-28, 31, 19)}
      {wheel(28, 31, 19)}
      {v % 2 === 0 ? (
        <path
          d="M-28 31L-8 31L-14 2M-8 31L20 4L-14 2M-28 31L-14 2M20 4L28 31M-14 2L-16-6M20 4L22-6"
          stroke={c}
          strokeWidth="3.2"
          fill="none"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M-28 31L-8 31L-14 0M-8 31C4 18 12 10 20 4M-6 26C6 14 14 8 20 0M-28 31L-14 2M20 4L28 31M-14 2L-16-6M20 2L21-6"
          stroke={c}
          strokeWidth="3.2"
          fill="none"
          strokeLinejoin="round"
        />
      )}
      <path
        d="M-46 26C-42 8-14 8-10 22M10 22C14 8 42 8 46 26"
        fill="none"
        stroke={c}
        strokeWidth="2.6"
      />
      <circle cx="-8" cy="31" r="4" fill="#3b3b3b" />
      <path d="M-22-8C-20-10-12-10-10-8L-12-5H-20Z" fill={a} />
      <path
        d={v % 2 === 0 ? 'M22-6H30C32-6 33-4 31-3' : 'M21-6C26-10 30-8 32-12'}
        stroke="#2b2b2b"
        strokeWidth="2"
        fill="none"
      />
      {d === 1 && (
        <g>
          <path d="M24-2H42L40 12H26Z" fill="#a77b4a" />
          <path d="M24-2H42L40 12H26Z" fill={GRAIN} />
          <path d="M24-2H42L40 12H26Z" fill={SIDE} />
        </g>
      )}
    </g>
  ),
  pram: ({ c, a, d, v }) =>
    v % 2 === 0 ? (
      <g>
        {shadow(40, 0, 3)}
        {wheel(-24, 34, 15, '#1c1c1c')}
        {wheel(24, 34, 15, '#1c1c1c')}
        <path
          d="M-24 34L-12 14M24 34L12 14M-12 14L12 14"
          stroke="#9fa3a5"
          strokeWidth="1.8"
          fill="none"
        />
        {shaded('M-36 -2H30C30 12 22 20 8 20H-22C-32 20-38 12-36-2Z', c, SHADE)}
        {shaded('M-36-2C-38-24-24-34-6-34L-4-2Z', c, SIDE)}
        <path
          d="M-6-34C-24-34-38-24-36-2M-30-26L-5-2M-20-32L-5-2"
          stroke="#000"
          strokeOpacity="0.25"
          strokeWidth="0.9"
          fill="none"
        />
        <path d="M-36-2H30V2H-36Z" fill={a} />
        <path d="M28-2L42-22H48" stroke="#9fa3a5" strokeWidth="2.2" fill="none" />
        {d === 1 && (
          <g>
            <path d="M42-20L46-6" stroke="#5a4636" strokeWidth="0.8" />
            {shaded('M38-6H50L49 10H39Z', '#d8cbb0', SIDE)}
          </g>
        )}
      </g>
    ) : (
      <g>
        {shadow(36, 0, 3)}
        <circle cx="-22" cy="43" r="6.5" fill="#1c1c1c" />
        <circle cx="22" cy="43" r="6.5" fill="#1c1c1c" />
        <circle cx="-22" cy="43" r="2.5" fill="#8d9193" />
        <circle cx="22" cy="43" r="2.5" fill="#8d9193" />
        <path
          d="M-22 43L-10 4L20-34M22 43L4 10M-2-40H24"
          stroke="#2d2d2d"
          strokeWidth="2.6"
          fill="none"
          strokeLinecap="round"
        />
        {shaded('M-26 4C-28-6-24-12-16-12H10C16-12 18-6 16 4C10 14-20 14-26 4Z', c, SHADE)}
        {shaded('M-26-6C-30-26-16-36 0-34L4-8Z', c, SIDE)}
        <path d="M-26 4C-20 12 10 12 16 4L15 8C8 16-18 16-25 8Z" fill={a} />
        {d === 1 && (
          <g>
            <path d="M16-30L20-18" stroke="#5a4636" strokeWidth="0.8" />
            {shaded('M12-18H26L25-4H13Z', '#d8cbb0', SIDE)}
          </g>
        )}
      </g>
    ),
  kite: ({ c, a, d, v }) => (
    <g>
      {v % 2 === 0 ? (
        <g>
          {shaded('M-4-48L20-24L-4 16L-28-24Z', c, SIDE)}
          <path d="M-4-48L20-24L-4-24Z" fill={a} />
          <path d="M-4-24L-28-24L-4 16Z" fill={a} />
          <path d="M-4-48V16M-28-24H20" stroke="#3b2f26" strokeWidth="0.9" />
          <path
            d="M-4 16C2 24-10 30-2 38C6 46-6 50-2 52"
            fill="none"
            stroke="#3b2f26"
            strokeWidth="0.7"
          />
        </g>
      ) : (
        <g>
          {shaded('M-2-46L30 8L-2 0L-34 8Z', c, SIDE)}
          <path d="M-2-46L-2 0L-34 8Z" fill="#000" opacity="0.12" />
          <path d="M-14 0L-2-26L10 0" fill="none" stroke={a} strokeWidth="2.4" />
          <path d="M-2-46V4" stroke="#3b2f26" strokeWidth="0.9" />
          <path
            d="M-2 4C4 14-8 22 0 30C8 40-4 46 0 52"
            fill="none"
            stroke="#3b2f26"
            strokeWidth="0.7"
          />
        </g>
      )}
      <path d="M-6-10L-46 50" stroke="#e8e4dc" strokeWidth="0.5" strokeOpacity="0.9" />
      {d === 1 && (
        <path
          d={
            v % 2 === 0
              ? 'M-8 24L0 28L-8 32ZM4 24L-4 28L4 32ZM-6 40L2 44L-6 48ZM6 40L-2 44L6 48Z'
              : 'M-6 12L2 16L-6 20ZM6 12L-2 16L6 20ZM-6 30L2 34L-6 38ZM6 30L-2 34L6 38Z'
          }
          fill={a}
        />
      )}
    </g>
  ),
  'hot-air-balloon': ({ c, a, d, v }) => {
    const env =
      v % 2 === 0
        ? 'M0-50C24-50 34-32 34-16C34 2 16 14 10 22H-10C-16 14-34 2-34-16C-34-32-24-50 0-50Z'
        : 'M0-50C22-50 30-34 30-20C30-2 18 12 10 22H-10C-18 12-30-2-30-20C-30-34-22-50 0-50Z';
    return (
      <g>
        <path d={env} fill={c} />
        <path
          d="M-12-49C-24-36-24 4-6 22H-1C-12 4-12-36-4-50ZM12-49C24-36 24 4 6 22H1C12 4 12-36 4-50Z"
          fill={a}
          opacity="0.9"
        />
        <path d={env} fill={SPHERE} />
        {d === 1 && (
          <path
            d={
              v % 2 === 0
                ? 'M-34-20C-12-14 12-14 34-20L33-11C12-5-12-5-33-11Z'
                : 'M-30-24C-10-18 10-18 30-24L30-15C10-9-10-9-30-15Z'
            }
            fill={a}
          />
        )}
        <path
          d="M-10 22L-6 36M10 22L6 36M-3 22L-3 36M3 22L3 36"
          stroke="#4a3b2e"
          strokeWidth="0.6"
        />
        {shaded('M-8 36H8L7 46H-7Z', '#9a7449', SIDE, GRAIN)}
      </g>
    );
  },
  cloud: ({ c, a, d, v }) => {
    const shapes = [
      'M-46 20C-50 10-42 2-32 4C-32-8-18-16-6-10C0-24 22-24 28-10C40-14 50-2 44 8C50 12 50 20 46 20Z',
      'M-48 14C-50 6-42 0-34 2C-30-6-20-8-14-4C-8-14 8-16 14-6C22-12 36-8 36 0C44-2 50 6 48 14Z',
      'M-44 24C-48 14-40 6-30 8C-30-4-20-12-10-8C-6-22 10-28 20-18C30-24 42-14 38-4C48 0 50 16 44 24Z',
    ];
    const s = shapes[v % 3]!;
    return (
      <g>
        <path d={s} fill={a} />
        <path d={s} fill={c} transform="translate(-1 -3) scale(0.97 0.96)" />
        <path d={s} fill={SPHERE} opacity="0.45" />
        {d === 1 && <path d="M8-14C6-28 18-38 28-30C36-34 44-24 38-16C30-8 14-8 8-14Z" fill={c} />}
      </g>
    );
  },
  fountain: ({ c, a, d }) => (
    <g>
      {shadow(48, 0, 4)}
      {shaded(
        'M-48 34C-48 24-26 20 0 20C26 20 48 24 48 34V40C48 48 26 50 0 50C-26 50-48 48-48 40Z',
        c,
        SHADE,
      )}
      <path
        d="M-42 32C-42 26-22 24 0 24C22 24 42 26 42 32C42 36 22 38 0 38C-22 38-42 36-42 32Z"
        fill={a}
      />
      <path
        d="M-42 32C-42 26-22 24 0 24C22 24 42 26 42 32C42 36 22 38 0 38C-22 38-42 36-42 32Z"
        fill={SHEEN}
      />
      {shaded('M-5 32V-8H5V32Z', c, SIDE)}
      {shaded('M-24-14C-24-10-12-4 0-4C12-4 24-10 24-14Z', c, SHADE)}
      <ellipse cx="0" cy="-14" rx="24" ry="3.6" fill={a} />
      {shaded('M-3-14V-30H3V-14Z', c, SIDE)}
      {shaded('M-11-32C-11-29-5-26 0-26C5-26 11-29 11-32Z', c)}
      <path
        d="M-11-14C-11-16 11-16 11-14M-28 30C-20 34 20 34 28 30"
        stroke="#fff"
        strokeOpacity="0.5"
        strokeWidth="0.8"
        fill="none"
      />
      {d === 1 && (
        <path
          d={`${fountainSpray}M0-32V-46`}
          stroke="#eef4f6"
          strokeWidth="1.3"
          fill="none"
          strokeOpacity="0.9"
        />
      )}
    </g>
  ),
  'ice-cream-cart': ({ c, a, d, v }) => (
    <g>
      {shadow(40, 0, 3.4)}
      {wheel(-20, 40, 10, '#2a2a2a')}
      {wheel(22, 40, 10, '#2a2a2a')}
      {shaded('M-34 2H34V32H-34Z', c, SIDE)}
      <path d="M-34 2H34V6H-34Z M-34 28H34V32H-34Z" fill={a} />
      <path d="M-26 10H26V24H-26Z" fill="#f4eee2" opacity="0.85" />
      <path d="M-26 10H26V24H-26Z" fill="none" stroke={a} strokeWidth="1" />
      <path d="M-34 4L-44-6M-46-6H-40" stroke="#5a5a5a" strokeWidth="1.6" />
      <path d="M0 2V-30" stroke="#d9d4c8" strokeWidth="1.4" />
      {v % 2 === 0 ? (
        <g>
          <path d="M-36-28C-28-44 28-44 36-28Z" fill={c} />
          <path d="M-24-28L-10-43L-6-28ZM6-28L10-43L24-28Z" fill="#f4eee2" />
          <path d="M-36-28C-28-44 28-44 36-28Z" fill={SHADE} />
          <path
            d="M-36-28Q-30-24-24-28Q-18-24-12-28Q-6-24 0-28Q6-24 12-28Q18-24 24-28Q30-24 36-28Z"
            fill={a}
          />
        </g>
      ) : (
        <g>
          <path d="M-36-22L-30-34H30L36-22Z" fill={c} />
          <path d="M-36-22L-30-34H30L36-22Z" fill={SHADE} />
          <path d="M-36-22H36V-18H-36Z" fill={a} />
          <path d="M-30 2V-22M30 2V-22" stroke="#d9d4c8" strokeWidth="1.2" />
        </g>
      )}
      {d === 1 && (
        <g>
          <path d="M18-14L23 2L28-14Z" fill="#c99a5c" />
          <path d={dots([[23, -16]], 5.6)} fill="#f1d9df" />
        </g>
      )}
    </g>
  ),
  statue: ({ c, a, d, v }) => (
    <g>
      {shadow(20, 0, 3)}
      {shaded('M-14 50V16H14V50Z', a, SIDE)}
      {shaded('M-18 50V44H18V50Z M-17 18V12H17V18Z', a, SHADE)}
      <path d="M-8 30H8V36H-8Z" fill="#000" opacity="0.15" />
      {v % 2 === 0 ? (
        <g transform="translate(0 1) scale(0.92)">
          {shaded(
            'M-3-39H3V-37C8-36 11-34 12-30L9-19L9 2L6 3L6 12H1L0 4L-1 12H-6L-6 3L-9 2L-9-19C-10-15-10-11-9-7L-11-6C-13-8-14-11-14-15L-12-30C-11-34-8-36-3-37Z M10-31C14-28 15-22 13-19C10-17 5-20 1-23L2-26C6-24 9-23 10-24Z',
            c,
            SIDE,
          )}
          <path
            d="M0-36V2M-9 2C-4 4 4 4 9 2"
            stroke="#000"
            strokeOpacity="0.25"
            strokeWidth="0.7"
            fill="none"
          />
          <ellipse cx="0" cy="-43" rx="4" ry="4.8" fill={c} />
          <ellipse cx="0" cy="-43" rx="4" ry="4.8" fill={SPHERE} />
        </g>
      ) : (
        <g>
          {shaded(
            'M-3-31H3V-29C7-29 9-27 10-25L12-36L13-45H16L16-35L13-20C12-18 11-18 10-19L10 4C12 8 12 10 12 12H-12C-12 10-12 8-10 4L-10-18C-12-12-13-6-12-2L-14-2C-15-8-14-16-12-24C-11-27-8-29-3-29Z M12-45H17L16-48H13Z M14.5-48C12-51 14-54 14.5-57C15-54 17-51 14.5-48Z',
            c,
            SIDE,
          )}
          <path
            d="M-4-26L-2 10M3-26L4 10M-10 4C-4 7 4 7 10 4"
            stroke="#000"
            strokeOpacity="0.22"
            strokeWidth="0.7"
            fill="none"
          />
          <ellipse cx="0" cy="-35" rx="4" ry="4.8" fill={c} />
          <ellipse cx="0" cy="-35" rx="4" ry="4.8" fill={SPHERE} />
        </g>
      )}
      {d === 1 && (
        <g transform={`translate(0 ${v % 2 === 0 ? -43 : -39.5})`}>
          <path d="M-6-1C-6-6-1-8 2-6C4-10 8-8 7-5L10-4L7-3C6 0 2 1-2 0Z" fill="#8d9298" />
          <path d="M5.6-6.6L5.2-7.2" stroke="#2d2d2d" strokeWidth="1" />
        </g>
      )}
    </g>
  ),
  deckchair: ({ c, a, d, v }) => {
    const sling =
      v % 2 === 0 ? 'M-24-30L4-34L18 16C10 22-2 22-8 16Z' : 'M-30-22L-2-28L14 18C6 24-6 24-12 18Z';
    return (
      <g>
        {shadow(30, 0, 3)}
        <path
          d={
            v % 2 === 0
              ? 'M-26-34L-6 50M2-38L22 46M-14 18L34 14L36 50M-18 6L26 2'
              : 'M-32-26L-12 50M-4-32L18 48M-18 20L32 16L34 50M-22 8L24 4'
          }
          stroke={a}
          strokeWidth="3.4"
          fill="none"
          strokeLinecap="round"
        />
        <path d={sling} fill={c} />
        <path
          d={
            v % 2 === 0
              ? 'M-17-31L-4 18M-8-32L4 19M-1-33L12 18'
              : 'M-23-23L-8 20M-14-25L0 21M-6-27L8 20'
          }
          stroke="#f1ebdc"
          strokeWidth="3"
          opacity="0.9"
        />
        <path d={sling} fill={SIDE} />
        {d === 1 && (
          <g>
            <ellipse cx={v % 2 === 0 ? 6 : 0} cy="10" rx="12" ry="4" fill="#d8bf86" />
            <ellipse cx={v % 2 === 0 ? 6 : 0} cy="7" rx="6" ry="4" fill="#d8bf86" />
            <path d={v % 2 === 0 ? 'M0 9H12' : 'M-6 9H6'} stroke="#3a3a3a" strokeWidth="1.4" />
          </g>
        )}
      </g>
    );
  },
};

/* ---------- Backdrops ---------- */

const SKY = [
  ['#9fb9cf', '#d9e2e4', '#eef0e8'],
  ['#c7d3d8', '#e9e4d6', '#f3ead6'],
  ['#8fa9c4', '#cfdbe2', '#e6ebe6'],
] as const;
const FAR_TREES = ['#8a9a86', '#a1a794', '#7f9384'] as const;
const MID_TREES = ['#5f7454', '#6f7a52', '#566b52'] as const;
const LAWN = [
  ['#9aa86a', '#6f8a46', '#56723a'],
  ['#a8ae74', '#7f8c4e', '#62743e'],
  ['#8fa468', '#678046', '#4f6a38'],
] as const;

/** A row of soft tree crowns along a line (one path). */
const treeLine = (y: number, h: number, seed: number) => {
  let p = `M0 ${y + 20}`;
  for (let x = 0; x <= 820; x += 0) {
    const w = 26 + ((x * 7 + seed * 13) % 23);
    const top = y - h * (0.55 + (((x * 13 + seed * 31) % 17) / 17) * 0.45);
    p += `L${x} ${y}C${x} ${top} ${x + w} ${top} ${x + w} ${y}`;
    x += w * 0.8;
  }
  return `${p}V${y + 20}Z`;
};

export function parkBackdrop(variant: number, layers?: BackdropTransform | null) {
  const v = ((variant % 3) + 3) % 3;
  const sky = SKY[v]!;
  const lawn = LAWN[v]!;
  const horizon = 252;
  return (
    <g>
      <defs>
        <linearGradient id="park-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="0.7" stopColor={sky[1]} />
          <stop offset="1" stopColor={sky[2]} />
        </linearGradient>
        <linearGradient id="park-lawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lawn[0]} />
          <stop offset="0.35" stopColor={lawn[1]} />
          <stop offset="1" stopColor={lawn[2]} />
        </linearGradient>
        <linearGradient id="park-path" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6cbb2" />
          <stop offset="1" stopColor="#b9a98a" />
        </linearGradient>
        <linearGradient id="park-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[2]} stopOpacity="0" />
          <stop offset="1" stopColor={sky[2]} stopOpacity="0.75" />
        </linearGradient>
      </defs>
      {layer(
        layers,
        'sky',
        <>
          <rect width="800" height="600" fill="url(#park-sky)" />
          <path
            d="M60 90C90 70 140 76 160 90C190 84 220 96 210 108H50C40 100 46 94 60 90ZM520 60C550 44 600 50 616 66C650 62 676 76 664 88H500C492 78 504 66 520 60Z"
            fill="#ffffff"
            opacity="0.55"
          />
        </>,
      )}
      {layer(
        layers,
        'far',
        <>
          {v === 0 && (
            <g fill="#b7bfc2">
              <path d="M470 252V178H486V160H500V178H520V252Z" />
              <path d="M493 160L493 132L496 160Z" />
              <path d="M560 252V200H640V252Z M600 200V186H612V200Z" />
              <path d="M110 252V196H160V252Z M170 252V214H230V252Z" />
            </g>
          )}
          {v === 1 && (
            <g fill="#b8b7ab">
              <path d="M610 252V170L640 150L670 170V252Z M636 150V118H644V150Z" />
              <path d="M40 252V210H120V252Z M130 252V220H180V252Z" />
            </g>
          )}
          {v === 2 && (
            <g fill="#a9b6bf">
              <path d="M80 252V150H120V252ZM130 252V120H170V252ZM180 252V170H230V252ZM560 252V140H600V252ZM610 252V180H680V252Z" />
            </g>
          )}
          <path d={treeLine(horizon - 6, 50, v + 1)} fill={FAR_TREES[v]} />
          <path d={treeLine(horizon + 2, 34, v + 5)} fill={MID_TREES[v]} />
        </>,
      )}
      {layer(
        layers,
        'ground',
        <>
          <rect y={horizon} width="800" height={600 - horizon} fill="url(#park-lawn)" />
          <path
            d={`M0 ${horizon}H800V${horizon + 40}H0Z`}
            fill="url(#park-haze)"
            transform={`rotate(180 400 ${horizon + 20})`}
          />
          {v !== 2 ? (
            <path
              d={`M${v === 0 ? 360 : 140} ${horizon}C${v === 0 ? 340 : 200} 330 ${v === 0 ? 180 : 420} 420 ${v === 0 ? 60 : 380} 600H${v === 0 ? 300 : 640}C${v === 0 ? 360 : 560} 440 ${v === 0 ? 390 : 240} 330 ${v === 0 ? 376 : 152} ${horizon}Z`}
              fill="url(#park-path)"
              opacity="0.9"
            />
          ) : (
            <g>
              <path
                d="M470 300C470 286 560 280 660 284C760 288 800 296 800 308V336C740 344 600 346 520 336C484 330 470 318 470 300Z"
                fill="#7d9aa6"
              />
              <path
                d="M490 302C520 294 620 292 700 296"
                stroke="#e7eef0"
                strokeOpacity="0.5"
                strokeWidth="2"
                fill="none"
              />
              <path
                d="M470 300C470 286 560 280 660 284C760 288 800 296 800 308"
                stroke="#5e7254"
                strokeWidth="3"
                fill="none"
              />
              <path
                d="M0 470C200 440 420 450 800 410V440C440 480 200 470 0 500Z"
                fill="url(#park-path)"
                opacity="0.9"
              />
            </g>
          )}
          <path
            d="M0 340C200 330 600 336 800 326M0 420C260 404 560 414 800 396M0 520C300 500 560 510 800 490"
            stroke="#ffffff"
            strokeOpacity="0.06"
            strokeWidth="24"
            fill="none"
          />
          <rect y={horizon} width="800" height={600 - horizon} fill={GRAIN} opacity="0.35" />
        </>,
      )}
    </g>
  );
}

export const drawBicycle = parkDraw.bicycle!;
export const drawCloud = parkDraw.cloud!;

export const parkArt: ThemeArt = {
  backdrop: parkBackdrop,
  draw: { ...FIGURE_ART, ...parkDraw },
};
