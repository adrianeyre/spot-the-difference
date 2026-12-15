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
const WOOD = '#a37a52';
const WOOD_DARK = '#6e5036';

/* ------------------------------------------------------------------ backdrop */

const SKY = [
  ['#9fc3d9', '#dfe9ea', '#f3efe4'],
  ['#c9b8b0', '#efd2b4', '#f6e3c8'],
  ['#b4c4cc', '#dde3e2', '#eceae2'],
] as const;
const SEA = [
  ['#3f7186', '#5d93a1', '#86b6b5'],
  ['#4f6a7c', '#7d8f93', '#b5a998'],
  ['#4e6f7c', '#6b8f98', '#97b3b0'],
] as const;
const SAND = [
  ['#d9c7a3', '#e4d3b0', '#d6bf94'],
  ['#d8bf98', '#e6cba2', '#cdb088'],
  ['#d3c4a6', '#ddd0b3', '#cbb995'],
] as const;

const SEA_TOP = [104, 112, 96];
const SHORE = 282;

/** Distant seaside town with a promenade along the far shore of the bay. */
function town(x0: number, base: number, v: number) {
  const fronts = ['#e9e1d4', '#d9cfc0', '#e8d6c2', '#cfd6d6', '#e3d9c7', '#d6c6b4', '#e7e2d8'];
  const houses = Array.from({ length: 26 }, (_, i) => {
    const w = 9 + ((i * 7) % 5);
    const h = 12 + ((i * 11) % 9) + (i % 6 === 2 ? 10 : 0);
    return { x: x0 + i * 10.5, w, h, f: fronts[(i + v) % fronts.length]! };
  });
  return (
    <g opacity="0.82">
      <path
        d={`M${x0 - 40} ${base} Q ${x0 + 40} ${base - 34} ${x0 + 120} ${base - 30} Q ${x0 + 220} ${base - 26} ${x0 + 300} ${base - 4} L ${x0 + 330} ${base} Z`}
        fill="#9fae9c"
      />
      {houses.map((h, i) => (
        <g key={i}>
          <rect x={h.x} y={base - 6 - h.h} width={h.w} height={h.h} fill={h.f} />
          <path
            d={`M${h.x - 0.5} ${base - 6 - h.h} l ${h.w / 2 + 0.5} -4 l ${h.w / 2 + 0.5} 4 Z`}
            fill="#8d8a86"
          />
          <rect x={h.x + 2} y={base - 2 - h.h} width={h.w - 4} height="1.4" fill="#7f8a92" />
          <rect x={h.x + 2} y={base + 3 - h.h} width={h.w - 4} height="1.4" fill="#7f8a92" />
        </g>
      ))}
      <rect x={x0 - 4} y={base - 6} width="290" height="6" fill="#cbc4b4" />
      <rect x={x0 - 4} y={base - 7.5} width="290" height="1" fill="#8a8f90" />
      {Array.from({ length: 10 }, (_, i) => (
        <rect key={i} x={x0 + i * 29} y={base - 16} width="0.9" height="9" fill="#6f7676" />
      ))}
    </g>
  );
}

function backdrop(v: number, layers?: BackdropTransform | null) {
  const k = ((v % 3) + 3) % 3;
  const [s0, s1, s2] = SKY[k]!;
  const [w0, w1, w2] = SEA[k]!;
  const [d0, d1, d2] = SAND[k]!;
  const top = SEA_TOP[k]!;
  const id = (n: string) => `beach-${n}-${k}`;
  // Wave crests get further apart as they come closer (perspective).
  const waves = Array.from(
    { length: 9 },
    (_, i) => top + 10 + (SHORE - top - 26) * ((i + 1) / 10) ** 1.6,
  );
  return (
    <g>
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s0} />
          <stop offset="0.75" stopColor={s1} />
          <stop offset="1" stopColor={s2} />
        </linearGradient>
        <linearGradient id={id('sea')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={w0} />
          <stop offset="0.55" stopColor={w1} />
          <stop offset="1" stopColor={w2} />
        </linearGradient>
        <linearGradient id={id('sand')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={d0} />
          <stop offset="0.35" stopColor={d1} />
          <stop offset="1" stopColor={d2} />
        </linearGradient>
        <radialGradient id={id('sun')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffaf0" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fffaf0" stopOpacity="0" />
        </radialGradient>
      </defs>
      {layer(
        layers,
        'sky',
        <>
          <rect width="800" height="600" fill={url(id('sky'))} />
          <ellipse
            cx={k === 1 ? 560 : 620}
            cy={k === 1 ? top - 22 : 40}
            rx="120"
            ry="70"
            fill={url(id('sun'))}
          />
          <g fill="#ffffff" opacity={k === 2 ? 0.5 : 0.35}>
            <ellipse cx="170" cy="38" rx="120" ry="9" />
            <ellipse cx="260" cy="30" rx="70" ry="10" />
            <ellipse cx="560" cy="62" rx="150" ry="7" />
            <ellipse cx="700" cy="20" rx="90" ry="8" />
          </g>
        </>,
      )}
      {layer(
        layers,
        'far',
        <>
          {k === 2 && (
            <g>
              <path
                d={`M560 ${top} Q 600 ${top - 40} 680 ${top - 46} Q 760 ${top - 50} 800 ${top - 40} V ${top + 40} H 560 Z`}
                fill="#b9bdb3"
              />
              <path
                d={`M560 ${top} Q 600 ${top - 40} 680 ${top - 46} Q 760 ${top - 50} 800 ${top - 40} V ${top - 30} Q 720 ${top - 38} 660 ${top - 32} Q 610 ${top - 26} 586 ${top} Z`}
                fill="#8fa287"
              />
              <rect x="716" y={top - 82} width="7" height="34" fill="#efece4" />
              <rect x="716" y={top - 72} width="7" height="5" fill="#b0503e" />
              <rect x="714" y={top - 86} width="11" height="5" fill="#4d5458" />
            </g>
          )}
          <rect x="0" y={top} width="800" height={SHORE - top + 20} fill={url(id('sea'))} />
          <rect x="0" y={top} width="800" height="1.2" fill="#ffffff" opacity="0.35" />
          {k !== 2 && town(k === 1 ? 470 : 0, top + 2, k)}
          {k === 1 && (
            <g fill="#5d5a57" opacity="0.75">
              <rect x="0" y={top + 26} width="300" height="5" />
              {Array.from({ length: 16 }, (_, i) => (
                <rect key={i} x={6 + i * 19} y={top + 31} width="1.6" height="12" />
              ))}
              <rect x="268" y={top + 14} width="30" height="12" />
              <path d={`M266 ${top + 14} l 17 -8 l 17 8 Z`} />
            </g>
          )}
          <g fill="#fffaf0" opacity="0.45">
            {Array.from({ length: 14 }, (_, i) => {
              const y = top + 6 + (SHORE - top - 30) * (i / 14) ** 1.4;
              const w = 8 + i * 4;
              return (
                <rect
                  key={i}
                  x={(k === 1 ? 560 : 620) - w / 2 + ((i * 37) % 23) - 11}
                  y={y}
                  width={w}
                  height={0.8 + i * 0.12}
                  rx="0.5"
                />
              );
            })}
          </g>{' '}
          <g stroke="#ffffff" fill="none" strokeLinecap="round">
            {waves.map((y, i) => (
              <path
                key={i}
                d={`M${-20 + ((i * 137) % 160)} ${y} q 60 -${1 + i * 0.4} 120 0 M${300 + ((i * 89) % 200)} ${y + 2} q 80 -${1 + i * 0.4} 160 0`}
                strokeWidth={0.6 + i * 0.25}
                opacity={0.25 + i * 0.03}
              />
            ))}
          </g>
        </>,
      )}
      {layer(
        layers,
        'ground',
        <>
          <path
            d={`M0 ${SHORE - 14} Q 200 ${SHORE - 20} 400 ${SHORE - 12} T 800 ${SHORE - 14} V ${SHORE + 4} H 0 Z`}
            fill="#e9efe9"
            opacity="0.75"
          />
          <path
            d={`M0 ${SHORE - 8} Q 220 ${SHORE - 14} 420 ${SHORE - 6} T 800 ${SHORE - 9} V 600 H 0 Z`}
            fill="#a89b84"
            opacity="0.8"
          />
          <path
            d={`M0 ${SHORE + 4} Q 240 ${SHORE - 2} 440 ${SHORE + 8} T 800 ${SHORE + 2} V 600 H 0 Z`}
            fill={url(id('sand'))}
          />
          <g fill="none" stroke="#b9a582" strokeLinecap="round">
            <path d="M30 340 q 90 -6 180 0" strokeWidth="1" opacity="0.5" />
            <path d="M420 322 q 120 -5 240 1" strokeWidth="0.9" opacity="0.45" />
            <path d="M120 420 q 140 -10 280 0" strokeWidth="1.4" opacity="0.4" />
            <path d="M520 470 q 160 -12 300 -2" strokeWidth="1.6" opacity="0.35" />
            <path d="M-20 540 q 180 -14 360 0" strokeWidth="2" opacity="0.3" />
          </g>
          <g fill="#8a7a5e" opacity="0.35">
            <path
              d={`M0 ${SHORE + 18} Q 200 ${SHORE + 10} 420 ${SHORE + 20} T 800 ${SHORE + 14} v 2 Q 600 ${SHORE + 24} 420 ${SHORE + 22} T 0 ${SHORE + 21} Z`}
            />
          </g>
        </>,
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ objects */

const parasol: DrawFn = ({ c, a, d, v }) => {
  const canopy =
    'M-47 -18 Q -40 -42 0 -49 Q 40 -42 47 -18 Q 35 -23 23.5 -18 Q 12 -23 0 -18 Q -12 -23 -23.5 -18 Q -35 -23 -47 -18 Z';
  return (
    <g>
      {shadow(32, v === 1 ? 10 : 4)}
      <g transform={v === 1 ? 'rotate(13 0 48)' : undefined}>
        <path d="M0 -46 V 49" stroke="#d8d2c4" strokeWidth="2.4" />
        <path d="M0 6 V 49" stroke="#9a9488" strokeWidth="2.6" />
        <path d="M-44 -18 Q 0 -6 44 -18 Q 0 -14 -44 -18 Z" fill={c} />
        <path d="M-44 -18 Q 0 -6 44 -18 Q 0 -14 -44 -18 Z" fill="#000" opacity="0.35" />
        <path d="M0 -14 L -30 -19 M0 -14 L 30 -19" stroke="#c8c2b4" strokeWidth="0.9" />
        <path d={canopy} fill={c} />
        <path
          d="M0 -49 Q -16 -38 -23.5 -18 M0 -49 V -18 M0 -49 Q 16 -38 23.5 -18"
          fill="none"
          stroke="#000"
          strokeOpacity="0.16"
          strokeWidth="0.9"
        />
        <path
          d="M0 -49 Q 16 -38 23.5 -18 Q 35 -23 47 -18 Q 40 -42 0 -49 Z"
          fill="#000"
          opacity="0.12"
        />
        {shade(canopy)}
        <path
          d="M-47 -18 Q -35 -23 -23.5 -18 Q -12 -23 0 -18 Q 12 -23 23.5 -18 Q 35 -23 47 -18 L 47 -15 Q 35 -20 23.5 -15 Q 12 -20 0 -15 Q -12 -20 -23.5 -15 Q -35 -20 -47 -15 Z"
          fill={a}
        />
        <circle cx="0" cy="-50" r="2.2" fill={a} />
        {d === 1 && (
          <g fill={a}>
            {[-41, -29, -18, -6, 6, 18, 29, 41].map((x) => (
              <path key={x} d={`M${x - 2.4} -15.5 h 4.8 l -2.4 5 Z`} />
            ))}
          </g>
        )}
      </g>
    </g>
  );
};

const deckchair: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    // Folding camping chair, three-quarter front view.
    const seat = 'M-26 -30 Q 0 -34 24 -30 L 26 6 Q 0 14 -28 6 Z';
    return (
      <g>
        {shadow(34)}
        <path
          d="M-30 48 L 26 2 M30 48 L -26 2 M-24 44 L 20 8 M24 44 L -20 8"
          stroke="#3d4245"
          strokeWidth="2.4"
        />
        <path d={seat} fill={c} />
        <path d="M-28 6 Q 0 14 26 6 L 30 18 Q 0 26 -32 18 Z" fill={c} />
        <path d="M-28 6 Q 0 14 26 6 L 30 18 Q 0 26 -32 18 Z" fill="#000" opacity="0.22" />
        {shade(seat)}
        <path d="M-34 -2 H -22 M22 -2 H 34" stroke={a} strokeWidth="5" strokeLinecap="round" />
        <path
          d="M-30 -2 V 18 M30 -2 V 18 M-26 -30 V 6 M24 -30 V 6"
          stroke="#3d4245"
          strokeWidth="2"
        />
        {d === 1 && <rect x="27" y="-6" width="6" height="9" rx="1.5" fill="#c9d1cf" />}
      </g>
    );
  }
  // Classic striped deckchair seen in three-quarter profile.
  const sling = 'M-30 -40 Q -18 8 28 4 L 42 -2 Q -4 2 -16 -46 Z';
  return (
    <g>
      {shadow(38, 2)}
      <g stroke={WOOD_DARK} strokeWidth="3" strokeLinecap="round">
        <path d="M-18 -46 L 34 42 M-22 42 L 14 2 M2 4 L 44 -2" />
      </g>
      <path d={sling} fill={c} />
      <path d="M-26 -41.5 Q -14 6 32 2.5 L 34 1.5 Q -12 5 -24 -42.5 Z" fill={a} />
      <path d="M-21 -43.5 Q -9 4 37 0.5 L 39 -0.5 Q -7 3 -19 -44.5 Z" fill={a} />
      {shade(sling, 'side')}
      <path
        d="M-30 -40 Q -18 8 28 4"
        fill="none"
        stroke="#000"
        strokeOpacity="0.2"
        strokeWidth="1.5"
      />
      <g stroke={WOOD} strokeWidth="3.2" strokeLinecap="round">
        <path d="M-33 -40 L 20 48 M-36 48 L 0 8 M-12 10 L 30 4 M-33 -40 L -16 -46" />
      </g>
      {d === 1 && (
        <g>
          <ellipse cx="10" cy="2" rx="13" ry="3.4" fill="#d6c08a" />
          <ellipse cx="10" cy="-1" rx="6.5" ry="4.5" fill="#d6c08a" />
          <path d="M3.6 -0.5 h 12.8" stroke="#3e3a35" strokeWidth="1.4" />
        </g>
      )}
    </g>
  );
};

const windbreak: DrawFn = ({ c, a, d, v }) => {
  const poles = v === 1 ? [-46, -22, 2, 24, 44] : [-46, -14, 14, 38];
  const top = (x: number) => -14 + (x + 46) * 0.2;
  const bot = (x: number) => 44 - (x + 46) * 0.1;
  const last = poles[poles.length - 1]!;
  const cloth = `M-46 ${top(-46)} L ${last} ${top(last)} L ${last} ${bot(last)} L -46 ${bot(-46)} Z`;
  return (
    <g>
      {shadow(48, -2, 45, 5)}
      <path d={cloth} fill={c} />
      <path
        d={`M-46 ${top(-46) + 5} L ${last} ${top(last) + 4} L ${last} ${top(last) + 9} L -46 ${top(-46) + 11} Z`}
        fill={a}
      />
      <path
        d={`M-46 ${bot(-46) - 12} L ${last} ${bot(last) - 10} L ${last} ${bot(last) - 6} L -46 ${bot(-46) - 7} Z`}
        fill={a}
      />
      {poles.slice(0, -1).map((x, i) => (
        <path
          key={x}
          d={`M${x} ${top(x)} Q ${(x + poles[i + 1]!) / 2} ${top(x) + 18} ${poles[i + 1]} ${top(poles[i + 1]!)} L ${poles[i + 1]} ${bot(poles[i + 1]!)} L ${x} ${bot(x)} Z`}
          fill="#000"
          opacity={0.05 + (i % 2) * 0.07}
        />
      ))}
      {shade(cloth)}
      {poles.map((x) => (
        <path
          key={x}
          d={`M${x} ${top(x) - 4} V ${bot(x) + 5}`}
          stroke={WOOD}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      ))}
      {d === 1 && (
        <path
          d={`M${poles[1]! - 2} ${top(poles[1]!) - 1} h 18 l 0 22 l -6 -2 l -4 3 l -4 -2 l -4 2 Z`}
          fill="#f0ebe1"
        />
      )}
    </g>
  );
};

const beachTowel: DrawFn = ({ c, a, d, v }) => {
  const towel = 'M-46 46 L 40 48 L 47 30 L -36 28 Z';
  return (
    <g>
      <path d="M-47 47.5 L 41 49.5 L 48 31 L 47 30 L 40 48 L -46 46 Z" fill="#000" opacity="0.12" />
      <path d={towel} fill={c} />
      {v === 0 ? (
        <g fill={a}>
          <path d="M-38 46.2 L -33 46.3 L -24 28.5 L -28.5 28.4 Z" />
          <path d="M-31 46.4 L -29 46.4 L -20 28.6 L -22 28.6 Z" />
          <path d="M28 47.7 L 33 47.8 L 40 29.8 L 35 29.7 Z" />
        </g>
      ) : (
        <path
          d="M-46 46 L 40 48 L 47 30 L -36 28 Z M-41 44 L 36.5 45.8 L 42 31.8 L -33 30.1 Z"
          fill={a}
          fillRule="evenodd"
        />
      )}
      {shade(towel, 'side')}
      <path
        d="M-10 34 q 14 3 30 1"
        fill="none"
        stroke="#000"
        strokeOpacity="0.12"
        strokeWidth="1.4"
      />
      {d === 1 && (
        <g fill="#2b2b2b">
          <ellipse cx="6" cy="40" rx="4.4" ry="2.4" />
          <ellipse cx="16" cy="40.3" rx="4.4" ry="2.4" />
          <path d="M10 39.6 h 2" stroke="#2b2b2b" strokeWidth="1" />
        </g>
      )}
    </g>
  );
};

const sunLounger: DrawFn = ({ c, a, d, v }) => {
  const back =
    v === 1 ? 'M-46 18 L -36 -6 L -28 -6 L -36 18 Z' : 'M-44 18 L -30 -24 L -22 -24 L -34 18 Z';
  const seat = 'M-40 14 L 46 14 L 48 22 L -42 22 Z';
  return (
    <g>
      {shadow(48, 2, 47, 5)}
      <g fill={a}>
        <rect x="-36" y="22" width="3.5" height="24" />
        <rect x="38" y="22" width="3.5" height="24" />
      </g>
      <g fill={a} opacity="0.75">
        <rect x="-28" y="22" width="3" height="20" />
        <rect x="44" y="20" width="3" height="20" />
      </g>
      <path d={back} fill={c} />
      {shade(back, 'side')}
      <path d={seat} fill={c} />
      <path d="M-40 14 L 46 14 L 47 17 L -41 17 Z" fill="#fff" opacity="0.25" />
      {shade(seat)}
      <path d="M-44 22 H 50" stroke={a} strokeWidth="3.4" />
      <path d={v === 1 ? 'M-34 6 L -22 22' : 'M-30 -8 L -16 22'} stroke={a} strokeWidth="2.2" />
      {d === 1 && (
        <g>
          <rect x="6" y="6" width="22" height="8" rx="3" fill="#f2efe8" />
          <path d="M8 10 h 18" stroke="#000" strokeOpacity="0.15" />
        </g>
      )}
    </g>
  );
};

const coolBox: DrawFn = ({ c, a, d, v }) => {
  const front = 'M-42 -6 H 30 V 46 H -42 Z';
  const side = 'M30 -6 L 44 -18 V 34 L 30 46 Z';
  return (
    <g>
      {shadow(46, 2, 46)}
      <path d={front} fill={c} />
      {shade(front)}
      <path d={side} fill={c} />
      <path d={side} fill="#000" opacity="0.22" />
      <path d="M-44 -6 L -30 -20 H 46 L 32 -6 Z" fill={a} />
      <path d="M-44 -6 H 32 V 2 H -44 Z" fill={a} />
      <path d="M32 -6 L 46 -20 V -12 L 32 2 Z" fill={a} />
      <path d="M32 -6 L 46 -20 V -12 L 32 2 Z" fill="#000" opacity="0.18" />
      {v === 1 ? (
        <path d="M-30 -14 Q 6 -42 40 -16" fill="none" stroke="#3c4246" strokeWidth="3" />
      ) : (
        <path d="M34 12 l 8 -7 v 10 l -8 7 Z" fill="#3c4246" opacity="0.8" />
      )}
      <rect x="-14" y="8" width="16" height="7" rx="1" fill="#fff" opacity="0.65" />
      {d === 1 && (
        <g>
          <rect x="-8" y="-30" width="9" height="15" rx="1.5" fill="#b5bec2" />
          <rect x="-8" y="-27" width="9" height="7" fill="#b13f35" />
        </g>
      )}
    </g>
  );
};

const bucketSpade: DrawFn = ({ c, a, d, v }) => {
  const tipped = v === 1;
  const bucket = tipped ? 'M-40 6 L -4 -6 L 4 42 L -34 46 Z' : 'M-34 -8 H 18 L 12 46 H -28 Z';
  return (
    <g>
      {shadow(44, 0, 46, 5)}
      <g transform="rotate(14 30 46)">
        <rect x="27.5" y="-46" width="5" height="62" rx="2" fill={WOOD} />
        <rect x="24" y="-48" width="12" height="4" rx="2" fill={WOOD} />
        <path d="M22 14 H 38 L 36 40 Q 30 48 24 40 Z" fill={a} />
        <path d="M22 14 H 38 L 36 40 Q 30 48 24 40 Z" fill={url(DEFS.side)} />
      </g>
      {tipped ? (
        <g>
          <ellipse
            cx="-38"
            cy="26"
            rx="6"
            ry="20"
            transform="rotate(-14 -38 26)"
            fill="#000"
            opacity="0.35"
          />
          <path d={bucket} fill={c} />
          {shade(bucket, 'side')}
          <path d="M-18 42 Q -30 36 -46 44 Q -44 48 -20 48 Z" fill="#cdb489" />
        </g>
      ) : (
        <g>
          <path d={bucket} fill={c} />
          {shade(bucket, 'side')}
          <ellipse cx="-8" cy="-8" rx="26" ry="6" fill={c} />
          <ellipse cx="-8" cy="-8" rx="23" ry="4.4" fill="#000" opacity="0.4" />
          <path d="M-34 -4 Q -8 -40 18 -4" fill="none" stroke="#3b3b3b" strokeWidth="1.4" />
          <path
            d="M-34 4 Q -8 10 18 4"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.35"
            strokeWidth="2"
          />
        </g>
      )}
      {d === 1 && (
        <path
          d={tipped ? 'M-6 44 q 8 -8 18 -2 q 6 4 4 6 Z' : 'M-30 -7 Q -8 -22 14 -7 Q -8 -2 -30 -7 Z'}
          fill="#d4bb8d"
        />
      )}
    </g>
  );
};

const sandcastle: DrawFn = ({ c, a, d, v }) => {
  const tower = (x: number, y: number, w: number, h: number) =>
    `M${x - w / 2} ${y} L ${x - w / 2 + 2} ${y - h} h ${w / 5 - 1} v -4 h ${w / 5} v 4 h ${w / 5 - 2} v -4 h ${w / 5} v 4 h ${w / 5 - 1} L ${x + w / 2} ${y} Z`;
  const mound = 'M-48 48 Q -44 26 -20 22 H 22 Q 44 26 48 48 Z';
  const towers =
    v === 1
      ? [tower(0, 26, 34, 44)]
      : [tower(-22, 28, 22, 26), tower(22, 28, 22, 26), tower(0, 24, 26, 38)];
  return (
    <g>
      {shadow(50, 0, 47, 5)}
      <path d={mound} fill={c} />
      {towers.map((t, i) => (
        <g key={i}>
          <path d={t} fill={c} />
          {shade(t, 'side')}
        </g>
      ))}
      {shade(mound)}
      <path d="M-30 40 h 60" stroke="#000" strokeOpacity="0.1" strokeWidth="2" />
      <path
        d="M0 -16 V -36"
        stroke="#5a4a3a"
        strokeWidth="1.2"
        transform={v === 1 ? 'translate(0 -6)' : undefined}
      />
      <path d={v === 1 ? 'M0 -42 l 14 4 l -14 4 Z' : 'M0 -36 l 14 4 l -14 4 Z'} fill={a} />
      {d === 1 && (
        <g fill="#f1e8dc">
          <path d="M-36 38 a 4 4 0 0 1 8 0 Z" />
          <path d="M-6 38 a 4 4 0 0 1 8 0 Z" />
          <path d="M24 38 a 4 4 0 0 1 8 0 Z" />
        </g>
      )}
    </g>
  );
};

const beachBall: DrawFn = ({ c, a, d }) => (
  <g>
    {shadow(34, 4, 47, 4)}
    <circle cx="0" cy="4" r="44" fill={c} />
    <path d="M-4 -40 Q -34 -10 -24 44 Q -18 0 -4 -40 Z" fill="#f5f1e8" />
    <path d="M-4 -40 Q 20 -12 18 46 Q 8 0 -4 -40 Z" fill={a} />
    <path d="M-4 -40 Q 30 -26 43 14 Q 26 -14 -4 -40 Z" fill="#f5f1e8" />
    {d === 1 && <path d="M-4 -40 Q -46 -24 -42 20 Q -30 -16 -4 -40 Z" fill={a} />}
    <circle cx="0" cy="4" r="44" fill={url(DEFS.sphere)} />
    <ellipse cx="-4" cy="-40" rx="5" ry="3" fill="#e9e4da" />
  </g>
);

const surfboard: DrawFn = ({ c, a, d, v }) => {
  const board =
    v === 1
      ? 'M0 -49 Q 17 -44 16 0 Q 15 40 10 50 H -10 Q -15 40 -16 0 Q -17 -44 0 -49 Z'
      : 'M0 -50 Q 14 -22 13 4 Q 12 40 8 50 H -8 Q -12 40 -13 4 Q -14 -22 0 -50 Z';
  return (
    <g transform="rotate(-8 0 50)">
      {shadow(18, 0, 48, 3)}
      <path d={board} fill={c} />
      <path
        d={
          v === 1
            ? 'M-16 0 Q -17 -44 0 -49 L 0 -44 Q -13 -40 -12.5 0 Z'
            : 'M-13 4 Q -14 -22 0 -50 L 0 -42 Q -10 -22 -9.5 4 Z'
        }
        fill={a}
      />
      <path
        d={
          v === 1
            ? 'M16 0 Q 17 -44 0 -49 L 0 -44 Q 13 -40 12.5 0 Z'
            : 'M13 4 Q 14 -22 0 -50 L 0 -42 Q 10 -22 9.5 4 Z'
        }
        fill={a}
      />
      <path d="M0 -46 V 48" stroke="#5a4636" strokeOpacity="0.5" strokeWidth="0.9" />
      {shade(board, 'side')}
      <path d={board} fill={url(DEFS.sheen)} />
      {d === 1 && <path d="M-6 -6 h 12 v 18 h -12 Z" fill="#2b2b2b" opacity="0.55" />}
    </g>
  );
};

const lifeguardChair: DrawFn = ({ c, a, d }) => {
  const back = 'M-13 -8 L -15 -42 H 15 L 13 -8 Z';
  return (
    <g>
      {shadow(40, 0, 47, 5)}
      <g stroke={c} strokeWidth="4" strokeLinecap="round">
        <path d="M-20 2 L -32 48 M20 2 L 32 48 M-12 4 L -18 44 M12 4 L 18 44" />
      </g>
      <g stroke={a} strokeWidth="2">
        <path d="M-29 34 H 29 M-30 34 L 16 10 M30 34 L -16 10 M-24 18 H 24" />
      </g>
      <g stroke={WOOD_DARK} strokeWidth="1.6">
        <path d="M14 2 L 30 48 M22 2 L 38 48 M18 14 h 9 M22 26 h 9 M26 38 h 9" />
      </g>
      <path d="M-28 0 H 28 V 5 H -28 Z" fill={c} />
      <path d="M-28 0 H 28 V 5 H -28 Z" fill="#000" opacity="0.2" />
      <path
        d="M-24 0 V -12 H 24 V 0 M-12 0 V -12 M12 0 V -12"
        fill="none"
        stroke={c}
        strokeWidth="2"
      />
      <path d={back} fill={c} />
      {shade(back, 'side')}
      <path d="M-15 -10 H 15 V -4 H -15 Z" fill={c} />
      <path d="M-15 -10 H 15 V -4 H -15 Z" fill="#000" opacity="0.15" />
      <path
        d="M-11 -34 H 11 M-11 -26 H 11 M-11 -18 H 11"
        stroke="#000"
        strokeOpacity="0.12"
        strokeWidth="1.2"
      />
      <path d="M-18 -4 V -22 H -11 M18 -4 V -22 H 11" fill="none" stroke={a} strokeWidth="2.4" />
      {d === 1 && (
        <g>
          <path d="M22 -50 V -12" stroke="#3a3a3a" strokeWidth="1.2" />
          <path d="M22 -50 h 14 v 5 h -14 Z" fill="#c7372f" />
          <path d="M22 -45 h 14 v 5 h -14 Z" fill="#e2bf33" />
        </g>
      )}
    </g>
  );
};

const beachHut: DrawFn = ({ c, a, d, v }) => {
  const walls = 'M-34 -12 H 34 V 42 H -34 Z';
  const roofFlat = v === 2;
  return (
    <g>
      {shadow(46, 0, 47, 5)}
      <path d="M-38 42 H 38 V 47 H -38 Z" fill="#7a7670" />
      <path d={walls} fill={c} />
      {roofFlat ? (
        <path d="M-34 -12 H 34 V -22 L -34 -14 Z" fill={c} />
      ) : (
        <path d="M-34 -12 L 0 -36 L 34 -12 Z" fill={c} />
      )}
      <g stroke="#000" strokeOpacity="0.1" strokeWidth="0.8">
        <path d="M-27 -14 V 42 M-20 -18 V 42 M-13 -24 V 42 M13 -24 V 42 M20 -18 V 42 M27 -14 V 42" />
      </g>
      {shade(walls)}
      {v === 1 ? (
        <g>
          <path d="M-16 -2 H 16 V 42 H -16 Z" fill="#2e2a26" />
          <path d="M-16 -2 L -28 2 V 42 L -16 42 Z" fill={c} />
          <path d="M16 -2 L 28 2 V 42 L 16 42 Z" fill={c} />
          <path d="M16 -2 L 28 2 V 42 L 16 42 Z" fill="#000" opacity="0.18" />
          <path d="M-8 24 L 4 14 M-6 42 L 2 24 L 10 42" stroke={WOOD} strokeWidth="2" />
        </g>
      ) : (
        <g>
          <path d="M-16 -2 H 16 V 42 H -16 Z" fill="#000" opacity="0.08" />
          <path
            d="M0 -2 V 42 M-16 -2 H 16 V 42 M-16 -2 V 42"
            fill="none"
            stroke={a}
            strokeWidth="2"
          />
          <circle cx="-3" cy="22" r="1.2" fill="#3a3a3a" />
          <circle cx="3" cy="22" r="1.2" fill="#3a3a3a" />
        </g>
      )}
      {roofFlat ? (
        <path d="M-38 -12 L 38 -24 V -20 L -38 -8 Z" fill="#4c5054" />
      ) : (
        <path d="M-40 -9 L 0 -40 L 40 -9 L 36 -8 L 0 -35 L -36 -8 Z" fill={a} />
      )}
      {!roofFlat && (
        <path d="M-36 -8 L 0 -35 L 36 -8" fill="none" stroke="#000" strokeOpacity="0.2" />
      )}
      {d === 1 && (
        <g>
          <circle cx="-25" cy="14" r="6.5" fill="none" stroke="#e8e3d8" strokeWidth="3.4" />
          <path
            d="M-25 7.5 v 3 M-25 17.5 v 3 M-31.5 14 h 3 M-21.5 14 h 3"
            stroke="#c4473a"
            strokeWidth="3.6"
          />
        </g>
      )}
    </g>
  );
};

const rowingBoat: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    // Upturned on timber chocks.
    const hull = 'M-48 30 Q -40 4 0 0 Q 40 2 48 26 Q 0 36 -48 30 Z';
    return (
      <g>
        {shadow(48, 0, 46, 5)}
        <rect x="-32" y="30" width="8" height="16" fill={WOOD_DARK} />
        <rect x="24" y="28" width="8" height="18" fill={WOOD_DARK} />
        <path d={hull} fill={c} />
        <path
          d="M-46 22 Q 0 -6 46 18"
          fill="none"
          stroke="#000"
          strokeOpacity="0.12"
          strokeWidth="1.2"
        />
        <path
          d="M-44 14 Q 0 -10 44 10"
          fill="none"
          stroke="#000"
          strokeOpacity="0.1"
          strokeWidth="1.2"
        />
        {shade(hull)}
        <path d="M-48 30 Q 0 36 48 26 L 48 30 Q 0 40 -48 34 Z" fill={a} />
        <path d="M-40 4 Q 0 -6 40 2" fill="none" stroke={WOOD_DARK} strokeWidth="2.4" />
        {d === 1 && <path d="M-6 6 h 14 v 6 h -14 Z" fill="#e9e3d3" opacity="0.9" />}
      </g>
    );
  }
  const hull = 'M-46 4 Q 0 14 48 -8 Q 44 22 30 34 Q 0 42 -38 34 Q -46 22 -46 4 Z';
  return (
    <g>
      {shadow(46, 0, 44, 6)}
      <path d="M-44 2 Q 0 -6 48 -10 Q 0 12 -44 2 Z" fill="#8a6748" />
      <path d="M-30 4 L -24 -2 M8 5 L 14 -4" stroke={WOOD} strokeWidth="4" />
      <path d="M-40 -4 L 34 6" stroke="#c7b08a" strokeWidth="2" />
      <path d={hull} fill={c} />
      {shade(hull)}
      <path d="M-46 4 Q 0 14 48 -8 L 48 -4 Q 0 18 -46 8 Z" fill={a} />
      <path
        d="M-40 26 Q 0 34 38 20"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.15"
        strokeWidth="2"
      />
      {d === 1 && <path d="M46 -6 Q 52 20 40 46" fill="none" stroke="#c9b98f" strokeWidth="1.6" />}
    </g>
  );
};

const ROCKS = [
  'M-48 48 Q -48 10 -22 -6 Q 2 -24 26 -10 Q 48 6 48 48 Z',
  'M-48 48 Q -40 0 -10 -18 Q 10 -30 22 -12 Q 30 6 46 20 Q 50 34 46 48 Z',
  'M-48 48 Q -44 24 -30 18 Q -26 -10 0 -14 Q 22 -16 30 6 Q 48 14 48 48 Z',
];
const rock: DrawFn = ({ c, a, d, v }) => {
  const r = ROCKS[v % ROCKS.length]!;
  return (
    <g>
      {shadow(50, 0, 47, 4)}
      <path d={r} fill={c} />
      {shade(r, 'side')}
      <path
        d="M-30 10 Q -14 -4 6 -4 M10 6 Q 20 14 22 30"
        fill="none"
        stroke="#000"
        strokeOpacity="0.15"
        strokeWidth="1.4"
      />
      <path d={r} fill={url(DEFS.grain)} opacity="0.6" />
      <path
        d="M-48 48 Q -40 36 -22 40 Q -6 34 6 42 Q 24 36 40 42 L 48 48 Z"
        fill={a}
        opacity="0.85"
      />
      {d === 1 && (
        <g fill="#d9d4c9">
          <path d="M-14 4 l 4 -5 l 4 5 Z" />
          <path d="M-4 10 l 4 -5 l 4 5 Z" />
          <path d="M8 -2 l 4 -5 l 4 5 Z" />
        </g>
      )}
    </g>
  );
};

const iceCreamSign: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    const sign = 'M-28 -46 H 28 V -6 H -28 Z';
    return (
      <g>
        {shadow(16, 0, 47, 3)}
        <rect x="-2" y="-8" width="4" height="56" fill="#5d5f60" />
        <path d={sign} fill={c} />
        {shade(sign)}
        <path d="M-26 -44 H 26 V -8 H -26 Z" fill="none" stroke={a} strokeWidth="1.4" />
        <path d="M-6 -26 L 0 -12 L 6 -26 Z" fill="#c89a5c" />
        <circle cx="0" cy="-30" r="6" fill={a} />
        {d === 1 && <circle cx="0" cy="-38" r="5" fill="#f4e6c3" />}
        <rect x="-20" y="-40" width="10" height="2" fill="#f4f1ea" />
        <rect x="10" y="-40" width="10" height="2" fill="#f4f1ea" />
      </g>
    );
  }
  const board = 'M-22 -46 H 22 L 30 46 H -30 Z';
  return (
    <g>
      {shadow(36, 0, 47, 4)}
      <path d="M-20 -46 H 24 L 36 44 H 30 Z" fill="#3a3632" />
      <path d={board} fill={c} />
      {shade(board)}
      <path d="M-18 -40 H 18 L 24 40 H -24 Z" fill="none" stroke={WOOD} strokeWidth="2" />
      <path d="M-6 -4 L 0 24 L 6 -4 Z" fill="#c89a5c" />
      <path d="M-5 -2 l 10 6 M-3 6 l 6 4" stroke="#8a6a45" strokeWidth="0.8" />
      <circle cx="0" cy="-10" r="8" fill={a} />
      {d === 1 && <circle cx="0" cy="-21" r="7" fill="#f4e6c3" />}
      <g fill="#f4f1ea" opacity="0.85">
        <rect x="-12" y="-34" width="24" height="3" />
        <rect x="-14" y="30" width="28" height="2.4" />
      </g>
    </g>
  );
};

const reflection = (w: number) => (
  <g>
    <ellipse cx="0" cy="47" rx={w} ry="3" fill="#1e3a48" opacity="0.25" />
    <path
      d={`M${-w} 46 q ${w / 2} 2 ${w} 0 q ${w / 2} -2 ${w} 0`}
      fill="none"
      stroke="#fff"
      strokeOpacity="0.55"
      strokeWidth="1.4"
    />
  </g>
);

const sailingBoat: DrawFn = ({ c, a, d, v }) => {
  const hullCol = v === 1 ? '#2b3a46' : v === 2 ? '#b8553f' : '#f1eee7';
  if (v === 2) {
    // Small dinghy with a single sail.
    const sail = 'M2 -40 Q 22 -4 24 34 H 2 Z';
    return (
      <g>
        {reflection(24)}
        <path d="M2 -42 V 36" stroke="#5d564d" strokeWidth="1.6" />
        <path d={sail} fill={c} />
        {shade(sail, 'side')}
        <path d="M-24 36 H 26 L 20 46 H -18 Z" fill={hullCol} />
        <path d="M-24 36 H 26 L 25 38 H -23 Z" fill="#fff" opacity="0.4" />
        <ellipse cx="-8" cy="32" rx="3.4" ry="4" fill="#2f3a44" />
        <circle cx="-8" cy="26" r="2.4" fill="#c99a75" />
        {d === 1 && <path d="M4 -10 H 14 L 16 -4 H 4 Z" fill={a} />}
      </g>
    );
  }
  const main = 'M0 -48 Q 10 -6 26 34 H 0 Z';
  const jib = 'M-2 -40 L -30 34 H -4 Z';
  return (
    <g>
      {reflection(40)}
      <path d="M0 -50 V 36" stroke="#4a4642" strokeWidth="1.6" />
      <path d="M0 30 H 30" stroke="#4a4642" strokeWidth="1.4" />
      <path d={main} fill={c} />
      {shade(main, 'side')}
      <path d={jib} fill={c} />
      <path d={jib} fill="#000" opacity="0.07" />
      <path d="M-38 36 H 42 Q 38 46 24 46 H -30 Q -36 44 -38 36 Z" fill={hullCol} />
      <path d="M-38 36 H 42 L 41 38.5 H -37.5 Z" fill={a} />
      {shade('M-38 36 H 42 Q 38 46 24 46 H -30 Q -36 44 -38 36 Z')}
      {d === 1 && <path d="M0 -50 l 10 3 l -10 3 Z" fill={a} />}
    </g>
  );
};

const motorBoat: DrawFn = ({ c, a, d, v }) => {
  const hull = 'M-46 20 H 44 Q 44 34 30 44 H -38 Q -46 36 -46 20 Z';
  return (
    <g>
      {reflection(44)}
      <path d="M-48 42 Q -60 44 -66 46 L -46 46 Z" fill="#fff" opacity="0.5" />
      {v === 1 ? (
        <g>
          <path d="M-30 20 V -16 H 2 V 20 Z" fill="#e9e5db" />
          {shade('M-30 20 V -16 H 2 V 20 Z', 'side')}
          <path d="M-26 -10 H -2 V -2 H -26 Z" fill="#2f3b44" />
          <path d="M-32 -20 H 4 V -16 H -32 Z" fill={a} />
          <path d="M18 20 V -26 M18 -20 L 38 14" stroke="#4a4642" strokeWidth="1.6" />
        </g>
      ) : (
        <g>
          <path d="M-30 20 L -24 2 H 6 L 20 20 Z" fill="#ece8df" />
          <path d="M-22 6 H 4 L 13 18 H -26 Z" fill="#33424c" />
          <path d="M-22 6 H 4 L 13 18 H -26 Z" fill={url(DEFS.sheen)} />
          <path d="M-30 20 L -24 2 H 6 L 20 20" fill="none" stroke={a} strokeWidth="1.2" />
        </g>
      )}
      <path d={hull} fill={c} />
      {shade(hull)}
      <path d="M-46 26 H 44 L 43 29 H -46 Z" fill={a} />
      {d === 1 && (
        <g>
          <path d="M-40 20 V 6" stroke="#4a4642" strokeWidth="1" />
          <path d="M-40 6 h 9 v 6 h -9 Z" fill="#b0453a" />
        </g>
      )}
    </g>
  );
};

const kite: DrawFn = ({ c, a, d, v }) => {
  const sail =
    v === 1 ? 'M-6 -40 L 44 -12 L -2 -4 L -40 -14 Z' : 'M-10 -46 L 22 -26 L 4 22 L -26 -12 Z';
  const tail = v === 1 ? 'M-2 -4 Q -12 14 2 28 Q 14 40 4 50' : 'M4 22 Q -8 34 6 42 Q 16 48 8 54';
  return (
    <g>
      <path
        d={v === 1 ? 'M-2 -4 L -46 50' : 'M4 22 L -46 50'}
        stroke="#3a3632"
        strokeOpacity="0.5"
        strokeWidth="0.6"
      />
      <path d={sail} fill={c} />
      {v === 1 ? (
        <path d="M-6 -40 L -2 -4 L -40 -14 Z" fill={a} />
      ) : (
        <path d="M-10 -46 L 22 -26 L -4 -14 Z" fill={a} />
      )}
      {shade(sail, 'side')}
      <path
        d={v === 1 ? 'M-6 -40 L -2 -4 M-40 -14 L 44 -12' : 'M-10 -46 L 4 22 M-26 -12 L 22 -26'}
        stroke="#3a3632"
        strokeOpacity="0.4"
        strokeWidth="0.9"
      />
      <path d={tail} fill="none" stroke="#3a3632" strokeOpacity="0.6" strokeWidth="0.8" />
      <g fill={a}>
        <path d={v === 1 ? 'M-9 10 l 8 -2 l -2 6 Z' : 'M-4 32 l 8 -2 l -2 6 Z'} />
        {d === 1 && <path d={v === 1 ? 'M4 28 l 8 -2 l -2 6 Z' : 'M8 42 l 8 -2 l -2 6 Z'} />}
        {d === 1 && <path d={v === 1 ? 'M-2 40 l 8 -2 l -2 6 Z' : 'M2 50 l 6 -2 l -1 4 Z'} />}
      </g>
    </g>
  );
};

const buoy: DrawFn = ({ c, a, d, v }) => {
  if (v === 1) {
    return (
      <g>
        {reflection(30)}
        <ellipse cx="0" cy="22" rx="28" ry="26" fill={c} />
        <ellipse cx="0" cy="22" rx="28" ry="26" fill={url(DEFS.sphere)} />
        <path d="M-28 30 Q 0 40 28 30" fill="none" stroke={a} strokeWidth="3" />
        <path d="M-4 -4 h 8 v -6 h -8 Z" fill="#7d8489" />
        {d === 1 && <path d="M-4 -10 q 4 -8 8 0" fill="none" stroke="#7d8489" strokeWidth="2.4" />}
        <path
          d="M-34 46 Q 0 42 34 46"
          stroke="#fff"
          strokeOpacity="0.6"
          strokeWidth="2"
          fill="none"
        />
      </g>
    );
  }
  const body = 'M-22 44 L -12 -10 H 12 L 22 44 Z';
  return (
    <g>
      {reflection(30)}
      <path d="M-2 -10 V -36" stroke="#4a4642" strokeWidth="2.4" />
      <path d="M-11 -36 H 11 L 0 -50 Z" fill={a} />
      <path d={body} fill={c} />
      <path d="M-18 24 H 18 L 19 32 H -19.5 Z" fill={a} />
      {shade(body, 'side')}
      <path d="M-28 44 H 28 V 48 H -28 Z" fill="#3a4044" />
      {d === 1 && <rect x="-4" y="-26" width="8" height="5" fill="#e8c547" />}
    </g>
  );
};

export const beachArt: ThemeArt = {
  backdrop,
  draw: {
    ...FIGURE_ART,
    parasol,
    deckchair,
    windbreak,
    'beach-towel': beachTowel,
    'sun-lounger': sunLounger,
    'cool-box': coolBox,
    'bucket-spade': bucketSpade,
    sandcastle,
    'beach-ball': beachBall,
    surfboard,
    'lifeguard-chair': lifeguardChair,
    'beach-hut': beachHut,
    'rowing-boat': rowingBoat,
    rock,
    'ice-cream-sign': iceCreamSign,
    'sailing-boat': sailingBoat,
    'motor-boat': motorBoat,
    kite,
    buoy,
  },
};
