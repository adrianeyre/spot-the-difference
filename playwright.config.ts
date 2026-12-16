import { defineConfig, devices } from '@playwright/test';

// Override with E2E_PORT when another local server already holds 4173.
const PORT = Number(process.env.E2E_PORT ?? 4173);
const BASE = `http://localhost:${PORT}/`;

/**
 * End-to-end tests run against a production build served by `vite preview` as deployed, so missing assets (404s) are caught too.
 * The build has realistic levels on (`pnpm build:e2e`, into dist-e2e/), and its render store is a
 * fixture store of every level (e2e/fixtures/renders.ts), so the suite plays rendered levels
 * (PRD 0003, ADR-0015). The global setup fills the store if the build didn't.
 *
 * Visual (screenshot) tests are tagged @visual; their baselines are platform-specific and are
 * generated on Linux in CI's Playwright container (see docs/guide/development.md), so other platforms skip them.
 */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // In CI each shard writes a blob report; the e2e-report job merges them into one HTML report.
  reporter: process.env.CI ? [['github'], ['blob']] : 'list',
  timeout: 60_000,
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.02 } },
  snapshotPathTemplate:
    '{testDir}/__screenshots__/{testFilePath}/{arg}-{projectName}-{platform}{ext}',
  use: {
    baseURL: BASE,
    trace: 'on-first-retry',
    // The game plays sound effects; tests never make a sound.
    launchOptions: { args: ['--mute-audio'] },
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
      // Screenshot baselines exist for Linux only (CI's container); skip them elsewhere.
      grepInvert: process.platform === 'linux' ? undefined : /@visual/,
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'] },
      grepInvert: /@visual|@desktop-only/,
    },
    // Cross-browser release checks (issue #37): opt in with CROSS_BROWSER=1 after
    // `pnpm exec playwright install firefox webkit`. Not run in CI by default.
    ...(process.env.CROSS_BROWSER
      ? [
          {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
            grepInvert: /@visual|@desktop-only/,
          },
          {
            name: 'webkit',
            use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } },
            grepInvert: /@visual|@desktop-only/,
          },
          {
            name: 'iphone',
            use: { ...devices['iPhone 15'] },
            grepInvert: /@visual|@desktop-only/,
          },
        ]
      : []),
  ],
  webServer: {
    command: `pnpm preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: BASE,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
