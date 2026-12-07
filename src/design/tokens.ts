/**
 * Design tokens (PRD H6). The single source of truth: `tokens.css` is generated from these at
 * runtime by `applyTokens`, and components only ever reference the CSS custom properties.
 */
export const colors = {
  /** Warm off-white paper. */
  bg: '#f5f1e8',
  bgDeep: '#ebe4d6',
  surface: '#fdfbf7',
  surfaceAlt: '#f0ebe1',
  /** Deep green-black ink. */
  text: '#1c2420',
  textMuted: '#555e58',
  /** Pine: the one confident accent. */
  primary: '#1f5a47',
  primaryHover: '#174537',
  onPrimary: '#fbf8f1',
  /** Tonal pine tint for quieter actions. */
  secondary: '#e2eae4',
  onSecondary: '#1a4a3b',
  /** Muted brass for highlights. */
  accent: '#c8a45e',
  onAccent: '#1c2420',
  success: '#2e6a4b',
  onSuccess: '#fbf8f1',
  danger: '#9e3a2c',
  onDanger: '#fbf8f1',
  focus: '#1f6488',
  border: '#8a8477',
  /** Deep brass: 3:1 or better against every background, as a meaningful graphic (WCAG 1.4.11). */
  star: '#a27a2c',
  starEmpty: '#8f8676',
  locked: '#676760',
} as const;

export type ColorToken = keyof typeof colors;

/** Foreground/background pairs that must meet WCAG 2.2 AA (checked by tokens.test.ts). */
export const contrastPairs: Array<{ fg: ColorToken; bg: ColorToken; min: number; use: string }> = [
  { fg: 'text', bg: 'bg', min: 4.5, use: 'body text' },
  { fg: 'text', bg: 'bgDeep', min: 4.5, use: 'body text on deep background' },
  { fg: 'text', bg: 'surface', min: 4.5, use: 'card text' },
  { fg: 'text', bg: 'surfaceAlt', min: 4.5, use: 'alt card text' },
  { fg: 'textMuted', bg: 'bg', min: 4.5, use: 'secondary text' },
  { fg: 'textMuted', bg: 'surface', min: 4.5, use: 'secondary text on cards' },
  { fg: 'textMuted', bg: 'surfaceAlt', min: 4.5, use: 'secondary text on alt cards' },
  { fg: 'onPrimary', bg: 'primary', min: 4.5, use: 'primary button' },
  { fg: 'onPrimary', bg: 'primaryHover', min: 4.5, use: 'primary button hover' },
  { fg: 'onSecondary', bg: 'secondary', min: 4.5, use: 'secondary button' },
  { fg: 'onAccent', bg: 'accent', min: 4.5, use: 'accent button' },
  { fg: 'onSuccess', bg: 'success', min: 4.5, use: 'success badge' },
  { fg: 'onDanger', bg: 'danger', min: 4.5, use: 'danger button' },
  { fg: 'primary', bg: 'surface', min: 4.5, use: 'link text' },
  { fg: 'focus', bg: 'bg', min: 3, use: 'focus ring' },
  { fg: 'focus', bg: 'surface', min: 3, use: 'focus ring on cards' },
  { fg: 'border', bg: 'surface', min: 3, use: 'control borders' },
  { fg: 'border', bg: 'bg', min: 3, use: 'control borders on background' },
  { fg: 'locked', bg: 'surface', min: 4.5, use: 'locked level text' },
  { fg: 'starEmpty', bg: 'surface', min: 3, use: 'empty star glyph' },
  { fg: 'star', bg: 'bg', min: 3, use: 'filled star on the page' },
  { fg: 'star', bg: 'bgDeep', min: 3, use: 'filled star on the deep background' },
  { fg: 'star', bg: 'surface', min: 3, use: 'filled star on cards' },
  { fg: 'star', bg: 'surfaceAlt', min: 3, use: 'filled star on alt cards' },
  { fg: 'textMuted', bg: 'bgDeep', min: 4.5, use: 'secondary text on deep background' },
];

export const space = {
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '24px',
  6: '32px',
  7: '48px',
  8: '64px',
} as const;
export const radius = { sm: '6px', md: '10px', lg: '14px', pill: '999px' } as const;
export const shadow = {
  sm: '0 1px 2px rgba(28, 36, 32, 0.06), 0 1px 3px rgba(28, 36, 32, 0.05)',
  md: '0 1px 3px rgba(28, 36, 32, 0.06), 0 8px 24px rgba(28, 36, 32, 0.08)',
  lg: '0 2px 6px rgba(28, 36, 32, 0.06), 0 24px 56px rgba(28, 36, 32, 0.16)',
} as const;
export const font = {
  display: "'Fraunces Variable', 'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  body: "'Source Sans 3 Variable', system-ui, -apple-system, 'Segoe UI', sans-serif",
} as const;
export const typeScale = {
  xs: '0.8125rem',
  sm: '0.9375rem',
  md: '1.0625rem',
  lg: '1.25rem',
  xl: '1.625rem',
  '2xl': 'clamp(1.875rem, 4vw, 2.5rem)',
  '3xl': 'clamp(2.25rem, 6vw, 3.5rem)',
} as const;
/** Calm motion: gentle fades and eases, never bounce or overshoot. */
export const motion = {
  fast: '110ms',
  base: '200ms',
  slow: '360ms',
  easeOut: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  easeInOut: 'cubic-bezier(0.45, 0, 0.25, 1)',
} as const;

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

/** All tokens as CSS custom property declarations. */
export function tokenDeclarations(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(colors)) out[`--color-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(space)) out[`--space-${k}`] = v;
  for (const [k, v] of Object.entries(radius)) out[`--radius-${k}`] = v;
  for (const [k, v] of Object.entries(shadow)) out[`--shadow-${k}`] = v;
  for (const [k, v] of Object.entries(font)) out[`--font-${k}`] = v;
  for (const [k, v] of Object.entries(typeScale)) out[`--text-${k}`] = v;
  for (const [k, v] of Object.entries(motion)) out[`--motion-${kebab(k)}`] = v;
  return out;
}

/** Installs the tokens on :root. Called once at start-up, before first render. */
export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(tokenDeclarations())) root.style.setProperty(k, v);
}
