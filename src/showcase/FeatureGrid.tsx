import { AvatarTile, BadgeTile, LevelsTile, PerspectiveTile } from './tiles';
import { HAS_LEVEL_PICTURES } from './demoLevel';
import styles from './FeatureGrid.module.css';

/**
 * The feature grid under Home's demo (stageshow bento.md, "hero and strip"): a wide levels
 * picture beside a stat, then a statement, a badge and the hero picker. Neighbours differ in
 * kind, copy is page type above each picture, and pictures are decorative: the copy says it.
 * Last, across the full width, Perspective mode: one real level straight on and from overhead (PRD 0002 PX8).
 */
export function FeatureGrid() {
  return (
    <ul className={styles.grid} aria-label="Features">
      <li className={[styles.tile, styles.hero].join(' ')}>
        <div className={styles.copy}>
          <h3 className={styles.heading}>200 levels, five worlds.</h3>
          <p className={styles.body}>
            Park, beach, city, farm and underwater scenes, from Easy to Extremely Hard.
          </p>
        </div>
        <div className={styles.picture} aria-hidden="true">
          <LevelsTile />
        </div>
      </li>
      <li className={[styles.tile, styles.stat].join(' ')}>
        <p className={styles.lead}>Stuck?</p>
        <p className={styles.number}>10</p>
        <p className={styles.body}>
          hints for the whole game. Each one rings a difference for you.
        </p>
      </li>
      <li className={[styles.tile, styles.statement].join(' ')}>
        <p className={styles.say}>
          Free to play.{' '}
          <span>No account, no adverts, and your progress stays in this browser.</span>
        </p>
      </li>
      <li className={styles.tile}>
        <div className={styles.copy}>
          <h3 className={styles.heading}>Earn badges.</h3>
          <p className={styles.body}>For milestones, speed, sharp eyes and big scores.</p>
        </div>
        <div className={styles.picture} aria-hidden="true">
          <BadgeTile />
        </div>
      </li>
      <li className={styles.tile}>
        <div className={styles.copy}>
          <h3 className={styles.heading}>Choose your hero.</h3>
          <p className={styles.body}>Your traveller walks the journey map with you.</p>
        </div>
        <div className={styles.picture} aria-hidden="true">
          <AvatarTile />
        </div>
      </li>
      <li className={[styles.tile, styles.wide].join(' ')} data-testid="perspective-tile">
        <div className={styles.copy}>
          <h3 className={styles.heading}>Perspective mode.</h3>
          <p className={styles.body}>
            Complete Classic level 10 to unlock 200 more levels, where the right-hand picture shows
            the same scene from a different angle.
          </p>
        </div>
        {HAS_LEVEL_PICTURES && (
          <div className={styles.picture} aria-hidden="true">
            <PerspectiveTile />
          </div>
        )}
      </li>
    </ul>
  );
}
