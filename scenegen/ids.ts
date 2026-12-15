import { LEVEL_COUNT } from '../src/generator/constants.ts';
import type { Mode } from './types.ts';

/** 'classic-007' ⇄ { mode, level }. */
export function parseLevelId(id: string): { mode: Mode; level: number } {
  const m = /^(classic|perspective)-(\d{1,3})$/.exec(id);
  if (!m) throw new Error(`Not a level id: ${id} (expected e.g. classic-001)`);
  return { mode: m[1] as Mode, level: Number(m[2]) };
}

export function levelId(mode: Mode, level: number): string {
  return `${mode}-${String(level).padStart(3, '0')}`;
}

export function allLevelIds(): string[] {
  const out: string[] = [];
  for (const mode of ['classic', 'perspective'] as const)
    for (let l = 1; l <= LEVEL_COUNT; l++) out.push(levelId(mode, l));
  return out;
}
