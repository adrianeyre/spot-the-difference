---
status: accepted
---

# Static Vite + React SPA deployed to GitHub Pages via GitHub Actions

The game is a static single-page app built with Vite, React and TypeScript. It is published to GitHub Pages at the custom domain `https://spot-the-difference.adrianeyre.co.uk/` by a GitHub Actions workflow using the official `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages` actions, with the Pages source set to "GitHub Actions". We don't use a `gh-pages` branch. Pull requests run lint, type-check, unit tests, end-to-end tests and the build. Only `main` deploys: since ADR-0009, the deploy runs after each push's release has finished, so it includes the release commit.

## Consequences

- Vite's `base` is `/`, because the site is served from the root of its own domain (amended December 2026: it was previously `/spot-the-difference/` under `adrianeyre.github.io`). The custom domain is set in the repository's Pages settings; a `CNAME` file isn't needed because GitHub ignores it for Actions deployments. If the site ever moves back under a path, `base` and every absolute URL (ADR-0011) must change with it.
- Moving domain changes the browser origin, so progress saved in `localStorage` on the old `github.io` address does not carry over (ADR-0002).
- GitHub Pages can't rewrite URLs, so routing uses in-app state or hash-based routes rather than history-API paths. Otherwise deep links and refreshes would 404.
- There is no SSR and no server runtime. This follows from ADR-0002.
