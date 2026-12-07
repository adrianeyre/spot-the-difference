import { useMemo } from 'react';
import { saveStore, useSave } from '../state/save';
import { normaliseConfig, toStored, usableConfig, type AvatarConfig } from './config';

/** The player's saved avatar, ready to show (locked options swapped out), or null before hero selection. */
export function useAvatarConfig(): AvatarConfig | null {
  const save = useSave();
  return useMemo(
    () => (save.avatar ? usableConfig(normaliseConfig(save.avatar), save) : null),
    [save],
  );
}

export function saveAvatar(config: AvatarConfig): void {
  saveStore.update((d) => ({ ...d, avatar: toStored(config) }));
}
