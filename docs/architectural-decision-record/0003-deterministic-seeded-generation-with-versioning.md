---
status: accepted
---

# Level generation is deterministic, snapshot-tested and versioned

Since levels exist only as generator code (see ADR-0001), an innocent refactor could quietly turn level 37 into a different picture and make saved best scores meaningless. To prevent this:

- Every level is generated from a seeded PRNG keyed on its level number. The generator never uses `Math.random`, the current time or anything else environment-dependent, and floating-point output is rounded to a fixed precision.
- Unit tests snapshot the generated scene data for every level, so any change in output fails CI.
- When a change to level content is intended, it requires updating the snapshots **and** bumping a `GENERATOR_VERSION` constant.
- Each saved best score stores a fingerprint (a hash) of the level it was earned on. When the app loads, any best score whose fingerprint no longer matches the current level is dropped, along with its stars. The level **stays unlocked**, so progression is never lost. Earned **badges** are stored separately and are never revoked by this check.

## Considered options

- **Pre-generating levels to static JSON at build time.** This freezes content in data files instead of in tests. It was rejected because it adds a build step and duplicates the source of truth, and the snapshot tests give the same protection.
- **Using `GENERATOR_VERSION` alone, without fingerprints.** Simpler, but any version bump would wipe best scores on all 200 levels even when only a few changed.
