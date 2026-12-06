---
status: accepted
---

# Badges are 3D models built in code, rendered once to cached images, and the Game screen never needs 3D code

Badges must look like high-quality, professional 3D medallions, crisp on high-density screens. We build them in code with three.js: an extruded medallion shape, a physically based metallic material for each badge material (Bronze, Silver, Gold, Platinum), lighting from an environment map, and an embossed emblem for each badge.

The Progress grid doesn't show 24 live WebGL views. Instead, a single offscreen renderer draws each badge once to a high-resolution image (at 2–3× the device's pixel density) and keeps it in memory for the session. The grid then shows plain images. Locked badges use the same image with a CSS greyscale filter and dimming, so locked and earned badges never look out of step. Only the badge detail view of an earned badge creates a live, rotatable 3D view (React Three Fiber), and it's disposed of when the view closes. All three.js code sits in a separate, lazily loaded chunk. *(Amended when the journey map was added, see ADR-0007: the map and the Home hero now load three.js too, so the rule is no longer "the game never downloads three.js". The rule is now that the Game screen never depends on 3D code, and a level can be played, for example via the level list, without three.js ever loading.)*

## Considered options

- **Flat SVG made to look 3D** (gradients and bevels). Very light, but it reads as "fake 3D" and doesn't meet the professional-quality bar.
- **Pre-rendered PNG/WebP artwork** (Blender or AI). This could be the most polished, but it relies on outside artwork, adds several MB to the repo and the download, and every new badge or tweak means a round trip through the art tools. It also departs from the "everything is generated in code" approach of ADR-0001.
- **A live WebGL view per badge in the grid.** Browsers limit how many WebGL contexts can be open at once (often around 16). 24 or more live views would hit that limit, drain mobile batteries, and stutter while scrolling.

## Consequences

- three.js and React Three Fiber are a large dependency. The 3D chunk must stay out of the Game screen's bundle, which CI should check with a bundle-size budget.
- The first visit to the Progress page has a short render pass. Show placeholder skeletons while the images are produced.
- Devices without WebGL get a flat 2D version of the same emblem and material colour (PRD BG11).
- Badge quality depends on the emblem and material modelling code. Treat it as product art, with screenshot tests in Playwright to catch visual regressions.
