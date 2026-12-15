---
status: accepted
---

# SEO lives in static `index.html` metadata, and every icon is generated from code

The app is a client-rendered SPA on GitHub Pages with hash routes (ADR-0004). Search engines therefore see one page, so all SEO goes into that page's static `<head>`: a descriptive title and meta description, a canonical URL, robots directives, Open Graph and X/Twitter cards with a 1200×630 image, and schema.org JSON-LD (`WebSite` plus `VideoGame`/`WebApplication`: free, in-browser, single-player, with its accessibility features). `public/sitemap.xml` lists the one URL. A `<noscript>` block gives crawlers and users without JavaScript a real heading and description.

Every icon and the social image is drawn in code by `scripts/build-icons.mjs` (`pnpm assets:icons`), in the design tokens' colours. The output is committed. It covers:

- an SVG favicon, plus a 16/32/48px `favicon.ico` drawn from a bolder small-size version of the artwork
- the 180px full-bleed `apple-touch-icon.png`
- 192px and 512px Web App Manifest icons, with maskable versions whose artwork stays inside the 80% safe zone
- a Windows tile (`browserconfig.xml`)
- `og-image.png`, rendered in a headless browser so it uses the game's own typefaces

The manifest (`manifest.webmanifest`) makes the game installable.

## Considered options

- **Pre-rendering or SSR per route** would allow per-screen SEO, but it needs history routing and a server, which ADR-0002 and ADR-0004 rule out. Every screen apart from Home is gameplay, so there is little to index anyway.
- **Hand-made or third-party icon generator output.** We couldn't regenerate it, and it would drift from the design tokens.
- **No `robots.txt`.** While the site lived under `adrianeyre.github.io/spot-the-difference/`, it couldn't have one, because crawlers only read it at the domain root. Since the move to its own domain (December 2026) it is served from the root, so `public/robots.txt` allows everything and points to the sitemap.

## Consequences

- The absolute URLs (canonical, `og:url`, `og:image`, the sitemap and the JSON-LD) are hard-coded to `https://spot-the-difference.adrianeyre.co.uk/`, as are `siteUrl` in `src/legal/links.ts`, the domain printed on `og-image.png`, and `robots.txt`. Update them all if the site moves.
- Changing the artwork or the brand colours means editing the script and re-running `pnpm assets:icons`. `e2e/site.spec.ts` checks that every icon, the manifest and the sitemap are served.
