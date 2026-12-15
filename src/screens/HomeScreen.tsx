import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useSave } from '../state/save';
import {
  currentLevel,
  hasPlayedAny,
  isModeUnlocked,
  totalScore,
  totalStars,
} from '../progress/progression';
import { useShownMode } from '../state/mode';
import { levelHash } from '../router/router';
import { ModeSwitch } from '../components/ModeSwitch';
import { landmarkName } from '../world/landmarks';
import { LinkButton } from '../components/Button';
import { Icon } from '../components/Icon';
import { FallbackScene } from '../home/FallbackScene';
import { LogoPuzzle } from '../home/LogoPuzzle';
import { hasWebGL, prefersReducedMotion } from '../platform';
import { useArrivalFocus } from '../components/useArrivalFocus';
import { badgeName, hasUnseenBadges, latestBadge } from '../badges/badges';
import styles from './HomeScreen.module.css';

const HomeHero = lazy(() => import('../map/HomeHero'));
// Avatar code stays out of the entry bundle (and so off the Game path, AV9).
const HomePortrait = lazy(() => import('../avatar/HomePortrait'));
// The below-the-fold showcase (Stageshow demos) is its own chunk, fetched after first paint.
const HomeShowcase = lazy(() => import('../showcase/HomeShowcase'));

// Whether the player paused the moving background, remembered for the rest of the visit.
let heroPaused = false;

/**
 * Calm, inviting entry point (H1–H5): an instant fallback scene, then a 3D hero that fades in,
 * the logo puzzle, Play / Continue, and secondary actions.
 */
export default function HomeScreen() {
  const save = useSave();
  const returning = hasPlayedAny(save);
  // Continue and the stats line follow the mode switch, which starts on the last-played mode (PX1).
  const [mode, setMode] = useShownMode(save);
  const level = currentLevel(save, mode);
  // The 3D backdrop stays where it first focused; a mode switch shouldn't rebuild it.
  const [heroLevel] = useState(level);
  const [show3d, setShow3d] = useState(false);
  const [showcase, setShowcase] = useState(false);
  const [heroReady, setHeroReady] = useState(false);
  const [paused, setPaused] = useState(heroPaused);
  const [reducedMotion] = useState(prefersReducedMotion);
  const main = useRef<HTMLElement>(null);
  useArrivalFocus(main);
  const hasNewBadge = hasUnseenBadges(save);
  const latest = latestBadge(save);
  const [webgl] = useState(() => hasWebGL());

  useEffect(() => {
    document.title = 'Spot the Difference';
    // Load the 3D hero and the showcase only after first paint so the page is never blank (H2, N4).
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
    };
    const start = () => {
      setShowcase(true);
      if (webgl) setShow3d(true);
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(start, { timeout: 1200 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(start, 300);
    return () => window.clearTimeout(id);
  }, [webgl]);

  return (
    <main id="main" tabIndex={-1} ref={main} className={styles.page}>
      <div className={styles.home}>
        <div className={styles.backdrop}>
          <FallbackScene />
          {show3d && (
            <div
              className={[styles.hero, heroReady ? styles.heroReady : ''].join(' ')}
              data-testid="home-hero"
            >
              <Suspense fallback={null}>
                <HomeHero
                  focusLevel={heroLevel}
                  onReady={() => setHeroReady(true)}
                  paused={paused}
                />
              </Suspense>
            </div>
          )}
        </div>
        {/* The scene drifts for as long as the page is open, so it can be paused (WCAG 2.2.2). */}
        {show3d && !reducedMotion && (
          <button
            type="button"
            className={styles.motionToggle}
            aria-pressed={paused}
            onClick={() => {
              heroPaused = !paused;
              setPaused(!paused);
            }}
          >
            <Icon name="pause" size={16} />
            Pause animation
          </button>
        )}
        <div className={styles.content}>
          <LogoPuzzle />
          {!webgl && save.avatar && (
            <Suspense fallback={null}>
              <HomePortrait className={styles.portrait} />
            </Suspense>
          )}
          <div className={styles.cta}>
            {returning ? (
              <>
                <LinkButton
                  variant="primary"
                  size="lg"
                  href={levelHash('play', mode, level)}
                  className={styles.play}
                >
                  Continue: {mode === 'perspective' ? 'Perspective' : 'Level'} {level}
                  <Icon name="arrow" size={20} />
                </LinkButton>
                <ModeSwitch
                  mode={mode}
                  onChange={setMode}
                  perspectiveOpen={isModeUnlocked(save, 'perspective')}
                />
                <p className={styles.landmark}>
                  Next stop: <strong>{landmarkName(level)}</strong>
                </p>
                <p className={styles.stats} data-testid="home-stats">
                  <span className="visually-hidden">
                    {mode === 'perspective' ? 'Perspective mode: ' : 'Classic mode: '}
                  </span>
                  <span>
                    <strong>{totalScore(save, mode).toLocaleString('en-GB')}</strong> points
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={styles.starStat}>
                    <strong>{totalStars(save, mode)}</strong>
                    <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.star}>
                      <path d="M12 2.6l2.41 6.68 7.1.23-5.61 4.36 1.98 6.82L12 16.7l-5.88 3.99 1.98-6.82-5.61-4.36 7.1-.23z" />
                    </svg>
                    <span className="visually-hidden"> stars</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{latest ? <>Latest badge: {badgeName(latest)}</> : 'No badges yet'}</span>
                </p>
              </>
            ) : (
              <>
                <LinkButton
                  variant="primary"
                  size="lg"
                  href={save.avatar ? '#/play/1' : '#/hero/1'}
                  className={styles.play}
                >
                  Play
                  <Icon name="arrow" size={20} />
                </LinkButton>
                {/* Perspective mode is shown, locked, from the start (M3). */}
                <ModeSwitch mode="classic" onChange={setMode} perspectiveOpen={false} />
              </>
            )}
          </div>
          <nav aria-label="More" className={styles.secondary}>
            <LinkButton href="#/map" variant="plain" className={styles.navLink}>
              <Icon name="map" /> Map
            </LinkButton>
            <LinkButton href="#/progress" variant="plain" className={styles.navLink}>
              <Icon name="progress" /> Progress
              {hasNewBadge && (
                <span className={styles.dot}>
                  <span className="visually-hidden">(new badges)</span>
                </span>
              )}
            </LinkButton>
            <LinkButton href="#/avatar" variant="plain" className={styles.navLink}>
              <Icon name="avatar" /> Avatar
            </LinkButton>
            <LinkButton href="#/settings" variant="plain" className={styles.navLink}>
              <Icon name="settings" /> Settings
            </LinkButton>
          </nav>
        </div>
      </div>
      {showcase && (
        <Suspense fallback={null}>
          <HomeShowcase />
        </Suspense>
      )}
    </main>
  );
}
