# Showcase demos

Three places on the site use animated or illustrated demos of the real game:

- the round played below the fold on Home, and the feature cards under it, the last of which is the **Perspective mode** tile
- the How to play cards, both Classic mode's three and Perspective mode's two
- the Page not found picture

They are drawn with the [Stageshow](https://github.com/benjitaylor/skills) kit, vendored in `src/stageshow/` (ADR-0013). They are decorative: never playable, hidden from assistive technology and described in text.

| Home showcase | Feature cards |
| --- | --- |
| ![The Home showcase: a round of level 4 being completed](../images/home-showcase.png) | ![The feature cards below it](../images/home-features.png) |

### The Perspective tile and How to play

The Perspective mode tile is the last feature card, across the full width. It shows Perspective level 51, a park scene, from both sides: the Original picture, and the Altered picture first in the standard view and then easing into the level's own view, about 16° round, so the change of angle is the point. The two Perspective How to play cards use the same level, whole rather than cropped: the first rings the same pram in each picture, in a different place in each; the second finds the deckchair on the left and rings it where it now stands on the right. Every picture and ring comes from the generator, so the Altered pictures are drawn from the level's shifted view with each difference at its own position in that view (ADR-0014).

| Perspective tile | Perspective How to play |
| --- | --- |
| ![The Perspective mode tile: one park scene from two angles](../images/home-perspective.png) | ![The Perspective How to play's second card](../images/how-to-play-perspective.png) |

## How they're built

The scenes in `src/showcase/` render **real levels** from the generator, so a demo always matches the game. `src/showcase/look.css` maps the game's design tokens onto the kit's `--ss-*` tokens, so the stages look like Spot the Difference rather than a generic mock-up.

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

That page is the one to film with the skill's `scripts/film.mjs --gate`. For example, with `pnpm dev` running, open http://localhost:5173/#/dev/showcase/gameplay.

## Motion and accessibility

- The looping Home demo has a **Pause demo** button (WCAG 2.2.2).
- Under `prefers-reduced-motion`, every stage shows a still frame instead of playing: the Perspective tile shows its shifted view at once. `e2e/reduced-motion.spec.ts` checks this.
