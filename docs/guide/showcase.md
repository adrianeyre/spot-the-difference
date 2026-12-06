# Showcase demos

Three places on the site use animated or illustrated demos of the real game:

- the round played below the fold on Home
- the How to play cards
- the Page not found picture

They are drawn with the [Stageshow](https://github.com/benjitaylor/skills) kit, vendored in `src/stageshow/` (ADR-0013). They are decorative: never playable, hidden from assistive technology and described in text.

| Home showcase | Feature cards |
| --- | --- |
| ![The Home showcase: a round of level 4 being completed](../images/home-showcase.png) | ![The feature cards below it](../images/home-features.png) |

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
| `howto-1` to `howto-3` | The three How to play cards |
| `not-found` | The Page not found picture |

That page is the one to film with the skill's `scripts/film.mjs --gate`. For example, with `pnpm dev` running, open http://localhost:5173/spot-the-difference/#/dev/showcase/gameplay.

## Motion and accessibility

- The looping Home demo has a **Pause demo** button (WCAG 2.2.2).
- Under `prefers-reduced-motion`, every stage shows a still frame instead of playing. `e2e/reduced-motion.spec.ts` checks this.
