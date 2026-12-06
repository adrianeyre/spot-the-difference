# Avatar asset spike: findings (issue #25)

**Outcome: GO.** A CC0 rigged base character plus parts modelled in code in the same style gives a consistent, professional avatar. All 200 options fit in about 1.4 MB, well under the ~4 MB budget. ADR-0008 is amended to record what changed from the original plan.

## What was proven

| Spike requirement | Result | Where |
| --- | --- | --- |
| A rigged base character in glTF playing idle, walk, cheer and wave | Kenney *Mini Characters* skeleton (7 bones). `idle` and `walk` come from the pack; `cheer` and `wave` were authored for this project as keyframes in the build script. | `public/assets/avatar/rig.glb`, `scripts/build-avatar.mjs` (`AUTHORED`) |
| At least one part per mesh category attached to the skeleton | Every mesh category is done, not just one part each: 10 theme outfits, 29 hair styles, 14 facial hair styles, 24 headwear items, 24 accessories, 14 companions, plus a shared head. That's 128 part files in all. | `public/assets/avatar/parts/*.glb` |
| Tinting of hair, skin, eyes and outfit | Each primitive's material is a named *slot* (`skin`, `hair`, `iris`, `primary`, `secondary`, `accent`, …). The runtime sets the slot colour from the option, so the colour options need no extra assets. Shading from the pack's palette texture is baked into vertex colours, so a tint keeps the light/dark detail. | `src/three/avatar/assemble.ts` |
| A mechanism for face expressions | The 12 expressions are swappable face-geometry parts (eyes, brows, mouth) on the head bone. Morph targets and texture swaps weren't needed because the style has no face texture. | `scripts/avatar/parts.mjs` (`FACES`) |
| Size per part against the ~4 MB budget | Parts run from 3.0 to 41.3 KiB (10.6 KiB on average) and the rig is 10.9 KiB. The whole set on disk is about 1.4 MB. The heaviest single avatar (rig, head and the largest option in every category) is about 142 KiB. CI checks both numbers (`pnpm avatar-budget`). | `public/assets/avatar/manifest.json`, `scripts/check-avatar-budget.mjs` |

## Sources and licences

| Source | Licence | Used for |
| --- | --- | --- |
| [Kenney Mini Characters 2.0](https://opengameart.org/content/mini-characters), SHA-256 `add348e9…41bb7`, verified from `License.txt` in the archive | CC0 1.0 | Skeleton, idle and walk clips, head block, theme body meshes |
| Original work (this repo) | Released with the game | Hair, facial hair, headwear, accessories, companions, faces, cheer and wave clips |

The full per-part record is in `public/assets/avatar/PROVENANCE.md`, written by `pnpm assets:avatar`. Settings and the Website design page credit Kenney even though CC0 doesn't require it.

## Findings and changes to the plan in ADR-0008

1. **Rigid sockets instead of skinning.** Every Kenney character shares one skeleton with identical bind poses, and every vertex is weighted to a single bone. So the parts are split per bone and parented straight to bones, with no skinned meshes. That is cheaper to render, simpler to author, and can't produce skinning artefacts.
2. **No textures, so no KTX2.** The pack uses a small palette texture. Baking it into vertex colours plus slot materials removes every texture from the avatar, so KTX2/Basis isn't needed. Meshes use Meshopt compression (`EXT_meshopt_compression`).
3. **Gaps are modelled in code, not Blender.** No CC0 pack offered ~100 matching hair, hat and accessory meshes for this skeleton. Instead they're built from chamfered primitives in `scripts/avatar/geometry.mjs`, matching Kenney's blocky, bevelled style, and exported to glTF at build time. A screenshot matrix (`e2e/visual-avatar-badges.spec.ts`) guards that the look stays consistent.
4. **Hair under hats.** A shader clip (discarding fragments above a per-hat height on the head bone) stops hair poking through headwear without needing separate "hat hair" meshes.

## Gaps and risks

- The look is deliberately stylised and blocky to match the base pack. That suits the adult, calm direction because it is restrained and not cartoon-cute, but it is not realistic.
- Adding new themes means picking a Kenney body (`THEME_BODIES`) and authoring garment overlays. Expect about half a day per theme.
- Animations are shared by every body, so a very wide outfit can clip arms during `cheer`. None of the current options does.

## Effort

The spike and full asset build took about 2.5 days: one for the pipeline, rig and tinting, one and a half for the 128 parts and their review screenshots. The remaining runtime and editor work (issues #26–#33) builds directly on this pipeline.
