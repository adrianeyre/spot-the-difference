# Development

Everything for working on the code. To set up first, see [Getting started](getting-started.md).

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Dev server at http://localhost:5173/ |
| `pnpm build` | Type-check, then build to `dist/` |
| `pnpm build:e2e` | Build for the end-to-end tests to `dist-e2e/`, with realistic levels on and a fixture render store |
| `pnpm preview` | Serve `dist/` as it is deployed, at http://localhost:4173/ |
| `pnpm lint` | ESLint and Prettier check |
| `pnpm format` | Format everything with Prettier |
| `pnpm typecheck` | TypeScript (strict) |
| `pnpm test` | Unit tests (Vitest), including the generator snapshots for all 200 levels |
| `pnpm test:watch` | Unit tests in watch mode |
| `pnpm test:coverage` | Unit tests with a V8 coverage report in `coverage/` (text summary plus `lcov.info`, which CI uploads to Codecov) |
| `pnpm e2e` | End-to-end tests (Playwright) against `pnpm preview`. Run `pnpm build:e2e` first. |
| `pnpm screenshots` | Retake the documentation screenshots in [`docs/images/`](../images/) from the production build. Run `pnpm build` first. See [Screenshots](screenshots.md). |
| `pnpm bundle-check` | After a build, fails if any 3D code or the scene generator reaches the Game screen's bundle, or the bundle is over its budget (ADR-0006, ADR-0015) |
| `pnpm assets:scenery` | Rebuild the compressed CC0 scenery in `public/assets/scenery/` from pinned source archives |
| `pnpm assets:avatar` | Rebuild the avatar rig and its 128 parts in `public/assets/avatar/` from the pinned CC0 pack (ADR-0008) |
| `pnpm avatar-budget` | Fails if the avatar assets exceed about 4 MB in total, or if a catalogue part is missing |
| `pnpm assets:icons` | Rebuild every favicon, app icon and the social sharing image in `public/` |
| `pnpm scenegen`, `pnpm render:*`, `pnpm site-check` | The realistic level pipeline; see [Rendering level images](rendering.md) |

## Project layout

```
src/
  generator/    Level generation: seeded PRNG, scenes, differences, difficulty ramp (ADR-0001, ADR-0003)
  game/         The board, hit testing, scoring, timer, hints and HUD
  screens/      One component per route: Home, Game, Level Complete, Map, Level list, Progress, Hero, Avatar, Settings, Not found
  map/          The 3D journey map, landmarks, scenery and the Home hero scene (ADR-0007)
  world/        Regions, stops and landmark names along the path
  three/        Shared three.js code: the avatar rig and 3D badges (ADR-0006, ADR-0008)
  avatar/       Avatar catalogue, options and earned unlocks
  badges/       Badge definitions, art and the reveal and detail views
  persistence/  The versioned save schema in localStorage (ADR-0002)
  showcase/     Stageshow demos built from the level renders (ADR-0013)
  stageshow/    The vendored Stageshow kit
  howto/        The How to play overlay
  legal/        Footer dialogs: privacy, terms, cookies, accessibility, changelog (ADR-0010)
  router/       Hash routing (#/play/12, #/map and so on) for GitHub Pages (ADR-0004)
  design/, styles/, components/  Design tokens, global CSS and shared components
e2e/            Playwright end-to-end, accessibility and visual tests
scripts/        Asset builders, the bundle and avatar budget checks, and the documentation screenshots
public/         Static files: icons, manifest, sitemap, compressed 3D assets
docs/           PRD, ADRs, this guide, screenshots and audits
```

Routes are hash-based: `#/`, `#/play/<n>`, `#/complete/<n>`, `#/perspective/play/<n>`, `#/perspective/complete/<n>`, `#/map`, `#/levels`, `#/progress`, `#/hero`, `#/avatar` and `#/settings`. A Perspective route redirects to the map until Perspective mode, or that level, is unlocked. Development-only routes render one piece alone: `#/dev/landmark/<n>`, `#/dev/avatar/<ids>/<animation>`, `#/dev/showcase/<name>` and `#/dev/views/<mode>/<n>`. The last shows a level's Original and Altered images with their hit areas, plus the same scene in six sample views (ADR-0014).

## Tests

- **Unit tests** (`pnpm test`, Vitest with jsdom) live next to the code as `*.test.ts(x)`. They cover the generator, which snapshots all 400 levels (200 per mode) and checks the invariants in both views of every Perspective level, plus scoring, hints, persistence, badges, the avatar catalogue and the screens.
- **End-to-end tests** (`pnpm e2e`, Playwright) run against a production build served by `vite preview` exactly as deployed, so missing assets (404s) are caught too. The build is `pnpm build:e2e`: realistic levels on, in `dist-e2e/`, with a fixture render store of all 400 levels ([`e2e/fixtures/renders.ts`](../../e2e/fixtures/renders.ts)): real Park renders, encoded as close to the 250 KB limit as they go, with each level's hit areas taken from its SVG level, so the tests play rendered levels and know where every difference is. They use port 4173; if another local server already holds it, set `E2E_PORT` (for example `E2E_PORT=4391 pnpm e2e`). Every test runs twice: once in a `desktop` project (1280×800) and once in a `phone` project (Pixel 7).
- **Accessibility tests** are part of e2e. `e2e/a11y.spec.ts` runs axe-core with the WCAG 2.2 A/AA rules on every screen and expects zero violations. `e2e/reduced-motion.spec.ts` proves nothing moves under `prefers-reduced-motion`. `e2e/site.spec.ts` covers the footer dialogs, keyboard play and the sticky footer. See [`docs/accessibility-audit-v1.md`](../accessibility-audit-v1.md).
- **Cross-browser checks** are opt-in: `pnpm exec playwright install firefox webkit`, then `CROSS_BROWSER=1 pnpm e2e --project=webkit --project=iphone --project=firefox`.

## Screenshot tests

Visual tests are tagged `@visual`. Their baselines are Linux-specific, so they are skipped on Windows and macOS. Generate or update them in the same container CI uses.

macOS and Linux:

```sh
pnpm build:e2e
docker run --rm -v "$PWD":/work -v /work/node_modules -w /work mcr.microsoft.com/playwright:v1.66.1-noble \
  sh -c "npm i -g --force corepack@latest && corepack enable && pnpm install --frozen-lockfile && pnpm e2e --grep @visual --update-snapshots"
```

Windows (PowerShell, with Docker Desktop):

```powershell
pnpm build:e2e
docker run --rm -v "${PWD}:/work" -v /work/node_modules -w /work mcr.microsoft.com/playwright:v1.66.1-noble `
  sh -c "npm i -g --force corepack@latest && corepack enable && pnpm install --frozen-lockfile && pnpm e2e --grep @visual --update-snapshots"
```

## Changing level content

Levels are generated in code from their level number (ADR-0001, ADR-0003), and any change to the generator's output fails the snapshot tests. If the change is intended:

1. Bump `GENERATOR_VERSION` in `src/generator/constants.ts`.
2. Run `pnpm test -- -u` to update the snapshots.

Players' best scores are dropped only on levels whose fingerprint actually changed.

Realistic levels have their own `GENERATOR_VERSION` (`src/realistic/version.ts`), which also covers the asset set and render settings. A save from the SVG levels keeps all its progress through the switch to them: see [Rendering level images](rendering.md#versions-fingerprints-and-saved-progress).

## TypeScript versions

Type-checking and building use **TypeScript 7** (the `typescript-7` package alias). The `typescript` package itself stays on 6.x only because typescript-eslint needs the TypeScript JS compiler API, which TypeScript 7 doesn't ship. Dependabot skips that one major update.

## Commits and pull requests

Commit messages, or PR titles when squash-merging, follow [Conventional Commits](https://www.conventionalcommits.org/), because they drive the version number. See [Releases and deployment](releases-and-deployment.md).

Every pull request runs CI. Lint, type-check, unit tests with coverage, the build checks and 8 end-to-end shards all run in parallel. See [Releases and deployment → Continuous integration](releases-and-deployment.md#continuous-integration).
