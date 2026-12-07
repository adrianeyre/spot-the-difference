import { lazy, Suspense, useState } from 'react';
import { Dialog } from '../components/Dialog';
import { Button } from '../components/Button';
import styles from './HowToPlay.module.css';

// The illustrations are Stageshow demos of the real game. They load on demand, so they stay off
// the Game screen's own bundle (ADR-0006 budget), and the card keeps its size while they do.
const HowToDemo = lazy(() => import('../showcase/HowToDemos'));

const CARDS = [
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

/** Skippable 3-card How to play overlay (HP1). Focus is trapped while open (N1). */
export function HowToPlay({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const card = CARDS[i]!;
  const last = i === CARDS.length - 1;
  return (
    <Dialog
      title="How to play"
      onClose={onDone}
      className={styles.dialog}
      initialFocus="[data-primary]"
    >
      <div className={styles.card} aria-live="polite">
        {/* Decorative: the title and text say what the picture shows. */}
        <div className={styles.art} aria-hidden="true" data-step={i}>
          <Suspense fallback={null}>
            <HowToDemo key={i} step={i} />
          </Suspense>
        </div>
        <h3 className={styles.cardTitle}>
          <span className="visually-hidden">
            Step {i + 1} of {CARDS.length}:{' '}
          </span>
          {card.title}
        </h3>
        <p>{card.body}</p>
      </div>
      <div className={styles.dots} aria-hidden="true">
        {CARDS.map((_, k) => (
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
