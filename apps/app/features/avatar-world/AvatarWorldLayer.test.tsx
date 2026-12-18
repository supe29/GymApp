import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AppState, Pressable, Text, type AppStateStatus } from 'react-native';

import {
  renderAvatarScreenLayout,
  renderAvatarWorldLayout,
  SEE_THROUGH_SCREEN_OPTIONS,
  usePauseAvatarWorld,
} from '.';

// The real world needs WebGL; this stand-in records how it is mounted and driven.
const mockMounts = { count: 0 };
const mockProps: { zone?: string; renderMode?: string; reducedMotion?: boolean }[] = [];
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

function DashboardStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="DashboardHome" options={SEE_THROUGH_SCREEN_OPTIONS}>
        {({ navigation }) => (
          <Pressable onPress={() => navigation.navigate('Session')}>
            <Text>start session</Text>
          </Pressable>
        )}
      </Stack.Screen>
      <Stack.Screen name="Session">{() => <Text>session screen</Text>}</Stack.Screen>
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
      <Tabs.Navigator layout={renderAvatarWorldLayout} screenLayout={renderAvatarScreenLayout}>
        <Tabs.Screen name="Dashboard" component={DashboardStack} options={{ headerShown: false }} />
        <Tabs.Screen name="Plan" component={PlanWithDemo} />
        <Tabs.Screen name="Progress" component={ProgressStack} options={{ headerShown: false }} />
        <Tabs.Screen name="Campaign">{() => <Text>campaign screen</Text>}</Tabs.Screen>
      </Tabs.Navigator>
    </NavigationContainer>
  );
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
    expect(layer.props.pointerEvents).toBe('none');
    expect(layer.props.accessibilityElementsHidden).toBe(true);
    expect(layer.props.importantForAccessibility).toBe('no-hide-descendants');
    // The tab UI on top still gets its presses.
    fireEvent.press(screen.getByText('start session'));
    expect(await screen.findByText('session screen')).toBeTruthy();
  });

  it('fades the header strip into the screen background, but not the full-screen world', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    expect(screen.queryByTestId('avatar-world-fade', { includeHiddenElements: true })).toBeNull();
    pressTab('Plan');
    expect(screen.getByTestId('avatar-world-fade', { includeHiddenElements: true })).toBeTruthy();
  });

  it('hides and stops rendering behind an opaque Dashboard screen', async () => {
    render(<TestTabs />);
    fireEvent.press(await screen.findByText('start session'));
    await screen.findByText('session screen');
    expect(lastProps()).toMatchObject({ zone: 'workout', renderMode: 'hidden' });
  });

  it('hides on Campaign, keeping the last zone, and stops the render loop', async () => {
    render(<TestTabs />);
    await screen.findByText('start session');
    pressTab('Plan');
    pressTab('Campaign');
    expect(lastProps()).toMatchObject({ zone: 'planning', renderMode: 'hidden' });
    const layer = screen.getByTestId('avatar-world-layer', { includeHiddenElements: true });
    expect(layer.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ opacity: 0 })]),
    );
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
