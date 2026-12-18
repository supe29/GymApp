// Phase 18 (NFR-9, FR-11.2): lets a screen ask something of the avatar world
// while it is focused — pause it (Plan's on-demand exercise demo opens its own
// 3D view), or collapse the strip (the screen has scrolled its content up).
// Tiny external stores, so no new dependency; a request ends when the screen
// blurs or unmounts.

import { NavigationContext } from '@react-navigation/native';
import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { nextCollapsed } from './tabWorldConfig';

/** A set of open requests; the world reacts while any is open. */
function createRequestStore(name: string) {
  const requests = new Set<symbol>();
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  /** Holds a request open while `on` is true. */
  function useRequest(on: boolean): void {
    useEffect(() => {
      if (!on) return;
      const token = Symbol(name);
      requests.add(token);
      emit();
      return () => {
        requests.delete(token);
        emit();
      };
    }, [on]);
  }
  function useAnyRequest(): boolean {
    return useSyncExternalStore(
      subscribe,
      () => requests.size > 0,
      () => false,
    );
  }
  return { useRequest, useAnyRequest };
}

const pauseStore = createRequestStore('avatar-world-pause');
const collapseStore = createRequestStore('avatar-world-collapse');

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
  pauseStore.useRequest(useScreenFocused() && active);
}

/** Whether any screen currently asks the world to pause. */
export function useAvatarWorldPauseRequested(): boolean {
  return pauseStore.useAnyRequest();
}

/**
 * Collapses the world strip while this screen is focused and scrolled down,
 * and opens it again near the top. Spread the result onto the screen's
 * ScrollView. The scroll itself stays native; React state changes only when
 * the strip flips, and the strip's height animates on the UI thread.
 */
export function useCollapseAvatarWorldOnScroll(): {
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
} {
  const [collapsed, setCollapsed] = useState(false);
  const collapsedRef = useRef(false);
  const focused = useScreenFocused();
  // Coming back to this screen (e.g. from a workout Session) always starts with
  // the strip open: the scroll position may have been reset without a scroll
  // event, and a stale "collapsed" would pin the content under a missing strip.
  // If the screen is still scrolled down, its next scroll event collapses again.
  useEffect(() => {
    if (!focused) return;
    collapsedRef.current = false;
    setCollapsed(false);
  }, [focused]);
  collapseStore.useRequest(focused && collapsed);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const next = nextCollapsed(collapsedRef.current, {
      y: contentOffset.y,
      contentHeight: contentSize.height,
      viewportHeight: layoutMeasurement.height,
    });
    if (next === collapsedRef.current) return;
    collapsedRef.current = next;
    setCollapsed(next);
  }, []);
  return { onScroll, scrollEventThrottle: 16 };
}

/** Whether a focused screen has collapsed the strip. */
export function useAvatarWorldCollapseRequested(): boolean {
  return collapseStore.useAnyRequest();
}
