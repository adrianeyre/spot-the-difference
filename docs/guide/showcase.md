# Showcase demos

Three places on the site use animated or illustrated demos of the real game:

- the round played below the fold on Home, and the feature cards under it, the last of which is the **Perspective mode** tile
- the How to play cards, both Classic mode's three and Perspective mode's two
- the Page not found picture

They are drawn with the [Stageshow](https://github.com/benjitaylor/skills) kit, vendored in `src/stageshow/` (ADR-0013). They are decorative: never playable, hidden from assistive technology and described in text.

| Home showcase | Feature cards |
| --- | --- |
| ![The Home showcase: a round of level 12 being completed](../images/home-showcase.png) | ![The feature cards below it](../images/home-features.png) |

### The Perspective tile and How to play

The Perspective mode tile is the last feature card, across the full width. It shows Perspective level 144, a farm, from both of its views: the Original picture, straight on, and beside it the same straight-on picture crossfading into the level's Altered view from directly overhead ("Another angle"). The two Perspective How to play cards use Perspective level 62, a city square seen from about 36° round, whole rather than cropped: the first rings the same planter in each picture, in a different place in each; the second finds the bench on the left and rings it where it now stands on the right.

| Perspective tile | Perspective How to play |
| --- | --- |
| ![The Perspective mode tile: one farm, straight on and from overhead](../images/home-perspective.png) | ![The Perspective How to play's second card](../images/how-to-play-perspective.png) |

## How they're built

The scenes in `src/showcase/` show **real levels** from the render store (`public/renders`, see [Rendering level images](rendering.md)): the same flat images, at the same quality, that the game plays (PRD 0003 LI8). `Picture.tsx` draws the image, over its blurred placeholder until it arrives, and puts the cursor's targets, rings, hints and misses over it in 2D, from the level's own exported hit areas. `src/showcase/look.css` maps the game's design tokens onto the kit's `--ss-*` tokens, so the stages look like Spot the Difference rather than a generic mock-up.

| Demo | Level |
| --- | --- |
| Home round | Classic 12 |
| Levels card | Classic 3 |
| Perspective tile | Perspective 144 |
| How to play, Page not found | Classic 1 |
| Perspective How to play | Perspective 62 |

- **Re-rendered levels.** A level change moves the rings and targets with it, but which difference each beat uses, and the words describing the scene, are chosen by hand. If a new render store changes one of these levels' scenes, look at its demos again.
- **Loading.** Each picture is fetched at low priority as it nears the screen, and a demo starts once its pictures are in. If a level can't be loaded, its stage keeps its size and stays empty.
- **The flag.** The illustrations switch over with the levels (PRD 0003 RO1). Without `VITE_REALISTIC_LEVELS=1`, the Home round, the Perspective tile's picture, the How to play pictures and the Page not found picture are left out.
- **No SVG scenes.** `pnpm bundle-check` fails if an illustration reaches the SVG scene code, or if the showcase reaches the entry or the Game screen's bundle.

## Rendering one demo alone

Each demo renders on its own at `#/dev/showcase/<name>`:

| Name | Demo |
| --- | --- |
| `gameplay` | The Home round: finds, a hint and Level complete |
| `levels` | The "200 levels, five worlds" card |
| `badge` | The "Earn badges" card |
| `hero` | The "Choose your hero" card |
| `perspective` | The "Perspective mode" card |
| `howto-1` to `howto-3` | The three How to play cards |
| `howto-perspective-1`, `howto-perspective-2` | The two Perspective How to play cards |
| `not-found` | The Page not found picture |

That page is the one to film with the skill's `scripts/film.mjs --gate`. For example, with the renders fetched (`pnpm render:fetch`) and `VITE_REALISTIC_LEVELS=1 pnpm dev` running, open http://localhost:5173/#/dev/showcase/gameplay.

## Motion and accessibility

- The looping Home demo has a **Pause demo** button (WCAG 2.2.2).
- Under `prefers-reduced-motion`, every stage shows a still frame instead of playing: the Perspective tile shows its overhead view at once. `e2e/reduced-motion.spec.ts` checks this.
