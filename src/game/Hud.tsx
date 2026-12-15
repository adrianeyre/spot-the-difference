import styles from './Hud.module.css';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { formatTime } from './format';
import type { Mode } from '../generator/types';

/**
 * Level number, tier, found/total, elapsed time and running score (B10). In Perspective mode it
 * also names the mode beside the level and tier (PRD 0002 PB5).
 */
export function Hud({
  mode = 'classic',
  level,
  tierName,
  found,
  total,
  seconds,
  score,
  onPause,
  announcement,
  hintsLeft,
  canHint,
  onHint,
}: {
  mode?: Mode;
  level: number;
  tierName: string;
  found: number;
  total: number;
  seconds: number;
  score: number;
  onPause: () => void;
  /** The latest find, miss or completion, read out by screen readers. */
  announcement: string;
  /** Hints left for the whole game (10 to start). */
  hintsLeft: number;
  /** False when none are left, the level is done, or a hint is already showing. */
  canHint: boolean;
  onHint: () => void;
}) {
  return (
    <header className={styles.hud}>
      <div className={styles.group}>
        <span className={styles.level}>
          <span className="visually-hidden">Level </span>
          <span aria-hidden="true">Lv </span>
          {level}
        </span>
        <span className={styles.tier}>{tierName}</span>
        {mode === 'perspective' && (
          <span className={styles.mode} data-testid="hud-mode">
            Perspective
          </span>
        )}
      </div>
      <dl className={styles.stats}>
        <div>
          <dt>Found</dt>
          <dd data-testid="hud-found">
            {found} / {total}
          </dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd data-testid="hud-time">
            <time>{formatTime(seconds)}</time>
          </dd>
        </div>
        <div>
          <dt>Score</dt>
          <dd data-testid="hud-score">{score}</dd>
        </div>
      </dl>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => canHint && onHint()}
          aria-disabled={!canHint}
          aria-keyshortcuts="H"
          data-testid="hint"
        >
          <Icon name="hint" />
          <span className={styles.pauseLabel}>
            Hint<span className="visually-hidden">, {hintsLeft} of 10 left</span>
          </span>
          <span className={styles.hintCount} aria-hidden="true">
            {hintsLeft}
          </span>
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onPause}
          aria-label="Pause"
          aria-keyshortcuts="Escape P"
        >
          <Icon name="pause" />
          <span className={styles.pauseLabel}>Pause</span>
        </Button>
      </div>
      <p className="visually-hidden" role="status" aria-atomic="true" data-testid="hud-status">
        {announcement}
      </p>
    </header>
  );
}
