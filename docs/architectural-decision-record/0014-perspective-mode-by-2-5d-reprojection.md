---
status: superseded by ADR-0015
---

# Perspective mode re-projects the 2D SVG scene from a shifted camera (2.5D), rather than rendering levels in 3D

**Perspective mode** shows the Altered image from a different **view** of the same scene, so the player has to match objects across camera angles. Scenes today are flat SVG (ADR-0001): every object is a sprite placed at a screen position `(x, y, size)`, and depth is only implied by `y` (lower on screen means nearer and bigger). There is no 3D world to point a second camera at.

We add a thin 2.5D layer to the generator. Each ground object's screen position is inverted, through the scene's existing horizon and perspective rules, into a ground-plane position (lateral offset and depth). The scene is then projected again through a second camera that is slid sideways, turned (yaw), raised or lowered, or zoomed. Objects stay **front-facing billboards**: their position, size, draw order (overlaps) and framing change between views, but their artwork does not. The Original image keeps the standard camera, and only the Altered image's view moves. How far it moves, the **view shift**, is a fifth difficulty dimension, tuned per tier like the other four (PRD 0002).

Because the two images no longer line up, a **difference** has a **hit area per view**, not one hit area shared by both images. Clicks are tested against the clicked image's own hit areas. The generator only places differences on objects that are at least 70% visible in **both** views, so a change that only the camera causes (an object cropped by the frame or hidden behind another) is never a difference.

## Considered options

- **True 3D scenes in three.js.** This gives real rotation, including seeing objects from the side or behind. But every object in the SVG library would have to be rebuilt as a 3D model. The Game screen would then depend on 3D code, which ADR-0006 and ADR-0007 rule out (it keeps a level playable without WebGL). Level generation would also blow the 200 ms budget on a mid-range phone (PRD N4).
- **2D image transforms** (mirror, rotate or skew the whole Altered picture). These are cheap, but they are not a change of camera. A mirrored scene is learnt and undone in a level or two, so it doesn't build the spatial skill the mode is for.
- **Moving both cameras symmetrically.** This would split the view shift between the two images, but it leaves the player with no "true" reference picture, and the Original image would no longer match what Classic mode shows.

## Consequences

- The camera can't orbit far. Past about 40–45° of yaw, flat billboards visibly fail to turn, so the view shift is capped there, and height changes are kept modest so objects don't show their (non-existent) tops.
- Sky and backdrop elements need a parallax rule of their own (distant layers move less than the ground), owned by each theme's backdrop renderer.
- The level model gains a per-view description: the Altered image's camera and per-view hit areas. Classic levels use the same model with an identity view, so Classic output must stay **byte-identical**. The snapshot tests (ADR-0003) enforce this.
- Board code that relies on "the same point on either image is the same place" (PRD B4) has to read hit areas per image. That includes hit testing, hint rings and miss placement.
- The reprojection and the per-view invariants run when a level is generated, so they are on the Game screen's start-up path. Its JS budget (`scripts/check-bundle.mjs`) rose from 410 to 425 KiB.
- If photographic or truly 3D scenes are ever wanted, this decision would be superseded along with ADR-0001.
