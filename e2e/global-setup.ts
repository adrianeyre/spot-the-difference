import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildFixtureRenders, RENDERS_DIR } from './fixtures/renders';

/**
 * `pnpm build:e2e` fills the e2e build's render store (e2e/fixtures/renders.ts). If it's
 * missing (the build was made another way), it is filled here, before any test runs.
 */
export default async function globalSetup() {
  if (!existsSync(join(RENDERS_DIR, 'index.json'))) await buildFixtureRenders();
}
