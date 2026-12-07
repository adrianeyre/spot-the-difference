import { Button, Count, Phone, Stage, Window, type Act } from '../stageshow/kit';
import { SceneDefs } from '../scene/SceneDefs';
import { generateLevel } from '../generator/level';
import { tierName } from '../generator/difficulty';
import { scoreLevel, SCORING } from '../game/scoring';
import { FauxHud } from './FauxHud';
import { Picture } from './Picture';
import { StarRow } from './StarRow';
import './look.css';
import './gameplay.css';

/*
 * Home's hero demo: one round of the real game, told in five beats.
 *   1. A difference is clicked on the right-hand picture and ringed; Found and Score roll.
 *   2. The next is clicked on the left-hand picture, and the ring still lands on the right one.
 *   3. Hint: the count drops to 9 and an amber ring pulses on both pictures.
 *   4. The hinted difference is found: 3 / 3.
 *   5. Payoff: Level complete, three stars, the total with its time bonus. Replay is the cause
 *      of the reset.
 * Level 4 (farm) is drawn by the real generator; every difference it rings is real. Its three
 * differences sit in the top 62% of the picture, so the window can run off the stage's foot.
 */

const LEVEL = generateLevel(4);
const TIER = tierName(LEVEL.tier);
const TOTAL = LEVEL.differences.length;
const SECONDS_AT_END = 9;
const RESULT = scoreLevel({
  finds: TOTAL,
  misses: 0,
  elapsedSeconds: SECONDS_AT_END,
  parTimeSeconds: LEVEL.parTimeSeconds,
  differences: TOTAL,
});

type S = {
  found: number[];
  hint: number | null;
  hints: number;
  seconds: number;
  complete: boolean;
};

const initial: S = { found: [], hint: null, hints: 10, seconds: 0, complete: false };
const POSTER: S = {
  found: LEVEL.differences.map((_, i) => i),
  hint: null,
  hints: 9,
  seconds: SECONDS_AT_END,
  complete: true,
};

const REST = { wide: { x: 760, y: 420 }, compact: { x: 300, y: 500 } };

async function script(a: Act<S>) {
  // The clock runs for the whole round, alongside the other beats.
  let running = true;
  const tick = async () => {
    for (let s = 1; running && s <= SECONDS_AT_END; s++) {
      await a.wait(1000);
      if (running) a.put({ seconds: s });
    }
  };
  tick().catch(() => {});

  await a.wait(700);
  // 1. Found on the altered picture
  a.mark('find-1');
  await a.click('pic-b-d0');
  await a.set((s) => ({ found: [...s.found, 0] }));
  await a.wait(900);

  // 2. Found by clicking the original: the ring still goes on the right
  a.mark('find-2');
  await a.click('pic-a-d1');
  await a.set((s) => ({ found: [...s.found, 1] }));
  await a.wait(800);

  // 3. A hint
  a.mark('hint');
  await a.click({ at: 'hint', x: 0.3, y: 0.55 });
  await a.set({ hints: 9, hint: 2 });
  await a.wait(1300);

  // 4. The hinted difference
  a.mark('find-3');
  await a.click('pic-b-d2');
  await a.set((s) => ({ found: [...s.found, 2], hint: null }));
  running = false;
  await a.wait(600);

  // 5. Level complete
  a.mark('complete');
  await a.set({ complete: true, seconds: SECONDS_AT_END });
  await a.move('rest');
  await a.wait(2600);

  // Replay: the card leaves, then the round undoes in one reverse stagger
  a.mark('replay');
  await a.click({ at: 'replay', x: 0.8, y: 0.6 });
  await a.set({ complete: false });
  await a.wait(320);
  for (const keep of [[0, 1], [0], []]) {
    a.put({ found: keep });
    await a.wait(70);
  }
  await a.set({ hints: 10, seconds: 0 });
  await a.move('rest');
  await a.wait(500);
}

export default function GameplayDemo({ live = true }: { live?: boolean }) {
  return (
    <Stage
      width={1040}
      height={460}
      compact={{ below: 720, width: 358, height: 540 }}
      initial={initial}
      poster={POSTER}
      script={live ? script : undefined}
      cursor={{ at: REST, ripple: false }}
      className="sd-look sd-play"
    >
      {(s, _rect, layout) => {
        const compact = layout === 'compact';
        return (
          <>
            <SceneDefs />
            {compact ? (
              <Phone width={326} time="9:41" className="sd-play__phone">
                <div className="sd-play__page">
                  <FauxHud
                    level={LEVEL.level}
                    tier={TIER}
                    found={s.found.length}
                    total={TOTAL}
                    seconds={s.seconds}
                    score={s.found.length * SCORING.findPoints}
                    hints={s.hints}
                    compact={compact}
                  />
                  <div className="sd-play__board">
                    <Picture
                      level={LEVEL}
                      which="original"
                      name="pic-a"
                      hint={s.hint}
                      className="sd-play__pic"
                    />
                    <Picture
                      level={LEVEL}
                      which="altered"
                      name="pic-b"
                      found={s.found}
                      hint={s.hint}
                      className="sd-play__pic"
                    />
                    <div className="sd-play__scrim" data-on={s.complete} />
                  </div>
                </div>
              </Phone>
            ) : (
              <Window
                url="adrianeyre.github.io/spot-the-difference/#/play/4"
                urlShape="pill"
                className="sd-play__window"
              >
                <div className="sd-play__page">
                  <FauxHud
                    level={LEVEL.level}
                    tier={TIER}
                    found={s.found.length}
                    total={TOTAL}
                    seconds={s.seconds}
                    score={s.found.length * SCORING.findPoints}
                    hints={s.hints}
                    compact={compact}
                  />
                  <div className="sd-play__board">
                    <Picture
                      level={LEVEL}
                      which="original"
                      name="pic-a"
                      hint={s.hint}
                      className="sd-play__pic"
                    />
                    <Picture
                      level={LEVEL}
                      which="altered"
                      name="pic-b"
                      found={s.found}
                      hint={s.hint}
                      className="sd-play__pic"
                    />
                    <div className="sd-play__scrim" data-on={s.complete} />
                  </div>
                </div>
              </Window>
            )}

            <div className="sd-play__done" data-on={s.complete}>
              <div className="sd-play__title">Level complete!</div>
              <div className="sd-play__sub">
                Level {LEVEL.level} · {TIER}
              </div>
              <StarRow count={s.complete ? RESULT.stars : 0} />
              <div className="sd-play__total">
                <span className="sd-play__total-label">Total</span>
                <span className="sd-play__total-value">
                  <Count value={s.complete ? RESULT.score : TOTAL * SCORING.findPoints} />
                </span>
              </div>
              <div className="sd-play__actions">
                <Button variant="primary" className="sd-play__btn sd-play__btn--primary">
                  Next level
                </Button>
                <Button className="sd-play__btn" data-target="replay">
                  Replay
                </Button>
              </div>
            </div>

            <span
              data-target="rest"
              style={{ position: 'absolute', left: REST[layout].x, top: REST[layout].y }}
            />
          </>
        );
      }}
    </Stage>
  );
}
