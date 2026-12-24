import { lazy, Suspense, useState } from 'react';
import type { Mode } from '../generator/types';
import { Dialog } from '../components/Dialog';
import { REALISTIC_LEVELS } from '../realistic/flag';
import { Button } from '../components/Button';
import styles from './HowToPlay.module.css';

// The illustrations are Stageshow demos of the real game, from its rendered levels, so a build
// without realistic levels leaves them out (PRD 0003 RO1). They load on demand, so they stay off
// the Game screen's own bundle (ADR-0006 budget), and the card keeps its size while they do.
const HowToDemo = lazy(() => import('../showcase/HowToDemos'));

const CLASSIC_CARDS = [
  {
    title: 'Find the differences',
    body: 'Two pictures look the same, but they’re not. Spot every place where they differ.',
  },
  {
    title: 'Tap either picture',
    body: 'Tap or click a difference on either picture; a ring appears on the right-hand one. With a keyboard, Tab to a picture, move the crosshair with the arrow keys and press Enter.',
  },
  {
    title: 'Be quick, be careful',
    body: 'Finish fast for a bigger time bonus. Wrong taps cost points, so look before you tap. Stuck? You have 10 hints for the whole game: Hint (or H) rings a difference for you.',
  },
] as const;

/** Perspective mode's two cards (PRD 0002 PX5). */
const PERSPECTIVE_CARDS = [
  {
    title: 'Same scene, new angle',
    body: 'The right-hand picture is the same scene seen from a different angle, so things sit in different places. Work out which is which, then look for what has changed.',
  },
  {
    title: 'Only real changes count',
    body: 'Something the camera hides behind something else, or cuts off at the edge, is not a difference. Only real changes to the scene count. Tap them on either picture.',
  },
] as const;

const HOW_TO_PLAY_TITLES: Record<Mode, string> = {
  classic: 'How to play',
  perspective: 'Perspective How to play',
};

/**
 * Skippable How to play overlay: Classic's three cards (HP1), or Perspective mode's two (PRD 0002
 * PX5). Focus is trapped while open and restored on close (N1); the caller pauses the timer.
 */
export function HowToPlay({ onDone, mode = 'classic' }: { onDone: () => void; mode?: Mode }) {
  const [i, setI] = useState(0);
  const cards = mode === 'perspective' ? PERSPECTIVE_CARDS : CLASSIC_CARDS;
  const card = cards[i]!;
  const last = i === cards.length - 1;
  return (
    <Dialog
      title={HOW_TO_PLAY_TITLES[mode]}
      onClose={onDone}
      className={styles.dialog}
      initialFocus="[data-primary]"
    >
      <div className={styles.card} aria-live="polite">
        {/* Decorative: the title and text say what the picture shows. */}
        {REALISTIC_LEVELS && (
          <div className={styles.art} aria-hidden="true" data-step={i} data-mode={mode}>
            <Suspense fallback={null}>
              <HowToDemo key={i} step={i} mode={mode} />
            </Suspense>
          </div>
        )}
        <h3 className={styles.cardTitle}>
          <span className="visually-hidden">
            Step {i + 1} of {cards.length}:{' '}
          </span>
          {card.title}
        </h3>
        <p>{card.body}</p>
      </div>
      <div className={styles.dots} aria-hidden="true">
        {cards.map((_, k) => (
          <span key={k} className={k === i ? styles.dotOn : styles.dot} />
        ))}
      </div>
      <div className={styles.actions}>
        {i > 0 ? (
          <Button variant="ghost" size="sm" onClick={() => setI(i - 1)}>
            Back
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={onDone}>
            Skip
          </Button>
        )}
        <Button variant="primary" data-primary onClick={() => (last ? onDone() : setI(i + 1))}>
          {last ? 'Let’s play!' : 'Next'}
        </Button>
      </div>
    </Dialog>
  );
}
