---
status: accepted
---

# The avatar is a rigged, modular glTF character with parts attached to bone sockets and tinted materials

The avatar has to look professional, play skeletal animations (idle, walk, cheer, wave) and support 200 options. Unlike the landmarks (ADR-0007), characters modelled in code look like toys, so here we deliberately break from "everything is generated in code".

The avatar is one rigged base character (stylised, slightly chibi proportions) in glTF. Mesh options (avatar theme outfits, hair styles, facial hair, headwear, accessories, companion pets, body shapes) are separate glTF parts. They're attached to named bone sockets or bound to the shared skeleton. Colour options (hair colour, skin tone, eye colour, outfit palette) are **material tints** on the same meshes rather than separate assets, which covers about 80 of the 200 options at almost no cost. Face expressions are morph targets or texture swaps. Assets use CC0 modular character packs where possible. Any gaps are modelled in Blender and committed with a provenance record. Textures are KTX2/Basis, meshes are compressed with Meshopt, and each part loads only when needed.

## Considered options

- **Avatar modelled in code from primitive shapes.** Consistent with ADR-0001/0007 and needs no asset files, but it falls short of the professional-quality bar, and skeletal animation becomes hand-written maths.
- **A hosted avatar service (Ready Player Me-style).** Professional results, but it needs a third-party backend (against ADR-0002), ties the game to that service staying alive, and the style wouldn't match.
- **One whole model per combination.** Impossible, because the combinations multiply.

## Consequences

- **The biggest delivery risk in the project** is finding about 120 mesh parts that look consistent and professional and fit one skeleton. A timeboxed asset-sourcing spike must prove this works before the editor is built.
- The repo will hold binary assets (~4 MB budget for the base character, animations and editor parts). Use Git LFS if the total grows a lot.
- Option IDs are a stable public contract (PRD AV9). Renaming or removing a part means a fallback mapping, never a reused ID.
- Licences for all third-party parts are recorded and credited in Settings.

## Amendment (December 2026): outcome of the asset spike

The spike (issue #25, [findings](../avatar-spike-findings.md)) was a **go**, with these changes to the approach above:

- **Base pack.** Kenney *Mini Characters* (CC0) provides the skeleton, the idle and walk clips, the head and the theme bodies. Cheer and wave are authored keyframes.
- **Rigid bone sockets, not skinning.** Every vertex in the pack is weighted to a single bone, so parts are split per bone and parented directly to bones. No part is a skinned mesh.
- **Gaps are modelled in code, at build time, not in Blender.** Hair, facial hair, headwear, accessories, faces and companions are made from chamfered primitives in `scripts/avatar/` that match the pack's style, then exported to glTF by `pnpm assets:avatar`. This is a narrow return to ADR-0001's "generated in code", for parts only, because no CC0 pack had ~100 matching parts.
- **Expressions are swappable face parts**, not morph targets or texture swaps.
- **No textures, so no KTX2.** Palette shading is baked into vertex colours, and tints are applied through named material slots. Meshes use Meshopt.
- **Budget.** About 1.4 MB for all 200 options, and about 142 KiB for the heaviest single avatar. CI enforces both (`pnpm avatar-budget`), so Git LFS isn't needed.
