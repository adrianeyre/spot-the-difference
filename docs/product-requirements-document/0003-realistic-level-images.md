# PRD: Realistic level images

- **Status:** Approved for build
- **Extends:** [PRD 0001: Spot the Difference (v1)](0001-spot-the-difference.md) and [PRD 0002: Perspective mode](0002-perspective-mode.md). Everything in them still applies unless this document says otherwise.
- **Vocabulary:** terms in **bold** are defined in [`GLOSSARY.md`](../../GLOSSARY.md)

## 1. Summary

The pictures the player compares, the **Original image** and **Altered image** of every **level** in both **modes**, become high-resolution, realistic and professional-looking. Each **scene** is built as a real 3D world from realistic models and rendered offline as photoreal 2D images (ADR-0015). Because a scene is truly 3D, **Perspective mode** can show it from totally different **views**, up to directly overhead or from behind (PRD 0002, as amended). Difficulty starts genuinely simple and grows steadily harder in both modes. The illustrations built from level pictures (the Home showcase, How to play cards and Page not found) use the same realistic renders.

## 2. Goals

1. Photoreal, professional level images in both modes, sharp on high-density screens.
2. Perspective views that are genuinely different camera angles, from a modest turn in Easy to overhead and from behind in Extremely Hard.
3. An Easy tier that a first-time player finds simple, and a smooth climb to a hard Extremely Hard tier.
4. The Game screen stays fast on a mid-range phone, works without WebGL and needs no backend (ADR-0002).
5. Players keep all their progress.

## 3. Non-goals

- Changing the look of the journey map, Home hero, avatar, badges, logo or icons. They stay as they are.
- Real-time 3D on the Game screen, or free camera control by the player.
- Photographic human faces. People in scenes have realistic proportions and materials, but stylised faces.
- New themes. The five themes stay, and new ones are separate work.
- Mixing old flat levels with new realistic levels in a release.

## 4. Functional requirements

### 4.1 Art direction

| ID | Requirement |
|----|-------------|
| AD1 | Level images are **photoreal**: physically based materials, real-world textures and natural lighting (HDRI sky light, soft shadows, ambient occlusion). |
| AD2 | People in scenes have realistic proportions, clothing and materials but **stylised faces**, so they never look uncanny. |
| AD3 | **Style-frame gate:** before mass rendering, each theme has one Easy and one Extremely Hard level rendered in both modes, including an overhead view, and the product owner approves them. |
| AD4 | All five themes (Park, City Street, Beach, Farm, Underwater) are kept. People appear inside the themes. Underwater has realistic water: caustics, depth haze and suspended particles. |

### 4.2 Level images

| ID | Requirement |
|----|-------------|
| LI1 | Every level, in both modes, is a deterministic 3D scene built from realistic models and rendered offline (ADR-0015). The Original and Altered images are two renders of that scene, from that level's two **views**. |
| LI2 | Images are rendered at **1600×1200** and shipped as **AVIF with a WebP fallback**, each at most **250 KB**. A blurred placeholder of about 20 KB or less is shown until the full image arrives. |
| LI3 | Each difference's **hit area** in each view is exported with the renders. Hit areas follow the object's rendered outline (with the 24 CSS px minimum, L8) and never overlap within a view (L10). |
| LI4 | The game fetches only the current level's images and prefetches the next level's in the same mode. |
| LI5 | A render of the same level, **generator version** and asset set always shows the same scene and the same differences (N5, as amended in §5). |
| LI6 | A difference is at least 70% visible in **both** views, measured from the renders, never estimated. A change caused only by the view (cropping, hiding, shadows or reflections from a new angle) is never a difference (V6). |
| LI7 | Every colour or material difference changes relative luminance by the minimum delta (L7), measured on the rendered pixels. |
| LI8 | **Illustrations stay 2D but realistic.** The Home showcase, the How to play cards and Page not found show flat 2D images taken from the realistic level renders, at the same quality as the game. Their animation (cursor, rings, the "Another angle" crossfade) is 2D overlays on those images (ADR-0013). The old flat SVG scene art is retired. |

### 4.3 Difficulty ramp (both modes)

This replaces the indicative ramp in PRD 0001 L5 and L6.

| ID | Requirement |
|----|-------------|
| DR1 | **Easy starts simple**: level 1 has 6–10 large, well-separated objects on a clean background and 3 large, obvious differences. |
| DR2 | Difficulty climbs smoothly within and across tiers (tunable constants, indicative): differences 3 → 10; objects 6–10 → about 120; the smallest difference from about 15% → about 1.5% of image width; backgrounds from plain to busy. |
| DR3 | **Difference kinds** are introduced one tier at a time, from blatant to subtle: Easy adds, removes or swaps objects and makes large colour changes; Medium adds size, position and rotation changes; Hard adds material and texture changes and small colour shifts; Extremely Hard adds lighting, shadow and reflection changes and fine detail changes. Each new kind first appears in an easy form at the start of its tier. |
| DR4 | Each difference kind declares the views it can be seen from (a changed sign face can't be used with an overhead view). The generator only uses a kind where both views can show it. |

### 4.4 Rollout and progress

| ID | Requirement |
|----|-------------|
| RO1 | The realistic levels are built behind a build-time flag. All 400 levels and the illustrations switch over in **one release**, once every theme passes its style-frame gate and all renders pass validation. |
| RO2 | Progress is kept by level number: unlocks, best scores, stars and badges stay. The generator version is bumped, but the fingerprint check (ADR-0003) doesn't drop scores for this one change. |
| RO3 | Every asset used is credited in Settings with its source and licence (ADR-0016). |

## 5. Non-functional requirements

PRD 0001 §5 still applies, with these changes:

- **N4 (performance), replaced for the Game screen:** on a mid-range phone over fast 4G, the first level image is visible within **1.5 s** and the board is playable within **2.5 s** of opening the level. The Home first contentful paint target (< 1.5 s) and JM12 are unchanged.
- **N5 (determinism), amended:** a given level, mode, generator version and asset set always yields the same scene description and the same differences. Snapshot tests cover the scene descriptions; renders are checked by validation, not pixel snapshots (ADR-0015).
- **N6 (hosting), amended:** renders are static files on GitHub Pages. The whole site stays under **1 GB**.
- **N7 (new), render pipeline:** a full render of all 800 level images runs in a manually triggered workflow and only re-renders levels whose scene, generator version or assets changed. Pull requests render a sample of about 10 levels at low quality.

## 6. Success criteria / acceptance

1. Every level image in both modes is a photoreal 1600×1200 render, at most 250 KB, and the product owner has approved each theme's style frames.
2. Perspective views follow the ladder in PRD 0002 V3, including overhead views in Hard and Extremely Hard.
3. Level 1 of each mode is simple (6–10 objects, 3 obvious differences), and the ramp in §4.3 holds across all 200 levels of each mode.
4. All 400 levels pass validation: every difference is at least 70% visible in both views, meets the size and luminance minimums, and has non-overlapping hit areas in each view.
5. The Game screen meets the amended N4 on a mid-range phone profile, and works without WebGL.
6. The showcase, How to play cards and Page not found show realistic 2D images from the renders, with their animations working as before.
7. Existing saves keep every unlock, best score, star and badge after the switch.

## 7. Architectural decisions

- [ADR-0015](../architectural-decision-record/0015-levels-pre-rendered-offline-from-3d-scenes.md): levels are pre-rendered offline from 3D scenes (supersedes ADR-0001 and ADR-0014, amends ADR-0003)
- [ADR-0016](../architectural-decision-record/0016-asset-sourcing-and-private-asset-store.md): CC0 assets first, paid assets in a private store
