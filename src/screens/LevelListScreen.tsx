import { TIERS } from '../generator/constants';
import type { Mode } from '../generator/types';
import { useSave } from '../state/save';
import {
  isModeUnlocked,
  levelState,
  modeProgress,
  PERSPECTIVE_UNLOCK_LEVEL,
  totalScore,
} from '../progress/progression';
import type { SaveData } from '../persistence/schema';
import { levelHash } from '../router/router';
import { landmarkName } from '../world/landmarks';
import { Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { LinkButton } from '../components/Button';
import styles from './LevelListScreen.module.css';

/**
 * Accessible, non-3D list of all 200 levels grouped by tier (JM10). Same lock/play rules as the
 * journey map: only the current level and completed levels are playable (JM9). Below the Classic
 * levels are Perspective mode's, locked until Classic level 10 is completed (PRD 0002 M3, M4).
 */
export default function LevelListScreen({ embedded = false }: { embedded?: boolean }) {
  const save = useSave();
  const perspectiveOpen = isModeUnlocked(save, 'perspective');
  const list = (
    <>
      <p className={styles.total}>
        Total score:{' '}
        <strong data-testid="total-score">{totalScore(save).toLocaleString('en-GB')}</strong>
      </p>
      <ModeLevels save={save} mode="classic" />
      <section
        aria-labelledby="mode-perspective"
        className={styles.mode}
        data-testid="perspective-levels"
      >
        <h2 id="mode-perspective" className={styles.modeTitle}>
          Perspective mode
        </h2>
        <p className={styles.modeIntro}>
          The right-hand picture shows the same scene from a different angle.
        </p>
        {perspectiveOpen ? (
          <>
            <p className={styles.total}>
              Perspective total score:{' '}
              <strong data-testid="perspective-total-score">
                {totalScore(save, 'perspective').toLocaleString('en-GB')}
              </strong>
            </p>
            <ModeLevels save={save} mode="perspective" />
          </>
        ) : (
          <p className={styles.modeLocked} data-testid="perspective-locked">
            <LockIcon /> Complete Classic level {PERSPECTIVE_UNLOCK_LEVEL} to unlock
          </p>
        )}
      </section>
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

/** One mode's levels, by tier. */
function ModeLevels({ save, mode }: { save: SaveData; mode: Mode }) {
  const records = modeProgress(save, mode).levels;
  const prefix = mode === 'classic' ? 'tier' : `${mode}-tier`;
  return (
    <>
      {TIERS.map((tier) => {
        const done = Array.from(
          { length: tier.last - tier.first + 1 },
          (_, i) => tier.first + i,
        ).filter((l) => records[l]?.completed).length;
        const Heading = mode === 'classic' ? 'h2' : 'h3';
        return (
          <section key={tier.id} aria-labelledby={`${prefix}-${tier.id}`} className={styles.tier}>
            <Heading id={`${prefix}-${tier.id}`}>
              {tier.name}{' '}
              <span className={styles.count}>
                ({done} of {tier.last - tier.first + 1} complete)
              </span>
            </Heading>
            <ol className={styles.grid} start={tier.first}>
              {Array.from({ length: tier.last - tier.first + 1 }, (_, i) => tier.first + i).map(
                (level) => (
                  <LevelItem
                    key={level}
                    mode={mode}
                    level={level}
                    state={levelState(save, level, mode)}
                    record={records[level]}
                  />
                ),
              )}
            </ol>
          </section>
        );
      })}
    </>
  );
}

function LockIcon() {
  return (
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
    </svg>
  );
}

function LevelItem({
  mode,
  level,
  state,
  record,
}: {
  mode: Mode;
  level: number;
  state: 'completed' | 'current' | 'locked';
  record?: { bestScore: number | null; stars: number | null };
}) {
  const name = landmarkName(level);
  const stars = record?.stars ?? 0;
  const best = record?.bestScore;
  const label = mode === 'perspective' ? 'Perspective level' : 'Level';
  if (state === 'locked') {
    return (
      <li className={[styles.item, styles.locked].join(' ')}>
        {/* Read as "Level 4, locked. The Tumbleford Windmill. Complete level 3 to unlock". */}
        <span className="visually-hidden">
          {label} {level}, locked.
        </span>
        <span className={styles.num} aria-hidden="true">
          {level}
        </span>
        <span className={styles.name}>{name}</span>
        <span className="visually-hidden">.</span>
        <span className={styles.meta}>
          <LockIcon /> Complete level {level - 1} to unlock
        </span>
      </li>
    );
  }
  // Perspective links carry their own data attribute, so `a[data-level]` still means Classic.
  const dataAttr =
    mode === 'perspective' ? { 'data-perspective-level': level } : { 'data-level': level };
  return (
    <li
      className={[styles.item, state === 'current' ? styles.current : styles.completed].join(' ')}
    >
      <a href={levelHash('play', mode, level)} className={styles.link} {...dataAttr}>
        <span className={styles.num}>
          <span className="visually-hidden">{label} </span>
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
