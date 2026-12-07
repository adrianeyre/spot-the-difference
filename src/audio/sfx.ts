/**
 * Short sound effects (PRD A1), synthesised in code with the Web Audio API: no audio files, so
 * there are no third-party licences. There is no background music.
 *
 * Audio never blocks or throws: if the browser restricts autoplay, lacks Web Audio, or the
 * context is suspended, sounds are silently skipped.
 */
export type Sfx = 'find' | 'miss' | 'complete' | 'badge';

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let failed = false;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
}

export function isMuted(): boolean {
  return muted;
}

function context(): Ctx | null {
  if (failed) return null;
  if (ctx) return ctx;
  try {
    const AC: typeof AudioContext | undefined =
      typeof window !== 'undefined'
        ? (window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined;
    if (!AC) {
      failed = true;
      return null;
    }
    ctx = new AC();
    return ctx;
  } catch {
    failed = true;
    return null;
  }
}

/** Call from a user gesture so later sounds are allowed to play. Safe to call repeatedly. */
export function unlockAudio(): void {
  const c = context();
  if (c && c.state === 'suspended') c.resume().catch(() => undefined);
}

function tone(
  c: Ctx,
  at: number,
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; gain?: number; slideTo?: number } = {},
) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, at);
  if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, at + dur);
  const peak = opts.gain ?? 0.2;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(c.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

const SOUNDS: Record<Sfx, (c: Ctx, t: number) => void> = {
  find: (c, t) => {
    tone(c, t, 784, 0.12, { type: 'triangle', gain: 0.22 });
    tone(c, t + 0.08, 1175, 0.22, { type: 'sine', gain: 0.2 });
  },
  miss: (c, t) => {
    tone(c, t, 220, 0.22, { type: 'square', gain: 0.06, slideTo: 130 });
    tone(c, t, 110, 0.22, { type: 'triangle', gain: 0.12, slideTo: 80 });
  },
  complete: (c, t) => {
    [523, 659, 784, 1047].forEach((f, i) =>
      tone(c, t + i * 0.11, f, 0.32, { type: 'triangle', gain: 0.18 }),
    );
    tone(c, t + 0.44, 1568, 0.5, { type: 'sine', gain: 0.1 });
  },
  badge: (c, t) => {
    [880, 1109, 1319, 1760, 2217].forEach((f, i) =>
      tone(c, t + i * 0.07, f, 0.4, { type: 'sine', gain: 0.12 }),
    );
    tone(c, t, 440, 0.7, { type: 'triangle', gain: 0.1 });
  },
};

export function play(name: Sfx): void {
  if (muted) return;
  try {
    const c = context();
    if (!c || c.state !== 'running') {
      // Try to resume for next time; never wait for it.
      c?.resume().catch(() => undefined);
      return;
    }
    SOUNDS[name](c, c.currentTime + 0.01);
  } catch {
    // Audio must never break the game.
  }
}

/** Credits for Settings (A1: assets are licence-compatible and credited). */
export const AUDIO_CREDITS = [
  {
    title: 'Sound effects',
    author: 'Spot the Difference contributors',
    detail: 'Synthesised in code with the Web Audio API; no third-party audio files.',
    licence: 'Same as this project',
  },
];
