import type { ReactNode } from 'react';
import { DEFS, type DrawFn } from '../types';
import { ell, limb, rell } from './geom';

/** Birds in side view facing right (standing) and in flight (seen from below/side). */

interface Bird {
  /** Body as [cx, cy, rx, ry, rotation]. */
  body: [number, number, number, number, number];
  head: [number, number, number];
  beak: string;
  beakCol: string;
  wing: string;
  tail: string;
  legs: string;
  legCol: string;
  eye: [number, number];
  eyeR?: number;
  /** Shadow half width. */
  sw: number;
}

const dark = '#141110';

function bird(b: Bird, c: string, wingCol: string, over?: ReactNode, under?: ReactNode): ReactNode {
  const [bx, by, brx, bry, deg] = b.body;
  const [hx, hy, hr] = b.head;
  const t = 0.4;
  const bodyD =
    rell(bx, by, brx, bry, deg) +
    limb(
      [
        [bx + (hx - bx) * t, by + (hy - by) * t],
        [hx, hy],
      ],
      [hr * 2.3, hr * 1.7],
    ) +
    ell(hx, hy, hr, hr);
  return (
    <g>
      <ellipse cx="0" cy="49" rx={b.sw} ry={b.sw * 0.12} fill={`url(#${DEFS.shadow})`} />
      <path d={b.legs} stroke={b.legCol} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d={b.tail} fill={wingCol} />
      <path d={b.tail} fill="#000" opacity="0.2" />
      {under}
      <path d={bodyD} fill={c} />
      <path d={bodyD} fill={`url(#${DEFS.shade})`} />
      {over}
      <path d={b.wing} fill={wingCol} />
      <path d={b.wing} fill={`url(#${DEFS.side})`} opacity="0.8" />
      <path d={b.beak} fill={b.beakCol} />
      <path d={ell(b.eye[0], b.eye[1], b.eyeR ?? 1.6, b.eyeR ?? 1.6)} fill={dark} />
    </g>
  );
}

const shadeOf = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) =>
    Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * k)))
      .toString(16)
      .padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};

/* ---------------------------------- pigeon --------------------------------- */

export const drawPigeon: DrawFn = ({ c, a, d, v }) => {
  const pecking = ((v % 2) + 2) % 2 === 1;
  const head: [number, number, number] = pecking ? [30, 26, 8] : [22, -20, 8.5];
  const wingCol = shadeOf(c, 0.88);
  const bars =
    d === 1 ? (
      <path
        d={pecking ? 'M-8 6l14 2M-12 11l16 2' : 'M-10 2l15 3M-13 8l16 3'}
        stroke={dark}
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.75"
      />
    ) : null;
  return bird(
    {
      body: pecking ? [0, 16, 27, 18, 12] : [0, 12, 27, 19, -18],
      head,
      beak: pecking ? 'M36 30l7 6l-8 -2Z' : 'M29.5 -21l8 2l-8 2Z',
      beakCol: '#3a3533',
      wing: pecking
        ? 'M-16 2Q6 -6 22 10Q10 22 -10 22Q-26 16 -16 2Z'
        : 'M-18 10Q-4 -8 14 0Q14 20 -8 26Q-26 26 -18 10Z',
      tail: pecking ? 'M-22 6L-44 -2L-42 6L-20 18Z' : 'M-20 22L-44 32L-40 38L-16 30Z',
      legs: pecking ? 'M2 32l-1 15M8 32l2 15' : 'M2 30l-1 17M8 29l1 18',
      legCol: '#c46a6a',
      eye: pecking ? [33, 24] : [25, -22],
      sw: 26,
    },
    c,
    wingCol,
    <>
      <path
        d={pecking ? rell(22, 22, 9, 7, 40) : rell(16, -6, 9, 10, -20)}
        fill={a}
        opacity="0.75"
      />
      {bars}
    </>,
  );
};

/* -------------------------------- songbirds -------------------------------- */

export const drawSongbird: DrawFn = ({ c, a, d, v }) => {
  const sp = ((v % 4) + 4) % 4; // robin, sparrow, blackbird, blue tit
  const wingCol = shadeOf(c, sp === 2 ? 0.9 : 0.8);
  const shapes = [
    // robin: round, upright, orange face and breast
    {
      body: [0, 14, 22, 22, -20] as [number, number, number, number, number],
      head: [16, -10, 13] as [number, number, number],
      breast: rell(10, 6, 12, 18, -20) + ell(20, -8, 8, 7),
      tail: 'M-18 20L-40 34L-36 40L-12 30Z',
    },
    // sparrow: bib under the beak, longer body
    {
      body: [0, 16, 26, 18, -15] as [number, number, number, number, number],
      head: [20, -4, 12] as [number, number, number],
      breast: rell(26, 6, 5, 7, -10),
      tail: 'M-22 18L-46 26L-44 32L-18 28Z',
    },
    // blackbird: sleek, long tail, orange bill (accent) and eye-ring
    {
      body: [0, 14, 28, 16, -12] as [number, number, number, number, number],
      head: [24, -4, 11] as [number, number, number],
      breast: '',
      tail: 'M-22 14L-48 24L-46 30L-18 26Z',
    },
    // blue tit: tiny and round, yellow underparts, blue cap
    {
      body: [0, 16, 22, 20, -10] as [number, number, number, number, number],
      head: [18, -6, 12] as [number, number, number],
      breast: rell(6, 20, 18, 14, -10),
      tail: 'M-18 18L-40 28L-38 34L-14 28Z',
    },
  ][sp]!;
  const [hx, hy, hr] = shapes.head;
  const beakCol = sp === 2 ? a : '#2e2824';
  const cap =
    sp === 3
      ? ell(hx - 1, hy - hr * 0.55, hr * 0.85, hr * 0.42)
      : sp === 1
        ? ell(hx - 2, hy - hr * 0.5, hr * 0.9, hr * 0.45)
        : '';
  // Detail: a pale wing bar (sparrow, tit) or a pale eye-ring / cheek patch.
  const det =
    d === 1
      ? sp === 2
        ? ell(hx + hr * 0.45, hy - 2, 3, 3)
        : sp === 0
          ? rell(-6, 6, 12, 3, -10)
          : rell(-4, 8, 12, 2.6, -10)
      : '';
  return bird(
    {
      body: shapes.body,
      head: shapes.head,
      beak: `M${hx + hr * 0.85} ${hy - 2}l9 2.2l-9 2.2Z`,
      beakCol,
      wing: 'M-16 10Q0 -6 16 4Q12 22 -6 28Q-22 26 -16 10Z',
      tail: shapes.tail,
      legs: `M0 34L-1 48M7 34L8 48`,
      legCol: '#6a5a4e',
      eye: [hx + hr * 0.45, hy - 2],
      eyeR: 1.5,
      sw: 22,
    },
    c,
    wingCol,
    <>
      {shapes.breast && sp !== 2 && <path d={shapes.breast} fill={a} />}
      {cap && <path d={cap} fill={sp === 3 ? '#4a72a8' : '#6a5440'} />}
      {sp === 3 && <path d={ell(hx + 2, hy + 2, hr * 0.55, hr * 0.4)} fill="#f2efe6" />}
      {det && <path d={det} fill={sp === 2 ? '#d9a23a' : '#efe8d8'} />}
    </>,
  );
};

/* ----------------------------------- gull ---------------------------------- */

export const drawGull: DrawFn = ({ c, a, d, v }) => {
  const calling = ((v % 2) + 2) % 2 === 1;
  const white = '#f3f2ee';
  const head: [number, number, number] = calling ? [24, -22, 8.5] : [26, -12, 8.5];
  const tips = d === 1 ? <path d="M-30 4L-48 12L-30 14Z" fill={dark} /> : null;
  return bird(
    {
      body: calling ? [0, 12, 28, 15, -18] : [0, 12, 29, 15, -8],
      head,
      beak: calling ? 'M31 -25l11 -5l-10 8Z' : 'M33 -13l12 1.5l-3 2l-9 0.5Z',
      beakCol: a,
      wing: 'M-30 0Q-6 -8 22 2Q18 14 -4 18L-46 12Z',
      tail: 'M-26 8L-44 10L-26 18Z',
      legs: 'M0 26L-1 48M7 25L9 48',
      legCol: a,
      eye: calling ? [27, -24] : [29, -14],
      eyeR: 1.3,
      sw: 30,
    },
    white,
    c,
    tips,
  );
};

/* -------------------------------- in flight -------------------------------- */

export const drawFlyingBird: DrawFn = ({ c, a, d, v }) => {
  const sp = ((v % 4) + 4) % 4; // gull, swallow, crow, pigeon
  const wings = [
    // gull: long angled wings
    'M-4 2Q-20 -8 -46 -2Q-30 -2 -14 8ZM4 2Q20 -8 46 -2Q30 -2 14 8Z',
    // swallow: swept-back scythe wings
    'M-2 0Q-18 -12 -46 -14Q-28 -2 -10 8ZM2 0Q18 -12 46 -14Q28 -2 10 8Z',
    // crow: broad wings, fingered tips
    'M-4 0Q-20 -12 -42 -9L-46 -4L-42 -2L-46 1L-41 3L-44 6Q-24 10 -6 8ZM4 0Q20 -12 42 -9L46 -4L42 -2L46 1L41 3L44 6Q24 10 6 8Z',
    // pigeon: pointed, slightly raised
    'M-4 0Q-20 -18 -42 -20Q-28 -4 -8 8ZM4 0Q20 -18 42 -20Q28 -4 8 8Z',
  ][sp]!;
  const body = [
    rell(0, 4, 6, 14, 0),
    rell(0, 2, 4.5, 12, 0),
    rell(0, 4, 7, 15, 0),
    rell(0, 4, 7, 14, 0),
  ][sp]!;
  const tail = [
    'M-5 14L5 14L4 24L-4 24Z',
    'M-4 12L4 12L10 34L3 20L0 22L-3 20L-10 34Z',
    'M-5 14L5 14L8 26L-8 26Z',
    'M-5 14L5 14L7 25L-7 25Z',
  ][sp]!;
  const tipsD = [
    'M-46 -2L-34 -3L-36 2ZM46 -2L34 -3L36 2Z',
    'M-46 -14L-34 -9L-36 -6ZM46 -14L34 -9L36 -6Z',
    'M-42 -9L-38 -9L-38 6L-44 6L-41 3L-46 1L-42 -2L-46 -4ZM42 -9L38 -9L38 6L44 6L41 3L46 1L42 -2L46 -4Z',
    'M-42 -20L-32 -14L-34 -10ZM42 -20L32 -14L34 -10Z',
  ][sp]!;
  return (
    <g>
      <path d={tail} fill={c} />
      <path d={wings} fill={c} />
      <path d={wings} fill={`url(#${DEFS.shade})`} />
      <path d={body} fill={c} />
      {sp !== 2 && <path d={rell(0, 7, 4, 9, 0)} fill={a} opacity="0.85" />}
      <path d={ell(0, -9, 4, 4)} fill={c} />
      <path d="M-1.5 -12.5L0 -17L1.5 -12.5Z" fill={sp === 0 ? '#d9b23a' : '#2a2624'} />
      {d === 1 && <path d={tipsD} fill={sp === 2 ? '#5a5a5e' : dark} />}
    </g>
  );
};

/* ----------------------------------- duck ---------------------------------- */

export const drawDuck: DrawFn = ({ c, a, d, v }) => {
  const sp = ((v % 3) + 3) % 3; // mallard drake, female mallard, white farm duck
  const headCol = sp === 0 ? '#1f4a36' : sp === 1 ? shadeOf(c, 0.85) : c;
  const wingCol = shadeOf(c, 0.85);
  const speculum = d === 1 ? <path d={rell(-6, 10, 9, 3, -8)} fill="#3a4f9a" /> : null;
  return (
    <g>
      <ellipse cx="0" cy="49" rx="34" ry="3" fill={`url(#${DEFS.shadow})`} />
      <path
        d="M-2 36l-1 11l-5 1h8M8 36l0 11l-4 1h8"
        stroke="#d08a3a"
        strokeWidth="2.6"
        fill="none"
        strokeLinejoin="round"
      />
      <path d="M-26 14L-44 6L-40 18L-24 26Z" fill={wingCol} />
      <path d={rell(-2, 22, 30, 15, -4)} fill={c} />
      <path d={rell(-2, 22, 30, 15, -4)} fill={`url(#${DEFS.shade})`} />
      <path d="M-24 14Q0 4 18 16Q10 28 -14 28Q-30 24 -24 14Z" fill={wingCol} />
      <path
        d="M-24 14Q0 4 18 16Q10 28 -14 28Q-30 24 -24 14Z"
        fill={`url(#${DEFS.side})`}
        opacity="0.7"
      />
      {speculum}
      <path
        d={limb(
          [
            [22, 18],
            [24, 2],
            [26, -14],
          ],
          [12, 9, 13],
        )}
        fill={headCol}
      />
      <path
        d={limb(
          [
            [22, 18],
            [24, 2],
            [26, -14],
          ],
          [12, 9, 13],
        )}
        fill={`url(#${DEFS.side})`}
        opacity="0.6"
      />
      {sp === 0 && <path d={rell(23.5, 5, 6, 1.6, -10)} fill="#f1ede4" />}
      {sp === 0 && <path d={rell(14, 18, 9, 7, 0)} fill="#6a3f2c" />}
      <path d="M31 -14Q40 -14 46 -9Q44 -6 36 -8L31 -8Z" fill={a} />
      <path d={ell(28, -16, 1.5, 1.5)} fill={dark} />
    </g>
  );
};

/* --------------------------------- chicken --------------------------------- */

export const drawChicken: DrawFn = ({ c, a, d, v }) => {
  const sp = ((v % 3) + 3) % 3; // hen standing, hen pecking, rooster
  const pecking = sp === 1;
  const rooster = sp === 2;
  const head: [number, number] = pecking ? [28, 22] : rooster ? [18, -30] : [20, -18];
  const [hx, hy] = head;
  const body = pecking ? rell(-2, 12, 24, 18, 18) : rell(-4, 12, 25, 20, -10);
  const neck = pecking
    ? limb(
        [
          [10, 4],
          [22, 16],
          [28, 22],
        ],
        [18, 12, 10],
      )
    : limb(
        [
          [6, 4],
          [14, -8],
          [hx, hy],
        ],
        [18, 13, 10],
      );
  const tail = rooster
    ? 'M-24 4Q-36 -26 -16 -38Q-34 -16 -16 -4ZM-22 6Q-50 -8 -44 -30Q-40 -8 -18 0Z'
    : pecking
      ? 'M-22 4L-32 -16L-20 -12L-14 2Z'
      : 'M-22 4L-30 -18L-18 -12L-14 2Z';
  // Detail: hens grow a full comb and wattles; the rooster shows a contrasting hackle cape.
  const comb = d === 1 || rooster ? 1 : 0.45;
  const combD = `M${hx - 5} ${hy - 4}q${1 * comb} ${-9 * comb} ${4 * comb} ${-3 * comb}q${2 * comb} ${-8 * comb} ${4 * comb} ${-1 * comb}q${3 * comb} ${-7 * comb} ${4 * comb} ${1 * comb}L${hx + 4} ${hy - 4}Z`;
  const wattle = comb === 1 ? ell(hx + 5, hy + 5, 2.2, 3.4) : '';
  return (
    <g>
      <ellipse cx="0" cy="49" rx="30" ry="3" fill={`url(#${DEFS.shadow})`} />
      <path
        d="M-4 30l-1 17l-5 1h9M6 30l1 17l-4 1h9"
        stroke="#c9a04a"
        strokeWidth="2.8"
        fill="none"
        strokeLinejoin="round"
      />
      <path d={tail} fill={a} />
      <path d={body + neck} fill={c} />
      <path d={body + neck} fill={`url(#${DEFS.shade})`} />
      {rooster && d === 1 && (
        <path
          d={limb(
            [
              [8, 2],
              [14, -12],
              [hx, hy - 2],
            ],
            [16, 13, 9],
          )}
          fill={a}
          opacity="0.75"
        />
      )}
      <path
        d={
          pecking
            ? 'M-16 6Q0 0 14 12Q6 24 -10 22Q-22 18 -16 6Z'
            : 'M-20 8Q-4 -2 12 8Q6 24 -10 24Q-24 20 -20 8Z'
        }
        fill={c}
      />
      <path
        d={
          pecking
            ? 'M-16 6Q0 0 14 12Q6 24 -10 22Q-22 18 -16 6Z'
            : 'M-20 8Q-4 -2 12 8Q6 24 -10 24Q-24 20 -20 8Z'
        }
        fill="#000"
        opacity="0.12"
      />
      <path d={combD + wattle} fill="#b8322a" />
      <path d={`M${hx + 5} ${hy - 2}l6 2l-6 2Z`} fill="#d6a83a" />
      <path d={ell(hx + 1.5, hy - 1.5, 1.4, 1.4)} fill={dark} />
    </g>
  );
};
