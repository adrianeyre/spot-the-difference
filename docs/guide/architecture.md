# Architecture

A client-only single-page app: no backend, no account, no tracking.

## Stack

| Area | Choice |
| --- | --- |
| UI | [React 19](https://react.dev) with CSS Modules |
| Build | [Vite](https://vite.dev), with TypeScript 7 for type-checking |
| 3D | [three.js](https://threejs.org) with [React Three Fiber](https://github.com/pmndrs/react-three-fiber), meshopt-compressed glTF |
| Levels | SVG scenes generated in code from a seeded PRNG |
| Storage | `localStorage`, behind a versioned save schema |
| Hosting | GitHub Pages, deployed by GitHub Actions |
| Tests | Vitest, Playwright and axe-core |
| Releases | semantic-release with Conventional Commits |

## Key ideas

- **Levels are code, not files.** Each level's picture and differences come from its level number through a deterministic generator. A `GENERATOR_VERSION` and per-level fingerprints keep saved scores honest when the generator changes.
- **Two modes, one generator.** Classic and Perspective levels share the scenes, themes and difficulty curve. A Perspective level adds a **view**: the Altered image's camera, which re-projects each object from its ground position (ADR-0014). Classic levels use the identity view, so their output is unchanged. Progress, best scores, stars and fingerprints are saved per mode.
- **3D stays off the game path.** The journey map, the Home hero, avatars and badges use three.js, but the Game screen's bundle has no 3D code. With realistic levels (ADR-0015) it has no scene generator either: it shows a level's two rendered images and tests clicks against their hit areas, and works without WebGL. `pnpm bundle-check` enforces this.
- **Everything works without 3D.** The Level list mirrors the journey map, and the Home page has a 2D fallback scene.
- **Accessible by default.** The target is WCAG 2.2 AA, with automated axe, keyboard and reduced-motion tests.

## Architectural decision records

| ADR | Decision |
| --- | --- |
| [0001](../architectural-decision-record/0001-procedurally-generated-svg-levels.md) | Procedurally generated SVG levels |
| [0002](../architectural-decision-record/0002-client-only-no-backend.md) | Client-only, no backend |
| [0003](../architectural-decision-record/0003-deterministic-seeded-generation-with-versioning.md) | Deterministic seeded generation with versioning |
| [0004](../architectural-decision-record/0004-static-spa-on-github-pages.md) | Static SPA on GitHub Pages |
| [0005](../architectural-decision-record/0005-toolchain-and-version-policy.md) | Toolchain and version policy |
| [0006](../architectural-decision-record/0006-code-modelled-3d-badges-rendered-to-images.md) | Code-modelled 3D badges rendered to images |
| [0007](../architectural-decision-record/0007-journey-map-generated-landmarks-cc0-scenery.md) | Journey map: generated landmarks, CC0 scenery |
| [0008](../architectural-decision-record/0008-modular-rigged-gltf-avatar.md) | Modular rigged glTF avatar |
| [0009](../architectural-decision-record/0009-semantic-release-two-job-workflow.md) | semantic-release two-job workflow |
| [0010](../architectural-decision-record/0010-site-footer-and-native-dialogs.md) | Site footer and native dialogs |
| [0011](../architectural-decision-record/0011-seo-metadata-and-generated-icons.md) | SEO metadata and generated icons |
| [0012](../architectural-decision-record/0012-wcag-2-2-aa-conformance.md) | WCAG 2.2 AA conformance |
| [0013](../architectural-decision-record/0013-stageshow-product-illustrations.md) | Stageshow product illustrations |
| [0014](../architectural-decision-record/0014-perspective-mode-by-2-5d-reprojection.md) | Perspective mode by 2.5D reprojection |

The product requirements are in the [PRD](../product-requirements-document/0001-spot-the-difference.md) and its [Perspective mode extension](../product-requirements-document/0002-perspective-mode.md), and the project's vocabulary is in the [Glossary](../../GLOSSARY.md).
