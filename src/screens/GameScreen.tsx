import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { tierName } from '../generator/difficulty';
import { LEVEL_COUNT } from '../generator/constants';
import { Board, Photo, type BoardArt, type Panel } from '../game/board/Board';
import { useFeedback } from '../game/board/feedback';
import type { HitOutcome } from '../game/hitTest';
import { Hud } from '../game/Hud';
import { GameTimer } from '../game/timer';
import { runningScore, scoreLevel, SCORING } from '../game/scoring';
import { play } from '../audio/sfx';
import { saveStore, useSave } from '../state/save';
import { isPlayable, recordAbandoned, recordCompletion } from '../progress/progression';
import { setLastAttempt, setPendingWalk } from '../state/session';
import { chooseMode } from '../state/mode';
import { evaluateBadges } from '../badges/badges';
import { hintsLeft, hintTarget, spendHint } from '../game/hints';
import { navigate } from '../router/router';
import type { Difference, Level, Mode, TierId } from '../generator/types';
import { Dialog } from '../components/Dialog';
import { Button, LinkButton } from '../components/Button';
import { Icon } from '../components/Icon';
import { Screen } from '../components/Screen';
import { HowToPlay } from '../howto/HowToPlay';
import { Loading } from '../components/Loading';
import { useArrivalFocus } from '../components/useArrivalFocus';
import { prefetchRenderedLevel, useRenderedLevel, type RenderedLevel } from '../realistic/rendered';
import styles from './GameScreen.module.css';

export default function GameScreen({ level, mode = 'classic' }: { level: number; mode?: Mode }) {
  const save = useSave();
  // A locked Perspective level never gets here: the app sends it to the map (PRD 0002 M5).
  if (!isPlayable(save, level, mode)) {
    const valid = Number.isInteger(level) && level >= 1 && level <= LEVEL_COUNT;
    return (
      <Screen
        title={valid ? `Level ${level} is locked` : 'Level not found'}
        back={{ href: '#/map', label: 'Map' }}
      >
        <p className={styles.locked}>
          {valid
            ? `Complete level ${level - 1} to unlock it.`
            : `Levels run from 1 to ${LEVEL_COUNT}.`}
        </p>
        <p className={styles.locked}>
          <LinkButton variant="primary" href="#/levels">
            Choose a level
          </LinkButton>
        </p>
      </Screen>
    );
  }
  if (!save.avatar) return <ChooseHeroFirst level={level} />;
  return <ThemedGame key={`${mode}/${level}`} level={level} mode={mode} />;
}

/** A hero must be chosen before any level starts (AV4): Play → hero selection → How to play. */
function ChooseHeroFirst({ level }: { level: number }) {
  useEffect(() => navigate({ name: 'hero', next: level }, { replace: true }), [level]);
  return <Loading label="Choose your hero first" />;
}

/**
 * With realistic levels on (a build-time flag, PRD 0003 RO1), a level the render store holds is
 * played from its renders; any other level (and every level with the flag off) is drawn as SVG.
 * The SVG path, with the scene generator and theme art, is its own chunk, loaded only for an
 * SVG level, so a rendered level fetches nothing but its JSON and two images (ADR-0015).
 *
 * A rendered level that can't be loaded, or is missing an image, says so and offers to try again.
 * It never falls back to the SVG level of the same number: that is a different scene, and opening
 * it would drop the best score earned on this one (ADR-0003).
 */
function ThemedGame({ level, mode }: { level: number; mode: Mode }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <LevelAttempt
      key={attempt}
      level={level}
      mode={mode}
      onRetry={() => setAttempt((n) => n + 1)}
    />
  );
}

function LevelAttempt({
  level,
  mode,
  onRetry,
}: {
  level: number;
  mode: Mode;
  onRetry: () => void;
}) {
  const rendered = useRenderedLevel(mode, level);
  const [imageFailed, setImageFailed] = useState(false);
  const onImageFailed = useCallback(() => setImageFailed(true), []);
  if (rendered === 'error' || imageFailed) return <LoadFailed onRetry={onRetry} />;
  if (rendered === undefined) return <Loading label={`Loading level ${level}`} />;
  if (rendered)
    return (
      <Game
        level={level}
        mode={mode}
        data={rendered}
        rendered={rendered}
        onImageFailed={onImageFailed}
      />
    );
  return <SvgGame level={level} mode={mode} />;
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen title="Couldn't load this level" back={{ href: '#/map', label: 'Map' }}>
      <p className={styles.locked}>Check your connection, then try again.</p>
      <p className={styles.locked}>
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      </p>
    </Screen>
  );
}

const loadSvg = () => import('../game/svgLevel');

/** Generates an SVG level, once its theme art (code-split per theme) is in. */
function SvgGame({ level, mode }: { level: number; mode: Mode }) {
  const [state, setState] = useState<{ data: Level; art: BoardArt } | 'error' | null>(null);
  useEffect(() => {
    let live = true;
    loadSvg()
      .then((m) => m.loadSvgLevel(mode, level))
      .then(
        (l) => live && setState(l),
        () => live && setState('error'),
      );
    // Warm the next level's theme so moving on is instant.
    if (level < LEVEL_COUNT)
      loadSvg()
        .then((m) => m.warmSvgLevel(level + 1))
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [level, mode]);
  // A failed code chunk is only fetched again by a fresh page.
  if (state === 'error') return <LoadFailed onRetry={() => window.location.reload()} />;
  if (!state) return <Loading label={`Loading level ${level}`} />;
  return <Game level={level} mode={mode} data={state.data} art={state.art} />;
}

/** What play needs from a level, SVG or rendered. */
interface PlayData {
  tier: TierId;
  parTimeSeconds: number;
  fingerprint: string;
  differences: readonly Difference[];
}

/**
 * When a rendered level's images showed, as performance.now() times (PRD 0003 N4): the first
 * full image, and both (the board is playable). Read by the performance e2e test.
 */
export interface LevelImageTimes {
  level: number;
  mode: Mode;
  first?: number;
  playable?: number;
}

function Game({
  level,
  mode,
  data,
  art: svgArt,
  rendered = null,
  onImageFailed,
}: {
  level: number;
  mode: Mode;
  data: PlayData;
  /** An SVG level's pictures. */
  art?: BoardArt;
  /** A rendered level, whose pictures are its two images. */
  rendered?: RenderedLevel | null;
  /** Called if one of a rendered level's images couldn't be loaded. */
  onImageFailed?: () => void;
}) {
  // Measure first render (N4) from here, or from generation for an SVG level.
  useState(() => {
    if (rendered) performance.mark(`level-${level}-generate-start`);
  });
  const save = useSave();
  const [found, setFound] = useState<ReadonlySet<number>>(() => new Set());
  const [misses, setMisses] = useState(0);
  // The difference the last hint revealed, ringed until it's found.
  const [hinted, setHinted] = useState<number | null>(null);
  const hintRef = useRef<() => void>(() => {});
  const [menuOpen, setMenuOpen] = useState(false);
  // The Classic How to play comes before Classic level 1 only (HP1); the Perspective How to play
  // comes the first time any Perspective level is entered (PRD 0002 PX5).
  const [howTo, setHowTo] = useState(() => {
    const flags = saveStore.getSnapshot().flags;
    return mode === 'perspective'
      ? !flags.perspectiveHowToPlaySeen
      : level === 1 && !flags.howToPlaySeen;
  });
  const [complete, setComplete] = useState(false);
  // What the HUD's live region says after each find, miss and completion (WCAG 4.1.3).
  const [announcement, setAnnouncement] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [feedback, addFeedback, clearFeedback] = useFeedback();
  const timer = useRef(new GameTimer());
  const finished = useRef(false);
  const main = useRef<HTMLElement>(null);
  useArrivalFocus(main);

  useEffect(() => {
    document.title = `${mode === 'perspective' ? 'Perspective level' : 'Level'} ${level} · Spot the Difference`;
    // A rendered level's fingerprint is its scene description's (ADR-0003, amended by
    // ADR-0015). A save from before the switch isn't checked here: it keeps its results by level
    // number once the render store's fingerprints arrive (PRD 0003 RO2).
    saveStore.revalidateLevel(level, mode, data.fingerprint);
  }, [level, mode, data.fingerprint]);

  // Measure generation + first render (N4); exposed for the performance e2e test.
  useLayoutEffect(() => {
    requestAnimationFrame(() => {
      performance.mark(`level-${level}-rendered`);
      const m = performance.measure(
        `level-${level}`,
        `level-${level}-generate-start`,
        `level-${level}-rendered`,
      );
      (window as unknown as { __levelRenderMs?: number }).__levelRenderMs = m.duration;
    });
  }, [level]);

  // Timer starts when the images first become visible (T1) and pauses for overlays/menus (T2, HP2).
  useEffect(() => {
    const t = timer.current;
    if (howTo) t.pause('overlay');
    else t.resume('overlay');
  }, [howTo]);
  useEffect(() => {
    const t = timer.current;
    if (menuOpen) t.pause('menu');
    else t.resume('menu');
  }, [menuOpen]);
  // A rendered level's images are visible once both full images are in (its blurred
  // placeholders show before that); an SVG level's on its first frame. The timer starts then.
  const [shown, setShown] = useState<ReadonlySet<Panel>>(() => new Set());
  const playable = !rendered || shown.size === 2;
  useEffect(() => {
    if (!playable) return;
    const t = timer.current;
    const raf = requestAnimationFrame(() => t.resume('not-started'));
    return () => cancelAnimationFrame(raf);
  }, [playable]);
  const onShown = useCallback((view: Panel) => {
    setShown((s) => (s.has(view) ? s : new Set([...s, view])));
  }, []);
  // The Altered image is asked for once the Original has arrived, so the first image shows
  // sooner (PRD 0003 N4).
  const alteredLoads = shown.has('original');
  useEffect(() => {
    if (!rendered || shown.size === 0) return;
    // Painted on the next frame.
    const raf = requestAnimationFrame(() => {
      const w = window as unknown as { __levelImages?: LevelImageTimes };
      const times =
        w.__levelImages?.level === level && w.__levelImages.mode === mode
          ? w.__levelImages
          : { level, mode };
      const now = performance.now();
      times.first ??= now;
      if (shown.size === 2) times.playable ??= now;
      w.__levelImages = times;
    });
    // Once the board is playable, warm the next level in this mode, and only that one (LI4).
    if (shown.size === 2 && level < LEVEL_COUNT) void prefetchRenderedLevel(mode, level + 1);
    return () => cancelAnimationFrame(raf);
  }, [rendered, shown, level, mode]);
  const art = useMemo<BoardArt>(
    () =>
      rendered
        ? {
            original: {
              under: (
                <Photo
                  level={rendered}
                  view="original"
                  onShown={onShown}
                  onFailed={onImageFailed}
                />
              ),
            },
            altered: {
              under: (
                <Photo
                  level={rendered}
                  view="altered"
                  load={alteredLoads}
                  onShown={onShown}
                  onFailed={onImageFailed}
                />
              ),
            },
          }
        : (svgArt ?? { original: {}, altered: {} }),
    [rendered, svgArt, onShown, onImageFailed, alteredLoads],
  );
  useEffect(() => {
    const t = timer.current;
    const onVis = () => {
      if (document.hidden) {
        t.pause('hidden');
        if (!finished.current) setMenuOpen(true);
      } else {
        t.resume('hidden');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  useEffect(() => {
    const id = window.setInterval(() => setSeconds(timer.current.elapsedMs() / 1000), 250);
    return () => window.clearInterval(id);
  }, []);

  // Count abandoned attempts in lifetime stats when leaving mid-level (PG3).
  const progress = useRef({ finds: 0, misses: 0 });
  useEffect(() => {
    progress.current = { finds: found.size, misses };
  }, [found, misses]);
  useEffect(() => {
    const t = timer.current;
    return () => {
      if (!finished.current) {
        const p = progress.current;
        saveStore.update((d) => recordAbandoned(d, p.finds, p.misses, t.elapsedMs()));
      }
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (howTo || complete) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setMenuOpen((open) => !open);
      } else if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        hintRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [howTo, complete]);

  const finish = useCallback(
    (allFound: number, missCount: number) => {
      finished.current = true;
      const t = timer.current;
      t.pause('complete');
      const elapsedMs = t.elapsedMs();
      const result = scoreLevel({
        finds: allFound,
        misses: missCount,
        elapsedSeconds: Math.round(elapsedMs / 100) / 10,
        parTimeSeconds: data.parTimeSeconds,
        differences: data.differences.length,
      });
      const outcome = recordCompletion(
        saveStore.getSnapshot(),
        level,
        result,
        data.fingerprint,
        elapsedMs,
        mode,
      );
      // Badge criteria are evaluated after every completion (BG7).
      const badges = evaluateBadges(outcome.save);
      saveStore.update(() => badges.save);
      setLastAttempt({
        mode,
        level,
        tier: data.tier,
        parTimeSeconds: data.parTimeSeconds,
        result,
        newBest: outcome.newBest,
        previousBest: outcome.previousBest,
        unlocked: outcome.unlocked,
        newBadges: badges.newlyEarned,
      });
      // Home, the map and the level list now show the mode just played, and on the map the avatar
      // walks on to the stop this completion unlocked (PRD 0002 PX2, JM11).
      chooseMode(null);
      if (outcome.unlocked !== null) setPendingWalk(level, outcome.unlocked, mode);
      setComplete(true);
      setAnnouncement(`All ${allFound} differences found. Level complete!`);
      play('complete');
      window.setTimeout(
        () =>
          navigate(
            mode === 'perspective'
              ? { name: 'complete', level, mode }
              : { name: 'complete', level },
          ),
        900,
      );
    },
    [data, level, mode],
  );

  const onClick = useCallback(
    (outcome: HitOutcome, panel: Panel, point: { x: number; y: number }) => {
      if (complete || menuOpen || howTo) return;
      if (outcome.kind === 'already') return; // B8
      if (outcome.kind === 'find') {
        const next = new Set(found);
        next.add(outcome.id);
        setFound(next);
        addFeedback({
          panel,
          x: point.x,
          y: point.y,
          kind: 'find',
          label: `+${SCORING.findPoints}`,
        });
        play('find');
        setAnnouncement(
          `Found one. ${next.size} of ${data.differences.length} found. Score ${runningScore(next.size, misses)}.`,
        );
        if (next.size === data.differences.length) finish(next.size, misses); // B11
      } else {
        setMisses((m) => m + 1);
        setAnnouncement(
          `Miss, minus ${SCORING.missPenalty} points. Score ${runningScore(found.size, misses + 1)}.`,
        );
        addFeedback({
          panel,
          x: point.x,
          y: point.y,
          kind: 'miss',
          label: `−${SCORING.missPenalty}`,
        });
        play('miss');
      }
    },
    [complete, menuOpen, howTo, found, data.differences.length, addFeedback, finish, misses],
  );

  const hintShowing = hinted !== null && !found.has(hinted);
  const canHint = hintsLeft(save) > 0 && !complete && !hintShowing;
  const useHintNow = useCallback(() => {
    if (complete || menuOpen || howTo || hintShowing) return;
    const target = hintTarget(data.differences, found);
    if (!target || hintsLeft(saveStore.getSnapshot()) === 0) return;
    saveStore.update(spendHint);
    setHinted(target.id);
    const left = hintsLeft(saveStore.getSnapshot());
    setAnnouncement(
      `Hint: one difference is ringed on both images. ${left} ${left === 1 ? 'hint' : 'hints'} left.`,
    );
  }, [complete, menuOpen, howTo, hintShowing, data.differences, found]);
  useEffect(() => {
    hintRef.current = useHintNow;
  }, [useHintNow]);

  const restart = () => {
    const t = timer.current;
    saveStore.update((d) => recordAbandoned(d, found.size, misses, t.elapsedMs()));
    t.reset();
    // Restarted before its images are in, the clock still waits for them (T1).
    if (playable) t.resume('not-started');
    t.pause('menu');
    setFound(new Set());
    setMisses(0);
    setHinted(null);
    setSeconds(0);
    setAnnouncement('Level restarted.');
    clearFeedback();
    setMenuOpen(false);
  };

  const closeHowTo = () => {
    const flag = mode === 'perspective' ? 'perspectiveHowToPlaySeen' : 'howToPlaySeen';
    saveStore.update((d) => (d.flags[flag] ? d : { ...d, flags: { ...d.flags, [flag]: true } }));
    setHowTo(false);
  };

  const paused = menuOpen || howTo;
  return (
    <div className={styles.game}>
      <Hud
        mode={mode}
        level={level}
        tierName={tierName(data.tier)}
        found={found.size}
        total={data.differences.length}
        seconds={seconds}
        score={runningScore(found.size, misses)}
        onPause={() => setMenuOpen(true)}
        hintsLeft={hintsLeft(save)}
        canHint={canHint}
        onHint={useHintNow}
        announcement={announcement}
      />
      <main id="main" ref={main} tabIndex={-1} className={styles.main}>
        <h1 className="visually-hidden">
          {mode === 'perspective' ? 'Perspective level' : 'Level'} {level}: find the differences
        </h1>
        <Board
          level={data}
          art={art}
          found={found}
          feedback={feedback}
          hidden={paused}
          hint={hintShowing ? (data.differences.find((d) => d.id === hinted) ?? null) : null}
          onClick={onClick}
        />
      </main>
      {complete && (
        // Announced through the HUD's live region, which is always on the page.
        <div className={styles.done} aria-hidden="true">
          All found!
        </div>
      )}
      {menuOpen && (
        <Dialog title="Paused" onClose={() => setMenuOpen(false)}>
          <div className={styles.menu}>
            <Button variant="primary" size="lg" onClick={() => setMenuOpen(false)}>
              Resume
            </Button>
            <Button variant="secondary" onClick={restart}>
              Restart level
            </Button>
            <LinkButton variant="ghost" href="#/map">
              Quit to map
            </LinkButton>
            <Button
              variant="ghost"
              size="sm"
              // A fixed name; the pressed state carries on or off (WCAG 4.1.2).
              aria-pressed={!save.settings.muted}
              onClick={() =>
                saveStore.update((d) => ({
                  ...d,
                  settings: { ...d.settings, muted: !d.settings.muted },
                }))
              }
            >
              <Icon name={save.settings.muted ? 'soundOff' : 'soundOn'} />
              Sound
              <span aria-hidden="true">: {save.settings.muted ? 'off' : 'on'}</span>
            </Button>
          </div>
        </Dialog>
      )}
      {howTo && <HowToPlay mode={mode} onDone={closeHowTo} />}
    </div>
  );
}
