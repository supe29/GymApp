import {
  buildingByKey,
  canAfford,
  COMPANIONS,
  MAX_STAGE,
  realmByKey,
  RESOURCE_LABELS,
  shortfall,
  STAGE_NAMES,
  stageOf,
  unlockedCompanions,
  upgradeCost,
  type BuildingKey,
  type BuildingStage,
  type ResourceKey,
} from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { ART_RATIO, CAMPAIGN_ART } from './art';
import BuildingArt from './BuildingArt';
import type { CampaignView } from './campaignData';
import AnimatedMeter from './fx/AnimatedMeter';
import CampaignButton from './fx/CampaignButton';
import Celebration from './fx/Celebration';
import Float from './fx/Float';
import { EASE_IN_OUT, SPRING, staggerIn, useCampaignMotion } from './fx/motion';
import { shownBalance } from './ResourceBar';
import SceneBanner from './SceneBanner';
import { campaignColors, campaignGradients, campaignStyles as s, glow } from './theme';

/** The arrow between stages: it keeps nudging toward the next one while it is affordable. */
function NextArrow({ active }: { active: boolean }) {
  const { reduced } = useCampaignMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(t);
      t.value = 0;
      return;
    }
    t.value = withRepeat(withTiming(1, { duration: 900, easing: EASE_IN_OUT }), -1, true);
    return () => cancelAnimation(t);
  }, [active, reduced, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(t.value, [0, 1], [-3, 4]) }], opacity: interpolate(t.value, [0, 1], [0.6, 1]) }));
  return <Animated.Text style={[s.heading, { color: campaignColors.gold, fontSize: 24 }, style]}>→</Animated.Text>;
}

export interface BuildingDetailScreenProps {
  view: CampaignView;
  buildingKey: BuildingKey;
  /** Buys the next stage; resolves to an error message or null. */
  onUpgrade: (key: BuildingKey, stage: BuildingStage) => Promise<string | null>;
}

/** FR-10.3: a building's current and next stage, its cost and what it unlocks. */
export default function BuildingDetailScreen({ view, buildingKey, onUpgrade }: BuildingDetailScreenProps) {
  const building = buildingByKey(buildingKey);
  const realm = realmByKey(building.realm);
  const stage = stageOf(view.stages, buildingKey);
  const maxed = stage >= MAX_STAGE;
  const next = (maxed ? stage : stage + 1) as BuildingStage;
  const cost = maxed ? {} : upgradeCost(buildingKey, next, view.trainingDaysPerWeek);
  const affordable = !maxed && canAfford(view.balances, cost);
  const missing = shortfall(view.balances, cost);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { reduced } = useCampaignMotion();

  // The stage only rises after the purchase is saved and the view reloads, so
  // the celebration always reflects a real, recorded restoration.
  const shownStage = useRef(stage);
  const [celebrate, setCelebrate] = useState<BuildingStage | null>(null);
  const artScale = useSharedValue(1);
  useEffect(() => {
    if (stage > shownStage.current) {
      setCelebrate(stage);
      if (!reduced) artScale.value = withSequence(withTiming(0.6, { duration: 140 }), withSpring(1.12, SPRING), withSpring(1, SPRING));
    }
    shownStage.current = stage;
  }, [stage, reduced, artScale]);
  const artStyle = useAnimatedStyle(() => ({ transform: [{ scale: artScale.value }] }));

  const nextStages = { ...view.stages, [buildingKey]: next };
  const newCompanions = maxed
    ? []
    : unlockedCompanions(nextStages).filter((c) => !unlockedCompanions(view.stages).includes(c));

  async function handleUpgrade() {
    if (!affordable || busy) return;
    setBusy(true);
    setError(null);
    const failure = await onUpgrade(buildingKey, next);
    setBusy(false);
    if (failure) setError(failure);
  }

  return (
    <View style={s.screen}>
    <LinearGradient colors={campaignGradients.sky} style={StyleSheet.absoluteFill} />
    <Animated.ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} testID="campaign-building-detail">
      {/* The whole realm painting, undimmed, above the building's name. */}
      <SceneBanner
        source={CAMPAIGN_ART.realm[building.realm]}
        aspectRatio={ART_RATIO.realm}
        particles={building.realm}
        particleCount={building.realm === 'skyreach' ? 6 : 14}
        accessibilityLabel={`${realm.name} realm`}
        testID="campaign-building-banner"
      />
      <Text style={[s.kicker, { color: realm.color, marginTop: 12 }]}>{realm.name}</Text>
      <Text style={[s.title, { fontSize: 26 }]}>{building.name}</Text>
      <Text style={s.muted}>{building.lore}</Text>

      <Animated.View
        entering={staggerIn(0, reduced)}
        style={[s.glassPanel, { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', borderColor: `${realm.color}aa` }]}
      >
        <LinearGradient colors={[`${realm.color}40`, 'rgba(36,28,64,0)']} start={{ x: 0.5, y: 1 }} end={{ x: 0.5, y: 0 }} style={StyleSheet.absoluteFill} />
        <View style={{ alignItems: 'center' }}>
          <Animated.View style={[artStyle, maxed ? glow(realm.color, 18, 0.7) : null]}>
            <Float distance={2.5}>
              <BuildingArt realm={building.realm} stage={stage} color={realm.color} size={104} testID="campaign-building-current-art" />
            </Float>
          </Animated.View>
          <Text style={s.displayHeading}>{STAGE_NAMES[stage]}</Text>
        </View>
        {!maxed ? (
          <>
            <NextArrow active={affordable} />
            <View style={{ alignItems: 'center', opacity: affordable ? 1 : 0.55 }}>
              <BuildingArt realm={building.realm} stage={next} color={realm.color} size={104} />
              <Text style={[s.displayHeading, { color: affordable ? campaignColors.gold : campaignColors.muted }]}>{STAGE_NAMES[next]}</Text>
            </View>
          </>
        ) : null}
      </Animated.View>

      <Animated.View entering={staggerIn(1, reduced)} style={s.glassPanel}>
        <Text style={s.body}>{building.stages[stage]}</Text>
        {!maxed ? <Text style={s.muted}>{`Next: ${building.stages[next]}`}</Text> : null}
        {newCompanions.length > 0 ? (
          <Text testID="campaign-building-unlocks" style={[s.muted, { color: campaignColors.gold }]}>
            {`Unlocks a companion: ${newCompanions.map((c) => COMPANIONS.find((x) => x.key === c)?.name).join(', ')}`}
          </Text>
        ) : null}
      </Animated.View>

      {maxed ? (
        <Animated.View
          entering={reduced ? undefined : ZoomIn.springify()}
          style={[s.glassPanel, { borderColor: campaignColors.gold }, glow(campaignColors.gold, 12, 0.4)]}
          testID="campaign-building-maxed"
        >
          <Text style={[s.displayHeading, { color: campaignColors.gold }]}>✦ Legendary</Text>
          <Text style={s.muted}>This building is fully restored.</Text>
        </Animated.View>
      ) : (
        <Animated.View entering={staggerIn(2, reduced)} style={s.glassPanel} testID="campaign-building-cost">
          <Text style={s.kicker}>Cost</Text>
          {Object.entries(cost).map(([resource, amount]) => {
            const have = shownBalance(view.balances, resource as ResourceKey);
            const enough = have >= (amount ?? 0);
            return (
              <View key={resource} style={{ marginTop: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text
                    testID={`campaign-cost-${resource}`}
                    style={[s.body, { marginTop: 0, flex: 1, color: enough ? campaignColors.text : campaignColors.danger }]}
                  >
                    {`${RESOURCE_LABELS[resource as ResourceKey]}: ${amount} (you have ${have})`}
                  </Text>
                  <Text style={{ color: enough ? campaignColors.good : campaignColors.danger, fontWeight: '900', marginLeft: 8 }}>{enough ? '✓' : '·'}</Text>
                </View>
                <AnimatedMeter
                  value={Math.min(have, amount ?? 0)}
                  max={amount ?? 1}
                  color={enough ? campaignColors.good : campaignColors.danger}
                  height={5}
                  style={{ marginTop: 4 }}
                />
              </View>
            );
          })}
          {!affordable ? (
            <Text style={s.muted}>
              {`Still needed: ${Object.entries(missing)
                .map(([r, v]) => `${v} ${RESOURCE_LABELS[r as ResourceKey]}`)
                .join(', ')}. Your planned sessions and rest days will get you there — no extra training needed.`}
            </Text>
          ) : null}
          {error ? (
            <Text testID="campaign-upgrade-error" style={s.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <CampaignButton
            testID="campaign-upgrade"
            onPress={handleUpgrade}
            disabled={!affordable || busy}
            glow={affordable && !busy}
            haptic={affordable ? 'impact' : null}
            label={busy ? 'Restoring…' : `Restore to ${STAGE_NAMES[next]}`}
          />
        </Animated.View>
      )}
    </Animated.ScrollView>
    {celebrate !== null ? (
      <Celebration title={`Restored to ${STAGE_NAMES[celebrate]}`} subtitle={building.name} onDone={() => setCelebrate(null)} />
    ) : null}
    </View>
  );
}
