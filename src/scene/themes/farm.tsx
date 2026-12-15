import { FIGURE_ART } from '../figures';
import { DEFS, type DrawFn, type ThemeArt } from '../types';
import { layer } from '../layers';
import type { BackdropTransform } from '../../generator/view';

const url = (id: string) => `url(#${id})`;
/** Shading overlay over a filled shape. */
const shade = (d: string, k: keyof typeof DEFS = 'shade') => <path d={d} fill={url(DEFS[k])} />;
/** Soft contact shadow under a ground object. */
const shadow = (rx: number, cx = 0, cy = 47, ry = Math.max(3, rx * 0.14)) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={url(DEFS.shadow)} />
);
/** Many circles as one path (fruit, studs, rivets). */
const dots = (pts: ReadonlyArray<readonly [number, number]>, r: number) =>
  pts
    .map(([x, y]) => `M${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`)
    .join(' ');

const WOOD = '#9a7a55';
const WOOD_DARK = '#5e4835';
const TYRE = '#2a2826';
const STRAW = '#d3b673';

/* ------------------------------------------------------------------ backdrop */

const PAL = [
  {
    sky: ['#9ebfd4', '#d6e2e2', '#eef0e6'],
    far: '#9fb1ad',
    mid: ['#8fa36d', '#a7b07a', '#c4b878', '#7f9a62'],
    hedge: '#4f6440',
    near: ['#8fa05f', '#7b9150', '#6c8346'],
    track: '#b2a184',
  },
  {
    sky: ['#b7b9c2', '#ead2b2', '#f4e4c4'],
    far: '#b0a597',
    mid: ['#c9a861', '#b89a5c', '#a5a167', '#d4b877'],
    hedge: '#5f5d3c',
    near: ['#b0a061', '#9b8c52', '#857a47'],
    track: '#b39b78',
  },
  {
    sky: ['#c3c9cb', '#dfe1dc', '#e9e8e0'],
    far: '#bcc3be',
    mid: ['#a1ad8a', '#aeb592', '#b8b496', '#97a580'],
    hedge: '#6d7a62',
    near: ['#93a074', '#84935f', '#76874f'],
    track: '#b2a990',
  },
] as const;

const HZ = 252;

function farmstead(x: number, y: number, s: number) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity="0.85">
      <path d="M-60 0 V -22 L -40 -34 L -20 -22 V 0 Z" fill="#a24a38" />
      <path d="M-62 -21 L -40 -36 L -18 -21 L -20 -20 L -40 -32 L -60 -20 Z" fill="#5c5650" />
      <rect x="-46" y="-14" width="12" height="14" fill="#3d3530" />
      <path d="M-16 0 V -20 H 22 V 0 Z" fill="#ece5d6" />
      <path d="M-19 -19 L -10 -30 H 16 L 25 -19 Z" fill="#6a6460" />
      <rect x="-10" y="-14" width="5" height="5" fill="#4c5a64" />
      <rect x="6" y="-14" width="5" height="5" fill="#4c5a64" />
      <rect x="-2" y="-8" width="5" height="8" fill="#5b4636" />
      <rect x="10" y="-36" width="3" height="7" fill="#7b6a5d" />
      <ellipse cx="44" cy="-14" rx="16" ry="18" fill="#56693f" />
      <ellipse cx="-78" cy="-12" rx="12" ry="14" fill="#5d7044" />
      <rect x="30" y="-24" width="9" height="24" rx="4" fill="#c8c7c0" />
    </g>
  );
}

function backdrop(v: number, layers?: BackdropTransform | null) {
  const k = ((v % 3) + 3) % 3;
  const p = PAL[k]!;
  const id = (n: string) => `farm-${n}-${k}`;
  const trees: ReadonlyArray<readonly [number, number, number]> = [
    [40, 238, 10],
    [62, 236, 8],
    [210, 226, 9],
    [228, 228, 7],
    [380, 236, 6],
    [470, 222, 8],
    [700, 234, 10],
    [724, 236, 7],
    [770, 230, 9],
  ];
  return (
    <g>
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="0.7" stopColor={p.sky[1]} />
          <stop offset="1" stopColor={p.sky[2]} />
        </linearGradient>
        <linearGradient id={id('ground')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.near[0]} />
          <stop offset="0.45" stopColor={p.near[1]} />
          <stop offset="1" stopColor={p.near[2]} />
        </linearGradient>
        <linearGradient id={id('haze')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[2]} stopOpacity="0" />
          <stop offset="1" stopColor={p.sky[2]} stopOpacity={k === 2 ? 0.7 : 0.45} />
        </linearGradient>
      </defs>
      {layer(
        layers,
        'sky',
        <>
          <rect width="800" height="600" fill={url(id('sky'))} />
          <g fill="#ffffff" opacity="0.4">
            <ellipse cx="140" cy="60" rx="130" ry="10" />
            <ellipse cx="200" cy="52" rx="60" ry="10" />
            <ellipse cx="600" cy="96" rx="170" ry="8" />
            <ellipse cx="520" cy="30" rx="80" ry="6" />
          </g>
        </>,
      )}
      {layer(
        layers,
        'far',
        <>
          <path d="M0 196 Q 120 168 260 186 T 520 176 T 800 190 V 260 H 0 Z" fill={p.far} />
          <path
            d="M0 212 Q 160 190 330 206 Q 470 220 600 198 Q 700 186 800 200 V 260 H 0 Z"
            fill={p.mid[0]}
          />
          <path d="M180 202 Q 260 196 330 206 L 300 236 L 160 232 Z" fill={p.mid[2]} />
          <path d="M470 212 Q 540 210 600 198 L 640 222 L 500 236 Z" fill={p.mid[1]} />
          <path d="M0 214 Q 60 206 120 210 L 110 236 L 0 240 Z" fill={p.mid[3]} />
          <path d="M620 204 Q 700 190 800 200 V 230 L 660 236 Z" fill={p.mid[2]} opacity="0.8" />
          <g fill="none" stroke={p.hedge} strokeWidth="2.4" strokeLinecap="round" opacity="0.85">
            <path d="M0 240 L 110 236 L 160 232 L 300 236 L 500 236 L 660 236 L 800 230" />
            <path
              d="M120 210 L 110 236 M330 206 L 300 236 M600 198 L 640 222 L 660 236"
              strokeWidth="1.6"
            />
          </g>
          <g fill={p.hedge}>
            {trees.map(([x, y, r], i) => (
              <ellipse key={i} cx={x} cy={y - r} rx={r} ry={r * 1.15} />
            ))}
          </g>
          {farmstead(k === 1 ? 180 : 600, 246, 0.9)}
          <rect x="0" y="180" width="800" height="72" fill={url(id('haze'))} />
        </>,
      )}
      {layer(
        layers,
        'ground',
        <>
          <path
            d={`M0 ${HZ - 6} Q 400 ${HZ - 14} 800 ${HZ - 4} V 600 H 0 Z`}
            fill={url(id('ground'))}
          />
          <path
            d={
              k === 1
                ? `M196 ${HZ - 6} Q 230 330 120 430 Q 30 520 40 600 H 330 Q 280 500 300 420 Q 320 330 212 ${HZ - 6} Z`
                : `M596 ${HZ - 6} Q 560 330 600 420 Q 640 520 560 600 H 800 Q 760 500 700 420 Q 630 330 612 ${HZ - 6} Z`
            }
            fill={p.track}
            opacity="0.9"
          />
          <g fill="none" stroke="#000" strokeOpacity="0.06" strokeLinecap="round">
            <path
              d="M30 300 q 60 -4 120 0 M380 290 q 50 -3 100 0 M220 360 q 90 -6 180 0"
              strokeWidth="1.5"
            />
            <path
              d="M480 420 q 110 -8 220 0 M60 470 q 130 -10 260 0 M300 560 q 160 -12 320 0"
              strokeWidth="2.5"
            />
          </g>
          <g fill="#fff" fillOpacity="0.07">
            <path d="M0 330 Q 200 300 420 330 T 800 320 V 350 Q 600 340 420 352 T 0 352 Z" />
            <path d="M0 470 Q 220 440 450 470 T 800 460 V 500 Q 600 486 450 500 T 0 504 Z" />
          </g>
        </>,
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ objects */

const wheel = (cx: number, cy: number, r: number, hub: string) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill={TYRE} />
    <circle
      cx={cx}
      cy={cy}
      r={r}
      fill="none"
      stroke="#000"
      strokeOpacity="0.45"
      strokeWidth={r * 0.14}
      strokeDasharray={`${r * 0.18} ${r * 0.14}`}
    />
    <circle cx={cx} cy={cy} r={r * 0.58} fill={hub} />
    <circle cx={cx} cy={cy} r={r * 0.58} fill={url(DEFS.sphere)} />
    <circle cx={cx} cy={cy} r={r * 0.16} fill="#3a3835" />
  </g>
);

const tractor: DrawFn = ({ c, a, d, v }) => {
  const hood =
    v === 1 ? 'M-12 -2 H 40 Q 47 0 47 8 V 26 H -12 Z' : 'M-6 0 H 40 Q 46 2 46 10 V 26 H -6 Z';
  const guard = 'M-50 22 A 28 28 0 0 1 6 22 H 1 A 23 23 0 0 0 -45 22 Z';
  return (
    <g>
      {shadow(50, 0, 47, 5)}
      <rect x="-20" y="18" width="52" height="12" fill="#3a3835" />
      {wheel(30, 34, 14, a)}
      <path d={hood} fill={c} />
      {shade(hood)}
      <path d="M44 8 V 24" stroke="#26282a" strokeWidth="2" strokeDasharray="1.6 1.6" />
      <rect x={v === 1 ? 26 : 30} y="-22" width="3" height="24" fill="#3a3835" />
      {v === 1 ? (
        <g>
          <path d="M-36 -6 H -20 V 4 H -36 Z" fill="#33302c" />
          <path d="M-14 -18 L -6 -4" stroke="#33302c" strokeWidth="2.4" />
          <ellipse
            cx="-14"
            cy="-18"
            rx="6"
            ry="1.8"
            fill="none"
            stroke="#33302c"
            strokeWidth="1.6"
          />
        </g>
      ) : (
        <g>
          <path d="M-42 -46 H 0 V 4 H -44 Z" fill={c} />
          <path d="M-38 -40 H -4 V -2 H -40 Z" fill="#7d9198" />
          <path d="M-38 -40 H -4 V -2 H -40 Z" fill={url(DEFS.sheen)} />
          <path d="M-22 -40 V -2" stroke={c} strokeWidth="2" />
          <path d="M-46 -48 H 4 V -43 H -46 Z" fill="#2f2d2a" />
          {shade('M-42 -46 H 0 V 4 H -44 Z', 'side')}
        </g>
      )}
      {wheel(-22, 22, 26, a)}
      <path d={guard} fill={c} />
      {shade(guard)}
      {d === 1 && (
        <g>
          <path
            d={
              v === 1
                ? 'M-38 -6 L -34 -16 H -22 L -20 -6 Z'
                : 'M-24 -48 h 8 v -5 a 4 4 0 0 0 -8 0 Z'
            }
            fill="#e0952e"
          />
        </g>
      )}
    </g>
  );
};

const trailer: DrawFn = ({ c, a, d, v }) => {
  const body = 'M-48 -8 H 40 V 22 H -48 Z';
  return (
    <g>
      {shadow(46, 0, 47, 5)}
      <path d="M38 22 L 50 30" stroke="#3a3835" strokeWidth="3" />
      <rect x="-40" y="22" width="76" height="6" fill="#33302c" />
      {v === 1 && (
        <g>
          <path d="M-46 -36 H -4 V -8 H -46 Z" fill={STRAW} />
          <path d="M-4 -36 H 38 V -8 H -4 Z" fill="#c9aa63" />
          <path d="M-26 -48 H 16 V -36 H -26 Z" fill="#dcc07f" />
          <path d="M-46 -36 H 38 V -8 H -46 Z M-26 -48 H 16 V -36 H -26 Z" fill={url(DEFS.grain)} />
          <path
            d="M-46 -26 H 38 M-46 -18 H 38 M-26 -42 H 16"
            stroke="#8a6a3a"
            strokeOpacity="0.35"
          />
        </g>
      )}
      <path d={body} fill={c} />
      <path d="M-48 2 H 40 M-48 12 H 40" stroke="#000" strokeOpacity="0.14" strokeWidth="1.2" />
      {shade(body)}
      <path d="M-48 -8 H 40 V -5 H -48 Z" fill={a} />
      {d === 1 && (
        <path
          d="M-48 -8 V -26 M-26 -8 V -26 M-4 -8 V -26 M18 -8 V -26 M40 -8 V -26 M-48 -26 H 40 M-48 -17 H 40"
          stroke="#5f5c58"
          strokeWidth="1.4"
          fill="none"
        />
      )}
      {wheel(-12, 34, 14, a)}
      {wheel(18, 34, 14, a)}
      <path
        d="M-30 22 A 16 16 0 0 1 2 22 M2 22 A 16 16 0 0 1 34 22"
        fill="none"
        stroke={c}
        strokeWidth="3"
      />
    </g>
  );
};

const hayBale: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    // Stack of small square bales.
    const front = 'M-46 14 H 0 V 48 H -46 Z M0 14 H 44 V 48 H 0 Z M-24 -20 H 22 V 14 H -24 Z';
    const top =
      'M-46 14 L -38 6 L -24 6 V 14 Z M22 6 H 50 L 44 14 H 22 Z M-24 -20 L -16 -28 H 30 L 22 -20 Z';
    const side = 'M44 14 L 50 6 V 40 L 44 48 Z M22 -20 L 30 -28 V 6 L 22 14 Z';
    return (
      <g>
        {shadow(50, 2, 47, 5)}
        <path d={front} fill={c} />
        <path d={front} fill={url(DEFS.grain)} />
        <path d={top} fill={c} />
        <path d={top} fill="#fff" opacity="0.22" />
        <path d={side} fill={c} />
        <path d={side} fill="#000" opacity="0.22" />
        <path d="M-46 25 H 44 M-46 37 H 44 M-24 -9 H 22 M-24 3 H 22" stroke={a} strokeWidth="1.3" />
        <path d="M0 14 V 48" stroke="#000" strokeOpacity="0.2" />
        {d === 1 && <path d="M-46 48 q 8 -6 14 0 q 4 -5 10 0 Z" fill={c} />}
      </g>
    );
  }
  if (v === 2) {
    // Round bale stood on its end.
    const side = 'M-38 -16 V 38 A 38 10 0 0 0 38 38 V -16 Z';
    return (
      <g>
        {shadow(44, 0, 46, 6)}
        <path d={side} fill={c} />
        <path d={side} fill={url(DEFS.side)} />
        <path d={side} fill={url(DEFS.grain)} />
        <path
          d="M-38 6 A 38 10 0 0 0 38 6 M-38 24 A 38 10 0 0 0 38 24"
          fill="none"
          stroke={a}
          strokeWidth="1.3"
        />
        <ellipse cx="0" cy="-16" rx="38" ry="10" fill={c} />
        <ellipse cx="0" cy="-16" rx="38" ry="10" fill="#fff" opacity="0.2" />
        <ellipse cx="0" cy="-16" rx="22" ry="5.5" fill="none" stroke="#000" strokeOpacity="0.12" />
        {d === 1 && (
          <path
            d="M-10 -18 q 10 -14 22 -2 q -12 4 -22 2 Z"
            fill={c}
            stroke="#000"
            strokeOpacity="0.15"
          />
        )}
      </g>
    );
  }
  const body = 'M-12 -36 L 34 -32 A 14 39 0 0 1 34 46 L -12 48 Z';
  return (
    <g>
      {shadow(46, 4, 46, 5)}
      <path d={body} fill={c} />
      {shade(body)}
      <path d={body} fill={url(DEFS.grain)} />
      <path
        d="M4 -35 A 14 41 0 0 1 4 47.5 M20 -33.5 A 14 40 0 0 1 20 47"
        fill="none"
        stroke={a}
        strokeWidth="1.3"
      />
      <ellipse cx="-12" cy="6" rx="34" ry="42" fill={c} />
      <ellipse cx="-12" cy="6" rx="34" ry="42" fill={url(DEFS.sphere)} />
      <path
        d="M-12 6 m -26 0 a 26 33 0 1 0 52 0 a 22 28 0 1 0 -44 0 a 16 21 0 1 0 32 0 a 10 13 0 1 0 -20 0"
        fill="none"
        stroke="#7a5a2a"
        strokeOpacity="0.3"
        strokeWidth="1.2"
      />
      {d === 1 && (
        <path
          d="M-40 48 q 10 -10 20 -2 q 8 -6 16 2 Z"
          fill={c}
          stroke="#000"
          strokeOpacity="0.15"
        />
      )}
    </g>
  );
};

const fence: DrawFn = ({ c, a, d, v }) => {
  const posts = [-46, -15, 15, 44];
  const top = (x: number) => -16 + (x + 46) * 0.12;
  const bot = (x: number) => 48 - (x + 46) * 0.1;
  const rail = (y0: number, y1: number, h: number) =>
    `M-48 ${y0} L 46 ${y1} L 46 ${y1 + h} L -48 ${y0 + h} Z`;
  const rails = (v === 1 ? [0] : [0, 18]).map((o) => rail(-10 + o, 2 + o * 0.85, 6));
  const low = rail(v === 1 ? 6 : 36, v === 1 ? 14 : 33, 6);
  return (
    <g>
      {shadow(50, 0, 46, 4)}
      {v === 1 && (
        <path
          d="M-46 8 L 44 15 M-46 20 L 44 24 M-46 32 L 44 33 M-36 6 V 44 M-26 6 V 43 M-6 8 V 42 M4 9 V 41 M24 11 V 40 M34 13 V 39"
          stroke={a}
          strokeWidth="0.8"
          strokeOpacity="0.8"
          fill="none"
        />
      )}
      {posts.map((x) => (
        <path
          key={x}
          d={`M${x - 3} ${top(x)} L ${x + 3} ${top(x) - 1} V ${bot(x)} H ${x - 3} Z`}
          fill={c}
        />
      ))}
      {rails.map((r, i) => (
        <path key={i} d={r} fill={c} />
      ))}
      {d === 1 ? (
        <path
          d="M-15 36 L 46 33 L 46 39 L -15 42 Z M-48 36 L -15 38 L -24 46 L -50 44 Z"
          fill={c}
        />
      ) : (
        <path d={low} fill={c} />
      )}
      <path d={`${rails.join(' ')} ${d === 1 ? '' : low}`} fill={url(DEFS.shade)} />
      {posts.map((x) => (
        <path
          key={x}
          d={`M${x + 1} ${top(x) - 0.5} L ${x + 3} ${top(x) - 1} V ${bot(x)} H ${x + 1} Z`}
          fill="#000"
          opacity="0.2"
        />
      ))}
      <path
        d={posts.map((x) => `M${x - 3} ${top(x)} L ${x + 3} ${top(x) - 1}`).join(' ')}
        stroke={a}
        strokeWidth="1.6"
      />
    </g>
  );
};

const gate: DrawFn = ({ c, a, d, v }) => {
  const bars = [-14, -2, 10, 22, 34];
  const w = v === 1 ? 3 : 4.5;
  return (
    <g>
      {shadow(50, 0, 47, 4)}
      <rect x="-48" y="-24" width="8" height="74" fill={WOOD_DARK} />
      <rect x="40" y="-24" width="8" height="74" fill={WOOD_DARK} />
      <path d="M-40 -24 H -48 V 50 H -40 Z M48 -24 H 40 V 50 H 48 Z" fill={url(DEFS.side)} />
      <g stroke={c} strokeWidth={w} strokeLinecap={v === 1 ? 'round' : 'butt'}>
        {bars.map((y) => (
          <path key={y} d={`M-40 ${y} H 40`} />
        ))}
        <path d="M-38 -16 V 38 M38 -16 V 38" strokeWidth={w * 1.3} />
        {v === 1 ? (
          <path d="M-4 -14 V 34 M18 -14 V 34" />
        ) : (
          <path d="M-38 34 L 36 -14 M-10 -14 V 34" />
        )}
      </g>
      <path
        d={bars.map((y) => `M-40 ${y + w / 2 - 0.6} H 40`).join(' ')}
        stroke="#000"
        strokeOpacity="0.2"
        strokeWidth="1.2"
      />
      <path d="M-44 -10 H -36 M-44 30 H -36 M36 4 H 44" stroke={a} strokeWidth="3" />
      {d === 1 && (
        <g>
          <rect x="-24" y="-12" width="30" height="14" fill="#f1ede3" />
          <path d="M-20 -7 H 2 M-20 -3 H -4" stroke="#3a3632" strokeWidth="1.2" />
        </g>
      )}
    </g>
  );
};

const waterTrough: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    const body = 'M-46 4 Q -46 -4 -36 -4 H 36 Q 46 -4 46 4 V 46 H -46 Z';
    return (
      <g>
        {shadow(50, 0, 47, 4)}
        <path d={body} fill={c} />
        {shade(body)}
        <path d={body} fill={url(DEFS.grain)} />
        <path d="M-38 -2 H 38 L 36 6 H -36 Z" fill={a} />
        <path d="M-38 -2 H 38 L 36 6 H -36 Z" fill={url(DEFS.sheen)} />
        <path
          d="M-30 20 q 6 -4 12 2 M14 30 q 8 -3 14 2"
          stroke="#000"
          strokeOpacity="0.15"
          fill="none"
        />
        {d === 1 && <path d="M-44 46 Q -40 34 -30 40 Q -22 32 -14 46 Z" fill="#5f7a40" />}
      </g>
    );
  }
  const front = 'M-46 2 H 30 V 40 H -46 Z';
  return (
    <g>
      {shadow(50, 0, 47, 5)}
      <path d="M-42 40 V 48 M26 40 V 48 M38 32 V 42" stroke="#4a4c4a" strokeWidth="3" />
      <path d="M-46 2 L -34 -8 H 44 L 30 2 Z" fill={c} />
      <path d="M-43 1 L -33 -6 H 40 L 29 1 Z" fill={a} />
      <path d="M-43 1 L -33 -6 H 40 L 29 1 Z" fill={url(DEFS.sheen)} />
      <path d={front} fill={c} />
      <path
        d="M-36 4 V 40 M-26 4 V 40 M-16 4 V 40 M-6 4 V 40 M4 4 V 40 M14 4 V 40 M24 4 V 40"
        stroke="#000"
        strokeOpacity="0.08"
        strokeWidth="2"
      />
      {shade(front)}
      <path d="M30 2 L 44 -8 V 30 L 30 40 Z" fill={c} />
      <path d="M30 2 L 44 -8 V 30 L 30 40 Z" fill="#000" opacity="0.2" />
      <path
        d="M-46 2 H 30 L 44 -8"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.4"
        strokeWidth="1.6"
      />
      {d === 1 && <path d="M18 -16 H 40 V -6 H 18 Z" fill="#6f7372" />}
    </g>
  );
};

const milkChurn: DrawFn = ({ c, a, d, v }) => {
  const body =
    v === 1
      ? 'M-22 48 L -24 4 Q -24 -6 -10 -12 V -20 H 10 V -12 Q 24 -6 24 4 L 22 48 Z'
      : 'M-18 48 L -20 -4 Q -20 -12 -9 -18 V -36 H 9 V -18 Q 20 -12 20 -4 L 18 48 Z';
  const lidY = v === 1 ? -20 : -36;
  return (
    <g>
      {shadow(d === 1 ? 40 : 24, d === 1 ? 10 : 0, 47, 4)}
      <path d={body} fill={c} />
      {shade(body, 'side')}
      <path d={body} fill={url(DEFS.sheen)} />
      <path
        d={`M-21 40 H 21 V 44 H -21 Z M-21 ${v === 1 ? 6 : 0} H 21 V ${v === 1 ? 10 : 4} H -21 Z`}
        fill={a}
        opacity="0.85"
      />
      <path
        d={
          v === 1
            ? 'M-16 -8 q -8 0 -10 8 M16 -8 q 8 0 10 8'
            : 'M-14 -14 q -8 0 -10 8 M14 -14 q 8 0 10 8'
        }
        fill="none"
        stroke={a}
        strokeWidth="2.4"
      />
      {d === 1 ? (
        <g>
          <ellipse cx="0" cy={lidY} rx="9" ry="2.6" fill="#2a2826" />
          <ellipse cx="38" cy="45" rx="11" ry="3.6" fill={c} />
          <path
            d="M27 45 a 11 3.6 0 0 0 22 0 v 2 a 11 3.6 0 0 1 -22 0 Z"
            fill="#000"
            opacity="0.25"
          />
        </g>
      ) : (
        <g>
          <path d={`M-12 ${lidY} H 12 V ${lidY - 6} H -12 Z`} fill={c} />
          <path d={`M-12 ${lidY} H 12 V ${lidY - 6} H -12 Z`} fill={url(DEFS.side)} />
          <rect x="-3" y={lidY - 10} width="6" height="4" fill={a} />
        </g>
      )}
    </g>
  );
};

const wheelbarrow: DrawFn = ({ c, a, d, v }) => {
  const tray = 'M-34 -6 H 30 L 16 24 H -20 Z';
  return (
    <g>
      {shadow(48, 2, 47, 4)}
      <path
        d="M-28 30 L 48 -8 M12 20 L 18 48 M24 14 L 30 46"
        stroke={a}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="-34" cy="36" r="12" fill={TYRE} />
      <circle cx="-34" cy="36" r="5" fill="#8d9396" />
      <path d={tray} fill={c} />
      {shade(tray)}
      <path d="M-34 -6 H 30 L 26 0 H -30 Z" fill="#000" opacity={v === 1 ? 0 : 0.45} />
      {v === 1 && <path d="M-34 -6 Q -20 -22 0 -18 Q 18 -24 30 -6 Z" fill="#4e3d2e" />}
      <path d="M-34 -6 H 30" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.6" />
      <path d="M44 -6 L 50 -9" stroke="#26282a" strokeWidth="4" strokeLinecap="round" />
      {d === 1 && (
        <g>
          <path d="M4 -8 L -12 -46" stroke={WOOD} strokeWidth="2.6" />
          <path d="M-16 -48 h 8" stroke={WOOD} strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
};

const scarecrow: DrawFn = ({ c, a, d, v }) => {
  const coat =
    'M-10 -20 L -44 -18 L -44 -8 L -16 -8 L -18 22 L 18 22 L 16 -8 L 44 -8 L 44 -18 L 10 -20 Z';
  return (
    <g>
      {shadow(14, 0, 47, 3)}
      <path d="M0 -26 V 50" stroke={WOOD} strokeWidth="4" />
      <path d="M-14 22 L -12 34 M14 22 L 12 34 M0 22 V 30" stroke={STRAW} strokeWidth="3" />
      <path d={coat} fill={c} />
      {shade(coat)}
      <path d={coat} fill={url(DEFS.grain)} />
      <path d="M0 -18 V 22" stroke="#000" strokeOpacity="0.25" />
      {v === 1 && <path d="M6 2 h 8 v 8 h -8 Z M-38 -17 h 6 v 7 h -6 Z" fill={a} opacity="0.8" />}
      <path
        d="M-44 -16 L -50 -18 M-44 -12 L -50 -10 M44 -16 L 50 -18 M44 -12 L 50 -10"
        stroke={STRAW}
        strokeWidth="2.2"
      />
      <ellipse cx="0" cy="-30" rx="10" ry="12" fill="#cdb98e" />
      <ellipse cx="0" cy="-30" rx="10" ry="12" fill={url(DEFS.sphere)} />
      <path d="M-9 -22 Q 0 -18 9 -22 M0 -42 V -19" stroke="#6b5a3d" strokeWidth="1.2" fill="none" />
      {v === 1 ? (
        <path d="M-12 -38 Q 0 -48 12 -40 L 16 -38 H -12 Z" fill={a} />
      ) : (
        <g fill={a}>
          <ellipse cx="0" cy="-39" rx="17" ry="3.4" />
          <path d="M-9 -39 Q -9 -50 0 -50 Q 9 -50 9 -39 Z" />
        </g>
      )}
      {d === 1 && (
        <g fill="#24221f">
          <path d="M30 -18 Q 34 -28 42 -26 L 46 -28 L 44 -24 Q 42 -18 36 -18 Z" />
          <path d="M30 -20 L 22 -16 L 30 -18 Z" />
        </g>
      )}
    </g>
  );
};

const CROWN = [
  'M-40 -4 Q -50 -26 -30 -34 Q -26 -50 -6 -48 Q 10 -54 24 -42 Q 46 -40 44 -18 Q 52 0 36 8 Q 20 18 0 12 Q -20 18 -34 8 Q -48 6 -40 -4 Z',
  'M-26 0 Q -38 -20 -24 -36 Q -22 -50 -4 -50 Q 14 -52 22 -38 Q 36 -22 26 0 Q 14 12 0 8 Q -16 12 -26 0 Z',
] as const;
const FRUIT = [
  [
    [-30, -10],
    [-14, -2],
    [6, 4],
    [22, -6],
    [34, -16],
    [-22, -30],
    [10, -24],
    [-4, -38],
    [28, -32],
    [-36, -22],
  ],
  [
    [-18, -8],
    [-6, 0],
    [12, -6],
    [18, -24],
    [-14, -28],
    [2, -36],
    [-20, -18],
    [8, -14],
  ],
] as const;

const fruitTree: DrawFn = ({ c, a, d, v }) => {
  const k = v % 2;
  const crown = CROWN[k]!;
  return (
    <g>
      {shadow(36, 4, 47, 5)}
      <path
        d="M-5 50 Q -3 20 -6 4 L -16 -8 M-4 6 L 8 -14 M-2 20 Q 4 6 16 -4"
        stroke="#5a4636"
        strokeWidth="3.4"
        fill="none"
      />
      <path d="M-6 50 Q -3 24 -4 4 H 4 Q 3 24 6 50 Z" fill="#5a4636" />
      <path d="M-6 50 Q -3 24 -4 4 H 4 Q 3 24 6 50 Z" fill={url(DEFS.side)} />
      <g transform="translate(0 4) scale(1.12)">
        <path d={crown} fill={c} />
        <path d={crown} fill={url(DEFS.side)} />
        <path d={crown} fill={url(DEFS.shade)} />
        <path d={crown} fill={url(DEFS.grain)} />
        <path
          d={
            k === 0
              ? 'M-30 -30 Q -20 -44 -4 -42 Q -18 -36 -22 -24 Z M6 -46 Q 22 -48 30 -36 Q 18 -40 8 -38 Z'
              : 'M-18 -36 Q -10 -48 4 -46 Q -8 -40 -12 -28 Z'
          }
          fill="#fff"
          opacity="0.16"
        />
        <path
          d={
            k === 0
              ? 'M-30 6 Q -10 16 0 10 Q 14 18 32 6 Q 14 12 0 4 Q -12 10 -30 6 Z'
              : 'M-22 0 Q -6 10 0 6 Q 12 10 22 0 Q 8 4 0 0 Q -10 4 -22 0 Z'
          }
          fill="#000"
          opacity="0.18"
        />
        <path d={dots(FRUIT[k]!, k === 0 ? 1.9 : 1.7)} fill={a} />
        <path
          d={dots(
            FRUIT[k]!.map(([x, y]) => [x - 0.6, y - 0.7] as const),
            0.6,
          )}
          fill="#fff"
          opacity="0.4"
        />
      </g>
      {d === 1 && (
        <g>
          <path d="M18 48 Q 22 42 30 42 Q 38 42 40 48 Z" fill="#8a6b4a" />
          <path
            d={dots(
              [
                [24, 41],
                [29, 40],
                [34, 41],
                [27, 38],
              ],
              2.2,
            )}
            fill={a}
          />
        </g>
      )}
    </g>
  );
};

const haystack: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    const mound = 'M-46 48 Q -46 10 -20 -10 Q 0 -24 20 -10 Q 46 10 46 48 Z';
    return (
      <g>
        {shadow(50, 0, 47, 5)}
        <path d={mound} fill={c} />
        {shade(mound, 'side')}
        <path d={mound} fill={url(DEFS.grain)} />
        <path
          d="M-30 20 q 10 -16 24 -18 M4 4 q 16 2 26 16 M-38 38 q 20 -14 40 -10 q 16 2 30 12"
          stroke="#7a5a2a"
          strokeOpacity="0.25"
          fill="none"
        />
        <path d="M-46 48 Q -30 40 -10 44 Q 10 38 30 44 Q 40 42 46 48 Z" fill={a} opacity="0.35" />
        {d === 1 && (
          <path
            d="M10 -16 L 26 -48 M24 -48 l 4 -2 M24 -48 l 2 -4 M24 -48 l 6 0"
            stroke="#4a4038"
            strokeWidth="1.8"
          />
        )}
      </g>
    );
  }
  const body = 'M-42 48 Q -46 8 -38 -6 H 38 Q 46 8 42 48 Z';
  const roof = 'M-44 -4 Q -22 -38 0 -48 Q 22 -38 44 -4 Q 0 4 -44 -4 Z';
  return (
    <g>
      {shadow(50, 0, 47, 5)}
      <path d={body} fill={c} />
      {shade(body, 'side')}
      <path d={body} fill={url(DEFS.grain)} />
      <path d={roof} fill={c} />
      <path d={roof} fill="#5a4a30" opacity="0.28" />
      {shade(roof, 'side')}
      <path
        d="M-30 -14 L -6 -46 M-10 -6 L 0 -48 M12 -6 L 2 -48 M32 -12 L 6 -46"
        stroke={a}
        strokeWidth="1.2"
      />
      <path d="M-44 -4 Q 0 6 44 -4" fill="none" stroke="#000" strokeOpacity="0.2" strokeWidth="2" />
      {d === 1 && (
        <path
          d="M24 48 L 40 -6 M34 48 L 48 -4 M27 38 H 37 M30 26 H 40 M34 14 H 43 M37 2 H 46"
          stroke={WOOD}
          strokeWidth="2"
        />
      )}
    </g>
  );
};

const vegCrate: DrawFn = ({ c, a, d, v }) => {
  const front = 'M-44 2 H 34 V 46 H -44 Z';
  const produce =
    v === 1
      ? dots(
          [
            [-36, -2],
            [-26, -4],
            [-16, -2],
            [-6, -4],
            [4, -2],
            [14, -4],
            [24, -2],
            [-30, -8],
            [-10, -8],
            [10, -8],
          ],
          6,
        )
      : dots(
          [
            [-36, -3],
            [-22, -4],
            [-8, -3],
            [6, -4],
            [20, -3],
            [32, -5],
            [-28, -11],
            [-14, -12],
            [0, -11],
            [14, -12],
            [26, -12],
          ],
          7,
        );
  return (
    <g>
      {shadow(50, 0, 47, 4)}
      <path d="M-44 2 L -34 -8 H 46 L 34 2 Z" fill="#3a2e24" />
      <path d={produce} fill={a} />
      <path d={produce} fill={url(DEFS.sphere)} />
      {v === 1 && (
        <path
          d="M-34 -14 l -4 -14 M-24 -16 l 2 -14 M-14 -14 l -2 -16 M-4 -16 l 4 -12 M6 -14 l -3 -16 M16 -16 l 3 -14"
          stroke="#5f7a3a"
          strokeWidth="2.4"
        />
      )}
      <path d={front} fill={c} />
      <path d="M-44 15 H 34 M-44 30 H 34" stroke="#000" strokeOpacity="0.25" strokeWidth="1.4" />
      {shade(front)}
      <path d="M34 2 L 46 -8 V 36 L 34 46 Z" fill={c} />
      <path d="M34 2 L 46 -8 V 36 L 34 46 Z" fill="#000" opacity="0.25" />
      {d === 1 && <rect x="-14" y="18" width="18" height="10" fill="#f2eee4" />}
    </g>
  );
};

const sack: DrawFn = ({ c, a, d, v }) => {
  const body =
    v === 1
      ? 'M-30 48 Q -40 20 -32 -14 Q -30 -26 -24 -28 H 24 Q 30 -26 32 -14 Q 40 20 30 48 Z'
      : 'M-30 48 Q -42 18 -30 -16 Q -20 -30 -8 -32 L -6 -44 H 6 L 8 -32 Q 20 -30 30 -16 Q 42 18 30 48 Z';
  return (
    <g>
      {shadow(38, 0, 47, 4)}
      <path d={body} fill={c} />
      {shade(body, 'side')}
      <path d={body} fill={url(DEFS.grain)} />
      <path d="M-36 6 Q 0 14 36 6 L 36 18 Q 0 26 -36 18 Z" fill={a} opacity="0.85" />
      {v === 1 ? (
        <g>
          <ellipse cx="0" cy="-27" rx="24" ry="5" fill="#cfb06a" />
          <ellipse cx="0" cy="-27" rx="24" ry="5" fill={url(DEFS.grain)} />
        </g>
      ) : (
        <path d="M-8 -34 H 8" stroke="#6b5a3d" strokeWidth="2.6" />
      )}
      <path
        d="M-20 -10 q 6 10 2 26 M14 -16 q -4 14 0 22"
        stroke="#000"
        strokeOpacity="0.12"
        fill="none"
      />
      {d === 1 && <path d="M26 48 Q 34 38 44 44 Q 48 46 48 48 Z" fill="#cfb06a" />}
    </g>
  );
};

const windPump: DrawFn = ({ c, a, d }) => {
  const blades = Array.from({ length: 14 }, (_, i) => {
    const t0 = (i / 14) * Math.PI * 2;
    const t1 = t0 + 0.3;
    const p = (t: number, r: number) =>
      `${(Math.cos(t) * r).toFixed(1)} ${(-30 + Math.sin(t) * r).toFixed(1)}`;
    return `M${p(t0, 5)} L ${p(t0, 18)} L ${p(t1, 18)} L ${p(t1, 5)} Z`;
  }).join(' ');
  return (
    <g>
      {shadow(26, 0, 48, 3)}
      <g stroke="#6a6d6b" strokeWidth="1.3" fill="none">
        <path d="M-18 48 L -3 -24 M18 48 L 3 -24 M-8 48 L -1 -24 M8 48 L 1 -24" strokeWidth="1.6" />
        <path d="M-15 34 L 13 20 L -10 8 L 9 -4 L -6 -14 M15 34 L -13 20 L 10 8 L -9 -4 L 6 -14" />
      </g>
      <path d="M2 -32 L 44 -40 V -22 L 2 -28 Z" fill={c} />
      <path d="M24 -36 H 40 V -26 H 24 Z" fill={a} opacity="0.7" />
      <path d={blades} fill={c} />
      <path d={blades} fill={url(DEFS.side)} />
      <circle cx="0" cy="-30" r="4.4" fill={a} />
      <path d="M-5 -24 H 5 V -20 H -5 Z" fill="#4a4c4a" />
      {d === 1 && (
        <g>
          <path d="M18 48 V 30 Q 30 26 42 30 V 48 Z" fill="#8d9396" />
          <path d="M18 48 V 30 Q 30 26 42 30 V 48 Z" fill={url(DEFS.side)} />
        </g>
      )}
    </g>
  );
};

const henHouse: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    const front = 'M-30 46 L 0 -10 L 30 46 Z';
    const side = 'M0 -10 L 36 -16 L 48 36 L 30 46 Z';
    return (
      <g>
        {shadow(48, 6, 46, 5)}
        <path d={side} fill={c} />
        <path d={side} fill="#000" opacity="0.18" />
        <path d="M6 -6 L 34 -11 M12 10 L 40 4 M18 26 L 44 22" stroke="#000" strokeOpacity="0.12" />
        <path d={front} fill={c} />
        {shade(front)}
        <path d="M-8 46 V 26 H 8 V 46 Z" fill="#2a2420" />
        <path d="M-30 46 L 0 -10 L 30 46" fill="none" stroke={a} strokeWidth="2.4" />
        <path d="M0 -12 L 36 -18" stroke={a} strokeWidth="2.4" />
        {d === 1 && <path d="M-8 46 L -26 50 H -10 L 8 46 Z" fill={WOOD} />}
      </g>
    );
  }
  const front = 'M-40 -8 H 22 V 26 H -40 Z';
  return (
    <g>
      {shadow(48, 4, 47, 5)}
      <path d="M-36 26 V 48 M16 26 V 48 M34 18 V 40" stroke="#5e4835" strokeWidth="3" />
      <path d={front} fill={c} />
      <path
        d="M-34 -8 V 26 M-26 -8 V 26 M-18 -8 V 26 M-10 -8 V 26 M-2 -8 V 26 M6 -8 V 26 M14 -8 V 26"
        stroke="#000"
        strokeOpacity="0.09"
      />
      {shade(front)}
      <path d="M22 -8 L 38 -18 V 18 L 22 26 Z" fill={c} />
      <path d="M22 -8 L 38 -18 V 18 L 22 26 Z" fill="#000" opacity="0.2" />
      <path d="M-46 -6 L -10 -30 L 26 -6 Z" fill={c} />
      <path d="M-48 -5 L -10 -32 L 26 -6 L 42 -18 L 6 -40 L -10 -32" fill="#3e3a36" />
      <path d="M-48 -5 L -10 -32 L 26 -6" fill="none" stroke={a} strokeWidth="2" />
      <path d="M-24 26 V 12 H -14 V 26 Z" fill="#2a2420" />
      <path d="M-24 26 L -36 48 H -28 L -14 26 Z" fill={WOOD} />
      {d === 1 && (
        <g>
          <path d="M-58 2 H -40 V 20 H -58 Z" fill={c} transform="translate(8 0)" />
          <path d="M-52 -2 L -32 0 V 4 L -52 2 Z" fill={a} />
        </g>
      )}
    </g>
  );
};

const CLOUDS = [
  'M-46 20 Q -50 4 -34 0 Q -34 -18 -16 -18 Q -8 -36 12 -30 Q 28 -36 34 -18 Q 50 -14 46 4 Q 50 18 40 22 Z',
  'M-48 16 Q -46 2 -30 4 Q -22 -12 -4 -8 Q 8 -24 26 -14 Q 44 -14 44 2 Q 52 14 40 18 Z',
  'M-44 14 Q -48 -2 -32 -4 Q -30 -26 -8 -22 Q 4 -44 24 -28 Q 42 -30 40 -10 Q 52 0 44 16 Z',
] as const;
const PUFFS = [
  'M-30 -12 Q -34 -30 -18 -30 Q -10 -40 2 -30 Q 6 -20 -6 -12 Z',
  'M-28 4 Q -32 -14 -16 -16 Q -6 -28 6 -18 Q 10 -6 -2 2 Z',
  'M10 -22 Q 10 -38 24 -38 Q 38 -38 38 -22 Q 34 -14 20 -14 Z',
] as const;
const cloud: DrawFn = ({ c, a, d, v }) => {
  const s = CLOUDS[v % CLOUDS.length]!;
  return (
    <g>
      <path d={s} fill={c} />
      <path d={s} fill={url(DEFS.shade)} />
      <path d="M-44 14 Q 0 6 44 14 Q 46 20 40 22 H -46 Q -48 18 -44 14 Z" fill={a} opacity="0.3" />
      {d === 1 && <path d={PUFFS[v % PUFFS.length]} fill={c} />}
      {d === 1 && <path d={PUFFS[v % PUFFS.length]} fill={url(DEFS.shade)} />}
    </g>
  );
};

const balloon: DrawFn = ({ c, a, d, v }) => {
  const env =
    'M0 -49 C 32 -49 40 -22 32 -4 Q 24 12 10 22 H -10 Q -24 12 -32 -4 C -40 -22 -32 -49 0 -49 Z';
  return (
    <g>
      <path d={env} fill={c} />
      {v === 1 ? (
        <path d="M-37 -14 H 37 Q 36 -6 33 -2 H -33 Q -36 -6 -37 -14 Z" fill={a} />
      ) : (
        <path
          d="M0 -49 C -14 -40 -14 0 -4 22 H 4 C 14 0 14 -40 0 -49 Z M0 -49 C -30 -40 -32 -6 -18 16 L -14 18 C -24 -2 -22 -40 0 -49 Z M0 -49 C 30 -40 32 -6 18 16 L 14 18 C 24 -2 22 -40 0 -49 Z"
          fill={a}
        />
      )}
      {d === 1 && <path d="M-30 -32 Q 0 -40 30 -32 L 28 -28 Q 0 -36 -28 -28 Z" fill={a} />}
      <path d={env} fill={url(DEFS.sphere)} />
      <path d="M-10 22 L -7 38 M10 22 L 7 38" stroke="#4a4038" strokeWidth="0.8" />
      <path d="M-8 38 H 8 L 7 48 H -7 Z" fill="#8a6b4a" />
      <path d="M-8 38 H 8 L 7 48 H -7 Z" fill={url(DEFS.grain)} />
    </g>
  );
};

const aircraft: DrawFn = ({ c, a, d, v }) => {
  const body = 'M-46 -6 Q -20 -10 18 -10 Q 34 -10 40 -2 Q 36 6 18 6 Q -20 4 -46 -2 Z';
  return (
    <g>
      <path d="M-46 -6 L -40 -24 H -32 L -26 -6 Z" fill={c} />
      <path d="M-42 -4 L -30 -4 L -36 4 Z" fill={c} opacity="0.85" />
      <path d={body} fill={c} />
      {shade(body)}
      <path d="M-44 -2 Q -10 2 36 0" stroke={a} strokeWidth="2.4" fill="none" />
      <path d="M6 -9 L 12 -16 H 22 L 26 -9 Z" fill="#40525c" />
      {v === 1 ? (
        <path d="M-6 2 L 26 2 L 20 8 H -2 Z" fill={c} />
      ) : (
        <g>
          <path d="M-8 -16 H 30 V -13 H -8 Z" fill={c} />
          <path d="M-8 -16 H 30 V -13 H -8 Z" fill="#000" opacity="0.12" />
          <path d="M10 -13 L 18 0" stroke="#4a4c4a" strokeWidth="1" />
        </g>
      )}
      <path d="M41 -12 V 8" stroke="#6a6d6b" strokeWidth="1.6" strokeOpacity="0.6" />
      <path d="M14 6 L 12 14 M24 4 L 26 14" stroke="#4a4c4a" strokeWidth="1" />
      <circle cx="12" cy="15" r="2.4" fill={TYRE} />
      <circle cx="26" cy="15" r="2.4" fill={TYRE} />
      {d === 1 && <path d="M-40 -24 L -36 -36 L -32 -24 Z" fill={a} />}
    </g>
  );
};

export const farmArt: ThemeArt = {
  backdrop,
  draw: {
    ...FIGURE_ART,
    tractor,
    trailer,
    'hay-bale': hayBale,
    fence,
    gate,
    'water-trough': waterTrough,
    'milk-churn': milkChurn,
    wheelbarrow,
    scarecrow,
    'fruit-tree': fruitTree,
    haystack,
    'veg-crate': vegCrate,
    sack,
    'wind-pump': windPump,
    'hen-house': henHouse,
    cloud,
    'hot-air-balloon': balloon,
    'light-aircraft': aircraft,
  },
};
