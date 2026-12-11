import { Cinzel_700Bold, useFonts } from '@expo-google-fonts/cinzel';
import { useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  insertLedgerEntries,
  recordBossVictory,
  setCompanion,
  spendOnBuilding,
  startCampaign,
  type GymSupabaseClient,
} from 'api-client';
import {
  bossVictoryAwards,
  buildingByKey,
  localDateString,
  STONE_GUARDIAN,
  upgradeCost,
  type BuildingKey,
  type BuildingStage,
  type HeroClass,
} from 'core';
import { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import BossArenaScreen from './BossArenaScreen';
import BuildingDetailScreen from './BuildingDetailScreen';
import CampaignIntroScreen from './CampaignIntroScreen';
import { loadCampaign, type CampaignLoad } from './campaignData';
import HeroScreen from './HeroScreen';
import KingdomScreen from './KingdomScreen';
import { CAMPAIGN_DISPLAY_FONT, campaignColors, campaignStyles as s } from './theme';

export type CampaignStackParamList = {
  Kingdom: undefined;
  Building: { buildingKey: BuildingKey };
  Hero: undefined;
  Arena: undefined;
};
const Stack = createNativeStackNavigator<CampaignStackParamList>();

export interface CampaignNavigatorProps {
  client: GymSupabaseClient;
  userId: string;
  /** Tells the tab bar the Campaign was turned on (UX-10/AC-25). */
  onEnabledChange?: (enabled: boolean) => void;
  onStartSession?: (plannedSessionId: string) => void;
}

const headerOptions = {
  headerStyle: { backgroundColor: campaignColors.background },
  headerTintColor: campaignColors.gold,
  headerTitleStyle: { color: campaignColors.text, fontFamily: CAMPAIGN_DISPLAY_FONT },
  headerShadowVisible: false,
};

/**
 * FR-10: the Campaign tab. Loads (and syncs) the Campaign whenever the tab
 * gains focus; shows the opt-in until the user has a hero. A reload keeps
 * showing the previous data, so a screen never flashes away mid-battle.
 */
export default function CampaignNavigator({ client, userId, onEnabledChange, onStartSession }: CampaignNavigatorProps) {
  const [data, setData] = useState<CampaignLoad | null>(null);
  const loading = useRef(false);
  // The display face for titles; if it fails to load the system font is used.
  const [fontsLoaded, fontError] = useFonts({ Cinzel_700Bold });
  const fontsReady = fontsLoaded || fontError != null;

  const reload = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      setData(await loadCampaign(client, userId));
    } finally {
      loading.current = false;
    }
  }, [client, userId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  if (!data || !fontsReady) {
    return (
      <View style={[s.screen, s.content]}>
        <Text style={s.muted} testID="campaign-loading">
          Opening the kingdom gates…
        </Text>
      </View>
    );
  }

  if (data.status === 'error') {
    return (
      <View style={[s.screen, s.content]}>
        <Text style={s.error} testID="campaign-error">{`Couldn't load the Campaign. ${data.message}`}</Text>
        <Pressable style={s.button} onPress={() => void reload()} accessibilityRole="button">
          <Text style={s.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (data.status !== 'ready') {
    const returning = data.status === 'disabled' ? { heroName: data.state.heroName, heroClass: data.state.heroClass } : null;
    return (
      <CampaignIntroScreen
        returning={returning}
        onStart={async (heroName: string, heroClass: HeroClass) => {
          const res = await startCampaign(client, userId, { heroName, heroClass });
          if (res.error) return res.error;
          onEnabledChange?.(true);
          await reload();
          return null;
        }}
      />
    );
  }

  const view = data.view;

  return (
    <Stack.Navigator screenOptions={headerOptions}>
      <Stack.Screen name="Kingdom" options={{ title: 'Kingdom Reborn' }}>
        {({ navigation }) => (
          <KingdomScreen
            view={view}
            onOpenBuilding={(buildingKey) => navigation.navigate('Building', { buildingKey })}
            onOpenHero={() => navigation.navigate('Hero')}
            onEnterArena={() => navigation.navigate('Arena')}
            onStartTodaysSession={onStartSession}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Building" options={({ route }) => ({ title: buildingByKey(route.params.buildingKey).name })}>
        {({ route }) => (
          <BuildingDetailScreen
            view={view}
            buildingKey={route.params.buildingKey}
            onUpgrade={async (key: BuildingKey, stage: BuildingStage) => {
              const res = await spendOnBuilding(client, key, stage, upgradeCost(key, stage, view.trainingDaysPerWeek));
              await reload();
              return res.error;
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Hero" options={{ title: 'Hero' }}>
        {() => (
          <HeroScreen
            view={view}
            unitPreference={view.unitPreference}
            onChooseCompanion={async (companion) => {
              await setCompanion(client, userId, companion);
              await reload();
            }}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="Arena" options={{ title: 'Arena' }}>
        {({ navigation }) => (
          <BossArenaScreen
            view={view}
            onVictory={async () => {
              await insertLedgerEntries(client, userId, bossVictoryAwards(STONE_GUARDIAN.key, localDateString()));
              await recordBossVictory(client, userId);
            }}
            onLeave={() => {
              void reload();
              navigation.goBack();
            }}
          />
        )}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
