---
status: accepted
---

# The site targets WCAG 2.2 Level AA, including the game itself

Spot the Difference is built to meet the Web Content Accessibility Guidelines 2.2 at Level AA, and says so in the accessibility statement in the footer. This applies to the gameplay as well as the menus. So:

- **The board can be played by keyboard (2.1.1).** Each picture is a focusable `role="application"` region. The arrow keys move a crosshair (Shift for bigger steps, Home to re-centre), and Enter or Space checks the spot under it, through the same `hitTest` a click uses.
- **Results are announced (4.1.3).** Finds, misses, the running score, restarts and completion go through one live region in the HUD, which is always on the page.
- **Moving content can be stopped (2.2.2).** The home screen's drifting 3D scene has a pause button. The map's pulse on the current level runs twice (under five seconds) and then stays still. Reduced-motion preferences turn animation off everywhere.
- **No dragging is needed (2.5.7).** The 3D map has on-screen pan and zoom buttons, as well as the keyboard controls and the list view.
- **Focus is always managed and visible (2.4.1, 2.4.3, 2.4.7, 2.4.11).** The skip link moves focus to the screen's `<main>`. Arriving on a screen focuses its main content. Map stops that are out of view stay in the Tab order, and focusing one flies the camera to it. Focus rings have a light halo so they show over 3D scenes, and the sticky footer never hides focus (ADR-0010).
- **Names, contrast, reflow and target sizes (1.4.3, 1.4.10, 1.4.11, 2.5.3, 2.5.8, 4.1.2).** Toggles keep a fixed name and let their pressed or checked state carry on or off. Text over the 3D scene sits on solid pills. Filled stars meet 3:1 on every background, and `src/design/tokens.test.ts` checks every token pair. Headers and level names wrap at 320px, and every control is at least 24×24px.

## Considered options

- **Excluding the board as an "essential" visual puzzle.** Finding differences is inherently visual, but *pointing* is not. Keyboard play costs little and opens the game to people who can see but can't use a pointer.
- **Level AAA.** Some AAA criteria, such as 2.4.13 Focus Appearance and 1.4.6 Enhanced Contrast, mostly hold already, but we don't claim AAA.

## Consequences

- `e2e/a11y.spec.ts` and `e2e/site.spec.ts` run axe-core (WCAG 2.2 A/AA tags) on every screen and footer dialog, and check keyboard play, that focus is never obscured, the pause button and the map controls. New screens and dialogs need the same coverage.
- Known limitation: the pictures themselves can't be described to screen reader users without giving the answers away. The statement says so.
- Keyboard play and the announcements are on the Game screen's start-up path. They are part of why its JS budget is 410 KiB (ADR-0010).
