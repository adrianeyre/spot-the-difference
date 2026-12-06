import { TIERS } from '../generator/constants';
import { useSave } from '../state/save';
import { levelState, totalScore } from '../progress/progression';
import { landmarkName } from '../world/landmarks';
import { Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { LinkButton } from '../components/Button';
import styles from './LevelListScreen.module.css';

/**
 * Accessible, non-3D list of all 200 levels grouped by tier (JM10). Same lock/play rules as the
 * journey map: only the current level and completed levels are playable (JM9).
 */
export default function LevelListScreen({ embedded = false }: { embedded?: boolean }) {
  const save = useSave();
  const list = (
    <>
      <p className={styles.total}>
        Total score:{' '}
        <strong data-testid="total-score">{totalScore(save).toLocaleString('en-GB')}</strong>
      </p>
      {TIERS.map((tier) => {
        const done = Array.from(
          { length: tier.last - tier.first + 1 },
          (_, i) => tier.first + i,
        ).filter((l) => save.levels[l]?.completed).length;
        return (
          <section key={tier.id} aria-labelledby={`tier-${tier.id}`} className={styles.tier}>
            <h2 id={`tier-${tier.id}`}>
              {tier.name}{' '}
              <span className={styles.count}>
                ({done} of {tier.last - tier.first + 1} complete)
              </span>
            </h2>
            <ol className={styles.grid} start={tier.first}>
              {Array.from({ length: tier.last - tier.first + 1 }, (_, i) => tier.first + i).map(
                (level) => (
                  <LevelItem
                    key={level}
                    level={level}
                    state={levelState(save, level)}
                    record={save.levels[level]}
                  />
                ),
              )}
            </ol>
          </section>
        );
      })}
    </>
  );
  if (embedded) return list;
  return (
    <Screen
      title="Levels"
      back={{ href: '#/', label: 'Home' }}
      actions={
        <LinkButton href="#/map" size="sm" variant="secondary">
          Journey map
        </LinkButton>
      }
      wide
    >
      {list}
    </Screen>
  );
}

function LevelItem({
  level,
  state,
  record,
}: {
  level: number;
  state: 'completed' | 'current' | 'locked';
  record?: { bestScore: number | null; stars: number | null };
}) {
  const name = landmarkName(level);
  const stars = record?.stars ?? 0;
  const best = record?.bestScore;
  if (state === 'locked') {
    return (
      <li className={[styles.item, styles.locked].join(' ')}>
        {/* Read as "Level 4, locked. The Tumbleford Windmill. Complete level 3 to unlock". */}
        <span className="visually-hidden">Level {level}, locked.</span>
        <span className={styles.num} aria-hidden="true">
          {level}
        </span>
        <span className={styles.name}>{name}</span>
        <span className="visually-hidden">.</span>
        <span className={styles.meta}>
          <svg width="12" height="14" viewBox="0 0 14 16" aria-hidden="true">
            <rect
              x="1.75"
              y="7"
              width="10.5"
              height="8"
              rx="1.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path d="M4 7V5a3 3 0 0 1 6 0v2" stroke="currentColor" strokeWidth="1.5" fill="none" />
          </svg>{' '}
          Complete level {level - 1} to unlock
        </span>
      </li>
    );
  }
  return (
    <li
      className={[styles.item, state === 'current' ? styles.current : styles.completed].join(' ')}
    >
      <a href={`#/play/${level}`} className={styles.link} data-level={level}>
        <span className={styles.num}>
          <span className="visually-hidden">Level </span>
          {level}
        </span>
        <span className={styles.name}>{name}</span>
        <span className={styles.meta}>
          {state === 'current' ? (
            <span className={styles.play}>
              <span className="visually-hidden">Current level. </span>Play
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M5 12h14M13 6l6 6-6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          ) : (
            <>
              <span className="visually-hidden">Completed. </span>
              <Stars count={stars} size="sm" />{' '}
              <span>
                <span className="visually-hidden">Best score </span>
                {best ?? '—'}
              </span>
            </>
          )}
        </span>
      </a>
    </li>
  );
}
