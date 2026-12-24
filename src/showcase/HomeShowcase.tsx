import { useState } from 'react';
import { Icon } from '../components/Icon';
import GameplayDemo from './GameplayDemo';
import { HAS_LEVEL_PICTURES } from './demoLevel';
import { FeatureGrid } from './FeatureGrid';
import styles from './HomeShowcase.module.css';

// Whether the visitor paused the demo, remembered for the rest of the visit.
let demoPaused = false;

/**
 * Home's below-the-fold showcase: an animated round of the real game, then the feature grid.
 * Every picture is a Stageshow stage, hidden from assistive technology and described in text
 * beside it. The round loops, so it can be paused (WCAG 2.2.2); paused, or with reduced motion,
 * it shows its finished frame. A build without realistic levels leaves the round out.
 */
export default function HomeShowcase() {
  const [paused, setPaused] = useState(demoPaused);
  return (
    <section className={styles.showcase} aria-labelledby="showcase-title">
      <div className={styles.intro}>
        <p className={styles.kicker}>How it plays</p>
        <h2 id="showcase-title" className={styles.title}>
          Two pictures. A handful of differences. Find them all.
        </h2>
        <p className={styles.lede}>
          Tap a difference on either picture and it’s ringed on the right. Be quick for a bigger
          time bonus, and use a hint when you’re stuck.
        </p>
      </div>
      {HAS_LEVEL_PICTURES && (
        <figure className={styles.demo}>
          <div aria-hidden="true">
            <GameplayDemo key={paused ? 'still' : 'live'} live={!paused} />
          </div>
          <figcaption className={styles.caption}>
            <span className="visually-hidden">
              A round of level 12, a city square: two differences are found and ringed, a hint rings
              the last one, and the level is completed with three stars.
            </span>
            <button
              type="button"
              className={styles.toggle}
              aria-pressed={paused}
              onClick={() => {
                demoPaused = !paused;
                setPaused(!paused);
              }}
            >
              <Icon name="pause" size={16} />
              Pause demo
            </button>
          </figcaption>
        </figure>
      )}
      <FeatureGrid />
    </section>
  );
}
