import { useSyncExternalStore } from 'react';
import { SaveStore } from '../persistence/storage';
import type { SaveData } from '../persistence/schema';
import { setMuted } from '../audio/sfx';
import { evaluateBadges } from '../badges/badges';

/** The app's one save store (P3). */
export const saveStore = new SaveStore();

// Backfill any badge whose criteria are already met (BG7).
saveStore.update((d) => evaluateBadges(d).save);

setMuted(saveStore.getSnapshot().settings.muted);
saveStore.subscribe(() => setMuted(saveStore.getSnapshot().settings.muted));

export function useSave(): SaveData {
  return useSyncExternalStore(saveStore.subscribe, saveStore.getSnapshot, saveStore.getSnapshot);
}

/** Re-renders when the storage notice state changes. */
export function useStorageNotice(): { pending: boolean; dismiss: () => void } {
  const pending = useSyncExternalStore(
    saveStore.subscribe,
    () => saveStore.noticePending,
    () => false,
  );
  return { pending, dismiss: () => saveStore.dismissNotice() };
}
