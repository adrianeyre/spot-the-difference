/**
 * Pausable stopwatch (PRD T1–T2). Time accrues only while running; pause reasons (menu open,
 * tab hidden, overlay) stack so the timer resumes only when every reason has cleared.
 */
export type PauseReason = 'menu' | 'hidden' | 'overlay' | 'not-started' | 'complete';

export class GameTimer {
  private accumulated = 0;
  private startedAt: number | null = null;
  private readonly reasons = new Set<PauseReason>(['not-started']);

  constructor(private readonly now: () => number = () => performance.now()) {}

  get running(): boolean {
    return this.startedAt !== null;
  }

  /** Elapsed active milliseconds. */
  elapsedMs(): number {
    return this.accumulated + (this.startedAt === null ? 0 : this.now() - this.startedAt);
  }

  pause(reason: PauseReason): void {
    this.reasons.add(reason);
    this.update();
  }

  resume(reason: PauseReason): void {
    this.reasons.delete(reason);
    this.update();
  }

  isPausedFor(reason: PauseReason): boolean {
    return this.reasons.has(reason);
  }

  reset(): void {
    this.accumulated = 0;
    this.startedAt = null;
    this.reasons.clear();
    this.reasons.add('not-started');
  }

  private update(): void {
    const shouldRun = this.reasons.size === 0;
    if (shouldRun && this.startedAt === null) {
      this.startedAt = this.now();
    } else if (!shouldRun && this.startedAt !== null) {
      this.accumulated += this.now() - this.startedAt;
      this.startedAt = null;
    }
  }
}
