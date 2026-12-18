// Phase 18 (spec.md FR-11.1, NFR-9, UX-14): the one persistent avatar world.
// MainTabs passes `renderAvatarWorldLayout` as the tab navigator's `layout`, so
// this renders once for the navigator's whole life and is never remounted by a
// tab change. It reads the tab navigator's state (with nested stack states) to
// pick the zone, whether the strip shows, and whether it renders.
//
// Layout: a column of [world strip, tab navigator]. The strip is its own
// opaque area above the tabs, so no tab screen has to be see-through (on web,
// a see-through screen also shows the other tabs' screens kept behind it).
// While the strip is shown it covers the status bar, so the navigator below it
// gets a top inset of 0 and its headers add no status-bar gap. The world view
// itself starts below the status bar, so nothing in it hides under the clock.
// A screen that scrolls its content up collapses the strip to just the status
// bar area; the height animates on the UI thread (Reanimated).

import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import {
  initialWindowMetrics,
  SafeAreaInsetsContext,
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Platform } from 'react-native';
import { AvatarWorld, type ZoneId } from 'three-model';

import ThreeErrorBoundary from '../../components/ThreeErrorBoundary';
import { useMotion } from '../../components/fx/motion';
import { colors } from '../../theme/theme';
import { useAvatarBodyShape } from './AvatarBodyShapeContext';
import DevShapePanel, { useShapeOverride } from './DevShapePanel';
import { useAvatarWorldCollapseRequested, useAvatarWorldPauseRequested } from './pauseStore';
import {
  focusedRoute,
  resolveWorldState,
  WORLD_HEADER_HEIGHT,
  worldStripHeight,
  type NavStateLike,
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

function AvatarWorldLayerInner({ state, children }: { state: NavStateLike; children: ReactNode }) {
  const { tab, screen } = focusedRoute(state);
  const appActive = useAppActive();
  const pauseRequested = useAvatarWorldPauseRequested();
  const collapseRequested = useAvatarWorldCollapseRequested();
  // FR-11.4: the computed shape (default until loaded), with the __DEV__ sliders on top.
  const computed = useAvatarBodyShape();
  const shapeOverride = useShapeOverride();
  const computedShape = useMemo(
    () => ({ Fat: computed?.fat ?? 0.5, Muscular: computed?.muscular ?? 0 }),
    [computed],
  );
  const bodyShape = useMemo(
    () => ({
      Fat: shapeOverride.Fat ?? computedShape.Fat,
      Muscular: shapeOverride.Muscular ?? computedShape.Muscular,
    }),
    [shapeOverride, computedShape],
  );
  const { reduced } = useMotion();
  const lastZone = useRef<ZoneId>('workout');
  const insets = useSafeAreaInsets();
  const belowStripInsets = useMemo(() => ({ ...insets, top: 0 }), [insets]);

  const world = resolveWorldState({
    tab,
    screen,
    appActive,
    pauseRequested,
    collapseRequested,
    lastZone: lastZone.current,
  });
  lastZone.current = world.zone;
  // The canvas keeps its last open height while the strip collapses, so it never resizes.
  const lastViewHeight = useRef(world.viewHeight || WORLD_HEADER_HEIGHT);
  if (world.viewHeight > 0) lastViewHeight.current = world.viewHeight;
  const canvasHeight = lastViewHeight.current;
  const stripHeight = world.shown ? worldStripHeight(insets.top, world.viewHeight) : 0;
  // Collapsing and opening animate; arriving on or leaving a strip screen is a cut.
  const wasShown = useRef(world.shown);
  const animate = !reduced && wasShown.current && world.shown;
  wasShown.current = world.shown;
  const stripStyle = useAnimatedStyle(
    () => ({
      height: animate ? withTiming(stripHeight, { duration: COLLAPSE_MS }) : stripHeight,
    }),
    [stripHeight, animate],
  );

  return (
    <View style={styles.root}>
      <Animated.View
        testID="avatar-world-layer"
        // Only the __DEV__ chip inside takes touches; the world itself never does (UX-14).
        pointerEvents={__DEV__ ? 'box-none' : 'none'}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[styles.strip, stripStyle]}
      >
        <View
          testID="avatar-world-view"
          pointerEvents="none"
          style={{ marginTop: insets.top, height: canvasHeight }}
        >
          <ThreeErrorBoundary label="AvatarWorld" fallback={() => null}>
            <AvatarWorld
              zone={world.zone}
              renderMode={world.render}
              reducedMotion={reduced}
              backgroundColor={colors.bg}
              accentColor={colors.accent}
              bodyShape={bodyShape}
              testID="avatar-world"
            />
          </ThreeErrorBoundary>
          {/* The view's top edge fades out under the status bar area… */}
          <LinearGradient
            pointerEvents="none"
            colors={[colors.bg, STRIP_FADE_TOP]}
            style={styles.topFade}
          />
        </View>
        {/* …and the strip's lower edge into the screen background: no hard edge. */}
        <LinearGradient
          testID="avatar-world-fade"
          pointerEvents="none"
          colors={[STRIP_FADE_TOP, colors.bg]}
          style={styles.fade}
        />
        {/*
          Development builds only. Drawn inside the strip, after the canvas and
          the fades, so it sits on top of the world wherever the strip shows.
          As an absolute sibling of the strip it did not show on a device.
        */}
        {__DEV__ && world.viewHeight > 0 ? (
          <View
            style={[styles.devPanel, { top: insets.top + 6 }]}
            pointerEvents="box-none"
            collapsable={false}
          >
            <DevShapePanel computed={computedShape} />
          </View>
        ) : null}
      </Animated.View>
      <SafeAreaInsetsContext.Provider value={world.shown ? belowStripInsets : insets}>
        <View style={styles.tabs}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

/**
 * Like the tab navigator's own SafeAreaProviderCompat: real insets on native,
 * none on web (and in tests, where native metrics are missing).
 */
const INITIAL_METRICS =
  Platform.OS === 'web' || !initialWindowMetrics
    ? {
        frame: { x: 0, y: 0, width: 0, height: 0 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }
    : initialWindowMetrics;

/**
 * The app has no SafeAreaProvider above the tab navigator (the navigator makes
 * its own, inside this layout), so the layer brings one: it needs the insets
 * itself, and the navigator then uses the insets this layer hands down.
 */
export function AvatarWorldLayer(props: { state: NavStateLike; children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={INITIAL_METRICS} style={styles.root}>
      <AvatarWorldLayerInner {...props} />
    </SafeAreaProvider>
  );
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

/** The screen background at zero opacity, so the fade doesn't pass through grey. */
const STRIP_FADE_TOP = `${colors.bg}00`;
const STRIP_FADE_HEIGHT = 36;
const TOP_FADE_HEIGHT = 16;
/** How long the strip takes to collapse or open. */
const COLLAPSE_MS = 220;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  strip: { overflow: 'hidden', backgroundColor: colors.bg },
  tabs: { flex: 1 },
  // Sized to its content, so its touches land inside it (Android ignores touches outside a parent).
  devPanel: { position: 'absolute', right: 8, zIndex: 10, elevation: 10 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: STRIP_FADE_HEIGHT },
  topFade: { position: 'absolute', left: 0, right: 0, top: 0, height: TOP_FADE_HEIGHT },
});
