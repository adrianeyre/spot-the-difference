import { useState } from 'react';
import styles from './LogoPuzzle.module.css';

/** Centre of the ornament 'spot' under the title; the one difference between the two plates. */
const SPOT = { x: 180, y: 128 };

function Plate({
  altered,
  onSpot,
  spotted,
}: {
  altered: boolean;
  onSpot?: () => void;
  spotted: boolean;
}) {
  return (
    <svg viewBox="0 0 360 160" className={styles.plate} aria-hidden="true" focusable="false">
      {/* Hairline inner frame, like a printed plate. */}
      <rect x="8.5" y="8.5" width="343" height="143" rx="4" className={styles.frame} />
      <text x="180" y="50" textAnchor="middle" className={styles.eyebrow}>
        Spot the
      </text>
      <text x="180" y="100" textAnchor="middle" className={styles.wordmark}>
        Difference
      </text>
      {/* Ornament: rule, spot, rule. The altered plate's spot is filled in. */}
      <g className={styles.ornament}>
        <path
          d={`M${SPOT.x - 62} ${SPOT.y}H${SPOT.x - 14}M${SPOT.x + 14} ${SPOT.y}H${SPOT.x + 62}`}
        />
        <circle cx={SPOT.x - 70} cy={SPOT.y} r="1.6" className={styles.pip} />
        <circle cx={SPOT.x + 70} cy={SPOT.y} r="1.6" className={styles.pip} />
        <circle
          cx={SPOT.x}
          cy={SPOT.y}
          r="6"
          className={[
            altered ? styles.spotFilled : styles.spot,
            altered && spotted ? styles.found : '',
          ].join(' ')}
        />
      </g>
      {altered && spotted && (
        <circle cx={SPOT.x} cy={SPOT.y} r={17} className={styles.circle} pathLength={1} />
      )}
      {altered && onSpot && !spotted && (
        <circle
          cx={SPOT.x}
          cy={SPOT.y}
          r={22}
          fill="transparent"
          className={styles.hotspot}
          onClick={onSpot}
        />
      )}
    </svg>
  );
}

/**
 * The 'Spot the Difference' wordmark printed twice, like a pair of plates; the second copy has
 * one small difference (the spot in the ornament is filled in). Spotting it triggers a small,
 * quiet, unscored acknowledgement (H3). Purely optional: it never blocks navigation.
 */
export function LogoPuzzle() {
  const [spotted, setSpotted] = useState(false);
  const spot = () => setSpotted(true);
  return (
    <div className={styles.logo}>
      <h1 className={styles.title}>
        <span role="img" aria-label="Spot the Difference">
          <span className={styles.pair}>
            <Plate altered={false} spotted={spotted} />
            <Plate altered onSpot={spot} spotted={spotted} />
          </span>
        </span>
      </h1>
      {!spotted ? (
        <p className={styles.prompt}>
          Can you spot the difference in our logo?{' '}
          <button type="button" className={styles.hint} onClick={spot}>
            Show me
          </button>
        </p>
      ) : (
        <p className={styles.celebrate} role="status">
          <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.check}>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          You spotted it! The spot under the title is filled in.
        </p>
      )}
    </div>
  );
}
