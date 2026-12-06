import { afterEach, describe, expect, it, vi } from 'vitest';

describe('sfx', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('never throws when Web Audio is unavailable', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const sfx = await import('./sfx');
    expect(() => {
      sfx.unlockAudio();
      sfx.play('find');
      sfx.play('miss');
    }).not.toThrow();
  });

  it('never throws when the context is suspended by autoplay rules', async () => {
    const resume = vi.fn(() => Promise.reject(new Error('NotAllowedError')));
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'suspended';
        resume = resume;
      },
    );
    const sfx = await import('./sfx');
    expect(() => sfx.play('complete')).not.toThrow();
    expect(resume).toHaveBeenCalled();
  });

  it('plays nothing while muted', async () => {
    const created = vi.fn();
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          created();
        }
      },
    );
    const sfx = await import('./sfx');
    sfx.setMuted(true);
    sfx.play('badge');
    expect(created).not.toHaveBeenCalled();
  });
});
