import { Stage, type Act } from '../stageshow/kit';
import { SceneDefs } from '../scene/SceneDefs';
import { generateLevel } from '../generator/level';
import { tierName } from '../generator/difficulty';
import { FauxHud } from './FauxHud';
import { Picture } from './Picture';
import './look.css';
import './howto-demos.css';

/*
 * How to play, as small stages (one per card): Classic's three, then Perspective's two. Each plays once, in under five seconds,
 * and rests on its payoff, which is also its reduced-motion still. Every picture is a close
 * crop of level 1, drawn by the real generator.
 */

const LEVEL = generateLevel(1);
// Difference 0 (an object added or removed) sits whole in this crop.
const CLOSE = { x: 420, y: 234, w: 320, h: 240 };
// The foot of the scene: difference 2 (swapped) for the hint, and grass between it and
// difference 1 for a miss. Only the top half of this crop shows.
const WIDE = { x: 60, y: 440, w: 400, h: 300 };

/* 1. Two pictures look the same: a still, so the reader can look for it themselves. */
function Look() {
  return (
    <Stage width={360} height={146} className="sd-look sd-how sd-how--look">
      {() => (
        <>
          <SceneDefs />
          <div className="sd-how__pair">
            <Picture
              level={LEVEL}
              which="original"
              name="a"
              view={CLOSE}
              marks={false}
              className="sd-how__pic"
            />
            <Picture
              level={LEVEL}
              which="altered"
              name="b"
              view={CLOSE}
              marks={false}
              className="sd-how__pic"
            />
          </div>
        </>
      )}
    </Stage>
  );
}

/* 2. A click on the left picture rings the difference on the right one. */
type TapS = { found: number[] };

async function tap(a: Act<TapS>) {
  await a.wait(500);
  await a.click('a-d0');
  await a.set({ found: [0] });
  await a.move({ at: 'a', x: 0.2, y: 0.85 });
  await a.wait(1800);
}

function Tap() {
  return (
    <Stage
      width={360}
      height={146}
      initial={{ found: [] }}
      poster={{ found: [0] }}
      script={tap}
      play="once"
      cursor={{ at: { x: 150, y: 128 }, ripple: true }}
      className="sd-look sd-how"
    >
      {(s) => (
        <>
          <SceneDefs />
          <div className="sd-how__pair">
            <Picture level={LEVEL} which="original" name="a" view={CLOSE} className="sd-how__pic" />
            <Picture
              level={LEVEL}
              which="altered"
              name="b"
              view={CLOSE}
              found={s.found}
              className="sd-how__pic"
            />
          </div>
        </>
      )}
    </Stage>
  );
}

/* 3. A careless tap costs 50 points; a hint rings a difference and spends one of ten. */
type CareS = { score: number; miss: boolean; hints: number; hint: number | null };

async function care(a: Act<CareS>) {
  await a.wait(400);
  await a.click({ at: 'p', x: 0.51, y: 0.13 });
  await a.set({ miss: true, score: 50 });
  await a.wait(900);
  await a.set({ miss: false });
  await a.click({ at: 'hint', x: 0.3, y: 0.55 });
  await a.set({ hints: 9, hint: 2 });
  await a.move({ at: 'p', x: 0.9, y: 0.25 });
  await a.wait(1600);
}

function Care() {
  return (
    <Stage
      width={360}
      height={200}
      initial={{ score: 100, miss: false, hints: 10, hint: null }}
      poster={{ score: 50, miss: false, hints: 9, hint: 2 }}
      script={care}
      play="once"
      cursor={{ at: { x: 300, y: 180 }, ripple: true }}
      className="sd-look sd-how sd-how--care"
    >
      {(s) => (
        <>
          <SceneDefs />
          <div className="sd-how__hud">
            <FauxHud
              level={1}
              tier={tierName(LEVEL.tier)}
              found={1}
              total={LEVEL.differences.length}
              seconds={12}
              score={s.score}
              hints={s.hints}
              compact
            />
          </div>
          <Picture
            level={LEVEL}
            which="original"
            name="p"
            view={WIDE}
            hint={s.hint}
            miss={{ x: 264, y: 479, show: s.miss }}
            className="sd-how__wide"
          />
        </>
      )}
    </Stage>
  );
}

const STEPS = [Look, Tap, Care];

/*
 * The Perspective How to play (PRD 0002 PX5, PX8): two stages of Perspective level 51, a park
 * whose right-hand picture is seen from about 16° round. The pictures are whole, not cropped, so
 * the change of angle reads at a glance.
 */
export const PERSPECTIVE_DEMO_LEVEL = 51;
const SHIFTED = generateLevel('perspective', PERSPECTIVE_DEMO_LEVEL);
// The pram (a size change) sits in a different place in each picture: the same pram, two angles.
const PAIRED = 1;
// The deckchair (a colour change): found on the left, ringed where it now stands on the right.
const FOUND = 2;

/* P1. The same scene from a different angle: one object ringed where it is in each picture. */
type SameS = { pair: number | null };

async function same(a: Act<SameS>) {
  await a.wait(600);
  await a.set({ pair: PAIRED });
  await a.wait(2600);
}

function Same() {
  return (
    <Stage
      width={360}
      height={146}
      initial={{ pair: null }}
      poster={{ pair: PAIRED }}
      script={same}
      play="once"
      className="sd-look sd-how sd-how--perspective"
    >
      {(s) => (
        <>
          <SceneDefs />
          <div className="sd-how__pair">
            <Picture
              level={SHIFTED}
              which="original"
              name="a"
              rings={s.pair === null ? [] : [s.pair]}
              className="sd-how__pic"
            />
            <Picture
              level={SHIFTED}
              which="altered"
              name="b"
              rings={s.pair === null ? [] : [s.pair]}
              className="sd-how__pic"
            />
          </div>
        </>
      )}
    </Stage>
  );
}

/* P2. Only real changes count: a find on the left is ringed where it now stands on the right. */
type RealS = { found: number[] };

async function real(a: Act<RealS>) {
  await a.wait(500);
  await a.click(`a-d${FOUND}`);
  await a.set({ found: [FOUND] });
  await a.move({ at: 'a', x: 0.4, y: 0.3 });
  await a.wait(1800);
}

function Real() {
  return (
    <Stage
      width={360}
      height={146}
      initial={{ found: [] }}
      poster={{ found: [FOUND] }}
      script={real}
      play="once"
      cursor={{ at: { x: 150, y: 40 }, ripple: true }}
      className="sd-look sd-how sd-how--perspective"
    >
      {(s) => (
        <>
          <SceneDefs />
          <div className="sd-how__pair">
            <Picture level={SHIFTED} which="original" name="a" className="sd-how__pic" />
            <Picture
              level={SHIFTED}
              which="altered"
              name="b"
              found={s.found}
              className="sd-how__pic"
            />
          </div>
        </>
      )}
    </Stage>
  );
}

const PERSPECTIVE_STEPS = [Same, Real];

/** The illustration for How to play card `step`: Classic's three, or Perspective's two. */
export function HowToDemo({
  step,
  mode = 'classic',
}: {
  step: number;
  mode?: 'classic' | 'perspective';
}) {
  const steps = mode === 'perspective' ? PERSPECTIVE_STEPS : STEPS;
  const Step = steps[step] ?? steps[0]!;
  return <Step />;
}

export default HowToDemo;
