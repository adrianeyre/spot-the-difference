---
status: superseded by ADR-0015
---

# Levels are procedurally generated SVG scenes, not image files

We need 200 levels, each with an exactly known set of differences and hit areas. We generate every scene in code as SVG: a generator places theme objects, then applies differences to produce the Altered image. Because the generator creates the differences, their locations are known exactly (no hand-authored hit data that can drift), there are no "accidental" differences, nothing needs hosting, and the curve can be tuned by changing constants. Hit testing uses the scene's own coordinate space (the SVG `viewBox`), so it doesn't depend on rendered size or on which panel was clicked.

## Considered options

- **AI-generated raster image pairs, committed to the repo.** Richer, photographic look, but 400 images to create and check, a large repo and slow page loads, hit areas authored by hand, and a high risk of unintended differences the player can see but not score.
- **Hand-edited stock photos.** Best quality, but not feasible at 200 levels, and brings licensing overhead.

## Consequences

- The game looks illustrated rather than photographic. This is accepted for v1. The illustration is naturalistic rather than cartoon-like (amended December 2026): scenes have a horizon and perspective, so ground objects are sized by their distance and real-world scale (a dog is smaller than a person at the same depth). Shared SVG gradients give soft shading and contact shadows, and people and animals come in several looks (`variant`). Photographs were reconsidered at that point and rejected again for the reasons above.
- Because scenes are crowded, the generator checks that every changed object stays at least 70% visible (not hidden behind nearer things) in both images, and that a later difference never hides an earlier one. If a composition can't fit all its differences, the level is recomposed from the next seed in a fixed sequence, so generation stays deterministic.
- Art quality depends on the object library for each theme, so investment goes into SVG object components rather than into image files.
- The level content lives in the generator code, which makes determinism critical (see ADR-0003).
