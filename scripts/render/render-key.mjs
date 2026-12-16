/**
 * A level's render key (ADR-0015, issue #26): what its images depend on. A level already in the
 * render store with the same key is reused; any other is re-rendered.
 *
 * The key covers the level's scene (its description, including its recorded composition
 * attempt), the file of every asset it uses, the render settings (the renderer's and the
 * encoder's code, scenegen/inputs.ts) and the quality. It leaves out the generator version and
 * the fingerprint (which used to hash the version too), as the fingerprint does (ADR-0003): a
 * version bump re-renders only the levels whose scene, assets or render settings changed.
 */
import { hashString, stableStringify } from '../../src/generator/hash.ts';

/**
 * @param desc the level's scene description (scenegen/)
 * @param assetSha256 asset id → sha256 of its prepared file (undefined for procedural assets)
 * @param renderSettings hash of the render settings (scenegen/inputs.ts renderSettingsHash)
 * @param quality 'full' or 'low'
 */
export function renderKey(desc, assetSha256, renderSettings, quality) {
  const scene = { ...desc, generatorVersion: undefined, fingerprint: undefined };
  const assets = desc.assets.map((id) => `${id}:${assetSha256(id) ?? 'procedural'}`);
  return hashString(stableStringify({ scene, assets, renderSettings, quality }));
}

/**
 * A reused level's JSON brought up to date with the current scene description: the images and
 * hit areas are the same, but its generator version and fingerprint follow the generator (the
 * game reads the fingerprint from the store's index). Returns null when nothing changed.
 */
export function refreshedLevel(json, desc) {
  if (json.generatorVersion === desc.generatorVersion && json.fingerprint === desc.fingerprint) {
    return null;
  }
  return { ...json, generatorVersion: desc.generatorVersion, fingerprint: desc.fingerprint };
}
