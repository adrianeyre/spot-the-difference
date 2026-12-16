import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    // src/stageshow is vendored from benjitaylor/skills (MIT); see src/stageshow/README.md.
    ignores: [
      'dist',
      'dist-e2e',
      'coverage',
      'playwright-report',
      'test-results',
      'scripts/.cache',
      'src/stageshow',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, prettier],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // three.js is imperative: React Three Fiber code mutates the camera, scene and renderer
    // returned by useThree(), which the React Compiler rules can't model.
    files: ['src/map/**/*.tsx'],
    rules: {
      'react-hooks/immutability': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
    },
  },
  {
    // The generator must be deterministic (ADR-0003).
    files: ['src/generator/**/*.ts', 'src/map/landmarks/**/*.ts', 'scenegen/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded PRNG (ADR-0003).' },
        { object: 'Date', property: 'now', message: 'The generator must not depend on time.' },
        {
          object: 'performance',
          property: 'now',
          message: 'The generator must not depend on time.',
        },
      ],
      'no-restricted-globals': ['error', 'window', 'navigator', 'localStorage', 'document'],
    },
  },
  {
    // The release scripts run in Node, in CI (.github/workflows/release.yml).
    files: ['release/**/*.ts', 'scenegen/cli.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.{js,ts}'],
    extends: [js.configs.recommended, prettier],
    languageOptions: { globals: globals.node },
  },
);
