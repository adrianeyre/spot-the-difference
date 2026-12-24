# v1 release checklist (issue #37)

Evidence gathered on 6 December 2026 on branch `feat/v1-avatar-badges-release`, which includes `main` at `f0f8f92`.

## PRD §8 success criteria

| # | Criterion | Evidence |
| --- | --- | --- |
| 1 | All 200 levels reachable, generate without error, pass invariants | Generator invariants over all 200 levels (`src/generator/*.test.ts`, removed with the SVG levels in issue #38) |
| 2 | A find on either image circles it on the Altered image only | `e2e/game.spec.ts`, "a find on the Original image circles it on the Altered image only" |
| 3 | Misses deduct points and show feedback on the clicked image | `e2e/game.spec.ts`, "a miss shows ✗ on the clicked image…" |
| 4 | Faster finish → higher score | `src/game/scoring.test.ts` |
| 5 | Progress survives a reload | `e2e/game.spec.ts`, "completing a level … progress survives a reload" |
| 6 | Progress page shows every badge; earned in full-colour 3D, locked greyscale and dimmed with criteria and progress | `e2e/badges.spec.ts` (24 badges, locked progress), `e2e/visual-avatar-badges.spec.ts` (one screenshot per material, plus locked) |
| 7 | A badge earned during play is revealed on Level Complete and stays after a reload | `e2e/badges.spec.ts`, "is revealed on Level Complete…"; `src/badges/badges.test.ts` (permanence) |
| 8 | Map shows 200 unique landmarks; pan and zoom (and now tilt) across the whole map; only the current or completed levels can be played | `e2e/map.spec.ts`, `e2e/landmarks.spec.ts`, `src/map/camera.test.ts` |
| 9 | The accessible level list follows the same rules and is used automatically without WebGL | `e2e/map.spec.ts` (no-WebGL fallback), `e2e/game.spec.ts` |
| 10 | Home renders at once with a fallback scene, then 3D; Play for new players, Continue for returning ones | `e2e/smoke.spec.ts`, `e2e/perf.spec.ts` (FCP) |
| 11 | First-time players choose an avatar theme, then see How to play, before level 1 | `e2e/avatar.spec.ts`, "first play goes Play → hero → How to play → level 1" |
| 12 | Editor offers 200 options across 12 categories; choices persist; the avatar walks to the next stop after a level | `src/avatar/config.test.ts` (200 options, 12 categories, fallbacks), `e2e/avatar.spec.ts` (save persists, walk then cheer) |
| 13 | Merging to `main` publishes to GitHub Pages with no manual steps | `.github/workflows/deploy.yml`; verify after merge (see "Repository rename" below) |

## Performance

Measured on Apple M5 Max (Chromium); the 4× CPU throttling stands in for a mid-range device.

| Target | Result |
| --- | --- |
| Level generation + first render < 200 ms (4× CPU) | Level 1: 47 ms, level 100: 34 ms, level 200: 65 ms (`e2e/perf.spec.ts`) |
| Home FCP < 1.5 s (4× CPU, 10 Mbps, 40 ms RTT) | 328 ms (`e2e/perf.spec.ts`) |
| Map frame rate (JM12), with the idling avatar on screen | 60.2 fps desktop, 60.0 fps Retina 2× DPR, 60.2 fps Pixel 7 emulation with 4× CPU (`scripts/measure-map-fps.mjs`) |
| Game path JS budget | 407 KiB of 410 KiB, with no 3D or avatar code (`pnpm bundle-check`) |
| Avatar assets ~4 MB | 1,410 KiB total; heaviest single avatar 142 KiB (`pnpm avatar-budget`) |

## Cross-browser

Run with `CROSS_BROWSER=1 pnpm e2e --project=<name>` (projects are defined in `playwright.config.ts`).

| Browser | Result |
| --- | --- |
| Chrome desktop (Chromium) | Full suite passes; CI runs it on every PR |
| Chrome Android (Pixel 7 emulation) | Full suite passes; CI runs it on every PR |
| Safari desktop (WebKit) | Full suite passes. Two tests are skipped by design: Safari's Tab skips links unless the user turns that on, and the GPU memory test needs Chromium's CDP. |
| Safari iOS (iPhone 15 emulation, WebKit) | Full suite passes, with the same two skips |
| Edge | Chromium-based; covered by the Chromium runs. **Not run as a separate channel.** |
| Firefox | **Not verified.** The Playwright Firefox build failed to launch in the agent's environment. A manual check on a real Firefox is still needed before release. |

These are emulations, not real devices. A spot check on a real iPhone and Android phone is still recommended.

## Visual regression

`@visual` tests (12 landmarks, 4 badge materials plus a locked badge, and 10 avatar combinations) have Linux baselines generated in CI's Playwright container. They're run twice there to confirm they're stable (27/27 both times), and CI's `e2e` job runs them on every PR.

## Credits

Settings → About & credits and the footer's Website design page list every third-party asset and library: fonts (OFL), Kenney scenery and Mini Characters (CC0), sounds (generated in code), React, three.js, React Three Fiber, meshoptimizer and Fontsource (MIT).

## Repository rename and deploy

Renaming the repository to `adrianeyre/spot-the-difference` is left to the owner. Once it's renamed and this PR is merged, check that https://adrianeyre.github.io/spot-the-difference/ serves the new build.
