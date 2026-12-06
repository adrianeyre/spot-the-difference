import { useEffect, useRef } from 'react';
import { BADGES_BY_ID, MATERIAL_NAMES } from './badges';
import { BadgeArt } from './BadgeArt';
import { play } from '../audio/sfx';
import styles from './BadgeReveal.module.css';

/**
 * Reveals badges earned by this completion on the Level Complete screen (BG9): a short rise and
 * shine with the badge sound, or a static reveal under reduced motion (the CSS drops the motion).
 */
export function BadgeReveal({ ids }: { ids: readonly string[] }) {
  const played = useRef(false);
  useEffect(() => {
    if (played.current || ids.length === 0) return;
    played.current = true;
    const t = window.setTimeout(() => play('badge'), 450);
    return () => window.clearTimeout(t);
  }, [ids]);
  if (ids.length === 0) return null;
  const names = ids.map((id) => BADGES_BY_ID.get(id)?.name ?? id);
  return (
    <section className={styles.reveal} aria-labelledby="reveal-h" data-testid="badge-reveal">
      <h2 id="reveal-h" className={styles.title}>
        {ids.length === 1 ? 'New badge' : `${ids.length} new badges`}
      </h2>
      <p className="visually-hidden" role="status">
        You earned {names.join(', ')}.
      </p>
      <ul className={styles.list}>
        {ids.map((id, i) => {
          const def = BADGES_BY_ID.get(id);
          if (!def) return null;
          return (
            <li key={id} className={styles.item} style={{ animationDelay: `${300 + i * 180}ms` }}>
              <span className={styles.medal}>
                <BadgeArt id={id} locked={false} />
                <span className={styles.shine} aria-hidden="true" />
              </span>
              <span className={styles.name}>{def.name}</span>
              <span className={styles.material}>{MATERIAL_NAMES[def.material]}</span>
            </li>
          );
        })}
      </ul>
      <a className={styles.link} href="#/progress">
        See all badges
      </a>
    </section>
  );
}
