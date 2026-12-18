import {
  AVATAR_TABS,
  COLLAPSE_SCROLL_Y,
  EXPAND_SCROLL_Y,
  focusedRoute,
  nextCollapsed,
  resolveWorldState,
  WORLD_HEADER_HEIGHT,
  worldStripHeight,
} from './tabWorldConfig';

const base = { appActive: true, pauseRequested: false, lastZone: 'workout' as const };

describe('AVATAR_TABS (FR-11.1, FR-11.2)', () => {
  it('maps the four tabs to zones, Dashboard only on its home screen', () => {
    expect(AVATAR_TABS.Dashboard).toMatchObject({ zone: 'workout', screens: ['DashboardHome'] });
    expect(AVATAR_TABS.Plan).toEqual({ zone: 'planning' });
    expect(AVATAR_TABS.Nutrition).toMatchObject({ zone: 'nutrition' });
    expect(AVATAR_TABS.Progress).toMatchObject({ zone: 'progress' });
    expect(AVATAR_TABS.Campaign).toBeUndefined();
    expect(AVATAR_TABS.Profile).toBeUndefined();
  });
});

describe('focusedRoute', () => {
  it('uses the tab stack’s first screen before the stack has state', () => {
    expect(focusedRoute({ index: 0, routes: [{ name: 'Dashboard' }] })).toEqual({
      tab: 'Dashboard',
      screen: 'DashboardHome',
    });
    expect(focusedRoute({ index: 0, routes: [{ name: 'Plan' }] })).toEqual({
      tab: 'Plan',
      screen: 'Plan',
    });
  });

  it('follows nested stack state to the focused screen', () => {
    const state = {
      index: 1,
      routes: [
        { name: 'Dashboard' },
        {
          name: 'Progress',
          state: { index: 1, routes: [{ name: 'BodyProgress' }, { name: 'WeightTrend' }] },
        },
      ],
    };
    expect(focusedRoute(state)).toEqual({ tab: 'Progress', screen: 'WeightTrend' });
  });

  it('takes the last route of a partial stack state without an index', () => {
    const state = {
      index: 0,
      routes: [
        { name: 'Dashboard', state: { routes: [{ name: 'DashboardHome' }, { name: 'Session' }] } },
      ],
    };
    expect(focusedRoute(state).screen).toBe('Session');
  });

  it('uses the `screen` param of a tab navigated into before its stack exists', () => {
    const state = { index: 0, routes: [{ name: 'Dashboard', params: { screen: 'Session' } }] };
    expect(focusedRoute(state).screen).toBe('Session');
  });
});

describe('resolveWorldState (NFR-9)', () => {
  it('shows the strip, live, on the Dashboard home', () => {
    expect(resolveWorldState({ ...base, tab: 'Dashboard', screen: 'DashboardHome' })).toEqual({
      zone: 'workout',
      shown: true,
      viewHeight: WORLD_HEADER_HEIGHT,
      render: 'live',
    });
  });

  it('removes the strip and stops rendering on every other Dashboard screen (Session, …)', () => {
    for (const screen of ['Session', 'FreeformSession', 'History', 'MuscleExplorer']) {
      expect(resolveWorldState({ ...base, tab: 'Dashboard', screen })).toEqual({
        zone: 'workout',
        shown: false,
        viewHeight: 0,
        render: 'hidden',
      });
    }
  });

  it('shows the strip, live, on every screen of Plan and Nutrition', () => {
    expect(resolveWorldState({ ...base, tab: 'Plan', screen: 'Plan' })).toEqual({
      zone: 'planning',
      shown: true,
      viewHeight: WORLD_HEADER_HEIGHT,
      render: 'live',
    });
    expect(
      resolveWorldState({ ...base, tab: 'Nutrition', screen: 'NutritionTargets' }).render,
    ).toBe('live');
  });

  it('pauses on Body progress (its own 3D body) but not on Weight trend', () => {
    expect(resolveWorldState({ ...base, tab: 'Progress', screen: 'BodyProgress' })).toEqual({
      zone: 'progress',
      shown: true,
      viewHeight: WORLD_HEADER_HEIGHT,
      render: 'paused',
    });
    expect(resolveWorldState({ ...base, tab: 'Progress', screen: 'WeightTrend' }).render).toBe(
      'live',
    );
  });

  it('pauses when a screen asks (Plan’s exercise demo)', () => {
    expect(
      resolveWorldState({ ...base, pauseRequested: true, tab: 'Plan', screen: 'Plan' }).render,
    ).toBe('paused');
  });

  it('removes the strip on Campaign and Profile, keeping the last zone', () => {
    for (const tab of ['Campaign', 'Profile']) {
      expect(resolveWorldState({ ...base, lastZone: 'nutrition', tab, screen: tab })).toEqual({
        zone: 'nutrition',
        shown: false,
        viewHeight: 0,
        render: 'hidden',
      });
    }
  });

  it('stops rendering in the background but keeps the strip’s space', () => {
    expect(resolveWorldState({ ...base, appActive: false, tab: 'Plan', screen: 'Plan' })).toEqual({
      zone: 'planning',
      shown: true,
      viewHeight: WORLD_HEADER_HEIGHT,
      render: 'hidden',
    });
  });
});

describe('worldStripHeight', () => {
  it('is the strip plus the status bar area', () => {
    expect(WORLD_HEADER_HEIGHT).toBe(180);
    expect(worldStripHeight(0)).toBe(WORLD_HEADER_HEIGHT);
    expect(worldStripHeight(47)).toBe(WORLD_HEADER_HEIGHT + 47);
    expect(worldStripHeight(47, 120)).toBe(167);
  });
});

describe('collapse on scroll', () => {
  const long = { contentHeight: 2000, viewportHeight: 600 };

  it('collapses past COLLAPSE_SCROLL_Y and opens again only above EXPAND_SCROLL_Y', () => {
    expect(nextCollapsed(false, { ...long, y: COLLAPSE_SCROLL_Y })).toBe(false);
    expect(nextCollapsed(false, { ...long, y: COLLAPSE_SCROLL_Y + 1 })).toBe(true);
    // In between, it keeps whatever it was: no flicker at one offset.
    expect(nextCollapsed(true, { ...long, y: 20 })).toBe(true);
    expect(nextCollapsed(false, { ...long, y: 20 })).toBe(false);
    expect(nextCollapsed(true, { ...long, y: EXPAND_SCROLL_Y })).toBe(false);
  });

  it('never collapses a screen that would stop scrolling once the strip is gone', () => {
    const short = {
      contentHeight: 600 + COLLAPSE_SCROLL_Y + WORLD_HEADER_HEIGHT,
      viewportHeight: 600,
    };
    expect(nextCollapsed(false, { ...short, y: COLLAPSE_SCROLL_Y + 10 })).toBe(false);
  });

  it('hides the view and stops rendering while collapsed, keeping the zone', () => {
    expect(
      resolveWorldState({ ...base, collapseRequested: true, tab: 'Nutrition', screen: 'Diary' }),
    ).toEqual({ zone: 'nutrition', shown: true, viewHeight: 0, render: 'hidden' });
  });
});
