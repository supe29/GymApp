import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useFocusEffect, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getCampaignState, type GymSupabaseClient } from 'api-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import TabIcon, { type TabIconName } from '../components/TabIcon';
import {
  AvatarBodyShapeProvider,
  clearAvatarSettings,
  renderAvatarWorldLayout,
  WeightVisualsToggle,
} from '../features/avatar-world';
import { colors } from '../theme/theme';
import CampaignNavigator from '../features/campaign/CampaignNavigator';
import CampaignToggle from '../features/campaign/CampaignToggle';
import DashboardScreen from '../features/dashboard/DashboardScreen';
import WorkoutHistoryScreen from '../features/history/WorkoutHistoryScreen';
import MuscleExplorerScreen from '../features/muscle-explorer/MuscleExplorerScreen';
import DiaryScreen from '../features/nutrition/DiaryScreen';
import NutritionTargetsScreen from '../features/plan/NutritionTargetsScreen';
import WorkoutPlanScreen from '../features/plan/WorkoutPlanScreen';
import { BodyVariantProvider } from '../features/profile/BodyVariantContext';
import EditProfileScreen from '../features/profile/EditProfileScreen';
import BodyProgressScreen from '../features/progress/BodyProgressScreen';
import PersonalRecordsScreen from '../features/progress/PersonalRecordsScreen';
import WeightTrendScreen from '../features/progress/WeightTrendScreen';
import { getSupabaseClient } from '../lib/supabaseClient';
import FreeformSessionScreen from '../features/workout-session/FreeformSessionScreen';
import SessionScreen from '../features/workout-session/SessionScreen';

export interface MainTabsProps {
  client?: GymSupabaseClient;
  userId: string;
}

function HeaderLinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        marginHorizontal: 4,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: pressed ? colors.accentDim : colors.cardStrong,
      })}
      accessibilityRole="button"
    >
      <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

type DashboardStackParamList = {
  DashboardHome: undefined;
  Session: { plannedSessionId: string; mergedPlannedSessionId?: string };
  FreeformSession: undefined;
  History: undefined;
  MuscleExplorer: undefined;
};
const DashboardStack = createNativeStackNavigator<DashboardStackParamList>();

/** Dark, borderless stack headers with a lime back button. */
const stackScreenOptions = {
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors.accent,
  headerTitleStyle: { color: colors.text, fontWeight: '800' as const },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.bg },
};

/**
 * Dashboard is the action hub: every quick-log/start-session/view-history
 * affordance DashboardScreen exposes is a callback prop (per its own
 * contract), wired here to real pushes/tab switches — DashboardScreen
 * itself has no navigation dependency.
 */
/**
 * Reloads the dashboard every time it regains focus (back from a session,
 * or switching back from the Nutrition/Progress tabs), so it never shows
 * stale totals. Kept here so DashboardScreen stays navigation-free.
 */
function FocusRefreshingDashboard({
  client,
  userId,
  navigation,
}: {
  client: GymSupabaseClient;
  userId: string;
  navigation: NativeStackNavigationProp<DashboardStackParamList, 'DashboardHome'>;
}) {
  const [refreshToken, setRefreshToken] = useState(0);
  const isFirstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      // The first focus is the mount, which already loads.
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      setRefreshToken((token) => token + 1);
    }, []),
  );

  const goToTab = (tab: string) => navigation.getParent()?.navigate(tab as never);
  // Body progress is the Progress tab's first screen (FR-8.5), so weight links name their screen.
  const goToWeightTrend = () =>
    (navigation.getParent() as NavigationProp<ParamListBase> | undefined)?.navigate('Progress', { screen: 'WeightTrend' });

  return (
    <DashboardScreen
      client={client}
      userId={userId}
      refreshToken={refreshToken}
      onStartSession={(plannedSessionId) => navigation.navigate('Session', { plannedSessionId })}
      onStartFreeform={() => navigation.navigate('FreeformSession')}
      onLogFood={() => goToTab('Nutrition')}
      onLogWeight={() => goToWeightTrend()}
      onViewWeight={() => goToWeightTrend()}
      onViewHistory={() => navigation.navigate('History')}
      onBrowseMuscles={() => navigation.navigate('MuscleExplorer')}
      onCreatePlan={() => goToTab('Plan')}
      onOpenPlan={() => goToTab('Plan')}
      onSetTargets={() => goToTab('Nutrition')}
    />
  );
}

function DashboardStackNavigator({ client, userId }: { client: GymSupabaseClient; userId: string }) {
  return (
    <DashboardStack.Navigator screenOptions={{ ...stackScreenOptions, headerShown: false }}>
      <DashboardStack.Screen name="DashboardHome">
        {({ navigation }) => <FocusRefreshingDashboard client={client} userId={userId} navigation={navigation} />}
      </DashboardStack.Screen>
      <DashboardStack.Screen name="Session" options={{ headerShown: true, title: 'Session' }}>
        {({ navigation, route }) => (
          <SessionScreen
            client={client}
            userId={userId}
            plannedSessionId={route.params.plannedSessionId}
            mergedPlannedSessionId={route.params.mergedPlannedSessionId}
            onSessionCompleted={() => navigation.goBack()}
          />
        )}
      </DashboardStack.Screen>
      <DashboardStack.Screen name="FreeformSession" options={{ headerShown: true, title: 'Freeform workout' }}>
        {({ navigation }) => (
          <FreeformSessionScreen client={client} userId={userId} onSessionCompleted={() => navigation.goBack()} />
        )}
      </DashboardStack.Screen>
      <DashboardStack.Screen name="History" options={{ headerShown: true, title: 'History' }}>
        {({ navigation }) => (
          <WorkoutHistoryScreen client={client} userId={userId} onStartWorkout={() => navigation.navigate('FreeformSession')} />
        )}
      </DashboardStack.Screen>
      <DashboardStack.Screen name="MuscleExplorer" options={{ headerShown: true, title: 'Muscle Explorer' }}>
        {() => <MuscleExplorerScreen client={client} userId={userId} />}
      </DashboardStack.Screen>
    </DashboardStack.Navigator>
  );
}

type NutritionStackParamList = {
  Diary: undefined;
  NutritionTargets: undefined;
};
const NutritionStack = createNativeStackNavigator<NutritionStackParamList>();

function NutritionStackNavigator({ client, userId }: { client: GymSupabaseClient; userId: string }) {
  return (
    <NutritionStack.Navigator screenOptions={stackScreenOptions}>
      <NutritionStack.Screen
        name="Diary"
        options={({ navigation }) => ({
          title: 'Diary',
          headerRight: () => <HeaderLinkButton label="Targets" onPress={() => navigation.navigate('NutritionTargets')} />,
        })}
      >
        {() => <DiaryScreen client={client} userId={userId} />}
      </NutritionStack.Screen>
      <NutritionStack.Screen name="NutritionTargets" options={{ title: 'Nutrition targets' }}>
        {() => <NutritionTargetsScreen client={client} userId={userId} />}
      </NutritionStack.Screen>
    </NutritionStack.Navigator>
  );
}

type ProgressStackParamList = {
  BodyProgress: undefined;
  WeightTrend: undefined;
  PersonalRecords: undefined;
};
const ProgressStack = createNativeStackNavigator<ProgressStackParamList>();

/** FR-8.5: reloads Body progress whenever the tab regains focus (e.g. after finishing a workout). */
function FocusRefreshingBodyProgress({ client, userId }: { client: GymSupabaseClient; userId: string }) {
  const [refreshToken, setRefreshToken] = useState(0);
  const isFirstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      setRefreshToken((token) => token + 1);
    }, []),
  );
  return <BodyProgressScreen client={client} userId={userId} refreshToken={refreshToken} />;
}

function ProgressStackNavigator({ client, userId }: { client: GymSupabaseClient; userId: string }) {
  return (
    <ProgressStack.Navigator screenOptions={stackScreenOptions}>
      <ProgressStack.Screen
        name="BodyProgress"
        options={({ navigation }) => ({
          title: 'Body progress',
          headerRight: () => (
            <View style={{ flexDirection: 'row' }}>
              <HeaderLinkButton label="Weight" onPress={() => navigation.navigate('WeightTrend')} />
              <HeaderLinkButton label="Records" onPress={() => navigation.navigate('PersonalRecords')} />
            </View>
          ),
        })}
      >
        {() => <FocusRefreshingBodyProgress client={client} userId={userId} />}
      </ProgressStack.Screen>
      <ProgressStack.Screen
        name="WeightTrend"
        options={({ navigation }) => ({
          title: 'Weight trend',
          headerRight: () => <HeaderLinkButton label="Records" onPress={() => navigation.navigate('PersonalRecords')} />,
        })}
      >
        {() => <WeightTrendScreen client={client} userId={userId} />}
      </ProgressStack.Screen>
      <ProgressStack.Screen name="PersonalRecords" options={{ title: 'Personal records' }}>
        {({ navigation }) => (
          <PersonalRecordsScreen
            client={client}
            userId={userId}
            onStartWorkout={() => navigation.getParent()?.navigate('Dashboard' as never)}
          />
        )}
      </ProgressStack.Screen>
    </ProgressStack.Navigator>
  );
}

const Tabs = createBottomTabNavigator();

/**
 * UX-3/FR-8.3: the signed-in, onboarded app's primary navigation — 5
 * bottom tabs, plus the optional Campaign tab (FR-10, hidden once turned off). Dashboard is the only tab with a deep stack (it's the
 * action hub); Plan and Profile are single screens since neither has a
 * built-in "push further" affordance; Nutrition and Progress each get one
 * header-button-triggered secondary screen rather than modifying
 * `DiaryScreen.tsx`/`WeightTrendScreen.tsx` to add a push of their own.
 */
const TAB_ICONS: Record<string, TabIconName> = {
  Dashboard: 'dashboard',
  Plan: 'plan',
  Nutrition: 'nutrition',
  Progress: 'progress',
  Campaign: 'campaign',
  Profile: 'profile',
};

export default function MainTabs({ client = getSupabaseClient(), userId }: MainTabsProps) {
  // UX-10/AC-25: the Campaign tab shows until the user explicitly turns the
  // Campaign off in Profile (so it can be discovered), then hides.
  const [campaignHidden, setCampaignHidden] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => getCampaignState(client, userId))
      .then((res) => {
        if (!cancelled && res?.data) setCampaignHidden(!res.data.enabled);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, userId]);

  return (
    <BodyVariantProvider client={client} userId={userId}>
      <AvatarBodyShapeProvider client={client} userId={userId}>
        <Tabs.Navigator
          layout={renderAvatarWorldLayout}
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.faint,
            // The default 49px bar squeezes the label under a full-size icon
            // (its box shrinks below the text height and clips it on web).
            tabBarStyle: { height: 64, backgroundColor: colors.bgRaised, borderTopColor: colors.border },
            tabBarItemStyle: { paddingVertical: 4 },
            tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
            headerStyle: { backgroundColor: colors.bg },
            headerTitleStyle: { fontWeight: '800' },
            headerShadowVisible: false,
            tabBarIcon: ({ color, size }) => (
              <TabIcon name={TAB_ICONS[route.name] ?? 'dashboard'} color={color} size={size} />
            ),
          })}
        >
          <Tabs.Screen name="Dashboard">{() => <DashboardStackNavigator client={client} userId={userId} />}</Tabs.Screen>
          <Tabs.Screen name="Plan" options={{ headerShown: true }}>
            {({ navigation }) => (
              <WorkoutPlanScreen
                client={client}
                userId={userId}
                // FR-2.5: Start on the Plan tab opens the session in the Dashboard stack, like Start on the dashboard.
                onStartSession={(plannedSessionId, mergedPlannedSessionId) =>
                  navigation.navigate('Dashboard', { screen: 'Session', params: { plannedSessionId, mergedPlannedSessionId } })
                }
              />
            )}
          </Tabs.Screen>
          <Tabs.Screen name="Nutrition">{() => <NutritionStackNavigator client={client} userId={userId} />}</Tabs.Screen>
          <Tabs.Screen name="Progress">{() => <ProgressStackNavigator client={client} userId={userId} />}</Tabs.Screen>
          {campaignHidden ? null : (
            <Tabs.Screen name="Campaign">
              {({ navigation }) => (
                <CampaignNavigator
                  client={client}
                  userId={userId}
                  onEnabledChange={(enabled) => setCampaignHidden(!enabled)}
                  onStartSession={(plannedSessionId) =>
                    navigation.navigate('Dashboard', { screen: 'Session', params: { plannedSessionId } })
                  }
                />
              )}
            </Tabs.Screen>
          )}
          <Tabs.Screen name="Profile" options={{ headerShown: true }}>
            {() => (
              <EditProfileScreen
                client={client}
                userId={userId}
                extraSettings={
                  <>
                    <CampaignToggle client={client} userId={userId} onChange={(enabled) => setCampaignHidden(!enabled)} />
                    <WeightVisualsToggle client={client} userId={userId} />
                  </>
                }
                // DR-9 / PR-4: the avatar's device-local baseline and setting go with the account.
                onAccountDeleted={() => void clearAvatarSettings(userId).catch(() => undefined)}
              />
            )}
          </Tabs.Screen>
        </Tabs.Navigator>
      </AvatarBodyShapeProvider>
    </BodyVariantProvider>
  );
}
