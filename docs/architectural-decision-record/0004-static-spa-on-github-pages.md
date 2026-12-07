---
status: accepted
---

# Static Vite + React SPA deployed to GitHub Pages via GitHub Actions

The game is a static single-page app built with Vite, React and TypeScript. It is published to GitHub Pages at `https://adrianeyre.github.io/spot-the-difference/` by a GitHub Actions workflow using the official `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages` actions, with the Pages source set to "GitHub Actions". We don't use a `gh-pages` branch. Pull requests run lint, type-check, unit tests, end-to-end tests and the build. Only `main` deploys: since ADR-0009, the deploy runs after each push's release has finished, so it includes the release commit.

## Consequences

- Vite's `base` must be `/spot-the-difference/`. The repo is currently named `temp` and will be renamed to `adrianeyre/spot-the-difference` once coding is finished. The base path must match the final repo name, or every asset will return a 404.
- GitHub Pages can't rewrite URLs, so routing uses in-app state or hash-based routes rather than history-API paths. Otherwise deep links and refreshes would 404.
- There is no SSR and no server runtime. This follows from ADR-0002.
