---
status: accepted
---

# Level generation is deterministic, snapshot-tested and versioned

Since levels exist only as generator code (see ADR-0001), an innocent refactor could quietly turn level 37 into a different picture and make saved best scores meaningless. To prevent this:

- Every level is generated from a seeded PRNG keyed on its level number. The generator never uses `Math.random`, the current time or anything else environment-dependent, and floating-point output is rounded to a fixed precision.
- Unit tests snapshot the generated scene data for every level, so any change in output fails CI.
- When a change to level content is intended, it requires updating the snapshots **and** bumping a `GENERATOR_VERSION` constant.
- Each saved best score stores a fingerprint (a hash) of the level it was earned on. When the app loads, any best score whose fingerprint no longer matches the current level is dropped, along with its stars. The level **stays unlocked**, so progression is never lost. Earned **badges** are stored separately and are never revoked by this check.

### Amendment (December 2026): modes

With **Perspective mode** (PRD 0002, ADR-0014), a level is identified by its **mode** and number, not by its number alone:

- Perspective levels are seeded in their own namespace (`spot-the-difference/perspective/level/N`), so Perspective level N is a different scene from Classic level N. Classic seeds are unchanged.
- Snapshot tests cover all 400 levels. Classic snapshots must not change when the Perspective work lands.
- Saved progress, best scores, stars and fingerprints are keyed by `(mode, level)`. A save written before modes existed migrates on load: everything in it becomes Classic progress, and nothing is lost.
- There is still one `GENERATOR_VERSION`. Because fingerprints are per level, a change that only affects Perspective levels drops only Perspective best scores.

### Amendment (December 2026): pre-rendered 3D scenes

With realistic level images (PRD 0003, ADR-0015), a level is a 3D scene description generated from the seed and rendered offline:

- Seeds and namespaces are unchanged. The generator now outputs a scene description (models, positions, materials, differences, views), and that is what the snapshot tests cover.
- `GENERATOR_VERSION` also covers the asset set and the render settings. Fingerprints are computed from the scene description, not from the rendered images, which aren't byte-identical across machines.
- The switch from SVG to rendered levels bumps `GENERATOR_VERSION` once, but keeps best scores and stars by level number instead of dropping them (PRD 0003 RO2). After that switch, the fingerprint check applies as before.
- In practice (issue #36): a fingerprint hashes the scene description **without** the version number, so a bump only drops scores on levels whose scene changed. The scene snapshot also records hashes of the asset set and the render settings, so changing either fails CI until the version is bumped. A save checked against the last SVG version (1) is recognised as coming from before the switch: its results are kept and rebound to the rendered levels' fingerprints, taken from the render store's index. Until the switch was made for good (issue #38, which removed the SVG generator and its snapshots), the same applied in reverse if it was rolled back.

## Considered options

- **Pre-generating levels to static JSON at build time.** This freezes content in data files instead of in tests. It was rejected because it adds a build step and duplicates the source of truth, and the snapshot tests give the same protection.
- **Using `GENERATOR_VERSION` alone, without fingerprints.** Simpler, but any version bump would wipe best scores on all 200 levels even when only a few changed.
