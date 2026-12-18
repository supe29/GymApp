import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type AppStateStatus,
} from 'react-native';

import { renderAvatarWorldLayout, useCollapseAvatarWorldOnScroll, usePauseAvatarWorld } from '.';
import { worldStripHeight } from './tabWorldConfig';

// The real world needs WebGL; this stand-in records how it is mounted and driven.
const mockMounts = { count: 0 };
const mockProps: {
  zone?: string;
  renderMode?: string;
  reducedMotion?: boolean;
  bodyShape?: { Fat: number; Muscular: number };
}[] = [];
jest.mock('three-model', () => {
  const react = jest.requireActual('react');
  return {
    AvatarWorld: (props: { zone: string; renderMode: string; reducedMotion: boolean }) => {
      react.useEffect(() => {
        mockMounts.count += 1;
      }, []);
      mockProps.push(props);
      return null;
    },
  };
});

function lastProps() {
  return mockProps[mockProps.length - 1];
}

const Tabs = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function DashboardHome({ onStart }: { onStart: () => void }) {
  return (
    <ScrollView testID="dashboard-scroll" {...useCollapseAvatarWorldOnScroll()}>
      <Pressable onPress={onStart}>
        <Text>start session</Text>
      </Pressable>
    </ScrollView>
  );
}

function scrollTo(testID: string, y: number) {
  fireEvent.scroll(screen.getByTestId(testID), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 400, height: 3000 },
      layoutMeasurement: { width: 400, height: 600 },
    },
  });
}

function DashboardStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DashboardHome">
        {({ navigation }) => <DashboardHome onStart={() => navigation.navigate('Session')} />}
      </Stack.Screen>
      <Stack.Screen name="Session">
        {({ navigation }) => (
          <Pressable onPress={() => navigation.goBack()}>
            <Text>session screen</Text>
          </Pressable>
        )}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

function PlanWithDemo() {
  const [open, setOpen] = useState(false);
  usePauseAvatarWorld(open);
  return (
    <Pressable onPress={() => setOpen((v) => !v)}>
      <Text>toggle demo</Text>
    </Pressable>
  );
}

function NutritionDiary() {
  return (
    <ScrollView testID="diary-scroll" {...useCollapseAvatarWorldOnScroll()}>
      <Text>diary</Text>
    </ScrollView>
  );
}

function scrollDiaryTo(y: number) {
  fireEvent.scroll(screen.getByTestId('diary-scroll'), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 400, height: 3000 },
      layoutMeasurement: { width: 400, height: 600 },
    },
  });
}

function ProgressStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="BodyProgress">
        {({ navigation }) => (
          <Pressable onPress={() => navigation.navigate('WeightTrend')}>
            <Text>open weight</Text>
          </Pressable>
        )}
      </Stack.Screen>
      <Stack.Screen name="WeightTrend">{() => <Text>weight screen</Text>}</Stack.Screen>
    </Stack.Navigator>
  );
}

function TestTabs() {
  return (
    <NavigationContainer>
      <Tabs.Navigator layout={renderAvatarWorldLayout}>
        <Tabs.Screen name="Dashboard" component={DashboardStack} options={{ headerShown: false }} />
        <Tabs.Screen name="Plan" component={PlanWithDemo} />
        <Tabs.Screen name="Nutrition" component={NutritionDiary} />
        <Tabs.Screen name="Progress" component={ProgressStack} options={{ headerShown: false }} />
        <Tabs.Screen name="Campaign">{() => <Text>campaign screen</Text>}</Tabs.Screen>
      </Tabs.Navigator>
    </NavigationContainer>
  );
}

function stripHeight(): number {
  const layer = screen.getByTestId('avatar-world-layer', { includeHiddenElements: true });
  return StyleSheet.flatten(layer.props.style).height as number;
}

function pressTab(name: string) {
  fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
}

beforeEach(() => {
  mockMounts.count = 0;
  mockProps.length = 0;
});

describe('AvatarWorldLayer (FR-11.1, NFR-9, UX-14)', () => {
  it('mounts the world once and keeps it across tab changes', async () => {
    render(<TestTabs />);
    expect(await screen.findByText('start session')).toBeTruthy();
    expect(lastProps()).toMatchObject({ zone: 'workout', renderMode: 'live' });

    pressTab('Plan');
    expect(lastProps()).toMatchObject({ zone: 'planning', renderMode: 'live' });
    pressTab('Progress');
    expect(lastProps().zone).toBe('progress');
    pressTab('Dashboard');
    expect(lastProps()).toMatchObject({ zone: 'workout', renderMode: 'live' });

    expect(mockMounts.count).toBe(1);
  });

  it('takes no touches and is hidden from accessibility', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    const layer = screen.getByTestId('avatar-world-layer', { includeHiddenElements: true });
    // In __DEV__ (tests) the strip lets its dev chip take touches; the world view never does.
    expect(layer.props.pointerEvents).toBe(__DEV__ ? 'box-none' : 'none');
    expect(
      screen.getByTestId('avatar-world-view', { includeHiddenElements: true }).props.pointerEvents,
    ).toBe('none');
    expect(layer.props.accessibilityElementsHidden).toBe(true);
    expect(layer.props.importantForAccessibility).toBe('no-hide-descendants');
    // The tab UI on top still gets its presses.
    fireEvent.press(screen.getByText('start session'));
    expect(await screen.findByText('session screen')).toBeTruthy();
  });

  it('fades the strip’s lower edge into the screen background', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    expect(screen.getByTestId('avatar-world-fade', { includeHiddenElements: true })).toBeTruthy();
  });

  it('shows the strip on the Dashboard home, and removes it and stops rendering in a Session', async () => {
    render(<TestTabs />);
    const start = await screen.findByText('start session');
    expect(stripHeight()).toBe(worldStripHeight(0));
    fireEvent.press(start);
    await screen.findByText('session screen');
    expect(lastProps()).toMatchObject({ zone: 'workout', renderMode: 'hidden' });
    expect(stripHeight()).toBe(0);
  });

  it('removes the strip on Campaign, keeping the last zone, and stops the render loop', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    pressTab('Plan');
    expect(stripHeight()).toBe(worldStripHeight(0));
    pressTab('Campaign');
    expect(lastProps()).toMatchObject({ zone: 'planning', renderMode: 'hidden' });
    expect(stripHeight()).toBe(0);
  });

  it('pauses on Body progress and resumes on Weight trend', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    pressTab('Progress');
    expect(lastProps()).toMatchObject({ zone: 'progress', renderMode: 'paused' });
    fireEvent.press(await screen.findByText('open weight'));
    await screen.findByText('weight screen');
    expect(lastProps()).toMatchObject({ zone: 'progress', renderMode: 'live' });
  });

  it('pauses while Plan’s demo is open', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    pressTab('Plan');
    fireEvent.press(await screen.findByText('toggle demo'));
    expect(lastProps().renderMode).toBe('paused');
    fireEvent.press(screen.getByText('toggle demo'));
    expect(lastProps().renderMode).toBe('live');
  });

  it('collapses the strip when Nutrition scrolls down and opens it again at the top', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    pressTab('Nutrition');
    await screen.findByText('diary');
    expect(stripHeight()).toBe(worldStripHeight(0));
    act(() => scrollDiaryTo(300));
    expect(stripHeight()).toBe(0);
    expect(lastProps().renderMode).toBe('hidden');
    // Another tab is not collapsed by Nutrition's scroll.
    pressTab('Plan');
    expect(stripHeight()).toBe(worldStripHeight(0));
    // Coming back to Nutrition starts with the strip open; scrolling collapses it again.
    pressTab('Nutrition');
    expect(stripHeight()).toBe(worldStripHeight(0));
    act(() => scrollDiaryTo(400));
    expect(stripHeight()).toBe(0);
    act(() => scrollDiaryTo(0));
    expect(stripHeight()).toBe(worldStripHeight(0));
    expect(lastProps()).toMatchObject({ zone: 'nutrition', renderMode: 'live' });
  });

  it('shows the default shape, and the __DEV__ sliders override it', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    expect(lastProps().bodyShape).toEqual({ Fat: 0.5, Muscular: 0 });
    fireEvent.press(screen.getByTestId('dev-shape-toggle', { includeHiddenElements: true }));
    const track = screen.getByTestId('dev-shape-muscular', { includeHiddenElements: true });
    fireEvent(track, 'layout', { nativeEvent: { layout: { width: 200 } } });
    fireEvent(track, 'responderGrant', { nativeEvent: { locationX: 150 } });
    expect(lastProps().bodyShape).toEqual({ Fat: 0.5, Muscular: 0.75 });
    fireEvent.press(screen.getByTestId('dev-shape-reset', { includeHiddenElements: true }));
    expect(lastProps().bodyShape).toEqual({ Fat: 0.5, Muscular: 0 });
  });

  it('opens the strip again when Dashboard home regains focus after a Session', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    act(() => scrollTo('dashboard-scroll', 400));
    expect(stripHeight()).toBe(0);
    fireEvent.press(screen.getByText('start session'));
    fireEvent.press(await screen.findByText('session screen'));
    await screen.findByText('start session');
    await waitFor(() => expect(stripHeight()).toBe(worldStripHeight(0)));
    expect(lastProps()).toMatchObject({ zone: 'workout', renderMode: 'live' });
  });

  it('stops rendering while the app is in the background', async () => {
    let onChange: ((state: AppStateStatus) => void) | undefined;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'change') onChange = listener as (state: AppStateStatus) => void;
      return { remove: jest.fn() } as never;
    });
    render(<TestTabs />);
    await screen.findByText('start session');
    act(() => onChange?.('background'));
    expect(lastProps().renderMode).toBe('hidden');
    act(() => onChange?.('active'));
    expect(lastProps().renderMode).toBe('live');
    spy.mockRestore();
  });
});
