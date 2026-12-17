/**
 * The levels a pull request renders at low quality (PRD 0003 N7, ADR-0015): about ten, across
 * every theme, tier and both modes. Fixed, so every pull request renders the same sample.
 */
export const SAMPLE_LEVELS = [
  'classic-001',
  'perspective-002',
  'classic-053',
  'perspective-064',
  'classic-105',
  'perspective-111',
  'classic-152',
  'perspective-158',
  'classic-196',
  'perspective-186',
] as const;

export function sampleLevelIds(): string[] {
  return [...SAMPLE_LEVELS];
}
