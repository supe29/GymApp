// Phase 18 (DR-9, FR-11.4, FR-11.5): the avatar's device-local state — the
// Fat baseline and the weight-change visuals setting — in AsyncStorage, keyed
// by user id. No database table. Cleared when the account is deleted (PR-4).
// Also a tiny change signal, so the avatar recomputes after the user logs
// food, weight or a session, or changes the setting.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AvatarBaseline } from 'core';

export interface AvatarSettings {
  /** null until the world is first shown (FR-11.4 baseline). */
  baseline: AvatarBaseline | null;
  /** FR-11.5: on by default. */
  weightVisualsEnabled: boolean;
}

const baselineKey = (userId: string) => `avatar-world:${userId}:baseline`;
const visualsKey = (userId: string) => `avatar-world:${userId}:weight-visuals`;

function parseBaseline(raw: string | null): AvatarBaseline | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<AvatarBaseline>;
    if (typeof value.weightKg === 'number' && typeof value.date === 'string') {
      return { weightKg: value.weightKg, date: value.date };
    }
  } catch {
    // A corrupt value counts as no baseline: a fresh one is made.
  }
  return null;
}

export async function loadAvatarSettings(userId: string): Promise<AvatarSettings> {
  const [baseline, visuals] = await Promise.all([
    AsyncStorage.getItem(baselineKey(userId)),
    AsyncStorage.getItem(visualsKey(userId)),
  ]);
  return { baseline: parseBaseline(baseline), weightVisualsEnabled: visuals !== 'off' };
}

export async function saveAvatarBaseline(userId: string, baseline: AvatarBaseline): Promise<void> {
  await AsyncStorage.setItem(baselineKey(userId), JSON.stringify(baseline));
}

export async function saveWeightVisualsEnabled(userId: string, enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(visualsKey(userId), enabled ? 'on' : 'off');
}

/** DR-9 / PR-4: removes everything the avatar stored on this device for the user. */
export async function clearAvatarSettings(userId: string): Promise<void> {
  await AsyncStorage.multiRemove([baselineKey(userId), visualsKey(userId)]);
}

const listeners = new Set<() => void>();

/** Call after logging or deleting food, weight or a session, or changing the setting. */
export function notifyAvatarDataChanged(): void {
  for (const listener of listeners) listener();
}

export function subscribeAvatarDataChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
