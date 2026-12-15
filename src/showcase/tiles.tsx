import { Bar, Stage, type Act } from '../stageshow/kit';
import { SceneDefs } from '../scene/SceneDefs';
import { generateLevel } from '../generator/level';
import { tierName } from '../generator/difficulty';
import { FlatBadge } from '../badges/FlatBadge';
import { AvatarPortrait } from '../avatar/AvatarPortrait';
import { heroConfig } from '../avatar/config';
import { Picture } from './Picture';
import { StarRow } from './StarRow';
import './look.css';
import './tiles.css';

/*
 * The feature grid's pictures (stageshow bento.md): one Stage per tile, each showing one thing,
 * with the copy outside in page type. Each plays once as it scrolls in, under five seconds.
 */

/* ---------- Levels: many of one ---------- */

// A grid of level cards running off every edge; one in focus, the only one with words and a
// real picture (level 3, a beach). The rest are quiet paper thumbnails.
const COLS = 5;
const ROWS = 3;
const FOCUS = { col: 2, row: 1 };
const FOCUS_LEVEL = generateLevel(3);
const W = [52, 40, 60, 46, 56];

export function LevelsTile() {
  return (
    <Stage
      width={680}
      height={300}
      compact={{ below: 560, width: 358, height: 280 }}
      className="sd-look sd-levels"
    >
      {() => (
        <>
          <SceneDefs />
          <div className="sd-levels__grid">
            {Array.from({ length: ROWS * COLS }, (_, i) => {
              const col = i % COLS;
              const row = Math.floor(i / COLS);
              if (col === FOCUS.col && row === FOCUS.row) {
                return (
                  <div key={i} className="sd-levels__tile" data-focus>
                    <Picture
                      level={FOCUS_LEVEL}
                      which="original"
                      name="focus"
                      className="sd-levels__thumb"
                    />
                    <div className="sd-levels__meta">
                      <span className="sd-levels__name">Level 3</span>
                      <span className="sd-levels__tier">{tierName(FOCUS_LEVEL.tier)}</span>
                    </div>
                    <StarRow count={3} size={16} />
                  </div>
                );
              }
              return (
                <div key={i} className="sd-levels__tile">
                  <div
                    className="sd-levels__thumb sd-levels__thumb--quiet"
                    data-tone={(i * 7) % 5}
                  />
                  <div className="sd-levels__meta">
                    <Bar w={W[i % W.length]!} h={8} r={4} tone={3} />
                    <Bar w={30} h={8} r={4} tone={2} />
                  </div>
                  <Bar w={54} h={10} r={5} tone={2} style={{ marginLeft: 12 }} />
                </div>
              );
            })}
          </div>
        </>
      )}
    </Stage>
  );
}

/* ---------- Badges: one component ---------- */

type BadgeS = { earned: boolean };

async function badgeScript(a: Act<BadgeS>) {
  await a.wait(500);
  await a.set({ earned: true });
  await a.wait(2400);
}

export function BadgeTile() {
  return (
    <Stage
      width={320}
      height={220}
      initial={{ earned: false }}
      poster={{ earned: true }}
      script={badgeScript}
      play="once"
      className="sd-look sd-badge"
    >
      {(s) => (
        <div className="sd-badge__card" data-on={s.earned}>
          <FlatBadge emblem="footprints" material="bronze" className="sd-badge__art" />
          <div className="sd-badge__text">
            <span className="sd-badge__label">Badge earned</span>
            <span className="sd-badge__name">First Steps</span>
            <span className="sd-badge__desc">Complete your first level</span>
          </div>
        </div>
      )}
    </Stage>
  );
}

/* ---------- Avatar: an object ---------- */

const HERO = heroConfig('theme-explorer', () => 0.42);
const THEMES = ['Wizard', 'Explorer', 'Pirate'];

type HeroS = { chosen: boolean };

async function heroScript(a: Act<HeroS>) {
  await a.wait(600);
  await a.set({ chosen: true });
  await a.wait(2200);
}

export function AvatarTile() {
  return (
    <Stage
      width={320}
      height={220}
      initial={{ chosen: false }}
      poster={{ chosen: true }}
      script={heroScript}
      play="once"
      className="sd-look sd-hero"
    >
      {(s) => (
        <>
          <div className="sd-hero__stand">
            <AvatarPortrait config={HERO} className="sd-hero__portrait" />
          </div>
          <div className="sd-hero__chips">
            {THEMES.map((t) => (
              <span key={t} className="sd-hero__chip" data-on={s.chosen && t === 'Explorer'}>
                {t}
              </span>
            ))}
          </div>
        </>
      )}
    </Stage>
  );
}

/* ---------- Perspective: one scene, two angles ---------- */

// Perspective level 51, a park: the right-hand picture first shows the standard view, then
// settles into the level's own view, about 16° round, so the camera's move is the subject.
const PERSPECTIVE_LEVEL = generateLevel('perspective', 51);

type AngleS = { shifted: boolean };

async function angleScript(a: Act<AngleS>) {
  await a.wait(900);
  await a.set({ shifted: true });
  await a.wait(3200);
}

export function PerspectiveTile() {
  return (
    <Stage
      width={680}
      height={290}
      compact={{ below: 560, width: 358, height: 176 }}
      initial={{ shifted: false }}
      poster={{ shifted: true }}
      script={angleScript}
      play="once"
      className="sd-look sd-angle"
    >
      {(s) => (
        <>
          <SceneDefs />
          <div className="sd-angle__pair">
            <figure className="sd-angle__shot">
              <Picture
                level={PERSPECTIVE_LEVEL}
                which="original"
                name="original"
                marks={false}
                className="sd-angle__pic"
              />
              <figcaption className="sd-angle__label">Original</figcaption>
            </figure>
            <figure className="sd-angle__shot">
              <div className="sd-angle__stack" data-shifted={s.shifted}>
                <Picture
                  level={PERSPECTIVE_LEVEL}
                  which="altered"
                  name="standard"
                  marks={false}
                  standardView
                  className="sd-angle__pic sd-angle__pic--standard"
                />
                <Picture
                  level={PERSPECTIVE_LEVEL}
                  which="altered"
                  name="shifted"
                  marks={false}
                  className="sd-angle__pic sd-angle__pic--shifted"
                />
              </div>
              <figcaption className="sd-angle__label">
                <span className="sd-angle__chip" data-on={s.shifted}>
                  Another angle
                </span>
              </figcaption>
            </figure>
          </div>
        </>
      )}
    </Stage>
  );
}
