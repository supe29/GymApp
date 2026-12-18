// Phase 18 (spec.md FR-11.1, NFR-9, UX-14): the one persistent avatar world.
// MainTabs passes `renderAvatarWorldLayout` as the tab navigator's `layout`, so
// this renders once for the navigator's whole life, behind every tab screen,
// and is never remounted by a tab change. It reads the tab navigator's state
// (with nested stack states) to pick the zone and whether to render.

import {
  ThemeProvider,
  useTheme,
  type ParamListBase,
  type RouteProp,
} from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AvatarWorld, type ZoneId } from 'three-model';

import ThreeErrorBoundary from '../../components/ThreeErrorBoundary';
import { useMotion } from '../../components/fx/motion';
import { colors } from '../../theme/theme';
import { useAvatarWorldPauseRequested } from './pauseStore';
import {
  AVATAR_TABS,
  focusedRoute,
  resolveWorldState,
  worldStripHeight,
  type NavStateLike,
  type WorldDisplayMode,
} from './tabWorldConfig';

/** True while the app is in the foreground (web: while the page is visible). */
function useAppActive(): boolean {
  const [active, setActive] = useState(
    () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return active;
}

export function AvatarWorldLayer({
  state,
  children,
}: {
  state: NavStateLike;
  children: ReactNode;
}) {
  const { tab, screen } = focusedRoute(state);
  const appActive = useAppActive();
  const pauseRequested = useAvatarWorldPauseRequested();
  const { reduced } = useMotion();
  const lastZone = useRef<ZoneId>('workout');
  const lastMode = useRef<WorldDisplayMode>('full');

  const world = resolveWorldState({
    tab,
    screen,
    appActive,
    pauseRequested,
    lastZone: lastZone.current,
  });
  lastZone.current = world.zone;
  // On tabs with no zone the world is hidden; keep its size so the canvas isn't resized for nothing.
  const mode = world.mode ?? lastMode.current;
  lastMode.current = mode;

  return (
    <View style={styles.root}>
      <View
        testID="avatar-world-layer"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[
          styles.world,
          mode === 'header' ? { height: worldStripHeight() } : styles.fill,
          world.render === 'hidden' && styles.hidden,
        ]}
      >
        <ThreeErrorBoundary label="AvatarWorld" fallback={() => null}>
          <AvatarWorld
            zone={world.zone}
            renderMode={world.render}
            reducedMotion={reduced}
            backgroundColor={colors.bg}
            accentColor={colors.accent}
            testID="avatar-world"
          />
        </ThreeErrorBoundary>
        {mode === 'header' ? (
          // The strip's lower edge fades into the screen background: no hard edge.
          <LinearGradient
            testID="avatar-world-fade"
            pointerEvents="none"
            colors={[STRIP_FADE_TOP, colors.bg]}
            style={styles.fade}
          />
        ) : null}
      </View>
      {children}
    </View>
  );
}

/**
 * Wraps each tab's content (MainTabs' `screenLayout`):
 * - `full` tabs get a transparent theme background, so their stack's screens
 *   are see-through where they ask to be (web paints the theme background);
 * - `header` tabs get a top inset of 0, because their stack headers sit below
 *   the strip, not under the status bar.
 */
function AvatarScreenLayout({ tab, children }: { tab: string; children: ReactNode }) {
  const mode = AVATAR_TABS[tab]?.mode;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const seeThroughTheme = useMemo(
    () => ({ ...theme, colors: { ...theme.colors, background: 'transparent' } }),
    [theme],
  );
  const stripInsets = useMemo(() => ({ ...insets, top: 0 }), [insets]);
  if (mode === 'full') return <ThemeProvider value={seeThroughTheme}>{children}</ThemeProvider>;
  if (mode === 'header') {
    return (
      <SafeAreaInsetsContext.Provider value={stripInsets}>
        {children}
      </SafeAreaInsetsContext.Provider>
    );
  }
  return <>{children}</>;
}

/** For `Tabs.Navigator layout={…}`. */
export function renderAvatarWorldLayout({
  state,
  children,
}: {
  state: NavStateLike;
  children: ReactNode;
}): ReactElement {
  return <AvatarWorldLayer state={state}>{children}</AvatarWorldLayer>;
}

/** For `Tabs.Navigator screenLayout={…}`. */
export function renderAvatarScreenLayout({
  route,
  children,
}: {
  route: RouteProp<ParamListBase>;
  children: ReactNode;
}): ReactElement {
  return <AvatarScreenLayout tab={route.name}>{children}</AvatarScreenLayout>;
}

/** The screen background at zero opacity, so the fade doesn't pass through grey. */
const STRIP_FADE_TOP = `${colors.bg}00`;
const STRIP_FADE_HEIGHT = 64;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  world: { position: 'absolute', top: 0, left: 0, right: 0 },
  fill: { bottom: 0 },
  hidden: { opacity: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: STRIP_FADE_HEIGHT },
});
