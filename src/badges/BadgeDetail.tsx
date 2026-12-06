import { lazy, Suspense, useEffect, useMemo } from 'react';
import { BADGES_BY_ID, MATERIAL_NAMES, markBadgesSeen } from './badges';
import { formatEarnedDate, progressText } from './format';
import { BadgeArt } from './BadgeArt';
import { FlatBadge } from './FlatBadge';
import { saveStore, useSave } from '../state/save';
import { hasWebGL, prefersReducedMotion } from '../platform';
import { Dialog } from '../components/Dialog';
import { Button } from '../components/Button';
import styles from './BadgeDetail.module.css';

const BadgeViewer = lazy(() => import('../three/badges/BadgeViewer'));

/**
 * Badge detail view (BG8): earned badges show an interactive 3D medallion and the earned date;
 * locked badges show a large greyscale still with criteria and progress. Focus is trapped in the
 * dialog (N1); the live 3D view is disposed when it closes (ADR-0006).
 */
export function BadgeDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const save = useSave();
  const def = BADGES_BY_ID.get(id);
  const earned = save.badges[id];
  const webgl = useMemo(() => hasWebGL(), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  useEffect(() => {
    if (earned && !earned.seen) saveStore.update((d) => markBadgesSeen(d, [id]));
  }, [earned, id]);
  if (!def) return null;
  const p = def.progress(save);
  const pct = Math.min(100, Math.round((p.current / p.target) * 100));
  return (
    <Dialog title={def.name} onClose={onClose} className={styles.dialog}>
      <p className={styles.meta}>
        {MATERIAL_NAMES[def.material]} badge · {earned ? 'Earned' : 'Locked'}
      </p>
      <div className={styles.stage}>
        {earned && webgl ? (
          <Suspense fallback={<BadgeArt id={id} locked={false} />}>
            <BadgeViewer
              id={id}
              reducedMotion={reduced}
              label={`${def.name} medallion. Drag, or use the arrow keys, to turn it.`}
            />
          </Suspense>
        ) : earned ? (
          <FlatBadge emblem={def.emblem} material={def.material} className={styles.flat} />
        ) : (
          <BadgeArt id={id} locked />
        )}
      </div>
      <p className={styles.criteria}>{def.criteria}</p>
      {earned ? (
        <p className={styles.date}>Earned on {formatEarnedDate(earned.earnedAt)}</p>
      ) : def.showProgress ? (
        <div className={styles.progress}>
          <div
            className={styles.bar}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={p.target}
            aria-valuenow={p.current}
            aria-label={`Progress towards ${def.name}`}
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className={styles.count}>{progressText(p)}</p>
        </div>
      ) : (
        <p className={styles.date}>Not earned yet.</p>
      )}
      <div className={styles.actions}>
        <Button variant="primary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}
