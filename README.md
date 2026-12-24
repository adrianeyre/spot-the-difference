# Spot the Difference

[![CI](https://github.com/adrianeyre/spot-the-difference/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/adrianeyre/spot-the-difference/actions/workflows/ci.yml?query=branch%3Amain)
[![Coverage](https://codecov.io/gh/adrianeyre/spot-the-difference/graph/badge.svg?branch=main)](https://codecov.io/gh/adrianeyre/spot-the-difference)
[![Release](https://github.com/adrianeyre/spot-the-difference/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/adrianeyre/spot-the-difference/actions/workflows/release.yml)
[![Pages](https://github.com/adrianeyre/spot-the-difference/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/adrianeyre/spot-the-difference/actions/workflows/deploy.yml)
[![Latest release](https://img.shields.io/github/v/release/adrianeyre/spot-the-difference?sort=semver)](https://github.com/adrianeyre/spot-the-difference/releases/latest)
[![Live site](https://img.shields.io/badge/play-online-1f5c4a)](https://spot-the-difference.adrianeyre.co.uk/)
[![Node](https://img.shields.io/badge/node-%3E%3D26-339933?logo=node.js&logoColor=white)](package.json)
[![pnpm](https://img.shields.io/badge/pnpm-%3E%3D12-F69220?logo=pnpm&logoColor=white)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](docs/guide/development.md#typescript-versions)
[![WCAG 2.2 AA](https://img.shields.io/badge/WCAG-2.2%20AA-1f5c4a)](docs/accessibility-audit-v1.md)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-FE5196?logo=conventionalcommits&logoColor=white)](https://www.conventionalcommits.org)
[![semantic-release](https://img.shields.io/badge/semantic--release-conventionalcommits-e10079?logo=semantic-release)](https://github.com/semantic-release/semantic-release)

A free browser game: compare two near-identical pictures and find every difference, across **200 realistic levels** from Easy to Extremely Hard, chosen from a **3D journey map** and played as a hero you design. No account, no adverts, no backend: it runs entirely in your browser.

[![Spot the Difference: the Home page](docs/images/home.png)](docs/guide/screenshots.md)

## Play online

**▶ https://spot-the-difference.adrianeyre.co.uk/** works on desktop, tablet and phone, with mouse, touch or keyboard alone.

## Features

- **200 levels, five worlds.** Realistic park, city, beach, farm and underwater pictures, rendered from 3D scenes. They rise from a few large objects, simple enough for children, to busy scenes where only the slightest thing differs.
- **Perspective mode.** 200 more levels in which the second picture shows the same scene from another camera, up to directly overhead or from behind.
- **Scoring that rewards care.** +100 for each find, −50 for each miss, a time bonus of up to 1,000, and one to three stars.
- **10 hints for the whole game.** Each one rings a difference for you.
- **A 3D journey map** through four regions, with a named landmark at every stop. There is also an accessible Level list with the same choices.
- **Your own hero.** 12 themes and 12 customisation categories, a companion pet, and options you earn as you go.
- **Badges** for tier completion, mastery, milestones, skill and score, in bronze, silver, gold and platinum, with 3D medallions.
- **Accessible.** Built to WCAG 2.2 AA: keyboard play, screen reader support, reduced motion, pausable animation, and checked with axe on every screen.
- **Private.** Progress lives in your browser's local storage, and nothing leaves your device.

## Quick start

You need **Git**, **Node.js 26**, **Corepack**, which provides pnpm 12, and the **GitHub CLI**, to fetch the level images. Full per-platform steps, including installing Node, are in [Getting started](docs/guide/getting-started.md).

**macOS and Linux**

```sh
nvm install && nvm use                       # Node 26 from .nvmrc (https://github.com/nvm-sh/nvm)
npm install --global --force corepack@latest
corepack enable
git clone https://github.com/adrianeyre/spot-the-difference.git
cd spot-the-difference
pnpm install
gh auth login && pnpm render:fetch           # the level images, once (about 250 MB)
pnpm dev                                     # http://localhost:5173/
```

**Windows (PowerShell)**

```powershell
fnm install 26; fnm use 26                   # or nvm-windows: nvm install 26; nvm use 26
npm install --global --force corepack@latest # in an Administrator PowerShell with nvm-windows
corepack enable
git clone https://github.com/adrianeyre/spot-the-difference.git
cd spot-the-difference
pnpm install
gh auth login; pnpm render:fetch             # the level images, once (about 250 MB)
pnpm dev                                     # http://localhost:5173/
```

Then, on any platform:

```sh
pnpm lint && pnpm typecheck && pnpm test     # lint, types, unit tests
pnpm exec playwright install chromium        # once
pnpm build:e2e && pnpm e2e                   # end-to-end tests against a production build
```

## Screenshots

|                                                                                                                                      |                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![A level in play](docs/images/level.png)](docs/images/level.png)<br>**Playing a level.** One find ringed in white, a hint in amber | [![Level Complete](docs/images/level-complete.png)](docs/images/level-complete.png)<br>**Level Complete.** Score breakdown, stars and a new badge |
| [![Journey map](docs/images/map.png)](docs/images/map.png)<br>**Journey map.** Every level is a stop with its own landmark           | [![Progress](docs/images/progress.png)](docs/images/progress.png)<br>**Progress.** Lifetime stats and every badge                                 |
| [![Choose your hero](docs/images/hero.png)](docs/images/hero.png)<br>**Choose your hero.** 12 themes to start from                   | [![Avatar editor](docs/images/avatar-editor.png)](docs/images/avatar-editor.png)<br>**Avatar editor.** 12 categories, some earned                 |
| [![How to play](docs/images/how-to-play.png)](docs/images/how-to-play.png)<br>**How to play.** A short introduction before level 1   | [![The Home showcase](docs/images/home-showcase.png)](docs/images/home-showcase.png)<br>**How it plays.** A demo built from a real level          |
| [![Home on a phone](docs/images/home-phone.png)](docs/images/home-phone.png)<br>**On a phone.** The Home page                        | [![A level on a phone](docs/images/level-phone.png)](docs/images/level-phone.png)<br>**On a phone.** The pictures stack                           |

More are in [Screenshots](docs/guide/screenshots.md). To retake them all, run `pnpm render:fetch && pnpm build && pnpm screenshots`.

## The guide

| Page                                                                  | What's in it                                                                                         |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [Getting started](docs/guide/getting-started.md)                      | Install and run on Windows, macOS and Linux, plus troubleshooting                                    |
| [Playing the game](docs/guide/playing.md)                             | Rules, scoring, stars, hints, controls, the map, your hero, badges and saving                        |
| [Development](docs/guide/development.md)                              | Every script, the project layout, tests, screenshot baselines, level content and TypeScript versions |
| [Releases and deployment](docs/guide/releases-and-deployment.md)      | semantic-release, the GitHub Pages deploy, CI and coverage                                           |
| [Rendering level images](docs/guide/rendering.md)                     | The level pipeline: scene generator, Blender renders, validation, the render store                   |
| [Architecture](docs/guide/architecture.md)                            | The stack, key ideas and every ADR                                                                   |
| [Showcase demos](docs/guide/showcase.md)                              | The Stageshow demos and how to render each one alone                                                 |
| [SEO, icons and accessibility](docs/guide/seo-icons-accessibility.md) | Metadata, generated icons and WCAG 2.2 AA                                                            |
| [Screenshots](docs/guide/screenshots.md)                              | Every screen, and how to retake the images                                                           |

## Documentation

| Where                                                                                                   | What                                       |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| [`docs/guide/`](docs/guide/)                                                                            | The guide above                            |
| [`docs/product-requirements-document/`](docs/product-requirements-document/0001-spot-the-difference.md) | The product requirements (PRD)             |
| [`docs/architectural-decision-record/`](docs/architectural-decision-record/)                            | Architecture decisions (ADRs 0001–0016)    |
| [`docs/accessibility-audit-v1.md`](docs/accessibility-audit-v1.md)                                      | The WCAG 2.2 AA audit                      |
| [`docs/release-checklist-v1.md`](docs/release-checklist-v1.md)                                          | The v1 release checklist                   |
| [`docs/images/`](docs/images/)                                                                          | Screenshots, made by `pnpm screenshots`    |
| [`GLOSSARY.md`](GLOSSARY.md)                                                                            | The project's vocabulary                   |
| [Releases](https://github.com/adrianeyre/spot-the-difference/releases)                                  | Release notes, written by semantic-release |

## Contributing

Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:` and so on), because they set the next version. Before you open a pull request, run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build:e2e && pnpm e2e`. See [Development](docs/guide/development.md).
