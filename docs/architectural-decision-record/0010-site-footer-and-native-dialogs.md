---
status: accepted
---

# A sticky site footer on every screen, whose every item opens a native `<dialog>`

Every screen has a footer stuck to the bottom of the viewport. It has the same items as our other sites: **Website design**, **Version: x.y.z**, **Privacy Policy**, **Terms and Conditions**, **Cookie Policy** and **Accessibility**. Every item opens a modal dialog, including Website design (credits and a link to the source) and the version, which opens `CHANGELOG.md` (ADR-0009). The only screen without the footer is the developer-only landmark preview, which is screenshot-tested full-screen.

The footer dialogs use the platform's `<dialog>` with `showModal()` (`SiteDialog`). That puts them in the top layer, above the sticky footer and any fixed overlays, and makes the page behind them inert. They close on Escape, the backdrop or a Close button, and give focus back to the footer button that opened them. Their bodies scroll on their own and can take focus, so they can be scrolled from the keyboard.

The footer measures its own height into `--site-footer-height`, because it wraps onto more lines on narrow screens. Screens that fill the viewport (the game, the map, home) size themselves to `--app-height`, which is `100dvh` minus that height, so the footer never covers the board or the map. `html { scroll-padding-bottom }` uses the same variable, so focused elements are never scrolled behind the footer (WCAG 2.4.11).

The policy texts and the dialog shell are one chunk (`FooterDialogs`), loaded when the footer is first hovered, focused or clicked. The changelog's Markdown parser is a second chunk, loaded only when the changelog opens. The changelog is rendered to React elements, never as raw HTML.

## Considered options

- **Reuse the existing `Dialog` component** (a fixed `div` with a hand-written focus trap). It's fine for in-game menus, but it doesn't make the page behind it inert, and it sits in the same stacking context as the footer.
- **Plain links to separate pages.** The app is a hash-routed SPA (ADR-0004). Separate routes would lose the player's place mid-level, and we want the same pattern as our other sites.
- **A fixed (not sticky) footer laid over the content.** It would cover the bottom of the game board and the map's controls.

## Consequences

- Any new full-viewport screen must use `--app-height`, not `100dvh`, and anything fixed to the bottom (like the storage notice) must sit at `--site-footer-height` or above.
- The footer's buttons are on every screen's start-up path, so the Game screen's JS budget (`scripts/check-bundle.mjs`) rose from 400 to 410 KiB. That increase also covers keyboard play and status announcements (ADR-0012).
- The Privacy, Cookie and Accessibility texts must change whenever what the game stores or how it behaves changes. The Cookie Policy reads the storage key from `src/persistence/schema.ts`, so it can't drift.
