// Phase 18 (spec.md FR-11.1, FR-11.2, NFR-9): which tab shows which zone, how
// each tab shows the world, and when the world renders. All in one place, so
// switching a tab between `full` and `header` is a one-word change here.

import type { ViewStyle } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import type { WorldRenderMode, ZoneId } from 'three-model';

/**
 * - `full`: the tab's screen is transparent and the world fills the area behind it.
 * - `header`: the world is a strip across the top, and the tab's UI starts below it.
 */
export type WorldDisplayMode = 'full' | 'header';

export interface TabWorldConfig {
  zone: ZoneId;
  mode: WorldDisplayMode;
  /** The first screen of the tab's stack, used before the stack has reported its state. */
  initialScreen?: string;
}

/** Height of the `header` strip below the status bar (FR-11.2: about 200 px). */
export const WORLD_HEADER_HEIGHT = 200;

/**
 * Tab route name (navigation/MainTabs.tsx) → zone and display mode.
 * Tabs not listed (Campaign, Profile) have no zone: the world is hidden there.
 */
export const AVATAR_TABS: Readonly<Record<string, TabWorldConfig>> = {
  Dashboard: { zone: 'workout', mode: 'full', initialScreen: 'DashboardHome' },
  Plan: { zone: 'planning', mode: 'header' },
  Nutrition: { zone: 'nutrition', mode: 'header', initialScreen: 'Diary' },
  Progress: { zone: 'progress', mode: 'header', initialScreen: 'BodyProgress' },
};

/**
 * In a `full` tab, the screens whose background is transparent. Every other
 * screen in that tab covers the world, so the world is hidden there.
 */
export const SEE_THROUGH_SCREENS: readonly string[] = ['DashboardHome'];

/**
 * Screens with a 3D view of their own (NFR-9). While one is focused, the world
 * only finishes a camera move and then stops drawing. Plan's on-demand
 * exercise demo pauses the world itself, with `usePauseAvatarWorld`.
 */
export const OWN_3D_SCREENS: readonly string[] = [
  'BodyProgress',
  'MuscleExplorer',
  'Session',
  'FreeformSession',
];

/** Screen options for a see-through screen in a `full` tab's stack. */
export const SEE_THROUGH_SCREEN_OPTIONS = {
  contentStyle: { backgroundColor: 'transparent' },
} as const;

/** The `header` strip's full height, including the status bar area it sits under. */
export function worldStripHeight(): number {
  return WORLD_HEADER_HEIGHT + (initialWindowMetrics?.insets.top ?? 0);
}

/** Tab screen options for MainTabs' `screenOptions`, per tab route. */
export function avatarSceneOptions(tabRouteName: string): {
  sceneStyle?: ViewStyle;
  headerStatusBarHeight?: number;
} {
  const config = AVATAR_TABS[tabRouteName];
  if (!config) return {};
  if (config.mode === 'full') return { sceneStyle: { backgroundColor: 'transparent' } };
  // The tab's own header now sits below the strip, not under the status bar.
  return {
    sceneStyle: { backgroundColor: 'transparent', paddingTop: worldStripHeight() },
    headerStatusBarHeight: 0,
  };
}

/** The bits of navigation state this module reads (tab state with nested stack states). */
export interface NavStateLike {
  index?: number;
  routes: readonly { name: string; params?: object; state?: NavStateLike }[];
}

/** The focused tab and the focused screen inside it (the deepest focused route). */
export function focusedRoute(state: NavStateLike): { tab: string; screen: string } {
  const tabRoute = state.routes[state.index ?? 0];
  const params = tabRoute.params as { screen?: unknown } | undefined;
  let screen =
    typeof params?.screen === 'string'
      ? params.screen
      : (AVATAR_TABS[tabRoute.name]?.initialScreen ?? tabRoute.name);
  let nested = tabRoute.state;
  while (nested && nested.routes.length > 0) {
    const route = nested.routes[nested.index ?? nested.routes.length - 1];
    screen = route.name;
    nested = route.state;
  }
  return { tab: tabRoute.name, screen };
}

export interface WorldState {
  zone: ZoneId;
  /** `null` on tabs with no zone. */
  mode: WorldDisplayMode | null;
  render: WorldRenderMode;
}

/** FR-11.1 / NFR-9: the zone to show and whether the world renders. */
export function resolveWorldState(input: {
  tab: string;
  screen: string;
  appActive: boolean;
  pauseRequested: boolean;
  lastZone: ZoneId;
}): WorldState {
  const config = AVATAR_TABS[input.tab];
  if (!config) return { zone: input.lastZone, mode: null, render: 'hidden' };
  const base = { zone: config.zone, mode: config.mode };
  if (!input.appActive) return { ...base, render: 'hidden' };
  if (config.mode === 'full' && !SEE_THROUGH_SCREENS.includes(input.screen))
    return { ...base, render: 'hidden' };
  if (OWN_3D_SCREENS.includes(input.screen) || input.pauseRequested)
    return { ...base, render: 'paused' };
  return { ...base, render: 'live' };
}
