import {
  abilityFor,
  applyAction,
  canUse,
  companionByKey,
  createBattle,
  heroClassInfo,
  heroStats,
  suggestedAction,
  type BattleAction,
  type BattleState,
  type BossIntent,
} from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { ART_RATIO, CAMPAIGN_ART } from './art';
import type { CampaignView } from './campaignData';
import AnimatedMeter from './fx/AnimatedMeter';
import { diffBattle } from './fx/battleFx';
import CampaignButton from './fx/CampaignButton';
import Celebration from './fx/Celebration';
import FloatingText from './fx/FloatingText';
import { campaignHaptic } from './fx/haptics';
import { useCampaignMotion } from './fx/motion';
import SceneBanner from './SceneBanner';
import { campaignColors, campaignStyles as s, glow } from './theme';

export interface BossArenaScreenProps {
  view: CampaignView;
  /** Records the win (Relic + chapter); called once per victory. */
  onVictory: () => Promise<void>;
  onLeave: () => void;
  /** Fixed seed for tests; otherwise each attempt gets a new one. */
  seed?: number;
}

const INTENT_TEXT: Record<BossIntent, string> = {
  strike: 'The Stone Guardian raises its fist to strike.',
  shield: 'The Stone Guardian gathers stone into a shield.',
  slam: 'The ground trembles — a heavy slam is coming. Defend!',
};

const INTENT_BADGE: Record<BossIntent, { label: string; color: string }> = {
  strike: { label: '⚔ Strike', color: campaignColors.gold },
  shield: { label: '◈ Shield', color: campaignColors.shield },
  slam: { label: '⚠ Slam', color: campaignColors.danger },
};

interface Popup {
  id: number;
  text: string;
  color: string;
}

/**
 * FR-10.8/AC-26: the Stone Guardian fight. A short turn-based battle on
 * the Campaign screens (never inside a workout). Strength comes from the
 * hero's level, buildings and companion. Losing costs nothing.
 *
 * Every hit, flash, shake and number is derived from the difference between
 * two deterministic battle states (fx/battleFx.ts); the animation never
 * delays the next move.
 */
export default function BossArenaScreen({ view, onVictory, onLeave, seed }: BossArenaScreenProps) {
  const { reduced } = useCampaignMotion();
  const info = heroClassInfo(view.state.heroClass);
  const stats = useMemo(() => heroStats(view.hero.level, view.stages), [view.hero.level, view.stages]);
  const companion = view.state.companion && view.companions.includes(view.state.companion) ? view.state.companion : null;
  const newBattle = (attempt: number) =>
    createBattle({ heroClass: view.state.heroClass, hero: stats, companion, seed: (seed ?? Date.now()) + attempt });
  const [attempt, setAttempt] = useState(0);
  const [battle, setBattle] = useState<BattleState>(() => newBattle(0));
  const recorded = useRef(false);

  // --- effects derived from state ---
  const prev = useRef<BattleState | null>(battle);
  const popupId = useRef(0);
  const [bossPopup, setBossPopup] = useState<Popup | null>(null);
  const [heroPopup, setHeroPopup] = useState<Popup | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const shake = useSharedValue(0);
  const bannerFlash = useSharedValue(0);
  const hurt = useSharedValue(0);

  useEffect(() => {
    const fx = diffBattle(prev.current, battle);
    prev.current = battle;
    if (fx.bossDamage > 0) {
      popupId.current += 1;
      setBossPopup({ id: popupId.current, text: `-${fx.bossDamage}`, color: battle.weakPoint || fx.shieldBroke ? '#ffe08a' : '#ffffff' });
      if (!reduced) {
        shake.value = withSequence(
          withTiming(-9, { duration: 45 }),
          withTiming(8, { duration: 60 }),
          withTiming(-5, { duration: 60 }),
          withTiming(3, { duration: 60 }),
          withTiming(0, { duration: 60 }),
        );
      }
    }
    if (fx.shieldBroke || fx.bossDamage > 0) {
      bannerFlash.value = withSequence(withTiming(fx.shieldBroke ? 0.85 : 0.35, { duration: 60 }), withTiming(0, { duration: 320 }));
    }
    if (fx.heroDamage > 0) {
      popupId.current += 1;
      setHeroPopup({ id: popupId.current, text: `-${fx.heroDamage}`, color: campaignColors.danger });
      hurt.value = withSequence(withTiming(1, { duration: 70 }), withTiming(0, { duration: reduced ? 200 : 520 }));
      campaignHaptic('impact');
    } else if (fx.heroHeal > 0) {
      popupId.current += 1;
      setHeroPopup({ id: popupId.current, text: `+${fx.heroHeal}`, color: campaignColors.good });
    }
    if (fx.finished === 'won') setCelebrating(true);
    if (fx.finished === 'lost') campaignHaptic('warning');
  }, [battle, reduced, shake, bannerFlash, hurt]);

  useEffect(() => {
    if (battle.outcome === 'won' && !recorded.current) {
      recorded.current = true;
      void onVictory();
    }
  }, [battle.outcome, onVictory]);

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: bannerFlash.value }));
  const hurtStyle = useAnimatedStyle(() => ({ opacity: hurt.value }));

  const act = (action: BattleAction) => setBattle((b) => applyAction(b, action));
  const retry = () => {
    setAttempt(attempt + 1);
    const fresh = newBattle(attempt + 1);
    prev.current = fresh;
    setBossPopup(null);
    setHeroPopup(null);
    setBattle(fresh);
  };
  const hint = battle.outcome === 'ongoing' ? suggestedAction(battle) : null;
  const actions: { action: BattleAction; label: string }[] = [
    { action: 'attack', label: info.abilities.find((a) => a.key === abilityFor(info.key, 'attack'))!.name },
    { action: 'defend', label: info.abilities.find((a) => a.key === abilityFor(info.key, 'defend'))!.name },
    {
      action: 'special',
      label: `${info.abilities.find((a) => a.key === abilityFor(info.key, 'special'))!.name}${
        battle.specialCooldown > 0 ? ` (${battle.specialCooldown})` : ''
      }`,
    },
  ];
  if (companion) {
    const c = companionByKey(companion);
    actions.push({ action: 'companion', label: `${c.name}: ${c.abilityName}${battle.companionCooldown > 0 ? ` (${battle.companionCooldown})` : ''}` });
  }
  const shielded = battle.shieldTurns > 0 && battle.outcome === 'ongoing';
  const badge = INTENT_BADGE[battle.bossIntent];

  return (
    <View style={s.screen}>
      <LinearGradient colors={['#2a1530', '#17122b', '#110d22']} style={StyleSheet.absoluteFill} />
      <Animated.ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} testID="campaign-arena">
        <Animated.View style={shakeStyle}>
          <SceneBanner
            source={CAMPAIGN_ART.arena}
            aspectRatio={ART_RATIO.arena}
            kicker="Boss battle · Titanhold Arena"
            title={battle.boss.name}
            dim={battle.outcome === 'lost' ? 0.35 : 0}
            tint={shielded ? 'rgba(120,190,255,0.28)' : null}
            particles="arena"
            particleCount={14}
            accessibilityLabel={`Your hero faces the ${battle.boss.name}${battle.shieldTurns > 0 ? ', which is shielded' : ''}`}
            testID="campaign-arena-banner"
          >
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#ffffff' }, flashStyle]} />
            {battle.outcome === 'ongoing' ? (
              <Animated.View
                key={`badge-${battle.turn}`}
                entering={reduced ? undefined : ZoomIn.springify().damping(12)}
                style={[styles.intentBadge, { borderColor: badge.color }, glow(badge.color, 8, 0.6)]}
              >
                <Text style={[styles.intentBadgeText, { color: badge.color }]}>{badge.label}</Text>
              </Animated.View>
            ) : null}
            {bossPopup ? <FloatingText key={bossPopup.id} text={bossPopup.text} color={bossPopup.color} left={50} top={22} size={34} /> : null}
          </SceneBanner>
        </Animated.View>

        <View style={[s.glassPanel, shielded ? { borderColor: campaignColors.shield } : null]}>
          <View style={styles.hpRow}>
            <Text style={[s.displayHeading, { flex: 1 }]}>{battle.boss.name}</Text>
            {shielded ? <Text style={[styles.tag, { color: campaignColors.shield, borderColor: campaignColors.shield }]}>Shielded</Text> : null}
            {battle.weakPoint ? <Text style={[styles.tag, { color: campaignColors.gold, borderColor: campaignColors.gold }]}>Weak point!</Text> : null}
            <Text style={styles.hpText}>{`${battle.bossHp}/${battle.boss.maxHp}`}</Text>
          </View>
          <AnimatedMeter
            value={battle.bossHp}
            max={battle.boss.maxHp}
            color={shielded ? campaignColors.shield : campaignColors.danger}
            ghost
            height={12}
            testID="campaign-boss-hp"
            accessibilityLabel={`${battle.bossHp} of ${battle.boss.maxHp}`}
          />
          <View style={[styles.hpRow, { marginTop: 14 }]}>
            <Text style={[s.displayHeading, { flex: 1 }]}>{view.state.heroName}</Text>
            <Text style={styles.hpText}>{`${battle.heroHp}/${battle.hero.maxHp}`}</Text>
          </View>
          <View>
            <AnimatedMeter
              value={battle.heroHp}
              max={battle.hero.maxHp}
              color={campaignColors.good}
              ghost
              height={12}
              testID="campaign-hero-hp"
              accessibilityLabel={`${battle.heroHp} of ${battle.hero.maxHp}`}
            />
            {heroPopup ? <FloatingText key={heroPopup.id} text={heroPopup.text} color={heroPopup.color} left={50} top={-60} size={24} /> : null}
          </View>
        </View>

        {battle.outcome === 'ongoing' ? (
          <>
            <Animated.View
              key={`intent-${battle.turn}`}
              entering={reduced ? undefined : FadeIn.duration(260)}
              style={[s.glassPanel, battle.bossIntent === 'slam' ? { borderColor: campaignColors.danger, backgroundColor: 'rgba(80,24,30,0.6)' } : null]}
            >
              <Text style={s.body} testID="campaign-boss-intent">
                {INTENT_TEXT[battle.bossIntent]}
              </Text>
              {battle.shieldTurns > 0 ? <Text style={s.muted}>Its shield blocks most damage. A special ability breaks it.</Text> : null}
            </Animated.View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
              {actions.map(({ action, label }) => {
                const usable = canUse(battle, action);
                return (
                  <CampaignButton
                    key={action}
                    testID={`campaign-action-${action}`}
                    onPress={() => act(action)}
                    disabled={!usable}
                    glow={hint === action}
                    haptic={action === 'defend' ? 'tap' : 'impact'}
                    accessibilityHint={hint === action ? 'Suggested move' : undefined}
                    label={label}
                    style={{ marginTop: 0, flexBasis: '47%', flexGrow: 1 }}
                  />
                );
              })}
            </View>
          </>
        ) : battle.outcome === 'won' ? (
          <Animated.View
            entering={reduced ? undefined : ZoomIn.springify().damping(14)}
            style={[s.glassPanel, { borderColor: campaignColors.gold }, glow(campaignColors.gold, 16, 0.5)]}
            testID="campaign-victory"
          >
            <Text style={[s.display, { color: campaignColors.gold, fontSize: 28 }]}>Victory!</Text>
            <Text style={s.body}>The corruption lifts from the Stone Guardian. You earn a Relic, and the first fragment of the Heart Crystal shines again.</Text>
            <CampaignButton testID="campaign-arena-leave" glow onPress={onLeave} label="Return to the kingdom" />
          </Animated.View>
        ) : (
          <Animated.View entering={reduced ? undefined : FadeInDown.duration(400)} style={s.glassPanel} testID="campaign-defeat">
            <Text style={s.displayHeading}>The Guardian holds… for now</Text>
            <Text style={s.body}>Nothing is lost. Watch for its slam, break its shield with your special, and try again whenever you like.</Text>
            <CampaignButton testID="campaign-arena-retry" glow onPress={retry} label="Try again" />
            <CampaignButton testID="campaign-arena-leave" variant="secondary" onPress={onLeave} label="Back to the kingdom" />
          </Animated.View>
        )}

        <View style={s.glassPanel} testID="campaign-battle-log">
          <Text style={s.kicker}>Battle log</Text>
          {battle.log.slice(-5).map((line, i, shown) => (
            <Animated.Text
              key={`${attempt}-${battle.log.length - shown.length + i}`}
              entering={reduced ? undefined : FadeInDown.duration(260)}
              style={[s.muted, i === shown.length - 1 ? { color: campaignColors.text } : null]}
            >
              {line}
            </Animated.Text>
          ))}
        </View>
      </Animated.ScrollView>

      {/* red vignette when the hero is hit */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, hurtStyle]}>
        <LinearGradient colors={['rgba(239,80,60,0.55)', 'rgba(239,80,60,0)', 'rgba(239,80,60,0)', 'rgba(239,80,60,0.55)']} style={StyleSheet.absoluteFill} />
      </Animated.View>

      {celebrating ? <Celebration title="Victory!" subtitle="+1 Relic · the Heart Crystal stirs" onDone={() => setCelebrating(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hpText: { color: campaignColors.text, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tag: { fontSize: 11, fontWeight: '800', borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  intentBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(17,13,34,0.8)',
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  intentBadgeText: { fontWeight: '900', fontSize: 13, letterSpacing: 0.5 },
});
