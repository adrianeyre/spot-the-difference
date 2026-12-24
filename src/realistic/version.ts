/**
 * Generator versions for realistic levels (ADR-0003, as amended by ADR-0015; PRD 0003 RO2).
 *
 * Plain constants with no browser or build-time dependencies, so the scene generator
 * (scenegen/, run by Node) and the app share them.
 */

/**
 * The generator version of realistic levels. It covers the scene generator (scenegen/), the
 * asset set (render/assets/manifest.json) and the render settings (render/blender/): bump it
 * whenever any of them changes on purpose, then refresh the scene snapshot
 * (`pnpm scenegen:snapshot`). The snapshot test fails if one changes without a bump.
 *
 * A level's fingerprint is computed from its scene description, not from this number or the
 * rendered pixels, so a bump only drops best scores on levels whose scene actually changed.
 */
export const GENERATOR_VERSION = 18;

/**
 * The last generator version of the SVG levels. A save checked against it, or an earlier one,
 * is from before the switch to rendered levels: when it loads in a build with realistic levels,
 * its results are kept by level number (PRD 0003 RO2) instead of being checked by fingerprint.
 * Fixed for good: the SVG generator is removed at the switch.
 */
export const LAST_SVG_GENERATOR_VERSION = 1;

/**
 * Whether a save checked against `saveVersion` loads across the switch between SVG and rendered
 * levels in a build whose generator version is `appVersion`. Either way round: if the switch is
 * rolled back (the flag turned off again), a save that has already crossed it keeps its results
 * too, rather than losing every one to the SVG levels' different fingerprints.
 */
export const crossesSwitch = (saveVersion: number, appVersion: number): boolean =>
  saveVersion <= LAST_SVG_GENERATOR_VERSION !== appVersion <= LAST_SVG_GENERATOR_VERSION;
