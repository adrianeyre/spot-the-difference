import { describe, expect, it } from 'vitest';
import { generateScene } from '../../scenegen/generate.ts';
import { refreshedLevel, renderKey } from './render-key.mjs';

const desc = generateScene('classic', 1);
const sha = (id) => (id.startsWith('proc:') ? undefined : `sha-of-${id}`);
const key = (d, opts = {}) =>
  renderKey(d, opts.sha ?? sha, opts.settings ?? 'settings-1', opts.quality ?? 'full');

describe('render key (issue #26: only what changed re-renders)', () => {
  it('is the same for the same level, assets, settings and quality', () => {
    expect(key(desc)).toBe(key(structuredClone(desc)));
  });

  it("ignores a generator version bump that leaves the level's scene as it was", () => {
    const bumped = {
      ...desc,
      generatorVersion: desc.generatorVersion + 1,
      fingerprint: 'other-fingerprint',
    };
    expect(key(bumped)).toBe(key(desc));
  });

  it('changes when the scene changes (another composition attempt, a moved object)', () => {
    const recomposed = generateScene('classic', 1, { attempt: desc.attempt + 1 });
    expect(key(recomposed)).not.toBe(key(desc));
    const moved = structuredClone(desc);
    moved.objects[0].x += 0.5;
    expect(key(moved)).not.toBe(key(desc));
  });

  it('changes when a file of an asset the level uses changes, and only then', () => {
    const used = desc.assets.find((id) => !id.startsWith('proc:'));
    expect(used).toBeDefined();
    const changed = (id) => (id === used ? 'new-sha' : sha(id));
    expect(key(desc, { sha: changed })).not.toBe(key(desc));
    const unused = (id) => (id === 'not-used-by-this-level' ? 'new-sha' : sha(id));
    expect(key(desc, { sha: unused })).toBe(key(desc));
  });

  it('changes with the render settings and the quality', () => {
    expect(key(desc, { settings: 'settings-2' })).not.toBe(key(desc));
    expect(key(desc, { quality: 'low' })).not.toBe(key(desc));
  });
});

describe('refreshed level JSON', () => {
  const json = { id: desc.id, generatorVersion: 1, fingerprint: 'old', images: {} };

  it('takes the current generator version and fingerprint', () => {
    expect(refreshedLevel(json, desc)).toEqual({
      ...json,
      generatorVersion: desc.generatorVersion,
      fingerprint: desc.fingerprint,
    });
  });

  it('is null when nothing changed', () => {
    const current = {
      ...json,
      generatorVersion: desc.generatorVersion,
      fingerprint: desc.fingerprint,
    };
    expect(refreshedLevel(current, desc)).toBeNull();
  });
});
