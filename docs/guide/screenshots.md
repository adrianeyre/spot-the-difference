# Screenshots

Every screen of the game, taken from the production build by `pnpm screenshots` (see [Retaking them](#retaking-them)). Click an image for full size.

## Home

![Home: the 3D village, the logo puzzle and Continue](../images/home.png)

The Home page for a returning player: a 3D village scene, the "spot the difference in our logo" puzzle, **Continue** to the next level, the Classic / Perspective mode switch, and your score and latest badge.

| Home on a phone | How it plays |
| --- | --- |
| ![Home on a phone](../images/home-phone.png) | ![The showcase demo below the fold](../images/home-showcase.png) |

![The feature cards](../images/home-features.png)

![The Perspective mode feature card](../images/home-perspective.png)

## Playing a level

![Level 12 with one difference found and a hint ringed](../images/level.png)

Level 12: one difference found, ringed in white, and a hint ringed in amber.

| How to play | A level on a phone |
| --- | --- |
| ![The How to play introduction](../images/how-to-play.png) | ![Level 7 stacked on a phone](../images/level-phone.png) |

![The Perspective How to play](../images/how-to-play-perspective.png)

![Level Complete: score breakdown, stars and a new badge](../images/level-complete.png)

## Journey map

![The 3D journey map](../images/map.png)

## Hero, avatar and progress

| Choose your hero | Avatar editor |
| --- | --- |
| ![Choose your hero](../images/hero.png) | ![Avatar editor](../images/avatar-editor.png) |

![Progress: stats and badges](../images/progress.png)

## Settings and Page not found

| Settings | Page not found |
| --- | --- |
| ![Settings](../images/settings.png) | ![Page not found](../images/not-found.png) |

## Retaking them

```sh
pnpm build
pnpm screenshots
```

The Home showcase, How to play and Page not found pictures come from the level renders, so retake those from a build with them: `pnpm render:fetch`, then `VITE_REALISTIC_LEVELS=1 pnpm build`, and `pnpm screenshots -g "showcase|perspective tile|how to play|not found"`.

`pnpm screenshots` runs [`scripts/screenshots/screenshots.spec.ts`](../../scripts/screenshots/screenshots.spec.ts) with its own Playwright config ([`playwright.screenshots.config.ts`](../../playwright.screenshots.config.ts)), so `pnpm e2e` never runs it. It serves the build with `pnpm preview` on port 4173, or reuses one that's already running. It seeds a returning player (23 levels done, an Explorer hero with a dog) and writes every image to `docs/images/`, at 1280×800 for desktop and 390×844 for phone. It works the same on Windows, macOS and Linux.
