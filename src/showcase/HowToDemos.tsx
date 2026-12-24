import { useMemo } from 'react';
import { Stage, type Act } from '../stageshow/kit';
import { tierName } from '../generator/difficulty';
import { areaIn, type Panel } from '../game/hitTest';
import type { RenderedLevel } from '../realistic/rendered';
import { closeUp, cropFromTop, picturesShown, useDemoLevel } from './demoLevel';
import { FauxHud } from './FauxHud';
import { Picture } from './Picture';
import './look.css';
import './howto-demos.css';

/*
 * How to play, as small stages (one per card): Classic's three, then Perspective's two. Each
 * plays once its pictures are in, in under five seconds, and rests on its payoff, which is also
 * its reduced-motion still. Classic's pictures are close crops of level 1, from its renders: the
 * level the cards introduce, so its images are the ones the Game screen is loading anyway.
 */

/** A stage's script for a level, kept the same between renders so the stage doesn't restart. */
function useScript<S>(
  level: RenderedLevel | null,
  script: (a: Act<S>) => Promise<void>,
  /** The pictures the stage draws, if not both. */
  only?: Panel,
): ((a: Act<S>) => Promise<void>) | undefined {
  return useMemo(
    () =>
      level
        ? async (a: Act<S>) => {
            await picturesShown(level, only && [only]);
            await script(a);
          }
        : undefined,
    [level, script, only],
  );
}

// Difference 0, a statue added on the right: it sits whole in the close crop.
const ADDED = 0;

/* 1. Two pictures look the same: a still, so the reader can look for it themselves. */
function Look() {
  const level = useDemoLevel('classic', 1);
  return (
    <Stage width={360} height={146} className="sd-look sd-how sd-how--look">
      {() =>
        level && (
          <div className="sd-how__pair">
            <Picture
              level={level}
              which="original"
              name="a"
              view={closeUp(level)}
              marks={false}
              className="sd-how__pic"
            />
            <Picture
              level={level}
              which="altered"
              name="b"
              view={closeUp(level)}
              marks={false}
              className="sd-how__pic"
            />
          </div>
        )
      }
    </Stage>
  );
}

/* 2. A click on the left picture rings the difference on the right one. */
type TapS = { found: number[] };

async function tap(a: Act<TapS>) {
  await a.wait(500);
  await a.click(`a-d${ADDED}`);
  await a.set({ found: [ADDED] });
  await a.move({ at: 'a', x: 0.2, y: 0.85 });
  await a.wait(1800);
}

function Tap() {
  const level = useDemoLevel('classic', 1);
  const script = useScript(level, tap);
  return (
    <Stage
      width={360}
      height={146}
      initial={{ found: [] }}
      poster={{ found: [ADDED] }}
      script={script}
      play="once"
      cursor={{ at: { x: 150, y: 128 }, ripple: true }}
      className="sd-look sd-how"
    >
      {(s) =>
        level && (
          <div className="sd-how__pair">
            <Picture
              level={level}
              which="original"
              name="a"
              view={closeUp(level)}
              className="sd-how__pic"
            />
            <Picture
              level={level}
              which="altered"
              name="b"
              view={closeUp(level)}
              found={s.found}
              className="sd-how__pic"
            />
          </div>
        )
      }
    </Stage>
  );
}

/* 3. A careless tap costs 50 points; a hint rings a difference and spends one of ten. */
type CareS = { score: number; miss: boolean; hints: number; hint: number | null };

// Only the top half of this crop shows, so the hinted statue and its ring sit at its head.
const wideView = (level: RenderedLevel) =>
  cropFromTop(areaIn(level.differences[ADDED]!, 'altered').bounds, 560, 28);
// The careless tap: open grass left of the statue, as a fraction of the crop.
const MISS = { x: 0.3, y: 0.17 };

async function care(a: Act<CareS>) {
  await a.wait(400);
  await a.click({ at: 'p', ...MISS });
  await a.set({ miss: true, score: 50 });
  await a.wait(900);
  await a.set({ miss: false });
  await a.click({ at: 'hint', x: 0.3, y: 0.55 });
  await a.set({ hints: 9, hint: ADDED });
  await a.move({ at: 'p', x: 0.92, y: 0.4 });
  await a.wait(1600);
}

function Care() {
  const level = useDemoLevel('classic', 1);
  const script = useScript(level, care, 'altered');
  return (
    <Stage
      width={360}
      height={200}
      initial={{ score: 100, miss: false, hints: 10, hint: null }}
      poster={{ score: 50, miss: false, hints: 9, hint: ADDED }}
      script={script}
      play="once"
      cursor={{ at: { x: 300, y: 180 }, ripple: true }}
      className="sd-look sd-how sd-how--care"
    >
      {(s) => {
        if (!level) return null;
        const view = wideView(level);
        return (
          <>
            <div className="sd-how__hud">
              <FauxHud
                level={1}
                tier={tierName(level.tier)}
                found={1}
                total={level.differences.length}
                seconds={12}
                score={s.score}
                hints={s.hints}
                compact
              />
            </div>
            <Picture
              level={level}
              which="altered"
              name="p"
              view={view}
              hint={s.hint}
              miss={{ x: view.x + MISS.x * view.w, y: view.y + MISS.y * view.h, show: s.miss }}
              className="sd-how__wide"
            />
          </>
        );
      }}
    </Stage>
  );
}

const STEPS = [Look, Tap, Care];

/*
 * The Perspective How to play (PRD 0002 PX5, PX8): two stages of Perspective level 62, a city
 * square whose right-hand picture is seen from about 36° round. The pictures are whole, not
 * cropped, so the change of angle reads at a glance.
 */
export const PERSPECTIVE_DEMO_LEVEL = 62;
// The planter (a size change) sits in a different place in each picture: the same planter, two
// angles.
const PAIRED = 2;
// The bench (a colour change): found on the left, ringed where it now stands on the right.
const FOUND = 1;

/* P1. The same scene from a different angle: one object ringed where it is in each picture. */
type SameS = { pair: number | null };

async function same(a: Act<SameS>) {
  await a.wait(600);
  await a.set({ pair: PAIRED });
  await a.wait(2600);
}

function Same() {
  const level = useDemoLevel('perspective', PERSPECTIVE_DEMO_LEVEL);
  const script = useScript(level, same);
  return (
    <Stage
      width={360}
      height={146}
      initial={{ pair: null }}
      poster={{ pair: PAIRED }}
      script={script}
      play="once"
      className="sd-look sd-how sd-how--perspective"
    >
      {(s) =>
        level && (
          <div className="sd-how__pair">
            {(['original', 'altered'] as const).map((which) => (
              <Picture
                key={which}
                level={level}
                which={which}
                name={which === 'original' ? 'a' : 'b'}
                rings={s.pair === null ? [] : [s.pair]}
                className="sd-how__pic"
              />
            ))}
          </div>
        )
      }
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
  const level = useDemoLevel('perspective', PERSPECTIVE_DEMO_LEVEL);
  const script = useScript(level, real);
  return (
    <Stage
      width={360}
      height={146}
      initial={{ found: [] }}
      poster={{ found: [FOUND] }}
      script={script}
      play="once"
      cursor={{ at: { x: 150, y: 40 }, ripple: true }}
      className="sd-look sd-how sd-how--perspective"
    >
      {(s) =>
        level && (
          <div className="sd-how__pair">
            <Picture level={level} which="original" name="a" className="sd-how__pic" />
            <Picture
              level={level}
              which="altered"
              name="b"
              found={s.found}
              className="sd-how__pic"
            />
          </div>
        )
      }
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
