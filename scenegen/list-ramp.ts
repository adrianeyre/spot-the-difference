/**
 * Lists the difficulty ramp level by level (PRD 0003 DR2, DR3), from the tunable constants.
 *
 *   node scenegen/list-ramp.ts [--mode classic|perspective] [--csv]   (default: both modes)
 */
import { formatRampTable, rampTable } from './ramp-table.ts';
import type { Mode } from './types.ts';

const argv = process.argv.slice(2);
const modeIndex = argv.indexOf('--mode');
const only = modeIndex >= 0 ? argv[modeIndex + 1] : undefined;
if (only !== undefined && only !== 'classic' && only !== 'perspective') {
  console.error(`--mode must be classic or perspective, got ${only}`);
  process.exit(1);
}
const modes: Mode[] = only ? [only] : ['classic', 'perspective'];
const rows = modes.flatMap((mode) => rampTable(mode));
console.log(formatRampTable(rows, argv.includes('--csv') ? 'csv' : 'text'));
