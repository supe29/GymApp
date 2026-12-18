// Phase 18 (NFR-9): lets a screen that opens its own 3D view on demand (Plan's
// exercise demo) pause the avatar world while that view is showing and the
// screen is focused. A tiny external store, so no new dependency.

import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useState, useSyncExternalStore } from 'react';

const requests = new Set<symbol>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Focus of the surrounding screen; `true` when rendered outside a navigator (e.g. in tests). */
function useScreenFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true);
  useEffect(() => {
    if (!navigation) return;
    setFocused(navigation.isFocused());
    const offFocus = navigation.addListener('focus', () => setFocused(true));
    const offBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  return focused;
}

/** Pauses the avatar world while `active` is true and this screen is focused. */
export function usePauseAvatarWorld(active = true): void {
  const on = useScreenFocused() && active;
  useEffect(() => {
    if (!on) return;
    const token = Symbol('avatar-world-pause');
    requests.add(token);
    emit();
    return () => {
      requests.delete(token);
      emit();
    };
  }, [on]);
}

/** Whether any screen currently asks the world to pause. */
export function useAvatarWorldPauseRequested(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => requests.size > 0,
    () => false,
  );
}
