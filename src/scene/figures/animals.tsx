import type { ReactNode } from 'react';
import { DEFS, type DrawFn } from '../types';
import { ell, f, limb, rell, type Pt } from './geom';

/**
 * Four-legged animals in side view facing right. Each pose is a hand-drawn silhouette (body,
 * neck and head in one outline) plus tapered legs with real joints (knee, hock, fetlock), a
 * tail and a few marking shapes, shaded with the shared overlays.
 */

interface Leg {
  pts: Pt[];
  w: number[];
}

const leg = (w: number[], ...pts: Pt[]): Leg => ({ pts, w });
const legsD = (legs: Leg[]) => legs.map((l) => limb(l.pts, l.w)).join('');
const dark = '#1a1512';

interface Beast {
  outline: string;
  near: Leg[];
  far: Leg[];
  /** Hoof or paw at the foot of each leg. */
  foot?: { col: string; rx: number; ry: number; dx?: number };
  tail?: string;
  tailCol?: string;
  ear?: string;
  earCol?: string;
  eye: Pt;
  eyeR?: number;
  nose?: string;
  noseCol?: string;
  shadow: number;
}

function beast(b: Beast, c: string, over?: ReactNode, under?: ReactNode): ReactNode {
  const far = legsD(b.far);
  const near = legsD(b.near);
  const feet = (legs: Leg[]) =>
    b.foot
      ? legs
          .map((l) => {
            const p = l.pts[l.pts.length - 1]!;
            return ell(p[0] + (b.foot!.dx ?? 0.6), 48 - b.foot!.ry, b.foot!.rx, b.foot!.ry);
          })
          .join('')
      : '';
  return (
    <g>
      <ellipse cx="0" cy="48.5" rx={b.shadow} ry="3.2" fill={`url(#${DEFS.shadow})`} />
      {under}
      <path d={far + feet(b.far)} fill={c} />
      {b.foot && b.foot.col !== c && <path d={feet(b.far)} fill={b.foot.col} />}
      <path d={far + feet(b.far)} fill="#000" opacity="0.3" />
      {b.tail && <path d={b.tail} fill={b.tailCol ?? c} />}
      <path d={near + feet(b.near)} fill={c} />
      {b.foot && b.foot.col !== c && <path d={feet(b.near)} fill={b.foot.col} />}
      <path d={near} fill={`url(#${DEFS.side})`} opacity="0.7" />
      <path d={b.outline} fill={c} />
      <path d={b.outline} fill={`url(#${DEFS.shade})`} />
      <path d={b.outline} fill={`url(#${DEFS.side})`} opacity="0.6" />
      {over}
      {b.ear && <path d={b.ear} fill={b.earCol ?? c} />}
      {b.ear && <path d={b.ear} fill="#000" opacity="0.18" />}
      <path d={ell(b.eye[0], b.eye[1], b.eyeR ?? 1.1, (b.eyeR ?? 1.1) * 0.85)} fill={dark} />
      {b.nose && <path d={b.nose} fill={b.noseCol ?? dark} />}
    </g>
  );
}

const pose = (v: number, n: number) => ((v % n) + n) % n;

/** An irregular rounded blob (coat patches): points on a wobbly circle, joined smoothly. */
function blob(cx: number, cy: number, rx: number, ry: number, wobble: readonly number[]): string {
  const n = wobble.length;
  const pts = wobble.map((w, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + Math.cos(t) * rx * w, cy + Math.sin(t) * ry * w] as const;
  });
  const mid = (i: number) => {
    const p = pts[i % n]!;
    const q = pts[(i + 1) % n]!;
    return `${f((p[0] + q[0]) / 2)} ${f((p[1] + q[1]) / 2)}`;
  };
  let d = `M${mid(0)}`;
  for (let i = 1; i <= n; i++) {
    const p = pts[i % n]!;
    d += `Q${f(p[0])} ${f(p[1])} ${mid(i)}`;
  }
  return `${d}Z`;
}
const W1 = [1, 0.7, 1.15, 0.85, 1.1, 0.6, 0.95, 1.2] as const;
const W2 = [0.8, 1.2, 0.9, 1.1, 0.65, 1, 1.2, 0.75] as const;
const W3 = [1.1, 0.9, 0.6, 1.2, 1, 0.8, 1.15, 0.7] as const;

/* ---------------------------------- horse ---------------------------------- */

const HORSE_BODY = 'M-29 -5C-20 -10 -8 -7 2 -6C8 -6 12 -10 17 -11';
const HORSE_REAR = 'C10 20 -5 20 -16 16C-22 16 -30 14 -33 6C-35 0 -33 -4 -29 -5Z';
const HORSE_UP =
  HORSE_BODY +
  'C22 -16 27 -26 31 -33C35 -34 38 -29 42 -21C44 -18 46.5 -14 45.5 -11.5C45 -10 43 -9.5 41 -10.5C39 -12 36 -15 34 -16.5C32 -18 29.5 -19.5 28 -18C26 -10 26 -3 29 4C31 10 27 16 22 17' +
  HORSE_REAR;
const HORSE_DOWN =
  HORSE_BODY +
  'C26 -10 33 2 36 17C38 26 41 36 42.5 42C43 46 39 47.5 37.5 44.5C35.5 39 33.5 34 31.5 30.5C28.5 25 27 14 28 6C30 11 27 16 22 17' +
  HORSE_REAR;

export const drawHorse: DrawFn = ({ c, a, d, v }) => {
  const p = pose(v, 3); // 0 standing, 1 walking, 2 grazing
  const fw = [10, 6, 4.6, 5];
  const hw = [15, 10, 6, 4.6, 5];
  const walk = p === 1;
  const near = walk
    ? [
        leg(fw, [22, 6], [26, 30], [30, 41], [31.5, 46]),
        leg(hw, [-22, 2], [-18, 19], [-26, 31], [-28, 42], [-29, 46]),
      ]
    : [
        leg(fw, [22, 6], [22, 31], [23, 42], [23.5, 46]),
        leg(hw, [-22, 2], [-15, 19], [-21, 32], [-20.5, 42], [-20, 46]),
      ];
  const far = walk
    ? [
        leg(fw, [16, 6], [13, 30], [10, 41], [9, 45.5]),
        leg(hw, [-18, 2], [-9, 19], [-12, 32], [-9, 42], [-8, 45.5]),
      ]
    : [
        leg(fw, [16, 6], [16, 31], [16.5, 42], [17, 45.5]),
        leg(hw, [-18, 2], [-11, 19], [-16, 32], [-15.5, 42], [-15, 45.5]),
      ];
  const down = p === 2;
  const mane = down
    ? limb(
        [
          [14, -10],
          [24, -8],
          [31, 1],
          [35, 13],
        ],
        [5, 6, 5, 3],
      )
    : limb(
        [
          [14, -10],
          [21, -16],
          [27, -25],
          [30.5, -31],
        ],
        [5, 6.5, 5.5, 3],
      );
  const saddle =
    d === 1 ? (
      <>
        <path d="M-11 -8Q1 -10 13 -10L15 8Q2 10 -12 7Z" fill="#d8cfbd" />
        <path
          d="M-7 -9Q1 -15 11 -11Q12 -4 8 -2Q0 -1 -6 -3Q-9 -6 -7 -9ZM3 -1V18"
          fill="#5a3620"
          stroke="#3a2416"
          strokeWidth="1.3"
        />
      </>
    ) : null;
  return beast(
    {
      outline: down ? HORSE_DOWN : HORSE_UP,
      near,
      far,
      foot: { col: '#2a2522', rx: 3, ry: 2 },
      tail: limb(
        [
          [-30, -3],
          [-36, 8],
          [-37, 22],
          [-35, 34],
        ],
        [5, 8, 7, 3.5],
      ),
      tailCol: a,
      ear: down ? 'M35 15.5l-6.5 -4l7.5 0.5Z' : 'M30.5 -31.5l-1.2 -7.5l4.8 6Z',
      eye: down ? [37, 24] : [35.5, -26.5],
      eyeR: 1.2,
      nose: down ? ell(40.5, 44, 1, 0.8) : ell(44.2, -12.5, 0.9, 0.9),
      shadow: 44,
    },
    c,
    <>
      <path d={mane} fill={a} />
      <path d={down ? ell(40, 43.5, 3.2, 3) : ell(43.5, -12, 3, 2.6)} fill="#000" opacity="0.25" />
      {saddle}
    </>,
  );
};

/* ----------------------------------- cow ----------------------------------- */

const COW_BACK = 'M-33 -7C-27 -10 -22 -11 -18 -8C-8 -7 6 -8 14 -8';
const COW_REAR = 'C10 28 -8 28 -18 25C-26 23 -32 18 -35 10C-37 2 -36 -4 -33 -7Z';
const COW_UP =
  COW_BACK +
  'C20 -9 25 -10 30 -10C33 -11 36 -9 38 -5C41 0 44 5 46 9C47 12 44 14 41 13C38 12 35 10 33 8C31 10 30 14 30 18C29 22 26 24 22 25' +
  COW_REAR;
const COW_DOWN =
  COW_BACK +
  'C22 -7 29 0 33 10C36 16 38 24 40 32C41 37 41 42 38 43C35 44 33 42 32 39C30 34 28 30 27 27C26 26 24 25 22 25' +
  COW_REAR;
const COW_PATCHES = [
  blob(-22, 2, 9, 8, W1) + blob(5, -1, 8, 6, W2) + blob(-6, 17, 6, 5, W3) + blob(26, 8, 4, 6, W3),
  blob(-14, 0, 9, 7, W2) + blob(10, 10, 7, 6, W1) + blob(-29, 8, 4, 7, W3),
  'M14 -8C20 -9 25 -10 30 -10C33 -11 36 -9 38 -5C41 0 44 5 46 9C44 12 42 12 40 10C36 4 30 0 22 0C18 0 15 -4 14 -8Z' +
    blob(0, 22, 10, 3.5, W1),
];

export const drawCow: DrawFn = ({ c, a, d, v }) => {
  const p = pose(v, 3); // 0 standing, 1 grazing, 2 walking
  const fw = [11, 6.5, 5.2, 5.5];
  const hw = [17, 11, 6, 5.2, 5.5];
  const walk = p === 2;
  const near = walk
    ? [
        leg(fw, [22, 14], [26, 32], [29, 42], [30, 46]),
        leg(hw, [-26, 8], [-23, 24], [-30, 35], [-31, 43], [-32, 46]),
      ]
    : [
        leg(fw, [22, 14], [23, 33], [24, 42], [24.5, 46]),
        leg(hw, [-26, 8], [-21, 24], [-27, 35], [-26, 43], [-25.5, 46]),
      ];
  const far = walk
    ? [
        leg(fw, [16, 14], [13, 32], [11, 42], [10, 45.5]),
        leg(hw, [-21, 8], [-14, 24], [-17, 35], [-15, 43], [-14, 45.5]),
      ]
    : [
        leg(fw, [16, 14], [16, 33], [16.5, 42], [17, 45.5]),
        leg(hw, [-21, 8], [-15, 24], [-20, 35], [-19.5, 43], [-19, 45.5]),
      ];
  const down = p === 1;
  const muzzle = down ? ell(37, 40, 3.8, 3.4) : ell(44, 10.5, 3.8, 3.4);
  const bell =
    d === 1 ? (
      <path
        d={
          down
            ? 'M26 6Q28 18 33 20M30 19l-2.4 7h6.4l-1.6 -7Z'
            : 'M31 1Q30 12 34 16M32 15l-2.4 7h6.4l-1.6 -7Z'
        }
        fill="#b08f3c"
        stroke="#4a3622"
        strokeWidth="1.6"
      />
    ) : null;
  return beast(
    {
      outline: down ? COW_DOWN : COW_UP,
      near,
      far,
      foot: { col: '#2a2522', rx: 3.2, ry: 2.2 },
      tail:
        limb(
          [
            [-34, -5],
            [-37, 10],
            [-37, 28],
          ],
          [2.6, 2, 1.8],
        ) + ell(-37, 31, 2.2, 4),
      ear: down ? 'M31 7l-8 -1.5l5 5.5Z' : 'M31.5 -7l-8.5 -1.5l6 5Z',
      eye: down ? [33.2, 15] : [35.5, -3],
      nose: muzzle,
      noseCol: '#c9a094',
      shadow: 44,
    },
    c,
    <>
      <path d={COW_PATCHES[p]} fill={a} />
      <path
        d={down ? 'M33 7q-3 -4 -1 -7q0.4 3 2.6 5Z' : 'M32 -10q-1 -5 2 -6.5q-0.5 3.2 1.6 5.8Z'}
        fill="#e6dcc6"
      />
      <path d="M-16 25q2 6.5 7 6.5q5 0 6 -5.5Z" fill="#d9a49a" />
      {bell}
    </>,
  );
};

/* ---------------------------------- sheep ---------------------------------- */

export const drawSheep: DrawFn = ({ c, a, d, v }) => {
  const down = pose(v, 2) === 1;
  const lw = [5.5, 3.4, 2.8];
  const near = legsD([
    leg(lw, [20, 18], [21, 36], [21.5, 47]),
    leg([7, 4, 2.8], [-22, 18], [-23, 33], [-23, 47]),
  ]);
  const far = legsD([
    leg(lw, [13, 18], [13, 36], [13, 46.5]),
    leg([7, 4, 2.8], [-15, 18], [-14, 33], [-14.5, 46.5]),
  ]);
  const head = down
    ? limb(
        [
          [29, 14],
          [34, 26],
          [37, 35],
        ],
        [12, 8.5, 6.5],
      )
    : limb(
        [
          [30, -3],
          [37, 3],
          [43, 7],
        ],
        [12, 8.5, 6.5],
      );
  const fleece = ell(-3, 9, 32, 19) + ell(18, 5, 14, 15);
  return (
    <g>
      <ellipse cx="0" cy="48.5" rx="38" ry="3.2" fill={`url(#${DEFS.shadow})`} />
      <path d={far} fill={a} />
      <path d={far} fill="#000" opacity="0.3" />
      <path d={near} fill={a} />
      <path
        d={fleece}
        fill={c}
        stroke={c}
        strokeWidth="5.5"
        strokeDasharray="0.1 4.4"
        strokeLinecap="round"
      />
      <path d={fleece} fill={`url(#${DEFS.shade})`} />
      <path d={fleece} fill={`url(#${DEFS.grain})`} opacity="0.7" />
      {d === 1 && <path d={rell(-8, 0, 9, 5.5, -10)} fill="#3f63a8" opacity="0.7" />}
      <path d={head} fill={a} />
      <path d={head} fill={`url(#${DEFS.side})`} />
      <path d={down ? 'M30 15l-9 1l7 3Z' : 'M30 -2l-9 -2l7 5Z'} fill={a} />
      <path
        d={down ? ell(28, 11, 6.5, 5.5) : ell(28.5, -4, 6.5, 6)}
        fill={c}
        stroke={c}
        strokeWidth="3"
        strokeDasharray="0.1 3"
        strokeLinecap="round"
      />
      <path d={ell(down ? 32.6 : 35, down ? 21 : 0.5, 1, 0.85)} fill={dark} />
    </g>
  );
};

/* ----------------------------------- pig ----------------------------------- */

const PIG_BACK = 'M-34 4C-34 -6 -24 -12 -10 -12C4 -12 18 -10 26 -6';
const PIG_REAR = 'C8 33 -12 33 -24 30C-32 27 -35 16 -34 4Z';
const PIG_UP =
  PIG_BACK +
  'C32 -3 36 2 40 6C43 8 46 9 47.5 11C48.5 14 47.5 17 46 18C42 19 38 19 35 20C32 24 28 28 22 30' +
  PIG_REAR;
const PIG_DOWN =
  PIG_BACK +
  'C32 -3 35 4 38 10C40 15 42 20 44 24C45 27 44 30 42 30C39 30 36 28 34 27C31 28 27 29 22 30' +
  PIG_REAR;

export const drawPig: DrawFn = ({ c, a, d, v }) => {
  const down = pose(v, 2) === 1;
  const near = [
    leg([11, 6.5, 5.2], [22, 24], [23, 38], [23.5, 46]),
    leg([14, 7, 5.2], [-24, 20], [-21, 35], [-23, 46]),
  ];
  const far = [
    leg([11, 6.5, 5.2], [15, 24], [14, 38], [14, 45.5]),
    leg([14, 7, 5.2], [-18, 20], [-15, 35], [-16, 45.5]),
  ];
  const mud =
    d === 1 ? (
      <path
        d={
          'M-27 29C-14 33 6 33 21 29L22 33C6 36 -12 36 -26 33Z' +
          ell(23.5, 43, 3.6, 4.5) +
          ell(-23, 43, 3.6, 4.5) +
          ell(14, 42.5, 3.4, 4) +
          ell(-16, 42.5, 3.4, 4)
        }
        fill="#5f4632"
        opacity="0.9"
      />
    ) : null;
  return beast(
    {
      outline: down ? PIG_DOWN : PIG_UP,
      near,
      far,
      foot: { col: '#5a463c', rx: 2.6, ry: 1.8 },
      tail: undefined,
      ear: down
        ? 'M27 -5C31 -9 37 -7 38 -1C37 4 35 7 32 8Z'
        : 'M26 -6C30 -10 36 -9 38 -4C37 1 34 3 31 4Z',
      eye: down ? [34, 9] : [34.5, 3.5],
      eyeR: 0.9,
      nose: down ? rell(43.4, 27, 3.4, 1.6, 30) : rell(47.6, 14.5, 3.6, 1.5, 85),
      noseCol: '#b77d6d',
      shadow: 40,
    },
    c,
    <>
      <path d="M2 -12C6 4 6 18 4 32L-6 32C-4 18 -4 4 -8 -12Z" fill={a} />
      <path d="M-34 0q-6 -3 -6 2q0 4 4 1" stroke={c} strokeWidth="1.6" fill="none" />
      {mud}
    </>,
  );
};

/* ----------------------------------- dog ----------------------------------- */

interface Breed {
  /** Uniform size within the box (small breeds are drawn smaller). */
  k: number;
  outline: string;
  near: Leg[];
  far: Leg[];
  tail: string;
  ear: string;
  /** Ear drawn in the marking colour (spaniel, collie). */
  earMark?: boolean;
  eye: Pt;
  nose: Pt;
  mark: string;
  harness: string;
}

const legSet = (
  fx: number,
  hx: number,
  top: number,
  w: number,
  hind = 0,
): { near: Leg[]; far: Leg[] } => {
  const g = 46.5;
  const knee = top + (g - top) * 0.55;
  const fw = [w * 1.5, w, w * 0.85, w * 0.9];
  const hw = [w * 2.3, w * 1.4, w * 0.8, w * 0.9];
  const stifle = top + (g - top) * 0.32;
  const hock = top + (g - top) * 0.66;
  return {
    near: [
      leg(fw, [fx, top], [fx + 0.5, knee], [fx + 1, g - 3], [fx + 2, g]),
      leg(hw, [hx, top - 4 + hind], [hx + 5, stifle], [hx - 2, hock], [hx - 1, g - 3], [hx, g]),
    ],
    far: [
      leg(fw, [fx - 6, top], [fx - 6.5, knee], [fx - 6.5, g - 3], [fx - 5.5, g - 0.5]),
      leg(
        hw,
        [hx + 5, top - 4 + hind],
        [hx + 10, stifle],
        [hx + 4, hock],
        [hx + 5, g - 3],
        [hx + 6, g - 0.5],
      ),
    ],
  };
};

const BREEDS: Breed[] = [
  // Labrador: solid, otter tail, drop ears.
  {
    k: 1,
    outline:
      'M-25 0C-14 -2 0 -2 12 -2C16 -3 19 -7 22 -12C24 -16 27 -19 31 -19C35 -19 37 -17 39 -15C42 -14 45 -13 47 -12C48 -10 47 -7 45 -6C42 -5 38 -5 36 -4C34 -1 31 2 30 6C30 12 27 22 20 24C10 26 0 22 -8 20C-16 20 -24 18 -28 12C-30 6 -29 1 -25 0Z',
    ...legSet(21, -20, 14, 6),
    tail: limb(
      [
        [-26, 1],
        [-34, 6],
        [-40, 15],
      ],
      [6.5, 4.5, 2.2],
    ),
    ear: 'M29 -18C26.5 -16 26 -11 27 -6C29 -5 31 -6 32 -8C32.5 -12 32 -16 29 -18Z',
    eye: [36, -15.5],
    nose: [46.6, -11.5],
    mark: 'M30 6C31 10 30 14 27 16C25 13 26 9 30 6Z',
    harness: 'M24 -4C27 2 28 8 26 15M5 -2C7 6 7 14 5 21M5 -2C12 -4 18 -4 24 -4',
  },
  // Terrier: compact, wiry, tail up, folded ears, saddle.
  {
    k: 0.72,
    outline:
      'M-24 -2C-12 -4 2 -4 12 -4C16 -5 19 -9 21 -13C23 -17 26 -19 30 -19C34 -19 36 -17 37 -15C40 -14 43 -13 44.5 -11C45 -8 44 -6 42 -5C40 -3 37 -3 35 -3C33 -1 31 2 30 6C30 12 27 20 21 22C12 23 2 20 -6 20C-14 20 -22 18 -26 12C-28 6 -28 0 -24 -2Z',
    ...legSet(20, -19, 14, 6),
    tail: limb(
      [
        [-23, -1],
        [-27, -10],
        [-27, -19],
      ],
      [6, 4.5, 3],
    ),
    ear: 'M27 -18L33 -23L34 -16Z',
    eye: [34, -15.5],
    nose: [44.2, -11.2],
    mark: 'M-22 -2C-12 -5 2 -5 10 -4C8 3 -2 5 -12 4C-18 3 -22 1 -22 -2ZM37 -6C40 -6 43 -6 44 -5C42 -2 38 -1 36 -3Z',
    harness: 'M23 -6C26 0 27 7 25 14M4 -4C6 4 6 12 4 19M4 -4C11 -6 17 -6 23 -6',
  },
  // Dachshund: long, low, long ears.
  {
    k: 1,
    outline:
      'M-30 14C-18 10 0 10 14 10C18 9 21 6 24 2C26 -2 29 -4 33 -4C37 -4 39 -2 41 0C44 1 47 2 48 4C48 6 47 7 45 8C42 8 39 9 37 10C35 12 33 16 32 20C31 26 28 31 20 32C8 33 -8 32 -20 31C-28 30 -33 26 -33 20C-33 16 -32 15 -30 14Z',
    near: [
      leg([9, 6, 5, 5.2], [22, 26], [23, 38], [24.5, 43], [26.5, 46.5]),
      leg([12, 8, 4.8, 5], [-24, 24], [-20, 33], [-25, 40], [-24, 46.5]),
    ],
    far: [
      leg([9, 6, 5, 5.2], [16, 26], [16.5, 38], [17.5, 43], [19.5, 46]),
      leg([12, 8, 4.8, 5], [-20, 24], [-15, 33], [-19, 40], [-18, 46]),
    ],
    tail: limb(
      [
        [-31, 16],
        [-39, 14],
        [-46, 17],
      ],
      [5, 3.5, 1.8],
    ),
    ear: 'M31 -3C28 -1 28 6 29 11C31 12 33 11 34 9C34.5 4 34 0 31 -3Z',
    eye: [37, -1],
    nose: [47.6, 4.4],
    mark: 'M38 -3C39 -4 41 -4 41.5 -2.5C40 -2 39 -2 38 -3ZM28 22C30 26 30 30 27 32L24 31C25 28 26 25 28 22Z',
    harness: 'M26 9C28 14 28 20 26 26M4 11C6 18 6 24 4 31M4 11C12 9 19 9 26 9',
  },
  // Springer spaniel: feathered, liver patches, long ears.
  {
    k: 0.85,
    outline:
      'M-25 0C-14 -2 0 -2 12 -2C16 -3 19 -7 22 -12C24 -16 27 -19 31 -19C35 -19 37 -17 38 -15C41 -14 44 -13 46 -12C47 -10 46 -7 44 -6C41 -5 38 -5 36 -4C34 -1 31 2 30 6C31 12 29 20 24 24C22 27 18 27 16 25C10 26 4 26 0 23C-4 25 -8 24 -10 21C-16 20 -24 18 -28 12C-30 6 -29 1 -25 0Z',
    ...legSet(21, -20, 15, 6),
    tail: limb(
      [
        [-25, 0],
        [-33, -3],
        [-39, -4],
      ],
      [6, 4.5, 3],
    ),
    ear: 'M28 -18C24 -16 23 -8 24 0C27 3 31 1 32 -2C33 -8 32 -14 28 -18Z',
    earMark: true,
    eye: [35, -15.5],
    nose: [45.6, -11.2],
    mark: 'M-22 -1C-14 -3 -6 -3 -2 -2C-2 4 -8 8 -16 7C-22 6 -24 3 -22 -1ZM27 -19C31 -20 35 -19 37 -16L33 -13C30 -13 28 -15 27 -19Z',
    harness: 'M24 -4C27 2 28 8 26 15M5 -2C7 6 7 14 5 21M5 -2C12 -4 18 -4 24 -4',
  },
  // Collie: long coat, ruff, pointed muzzle, bushy tail.
  {
    k: 1,
    outline:
      'M-26 -2C-14 -4 0 -4 10 -5C14 -6 17 -10 20 -14C22 -18 26 -21 30 -21C34 -21 36 -19 38 -17C41 -15 45 -13 47 -12C47.5 -10 46 -9 44 -8.5C41 -8 38 -7 36 -6C36 -2 35 4 32 10C30 18 26 24 20 26C16 28 12 26 10 24C4 25 -2 25 -6 22C-10 24 -16 22 -18 19C-24 18 -28 14 -30 8C-31 3 -30 -1 -26 -2Z',
    ...legSet(20, -20, 16, 5.5),
    tail: limb(
      [
        [-27, 0],
        [-35, 10],
        [-36, 22],
        [-32, 29],
      ],
      [7, 8.5, 7, 3.5],
    ),
    ear: 'M28.5 -19.5L30.5 -27.5L34 -20Z',
    eye: [35, -17.5],
    nose: [46.8, -11],
    mark: 'M34 -6C36 2 34 12 28 20C24 16 24 8 26 0C28 -4 31 -6 34 -6ZM38 -16C41 -14 44 -12.5 46.5 -11.5L44 -9C41 -9 38 -11 38 -16ZM-34 24C-34 27 -32 30 -30 30C-31 27 -32 25 -34 24Z',
    harness: 'M23 -6C26 0 27 8 25 16M4 -4C6 4 6 14 4 22M4 -4C11 -6 17 -6 23 -6',
  },
  // Greyhound: deep chest, tucked waist, long fine legs, rose ears.
  {
    k: 1,
    outline:
      'M-22 -8C-14 -12 -4 -13 4 -11C10 -10 14 -10 17 -13C20 -18 24 -22 28 -24C31 -25 34 -24 36 -22C40 -21 44 -19 47 -17C47.5 -15 45 -14 43 -14C40 -14 37 -14 35 -13C32 -10 29 -6 27 -2C26 6 24 12 18 14C12 15 8 12 4 7C0 4 -6 4 -12 6C-18 6 -24 4 -27 -2C-28 -6 -26 -7 -22 -8Z',
    ...legSet(20, -19, 5, 4.4, 2),
    tail: limb(
      [
        [-26, -4],
        [-32, 8],
        [-34, 24],
        [-30, 33],
      ],
      [3.4, 2.6, 2, 1.4],
    ),
    ear: 'M30.5 -23.5L25 -24L28.5 -20.5Z',
    eye: [33.5, -21.5],
    nose: [46.8, -16.2],
    mark: 'M18 4C22 6 25 9 24 12C21 13 18 10 18 4Z',
    harness: 'M22 -12C25 -6 26 2 24 10M2 -10C4 -4 4 2 2 7M2 -10C10 -12 16 -12 22 -12',
  },
];

export const drawDog: DrawFn = ({ c, a, d, v }) => {
  const i = pose(v, BREEDS.length);
  const b = BREEDS[i]!;
  const strap = ['#9c2f2a', '#27406b', '#3f6b3a', '#c07a2a', '#9c2f2a', '#27406b'][i];
  const body = beast(
    {
      outline: b.outline,
      near: b.near,
      far: b.far,
      foot: { col: c, rx: 3, ry: 1.8, dx: 1 },
      tail: b.tail,
      ear: b.ear,
      earCol: b.earMark ? a : c,
      eye: b.eye,
      nose: ell(b.nose[0], b.nose[1], 1.7, 1.35),
      shadow: 36,
    },
    c,
    <>
      <path d={b.mark} fill={a} />
      {d === 1 && (
        <path d={b.harness} stroke={strap} strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
    </>,
  );
  return b.k === 1 ? (
    body
  ) : (
    <g transform={`translate(0 ${f(48 * (1 - b.k))}) scale(${b.k})`}>{body}</g>
  );
};

/* ----------------------------------- cat ----------------------------------- */

const SOCKS = '#f2eee6';

export const drawCat: DrawFn = ({ c, a, d, v }) => {
  const p = pose(v, 4); // 0 sitting (side), 1 walking, 2 sitting (front), 3 lying
  const stripes = (path: string) => (
    <path d={path} stroke={a} strokeWidth="2.4" fill="none" opacity="0.6" strokeLinecap="round" />
  );
  if (p === 1) {
    const near = [
      leg([6.5, 4.2, 3.4], [16, 26], [18, 37], [20, 46.5]),
      leg([10, 6, 3.4, 3.4], [-18, 22], [-14, 31], [-20, 39], [-19, 46.5]),
    ];
    const far = [
      leg([6.5, 4.2, 3.4], [11, 26], [9, 37], [7, 46]),
      leg([10, 6, 3.4, 3.4], [-14, 22], [-8, 31], [-11, 39], [-9, 46]),
    ];
    return beast(
      {
        outline:
          'M-26 20C-20 16 -8 16 4 16C10 16 14 14 18 10C20 6 24 4 28 4C32 4 34 6 35 8C37 9 39 10 39.5 12C39.5 14 37 15 35 16C33 17 31 18 29 20C27 24 24 30 18 32C8 34 -4 34 -14 32C-22 31 -28 28 -28 24C-28 22 -27 21 -26 20Z',
        near,
        far,
        foot: { col: d === 1 ? SOCKS : c, rx: 2.8, ry: 1.6 },
        tail: limb(
          [
            [-27, 22],
            [-36, 16],
            [-40, 4],
            [-36, -4],
          ],
          [4.5, 4, 3.6, 3],
        ),
        ear: 'M23.5 6.5L24.5 -2L30 4ZM30 4L35 -3L36.5 7Z',
        eye: [33, 9],
        eyeR: 1,
        nose: ell(39, 12, 0.9, 0.7),
        noseCol: '#7a4a44',
        shadow: 32,
      },
      c,
      stripes('M-18 18v8M-10 17v10M-2 17v10M6 17v8'),
    );
  }
  if (p === 3) {
    const body =
      'M-28 46C-32 36 -24 26 -10 24C2 22 14 22 20 26C24 30 26 38 26 46Z' +
      ell(22, 17, 10, 9) +
      ell(29, 20, 4.5, 3.6);
    return (
      <g>
        <ellipse cx="0" cy="48" rx="34" ry="3" fill={`url(#${DEFS.shadow})`} />
        <path
          d={limb(
            [
              [-26, 44],
              [-36, 46],
              [-44, 42],
            ],
            [5, 4.5, 3.5],
          )}
          fill={c}
        />
        <path d={body} fill={c} />
        <path d={body} fill={`url(#${DEFS.shade})`} />
        <path d={body} fill={`url(#${DEFS.side})`} opacity="0.6" />
        {stripes('M-22 30q3 8 1 14M-12 25q3 10 1 19M-2 24q3 10 1 20M8 24q2 8 0 16')}
        <path d="M14 10L15 0L21 8ZM24 8L29 0L31 11Z" fill={c} />
        <path d="M14 10L15 0L21 8ZM24 8L29 0L31 11Z" fill="#000" opacity="0.15" />
        <path d={ell(27, 15.5, 1, 0.85)} fill={dark} />
        <path d={ell(33, 19, 0.9, 0.7)} fill="#7a4a44" />
        <path d={ell(27, 46, 6, 2.4)} fill={d === 1 ? SOCKS : c} />
        <path d={ell(27, 46, 6, 2.4)} fill="#000" opacity="0.1" />
      </g>
    );
  }
  const front = p === 2;
  const body = front
    ? ell(0, 24, 15, 23) + ell(0, 40, 18, 9)
    : 'M-8 48C-20 48 -26 40 -24 30C-22 18 -12 8 -4 0C0 -4 4 -6 8 -6C12 -4 13 2 13 10C13 22 15 34 16 46L16 48Z';
  const head = front
    ? ell(0, -12, 12, 11) + ell(0, -6, 6, 4.5)
    : ell(10, -12, 10, 9) + ell(17, -9, 4.5, 3.8);
  const ears = front
    ? 'M-11.5 -16L-10 -28L-3 -21ZM11.5 -16L10 -28L3 -21Z'
    : 'M2 -16L2.5 -27L9 -20ZM10 -20L15 -28.5L18 -18Z';
  const legs = front
    ? ''
    : limb(
        [
          [11, 18],
          [12.5, 34],
          [13.5, 46],
        ],
        [7, 5, 4.6],
      );
  const paws = front
    ? ell(-5, 46.5, 4, 2.2) + ell(5, 46.5, 4, 2.2)
    : ell(15, 46.5, 4, 2) + ell(8, 46.5, 3.6, 1.8);
  return (
    <g>
      <ellipse cx="0" cy="48.5" rx="28" ry="3" fill={`url(#${DEFS.shadow})`} />
      <path
        d={
          front
            ? limb(
                [
                  [12, 44],
                  [24, 46],
                  [32, 40],
                ],
                [5, 4.5, 3.5],
              )
            : limb(
                [
                  [-18, 46],
                  [-32, 47],
                  [-40, 41],
                ],
                [5, 4.5, 3.5],
              )
        }
        fill={c}
      />
      <path d={body} fill={c} />
      <path d={body} fill={`url(#${DEFS.shade})`} />
      <path d={body} fill={`url(#${DEFS.side})`} opacity="0.6" />
      {stripes(
        front
          ? 'M-13 14q4 2 6 0M13 14q-4 2 -6 0M-14 26q4 2 7 0M14 26q-4 2 -7 0'
          : 'M-14 12q5 8 2 20M-6 6q5 10 2 22M-21 26q4 8 2 16',
      )}
      {legs && <path d={legs} fill={c} />}
      {legs && <path d={legs} fill={`url(#${DEFS.side})`} />}
      <path d={paws} fill={d === 1 ? SOCKS : c} />
      <path d={paws} fill="#000" opacity="0.1" />
      <path d={head} fill={c} />
      <path d={head} fill={`url(#${DEFS.sphere})`} opacity="0.6" />
      <path d={ears} fill={c} />
      <path d={ears} fill="#000" opacity="0.15" />
      <path
        d={front ? ell(-4.5, -13, 1.5, 1.2) + ell(4.5, -13, 1.5, 1.2) : ell(15, -13.5, 1.1, 0.95)}
        fill={dark}
      />
      <path d={front ? ell(0, -7.5, 1.3, 1) : ell(21.4, -9.5, 0.9, 0.7)} fill="#7a4a44" />
    </g>
  );
};
