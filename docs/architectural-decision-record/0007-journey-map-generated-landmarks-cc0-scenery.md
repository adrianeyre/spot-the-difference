---
status: accepted
---

# The journey map's landmarks are generated in code; the scenery uses compressed CC0 glTF assets

The journey map needs 200 unique, high-quality 3D landmarks, one per stop. Hand-modelling 200 landmarks isn't feasible, and no asset pack has 200 distinct landmarks in one consistent style. So we generate landmarks in three.js from about 25 **landmark archetypes** (castle, lighthouse, windmill, pagoda and so on). Each archetype has seeded, deterministic variation in proportions, materials, roofs, flags and props, keyed on the level number, using the same approach as ADR-0003. Landmarks then stay unique and stable without any image or model files. Scenery that repeats a lot (trees, rocks, water, props) comes from **CC0-licensed glTF packs**, compressed with Draco or Meshopt and drawn with instancing, because good organic scenery is hard to generate in code and is easy to reuse.

The map uses a tilted camera at a fixed angle that the player can pan and zoom, but not rotate. This keeps landmark modelling to the sides you can actually see, makes LOD and culling predictable, and makes navigation simple on touch screens.

## Considered options

- **Everything from CC0 packs.** Quick and polished, but there aren't enough distinct landmarks, and the look would depend on someone else's style.
- **Everything generated in code.** Consistent and has no asset files, but organic scenery generated in code tends to look cheap, and that would undermine the professional-quality bar.
- **AI-generated or commissioned models.** Not feasible for 200 models, and it raises licensing and repo-size problems.

## Consequences

- The visual quality of landmarks depends on the archetype modelling code. Like badges (ADR-0006), treat it as product art and cover it with Playwright screenshot tests.
- Determinism tests (ADR-0003) extend to landmark parameters, so a refactor can't quietly change what a stop looks like.
- CC0 assets need a short provenance record in the repo, and a credit in Settings, even though CC0 doesn't require one.
- The map and Home hero load three.js. ADR-0006 is amended so that the rule is "the Game screen never depends on 3D code".
- Without WebGL, the accessible level list replaces the map.
