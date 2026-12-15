import { useSyncExternalStore } from 'react';
import type { Mode } from '../generator/types';
import type { SaveData } from '../persistence/schema';
import { isModeUnlocked } from '../progress/progression';

/**
 * The mode the player is looking at on Home, the journey map and the level list (PRD 0002
 * PX1–PX3). One choice is shared by all three screens for the rest of the visit, so switching on
 * Home also switches the map. Until the player switches, it is the last-played mode, and after a
 * completion it is the mode just played (JM11). A locked Perspective mode always reads as Classic.
 */
let chosen: Mode | null = null;
const listeners = new Set<() => void>();

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Selects a mode on every mode switch; `null` goes back to following the last-played mode. */
export function chooseMode(mode: Mode | null): void {
  if (chosen === mode) return;
  chosen = mode;
  for (const l of listeners) l();
}

/** The mode a save's screens show: the player's choice, else the last-played mode (if open). */
export function shownMode(save: SaveData, choice: Mode | null = chosen): Mode {
  const mode = choice ?? save.lastMode;
  return isModeUnlocked(save, mode) ? mode : 'classic';
}

/** The shown mode, and a setter, for a screen with a mode switch. */
export function useShownMode(save: SaveData): [Mode, (mode: Mode) => void] {
  const choice = useSyncExternalStore(
    subscribe,
    () => chosen,
    () => null,
  );
  return [shownMode(save, choice), chooseMode];
}
