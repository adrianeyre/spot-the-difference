/**
 * The difficulty ramp listed level by level (PRD 0003 DR2, DR3): every parameter the generator
 * takes from the tunable constants, for each level of a mode. `pnpm scenegen:ramp` prints it.
 */
import { CATALOGUES } from './catalogue/index.ts';
import { introducedAt, levelRamp, LEVEL_COUNT } from './ramp.ts';
import type { DifferenceKind, Mode, ThemeId, TierId } from './types.ts';

export interface RampRow {
  mode: Mode;
  level: number;
  tier: TierId;
  theme: ThemeId;
  differences: number;
  objects: number;
  /** Smallest difference, as a percentage of the image width. */
  smallestPercent: number;
  /** Background busyness, 0 plain … 1 busy. */
  busyness: number;
  /** Extra clear ground between objects, as a multiple of their radii. */
  spacing: number;
  /** The difference kinds this level may use (DR3). */
  kinds: DifferenceKind[];
  /** The kinds that first appear at this level, in their easy form (DR3). */
  introduced: DifferenceKind[];
  parTimeSeconds: number;
}

export function rampRow(level: number, mode: Mode): RampRow {
  const r = levelRamp(level, mode);
  return {
    mode,
    level,
    tier: r.tier,
    theme: r.theme,
    differences: r.differences,
    objects: r.objects,
    smallestPercent: Math.round(r.minDifferenceFraction * 1000) / 10,
    busyness: r.busyness,
    spacing: r.spacing,
    kinds: Object.keys(r.kindWeights) as DifferenceKind[],
    introduced: introducedAt(level, CATALOGUES[r.theme].excludedKinds),
    parTimeSeconds: r.parTimeSeconds,
  };
}

/** Every level of a mode, 1 … 200. */
export function rampTable(mode: Mode): RampRow[] {
  return Array.from({ length: LEVEL_COUNT }, (_, i) => rampRow(i + 1, mode));
}

const COLUMNS = [
  ['mode', (r: RampRow) => r.mode],
  ['level', (r: RampRow) => String(r.level)],
  ['tier', (r: RampRow) => r.tier],
  ['theme', (r: RampRow) => r.theme],
  ['differences', (r: RampRow) => String(r.differences)],
  ['objects', (r: RampRow) => String(r.objects)],
  ['smallest %', (r: RampRow) => r.smallestPercent.toFixed(1)],
  ['busyness', (r: RampRow) => r.busyness.toFixed(3)],
  ['spacing', (r: RampRow) => r.spacing.toFixed(3)],
  ['kinds', (r: RampRow) => String(r.kinds.length)],
  ['par s', (r: RampRow) => String(r.parTimeSeconds)],
  ['new kinds', (r: RampRow) => r.introduced.join(' ')],
] as const;

/** The rows as an aligned text table, or as CSV. */
export function formatRampTable(rows: readonly RampRow[], format: 'text' | 'csv'): string {
  const cells = [COLUMNS.map(([name]) => name), ...rows.map((r) => COLUMNS.map(([, f]) => f(r)))];
  if (format === 'csv') return cells.map((row) => row.join(',')).join('\n');
  const widths = COLUMNS.map((_, i) => Math.max(...cells.map((row) => row[i]!.length)));
  return cells
    .map((row) =>
      row
        .map((c, i) => (i === row.length - 1 ? c : c.padStart(widths[i]!)))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}
