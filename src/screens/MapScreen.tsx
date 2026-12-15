import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSave } from '../state/save';
import { useAvatarConfig } from '../avatar/state';
import { clearPendingWalk, pendingWalkFrom } from '../state/session';
import {
  currentLevel,
  isModeUnlocked,
  isPlayable,
  levelState,
  modeProgress,
  totalScore,
} from '../progress/progression';
import { useShownMode } from '../state/mode';
import { levelHash } from '../router/router';
import type { Mode } from '../generator/types';
import { ModeSwitch } from '../components/ModeSwitch';
import { landmarkName } from '../world/landmarks';
import { tierName, tierOf } from '../generator/difficulty';
import { LEVEL_COUNT } from '../generator/constants';
import { hasWebGL, prefersReducedMotion } from '../platform';
import { Button, LinkButton } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { Stars } from '../components/Stars';
import { Loading } from '../components/Loading';
import LevelListScreen from './LevelListScreen';
import type { JourneyMapHandle, MapNudge, StopInfo } from '../map/JourneyMap';
import {
  getSessionQuality,
  initialQuality,
  lowerQuality,
  readDeviceHints,
  setSessionQuality,
  type Quality,
} from '../map/quality';
import { useArrivalFocus } from '../components/useArrivalFocus';
import styles from './MapScreen.module.css';

const JourneyMap = lazy(() => import('../map/JourneyMap'));

type View = 'map' | 'list';

/** On-screen pan and zoom, so the map never needs dragging or pinching (WCAG 2.5.7). */
// Their icons live here rather than in the shared Icon set, which is on every screen's path.
const NUDGES: ReadonlyArray<{ key: MapNudge; label: string; path: string; area: string }> = [
  { key: '+', label: 'Zoom in', path: 'M12 5v14M5 12h14', area: 'in' },
  { key: '-', label: 'Zoom out', path: 'M5 12h14', area: 'out' },
  { key: 'ArrowUp', label: 'Pan north', path: 'M6 15l6-6 6 6', area: 'up' },
  { key: 'ArrowLeft', label: 'Pan west', path: 'M15 6l-6 6 6 6', area: 'left' },
  { key: 'ArrowRight', label: 'Pan east', path: 'M9 6l6 6-6 6', area: 'right' },
  { key: 'ArrowDown', label: 'Pan south', path: 'M6 9l6 6 6-6', area: 'down' },
];
let lastView: View | null = null;

/**
 * Level-select hub: the 3D journey map, with a toggle to the accessible Level list (JM10).
 * Without WebGL the Level list is shown automatically. One map serves both modes: the mode switch
 * changes stop states, the current stop, stars and the avatar's stop, but never the landmarks
 * (PRD 0002 PX2).
 */
export default function MapScreen() {
  const save = useSave();
  const webgl = useMemo(() => hasWebGL(), []);
  const [view, setView] = useState<View>(() => (webgl ? (lastView ?? 'map') : 'list'));
  const [selected, setSelected] = useState<number | null>(null);
  const mapRef = useRef<JourneyMapHandle>(null);
  const main = useRef<HTMLElement>(null);
  useArrivalFocus(main);
  const [mode, chooseMode] = useShownMode(save);
  const current = currentLevel(save, mode);
  const hints = useMemo(() => readDeviceHints(), []);
  const [quality, setQuality] = useState<Quality>(() =>
    getSessionQuality(() => initialQuality(hints)),
  );
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const avatar = useAvatarConfig();
  // A walk to the stop a completion just unlocked, in the mode just played (AV8, JM11), captured
  // once per visit. Switching to the other mode drops it.
  const [walk, setWalk] = useState(() => ({ mode, from: pendingWalkFrom(current, mode) }));
  const walkFrom = walk.mode === mode ? walk.from : null;
  const setMode = (next: Mode) => {
    if (next === mode) return;
    if (walk.from !== null) {
      setWalk({ mode, from: null });
      clearPendingWalk();
    }
    chooseMode(next);
  };
  // After a switch, bring the new mode's current stop into view.
  const shownMode = useRef(mode);
  useEffect(() => {
    if (shownMode.current === mode) return;
    shownMode.current = mode;
    mapRef.current?.flyTo(current);
  }, [mode, current]);

  useEffect(() => {
    document.title = `${view === 'list' ? 'Levels' : 'Journey map'} · Spot the Difference`;
    lastView = view;
  }, [view]);

  const stops: StopInfo[] = useMemo(() => {
    const records = modeProgress(save, mode).levels;
    return Array.from({ length: LEVEL_COUNT }, (_, i) => {
      const level = i + 1;
      return {
        level,
        state: levelState(save, level, mode),
        stars: records[level]?.stars ?? 0,
        name: landmarkName(level),
      };
    });
  }, [save, mode]);

  const header = (
    <header className={styles.bar}>
      <LinkButton href="#/" size="sm" variant="plain">
        <span aria-hidden="true">←</span> Home
      </LinkButton>
      <h1 className={styles.title}>{view === 'map' ? 'Journey map' : 'Levels'}</h1>
      <ModeSwitch
        mode={mode}
        onChange={setMode}
        perspectiveOpen={isModeUnlocked(save, 'perspective')}
        className={styles.modeSwitch}
      />
      <div className={styles.tools}>
        <LinkButton href="#/avatar" size="sm" variant="plain">
          Avatar
        </LinkButton>
        {webgl && (
          <div className={styles.toggle} role="group" aria-label="View">
            <Button
              size="sm"
              variant={view === 'map' ? 'secondary' : 'plain'}
              aria-pressed={view === 'map'}
              onClick={() => setView('map')}
            >
              Map
            </Button>
            <Button
              size="sm"
              variant={view === 'list' ? 'secondary' : 'plain'}
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
            >
              List
            </Button>
          </div>
        )}
      </div>
    </header>
  );

  if (view === 'list') {
    return (
      <div className={styles.listPage}>
        {header}
        <main id="main" ref={main} tabIndex={-1} className={styles.listMain}>
          {!webgl && (
            <p className={styles.notice} role="status">
              Your browser can’t show the 3D map, so here’s the level list instead.
            </p>
          )}
          <LevelListScreen embedded mode={mode} />
        </main>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <main id="main" ref={main} tabIndex={-1} className={styles.stage}>
        <Suspense fallback={<Loading label="Loading the journey map" />}>
          <JourneyMap
            handle={mapRef}
            stops={stops}
            mode={mode}
            currentLevel={current}
            quality={quality}
            mobile={hints.mobile ?? false}
            reducedMotion={reducedMotion}
            avatar={avatar}
            walkFrom={walkFrom}
            onWalkDone={clearPendingWalk}
            onSelect={setSelected}
            onQualityDrop={() => {
              const next = lowerQuality(quality);
              if (next !== quality) {
                setSessionQuality(next);
                setQuality(next);
              }
            }}
          />
        </Suspense>
        <div className={styles.controls} role="group" aria-label="Pan and zoom">
          {NUDGES.map((n) => (
            <Button
              key={n.key}
              size="sm"
              icon
              aria-label={n.label}
              title={n.label}
              className={styles.nudge}
              style={{ gridArea: n.area }}
              onClick={() => mapRef.current?.nudge(n.key)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d={n.path} />
              </svg>
            </Button>
          ))}
        </div>
        <div className={styles.overlay}>
          <p className={styles.score}>
            {mode === 'perspective' ? 'Perspective total score' : 'Total score'}{' '}
            <strong data-testid="map-total-score">
              {totalScore(save, mode).toLocaleString('en-GB')}
            </strong>
          </p>
          <Button variant="primary" onClick={() => mapRef.current?.flyTo(current)}>
            Jump to current level
          </Button>
        </div>
      </main>
      {selected !== null && (
        <StopCard level={selected} mode={mode} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

/** Stop card (JM9): level, tier, landmark name, best score, stars and Play, or how to unlock. */
function StopCard({ level, mode, onClose }: { level: number; mode: Mode; onClose: () => void }) {
  const save = useSave();
  const state = levelState(save, level, mode);
  const record = modeProgress(save, mode).levels[level];
  const name = landmarkName(level);
  const playable = state !== 'locked' && isPlayable(save, level, mode);
  return (
    <Dialog title={name} onClose={onClose}>
      <p className={styles.cardMeta}>
        {mode === 'perspective' ? 'Perspective level' : 'Level'} {level} ·{' '}
        {tierName(tierOf(level).id)}
      </p>
      {!playable ? (
        <p className={styles.cardLocked}>
          <svg width="16" height="18" viewBox="0 0 14 16" aria-hidden="true">
            <rect x="1" y="7" width="12" height="9" rx="2" fill="currentColor" />
            <path d="M4 7V5a3 3 0 0 1 6 0v2" stroke="currentColor" strokeWidth="2" fill="none" />
          </svg>
          Complete {mode === 'perspective' ? 'Perspective ' : ''}level {level - 1} to unlock
        </p>
      ) : (
        <>
          <div className={styles.cardStats}>
            <Stars count={record?.stars ?? 0} />
            <span>
              Best score: <strong>{record?.bestScore ?? '—'}</strong>
            </span>
          </div>
        </>
      )}
      <div className={styles.cardActions}>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
        {playable && (
          <LinkButton variant="primary" href={levelHash('play', mode, level)}>
            {state === 'current' ? 'Play' : 'Play again'}
          </LinkButton>
        )}
      </div>
    </Dialog>
  );
}
