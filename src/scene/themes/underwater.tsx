import { DEFS, SKIN_TONES, type DrawFn, type ThemeArt } from '../types';
import { layer } from '../layers';
import type { BackdropTransform } from '../../generator/view';

const url = (id: string) => `url(#${id})`;
/** Shading overlay over a filled shape. */
const shade = (d: string, k: keyof typeof DEFS = 'shade') => <path d={d} fill={url(DEFS[k])} />;
/** Soft contact shadow under a seabed object. */
const shadow = (rx: number, cx = 0, cy = 47, ry = Math.max(3, rx * 0.14)) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={url(DEFS.shadow)} />
);
/** Many circles as one path. */
const dots = (pts: ReadonlyArray<readonly [number, number]>, r: number) =>
  pts
    .map(([x, y]) => `M${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`)
    .join(' ');
/** Fish eye with a catch-light. */
const eye = (x: number, y: number, r: number) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#1b1a19" />
    <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.32} fill="#fff" opacity="0.75" />
  </g>
);

/* ------------------------------------------------------------------ backdrop */

const WATER = [
  ['#5fb0bd', '#2f7f99', '#1f5f7a', '#2c6f80'],
  ['#4f8fb4', '#245f8a', '#173f66', '#204f6e'],
  ['#7aa99a', '#3f7a78', '#2a5a5c', '#3a6a66'],
] as const;
const SEABED = [
  ['#9bb4a6', '#c9c3a2', '#d8cba6'],
  ['#7f98a6', '#a8ab9c', '#c4bb9c'],
  ['#8fa290', '#aaa88a', '#bcb48e'],
] as const;
const HZ = 330;

function backdrop(v: number, layers?: BackdropTransform | null) {
  const k = ((v % 3) + 3) % 3;
  const w = WATER[k]!;
  const s = SEABED[k]!;
  const id = (n: string) => `uw-${n}-${k}`;
  const rays = [90, 210, 330, 470, 610, 720];
  return (
    <g>
      <defs>
        <linearGradient id={id('water')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={w[0]} />
          <stop offset="0.35" stopColor={w[1]} />
          <stop offset="0.55" stopColor={w[2]} />
          <stop offset="1" stopColor={w[3]} />
        </linearGradient>
        <linearGradient id={id('bed')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s[0]} />
          <stop offset="0.4" stopColor={s[1]} />
          <stop offset="1" stopColor={s[2]} />
        </linearGradient>
        <linearGradient id={id('ray')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4fbf6" stopOpacity="0.32" />
          <stop offset="1" stopColor="#f4fbf6" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={id('haze')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={w[2]} stopOpacity="0.85" />
          <stop offset="1" stopColor={w[2]} stopOpacity="0" />
        </linearGradient>
      </defs>
      {layer(
        layers,
        'sky',
        <>
          <rect width="800" height="600" fill={url(id('water'))} />
          <g fill="#ffffff" opacity="0.12">
            <path d="M0 14 Q 60 6 120 16 T 240 12 T 360 18 T 480 10 T 600 16 T 720 10 T 800 14 V 0 H 0 Z" />
            <path
              d="M40 34 q 30 -6 60 0 M180 30 q 40 -8 80 0 M320 38 q 30 -5 60 0 M460 28 q 40 -7 80 0 M640 36 q 30 -5 60 0"
              stroke="#fff"
              strokeWidth="2"
              fill="none"
            />
          </g>
          {rays.map((x, i) => (
            <path
              key={x}
              d={`M${x + k * 20} 0 l ${26 + (i % 3) * 10} 0 l ${70 + i * 8} 420 l ${-60 - (i % 2) * 30} 0 Z`}
              fill={url(id('ray'))}
              opacity={0.6 + (i % 2) * 0.3}
            />
          ))}
        </>,
      )}
      {layer(
        layers,
        'far',
        <>
          <g fill={w[2]} opacity="0.45">
            <path d="M0 330 Q 30 280 70 296 Q 100 260 140 290 Q 170 270 200 300 Q 230 296 250 330 Z" />
            <path d="M520 330 Q 560 286 600 300 Q 640 262 690 292 Q 740 276 770 304 Q 790 310 800 330 Z" />
            <path d="M300 330 Q 320 312 350 318 Q 380 304 400 330 Z" />
          </g>
          <g fill={w[3]} opacity="0.35">
            <path
              d={`M${560 - k * 120} 180 q 6 -3 12 0 q -6 3 -12 0 Z m 20 6 q 6 -3 12 0 q -6 3 -12 0 Z m -10 10 q 6 -3 12 0 q -6 3 -12 0 Z m 28 -4 q 6 -3 12 0 q -6 3 -12 0 Z m 4 14 q 6 -3 12 0 q -6 3 -12 0 Z m -30 8 q 6 -3 12 0 q -6 3 -12 0 Z m 50 -18 q 6 -3 12 0 q -6 3 -12 0 Z`}
            />
          </g>
        </>,
      )}
      {layer(
        layers,
        'ground',
        <>
          <path
            d={`M0 ${HZ} Q 200 ${HZ - 8} 400 ${HZ - 2} T 800 ${HZ - 4} V 600 H 0 Z`}
            fill={url(id('bed'))}
          />
          <rect x="0" y={HZ - 10} width="800" height="60" fill={url(id('haze'))} />
          <g fill="none" stroke="#000" strokeOpacity="0.07" strokeLinecap="round">
            <path
              d="M20 352 q 40 -4 80 0 q 40 4 80 0 M300 360 q 40 -4 80 0 q 40 4 80 0 M560 350 q 40 -4 80 0 q 40 4 80 0"
              strokeWidth="1.2"
            />
            <path
              d="M60 410 q 60 -6 120 0 q 60 6 120 0 M420 420 q 60 -6 120 0 q 60 6 120 0"
              strokeWidth="2"
            />
            <path
              d="M-20 500 q 90 -10 180 0 q 90 10 180 0 M420 520 q 90 -10 180 0 q 90 10 180 0"
              strokeWidth="3"
            />
          </g>
          <g fill="#fff" opacity="0.06">
            <path d="M80 380 q 30 -6 60 0 q -30 4 -60 0 Z M520 400 q 40 -8 80 0 q -40 6 -80 0 Z M200 470 q 50 -8 100 0 q -50 6 -100 0 Z M560 560 q 60 -10 120 0 q -60 8 -120 0 Z" />
          </g>
          <g fill="#6a6a5e" opacity="0.35">
            <ellipse cx="120" cy="368" rx="14" ry="4" />
            <ellipse cx="660" cy="384" rx="18" ry="5" />
            <ellipse cx="380" cy="440" rx="22" ry="6" />
            <ellipse cx="730" cy="520" rx="30" ry="8" />
          </g>
        </>,
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ swimmers */

const clownfish: DrawFn = ({ c, a, d, v }) => {
  const body = 'M-32 0 Q -22 -22 8 -22 Q 34 -20 44 0 Q 34 20 8 22 Q -22 22 -32 0 Z';
  return (
    <g>
      <path d="M-30 0 L -48 -18 Q -40 0 -48 18 Z" fill={c} />
      <path d="M-14 -19 Q 2 -36 20 -20 Z M-10 19 Q 4 32 16 20 Z" fill={c} />
      <path
        d="M-30 0 L -48 -18 Q -40 0 -48 18 Z M-14 -19 Q 2 -36 20 -20 M-10 19 Q 4 32 16 20"
        fill="none"
        stroke="#1b1a19"
        strokeWidth="1.6"
        strokeOpacity="0.7"
      />
      <path d={body} fill={c} />
      <path d="M22 -20 Q 30 0 22 20 L 15 21 Q 22 0 15 -21 Z" fill={a} />
      {v === 0 && <path d="M0 -22 Q 8 0 0 22 L -9 21 Q -1 0 -9 -21 Z" fill={a} />}
      {d === 1 && <path d="M-24 -12 Q -20 0 -24 12 L -29 7 Q -27 0 -29 -7 Z" fill={a} />}
      {shade(body)}
      <path d="M10 4 Q 18 10 12 16 Q 6 10 10 4 Z" fill={c} />
      {eye(32, -5, 3.4)}
    </g>
  );
};

const REEF_BODY = [
  'M-28 0 Q -24 -26 6 -28 Q 32 -24 42 -2 Q 34 22 6 26 Q -24 24 -28 0 Z',
  'M-20 0 Q -14 -24 10 -24 Q 34 -18 40 0 Q 34 18 10 24 Q -14 24 -20 0 Z',
  'M-26 0 Q -24 -30 6 -30 Q 32 -26 40 -2 L 48 0 L 40 3 Q 32 26 6 30 Q -24 30 -26 0 Z',
] as const;

const reefFish: DrawFn = ({ c, a, d, v }) => {
  const k = v % 3;
  const body = REEF_BODY[k]!;
  return (
    <g>
      {k === 1 ? (
        <path
          d="M-4 -22 Q 4 -38 -36 -46 Q -20 -24 -18 -6 Z M-4 22 Q 4 38 -36 46 Q -20 24 -18 6 Z"
          fill={c}
        />
      ) : (
        <path
          d={
            k === 0
              ? 'M-24 -16 Q 4 -40 32 -18 Z M-24 16 Q 4 36 30 18 Z'
              : 'M-22 -20 Q 4 -42 30 -24 Z M-22 20 Q 4 42 30 24 Z'
          }
          fill={c}
        />
      )}
      <path
        d={k === 1 ? 'M-18 0 L -36 -12 Q -32 0 -36 12 Z' : 'M-26 0 L -46 -18 Q -38 0 -46 18 Z'}
        fill={c}
      />
      <path d={body} fill={c} />
      {k === 0 && (
        <path d="M-20 -6 Q 0 -22 26 -12 Q 8 -10 -2 4 Q -12 14 -22 8 Z" fill={a} opacity="0.85" />
      )}
      {k === 1 && (
        <path
          d="M18 -22 Q 24 0 18 22 L 14 23 Q 20 0 14 -23 Z M2 -24 Q 8 0 2 24 L -2 24 Q 4 0 -2 -24 Z M-12 -18 Q -8 0 -12 18 L -15 14 Q -12 0 -15 -14 Z"
          fill={a}
        />
      )}
      {k === 2 && <path d="M30 -24 Q 26 -2 30 24 L 24 26 Q 20 0 24 -26 Z" fill={a} />}
      {shade(body)}
      {d === 1 &&
        (k === 0 ? (
          <path d="M-28 -2 l 6 -2 l 0 4 Z" fill="#f4efe2" />
        ) : (
          <circle
            cx={k === 1 ? -10 : -12}
            cy={k === 1 ? -14 : 10}
            r="5"
            fill="#1b1a19"
            stroke="#f4efe2"
            strokeWidth="1.6"
          />
        ))}
      {eye(k === 1 ? 28 : 30, -4, 3.2)}
    </g>
  );
};

const grouper: DrawFn = ({ c, a, d }) => {
  const body =
    'M-34 -2 Q -24 -26 10 -26 Q 38 -22 47 -6 L 40 0 L 47 6 Q 36 20 8 22 Q -24 22 -34 -2 Z';
  const spots = dots(
    [
      [-20, -8],
      [-8, -16],
      [6, -18],
      [20, -14],
      [-14, 6],
      [0, 0],
      [14, -4],
      [26, 4],
      [-2, 14],
      [12, 12],
      [-26, 2],
      [30, -10],
    ],
    2.2,
  );
  return (
    <g>
      <path d="M-32 -2 Q -50 -22 -48 -2 Q -50 18 -32 2 Z" fill={c} />
      <path d="M-24 -20 Q -6 -36 26 -24 Z M-10 20 Q 4 30 14 20 Z" fill={c} />
      <path d="M-24 -20 Q -6 -36 26 -24 Z" fill="#000" opacity="0.15" />
      <path d={body} fill={c} />
      <path d={spots} fill={a} opacity="0.75" />
      {d === 1 && (
        <path
          d="M-18 -22 Q -14 0 -18 20 L -26 14 Q -22 0 -26 -16 Z M4 -26 Q 8 0 4 22 L -4 22 Q 0 0 -4 -26 Z"
          fill="#000"
          opacity="0.18"
        />
      )}
      {shade(body)}
      <path
        d="M24 -2 Q 30 10 22 16"
        stroke="#000"
        strokeOpacity="0.25"
        strokeWidth="1.4"
        fill="none"
      />
      <path d="M38 2 L 46 3" stroke="#000" strokeOpacity="0.4" strokeWidth="1.2" />
      {eye(34, -9, 2.8)}
    </g>
  );
};

const parrotfish: DrawFn = ({ c, a, d, v }) => {
  const body = 'M-34 0 Q -26 -20 6 -21 Q 34 -18 44 -2 Q 40 3 44 6 Q 34 19 6 20 Q -26 20 -34 0 Z';
  return (
    <g>
      <path
        d={v === 1 ? 'M-32 0 L -48 -16 Q -44 0 -48 16 Z' : 'M-32 0 L -50 -20 L -44 0 L -50 20 Z'}
        fill={c}
      />
      <path d="M-26 -14 Q 0 -30 30 -16 Z M-20 14 Q 0 26 20 18 Z" fill={c} />
      <path
        d={
          v === 1
            ? 'M-32 0 L -48 -16 M-32 0 L -48 16 M-26 -14 Q 0 -30 30 -16'
            : 'M-32 0 L -50 -20 M-32 0 L -50 20 M-26 -14 Q 0 -30 30 -16'
        }
        stroke={a}
        strokeWidth="2"
        fill="none"
      />
      <path d={body} fill={c} />
      <path
        d="M-24 -10 L 20 -12 M-28 0 L 24 0 M-24 10 L 20 10 M-16 -16 V 16 M-4 -20 V 20 M8 -20 V 20 M20 -16 V 16"
        stroke="#000"
        strokeOpacity="0.1"
        strokeWidth="0.8"
      />
      {shade(body)}
      <path d="M40 -4 Q 46 -2 46 2 Q 44 6 40 5 Z" fill="#e2dccb" />
      {d === 1 && (
        <path d="M40 0 Q 34 -2 28 -8 M40 4 Q 32 6 26 2" stroke={a} strokeWidth="2" fill="none" />
      )}
      {eye(30, -6, 2.8)}
    </g>
  );
};

/** Position of each fish in a shoal: x, y, size. */
const SHOAL: ReadonlyArray<readonly [number, number, number]> = [
  [-38, -6, 0.8],
  [-28, -16, 0.9],
  [-26, 4, 1],
  [-16, -24, 0.8],
  [-14, -8, 1.1],
  [-12, 12, 0.9],
  [-2, -18, 1],
  [0, 0, 1.2],
  [2, 18, 0.8],
  [12, -28, 0.7],
  [12, -10, 1],
  [14, 8, 1.1],
  [24, -18, 0.9],
  [26, 0, 1],
  [26, 16, 0.7],
  [36, -8, 0.9],
  [-36, 16, 0.7],
  [38, 10, 0.8],
];
const SHOAL_EXTRA: ReadonlyArray<readonly [number, number, number]> = [
  [-44, -22, 0.7],
  [40, -28, 0.8],
  [-6, 30, 0.8],
  [44, 24, 0.7],
];
const fishShape = ([x, y, s]: readonly [number, number, number]) =>
  `M${x - 6 * s} ${y} q ${6 * s} ${-3.4 * s} ${12 * s} 0 q ${-6 * s} ${3.4 * s} ${-12 * s} 0 Z m ${1 * s} 0 l ${-4 * s} ${-3 * s} v ${6 * s} Z`;

const shoal: DrawFn = ({ c, a, d, v }) => {
  const pts = v === 1 ? SHOAL.map(([x, y, s]) => [x, y * 0.55 + x * 0.18, s] as const) : SHOAL;
  const all = d === 1 ? [...pts, ...SHOAL_EXTRA] : pts;
  return (
    <g>
      <path d={all.map(fishShape).join(' ')} fill={c} />
      <path
        d={all.map(([x, y, s]) => `M${x - 4 * s} ${y - 0.4 * s} h ${9 * s}`).join(' ')}
        stroke={a}
        strokeWidth="0.9"
        opacity="0.5"
      />
    </g>
  );
};

const turtle: DrawFn = ({ c, a, d, v }) => {
  const shell = 'M-30 -4 Q -26 -28 6 -28 Q 34 -24 36 -4 Q 30 14 2 16 Q -26 14 -30 -4 Z';
  return (
    <g>
      <path
        d="M12 -22 Q 26 -44 2 -48 Q 8 -32 -2 -24 Z M-24 -14 Q -40 -26 -44 -18 Q -34 -12 -26 -8 Z"
        fill={a}
      />
      <path
        d="M12 -22 Q 26 -44 2 -48 Q 8 -32 -2 -24 Z M-24 -14 Q -40 -26 -44 -18 Q -34 -12 -26 -8 Z"
        fill="#000"
        opacity="0.25"
      />
      <path
        d={
          v === 1 ? 'M32 -10 Q 44 -16 50 -6 Q 46 2 34 2 Z' : 'M32 -10 Q 46 -14 48 -4 Q 46 4 34 2 Z'
        }
        fill={a}
      />
      <path d="M-28 6 Q -42 14 -46 10 Q -40 4 -30 0 Z" fill={a} />
      <path d={shell} fill={c} />
      <path
        d={
          v === 1
            ? 'M-20 -18 L -8 -10 L 8 -12 L 22 -18 M-8 -10 L -10 6 M8 -12 L 10 6 M-24 -2 L -10 6 L 10 6 L 30 -2 M-14 -26 L -8 -10 M8 -28 L 8 -12'
            : 'M-18 -16 Q -4 -22 10 -18 Q 22 -14 26 -6 M-24 -2 Q -6 -6 12 -4 Q 24 -2 32 -2 M-8 -24 L -6 6 M10 -24 L 10 8'
        }
        stroke="#000"
        strokeOpacity="0.28"
        strokeWidth="1.4"
        fill="none"
      />
      {shade(shell)}
      <path d={shell} fill={url(DEFS.sphere)} opacity="0.6" />
      <path d="M-30 -4 Q 0 22 36 -4 Q 30 14 2 16 Q -26 14 -30 -4 Z" fill="#e6d8b4" opacity="0.45" />
      <path d="M14 8 Q 34 30 12 44 Q 14 26 0 14 Z" fill={a} />
      <path d="M14 8 Q 34 30 12 44 Q 14 26 0 14 Z" fill={url(DEFS.side)} />
      {eye(42, -8, 1.6)}
      {d === 1 && (
        <path
          d={dots(
            [
              [-14, -20],
              [-10, -22],
              [-16, -16],
              [-11, -17],
              [-7, -19],
            ],
            1.6,
          )}
          fill="#e8e2d2"
        />
      )}
    </g>
  );
};

const ray: DrawFn = ({ c, a, d, v }) => {
  const body =
    v === 1
      ? 'M38 0 Q 34 -30 0 -34 Q -28 -30 -30 0 Q -28 30 0 34 Q 34 30 38 0 Z'
      : 'M42 0 Q 36 -8 22 -10 Q 4 -22 -12 -44 Q -10 -14 -26 0 Q -10 14 -12 44 Q 4 22 22 10 Q 36 8 42 0 Z';
  return (
    <g>
      <path
        d={v === 1 ? 'M-28 0 Q -40 2 -50 8' : 'M-24 0 Q -38 2 -50 -4'}
        stroke={c}
        strokeWidth="2"
        fill="none"
      />
      <path d={body} fill={c} />
      {shade(body, 'side')}
      <path d={body} fill={url(DEFS.sphere)} opacity="0.5" />
      {v === 0 ? (
        <path
          d={dots(
            [
              [-4, -30],
              [2, -20],
              [10, -12],
              [-6, -14],
              [-14, -4],
              [-4, 0],
              [8, 0],
              [-14, 6],
              [-6, 16],
              [2, 22],
              [10, 12],
              [-4, 30],
              [20, -4],
              [20, 4],
            ],
            1.8,
          )}
          fill={a}
        />
      ) : (
        <path
          d="M-10 -10 Q 4 -16 16 -8 M-10 10 Q 4 16 16 8"
          stroke={a}
          strokeWidth="1.4"
          strokeOpacity="0.6"
          fill="none"
        />
      )}
      {eye(v === 1 ? 24 : 32, -4, 1.4)}
      {eye(v === 1 ? 24 : 32, 4, 1.4)}
      {d === 1 && (
        <path
          d="M0 36 q 10 -4 22 0 q -10 4 -22 0 Z m 2 0 l -6 -3 v 6 Z"
          fill="#2c3036"
          transform={v === 1 ? undefined : 'translate(6 -6)'}
        />
      )}
    </g>
  );
};

const jellyfish: DrawFn = ({ c, a, d, v }) => {
  const bell = 'M-28 -12 Q -28 -46 0 -46 Q 28 -46 28 -12 Q 14 -16 0 -12 Q -14 -16 -28 -12 Z';
  return (
    <g>
      <g fill="none" stroke={c} strokeLinecap="round" opacity="0.55">
        <path
          d={
            d === 1
              ? 'M-22 -12 Q -30 14 -18 30 Q -8 46 -16 54 M22 -12 Q 30 14 18 30 Q 8 46 16 54'
              : 'M-22 -12 Q -28 6 -20 20 M22 -12 Q 28 6 20 20'
          }
          strokeWidth="1"
        />
        <path
          d="M-12 -12 Q -16 10 -8 24 Q -2 36 -8 48 M12 -12 Q 16 10 8 24 Q 2 36 8 48"
          strokeWidth="1"
        />
      </g>
      <path
        d="M-8 -12 Q -12 10 -4 26 Q 0 38 -6 44 Q 6 34 4 22 Q 0 8 6 -12 Z"
        fill={c}
        opacity="0.7"
      />
      <path
        d="M4 -12 Q 10 6 6 20 Q 4 32 12 40 Q 14 26 12 16 Q 12 2 10 -12 Z"
        fill={c}
        opacity="0.6"
      />
      <path d={bell} fill={c} opacity="0.78" />
      {v === 1 ? (
        <path
          d="M0 -46 L -20 -14 M0 -46 L -8 -12 M0 -46 L 8 -12 M0 -46 L 20 -14"
          stroke={a}
          strokeWidth="2.6"
          opacity="0.6"
        />
      ) : (
        <path
          d={dots(
            [
              [-10, -26],
              [0, -30],
              [10, -26],
            ],
            4.4,
          )}
          fill="none"
          stroke={a}
          strokeWidth="2"
          opacity="0.7"
        />
      )}
      <path d={bell} fill={url(DEFS.sphere)} />
      <path
        d="M-20 -36 Q -10 -44 4 -42"
        stroke="#fff"
        strokeOpacity="0.55"
        strokeWidth="2"
        fill="none"
      />
    </g>
  );
};

const seahorse: DrawFn = ({ c, a, d }) => {
  const body =
    'M0 -44 Q 8 -50 14 -42 L 28 -40 L 28 -34 L 14 -34 Q 16 -24 10 -18 Q 22 -6 18 10 Q 14 24 2 26 Q -6 28 -6 34 Q -6 42 2 42 Q 8 42 8 36 Q 7 33 3 34 L 2 31 Q 12 30 12 38 Q 12 48 0 48 Q -12 46 -12 34 Q -12 22 -2 16 Q 4 8 0 -2 Q -8 -8 -6 -20 Q -8 -32 -4 -40 Z';
  return (
    <g>
      {d === 1 && <path d="M-4 50 Q -8 10 -2 -30" stroke="#6a7a3a" strokeWidth="2.6" fill="none" />}
      <path d="M-2 -10 Q -14 -6 -10 6 Q -4 2 0 -4 Z" fill={a} opacity="0.8" />
      <path d={body} fill={c} />
      {shade(body, 'side')}
      <path
        d="M-2 -16 Q 6 -10 8 -2 M-4 -6 Q 6 0 10 8 M-4 4 Q 4 10 6 18 M0 -26 Q 6 -22 8 -16"
        stroke="#000"
        strokeOpacity="0.2"
        strokeWidth="1"
        fill="none"
      />
      <path
        d="M0 -44 L 2 -50 L 5 -45 L 7 -50 L 9 -44"
        fill={c}
        stroke="#000"
        strokeOpacity="0.2"
        strokeWidth="0.8"
      />
      {eye(10, -38, 1.6)}
    </g>
  );
};

const diver: DrawFn = ({ c, a, d, v }) => {
  const skin = SKIN_TONES[v % SKIN_TONES.length]!;
  const torso = 'M-6 -15 Q 12 -19 28 -13 Q 37 -7 35 4 Q 22 13 -4 10 Q -13 -2 -6 -15 Z';
  const tank =
    'M-6 -28 H 22 Q 28 -28 28 -22 Q 28 -16 22 -16 H -6 Q -12 -16 -12 -22 Q -12 -28 -6 -28 Z';
  return (
    <g>
      <path d="M-30 -14 L -50 -24 Q -52 -18 -50 -13 L -30 -6 Z" fill={a} />
      <path d="M-30 -14 L -50 -24 Q -52 -18 -50 -13 L -30 -6 Z" fill="#000" opacity="0.3" />
      <path d="M-2 -13 Q -16 -16 -31 -15 L -30 -5 Q -16 -5 -2 -2 Z" fill={c} />
      <path d="M-2 -13 Q -16 -16 -31 -15 L -30 -5 Q -16 -5 -2 -2 Z" fill="#000" opacity="0.25" />
      <path d="M22 -8 L 38 -18" stroke={c} strokeWidth="6.4" strokeLinecap="round" />
      <path
        d="M22 -8 L 38 -18"
        stroke="#000"
        strokeOpacity="0.25"
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      <path d={tank} fill="#b9bdb8" />
      <path d={tank} fill={url(DEFS.shade)} />
      <path d="M-2 -5 Q -16 -3 -31 4 L -28 13 Q -14 10 0 9 Z" fill={c} />
      <path d="M-30 3 L -50 8 Q -51 14 -48 19 L -28 12 Z" fill={a} />
      <path d={torso} fill={c} />
      {shade(torso)}
      <path d="M4 -16 V 8 M19 -15 V 9" stroke={a} strokeWidth="2.4" opacity="0.8" />
      <circle cx="36" cy="-7" r="8" fill={c} />
      <ellipse cx="41" cy="-5" rx="4.6" ry="5.8" fill={skin} />
      <path d="M35 -12 H 46 V -4 H 35 Z" fill="#2c3a44" />
      <path d="M35 -12 H 46 V -4 H 35 Z" fill={url(DEFS.sheen)} />
      <path d="M27 -20 Q 36 -20 42 1" stroke="#2a2a2a" strokeWidth="1.6" fill="none" />
      <path d="M22 3 L 41 11" stroke={c} strokeWidth="6.4" strokeLinecap="round" />
      <circle cx="44" cy="12" r="3.2" fill={skin} />
      {d === 1 && (
        <g>
          <path d="M43 8 H 50 V 16 H 43 Z" fill="#2a2a2a" />
          <path d="M50 8 L 50 16" stroke="#f2ead0" strokeWidth="1.6" />
        </g>
      )}
      <path
        d={dots(
          [
            [44, -18],
            [46, -26],
            [43, -34],
            [47, -42],
          ],
          1.6,
        )}
        fill="none"
        stroke="#e8f4f6"
        strokeWidth="0.9"
        opacity="0.8"
      />
    </g>
  );
};

/* ------------------------------------------------------------------ seabed */

const octopus: DrawFn = ({ c, a, d }) => {
  const mantle = 'M-16 14 Q -30 -16 -12 -34 Q 4 -46 18 -32 Q 30 -16 12 14 Z';
  return (
    <g>
      {shadow(50, 0, 47, 5)}
      <g fill="none" stroke={c} strokeLinecap="round">
        <path d="M-10 12 Q -30 24 -40 38 Q -46 46 -38 46" strokeWidth="5" />
        <path d="M-4 14 Q -14 34 -26 44 Q -32 48 -30 42" strokeWidth="5" />
        <path d="M6 14 Q 14 34 4 44 Q 0 48 4 48" strokeWidth="5" />
        <path d="M12 12 Q 30 24 40 40 Q 44 48 48 42" strokeWidth="5" />
        <path
          d={d === 1 ? 'M14 8 Q 36 2 40 -16 Q 42 -26 34 -24' : 'M14 10 Q 34 12 44 28 Q 48 36 44 34'}
          strokeWidth="4.4"
        />
        <path d="M-12 8 Q -32 6 -42 18 Q -48 26 -42 26" strokeWidth="4.4" />
      </g>
      <path
        d="M-38 44 l 2 -3 M-24 42 l 2 -3 M40 40 l 2 -3 M4 44 l 2 -2"
        stroke={a}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d={mantle} fill={c} />
      {shade(mantle, 'side')}
      <path d={mantle} fill={url(DEFS.grain)} />
      <ellipse cx="-8" cy="2" rx="3.6" ry="3" fill={c} />
      <ellipse cx="8" cy="2" rx="3.6" ry="3" fill={c} />
      <path d="M-10 2 h 4 M6 2 h 4" stroke="#1b1a19" strokeWidth="1.4" />
    </g>
  );
};

const starfish: DrawFn = ({ c, a, d, v }) => {
  const r1 = v === 1 ? 46 : 42;
  const r0 = v === 1 ? 7 : 15;
  const pts = Array.from({ length: 10 }, (_, i) => {
    const t = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 1 ? r0 : d === 1 && i === 2 ? r0 + 4 : r1;
    return `${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r).toFixed(1)}`;
  });
  const star = `M${pts.join(' L ')} Z`;
  const tubercles = dots(
    Array.from({ length: 5 }, (_, i) => {
      const t = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      return [Math.cos(t) * r1 * 0.5, Math.sin(t) * r1 * 0.5] as const;
    })
      .filter((_, i) => d === 0 || i !== 1)
      .concat([[0, 0]]),
    v === 1 ? 1.6 : 3,
  );
  return (
    <g>
      {shadow(46, 0, 46, 6)}
      <g transform="translate(0 32) scale(1 0.42)">
        <path d={star} fill={c} strokeLinejoin="round" stroke={c} strokeWidth={v === 1 ? 6 : 8} />
        {shade(star, 'side')}
        <path d={tubercles} fill={a} />
      </g>
      {d === 1 && (
        <path
          d={
            v === 1
              ? 'M4 28 Q 24 24 30 4 Q 33 -2 36 2 Q 34 22 10 33 Z'
              : 'M4 26 Q 22 22 28 6 Q 32 -2 37 4 Q 34 20 12 33 Z'
          }
          fill={c}
        />
      )}
    </g>
  );
};

const seaUrchin: DrawFn = ({ c, a, d, v }) => {
  const n = v === 1 ? 14 : 26;
  const len = v === 1 ? 24 : 44;
  const spines = Array.from({ length: n }, (_, i) => {
    const t = Math.PI + (i / (n - 1)) * Math.PI;
    const l = len * (0.75 + ((i * 7) % 5) * 0.07);
    return `M${(Math.cos(t) * 14).toFixed(1)} ${(30 + Math.sin(t) * 12).toFixed(1)} L ${(Math.cos(t) * (14 + l)).toFixed(1)} ${(30 + Math.sin(t) * (12 + l)).toFixed(1)}`;
  }).join(' ');
  const tips = Array.from({ length: n }, (_, i) => {
    const t = Math.PI + (i / (n - 1)) * Math.PI;
    const l = len * (0.75 + ((i * 7) % 5) * 0.07);
    return `M${(Math.cos(t) * (8 + l)).toFixed(1)} ${(30 + Math.sin(t) * (6 + l)).toFixed(1)} L ${(Math.cos(t) * (14 + l)).toFixed(1)} ${(30 + Math.sin(t) * (12 + l)).toFixed(1)}`;
  }).join(' ');
  return (
    <g>
      {shadow(36, 0, 47, 5)}
      <path d={spines} stroke={c} strokeWidth={v === 1 ? 4.4 : 1.6} strokeLinecap="round" />
      {d === 1 && (
        <path d={tips} stroke={a} strokeWidth={v === 1 ? 4.6 : 1.8} strokeLinecap="round" />
      )}
      <path d="M-20 46 Q -22 22 0 18 Q 22 22 20 46 Z" fill={c} />
      <path d="M-20 46 Q -22 22 0 18 Q 22 22 20 46 Z" fill={url(DEFS.sphere)} />
    </g>
  );
};

const crab: DrawFn = ({ c, a, d }) => {
  const shell = 'M-24 24 Q -26 4 0 2 Q 26 4 24 24 Q 12 32 0 32 Q -12 32 -24 24 Z';
  return (
    <g>
      {shadow(46, 0, 46, 4)}
      <g stroke={c} strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M-20 24 L -34 30 L -40 46 M-18 28 L -28 36 L -30 48 M-14 30 L -20 40 L -20 48 M20 24 L 34 30 L 40 46 M18 28 L 28 36 L 30 48 M14 30 L 20 40 L 20 48" />
        <path
          d={
            d === 1
              ? 'M-20 14 L -32 4 L -32 -12 M20 14 L 32 4 L 38 -4'
              : 'M-20 14 L -32 6 L -38 -2 M20 14 L 32 4 L 38 -4'
          }
          strokeWidth="4"
        />
      </g>
      <path
        d={
          d === 1
            ? 'M-38 -12 Q -40 -26 -30 -28 Q -24 -26 -26 -18 L -32 -20 Z'
            : 'M-46 -2 Q -48 -14 -38 -14 Q -30 -12 -32 -4 L -38 -6 Z'
        }
        fill={c}
      />
      <path d="M38 -6 Q 42 -18 50 -14 Q 52 -6 46 -2 L 42 -8 Z" fill={c} />
      <path
        d={d === 1 ? 'M-30 -28 L -26 -18 M-38 -12 l 2 -4' : 'M-38 -14 L -32 -4 M-46 -2 l 2 -4'}
        stroke={a}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d={shell} fill={c} />
      {shade(shell)}
      <path d={shell} fill={url(DEFS.sphere)} opacity="0.6" />
      <path d="M-6 2 V -6 M6 2 V -6" stroke={c} strokeWidth="2" />
      <circle cx="-6" cy="-7" r="2.2" fill="#1b1a19" />
      <circle cx="6" cy="-7" r="2.2" fill="#1b1a19" />
    </g>
  );
};

const brainCoral: DrawFn = ({ c, a, d, v }) => {
  const dome =
    v === 1
      ? 'M-46 48 Q -50 0 -28 -14 Q 0 -30 28 -14 Q 50 0 46 48 Z'
      : 'M-48 48 Q -48 2 -20 -12 Q 0 -20 20 -12 Q 48 2 48 48 Z';
  return (
    <g>
      {shadow(50, 0, 47, 4)}
      <path d={dome} fill={c} />
      {v === 1 ? (
        <path
          d={dots(
            [
              [-30, 10],
              [-18, 0],
              [-4, -8],
              [10, -6],
              [24, 2],
              [34, 16],
              [-36, 28],
              [-22, 20],
              [-8, 12],
              [6, 10],
              [20, 18],
              [32, 32],
              [-26, 38],
              [-12, 30],
              [2, 28],
              [16, 34],
            ],
            3.4,
          )}
          fill={a}
          opacity="0.6"
        />
      ) : (
        <path
          d="M-40 36 Q -36 20 -24 22 Q -16 12 -24 4 Q -14 -6 -4 2 Q 4 -10 16 -4 Q 26 4 20 14 Q 32 18 38 32 M-32 44 Q -26 30 -12 34 Q -4 22 6 28 Q 14 20 26 28 Q 34 34 32 44 M-34 14 Q -26 8 -30 0 M-10 18 Q -2 10 6 16 Q 12 8 10 0 M30 8 Q 36 14 42 12"
          stroke={a}
          strokeWidth="2.4"
          strokeOpacity="0.55"
          fill="none"
        />
      )}
      {shade(dome, 'side')}
      <path d={dome} fill={url(DEFS.sphere)} opacity="0.5" />
      {d === 1 && (
        <path d="M8 -12 Q 24 -10 30 2 Q 22 8 12 4 Q 4 -2 8 -12 Z" fill="#efe9da" opacity="0.9" />
      )}
    </g>
  );
};

const branchingCoral: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    // Tiered plate coral: three overlapping shelves.
    const tier = (cx: number, cy: number, rx: number) =>
      `M${cx - rx} ${cy} Q ${cx - rx + 4} ${cy - 7} ${cx - rx / 2} ${cy - 8} Q ${cx} ${cy - 12} ${cx + rx / 2} ${cy - 8} Q ${cx + rx - 4} ${cy - 7} ${cx + rx} ${cy} Q ${cx + rx / 2} ${cy + 5} ${cx} ${cy + 5} Q ${cx - rx / 2} ${cy + 5} ${cx - rx} ${cy} Z`;
    const rim = (cx: number, cy: number, rx: number) =>
      `M${cx - rx} ${cy} Q ${cx - rx / 2} ${cy + 5} ${cx} ${cy + 5} Q ${cx + rx / 2} ${cy + 5} ${cx + rx} ${cy} L ${cx + rx - 2} ${cy + 5} Q ${cx} ${cy + 11} ${cx - rx + 2} ${cy + 5} Z`;
    const tiers = [tier(0, 34, 46), tier(-10, 14, 34), tier(8, -6, 26)];
    const rims = [rim(0, 34, 46), rim(-10, 14, 34), rim(8, -6, 26)].join(' ');
    return (
      <g>
        {shadow(48, 0, 47, 4)}
        <path d="M-4 48 V 34 M-10 34 V 14 M6 14 V -6" stroke={c} strokeWidth="6" />
        <path
          d="M-4 48 V 34 M-10 34 V 14 M6 14 V -6"
          stroke="#000"
          strokeOpacity="0.35"
          strokeWidth="6"
        />
        {tiers.map((t, i) => (
          <g key={i}>
            <path d={t} fill={c} />
            <path d={t} fill={url(DEFS.grain)} />
          </g>
        ))}
        <path d={rims} fill={c} />
        <path d={rims} fill="#000" opacity="0.3" />
        <path
          d={dots(
            [
              [-40, 33],
              [40, 33],
              [-42, 13],
              [22, 12],
              [-16, -6],
              [32, -5],
            ],
            2,
          )}
          fill={a}
        />
        {d === 1 && (
          <path
            d="M-20 26 q 6 -3 12 0 q -6 3 -12 0 Z m 1 0 l -4 -3 v 6 Z M18 4 q 6 -3 12 0 q -6 3 -12 0 Z m 1 0 l -4 -3 v 6 Z"
            fill="#5a9ac0"
          />
        )}
      </g>
    );
  }
  const br =
    'M0 48 L -2 20 L -18 2 L -30 -26 M-18 2 L -36 -6 L -44 -20 M-2 20 L 8 -2 L 4 -36 M8 -2 L 24 -18 L 30 -40 M24 -18 L 42 -22 M4 48 L 20 22 L 38 6 L 46 -8 M20 22 L 30 24 L 44 22 M-4 40 L -24 30 L -42 24';
  return (
    <g>
      {shadow(46, 0, 47, 4)}
      <path
        d={br}
        stroke={c}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d={br}
        stroke="#000"
        strokeOpacity="0.18"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        transform="translate(1.6 1.6)"
      />
      <path
        d={br}
        stroke={c}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d={dots(
          [
            [-30, -26],
            [-44, -20],
            [4, -36],
            [30, -40],
            [42, -22],
            [46, -8],
            [44, 22],
            [-42, 24],
          ],
          3.4,
        )}
        fill={a}
      />
      {d === 1 && (
        <path
          d="M-10 -6 q 6 -3 12 0 q -6 3 -12 0 Z m 1 0 l -4 -3 v 6 Z M10 10 q 6 -3 12 0 q -6 3 -12 0 Z m 1 0 l -4 -3 v 6 Z"
          fill="#5a9ac0"
        />
      )}
    </g>
  );
};

const seaFan: DrawFn = ({ c, a, d, v }) => {
  const fan =
    v === 1
      ? 'M-2 48 Q -30 30 -46 8 Q -50 -14 -38 -22 Q -36 -34 -20 -34 Q -10 -44 4 -38 Q 18 -46 30 -36 Q 46 -30 44 -12 Q 48 8 30 24 Q 14 38 2 48 Z'
      : 'M-2 48 Q -36 30 -48 0 Q -48 -22 -34 -30 Q -24 -44 -6 -42 Q 10 -48 24 -40 Q 42 -34 46 -16 Q 50 6 34 24 Q 18 38 2 48 Z';
  return (
    <g>
      {shadow(14, 0, 48, 3)}
      <path d={fan} fill={c} opacity="0.55" />
      <path
        d="M0 48 L -10 10 L -30 -18 M-10 10 L -20 -36 M0 48 L 6 4 L 2 -40 M6 4 L 26 -26 M6 4 L 36 -6 M-10 10 L -38 0 M2 -14 L -8 -30 M18 -12 L 34 -30"
        stroke={c}
        strokeWidth="2.4"
        fill="none"
      />
      <path
        d="M-40 -10 Q -10 -18 40 -12 M-38 6 Q 0 -2 38 4 M-30 20 Q 0 14 30 20 M-34 -24 Q 0 -34 34 -26 M-16 34 Q 0 30 16 34"
        stroke={c}
        strokeWidth="1.1"
        fill="none"
      />
      <path d={fan} fill={url(DEFS.side)} />
      <path d="M0 48 L -2 30" stroke={a} strokeWidth="3" />
      {d === 1 && (
        <path
          d="M18 -44 l 4 -8 M18 -44 l 8 -4 M18 -44 l 8 2 M18 -44 l 2 8 M18 -44 l -6 4 M18 -44 l -6 -4"
          stroke={a}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </g>
  );
};

const anemone: DrawFn = ({ c, a, d, v }) => {
  const n = v === 1 ? 30 : 22;
  const base = v === 1 ? 36 : 10;
  const column =
    v === 1
      ? 'M-30 48 Q -32 40 -28 36 H 28 Q 32 40 30 48 Z'
      : 'M-26 48 Q -30 26 -26 10 H 26 Q 30 26 26 48 Z';
  const tent = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const x0 = (v === 1 ? -30 : -26) + t * (v === 1 ? 60 : 52);
    const ang = (t - 0.5) * (v === 1 ? 2.6 : 1.8);
    const l = v === 1 ? 18 : 34 - Math.abs(t - 0.5) * 16;
    const x1 = x0 + Math.sin(ang) * l;
    const y1 = base - Math.cos(ang) * l;
    return `M${x0.toFixed(1)} ${base} Q ${(x0 + (x1 - x0) * 0.3 + 4).toFixed(1)} ${((base + y1) / 2).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }).join(' ');
  return (
    <g>
      {shadow(40, 0, 47, 4)}
      <path d={column} fill={a} />
      <path d={column} fill={url(DEFS.side)} />
      <path d={tent} stroke={c} strokeWidth={v === 1 ? 4 : 4.6} strokeLinecap="round" fill="none" />
      <path
        d={tent}
        stroke="#fff"
        strokeOpacity="0.18"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
        transform="translate(-0.8 -0.8)"
      />
      {d === 1 && (
        <g>
          <g transform={v === 1 ? 'translate(0 20)' : undefined}>
            <path d="M-6 -10 Q 2 -18 14 -16 Q 22 -12 16 -6 Q 6 -2 -6 -10 Z" fill="#d8692a" />
            <path d="M4 -16 Q 7 -11 4 -6 M12 -16 Q 14 -11 12 -7" stroke="#f4f1ea" strokeWidth="2" />
            <path d="M-6 -10 l -6 -4 v 8 Z" fill="#d8692a" />
          </g>
        </g>
      )}
    </g>
  );
};

const kelp: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    const blades =
      'M-10 48 Q -18 10 -30 -30 Q -16 6 -6 48 Z M-4 48 Q -8 0 -6 -48 Q 0 0 2 48 Z M4 48 Q 14 0 26 -36 Q 18 6 8 48 Z M8 48 Q 24 16 40 2 Q 22 22 12 48 Z M-14 48 Q -30 22 -44 12 Q -26 26 -18 48 Z';
    return (
      <g>
        {shadow(30, 0, 48, 3)}
        <path d={blades} fill={c} />
        <path d={blades} fill={url(DEFS.side)} />
        {d === 1 && <path d="M14 48 Q 26 6 18 -42 Q 32 6 18 48 Z" fill={c} />}
        <path d="M-6 -48 V 0 M-30 -30 L -20 0" stroke={a} strokeOpacity="0.4" strokeWidth="0.9" />
      </g>
    );
  }
  const fronds =
    'M0 48 Q -4 0 2 -46 M2 -10 Q -14 -20 -24 -38 Q -10 -30 2 -16 M0 10 Q 16 -2 26 -24 Q 14 -8 2 4 M0 -30 Q 12 -40 18 -50 Q 8 -34 1 -26';
  const blades =
    'M2 -10 Q -14 -20 -24 -38 Q -26 -26 -16 -18 Q -8 -12 2 -10 Z M0 10 Q 16 -2 26 -24 Q 30 -10 20 -2 Q 10 6 0 10 Z M0 -30 Q 12 -40 18 -50 Q 22 -38 12 -32 Q 6 -28 0 -30 Z M0 30 Q -16 22 -26 6 Q -28 20 -18 26 Q -10 30 0 30 Z M2 -40 Q -8 -46 -10 -50 Q -2 -50 2 -44 Z';
  return (
    <g>
      {shadow(18, 0, 48, 3)}
      <path d={fronds} stroke={c} strokeWidth="2.2" fill="none" />
      <path d={blades} fill={c} />
      <path d={blades} fill={url(DEFS.side)} />
      {d === 1 && <path d="M0 20 Q 22 14 34 0 Q 36 14 24 20 Q 12 24 0 20 Z" fill={c} />}
      <path
        d={dots(
          [
            [2, -10],
            [0, 10],
            [0, -30],
            [0, 30],
          ],
          2,
        )}
        fill={a}
      />
    </g>
  );
};

const zigzag = (y: number, amp: number) =>
  Array.from({ length: 9 }, (_, i) => `${-44 + i * 11} ${y + (i % 2 === 0 ? amp : -amp)}`).join(
    ' L ',
  );

const giantClam: DrawFn = ({ c, a, d, v }) => {
  const top = v === 1 ? 14 : 6;
  const mantle = `M-46 ${top + 18} Q -48 ${top - 6} -30 ${top - 10} Q 0 ${top - 18} 30 ${top - 10} Q 48 ${top - 6} 46 ${top + 18} L ${zigzag(
    top + 22,
    5,
  )
    .split(' L ')
    .reverse()
    .join(' L ')} Z`;
  const shell = `M${zigzag(top + 22, 5)} Q 46 48 0 50 Q -46 48 -44 ${top + 27} Z`;
  return (
    <g>
      {shadow(48, 0, 48, 4)}
      <path d={mantle} fill={c} />
      <path d={mantle} fill={url(DEFS.sphere)} />
      <path
        d={dots(
          [
            [-30, top + 4],
            [-16, top - 2],
            [0, top - 4],
            [16, top - 2],
            [30, top + 4],
            [-22, top + 12],
            [22, top + 12],
            [-8, top + 8],
            [8, top + 8],
          ],
          1.8,
        )}
        fill={a}
        opacity="0.7"
      />
      <path
        d={`M-40 ${top + 14} Q 0 ${top + 2} 40 ${top + 14}`}
        fill="none"
        stroke="#fff"
        strokeOpacity="0.25"
        strokeWidth="1.4"
      />
      {d === 1 && <ellipse cx="0" cy={top + 6} rx="7" ry="3" fill="#1e2a30" opacity="0.8" />}
      <path d={shell} fill="#cfc4ae" />
      {shade(shell)}
      <path
        d={`M-22 ${top + 24} L -26 48 M0 ${top + 22} V 50 M22 ${top + 24} L 26 48 M-33 ${top + 30} L -38 46 M33 ${top + 30} L 38 46`}
        stroke="#000"
        strokeOpacity="0.14"
        strokeWidth="1.6"
      />
    </g>
  );
};

const anchor: DrawFn = ({ c, a, d }) => {
  return (
    <g>
      {shadow(46, 0, 47, 4)}
      {d === 1 && (
        <path
          d="M-30 -40 Q -44 -10 -38 20 Q -34 40 -48 48"
          stroke="#4a4844"
          strokeWidth="3"
          strokeDasharray="4 2"
          fill="none"
        />
      )}
      <g transform="rotate(-28 0 20)">
        <path d="M-3 -40 H 3 V 34 H -3 Z" fill={c} />
        <path d="M-22 -34 H 22 V -28 H -22 Z" fill={c} />
        <path d="M-30 20 Q -28 40 0 40 Q 28 40 30 20" stroke={c} strokeWidth="6" fill="none" />
        <path d="M-34 14 L -24 22 L -34 28 Z M34 14 L 24 22 L 34 28 Z" fill={c} />
        <circle cx="0" cy="-44" r="6" fill="none" stroke={c} strokeWidth="3" />
        <path d="M-3 -40 H 3 V 34 H -3 Z M-22 -34 H 22 V -28 H -22 Z" fill={url(DEFS.side)} />
        <path
          d={dots(
            [
              [0, -10],
              [2, 10],
              [-16, -31],
              [12, -31],
              [-20, 34],
              [18, 36],
            ],
            3,
          )}
          fill={a}
          opacity="0.85"
        />
      </g>
    </g>
  );
};

const amphora: DrawFn = ({ c, a, d, v }) => {
  const jar = 'M-8 -40 H 8 V -30 Q 24 -22 24 4 Q 22 30 0 48 Q -22 30 -24 4 Q -24 -22 -8 -30 Z';
  return (
    <g>
      {shadow(v === 1 ? 46 : 22, 0, 47, 4)}
      <g transform={v === 1 ? 'translate(0 26) rotate(-74) scale(0.9)' : undefined}>
        <path
          d="M-8 -36 Q -20 -36 -18 -20 M8 -36 Q 20 -36 18 -20"
          stroke={c}
          strokeWidth="4"
          fill="none"
        />
        <path d={jar} fill={c} />
        {shade(jar, 'side')}
        <path d={jar} fill={url(DEFS.sphere)} opacity="0.6" />
        <path d="M-9 -42 H 9 V -38 H -9 Z" fill={c} />
        <path d="M-6 -42 H 6 V -40 H -6 Z" fill="#2a2420" />
        <path
          d={
            d === 1
              ? 'M-24 6 Q -14 -4 -2 4 Q 10 -6 22 4 Q 20 22 0 20 Q -20 22 -24 6 Z'
              : 'M-22 14 Q -12 6 -4 14 Q -6 24 -16 24 Z'
          }
          fill={a}
          opacity="0.8"
        />
      </g>
    </g>
  );
};

export const underwaterArt: ThemeArt = {
  backdrop,
  draw: {
    clownfish,
    'reef-fish': reefFish,
    grouper,
    parrotfish,
    shoal,
    turtle,
    ray,
    jellyfish,
    seahorse,
    diver,
    octopus,
    starfish,
    'sea-urchin': seaUrchin,
    crab,
    'brain-coral': brainCoral,
    'branching-coral': branchingCoral,
    'sea-fan': seaFan,
    anemone,
    kelp,
    'giant-clam': giantClam,
    anchor,
    amphora,
  },
};
