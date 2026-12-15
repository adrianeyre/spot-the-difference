import { TIERS } from '../generator/constants';
import type { Mode } from '../generator/types';
import { useSave } from '../state/save';
import { useShownMode } from '../state/mode';
import { isModeUnlocked, levelState, modeProgress, totalScore } from '../progress/progression';
import type { SaveData } from '../persistence/schema';
import { levelHash } from '../router/router';
import { landmarkName } from '../world/landmarks';
import { Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { LinkButton } from '../components/Button';
import { ModeSwitch } from '../components/ModeSwitch';
import styles from './LevelListScreen.module.css';

/**
 * Accessible, non-3D list of all 200 levels grouped by tier (JM10). Same lock/play rules as the
 * journey map: only the current level and completed levels are playable (JM9). A mode switch
 * shows Classic or Perspective levels (PRD 0002 PX3); Perspective is locked until Classic level
 * 10 is completed (M3, M4). Embedded in the map screen, the map's own switch picks the mode.
 */
export default function LevelListScreen({
  embedded = false,
  mode: embeddedMode,
}: {
  embedded?: boolean;
  /** The mode to show when embedded (the journey map's switch). */
  mode?: Mode;
}) {
  const save = useSave();
  const [shown, setMode] = useShownMode(save);
  const mode = embeddedMode ?? shown;
  const list = (
    <div data-testid="level-list" data-mode={mode}>
      {!embedded && (
        <ModeSwitch
          mode={mode}
          onChange={setMode}
          perspectiveOpen={isModeUnlocked(save, 'perspective')}
          className={styles.switch}
        />
      )}
      {mode === 'perspective' && (
        <p className={styles.modeIntro}>
          The right-hand picture shows the same scene from a different angle.
        </p>
      )}
      <p className={styles.total}>
        {mode === 'perspective' ? 'Perspective total score' : 'Total score'}:{' '}
        <strong data-testid="total-score">{totalScore(save, mode).toLocaleString('en-GB')}</strong>
      </p>
      <ModeLevels save={save} mode={mode} />
    </div>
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
        return (
          <section key={tier.id} aria-labelledby={`${prefix}-${tier.id}`} className={styles.tier}>
            <h2 id={`${prefix}-${tier.id}`}>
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
          <LockIcon /> Complete {mode === 'perspective' ? 'Perspective ' : ''}level {level - 1} to
          unlock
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
