import { useStorageNotice } from '../state/save';
import { Button } from './Button';
import styles from './StorageNotice.module.css';

/** One-time notice when progress can't be saved (P6). */
export function StorageNotice() {
  const { pending, dismiss } = useStorageNotice();
  if (!pending) return null;
  return (
    <div role="status" className={styles.notice}>
      <p>
        <strong>Heads up:</strong> your browser is blocking storage, so progress won’t be saved
        after you close this tab. You can still play.
      </p>
      <Button size="sm" variant="secondary" onClick={dismiss}>
        Got it
      </Button>
    </div>
  );
}
