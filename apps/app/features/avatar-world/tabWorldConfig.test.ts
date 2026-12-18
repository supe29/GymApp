import {
  AVATAR_TABS,
  avatarSceneOptions,
  focusedRoute,
  resolveWorldState,
  WORLD_HEADER_HEIGHT,
  worldStripHeight,
} from './tabWorldConfig';

const base = { appActive: true, pauseRequested: false, lastZone: 'workout' as const };

describe('AVATAR_TABS (FR-11.1, FR-11.2)', () => {
  it('maps the four tabs to zones, Dashboard full and the others header', () => {
    expect(AVATAR_TABS.Dashboard).toMatchObject({ zone: 'workout', mode: 'full' });
    expect(AVATAR_TABS.Plan).toMatchObject({ zone: 'planning', mode: 'header' });
    expect(AVATAR_TABS.Nutrition).toMatchObject({ zone: 'nutrition', mode: 'header' });
    expect(AVATAR_TABS.Progress).toMatchObject({ zone: 'progress', mode: 'header' });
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
  it('renders live on the Dashboard home, full screen', () => {
    expect(resolveWorldState({ ...base, tab: 'Dashboard', screen: 'DashboardHome' })).toEqual({
      zone: 'workout',
      mode: 'full',
      render: 'live',
    });
  });

  it('hides the world behind opaque Dashboard screens (Session, History, Muscle Explorer)', () => {
    for (const screen of ['Session', 'FreeformSession', 'History', 'MuscleExplorer']) {
      expect(resolveWorldState({ ...base, tab: 'Dashboard', screen }).render).toBe('hidden');
    }
  });

  it('renders live in the header strip on Plan and Nutrition', () => {
    expect(resolveWorldState({ ...base, tab: 'Plan', screen: 'Plan' })).toEqual({
      zone: 'planning',
      mode: 'header',
      render: 'live',
    });
    expect(
      resolveWorldState({ ...base, tab: 'Nutrition', screen: 'NutritionTargets' }).render,
    ).toBe('live');
  });

  it('pauses on Body progress (its own 3D body) but not on Weight trend', () => {
    expect(resolveWorldState({ ...base, tab: 'Progress', screen: 'BodyProgress' })).toEqual({
      zone: 'progress',
      mode: 'header',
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

  it('hides on Campaign and Profile, keeping the last zone', () => {
    for (const tab of ['Campaign', 'Profile']) {
      expect(resolveWorldState({ ...base, lastZone: 'nutrition', tab, screen: tab })).toEqual({
        zone: 'nutrition',
        mode: null,
        render: 'hidden',
      });
    }
  });

  it('hides while the app is in the background', () => {
    expect(
      resolveWorldState({ ...base, appActive: false, tab: 'Plan', screen: 'Plan' }).render,
    ).toBe('hidden');
  });
});

describe('avatarSceneOptions', () => {
  it('makes a full tab’s scene transparent', () => {
    expect(avatarSceneOptions('Dashboard')).toEqual({
      sceneStyle: { backgroundColor: 'transparent' },
    });
  });

  it('pushes a header tab’s scene below the strip and drops the status bar gap from its header', () => {
    expect(avatarSceneOptions('Plan')).toEqual({
      sceneStyle: { backgroundColor: 'transparent', paddingTop: worldStripHeight() },
      headerStatusBarHeight: 0,
    });
    expect(worldStripHeight()).toBeGreaterThanOrEqual(WORLD_HEADER_HEIGHT);
  });

  it('leaves tabs without a zone unchanged', () => {
    expect(avatarSceneOptions('Campaign')).toEqual({});
    expect(avatarSceneOptions('Profile')).toEqual({});
  });
});
