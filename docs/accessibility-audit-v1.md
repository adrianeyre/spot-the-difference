# Accessibility audit: WCAG 2.2 AA for all non-board UI (issue #36)

Target: WCAG 2.2 AA (ADR-0012). Covers every screen outside the game board: Home and its showcase, How to play, the journey map and Level list, Level Complete, Progress and badge detail, hero selection, the avatar editor, Settings, Page not found and the footer dialogs.

## Automated (axe-core, every non-board screen)

`e2e/a11y.spec.ts` runs axe with the `wcag2a/aa`, `wcag21a/aa` and `wcag22aa` tags, with reduced motion so contrast is measured on final colours. Every check must report **zero violations**, not just zero serious or critical ones.

| Screen / state | Test |
| --- | --- |
| Home, Level list, Settings and reset confirmation, journey map stop markers and stop card | existing |
| How to play overlay and HUD, including the Hint button; Pause menu; Level Complete | existing, updated |
| Choose your hero, with a theme chosen | `Choose your hero` |
| Avatar editor, a tab with locked (earned) options, and the "Leave without saving?" dialog | `Avatar editor, including a locked option and the leave dialog` |
| Progress (stats strip and badge grid), earned badge detail, locked badge detail with progress bar | `Progress and badge detail` |
| Level Complete with the badge reveal and the cheering avatar | `Level Complete with a badge reveal` |
| Home with only the 3D canvas skipped (logo puzzle before and after "Show me", Pause animation, nav) | `Home` |
| Every How to play card, each with its showcase illustration | `How to play overlay and HUD` |
| Page not found, with its showcase illustration | `Page not found` |
| Home showcase demo and feature cards | `e2e/site.spec.ts`: `the looping showcase demo can be paused, and the showcase passes axe` |
| Every footer dialog (privacy, terms, cookies, accessibility, design, changelog) | `e2e/site.spec.ts`: `every footer dialog passes axe…` |

Every test runs in both Playwright projects, desktop (1280×800) and phone (Pixel 7), so each screen is also scanned at phone width.

**Findings fixed in this round:**

- `label-content-name-mismatch` on the badge tiles: their `aria-label` didn't include the visible text. The tiles now take their name from the visible text, with hidden "badge", "locked" and "new" phrases added.
- The same rule on the Hint button: its visible "Hint" now starts the accessible name ("Hint, 7 of 10 left").

## Keyboard run-through

Each flow below is driven with the keyboard only in an end-to-end test, so it can't regress:

| Flow | Keys | Test |
| --- | --- | --- |
| First play: Play → hero → How to play → level 1 | Tab, Enter, arrow keys in the theme radio group | `e2e/avatar.spec.ts` (first play, keyboard operable) |
| Hero selection | Arrow keys choose (roving tabindex, choice announced in a live region), `[` and `]` turn the preview | `is keyboard operable` |
| Avatar editor | Arrow keys, Home and End move between the 12 category tabs; arrow keys move in each option grid; locked options can be focused and say how to earn them, but can't be chosen; Escape closes the leave dialog | `one tab per category…`, `locked options…`, `asks before leaving…` |
| Journey map / list | Arrow keys pan, + and − zoom, Page Up and Page Down tilt; Tab to the stops, then arrow keys between them | `e2e/map.spec.ts` |
| Level Complete | Tab through Next level, Replay and Map; the badge reveal is a `role="status"` live region | `e2e/badges.spec.ts` |
| Progress and badge detail | Arrow keys move through the badge grid (roving tabindex), Enter opens the detail, focus is trapped in the dialog, Escape closes it and returns focus | `the badge grid is keyboard navigable…` |
| Game: hints | `H`, or Tab to Hint and press Enter; the result is announced in the HUD live region | `e2e/hints.spec.ts` |
| Settings | Tab and Space or Enter; the reset confirmation traps focus | `e2e/game.spec.ts` |

## Reduced motion

`e2e/reduced-motion.spec.ts` proves that nothing keeps moving under `prefers-reduced-motion: reduce`. On every screen above, and with a hint ring showing in the game, it waits for loading to finish, checks that no CSS animation or transition is still running, and then checks that two screenshots 1.5 s apart are identical. The game timer is the only part masked. Because it compares pixels, it covers the three.js canvases (Home hero, journey map, avatars, badges) and the Stageshow demos as well as CSS. As a control, the same spec fails on 8 of its 9 tests when motion is allowed. Page not found passes either way because it has no continuous motion.

CSS motion is switched off by one global rule in `src/styles/global.css`. JavaScript motion checks the preference itself:

- **Hero gallery and avatar editor:** avatars hold a static pose with no idle animation.
- **Home:** the avatar doesn't wave, and the background can be paused.
- **Journey map:** the avatar appears straight at the new stop with no walk or cheer (`appears straight at the new stop under reduced motion`), and the camera jumps instead of flying.
- **Level Complete:** no cheer animation, and the badge reveal is static (no rise or shine).
- **Badge detail:** no idle sway; the badge turns only when dragged or with the arrow keys.
- **Hint ring:** no pulse.
- **Stageshow demos** (Home showcase, How to play cards, Page not found): each shows a still frame instead of playing.

## Screen reader

### Accessibility tree review (done)

An agent can't operate VoiceOver. As the closest substitute, the accessibility tree that VoiceOver reads (Playwright's ARIA snapshot) was dumped and read for every flow in the issue: first play (Home, hero selection, How to play), the game with a hint, Level Complete with a badge reveal, the Level list, the journey map, Progress, badge detail, the avatar editor, Settings and Page not found. On every screen:

- There is one `h1` and a skip link.
- Landmarks are in place (banner, main, and a contentinfo holding a navigation landmark).
- Each control has a name that matches its visible text.
- Live regions are where they should be: the HUD status, "Wizard chosen.", "New best!" and the badge announcement.
- Dialogs are named.

Two fixes came out of the review:

- **Locked rows in the Level list** read as "The Tumbleford Windmill Complete level 3 to unlock Level 4, locked.", with no pause and the level number last. They now read "Level 4, locked. The Tumbleford Windmill. Complete level 3 to unlock".
- **Badge tiles** read "…Earned 6 December 2026 . New.". "New." now comes after the criteria sentence: "…Complete your first level. New. Earned 6 December 2026".

The Hint button's computed name is "Hint , 7 of 10 left": Chrome puts a space before the hidden text. That space isn't spoken. Replacing the hidden text with an `aria-label` would fail axe's `label-content-name-mismatch`, because the visible hint count then becomes part of the button's visible text. So it is left as it is.

### VoiceOver smoke test (needs a person)

A person still has to run the real VoiceOver pass on these flows. It is tracked in #42: first play, map and list, Level Complete, Progress, badge detail, hero selection, editor and Settings.
