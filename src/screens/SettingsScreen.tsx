import { useState } from 'react';
import { Screen } from '../components/Screen';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { HowToPlay } from '../howto/HowToPlay';
import { saveStore, useSave } from '../state/save';
import { chooseMode } from '../state/mode';
import type { Mode } from '../levels/types';
import { AUDIO_CREDITS } from '../audio/sfx';
import { SCENERY_CREDITS } from '../world/sceneryCredits';
import { AVATAR_CREDITS, FONT_CREDITS, SOFTWARE_CREDITS } from '../legal/credits';
import { useAssetCredits } from '../realistic/rendered';
import styles from './SettingsScreen.module.css';

/**
 * Mute, How to play again (either mode's), reset progress in both modes and credits (§5.6, A2,
 * HP3, P5, JM4, PRD 0002 PX7).
 */
export default function SettingsScreen() {
  const save = useSave();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [howTo, setHowTo] = useState<Mode | null>(null);
  const levelCredits = useAssetCredits();
  const muted = save.settings.muted;

  return (
    <Screen title="Settings" back={{ href: '#/', label: 'Home' }}>
      <section className={styles.card} aria-labelledby="s-sound">
        <h2 id="s-sound">Sound</h2>
        <label className={styles.toggle}>
          <input
            type="checkbox"
            role="switch"
            checked={!muted}
            onChange={() =>
              saveStore.update((d) => ({
                ...d,
                settings: { ...d.settings, muted: !d.settings.muted },
              }))
            }
          />
          {/* A fixed name: the switch's own checked state says on or off (WCAG 4.1.2). */}
          <span>Sound effects</span>
          <span className={styles.state} aria-hidden="true">
            {muted ? 'Off' : 'On'}
          </span>
        </label>
      </section>

      <section className={styles.card} aria-labelledby="s-help">
        <h2 id="s-help">Help</h2>
        <div className={styles.buttons}>
          <Button variant="secondary" onClick={() => setHowTo('classic')}>
            Show How to play
          </Button>
          <Button variant="secondary" onClick={() => setHowTo('perspective')}>
            Show Perspective How to play
          </Button>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="s-progress">
        <h2 id="s-progress">Progress</h2>
        <p>
          Clears unlocked levels, scores and stars in both Classic and Perspective modes, and your
          badges, stats and settings, on this device.
        </p>
        <Button variant="danger" onClick={() => setConfirmReset(true)}>
          Reset progress
        </Button>
        {resetDone && (
          <p role="status" className={styles.done}>
            Progress reset.
          </p>
        )}
      </section>

      <section className={styles.card} aria-labelledby="s-about">
        <h2 id="s-about">About &amp; credits</h2>
        <p>
          Spot the Difference is a free browser game with 200 levels, each a pair of pictures
          rendered from a 3D scene. It runs entirely in your browser; progress is stored only on
          this device.
        </p>
        <h3>Sound</h3>
        <ul className={styles.credits}>
          {AUDIO_CREDITS.map((c) => (
            <li key={c.title}>
              <strong>{c.title}</strong>: {c.detail}
            </li>
          ))}
        </ul>
        <h3>Fonts</h3>
        <ul className={styles.credits}>
          {FONT_CREDITS.map((c) => (
            <li key={c.title}>
              <a href={c.url}>{c.title}</a> by {c.author} ({c.licence}), self-hosted via Fontsource.
            </li>
          ))}
        </ul>
        <h3>3D scenery</h3>
        <ul className={styles.credits}>
          {SCENERY_CREDITS.map((c) => (
            <li key={c.title}>
              <a href={c.url}>{c.title}</a> by {c.author} ({c.licence})
            </li>
          ))}
        </ul>
        {levelCredits.length > 0 && (
          <>
            <h3>Level images</h3>
            <ul className={styles.credits} data-testid="level-credits">
              {levelCredits.map((c) => (
                <li key={c.id}>
                  <a href={c.sourceUrl}>{c.name}</a> by {c.author} (
                  <a href={c.licenceUrl}>{c.licence}</a>)
                </li>
              ))}
            </ul>
          </>
        )}
        <h3>Avatar</h3>
        <ul className={styles.credits} data-testid="avatar-credits">
          {AVATAR_CREDITS.map((c) => (
            <li key={c.title}>
              <a href={c.url}>{c.title}</a> by {c.author} ({c.licence}): {c.detail}.
            </li>
          ))}
        </ul>
        <h3>Software</h3>
        <ul className={styles.credits}>
          {SOFTWARE_CREDITS.map((c) => (
            <li key={c.title}>
              <a href={c.url}>{c.title}</a> ({c.licence})
            </li>
          ))}
        </ul>
      </section>

      {confirmReset && (
        <Dialog
          title="Reset all progress?"
          onClose={() => setConfirmReset(false)}
          initialFocus="[data-cancel]"
        >
          <p>
            This can’t be undone. In Classic mode, all levels except level 1 will be locked again,
            and Perspective mode will be locked until you complete Classic level 10.
          </p>
          <div className={styles.row}>
            <Button variant="ghost" data-cancel onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                saveStore.reset();
                chooseMode(null);
                setConfirmReset(false);
                setResetDone(true);
              }}
            >
              Yes, reset
            </Button>
          </div>
        </Dialog>
      )}
      {howTo && <HowToPlay mode={howTo} onDone={() => setHowTo(null)} />}
    </Screen>
  );
}
