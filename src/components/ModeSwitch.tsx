import { useId } from 'react';
import type { Mode } from '../generator/types';
import { PERSPECTIVE_UNLOCK_LEVEL } from '../progress/progression';
import styles from './ModeSwitch.module.css';

/** The unlock explanation shown wherever Perspective mode is locked (PRD 0002 M3). */
export const PERSPECTIVE_LOCKED_TEXT = `Complete Classic level ${PERSPECTIVE_UNLOCK_LEVEL} to unlock`;

const OPTIONS: ReadonlyArray<{ mode: Mode; label: string }> = [
  { mode: 'classic', label: 'Classic' },
  { mode: 'perspective', label: 'Perspective' },
];

/**
 * The mode switch on Home, the journey map and the level list (PRD 0002 PX1–PX3): a segmented
 * control built from native radio buttons, so arrow keys move between modes and screen readers
 * announce a labelled radio group (§5, N1). Before Classic level 10 is completed, Perspective is
 * shown but disabled, with the unlock explanation beside it and linked to it (M3).
 */
export function ModeSwitch({
  mode,
  onChange,
  perspectiveOpen,
  className,
}: {
  mode: Mode;
  onChange: (mode: Mode) => void;
  perspectiveOpen: boolean;
  className?: string;
}) {
  const name = useId();
  const noteId = `${name}-locked`;
  return (
    <fieldset
      role="radiogroup"
      className={[styles.switch, className].filter(Boolean).join(' ')}
      data-testid="mode-switch"
      data-mode={mode}
    >
      <legend className="visually-hidden">Mode</legend>
      <div className={styles.options}>
        {OPTIONS.map((o) => {
          const locked = o.mode === 'perspective' && !perspectiveOpen;
          return (
            <label
              key={o.mode}
              className={styles.option}
              data-checked={mode === o.mode}
              data-locked={locked}
            >
              <input
                type="radio"
                name={name}
                value={o.mode}
                checked={mode === o.mode}
                disabled={locked}
                aria-describedby={locked ? noteId : undefined}
                onChange={() => onChange(o.mode)}
                className={styles.input}
              />
              {locked && <LockIcon />}
              <span>{o.label}</span>
            </label>
          );
        })}
      </div>
      {!perspectiveOpen && (
        <p id={noteId} className={styles.note} data-testid="mode-locked">
          {PERSPECTIVE_LOCKED_TEXT}
        </p>
      )}
    </fieldset>
  );
}

function LockIcon() {
  return (
    <svg width="11" height="13" viewBox="0 0 14 16" aria-hidden="true" className={styles.lock}>
      <rect x="1" y="7" width="12" height="9" rx="2" fill="currentColor" />
      <path d="M4 7V5a3 3 0 0 1 6 0v2" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );
}
