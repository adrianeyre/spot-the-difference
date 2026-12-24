---
status: accepted
---

# Levels are 3D scenes generated deterministically and pre-rendered offline, not SVG drawn in the browser

The pictures the player compares must look photoreal (PRD 0003), and **Perspective mode** needs truly different **views**, up to directly overhead or from behind (PRD 0002 V3). Flat SVG sprites can't do either: a front-facing cut-out has no top or back to show (ADR-0014). So each level is now a real 3D **scene**: a deterministic generator places realistic 3D models, applies the **differences**, and chooses the two views. An offline renderer (Blender Cycles, headless) renders the Original and Altered images at 1600×1200 and exports, for each view, every difference's **hit area** and visibility, measured from an object-ID render pass. The game ships the images (AVIF with a WebP fallback) and a small JSON file for each level, and the Game screen only draws images and tests clicks. It has no 3D code and needs no WebGL.

This supersedes ADR-0001 (procedurally generated SVG levels) and ADR-0014 (2.5D reprojection), and amends ADR-0003.

The switch was made in one release (issue #38): the SVG scene generator, the theme art, their snapshot tests and the build-time flag are gone, and a site can't be deployed unless every one of the 400 levels ships and passes validation.

## Considered options

- **Real-time 3D in the browser (three.js).** It would need no render farm, but every device would download heavy photoreal models, phones would get poorer quality, the no-WebGL path would be lost, and generating a level would blow the Game screen's load budget (PRD 0003 §5).
- **AI image generation.** Realistic, but it can't reliably make an exact, known set of differences, or show the same scene consistently from two cameras. It also brings back hand-authored hit areas and accidental differences (the risks ADR-0001 rejected).
- **Keeping SVG and only improving the artwork.** Cheaper, but it can't reach a photoreal look or overhead views.

## Consequences

- **Determinism moves offline.** The scene description (models, positions, materials, differences, views) is generated from the seed exactly as before and snapshot-tested in CI (ADR-0003). Renders aren't byte-identical across machines, so they are checked by validation (visibility, size, luminance, non-overlapping hit areas, file size), not by pixel snapshots.
- **Rendering is slow.** A full render of 800 images takes hours, so it runs in a manually triggered workflow that only re-renders levels whose scene, generator version or assets changed. Pull requests render about 10 sample levels at low quality.
- **Renders are stored outside Git history** (a release asset or a dedicated output repository, not Git LFS, which Pages deploys don't fetch). The deploy pulls a pinned render version, so a site build is reproducible.
- **ADR-0003 is amended:** `GENERATOR_VERSION` now also covers the asset set and render settings. Fingerprints are computed from the scene description. The switch from SVG to rendered levels bumps the version but keeps best scores and stars by level number (PRD 0003 RO2), as a one-off exception.
- The Game screen loses the generator, so its JS budget (`scripts/check-bundle.mjs`) can come down. In exchange, it fetches about 500 KB of images per level and prefetches the next level's.
- The showcase, How to play cards and Page not found (ADR-0013) stay 2D illustrations, but are built from these same realistic renders, with 2D overlays for their animation, instead of from live SVG scenes (PRD 0003 LI8). The SVG scene code is removed.
