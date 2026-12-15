/**
 * Badge emblems as SVG path data in a 100 × 100 box centred on (50, 50), content within a
 * radius of about 34. The same data drives the embossed 3D emblem (extruded in three.js,
 * ADR-0006) and the flat 2D fallback (BG11), so both always show the same picture.
 *
 * Holes are drawn with the opposite winding (nonzero fill rule), which both SVG and the 3D
 * extrusion understand.
 */

export interface EmblemPart {
  d: string;
  /** Optional uniform scale about (cx, cy), applied before drawing. */
  scale?: number;
  dx?: number;
  dy?: number;
}

export type Emblem = readonly EmblemPart[];

const f = (n: number) => +n.toFixed(2);

/** Circle as two arcs; `hole` reverses the winding so it cuts out of an enclosing shape. */
export function circle(cx: number, cy: number, r: number, hole = false): string {
  const s = hole ? 0 : 1;
  return `M${f(cx - r)} ${f(cy)} A${r} ${r} 0 1 ${s} ${f(cx + r)} ${f(cy)} A${r} ${r} 0 1 ${s} ${f(cx - r)} ${f(cy)} Z`;
}

function ellipse(cx: number, cy: number, rx: number, ry: number, hole = false): string {
  const s = hole ? 0 : 1;
  return `M${f(cx - rx)} ${f(cy)} A${rx} ${ry} 0 1 ${s} ${f(cx + rx)} ${f(cy)} A${rx} ${ry} 0 1 ${s} ${f(cx - rx)} ${f(cy)} Z`;
}

/** Five-pointed star, point up. */
export function star(cx: number, cy: number, outer: number, inner = outer * 0.45): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`);
  }
  return `M${pts.join(' L')} Z`;
}

function ring(cx: number, cy: number, r: number, width: number): string {
  return `${circle(cx, cy, r)} ${circle(cx, cy, r - width, true)}`;
}

function sun(): string {
  const parts = [circle(50, 50, 13)];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const len = i % 2 === 0 ? 33 : 27;
    const w = 0.16;
    const p = (r: number, da: number) =>
      `${f(50 + r * Math.cos(a + da))} ${f(50 + r * Math.sin(a + da))}`;
    parts.push(`M${p(17, -w)} L${p(len, 0)} L${p(17, w)} Z`);
  }
  return parts.join(' ');
}

const BASE: Record<string, Emblem> = {
  leaf: [
    { d: 'M50 18 C72 28 80 54 63 72 C56 79 45 80 39 76 C28 62 30 38 50 18 Z' },
    { d: 'M40 74 L33 85 L37 87 L44 77 Z' },
  ],
  pine: [
    {
      d: 'M50 15 L64 37 L57 37 L71 56 L61 56 L76 76 L24 76 L39 56 L29 56 L43 37 L36 37 Z',
    },
    { d: 'M45 76 H55 V87 H45 Z' },
  ],
  mountain: [{ d: 'M14 78 L38 38 L48 52 L61 28 L86 78 Z' }, { d: circle(28, 26, 7) }],
  flame: [
    {
      d: 'M50 14 C59 29 73 38 71 58 C70 73 61 84 50 84 C39 84 29 74 29 60 C29 47 37 41 40 30 C46 39 46 47 50 52 C55 43 55 27 50 14 Z',
    },
  ],
  footprints: [
    { d: ellipse(38, 64, 8, 13) },
    { d: circle(31, 46, 3.2) },
    { d: circle(38, 44, 3.4) },
    { d: circle(45, 46, 3.2) },
    { d: ellipse(62, 42, 8, 13) },
    { d: circle(55, 24, 3.2) },
    { d: circle(62, 22, 3.4) },
    { d: circle(69, 24, 3.2) },
  ],
  flag: [
    { d: 'M30 16 H36 V86 H30 Z' },
    { d: 'M36 19 C49 12 58 28 74 21 V49 C58 56 49 40 36 47 Z' },
  ],
  compass: [{ d: ring(50, 50, 33, 6) }, { d: 'M50 22 L58 50 L50 78 L42 50 Z' }],
  lantern: [
    { d: 'M42 30 C42 17 58 17 58 30 L54 30 C54 22 46 22 46 30 Z' },
    { d: 'M38 30 H62 L66 37 H34 Z' },
    { d: `M37 39 H63 V70 H37 Z ${ellipse(50, 55, 6, 10, true)}` },
    { d: 'M35 72 H65 L61 79 H39 Z' },
  ],
  tower: [
    {
      d: 'M34 84 V40 H29 V22 H37 V29 H44 V22 H56 V29 H63 V22 H71 V40 H66 V84 Z M45 80 H55 V68 A5 5 0 0 0 45 68 Z',
    },
  ],
  crown: [
    { d: 'M20 70 L25 32 L38 51 L50 24 L62 51 L75 32 L80 70 Z' },
    { d: 'M22 74 H78 V83 H22 Z' },
  ],
  eye: [
    { d: `M14 50 C28 27 72 27 86 50 C72 73 28 73 14 50 Z ${circle(50, 50, 13, true)}` },
    { d: circle(50, 50, 7) },
  ],
  magnifier: [{ d: ring(43, 43, 22, 6) }, { d: 'M56 62 L62 56 L84 78 L78 84 Z' }],
  bolt: [{ d: 'M57 12 L27 56 H46 L40 88 L73 40 H53 Z' }],
  diamond: [{ d: 'M28 40 L39 24 H61 L72 40 L50 80 Z' }],
  constellation: [
    { d: star(20, 60, 9) },
    { d: star(34, 38, 9) },
    { d: star(50, 28, 11) },
    { d: star(66, 38, 9) },
    { d: star(80, 60, 9) },
    { d: 'M30 70 H70 V75 H30 Z' },
  ],
  target: [{ d: ring(50, 50, 34, 7) }, { d: ring(50, 50, 21, 6) }, { d: circle(50, 50, 7) }],
  coin: [{ d: ring(50, 50, 33, 5) }, { d: star(50, 51, 18) }],
  gem: [{ d: 'M50 16 L78 35 L67 80 H33 L22 35 Z' }],
  trophy: [
    {
      d: 'M32 20 H68 V34 C68 51 60 57 54 59 V67 H62 V76 H38 V67 H46 V59 C40 57 32 51 32 34 Z',
    },
    { d: 'M32 24 H22 C22 40 27 47 35 50 L36 45 C30 42 27 36 27 29 H32 Z' },
    { d: 'M68 24 H78 C78 40 73 47 65 50 L64 45 C70 42 73 36 73 29 H68 Z' },
    { d: 'M34 79 H66 V85 H34 Z' },
  ],
  sun: [{ d: sun() }],
};

/** "<base>-stars": the base emblem, smaller, beneath an arc of three stars (tier mastery). */
function withStars(base: Emblem): Emblem {
  return [
    ...base.map((p) => ({ ...p, scale: 0.68, dx: 0, dy: 10 })),
    { d: star(28, 24, 7) },
    { d: star(50, 15, 8) },
    { d: star(72, 24, 7) },
  ];
}

/**
 * A viewfinder's four corner brackets, within the emblem's radius of about 34 (the corners sit
 * at 24 √2 ≈ 34 from the centre): the mark of the Perspective badges (PRD 0002 PBG2).
 */
function viewfinder(): EmblemPart[] {
  const h = 24;
  const arm = 11;
  const t = 4.5;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const cx = 50 + sx! * h;
    const cy = 50 + sy! * h;
    // An L whose outer corner is (cx, cy), with its arms pointing back towards the centre.
    const x1 = cx - sx! * arm;
    const y1 = cy - sy! * arm;
    const xi = cx - sx! * t;
    const yi = cy - sy! * t;
    return { d: `M${cx} ${cy} H${f(x1)} V${f(yi)} H${f(xi)} V${f(y1)} H${cx} Z` };
  });
}

/** "<base>-view": the tier emblem, smaller, inside a viewfinder (Perspective tier completion). */
function withView(base: Emblem): Emblem {
  return [...viewfinder(), ...base.map((p) => ({ ...p, scale: 0.5 }))];
}

/**
 * "<base>-view-stars": the viewfinder, the tier emblem raised a little and three small stars
 * along the foot, between the lower brackets (Perspective tier mastery).
 */
function withViewStars(base: Emblem): Emblem {
  return [
    ...viewfinder(),
    ...base.map((p) => ({ ...p, scale: 0.42, dy: -6 })),
    { d: star(40, 67, 4.6) },
    { d: star(50, 67, 5.2) },
    { d: star(60, 67, 4.6) },
  ];
}

export const EMBLEMS: Record<string, Emblem> = {
  ...BASE,
  'leaf-stars': withStars(BASE.leaf!),
  'pine-stars': withStars(BASE.pine!),
  'mountain-stars': withStars(BASE.mountain!),
  'flame-stars': withStars(BASE.flame!),
  'leaf-view': withView(BASE.leaf!),
  'pine-view': withView(BASE.pine!),
  'mountain-view': withView(BASE.mountain!),
  'flame-view': withView(BASE.flame!),
  'leaf-view-stars': withViewStars(BASE.leaf!),
  'pine-view-stars': withViewStars(BASE.pine!),
  'mountain-view-stars': withViewStars(BASE.mountain!),
  'flame-view-stars': withViewStars(BASE.flame!),
};

/** SVG transform for a part (scale about the centre, then offset). */
export function partTransform(p: EmblemPart): string | undefined {
  if (!p.scale && !p.dx && !p.dy) return undefined;
  const s = p.scale ?? 1;
  const tx = 50 - 50 * s + (p.dx ?? 0);
  const ty = 50 - 50 * s + (p.dy ?? 0);
  return `matrix(${s} 0 0 ${s} ${f(tx)} ${f(ty)})`;
}
