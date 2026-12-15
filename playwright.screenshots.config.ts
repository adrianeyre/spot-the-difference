import { defineConfig } from '@playwright/test';

// Override with E2E_PORT when another local server already holds 4173.
const PORT = Number(process.env.E2E_PORT ?? 4173);
const BASE = `http://localhost:${PORT}/`;

/**
 * `pnpm screenshots`: retakes the documentation screenshots in docs/images/ from the production
 * build (run `pnpm build` first). Not a test suite: each "test" saves one image. Kept apart from
 * the e2e config so `pnpm e2e` never runs it.
 */
export default defineConfig({
  testDir: 'scripts/screenshots',
  fullyParallel: true,
  reporter: 'list',
  timeout: 90_000,
  use: {
    baseURL: BASE,
    launchOptions: { args: ['--mute-audio'] },
    deviceScaleFactor: 1,
  },
  projects: [{ name: 'docs' }],
  webServer: {
    command: `pnpm preview --port ${PORT} --strictPort`,
    url: BASE,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
