/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { chunkReport } from './scripts/vite-chunk-report.ts';

// The version the footer shows: package.json's, which semantic-release sets on every release.
const { version } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// The site is served from the root of https://spot-the-difference.adrianeyre.co.uk/ (PRD N6, ADR-0004).
export default defineConfig({
  base: '/',
  plugins: [react(), chunkReport()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    target: 'es2023',
    sourcemap: true,
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: 'jsdom',
    include: [
      'src/**/*.test.{ts,tsx}',
      'release/**/*.test.ts',
      'scenegen/**/*.test.ts',
      'scripts/render/**/*.test.mjs',
    ],
    setupFiles: ['src/test/setup.ts'],
    testTimeout: 30000,
    // `pnpm test:coverage` measures src/ with V8 and writes coverage/lcov.info, which CI sends
    // to Codecov for the README's badge. The vendored Stageshow kit is not ours to measure.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts', 'src/test/**', 'src/stageshow/**'],
      reporter: ['text-summary', 'lcov'],
      reportsDirectory: 'coverage',
    },
  },
});
