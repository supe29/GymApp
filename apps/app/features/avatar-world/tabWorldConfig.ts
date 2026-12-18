// Phase 18 (spec.md FR-11.1, FR-11.2, NFR-9): which tab shows which zone, on
// which of its screens, and when the world renders. All in one place.
//
// Every world tab shows the world as a strip across the top of the screen,
// above the tab's own UI (the tab's header and content start below it).

import type { WorldRenderMode, ZoneId } from 'three-model';

export interface TabWorldConfig {
  zone: ZoneId;
  /** The first screen of the tab's stack, used before the stack has reported its state. */
  initialScreen?: string;
  /**
   * The screens of the tab's stack that show the strip. Omitted: all of them.
   * On any other screen the strip is gone and the world stops rendering.
   */
  screens?: readonly string[];
  /** This tab's strip height below the status bar, if not WORLD_HEADER_HEIGHT. */
  stripHeight?: number;
}

/** Default height of the strip below the status bar (FR-11.2: about 200 px). */
export const WORLD_HEADER_HEIGHT = 180;
/** A screen scrolled further than this collapses the strip (useCollapseAvatarWorldOnScroll). */
export const COLLAPSE_SCROLL_Y = 48;
/** …and scrolled back above this expands it again. The gap stops it flickering at one offset. */
export const EXPAND_SCROLL_Y = 8;

/**
 * Tab route name (navigation/MainTabs.tsx) → zone and where the strip shows.
 * Tabs not listed (Campaign, Profile) have no zone: the world is hidden there.
 */
export const AVATAR_TABS: Readonly<Record<string, TabWorldConfig>> = {
  // Only on the home screen: a workout Session (or History, Muscle Explorer) gets the full screen.
  Dashboard: { zone: 'workout', initialScreen: 'DashboardHome', screens: ['DashboardHome'] },
  Plan: { zone: 'planning' },
  Nutrition: { zone: 'nutrition', initialScreen: 'Diary' },
  Progress: { zone: 'progress', initialScreen: 'BodyProgress' },
};

/**
 * Screens with a 3D view of their own (NFR-9). While one is focused, the world
 * only finishes a camera move and then stops drawing. Plan's on-demand
 * exercise demo pauses the world itself, with `usePauseAvatarWorld`.
 */
export const OWN_3D_SCREENS: readonly string[] = ['BodyProgress', 'MuscleExplorer'];

/** The strip's full height, including the status bar area (the top safe-area inset) it sits under. */
export function worldStripHeight(topInset: number, viewHeight = WORLD_HEADER_HEIGHT): number {
  return viewHeight + topInset;
}

/**
 * Whether a scrolled screen wants the strip collapsed, with hysteresis. A
 * screen whose content would no longer scroll once the strip is gone never
 * collapses it, or giving back the strip's space would bounce it open again.
 */
export function nextCollapsed(
  collapsed: boolean,
  scroll: { y: number; contentHeight: number; viewportHeight: number },
  stripHeight = WORLD_HEADER_HEIGHT,
): boolean {
  if (collapsed) return scroll.y > EXPAND_SCROLL_Y;
  const scrollable = scroll.contentHeight - scroll.viewportHeight;
  return scroll.y > COLLAPSE_SCROLL_Y && scrollable > COLLAPSE_SCROLL_Y + stripHeight;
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
  /** Whether the strip takes up space at the top of this screen. */
  shown: boolean;
  /** Height of the world view below the status bar: 0 when not shown or collapsed. */
  viewHeight: number;
  render: WorldRenderMode;
}

/** FR-11.1 / NFR-9: the zone to show, whether the strip is there, and whether it renders. */
export function resolveWorldState(input: {
  tab: string;
  screen: string;
  appActive: boolean;
  pauseRequested: boolean;
  /** A focused screen has scrolled its content up under the strip. */
  collapseRequested?: boolean;
  lastZone: ZoneId;
}): WorldState {
  const config = AVATAR_TABS[input.tab];
  if (!config || (config.screens && !config.screens.includes(input.screen))) {
    return { zone: config?.zone ?? input.lastZone, shown: false, viewHeight: 0, render: 'hidden' };
  }
  const collapsed = input.collapseRequested ?? false;
  const base = {
    zone: config.zone,
    shown: true,
    viewHeight: collapsed ? 0 : (config.stripHeight ?? WORLD_HEADER_HEIGHT),
  };
  // Collapsed, the world is out of sight: draw nothing until it opens again.
  if (!input.appActive || collapsed) return { ...base, render: 'hidden' };
  if (OWN_3D_SCREENS.includes(input.screen) || input.pauseRequested)
    return { ...base, render: 'paused' };
  return { ...base, render: 'live' };
}
