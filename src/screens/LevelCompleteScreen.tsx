import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { LEVEL_COUNT } from '../generator/constants';
import { tierName } from '../generator/difficulty';
import { getLastAttempt } from '../state/session';
import { useSave } from '../state/save';
import { Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { LinkButton } from '../components/Button';
import { formatTime } from '../game/format';
import { SCORING } from '../game/scoring';
import { BadgeReveal } from '../badges/BadgeReveal';
import { useAvatarConfig } from '../avatar/state';
import { AvatarPortrait } from '../avatar/AvatarPortrait';
import type { AvatarConfig } from '../avatar/config';
import { hasWebGL, prefersReducedMotion } from '../platform';
import { modeProgress } from '../progress/progression';
import { levelHash } from '../router/router';
import type { Mode } from '../generator/types';
import styles from './LevelCompleteScreen.module.css';

const AvatarStage = lazy(() => import('../three/avatar/AvatarStage'));

/**
 * The player's avatar cheering (AV10). The 3D stage loads lazily after the results are on
 * screen, so they never wait for it; without WebGL it's a 2D portrait.
 */
function CheeringAvatar({ config }: { config: AvatarConfig }) {
  const webgl = useMemo(() => hasWebGL(), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLoad(true), 150);
    return () => window.clearTimeout(id);
  }, []);
  const portrait = <AvatarPortrait config={config} className={styles.portrait} />;
  return (
    <div className={styles.avatar} aria-hidden="true" data-testid="complete-avatar">
      {!ready && portrait}
      {webgl && load && (
        <Suspense fallback={null}>
          <div className={[styles.stage, ready ? styles.stageReady : ''].join(' ')}>
            <AvatarStage
              config={config}
              animation="cheer"
              reducedMotion={reduced}
              label=""
              onReady={() => setReady(true)}
            />
          </div>
        </Suspense>
      )}
    </div>
  );
}

/**
 * Score breakdown, stars, new-best indicator and Next / Replay / Map (§5.6). On wide screens the
 * card spreads across the width (avatar, stars and actions beside the score and any new badges)
 * so the whole result fits on one screen. In Perspective mode the results, best score and stars
 * are Perspective ones, and Next and Replay stay in Perspective mode (PRD 0002 PX4).
 */
export default function LevelCompleteScreen({
  level,
  mode = 'classic',
}: {
  level: number;
  mode?: Mode;
}) {
  const save = useSave();
  const attempt = getLastAttempt(level, mode);
  const record = modeProgress(save, mode).levels[level];
  const avatar = useAvatarConfig();
  const name = `${mode === 'perspective' ? 'Perspective level' : 'Level'} ${level}`;

  if (!attempt) {
    // Reached by refresh or deep link: show the saved best, if any.
    return (
      <Screen title={name} back={{ href: '#/map', label: 'Map' }}>
        <div className={styles.card}>
          {record?.completed ? (
            <>
              <p>
                Best score: <strong>{record.bestScore ?? '—'}</strong>
              </p>
              <Stars count={record.stars ?? 0} size="lg" />
            </>
          ) : (
            <p>No result to show for this level yet.</p>
          )}
          <div className={styles.actions}>
            <LinkButton variant="ghost" href="#/map">
              Map
            </LinkButton>
          </div>
        </div>
      </Screen>
    );
  }

  // The level's tier and par time as played (its rendered level's, when it was rendered).
  const { result, newBest, tier, parTimeSeconds } = attempt;
  const hasNext = level < LEVEL_COUNT;
  return (
    <Screen title="Level complete!" back={{ href: '#/map', label: 'Map' }} wide compact>
      <div className={[styles.card, styles.split].join(' ')}>
        <div className={styles.hero}>
          {avatar && <CheeringAvatar config={avatar} />}
          <p className={styles.sub}>
            {name} · {tierName(tier)}
          </p>
          <div className={styles.stars}>
            <Stars count={result.stars} size="lg" />
          </div>
          {newBest && (
            <p className={styles.newBest} role="status">
              New best!
            </p>
          )}
        </div>
        <div className={styles.details}>
          <table className={styles.breakdown}>
            <caption className="visually-hidden">Score breakdown</caption>
            <tbody>
              <tr>
                <th scope="row">Finds</th>
                <td>
                  {result.finds} × {SCORING.findPoints}
                </td>
                <td>+{result.findPoints}</td>
              </tr>
              <tr>
                <th scope="row">Misses</th>
                <td>
                  {result.misses} × {SCORING.missPenalty}
                </td>
                <td>{result.missPoints > 0 ? `−${result.missPoints}` : '0'}</td>
              </tr>
              <tr>
                <th scope="row">Time</th>
                <td>
                  <time>{formatTime(result.elapsedSeconds)}</time> of {formatTime(parTimeSeconds)}{' '}
                  par
                </td>
                <td />
              </tr>
              <tr>
                <th scope="row">Time bonus</th>
                <td />
                <td>+{result.timeBonus}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td />
                <td data-testid="level-total">{result.score}</td>
              </tr>
            </tfoot>
          </table>
          <BadgeReveal ids={attempt.newBadges} />
        </div>
        <div className={[styles.actions, styles.splitActions].join(' ')}>
          {hasNext && (
            <LinkButton variant="primary" size="lg" href={levelHash('play', mode, level + 1)}>
              Next level
            </LinkButton>
          )}
          <LinkButton variant="secondary" href={levelHash('play', mode, level)}>
            Replay
          </LinkButton>
          <LinkButton variant="ghost" href="#/map">
            Map
          </LinkButton>
        </div>
      </div>
    </Screen>
  );
}
