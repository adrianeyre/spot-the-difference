# SEO, icons and accessibility

## SEO

- `index.html` carries the title, description and canonical URL, the Open Graph and X/Twitter cards, and schema.org `VideoGame` structured data.
- `public/` holds the Web App Manifest, `browserconfig.xml` and `sitemap.xml`.
- Submit the sitemap in Google Search Console. On a GitHub Pages project site, crawlers only read a `robots.txt` at the domain root, so this site doesn't ship one (ADR-0011).

## Icons

Icons cover every major platform:

- an SVG favicon, plus a 16, 32 and 48 px `.ico`
- the 180 px Apple touch icon
- 192 and 512 px manifest icons, with maskable versions for Android
- Windows tiles

All of them are drawn in code by `scripts/build-icons.mjs` (`pnpm assets:icons`), which also draws the social sharing image (ADR-0011).

## Accessibility

The site is built to meet **WCAG 2.2 Level AA** (ADR-0012). The sticky footer and its dialogs are set out in ADR-0010. The accessibility statement is in the site footer.

- **Automated checks:** `e2e/a11y.spec.ts` runs axe-core on every screen and footer dialog, at desktop and phone sizes, and expects zero violations.
- **Reduced motion:** `e2e/reduced-motion.spec.ts` proves that, with `prefers-reduced-motion`, nothing moves on any screen. That includes the 3D scenes and the demos.
- **Keyboard and focus:** e2e tests check keyboard play (a crosshair moved with the arrow keys), focus trapping in dialogs, and that the sticky footer never hides focus (WCAG 2.4.11).
- **Pausing:** the moving Home scene and the looping showcase demo each have a pause button (WCAG 2.2.2).
- **No-3D alternative:** the Level list offers every choice the 3D journey map does.

The full audit, with what is tested, what was fixed and what still needs a person (a VoiceOver pass), is in [`docs/accessibility-audit-v1.md`](../accessibility-audit-v1.md).
