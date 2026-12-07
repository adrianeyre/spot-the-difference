import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { optionsIn } from '../avatar/catalogue';
import { heroConfig, type AvatarConfig } from '../avatar/config';
import { saveAvatar } from '../avatar/state';
import { AvatarPortrait } from '../avatar/AvatarPortrait';
import { navigate } from '../router/router';
import { hasWebGL, prefersReducedMotion } from '../platform';
import { Screen } from '../components/Screen';
import { Button } from '../components/Button';
import type { GalleryItem } from '../three/avatar/AvatarGallery';
import styles from './HeroScreen.module.css';

const AvatarGallery = lazy(() => import('../three/avatar/AvatarGallery'));
const THEMES = optionsIn('theme');

/**
 * "Choose your hero" (AV4): the twelve avatar themes as rotatable, idling 3D previews (2D portraits
 * without WebGL). Each hero wears its theme's colours, hats and accessories (HERO_LOOKS); the
 * rest of the look is randomised from free options. "Customise more" opens the editor. Shown
 * before the first level is played.
 */
export default function HeroScreen({ next }: { next?: number }) {
  const webgl = useMemo(() => hasWebGL(), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  // Each card shows the exact hero the player will get: its theme plus a random free look.
  const [configs] = useState<AvatarConfig[]>(() => THEMES.map((t) => heroConfig(t.id)));
  const [selected, setSelected] = useState<number | null>(null);
  const [focus, setFocus] = useState(0);
  const yaws = useRef<number[]>(THEMES.map(() => -0.3));
  const previews = useRef<Array<HTMLElement | null>>([]);
  const radios = useRef<Array<HTMLButtonElement | null>>([]);
  const drag = useRef<{ i: number; x: number; moved: boolean } | null>(null);
  const [message, setMessage] = useState('');

  const items: GalleryItem[] = useMemo(
    () =>
      THEMES.map((t, i) => ({
        key: t.id,
        config: configs[i]!,
        element: () => previews.current[i] ?? null,
        yaw: () => yaws.current[i]!,
      })),
    [configs],
  );

  const choose = (i: number) => {
    setSelected(i);
    setFocus(i);
    setMessage(`${THEMES[i]!.name} chosen.`);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const cols = Math.max(
      1,
      Math.round(
        (radios.current[0]?.parentElement?.clientWidth ?? 1) /
          (radios.current[0]?.offsetWidth ?? 1),
      ),
    );
    let to: number | null = null;
    if (e.key === 'ArrowRight') to = i + 1;
    else if (e.key === 'ArrowLeft') to = i - 1;
    else if (e.key === 'ArrowDown') to = i + cols;
    else if (e.key === 'ArrowUp') to = i - cols;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = THEMES.length - 1;
    else if (e.key === '[' || e.key === ']') {
      e.preventDefault();
      yaws.current[i]! += e.key === '[' ? -0.5 : 0.5;
      return;
    }
    if (to === null) return;
    e.preventDefault();
    to = (to + THEMES.length) % THEMES.length;
    choose(to);
    radios.current[to]?.focus();
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>, i: number) => {
    drag.current = { i, x: e.clientX, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 4) d.moved = true;
    if (d.moved) {
      yaws.current[d.i]! += dx * 0.012;
      d.x = e.clientX;
    }
  };

  const finish = (customise: boolean) => {
    if (selected === null) {
      setMessage('Choose a theme first.');
      return;
    }
    saveAvatar(configs[selected]!);
    if (customise) navigate({ name: 'avatar', next }, { replace: true });
    else if (next !== undefined) navigate({ name: 'play', level: next }, { replace: true });
    else navigate({ name: 'home' }, { replace: true });
  };

  useEffect(() => {
    document.body.dataset.heroScreen = 'true';
    return () => {
      delete document.body.dataset.heroScreen;
    };
  }, []);

  return (
    <Screen title="Choose your hero" back={{ href: '#/', label: 'Home' }} wide>
      <p className={styles.intro}>
        Pick a theme for your traveller. Everything else is chosen for you, and you can change it
        all later.
      </p>
      <div role="radiogroup" aria-label="Avatar theme" className={styles.grid}>
        {THEMES.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              radios.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected === i}
            tabIndex={i === focus ? 0 : -1}
            className={[styles.card, selected === i ? styles.selected : ''].join(' ')}
            onClick={() => {
              if (drag.current?.moved) return;
              choose(i);
            }}
            onKeyDown={(e) => onKey(e, i)}
            onFocus={() => setFocus(i)}
            data-theme={t.id}
          >
            <span
              className={styles.preview}
              ref={(el) => {
                previews.current[i] = el;
              }}
              onPointerDown={(e) => onPointerDown(e, i)}
              onPointerMove={onPointerMove}
              onPointerUp={() => setTimeout(() => (drag.current = null), 0)}
              onPointerCancel={() => (drag.current = null)}
            >
              {!webgl && <AvatarPortrait config={configs[i]!} className={styles.portrait} />}
            </span>
            <span className={styles.name}>{t.name}</span>
          </button>
        ))}
      </div>
      <p className={styles.hint}>
        {webgl
          ? 'Drag a hero to turn it. With the keyboard, use the arrow keys to choose and [ or ] to turn.'
          : 'Use the arrow keys to choose a theme.'}
      </p>
      <div className={styles.actions}>
        <p className={styles.status} role="status" aria-live="polite">
          {message}
        </p>
        <Button variant="secondary" onClick={() => finish(true)} aria-disabled={selected === null}>
          Customise more
        </Button>
        <Button
          variant="primary"
          size="lg"
          onClick={() => finish(false)}
          aria-disabled={selected === null}
        >
          {next !== undefined ? 'Start playing' : 'Save hero'}
        </Button>
      </div>
      {webgl && (
        <Suspense fallback={null}>
          <AvatarGallery items={items} reducedMotion={reduced} />
        </Suspense>
      )}
    </Screen>
  );
}
