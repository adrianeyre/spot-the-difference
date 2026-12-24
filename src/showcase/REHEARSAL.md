# Rehearsal: site showcase (Stageshow)

Filmed with the skill's `scripts/film.mjs --gate` against `#/dev/showcase/<name>` on the dev server, Chrome (headless), macOS.

## December 2026: rebuilt on the level renders (issue #37)

Pictures are now the level renders (PRD 0003 LI8): Home's round is level 12, the Perspective tile Perspective level 144 and the Perspective cards Perspective level 62. Each stage was captured frame by frame from the production build with the real render store (Chromium, Linux): every beat of the round, both pictures of each card, and the reduced-motion stills at 1200px and 390px.
Film: the third How to play card never started (its script waited for an image the card doesn't draw) → it waits only for its own; the Level complete card covered a found ring → moved over the Original picture; the stage is 492 high so all three rings clear its foot.
Gate: `rehearsal passed` on all nine stages of level pictures, at 1200px and 390px. To pass, the How to play and Perspective gutters went from 12px to 13px, so they stay 12px where a phone scales the stage down, and a crop marks only the differences centred in it.
The notes below are from the first version, on the SVG art.

## Gameplay (Home)

Gold: `hero-demo` (named targets, beats, a payoff that comes forward) and `payout-flow` (payoff holds). Kept its stage-plus-window structure and measured targets; replaced its content with level 4 drawn by the real generator, the game's HUD, rings and Level complete card.
Beats: find on the right picture … find on the left (ring lands right) … Hint (10 → 9, amber ring on both) … last find (3 / 3) … Level complete, three stars, total 1,150; Replay resets. Loop about 14 s.
Captured: 1040 wide (desktop) and 390 (phone, compact design in a `Phone`), poster.
Gate: `rehearsal passed` at both widths.
Film: phone `framing` (a portrait desktop window) → rebuilt compact as a phone; `small text` (HUD labels at 7.2px in the phone) → iOS sizes inside the phone; `tight control` and `uneven padding` on the card → one 24px padding, card moved; `uneven inset` on Hint → 7px on the count side. The hint count rolled through "19" on reset → it changes at once, as in the game.

## How to play (three cards) and Page not found

Gold: `close-up` for card 3 (HUD whole across the top, picture off the foot); the pairs are whole on the board ground.
Captured: still (cards 1 and 404), loop sheets (cards 2 and 3), at the default width.
Gate: `rehearsal passed` on all four.
Film: `uneven gutters` on each picture of a pair → the pair is one painted board with the pictures flush, as the game's board holds them; card 3's crop moved so the hint ring is in view; `framing` (Hint button 9px from the top) → HUD inset as a card with the 12px gutter.

## Feature grid tiles

Gold: `many-of-one` (levels), `bento` rules for the set. Badge and hero are centred objects.
Gate: `rehearsal passed` on levels, badge and hero.
Film: levels `framing` (a 40px sliver, a row ending short) and `uneven gutters` (thumbs inset in cards) → re-pitched grid, flush image tops; `clipped glyph` (ring layers past the crop) → marks off for look-only pictures. The hero tile's chip row cropped "Wizard" to "ard" → three whole chips.

## Assumptions

- The page is the ground (paper `--color-bg`); no plate behind the window.
- Home's demo loops with a Pause demo button (WCAG 2.2.2); the others play once in under five seconds.

## Not checked

- No fresh-eye review by a second reviewer (`references/review.md`).
- Dark theme: the site has no dark theme, so none was filmed.
- `--reduced` and `--states` sheets were not filmed; reduced motion was checked by the kit's poster logic and the e2e suite only.
- Real devices and touch; Firefox and WebKit ran only through the e2e suite, not filmed.
