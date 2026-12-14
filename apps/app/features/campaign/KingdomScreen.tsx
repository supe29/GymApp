import {
  buildingsInRealm,
  canAfford,
  CHAPTERS,
  currentChapter,
  heroClassInfo,
  isBuildingKey,
  MAX_STAGE,
  REALMS,
  STAGE_NAMES,
  stageOf,
  upgradeCost,
  type BuildingKey,
  type BuildingStage,
} from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue, ZoomIn } from 'react-native-reanimated';
import { KingdomWorld, type KingdomRealmInput } from 'three-model';

import ThreeErrorBoundary from '../../components/ThreeErrorBoundary';

import { ART_RATIO, CAMPAIGN_ART, realmRestoration } from './art';
import BuildingArt from './BuildingArt';
import type { CampaignView } from './campaignData';
import AnimatedMeter from './fx/AnimatedMeter';
import CampaignButton from './fx/CampaignButton';
import Float from './fx/Float';
import GlowPulse from './fx/GlowPulse';
import { staggerIn, useCampaignMotion } from './fx/motion';
import PressableScale from './fx/PressableScale';
import ResourceBar, { describeAmounts } from './ResourceBar';
import SceneBanner from './SceneBanner';
import { campaignColors, campaignGradients, campaignStyles as s, glow } from './theme';

export interface KingdomScreenProps {
  view: CampaignView;
  onOpenBuilding: (key: BuildingKey) => void;
  onOpenHero: () => void;
  onEnterArena: () => void;
  onStartTodaysSession?: (plannedSessionId: string) => void;
}

function Check({ done, label, testID, reduced }: { done: boolean; label: string; testID: string; reduced: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
      <Animated.View
        entering={done && !reduced ? ZoomIn.springify().damping(12) : undefined}
        style={[styles.checkDot, done ? { backgroundColor: campaignColors.good, borderColor: campaignColors.good, ...glow(campaignColors.good, 6, 0.6) } : null]}
      >
        {done ? <Text style={styles.checkMark}>✓</Text> : null}
      </Animated.View>
      <Text
        testID={testID}
        accessibilityLabel={`${done ? 'Done' : 'Not done'}: ${label}`}
        style={[s.muted, { marginTop: 0, marginLeft: 8, flex: 1 }, done ? { color: campaignColors.good } : null]}
      >
        {label}
      </Text>
    </View>
  );
}

/**
 * The Campaign home: the kingdom, today's and this week's quests, the
 * chapter goal and the hero. Everything shown is derived from the ledger
 * and the user's plan (FR-10.3/FR-10.4). The painting parallaxes as you
 * scroll, realms shimmer with their own particles, and anything ready to
 * restore glows.
 */
export default function KingdomScreen({ view, onOpenBuilding, onOpenHero, onEnterArena, onStartTodaysSession }: KingdomScreenProps) {
  const { reduced } = useCampaignMotion();
  const chapter = currentChapter(view.chapter.bossDefeated);
  const hero = heroClassInfo(view.state.heroClass);
  const { daily, weekly } = view;
  const progress = view.chapter;
  // Two realm cards per row only when each card is still wide enough to show its painting clearly.
  const twoColumns = useWindowDimensions().width >= 640;
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const arenaOpen = progress.bossUnlocked && !progress.bossDefeated;
  let order = 0;
  const next = () => staggerIn(order++, reduced);

  // The 3D diorama reads the stages the ledger already gave us; it never
  // changes a Campaign number (Phase 14 visual-polish rule).
  const kingdomRealms = useMemo<KingdomRealmInput[]>(
    () =>
      REALMS.map((realm) => ({
        key: realm.key,
        name: realm.name,
        color: realm.color,
        buildings: buildingsInRealm(realm.key).map((b) => ({ key: b.key, name: b.name, stage: stageOf(view.stages, b.key) })),
      })),
    [view.stages],
  );

  const banner = (
    <SceneBanner
      source={CAMPAIGN_ART.kingdom}
      aspectRatio={ART_RATIO.kingdom}
      kicker={`Chapter ${chapter.number}`}
      title={chapter.title}
      particles="kingdom"
      particleCount={16}
      scrollY={scrollY}
      accessibilityLabel="Your kingdom"
      testID="campaign-banner-kingdom"
    />
  );

  return (
    <View style={s.screen}>
      <LinearGradient colors={campaignGradients.sky} style={StyleSheet.absoluteFill} />
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.content}
        testID="campaign-kingdom"
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {reduced ? (
          // NFR-5: under reduced motion the still painting stands in for the moving 3D kingdom.
          banner
        ) : (
          <View style={styles.world} testID="campaign-kingdom-3d">
            {/* The realm cards below offer the same buildings to screen readers, so the canvas is hidden from them. */}
            <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <ThreeErrorBoundary label="KingdomWorld" fallback={() => banner}>
                <KingdomWorld
                  realms={kingdomRealms}
                  maxStage={MAX_STAGE}
                  onSelectBuilding={(key) => {
                    if (isBuildingKey(key)) onOpenBuilding(key);
                  }}
                />
              </ThreeErrorBoundary>
            </View>
            <LinearGradient colors={campaignGradients.bannerFade} style={styles.worldFade} pointerEvents="none" />
            <View style={styles.worldTitle} pointerEvents="none">
              <Text style={s.kicker}>{`Chapter ${chapter.number}`}</Text>
              <Text style={s.title} accessibilityRole="header">
                {chapter.title}
              </Text>
              <Text style={styles.worldHint}>Drag to turn · tap a building</Text>
            </View>
          </View>
        )}

        {view.quiet ? (
          <Animated.View entering={next()} style={s.glassPanel} testID="campaign-welcome-back">
            <Text style={s.displayHeading}>Welcome back, Guardian</Text>
            <Text style={s.muted}>The kingdom kept everything you built. Pick up whenever your plan does.</Text>
          </Animated.View>
        ) : null}
        {view.justCollected.length > 0 ? (
          <Animated.View entering={next()} style={[s.glassPanel, { borderColor: 'rgba(127,224,192,0.45)' }]} testID="campaign-collected">
            <Text style={s.displayHeading}>While you were away</Text>
            <Text style={s.muted}>{`Rest and food days collected: ${describeAmounts(view.justCollected)}`}</Text>
          </Animated.View>
        ) : null}

        <Animated.View entering={next()}>
          <ResourceBar balances={view.balances} />
        </Animated.View>

        <Animated.View entering={next()}>
          <PressableScale style={[s.glassPanel, { flexDirection: 'row', alignItems: 'center' }]} onPress={onOpenHero} accessibilityRole="button" testID="campaign-hero-card">
            <Float distance={1.5}>
              <LinearGradient colors={campaignGradients.gold} style={[styles.emblem, glow(campaignColors.gold, 10, 0.5)]}>
                <Text style={styles.emblemText}>{hero.name.charAt(0)}</Text>
              </LinearGradient>
            </Float>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.displayHeading}>{`${view.state.heroName} · ${hero.name}`}</Text>
              <Text style={s.muted}>{`Level ${view.hero.level}`}</Text>
              {view.hero.levelSpan > 0 ? <AnimatedMeter value={view.hero.intoLevel} max={view.hero.levelSpan} /> : null}
            </View>
            <Text style={[s.heading, { color: campaignColors.gold, marginLeft: 8 }]}>›</Text>
          </PressableScale>
        </Animated.View>

        <Animated.View entering={next()} style={[s.glassPanel, daily.done ? { borderColor: 'rgba(111,207,138,0.5)' } : null]} testID="campaign-daily-quest">
          <Text style={s.kicker}>Today’s quest</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Text style={[s.displayHeading, { flex: 1 }]}>{daily.title}</Text>
            {daily.done ? (
              <Animated.View entering={reduced ? undefined : ZoomIn.springify().damping(10)} style={[styles.seal, glow(campaignColors.good, 10, 0.7)]}>
                <Text style={styles.checkMark}>✓</Text>
              </Animated.View>
            ) : null}
          </View>
          <Text style={s.muted}>{daily.done ? 'Complete — well done, Guardian.' : daily.description}</Text>
          {daily.kind === 'workout' && !daily.done && daily.plannedSessionId && onStartTodaysSession ? (
            <CampaignButton
              testID="campaign-start-session"
              variant="secondary"
              label="Start today’s session"
              onPress={() => onStartTodaysSession(daily.plannedSessionId as string)}
            />
          ) : null}
        </Animated.View>

        {weekly.total > 0 ? (
          <Animated.View entering={next()} style={s.glassPanel} testID="campaign-weekly-quest">
            <Text style={s.kicker}>This week</Text>
            <Text style={[s.displayHeading, { marginTop: 4 }]}>{`${Math.min(weekly.done, weekly.total)}/${weekly.total} planned sessions`}</Text>
            <AnimatedMeter value={Math.min(weekly.done, weekly.total)} max={weekly.total} shimmer={weekly.done >= weekly.total} height={10} />
            <Text style={s.muted}>Skipped or moved sessions count when you change them on the Plan tab.</Text>
          </Animated.View>
        ) : null}

        <Animated.View entering={next()} style={[s.glassPanel, arenaOpen ? { borderColor: 'rgba(239,122,106,0.6)' } : null]} testID="campaign-chapter">
          <Text style={s.kicker}>Chapter goal</Text>
          {progress.bossDefeated ? (
            <>
              <Text style={s.body}>The Stone Guardian is free of the corruption. The first Heart Crystal fragment glows again.</Text>
              <Text style={s.muted}>{`Next: Chapter 2 — ${CHAPTERS[1].title}. Its story is still being written.`}</Text>
            </>
          ) : (
            <>
              <Text style={s.body}>{CHAPTERS[0].hook}</Text>
              <Check
                reduced={reduced}
                testID="campaign-goal-sessions"
                done={progress.sessionsDone >= progress.sessionsRequired}
                label={`Planned sessions: ${Math.min(progress.sessionsDone, progress.sessionsRequired)}/${progress.sessionsRequired}`}
              />
              <Check reduced={reduced} testID="campaign-goal-forge" done={progress.forgeRestored} label="Restore the Ember Forge" />
              <Check reduced={reduced} testID="campaign-goal-personal" done={progress.personalCheck} label={progress.personalCheckLabel} />
            </>
          )}
          <CampaignButton
            testID="campaign-enter-arena"
            onPress={onEnterArena}
            disabled={!arenaOpen}
            glow={arenaOpen}
            haptic={arenaOpen ? 'impact' : null}
            label={progress.bossDefeated ? 'Stone Guardian defeated' : progress.bossUnlocked ? 'Face the Stone Guardian' : 'Arena sealed'}
          />
        </Animated.View>

        {/* Realm cards: one per row on phones so each painting is large and clear, two per row on wider screens.
            Every card has the same shape: the whole painting at 1.7:1, then fixed-height text. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {REALMS.map((realm, realmIndex) => {
            const restoration = realmRestoration(view.stages, realm.key);
            const full = restoration.done >= restoration.total;
            return (
              <Animated.View
                key={realm.key}
                entering={next()}
                style={[s.glassPanel, { width: twoColumns ? '48.5%' : '100%', borderColor: `${realm.color}aa`, padding: 0 }, full ? glow(realm.color, 14, 0.5) : null]}
                testID={`campaign-realm-${realm.key}`}
              >
                <SceneBanner
                  source={CAMPAIGN_ART.realm[realm.key]}
                  aspectRatio={ART_RATIO.realm}
                  style={{ borderRadius: 0 }}
                  particles={realm.key}
                  particleCount={realm.key === 'skyreach' ? 5 : 9}
                  accessibilityLabel={`${realm.name} realm`}
                  testID={`campaign-realm-banner-${realm.key}`}
                />
                <LinearGradient colors={[`${realm.color}33`, 'rgba(36,28,64,0)']} style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Text style={[s.displayHeading, { color: realm.color === '#8a6d4b' ? '#c9a878' : realm.color }]}>{realm.name}</Text>
                    <Text testID={`campaign-realm-progress-${realm.key}`} style={[s.muted, { fontSize: 12, marginTop: 0 }]}>
                      {`Restored ${restoration.done}/${restoration.total}`}
                    </Text>
                  </View>
                  <AnimatedMeter value={restoration.done} max={restoration.total} color={realm.color} shimmer={full} style={{ marginTop: 6 }} />
                  <Text numberOfLines={2} style={[s.muted, { fontSize: 12, lineHeight: 16, height: 32 }]}>{realm.theme}</Text>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                    {buildingsInRealm(realm.key).map((b, bi) => {
                      const stage = stageOf(view.stages, b.key);
                      const nextStage = (stage + 1) as BuildingStage;
                      const ready = stage < MAX_STAGE && canAfford(view.balances, upgradeCost(b.key, nextStage, view.trainingDaysPerWeek));
                      return (
                        <PressableScale
                          key={b.key}
                          testID={`campaign-building-${b.key}`}
                          onPress={() => onOpenBuilding(b.key)}
                          accessibilityRole="button"
                          accessibilityLabel={`${b.name}, ${STAGE_NAMES[stage]}${ready ? ', ready to upgrade' : ''}`}
                          pressedScale={0.92}
                          style={{ alignItems: 'center', width: '32%', paddingVertical: 4 }}
                        >
                          <GlowPulse active={ready} color={campaignColors.gold} radius={30} spread={2}>
                            <Float phase={(realmIndex * 3 + bi) * 350} distance={stage > 0 ? 2 : 0}>
                              <BuildingArt realm={realm.key} stage={stage} color={realm.color} size={56} />
                            </Float>
                          </GlowPulse>
                          <Text
                            numberOfLines={2}
                            style={[s.muted, { fontSize: 11, lineHeight: 14, height: 28, textAlign: 'center', color: campaignColors.text }]}
                          >
                            {b.name}
                          </Text>
                          <Text style={[s.muted, { fontSize: 11, lineHeight: 14, marginTop: 0 }]}>{STAGE_NAMES[stage]}</Text>
                          {/* always reserve the line so every card stays the same height */}
                          <Text
                            testID={ready ? `campaign-building-ready-${b.key}` : undefined}
                            style={{ color: campaignColors.gold, fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 0.6, opacity: ready ? 1 : 0 }}
                          >
                            ✦ READY
                          </Text>
                        </PressableScale>
                      );
                    })}
                  </View>
                </LinearGradient>
              </Animated.View>
            );
          })}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  world: {
    height: 320,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(232,182,76,0.22)',
    backgroundColor: 'rgba(17,13,34,0.6)',
  },
  worldFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 110 },
  worldTitle: { position: 'absolute', left: 16, right: 16, bottom: 14 },
  worldHint: { color: campaignColors.muted, fontSize: 11, marginTop: 4 },
  emblem: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff3cf' },
  emblemText: { color: '#2a1d00', fontSize: 24, fontFamily: 'Cinzel_700Bold' },
  checkDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: campaignColors.locked,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: '#0f2a17', fontSize: 12, fontWeight: '900' },
  seal: { width: 28, height: 28, borderRadius: 14, backgroundColor: campaignColors.good, alignItems: 'center', justifyContent: 'center' },
});
