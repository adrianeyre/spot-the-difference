---
status: accepted
---

# The site's illustrations and demos are Stageshow scenes of the real game

The pages that explain the game (Home below the fold, the How to play cards and the Page not found screen) show the game itself, as faux product UI built with the [Stageshow](https://github.com/benjitaylor/skills) skill and its React kit. The kit is vendored in `src/stageshow/` (MIT), and the scenes live in `src/showcase/`.

- **Real content, not mock-ups.** Every picture is a real level drawn by the generator and theme art (`Picture.tsx`). Rings, hints and misses are placed from the level's own difference bounds, as the Board places them, and the end-of-round total comes from `scoreLevel`. The HUD, buttons, stars, badge and avatar reuse the game's tokens, icons, `FlatBadge` and `AvatarPortrait`. A generator change that moves a difference moves the demo with it.
- **The game's look.** `src/showcase/look.css` maps the design tokens onto the kit's `--ss-*` tokens, so the scenes read as this game rather than a generic mock.
- **Kept off the critical paths.** Home loads its showcase as a separate chunk after first paint, and How to play and Page not found load their scenes on demand, so none of it reaches the entry bundle or the Game screen's budget (ADR-0006, `scripts/check-bundle.mjs`).
- **Accessible (ADR-0012).** Scenes are decorative (`aria-hidden`) and the surrounding copy says what they show. Home's round loops, so it has a Pause demo button (2.2.2). The other scenes play once, in under five seconds, as they scroll into view. Under reduced motion every scene shows its finished frame.
- **Filmed before shipping.** Each scene renders alone at `#/dev/showcase/<name>` (developer-only), which is where the skill's `film.mjs --gate` rehearsal is run, at the shown width and at 390px.

## Considered options

- **Screenshots or videos of the game.** They go stale with every generator or style change, weigh far more than code, and can't respect reduced motion or pause.
- **Embedding the real Board.** It is interactive, takes focus and announces results, which is wrong for an illustration. It also can't be scripted.
- **Installing the kit as a package.** The skill ships it as source to copy, and there is no published package.

## Consequences

- New explanatory surfaces should use the same kit and `look.css`, and pass `film.mjs --gate` at both widths.
- The vendored kit is updated by hand (`src/stageshow/README.md` lists the local changes).
- `lucide-react` is a dependency because the kit's `Icon` part imports it and the kit is type-checked with the app. No scene uses those parts yet, so it is tree-shaken out of the build.

## Amendment (December 2026): realistic level images

With realistic level images (PRD 0003 LI8, ADR-0015), the illustrations stay 2D, but every picture in them is a flat image taken from a level's realistic render instead of SVG drawn by the generator. Rings, hints, misses and targets are still placed from the level's own exported hit areas, so a level change still moves the demo with it. The animation (cursor, rings, the "Another angle" crossfade) stays as 2D overlays.
