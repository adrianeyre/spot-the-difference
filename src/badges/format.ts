import type { SaveData } from '../persistence/schema';
import { MATERIAL_NAMES, type BadgeDef, type BadgeProgress } from './badges';

export function formatEarnedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** "2 h 5 min", "12 min", "under a minute". */
export function formatPlayTime(ms: number): string {
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return ms > 0 ? 'under a minute' : '0 min';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export function progressText(p: BadgeProgress): string {
  const n = (x: number) => x.toLocaleString('en-GB');
  return `${n(p.current)} / ${n(p.target)} ${p.unit}`;
}

/** Accessible name: badge name, earned/locked state and progress (PG5). */
export function badgeLabel(badge: BadgeDef, save: SaveData, isNew = false): string {
  const earned = save.badges[badge.id];
  const material = MATERIAL_NAMES[badge.material];
  if (earned) {
    return `${badge.name}, ${material} badge. Earned ${formatEarnedDate(earned.earnedAt)}.${isNew || !earned.seen ? ' New.' : ''} ${badge.criteria}`;
  }
  const p = badge.progress(save);
  const progress = badge.showProgress
    ? ` Progress: ${p.current.toLocaleString('en-GB')} of ${p.target.toLocaleString('en-GB')} ${p.unit}.`
    : '';
  return `${badge.name}, ${material} badge. Locked.${progress} ${badge.criteria}`;
}
