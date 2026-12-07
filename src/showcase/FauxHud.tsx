import { Button, Count } from '../stageshow/kit';
import { Icon } from '../components/Icon';
import { formatTime } from '../game/format';
import './faux-hud.css';

/**
 * The game's heads-up display (Hud.tsx) redrawn for a stage: level and tier, Found, Time and
 * Score, the Hint button with its count and Pause. Values roll with the kit's Count, so a find
 * reads as a change rather than a jump. Decorative: the host gives the stage its text.
 */
export function FauxHud({
  level,
  tier,
  found,
  total,
  seconds,
  score,
  hints,
  compact = false,
}: {
  level: number;
  tier: string;
  found: number;
  total: number;
  seconds: number;
  score: number;
  hints: number;
  /** The phone layout: no tier, no Pause label. */
  compact?: boolean;
}) {
  return (
    <div className="sd-hud" data-compact={compact || undefined}>
      <div className="sd-hud__group">
        <span className="sd-hud__level">Lv {level}</span>
        {!compact && <span className="sd-hud__tier">{tier}</span>}
      </div>
      <div className="sd-hud__stats">
        <div className="sd-hud__stat" data-target="hud-found">
          <span className="sd-hud__label">Found</span>
          <span className="sd-hud__value">
            <Count value={found} /> / {total}
          </span>
        </div>
        <div className="sd-hud__stat">
          <span className="sd-hud__label">Time</span>
          <span className="sd-hud__value sd-hud__time">{formatTime(seconds)}</span>
        </div>
        <div className="sd-hud__stat" data-target="hud-score">
          <span className="sd-hud__label">Score</span>
          <span className="sd-hud__value sd-hud__score">
            <Count value={score} format={(n) => String(Math.round(n))} />
          </span>
        </div>
      </div>
      <div className="sd-hud__actions">
        <Button
          className="sd-hud__btn sd-hud__btn--count"
          data-target="hint"
          icon={<Icon name="hint" size={16} />}
        >
          {compact ? null : 'Hint'}
          {/* The game changes the count at once; a roll from 10 to 9 would pass through 0. */}
          <span className="sd-hud__count">{hints}</span>
        </Button>
        {!compact && (
          <Button className="sd-hud__btn" icon={<Icon name="pause" size={16} />}>
            Pause
          </Button>
        )}
      </div>
    </div>
  );
}
