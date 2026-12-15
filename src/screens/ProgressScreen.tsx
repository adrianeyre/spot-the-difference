import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { saveStore, useSave } from '../state/save';
import { TIERS } from '../generator/constants';
import { completedCount, isModeUnlocked, totalScore, totalStars } from '../progress/progression';
import { MODES, type Mode } from '../generator/types';
import type { SaveData } from '../persistence/schema';
import { PERSPECTIVE_LOCKED_TEXT } from '../components/ModeSwitch';
import {
  BADGE_GROUPS,
  BADGES,
  MATERIAL_NAMES,
  markBadgesSeen,
  type BadgeDef,
} from '../badges/badges';
import { formatEarnedDate, formatPlayTime, progressText } from '../badges/format';
import { BadgeArt } from '../badges/BadgeArt';
import { BadgeDetail } from '../badges/BadgeDetail';
import { Screen } from '../components/Screen';
import styles from './ProgressScreen.module.css';

/**
 * Stats summary strip and the full badge collection (PG1–PG5). Levels, stars and total score are
 * shown for each mode; accuracy and play time combine both (PRD 0002 PX6).
 */
export default function ProgressScreen() {
  const save = useSave();
  const [open, setOpen] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string>(BADGES[0]!.id);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  // Badges unseen on arrival keep their 'new' indicator for this visit; viewing the page marks
  // them seen, so they're no longer new next time (BG10).
  const [fresh] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        Object.entries(saveStore.getSnapshot().badges)
          .filter(([, b]) => !b.seen)
          .map(([id]) => id),
      ),
  );
  useEffect(() => {
    saveStore.update((d) => markBadgesSeen(d));
  }, [save.badges]);

  const finds = save.stats.finds;
  const clicks = finds + save.stats.misses;
  const accuracy = clicks > 0 ? Math.round((finds / clicks) * 100) : null;

  const move = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const order = BADGES.map((b) => b.id);
    const i = order.indexOf(id);
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = i + 1;
    else if (e.key === 'ArrowLeft') next = i - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = order.length - 1;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      // Move to the nearest badge in the next/previous visual row.
      const here = refs.current.get(id)!.getBoundingClientRect();
      const down = e.key === 'ArrowDown';
      let best: { j: number; score: number } | null = null;
      order.forEach((other, j) => {
        const r = refs.current.get(other)?.getBoundingClientRect();
        if (!r) return;
        const dy = down ? r.top - here.top : here.top - r.top;
        if (dy <= 4) return;
        const score = dy * 4 + Math.abs(r.left - here.left);
        if (!best || score < best.score) best = { j, score };
      });
      next = best ? (best as { j: number }).j : null;
    }
    if (next === null) return;
    e.preventDefault();
    next = Math.max(0, Math.min(order.length - 1, next));
    const target = order[next]!;
    setFocusId(target);
    refs.current.get(target)?.focus();
  };

  return (
    <Screen title="Progress" back={{ href: '#/', label: 'Home' }} wide>
      <section aria-labelledby="stats-h" className={styles.statsCard}>
        <h2 id="stats-h" className="visually-hidden">
          Your stats
        </h2>
        <div className={styles.modes} data-testid="progress-stats">
          {MODES.map((m) => (
            <ModeStats key={m} save={save} mode={m} />
          ))}
          <section
            aria-labelledby="stats-both"
            className={styles.mode}
            data-testid="progress-stats-both"
          >
            <h3 id="stats-both" className={styles.modeName}>
              Both modes
            </h3>
            <dl className={styles.stats}>
              <Stat label="Accuracy" value={accuracy === null ? '—' : `${accuracy}%`} />
              <Stat label="Play time" value={formatPlayTime(save.stats.playTimeMs)} />
            </dl>
          </section>
        </div>
        <h3 id="tiers-h" className={styles.tiersTitle}>
          Classic levels by tier
        </h3>
        <ul className={styles.tiers} aria-labelledby="tiers-h">
          {TIERS.map((t) => {
            const total = t.last - t.first + 1;
            let done = 0;
            for (let l = t.first; l <= t.last; l++) if (save.levels[l]?.completed) done++;
            return (
              <li key={t.id}>
                <span className={styles.tierName}>{t.name}</span>
                <span className={styles.tierBar} aria-hidden="true">
                  <span style={{ width: `${(done / total) * 100}%` }} />
                </span>
                <span className={styles.tierCount}>
                  {done} / {total}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {BADGE_GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={`bg-${g.id}`} className={styles.group}>
          <h2 id={`bg-${g.id}`} className={styles.groupTitle}>
            {g.name}
          </h2>
          <ul className={styles.grid}>
            {BADGES.filter((b) => b.group === g.id).map((b) => (
              <li key={b.id}>
                <BadgeTile
                  badge={b}
                  isNew={fresh.has(b.id)}
                  tabIndex={b.id === focusId ? 0 : -1}
                  buttonRef={(el) => {
                    if (el) refs.current.set(b.id, el);
                    else refs.current.delete(b.id);
                  }}
                  onKeyDown={(e) => move(e, b.id)}
                  onFocus={() => setFocusId(b.id)}
                  onOpen={() => setOpen(b.id)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className={styles.hint}>
        Use the arrow keys to move between badges. Press Enter for details.
      </p>
      {open && <BadgeDetail id={open} onClose={() => setOpen(null)} />}
    </Screen>
  );
}

/** One mode's levels completed, stars and total score (PX6). */
function ModeStats({ save, mode }: { save: SaveData; mode: Mode }) {
  const name = mode === 'perspective' ? 'Perspective' : 'Classic';
  return (
    <section
      aria-labelledby={`stats-${mode}`}
      className={styles.mode}
      data-testid={`progress-stats-${mode}`}
    >
      <h3 id={`stats-${mode}`} className={styles.modeName}>
        {name}
      </h3>
      <dl className={styles.stats}>
        <Stat label="Total score" value={totalScore(save, mode).toLocaleString('en-GB')} />
        <Stat label="Levels" value={`${completedCount(save, mode)} / 200`} />
        <Stat label="Stars" value={`${totalStars(save, mode)} / 600`} />
      </dl>
      {!isModeUnlocked(save, mode) && (
        <p className={styles.modeLocked}>{PERSPECTIVE_LOCKED_TEXT}</p>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.stat}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function BadgeTile({
  badge,
  isNew,
  tabIndex,
  buttonRef,
  onKeyDown,
  onFocus,
  onOpen,
}: {
  badge: BadgeDef;
  isNew: boolean;
  tabIndex: number;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onFocus: () => void;
  onOpen: () => void;
}) {
  const save = useSave();
  const earned = save.badges[badge.id];
  const p = badge.progress(save);
  const pct = Math.min(100, Math.round((p.current / p.target) * 100));
  return (
    <button
      ref={buttonRef}
      type="button"
      className={[styles.tile, earned ? styles.earned : styles.lockedTile].join(' ')}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onClick={onOpen}
      data-badge={badge.id}
      data-state={earned ? 'earned' : 'locked'}
    >
      {isNew && (
        <span className={styles.new} aria-hidden="true">
          New
        </span>
      )}
      <BadgeArt id={badge.id} locked={!earned} className={styles.art} />
      <span className={styles.name}>{badge.name}</span>
      <span className={styles.material}>
        {MATERIAL_NAMES[badge.material]}
        <span className="visually-hidden"> badge{earned ? '' : ', locked'}.</span>
      </span>
      <span className={styles.criteria}>{badge.criteria}</span>
      {/* Read after the criteria sentence, so it is "…first level. New. Earned 6 December". */}
      {isNew && <span className="visually-hidden">New.</span>}
      {earned ? (
        <span className={styles.date}>Earned {formatEarnedDate(earned.earnedAt)}</span>
      ) : badge.showProgress ? (
        <span className={styles.progress}>
          <span className={styles.bar} aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className={styles.count}>{progressText(p)}</span>
        </span>
      ) : (
        <span className={styles.date}>Not yet earned</span>
      )}
    </button>
  );
}
