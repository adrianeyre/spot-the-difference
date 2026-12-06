import { lazy, Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  CATEGORIES,
  OPTIONS_BY_ID,
  optionsIn,
  type AvatarOption,
  type CategoryId,
} from '../avatar/catalogue';
import {
  isUnlocked,
  normaliseConfig,
  optionName,
  randomConfig,
  unlockText,
  usableConfig,
  type AvatarConfig,
} from '../avatar/config';
import { saveAvatar } from '../avatar/state';
import { thumbRequest } from '../avatar/thumbs';
import { AvatarPortrait } from '../avatar/AvatarPortrait';
import { badgeName } from '../badges/badges';
import { useSave } from '../state/save';
import { navigate, setNavigationGuard } from '../router/router';
import { hasWebGL, prefersReducedMotion } from '../platform';
import { Screen } from '../components/Screen';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import styles from './AvatarEditorScreen.module.css';

const AvatarStage = lazy(() => import('../three/avatar/AvatarStage'));
const OptionThumb = lazy(() => import('../three/avatar/OptionThumb'));

/**
 * Avatar editor (AV5, AV6, AV11, AV3): live rotatable 3D preview, one tab per category, named
 * swatches, Randomise / Undo / Save, and a confirmation before leaving with unsaved changes.
 * Every option button shows its item rendered in 3D (on the avatar as it is now being edited).
 * On wide screens the editor fills the width and fits the viewport: the option grid scrolls
 * inside its panel instead of the page.
 * Earned options that aren't unlocked yet are shown greyscale with how to earn them, and can't
 * be chosen or randomised. Without WebGL the preview is a 2D portrait.
 */
export default function AvatarEditorScreen({ next }: { next?: number }) {
  const save = useSave();
  const webgl = useMemo(() => hasWebGL(), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const initial = useMemo(() => usableConfig(normaliseConfig(save.avatar), save), [save]);
  const [saved, setSaved] = useState<AvatarConfig>(initial);
  const [draft, setDraft] = useState<AvatarConfig>(initial);
  const [history, setHistory] = useState<AvatarConfig[]>([]);
  const [tab, setTab] = useState<CategoryId>('theme');
  const [status, setStatus] = useState('');
  const [leaving, setLeaving] = useState<string | null>(null);
  const tabs = useRef(new Map<CategoryId, HTMLButtonElement>());
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved) || save.avatar === null;

  // Ask before leaving with unsaved changes (AV5), for links and the browser's back button.
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useEffect(() => {
    setNavigationGuard((to) => {
      if (!dirtyRef.current) return true;
      setLeaving(to);
      return false;
    });
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      setNavigationGuard(null);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, []);

  const change = (next: AvatarConfig, message: string) => {
    setHistory((h) => [...h.slice(-49), draft]);
    setDraft(next);
    setStatus(message);
  };

  const pick = (o: AvatarOption) => {
    if (!isUnlocked(o, save)) {
      setStatus(`${o.name} is locked. ${unlockText(o.unlock!, badgeName)}.`);
      return;
    }
    if (draft[o.category] === o.id) return;
    change({ ...draft, [o.category]: o.id }, `${categoryName(o.category)}: ${o.name}.`);
  };

  const doSave = () => {
    saveAvatar(draft);
    setSaved(draft);
    setHistory([]);
    setStatus('Avatar saved.');
    if (next !== undefined) {
      setNavigationGuard(null);
      navigate({ name: 'play', level: next }, { replace: true });
    }
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = CATEGORIES.findIndex((c) => c.id === tab);
    let to: number | null = null;
    if (e.key === 'ArrowRight') to = (i + 1) % CATEGORIES.length;
    else if (e.key === 'ArrowLeft') to = (i - 1 + CATEGORIES.length) % CATEGORIES.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = CATEGORIES.length - 1;
    if (to === null) return;
    e.preventDefault();
    const id = CATEGORIES[to]!.id;
    setTab(id);
    tabs.current.get(id)?.focus();
  };

  const summary = CATEGORIES.map((c) => `${c.name}: ${optionName(draft[c.id])}`).join('; ');

  return (
    <Screen title="Avatar" back={{ href: '#/', label: 'Home' }} full compact>
      <div className={styles.layout}>
        <section className={styles.previewCol} aria-label="Preview">
          <div className={styles.preview}>
            {webgl ? (
              <Suspense fallback={<AvatarPortrait config={draft} className={styles.portrait} />}>
                <AvatarStage
                  config={draft}
                  rotatable
                  reducedMotion={reduced}
                  label={`Avatar preview: ${summary}. Drag, or use the left and right arrow keys, to turn it.`}
                />
              </Suspense>
            ) : (
              <AvatarPortrait
                config={draft}
                className={styles.portrait}
                label={`Avatar: ${summary}`}
              />
            )}
          </div>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => change(randomConfig(save), 'Randomised.')}>
              Randomise
            </Button>
            <Button
              variant="ghost"
              aria-disabled={history.length === 0}
              onClick={() => {
                if (!history.length) return;
                setDraft(history[history.length - 1]!);
                setHistory((h) => h.slice(0, -1));
                setStatus('Undone.');
              }}
            >
              Undo
            </Button>
            <Button variant="primary" onClick={doSave} data-testid="avatar-save">
              {next !== undefined ? 'Save and play' : 'Save'}
            </Button>
          </div>
          <p className={styles.status} role="status" aria-live="polite">
            {status || (dirty ? 'Unsaved changes.' : 'All changes saved.')}
          </p>
        </section>

        <section className={styles.optionsCol} aria-label="Options">
          <div role="tablist" aria-label="Avatar categories" className={styles.tabs}>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                ref={(el) => {
                  if (el) tabs.current.set(c.id, el);
                }}
                type="button"
                role="tab"
                id={`tab-${c.id}`}
                aria-selected={tab === c.id}
                aria-controls={`panel-${c.id}`}
                tabIndex={tab === c.id ? 0 : -1}
                className={styles.tab}
                onClick={() => setTab(c.id)}
                onKeyDown={onTabKey}
              >
                {c.name}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id={`panel-${tab}`}
            aria-labelledby={`tab-${tab}`}
            className={styles.panel}
          >
            <OptionGroup
              key={tab}
              category={tab}
              value={draft[tab]}
              draft={draft}
              onPick={pick}
              webgl={webgl}
            />
          </div>
        </section>
      </div>

      {leaving !== null && (
        <Dialog
          title="Leave without saving?"
          onClose={() => setLeaving(null)}
          initialFocus="[data-stay]"
        >
          <p>Your avatar changes haven’t been saved.</p>
          <div className={styles.dialogActions}>
            <Button variant="ghost" data-stay onClick={() => setLeaving(null)}>
              Keep editing
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const to = leaving;
                setNavigationGuard(null);
                setLeaving(null);
                window.location.hash = to;
              }}
            >
              Leave without saving
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const to = leaving;
                saveAvatar(draft);
                setNavigationGuard(null);
                setLeaving(null);
                window.location.hash = to;
              }}
            >
              Save and leave
            </Button>
          </div>
        </Dialog>
      )}
    </Screen>
  );
}

function categoryName(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.name ?? id;
}

function OptionGroup({
  category,
  value,
  draft,
  onPick,
  webgl,
}: {
  category: CategoryId;
  value: string;
  draft: AvatarConfig;
  onPick: (o: AvatarOption) => void;
  webgl: boolean;
}) {
  const save = useSave();
  const options = optionsIn(category);
  const cat = CATEGORIES.find((c) => c.id === category)!;
  const [focus, setFocus] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.id === value),
    ),
  );
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const available = options.filter((o) => isUnlocked(o, save)).length;

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const grid = refs.current[0]?.parentElement;
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 1;
    let to: number | null = null;
    if (e.key === 'ArrowRight') to = i + 1;
    else if (e.key === 'ArrowLeft') to = i - 1;
    else if (e.key === 'ArrowDown') to = i + cols;
    else if (e.key === 'ArrowUp') to = i - cols;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = options.length - 1;
    if (to === null) return;
    e.preventDefault();
    to = Math.max(0, Math.min(options.length - 1, to));
    setFocus(to);
    refs.current[to]?.focus();
  };

  return (
    <>
      <p className={styles.count}>
        {available} of {options.length} {cat.plural} available
      </p>
      <div
        role="radiogroup"
        aria-label={cat.name}
        className={[
          styles.options,
          cat.swatches && !webgl ? styles.swatches : '',
          webgl ? styles.rich : '',
        ].join(' ')}
      >
        {options.map((o, i) => {
          const unlocked = isUnlocked(o, save);
          const how = o.unlock ? unlockText(o.unlock, badgeName) : '';
          return (
            <button
              key={o.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={value === o.id}
              aria-disabled={!unlocked || undefined}
              aria-label={unlocked ? o.name : `${o.name}. Locked. ${how}.`}
              tabIndex={i === focus ? 0 : -1}
              className={[
                styles.option,
                value === o.id ? styles.chosen : '',
                unlocked ? '' : styles.locked,
              ].join(' ')}
              onClick={() => onPick(o)}
              onKeyDown={(e) => onKey(e, i)}
              onFocus={() => setFocus(i)}
              data-option={o.id}
            >
              {webgl ? (
                <OptionArt3D option={o} draft={draft} />
              ) : (
                <OptionArt option={o} draft={draft} />
              )}
              <span className={styles.optionName}>{o.name}</span>
              {!unlocked && (
                <span className={styles.earn}>
                  <svg width="10" height="12" viewBox="0 0 12 14" aria-hidden="true">
                    <rect x="1" y="6" width="10" height="8" rx="2" fill="currentColor" />
                    <path
                      d="M3.5 6V4.5a2.5 2.5 0 0 1 5 0V6"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      fill="none"
                    />
                  </svg>{' '}
                  {how}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

/**
 * The option's item in 3D (AV5): its flat art (swatch, palette strip or portrait) shows until
 * the render is ready, and colour options keep a small named-colour chip beside the render.
 */
function OptionArt3D({ option, draft }: { option: AvatarOption; draft: AvatarConfig }) {
  const request = useMemo(() => thumbRequest(option, draft), [option, draft]);
  const flat = <OptionArt option={option} draft={draft} />;
  if (!request)
    return (
      <span className={styles.art} aria-hidden="true">
        <svg className={styles.none} viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path
            d="M13.5 34.5l21-21"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  const chip = option.colour ? (
    <span className={styles.chip} style={{ background: option.colour }} aria-hidden="true" />
  ) : null;
  return (
    <span className={styles.art} aria-hidden="true">
      <Suspense fallback={<span className={styles.artLoading}>{flat}</span>}>
        <OptionThumb
          request={request}
          className={styles.thumb3d}
          fallback={<span className={styles.artLoading}>{flat}</span>}
        />
      </Suspense>
      {chip}
    </span>
  );
}

function OptionArt({ option, draft }: { option: AvatarOption; draft: AvatarConfig }) {
  if (option.colour)
    return (
      <span className={styles.swatch} style={{ background: option.colour }} aria-hidden="true" />
    );
  if (option.category === 'palette') {
    const c = option.colours ?? OPTIONS_BY_ID.get(draft.theme)?.colours;
    return (
      <span className={styles.palette} aria-hidden="true">
        {c &&
          [c.primary, c.secondary, c.accent].map((col) => (
            <span key={col} style={{ background: col }} />
          ))}
      </span>
    );
  }
  if (option.category === 'theme')
    return (
      <AvatarPortrait
        config={{ ...draft, theme: option.id, palette: 'palette-theme' }}
        className={styles.thumb}
      />
    );
  return null;
}
