// Phase 18 (FR-11.4): the avatar's computed Fat / Muscular for the signed-in
// user, recomputed when the app comes back to the foreground and whenever a
// screen reports new food, weight or session data (notifyAvatarDataChanged).
// MainTabs provides it around the tab navigator; AvatarWorldLayer reads it.

import type { GymSupabaseClient } from 'api-client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { BodyShape } from 'core';

import { subscribeAvatarDataChanged } from './avatarSettings';
import { loadBodyShape } from './bodyShapeData';
import { devIncludeTodayFood } from './DevShapePanel';

const BodyShapeContext = createContext<BodyShape | null>(null);

export function AvatarBodyShapeProvider({
  client,
  userId,
  children,
}: {
  client: GymSupabaseClient;
  userId: string;
  children: ReactNode;
}) {
  const [shape, setShape] = useState<BodyShape | null>(null);

  useEffect(() => {
    let cancelled = false;
    let run = 0;
    const reload = () => {
      const mine = ++run;
      // A failure keeps the last shape: the avatar is decorative and must never break a tab.
      loadBodyShape(client, userId, new Date(), { includeToday: devIncludeTodayFood() })
        .then((next) => {
          if (!cancelled && mine === run && next) setShape(next);
        })
        .catch(() => undefined);
    };
    reload();
    const offData = subscribeAvatarDataChanged(reload);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload();
    });
    return () => {
      cancelled = true;
      offData();
      appState.remove();
    };
  }, [client, userId]);

  return <BodyShapeContext.Provider value={shape}>{children}</BodyShapeContext.Provider>;
}

/** The computed shape, or null before the first load (the avatar keeps its default shape). */
export function useAvatarBodyShape(): BodyShape | null {
  return useContext(BodyShapeContext);
}
