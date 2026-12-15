/** Rewrites scenegen/snapshot.json (pnpm scenegen:snapshot). Bump SCENE_GENERATOR_VERSION first. */
import { writeFileSync } from 'node:fs';
import { buildSnapshot } from './snapshot.ts';

const file = new URL('snapshot.json', import.meta.url);
writeFileSync(file, `${JSON.stringify(buildSnapshot(), null, 1)}\n`);
console.log(`Wrote ${file.pathname}`);
