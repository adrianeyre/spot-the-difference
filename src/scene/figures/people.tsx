import type { ReactNode } from 'react';
import { DEFS, HAIR_COLOURS, SKIN_TONES, type DrawFn } from '../types';
import { ell, f, limb, rell, type Pt } from './geom';

/**
 * People drawn from parametric parts: a spec per variant (body, pose, clothes, skin, hair) is
 * turned into joint positions, then into a handful of shaded paths. Figures face three-quarters
 * to the right, so the near arm and leg are on the right of the image.
 */

type Pose = 'stand' | 'walk' | 'bag' | 'phone' | 'cup' | 'pocket' | 'cane';
type Hair = 'short' | 'crop' | 'bald' | 'long' | 'bob' | 'bun' | 'pony' | 'curly';
type Top = 'jacket' | 'coat' | 'jumper' | 'tee' | 'dress';
type Bottom = 'trousers' | 'skirt' | 'shorts';
type Detail =
  'flatcap' | 'trilby' | 'beanie' | 'cap' | 'sunhat' | 'scarf' | 'crossbag' | 'backpack';

interface Spec {
  /** f = female proportions (narrower shoulders, wider hips). */
  sex: 'm' | 'f';
  /** Height in head-heights (7.5 adult, ~5.5 young child). */
  heads: number;
  /** Width multiplier for the body. */
  build: number;
  pose: Pose;
  skin: number;
  hair: number;
  style: Hair;
  top: Top;
  bottom: Bottom;
  detail: Detail;
  beard?: boolean;
  /** Forward lean of the upper body (older adults). */
  stoop?: number;
  /** Legs below a skirt/dress or shorts: tights colour, else bare skin. */
  tights?: boolean;
  shoes: string;
}

const SHOES = ['#2a2420', '#5a3a26', '#e6e2da', '#3b3a38', '#7a5a3e'] as const;
const HAT = ['#3b3936', '#6a5a46', '#8b8478', '#2c3442', '#d9ccb0'] as const;
const SCARF = ['#b8893a', '#7c2f33', '#4a5a6e', '#c9b9a0', '#3e5a48'] as const;
const LEATHER = ['#7a4e2c', '#3a2a22', '#a8875f', '#2f3236'] as const;

const S = (
  sex: Spec['sex'],
  build: number,
  pose: Pose,
  skin: number,
  hair: number,
  style: Hair,
  top: Top,
  bottom: Bottom,
  detail: Detail,
  shoes: number,
  extra: Partial<Spec> = {},
): Spec => ({
  sex,
  heads: 7.4,
  build,
  pose,
  skin,
  hair,
  style,
  top,
  bottom,
  detail,
  shoes: SHOES[shoes]!,
  ...extra,
});

/** 24 adults: men and women, young to old, slim to broad, in eight poses. */
export const ADULTS: readonly Spec[] = [
  S('m', 1, 'walk', 1, 0, 'short', 'jacket', 'trousers', 'flatcap', 0),
  S('f', 0.92, 'walk', 0, 3, 'long', 'coat', 'trousers', 'scarf', 1),
  S('m', 1.14, 'phone', 3, 0, 'short', 'jumper', 'trousers', 'backpack', 2),
  S('f', 0.9, 'cup', 4, 0, 'curly', 'jacket', 'skirt', 'crossbag', 0, { tights: true }),
  S('m', 1, 'cane', 0, 6, 'bald', 'coat', 'trousers', 'trilby', 1, { stoop: 2.2, heads: 7.1 }),
  S('f', 1.06, 'bag', 1, 5, 'bob', 'coat', 'skirt', 'scarf', 3, { stoop: 1.2, heads: 7.1 }),
  S('m', 0.92, 'walk', 5, 0, 'crop', 'tee', 'trousers', 'backpack', 2),
  S('f', 1, 'stand', 2, 1, 'pony', 'jumper', 'trousers', 'crossbag', 2),
  S('m', 1, 'bag', 2, 1, 'short', 'coat', 'trousers', 'scarf', 0),
  S('f', 0.95, 'phone', 0, 4, 'long', 'jacket', 'trousers', 'beanie', 3),
  S('m', 1.16, 'cup', 1, 2, 'short', 'jumper', 'trousers', 'cap', 2, { beard: true }),
  S('f', 0.9, 'walk', 3, 0, 'bun', 'tee', 'skirt', 'crossbag', 2),
  S('m', 1.15, 'pocket', 2, 5, 'bald', 'jumper', 'trousers', 'flatcap', 1, {
    stoop: 1,
    heads: 7.2,
  }),
  S('f', 0.9, 'bag', 5, 0, 'bun', 'coat', 'trousers', 'scarf', 0),
  S('m', 0.94, 'walk', 4, 0, 'crop', 'coat', 'trousers', 'scarf', 0),
  S('f', 0.95, 'cane', 0, 6, 'bob', 'jumper', 'trousers', 'sunhat', 4, { stoop: 1.6, heads: 7 }),
  S('m', 1, 'phone', 0, 7, 'short', 'tee', 'trousers', 'backpack', 2),
  S('f', 1, 'pocket', 1, 2, 'bob', 'coat', 'trousers', 'crossbag', 1),
  S('m', 1.04, 'walk', 3, 0, 'short', 'jacket', 'trousers', 'crossbag', 3, { beard: true }),
  S('f', 1.1, 'walk', 2, 1, 'long', 'dress', 'skirt', 'sunhat', 4),
  S('m', 0.92, 'cup', 1, 6, 'short', 'jacket', 'trousers', 'scarf', 1, { stoop: 1, heads: 7.2 }),
  S('f', 1, 'stand', 3, 7, 'pony', 'jacket', 'trousers', 'backpack', 2),
  S('m', 1.18, 'bag', 4, 0, 'bald', 'coat', 'trousers', 'beanie', 0, { beard: true }),
  S('f', 1, 'phone', 1, 3, 'bun', 'dress', 'skirt', 'scarf', 3, { tights: true }),
];

const C = (
  sex: Spec['sex'],
  heads: number,
  pose: Pose,
  skin: number,
  hair: number,
  style: Hair,
  top: Top,
  bottom: Bottom,
  detail: Detail,
  shoes: number,
): Spec => ({
  sex,
  heads,
  build: 0.95,
  pose,
  skin,
  hair,
  style,
  top,
  bottom,
  detail,
  shoes: SHOES[shoes]!,
  tights: bottom === 'skirt',
});

/** 12 children, from about five to twelve years old. */
export const CHILDREN: readonly Spec[] = [
  C('m', 5.6, 'walk', 0, 3, 'short', 'jacket', 'trousers', 'cap', 2),
  C('f', 5.8, 'stand', 2, 1, 'pony', 'jumper', 'skirt', 'backpack', 0),
  C('m', 6.2, 'walk', 4, 0, 'crop', 'tee', 'shorts', 'cap', 2),
  C('f', 5.5, 'walk', 1, 4, 'bob', 'coat', 'trousers', 'beanie', 1),
  C('m', 6.4, 'phone', 1, 2, 'short', 'jumper', 'trousers', 'backpack', 2),
  C('f', 6.5, 'stand', 3, 0, 'curly', 'tee', 'shorts', 'cap', 2),
  C('m', 5.7, 'stand', 5, 0, 'crop', 'coat', 'trousers', 'scarf', 0),
  C('f', 6, 'walk', 0, 3, 'long', 'jacket', 'trousers', 'backpack', 3),
  C('m', 6.6, 'pocket', 2, 1, 'short', 'jacket', 'trousers', 'beanie', 2),
  C('f', 5.6, 'stand', 4, 0, 'bun', 'dress', 'skirt', 'sunhat', 4),
  C('m', 6, 'cup', 3, 0, 'short', 'tee', 'shorts', 'backpack', 2),
  C('f', 6.3, 'cup', 1, 7, 'pony', 'coat', 'trousers', 'scarf', 1),
];

function drawPerson(s: Spec, c: string, a: string, d: 0 | 1): ReactNode {
  const H = 93;
  const T = 50 - H;
  const u = H / s.heads;
  const child = s.heads < 7;
  const k = s.build;
  const lean = s.stoop ?? 0;
  const skin = SKIN_TONES[s.skin % SKIN_TONES.length]!;
  const hairCol = HAIR_COLOURS[s.hair % HAIR_COLOURS.length]!;

  // Vertical landmarks.
  const legLen = H * (child ? 0.45 : 0.48);
  const crotch = 50 - legLen;
  const knee = crotch + legLen * 0.5;
  const shY = T + u * (child ? 1.2 : 1.32);
  const waistY = T + u * (child ? 2.45 : 2.85);

  // Half widths.
  const sw = u * (child ? 0.8 : s.sex === 'm' ? 0.96 : 0.82) * k;
  const ww = u * (child ? 0.66 : s.sex === 'm' ? 0.7 : 0.6) * k;
  const hw = u * (child ? 0.68 : s.sex === 'm' ? 0.72 : 0.84) * k;

  // Head (forward lean moves the head and shoulders right).
  const looking = s.pose === 'phone';
  const hx = u * 0.12 + lean * 1.3 + (looking ? u * 0.08 : 0);
  const hy = T + u * 0.52 + lean * 0.5 + (looking ? u * 0.08 : 0);
  const rx = u * (child ? 0.4 : 0.37);
  const ry = u * 0.5;
  const sx = lean; // shoulder shift

  // Legs.
  const thigh = u * (child ? 0.58 : 0.6) * Math.sqrt(k);
  const calf = u * 0.42 * Math.sqrt(k);
  const ankle = u * (s.bottom === 'trousers' ? 0.36 : 0.26);
  const hipY = crotch - u * 0.45;
  const foot = 50 - u * 0.28;
  let nearLeg: Pt[];
  let farLeg: Pt[];
  let nearShoe: string;
  let farShoe: string;
  const shoe = (x: number, y: number, deg: number) =>
    rell(x + u * 0.2, y + u * 0.08, u * 0.44, u * 0.17, deg);
  const walking = s.pose === 'walk' || s.pose === 'bag' || s.pose === 'cane';
  if (walking) {
    nearLeg = [
      [u * 0.18, hipY],
      [u * 0.62, knee],
      [u * 0.95, foot],
    ];
    farLeg = [
      [-u * 0.12, hipY],
      [-u * 0.32, knee + u * 0.08],
      [-u * 0.9, foot - u * 0.4],
    ];
    nearShoe = shoe(u * 0.95, foot, -12);
    farShoe = shoe(-u * 0.95, foot - u * 0.4, 32);
  } else {
    nearLeg = [
      [u * 0.36, hipY],
      [u * 0.36, knee],
      [u * 0.42, foot],
    ];
    farLeg = [
      [-u * 0.36, hipY],
      [-u * 0.34, knee],
      [-u * 0.34, foot],
    ];
    nearShoe = shoe(u * 0.42, foot, 0);
    farShoe = shoe(-u * 0.34, foot - u * 0.02, -4);
  }
  const legW = [thigh, calf, ankle];
  const legCol = s.bottom === 'trousers' ? a : s.tights ? a : skin;

  // Arms: shoulder → elbow → wrist.
  const nS: Pt = [sw * 0.78 + sx, shY + u * 0.36];
  const fS: Pt = [-sw * 0.78 + sx, shY + u * 0.36];
  let nearArm: Pt[];
  let farArm: Pt[];
  switch (s.pose) {
    case 'walk':
    case 'cane':
      nearArm = [nS, [nS[0] - u * 0.3, shY + u * 1.6], [nS[0] - u * 0.45, shY + u * 2.75]];
      farArm = [fS, [fS[0] + u * 0.6, shY + u * 1.5], [fS[0] + u * 1.15, shY + u * 2.5]];
      if (s.pose === 'cane')
        nearArm = [nS, [nS[0] + u * 0.45, shY + u * 1.5], [nS[0] + u * 0.95, shY + u * 2.5]];
      break;
    case 'bag':
      nearArm = [nS, [nS[0] + u * 0.08, shY + u * 1.55], [nS[0] + u * 0.12, shY + u * 2.8]];
      farArm = [fS, [fS[0] + u * 0.25, shY + u * 1.5], [fS[0] + u * 0.6, shY + u * 2.65]];
      break;
    case 'phone':
    case 'cup':
      nearArm = [nS, [nS[0] + u * 0.05, shY + u * 1.45], [nS[0] + u * 0.6, shY + u * 0.75]];
      farArm = [fS, [fS[0] - u * 0.05, shY + u * 1.5], [fS[0] + u * 0.05, shY + u * 2.7]];
      break;
    case 'pocket':
      nearArm = [nS, [nS[0] + u * 0.28, shY + u * 1.4], [nS[0] - u * 0.05, waistY + u * 0.55]];
      farArm = [fS, [fS[0] - u * 0.3, shY + u * 1.4], [fS[0] + u * 0.05, waistY + u * 0.55]];
      break;
    default:
      nearArm = [nS, [nS[0] + u * 0.3, shY + u * 1.5], [nS[0] + u * 0.32, shY + u * 2.75]];
      farArm = [fS, [fS[0] - u * 0.28, shY + u * 1.5], [fS[0] - u * 0.25, shY + u * 2.75]];
  }
  const armW = [u * 0.42 * Math.sqrt(k), u * 0.36 * Math.sqrt(k), u * 0.29];
  const hand = (arm: Pt[]) => {
    const [ex, ey] = arm[1]!;
    const [wx, wy] = arm[2]!;
    const len = Math.hypot(wx - ex, wy - ey) || 1;
    return ell(
      wx + ((wx - ex) / len) * u * 0.16,
      wy + ((wy - ey) / len) * u * 0.12,
      u * 0.13,
      u * 0.18,
    );
  };
  const handsHidden = s.pose === 'pocket';
  const sleeveCol = s.top === 'tee' ? skin : c;

  // Torso (top) outline: shoulders → right side → hem → left side.
  const long = s.top === 'coat' || s.top === 'dress';
  const hemY =
    s.top === 'coat'
      ? crotch + u * (child ? 0.9 : 1.25)
      : s.top === 'dress'
        ? knee + u * 0.15
        : s.top === 'tee'
          ? crotch - u * 0.3
          : crotch - u * 0.05;
  const hemW = long ? hw * (s.top === 'dress' ? 1.35 : 1.12) : hw * 0.98;
  const belly = k > 1.1 && !child ? u * 0.22 : 0;
  const chest = s.sex === 'f' && !child ? u * 0.12 : 0;
  const nk = u * 0.3; // half neck width
  const torso =
    `M${f(-nk + sx)} ${f(shY - u * 0.16)}` +
    `L${f(nk + sx)} ${f(shY - u * 0.16)}` +
    `Q${f(sw * 0.55 + sx)} ${f(shY - u * 0.05)} ${f(sw * 0.84 + sx)} ${f(shY + u * 0.16)}` +
    `Q${f(sw * 1.02 + sx)} ${f(shY + u * 0.3)} ${f(sw + sx)} ${f(shY + u * 0.62)}` +
    `Q${f(sw * 0.96 + sx * 0.6 + chest)} ${f(shY + u * 1.1)} ${f(ww + belly + sx * 0.3)} ${f(waistY)}` +
    `Q${f(hw + belly * 0.6)} ${f((waistY + hemY) / 2)} ${f(hemW)} ${f(hemY)}` +
    `Q0 ${f(hemY + u * 0.06)} ${f(-hemW)} ${f(hemY)}` +
    `Q${f(-hw)} ${f((waistY + hemY) / 2)} ${f(-ww * 0.95 + sx * 0.3)} ${f(waistY)}` +
    `Q${f(-sw * 0.96 + sx * 0.5)} ${f(shY + u * 1.1)} ${f(-sw + sx)} ${f(shY + u * 0.62)}` +
    `Q${f(-sw * 1.02 + sx)} ${f(shY + u * 0.3)} ${f(-sw * 0.84 + sx)} ${f(shY + u * 0.16)}` +
    `Q${f(-sw * 0.55 + sx)} ${f(shY - u * 0.05)} ${f(-nk + sx)} ${f(shY - u * 0.16)}Z`;
  // Placket / lapel / waist seam: a faint line that sells the garment.
  const seam =
    s.top === 'coat' || s.top === 'jacket'
      ? `M${f(sw * 0.22 + sx)} ${f(shY)}L${f(u * 0.3 + sx * 0.3)} ${f(hemY - u * 0.05)}M${f(sw * 0.22 + sx)} ${f(shY)}L${f(sw * 0.5 + sx)} ${f(shY + u * 0.7)}`
      : s.top === 'dress'
        ? `M${f(-ww)} ${f(waistY)}Q0 ${f(waistY + u * 0.12)} ${f(ww + belly)} ${f(waistY)}`
        : `M${f(-hw * 0.95)} ${f(hemY - u * 0.18)}L${f(hw * 0.95)} ${f(hemY - u * 0.18)}`;

  // Skirt over the legs; shorts cover the top half of each thigh.
  const upper = (leg: Pt[]): Pt[] => {
    const [h, k2] = [leg[0]!, leg[1]!];
    return [h, [h[0] + (k2[0] - h[0]) * 0.55, h[1] + (k2[1] - h[1]) * 0.55]];
  };
  const skirt =
    s.bottom === 'skirt' && s.top !== 'dress'
      ? `M${f(-ww)} ${f(waistY + u * 0.2)}L${f(ww)} ${f(waistY + u * 0.2)}L${f(hw * 1.3)} ${f(knee + u * 0.1)}Q0 ${f(knee + u * 0.25)} ${f(-hw * 1.25)} ${f(knee + u * 0.1)}Z`
      : s.bottom === 'shorts'
        ? `M${f(-hw)} ${f(waistY + u * 0.2)}L${f(hw)} ${f(waistY + u * 0.2)}L${f(hw)} ${f(crotch)}L${f(-hw)} ${f(crotch)}Z` +
          limb(upper(nearLeg), [thigh * 1.15, thigh * 1.1]) +
          limb(upper(farLeg), [thigh * 1.15, thigh * 1.1])
        : null;

  // Hair.
  const hairBack: Partial<Record<Hair, string>> = {
    long: `M${f(hx - rx * 1.05)} ${f(hy - ry * 0.3)}Q${f(hx - rx * 1.4)} ${f(hy + ry * 1.4)} ${f(hx - rx * 1.25)} ${f(shY + u * 0.9)}L${f(hx + rx * 0.45)} ${f(shY + u * 0.75)}Q${f(hx + rx * 0.6)} ${f(hy + ry)} ${f(hx + rx * 0.5)} ${f(hy)}Z`,
    bob: `M${f(hx - rx * 1.1)} ${f(hy - ry * 0.3)}Q${f(hx - rx * 1.35)} ${f(hy + ry * 0.9)} ${f(hx - rx * 1.05)} ${f(hy + ry * 1.05)}L${f(hx + rx * 0.55)} ${f(hy + ry * 0.95)}Q${f(hx + rx * 0.6)} ${f(hy + ry * 0.4)} ${f(hx + rx * 0.4)} ${f(hy)}Z`,
    curly: ell(hx - rx * 0.12, hy - ry * 0.12, rx * 1.38, ry * 1.12),
    bun: ell(hx - rx * 0.6, hy - ry * 0.85, rx * 0.48, rx * 0.44),
    pony: `M${f(hx - rx * 0.9)} ${f(hy - ry * 0.4)}Q${f(hx - rx * 1.7)} ${f(hy + ry * 0.2)} ${f(hx - rx * 1.25)} ${f(hy + ry * 1.7)}Q${f(hx - rx * 1.05)} ${f(hy + ry * 0.6)} ${f(hx - rx * 0.6)} ${f(hy - ry * 0.1)}Z`,
  };
  const cap = `M${f(hx - rx * 1.02)} ${f(hy + ry * 0.2)}C${f(hx - rx * 1.15)} ${f(hy - ry * 1.25)} ${f(hx + rx * 1.15)} ${f(hy - ry * 1.3)} ${f(hx + rx * 0.98)} ${f(hy - ry * 0.3)}Q${f(hx + rx * 0.4)} ${f(hy - ry * 0.68)} ${f(hx - rx * 0.3)} ${f(hy - ry * 0.45)}Q${f(hx - rx * 0.45)} ${f(hy + ry * 0.05)} ${f(hx - rx * 0.62)} ${f(hy + ry * 0.4)}Z`;
  const hairFront: Record<Hair, string> = {
    short: cap,
    crop: `M${f(hx - rx * 0.98)} ${f(hy + ry * 0.05)}C${f(hx - rx * 1.05)} ${f(hy - ry * 1.12)} ${f(hx + rx * 1.05)} ${f(hy - ry * 1.18)} ${f(hx + rx * 0.95)} ${f(hy - ry * 0.4)}Q${f(hx + rx * 0.3)} ${f(hy - ry * 0.75)} ${f(hx - rx * 0.4)} ${f(hy - ry * 0.5)}Q${f(hx - rx * 0.5)} ${f(hy)} ${f(hx - rx * 0.62)} ${f(hy + ry * 0.25)}Z`,
    bald: `M${f(hx - rx * 1.0)} ${f(hy - ry * 0.25)}Q${f(hx - rx * 1.08)} ${f(hy + ry * 0.45)} ${f(hx - rx * 0.62)} ${f(hy + ry * 0.5)}L${f(hx - rx * 0.45)} ${f(hy - ry * 0.05)}Q${f(hx - rx * 0.62)} ${f(hy - ry * 0.4)} ${f(hx - rx * 1.0)} ${f(hy - ry * 0.25)}Z`,
    long: `M${f(hx - rx * 1.05)} ${f(hy + ry * 0.3)}C${f(hx - rx * 1.2)} ${f(hy - ry * 1.3)} ${f(hx + rx * 1.15)} ${f(hy - ry * 1.3)} ${f(hx + rx)} ${f(hy - ry * 0.1)}Q${f(hx + rx * 0.5)} ${f(hy - ry * 0.75)} ${f(hx - rx * 0.1)} ${f(hy - ry * 0.55)}Q${f(hx - rx * 0.55)} ${f(hy)} ${f(hx - rx * 0.6)} ${f(hy + ry * 0.6)}Z`,
    bob: `M${f(hx - rx * 1.05)} ${f(hy + ry * 0.3)}C${f(hx - rx * 1.2)} ${f(hy - ry * 1.3)} ${f(hx + rx * 1.2)} ${f(hy - ry * 1.3)} ${f(hx + rx * 1.02)} ${f(hy - ry * 0.15)}Q${f(hx + rx * 0.4)} ${f(hy - ry * 0.55)} ${f(hx - rx * 0.2)} ${f(hy - ry * 0.6)}Q${f(hx - rx * 0.5)} ${f(hy)} ${f(hx - rx * 0.6)} ${f(hy + ry * 0.55)}Z`,
    bun: cap,
    pony: cap,
    curly: `M${f(hx - rx * 1.05)} ${f(hy + ry * 0.3)}C${f(hx - rx * 1.25)} ${f(hy - ry * 1.4)} ${f(hx + rx * 1.3)} ${f(hy - ry * 1.4)} ${f(hx + rx * 1.05)} ${f(hy - ry * 0.2)}Q${f(hx + rx * 0.5)} ${f(hy - ry * 0.5)} ${f(hx - rx * 0.2)} ${f(hy - ry * 0.45)}Q${f(hx - rx * 0.5)} ${f(hy)} ${f(hx - rx * 0.6)} ${f(hy + ry * 0.55)}Z`,
  };
  const showEar =
    s.style === 'short' ||
    s.style === 'crop' ||
    s.style === 'bald' ||
    s.style === 'pony' ||
    s.style === 'bun';

  // Face: two eyes and a mouth, barely there, turned towards the right.
  const eyeY = hy + ry * (looking ? 0.12 : 0.02);
  const face =
    ell(hx + rx * 0.22, eyeY, u * 0.05, u * 0.028) +
    ell(hx + rx * 0.72, eyeY, u * 0.045, u * 0.028) +
    `M${f(hx + rx * 0.85)} ${f(eyeY + ry * 0.1)}l${f(rx * 0.14)} ${f(ry * 0.3)}l${f(-rx * 0.16)} ${f(ry * 0.04)}Z`;

  // Accessories (the fine detail).
  const hatTop = hy - ry * 1.02;
  const hats: Partial<Record<Detail, string>> = {
    flatcap: `M${f(hx - rx * 1.08)} ${f(hy - ry * 0.05)}C${f(hx - rx * 1.2)} ${f(hatTop - ry * 0.2)} ${f(hx + rx * 0.9)} ${f(hatTop - ry * 0.25)} ${f(hx + rx * 1.05)} ${f(hy - ry * 0.45)}Q${f(hx + rx * 1.6)} ${f(hy - ry * 0.4)} ${f(hx + rx * 1.55)} ${f(hy - ry * 0.28)}L${f(hx + rx * 0.4)} ${f(hy - ry * 0.32)}Q${f(hx - rx * 0.4)} ${f(hy - ry * 0.25)} ${f(hx - rx * 1.08)} ${f(hy - ry * 0.05)}Z`,
    trilby: `M${f(hx - rx * 1.55)} ${f(hy - ry * 0.3)}Q${f(hx)} ${f(hy - ry * 0.62)} ${f(hx + rx * 1.6)} ${f(hy - ry * 0.42)}Q${f(hx + rx * 0.4)} ${f(hy - ry * 0.48)} ${f(hx + rx * 0.82)} ${f(hy - ry * 0.55)}L${f(hx + rx * 0.7)} ${f(hatTop - ry * 0.25)}Q${f(hx)} ${f(hatTop - ry * 0.05)} ${f(hx - rx * 0.8)} ${f(hatTop - ry * 0.25)}L${f(hx - rx * 0.92)} ${f(hy - ry * 0.48)}Z`,
    beanie: `M${f(hx - rx * 1.08)} ${f(hy - ry * 0.05)}C${f(hx - rx * 1.2)} ${f(hatTop - ry * 0.55)} ${f(hx + rx * 1.2)} ${f(hatTop - ry * 0.55)} ${f(hx + rx * 1.06)} ${f(hy - ry * 0.32)}L${f(hx + rx * 1.02)} ${f(hy - ry * 0.12)}Q${f(hx)} ${f(hy - ry * 0.3)} ${f(hx - rx * 1.08)} ${f(hy + ry * 0.12)}Z`,
    cap: `M${f(hx - rx * 1.06)} ${f(hy - ry * 0.1)}C${f(hx - rx * 1.15)} ${f(hatTop - ry * 0.35)} ${f(hx + rx * 1.1)} ${f(hatTop - ry * 0.35)} ${f(hx + rx * 1)} ${f(hy - ry * 0.42)}L${f(hx + rx * 1.85)} ${f(hy - ry * 0.3)}Q${f(hx + rx * 1.6)} ${f(hy - ry * 0.15)} ${f(hx + rx * 0.6)} ${f(hy - ry * 0.3)}Q${f(hx - rx * 0.3)} ${f(hy - ry * 0.25)} ${f(hx - rx * 1.06)} ${f(hy - ry * 0.1)}Z`,
    sunhat: `M${f(hx - rx * 2.0)} ${f(hy - ry * 0.15)}Q${f(hx)} ${f(hy - ry * 0.85)} ${f(hx + rx * 2.1)} ${f(hy - ry * 0.2)}Q${f(hx)} ${f(hy - ry * 0.2)} ${f(hx + rx * 0.85)} ${f(hy - ry * 0.55)}C${f(hx + rx * 0.9)} ${f(hatTop - ry * 0.4)} ${f(hx - rx * 0.9)} ${f(hatTop - ry * 0.4)} ${f(hx - rx * 0.88)} ${f(hy - ry * 0.55)}Q${f(hx - rx * 1.6)} ${f(hy - ry * 0.3)} ${f(hx - rx * 2.1)} ${f(hy - ry * 0.25)}Z`,
  };
  const hatCol = s.detail === 'sunhat' ? '#d6c193' : HAT[(s.skin + s.hair) % HAT.length]!;
  const accCol = (list: readonly string[]) => list[(s.skin * 3 + s.hair) % list.length]!;

  let detailBack: ReactNode = null;
  let detailFront: ReactNode = null;
  if (d === 1) {
    const hat = hats[s.detail];
    if (hat) {
      detailFront = <path d={hat} fill={hatCol} />;
    } else if (s.detail === 'scarf') {
      const sc = accCol(SCARF);
      detailFront = (
        <path
          d={`M${f(hx - rx * 0.95 + sx * 0.2)} ${f(shY - u * 0.25)}Q${f(hx)} ${f(shY + u * 0.15)} ${f(hx + rx * 0.95 + sx * 0.2)} ${f(shY - u * 0.25)}L${f(hx + rx * 0.9 + sx * 0.2)} ${f(shY + u * 0.15)}L${f(sw * 0.45 + sx)} ${f(shY + u * 1.9)}L${f(sw * 0.05 + sx)} ${f(shY + u * 1.85)}L${f(hx - rx * 0.1)} ${f(shY + u * 0.35)}Q${f(hx - rx)} ${f(shY + u * 0.2)} ${f(hx - rx * 0.95 + sx * 0.2)} ${f(shY - u * 0.25)}Z`}
          fill={sc}
        />
      );
    } else if (s.detail === 'crossbag') {
      const lc = accCol(LEATHER);
      detailFront = (
        <>
          <path
            d={`M${f(sw * 0.55 + sx)} ${f(shY - u * 0.02)}L${f(-hw * 0.9)} ${f(crotch - u * 0.6)}`}
            stroke={lc}
            strokeWidth={f(u * 0.12)}
            fill="none"
          />
          <path
            d={`M${f(-hw * 1.35)} ${f(crotch - u * 0.85)}h${f(u * 0.95)}q${f(u * 0.12)} 0 ${f(u * 0.12)} ${f(u * 0.12)}v${f(u * 0.62)}q0 ${f(u * 0.12)} ${f(-u * 0.12)} ${f(u * 0.12)}h${f(-u * 0.95)}q${f(-u * 0.1)} 0 ${f(-u * 0.1)} ${f(-u * 0.12)}v${f(-u * 0.62)}q0 ${f(-u * 0.12)} ${f(u * 0.1)} ${f(-u * 0.12)}Z`}
            fill={lc}
          />
        </>
      );
    } else if (s.detail === 'backpack') {
      const pc = accCol(['#3b4a3a', '#2c3442', '#6a4a36', '#8a7a5e', '#4a4a4e']);
      detailBack = (
        <path
          d={`M${f(-sw * 0.7 + sx)} ${f(shY + u * 0.1)}Q${f(-sw * 1.55 + sx)} ${f(shY + u * 0.2)} ${f(-sw * 1.45 + sx)} ${f(shY + u * 1.4)}L${f(-sw * 1.3 + sx * 0.5)} ${f(waistY + u * 0.45)}Q${f(-sw * 0.9)} ${f(waistY + u * 0.65)} ${f(-sw * 0.6)} ${f(waistY + u * 0.4)}Z`}
          fill={pc}
        />
      );
      detailFront = (
        <path
          d={`M${f(sw * 0.35 + sx)} ${f(shY - u * 0.05)}Q${f(sw * 0.75 + sx)} ${f(shY + u * 0.8)} ${f(sw * 0.55 + sx * 0.5)} ${f(waistY - u * 0.1)}`}
          stroke={pc}
          strokeWidth={f(u * 0.16)}
          fill="none"
          strokeLinecap="round"
        />
      );
    }
  }

  // Hand-held prop.
  let prop: ReactNode = null;
  const nw = nearArm[2]!;
  if (s.pose === 'phone') {
    prop = (
      <path d={rell(nw[0] + u * 0.12, nw[1] - u * 0.12, u * 0.24, u * 0.13, -60)} fill="#1d1f22" />
    );
  } else if (s.pose === 'cup') {
    prop = (
      <path
        d={`M${f(nw[0] - u * 0.05)} ${f(nw[1] - u * 0.45)}h${f(u * 0.36)}l${f(-u * 0.04)} ${f(u * 0.55)}h${f(-u * 0.28)}Z`}
        fill="#ece6da"
      />
    );
  } else if (s.pose === 'bag') {
    const bc = accCol(['#c9b48a', '#7a4e2c', '#2f3236', '#8a6a4a']);
    prop = (
      <path
        d={`M${f(nw[0] - u * 0.55)} ${f(nw[1] + u * 0.25)}h${f(u * 1.1)}l${f(u * 0.08)} ${f(u * 1.05)}h${f(-u * 1.26)}ZM${f(nw[0] - u * 0.3)} ${f(nw[1] + u * 0.25)}q${f(u * 0.3)} ${f(-u * 0.55)} ${f(u * 0.6)} 0`}
        fill={bc}
        stroke={bc}
        strokeWidth={f(u * 0.06)}
      />
    );
  } else if (s.pose === 'cane') {
    prop = (
      <path
        d={`M${f(nw[0] + u * 0.1)} ${f(nw[1])}L${f(nw[0] + u * 0.3)} 49.5M${f(nw[0] + u * 0.1)} ${f(nw[1])}q${f(-u * 0.1)} ${f(-u * 0.3)} ${f(-u * 0.35)} ${f(-u * 0.05)}`}
        stroke="#4a3426"
        strokeWidth={f(u * 0.09)}
        strokeLinecap="round"
        fill="none"
      />
    );
  }

  const farGeom = limb(farLeg, legW) + limb(farArm, armW);
  const nearHand = !handsHidden ? hand(nearArm) : '';
  const farHand = !handsHidden ? hand(farArm) : '';

  return (
    <g>
      <ellipse cx={u * 0.1} cy="49.5" rx={u * 1.6} ry={u * 0.3} fill={`url(#${DEFS.shadow})`} />
      {detailBack}
      {hairBack[s.style] && s.style !== 'bun' && <path d={hairBack[s.style]} fill={hairCol} />}
      <path d={limb(farLeg, legW)} fill={legCol} />
      <path d={farShoe} fill={s.shoes} />
      <path d={limb(farArm, armW)} fill={sleeveCol} />
      {farHand && <path d={farHand} fill={skin} />}
      <path d={farGeom} fill="#000" opacity="0.2" />
      <path d={limb(nearLeg, legW)} fill={legCol} />
      <path d={limb(nearLeg, legW)} fill={`url(#${DEFS.side})`} />
      <path d={nearShoe} fill={s.shoes} />
      {skirt && <path d={skirt} fill={a} />}
      <path
        d={`M${f(hx - u * 0.17)} ${f(hy + ry * 0.4)}L${f(hx + u * 0.15)} ${f(hy + ry * 0.4)}L${f(hx + u * 0.2 + sx * 0.1)} ${f(shY + u * 0.2)}L${f(hx - u * 0.22)} ${f(shY + u * 0.2)}Z`}
        fill={skin}
      />
      <path d={torso} fill={c} />
      <path d={torso} fill={`url(#${DEFS.side})`} />
      <path d={torso} fill={`url(#${DEFS.shade})`} />
      <path d={seam} stroke="#000" strokeOpacity="0.22" strokeWidth={f(u * 0.06)} fill="none" />
      {s.style === 'bun' && <path d={hairBack.bun} fill={hairCol} />}
      <path d={ell(hx, hy, rx, ry)} fill={skin} />
      <path d={ell(hx, hy, rx, ry)} fill={`url(#${DEFS.sphere})`} />
      <path d={face} fill="#2a1d16" opacity="0.4" />
      {s.beard && (
        <path
          d={`M${f(hx - rx * 0.55)} ${f(hy + ry * 0.1)}Q${f(hx - rx * 0.3)} ${f(hy + ry * 1.15)} ${f(hx + rx * 0.5)} ${f(hy + ry * 1.0)}Q${f(hx + rx * 0.95)} ${f(hy + ry * 0.75)} ${f(hx + rx * 0.95)} ${f(hy + ry * 0.3)}Q${f(hx + rx * 0.5)} ${f(hy + ry * 0.4)} ${f(hx + rx * 0.2)} ${f(hy + ry * 0.35)}Z`}
          fill={hairCol}
          opacity="0.9"
        />
      )}
      <path d={hairFront[s.style]} fill={hairCol} />
      {showEar && <path d={ell(hx - rx * 0.42, hy + ry * 0.08, rx * 0.16, ry * 0.2)} fill={skin} />}
      <path d={limb(nearArm, armW)} fill={sleeveCol} />
      <path d={limb(nearArm, armW)} fill={`url(#${DEFS.side})`} />
      {s.top === 'tee' && (
        <path d={limb([nearArm[0]!, nearArm[1]!], [armW[0]! * 1.1, armW[1]! * 1.15])} fill={c} />
      )}
      {prop}
      {nearHand && <path d={nearHand} fill={skin} />}
      {detailFront}
    </g>
  );
}

export const drawAdult: DrawFn = ({ c, a, d, v }) =>
  drawPerson(ADULTS[((v % ADULTS.length) + ADULTS.length) % ADULTS.length]!, c, a, d);

export const drawChild: DrawFn = ({ c, a, d, v }) =>
  drawPerson(CHILDREN[((v % CHILDREN.length) + CHILDREN.length) % CHILDREN.length]!, c, a, d);
