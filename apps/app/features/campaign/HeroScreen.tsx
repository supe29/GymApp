import { COMPANIONS, formatWeight, heroClassInfo, heroStats, type CompanionKey, type UnitPreference } from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { CampaignView } from './campaignData';
import AnimatedMeter from './fx/AnimatedMeter';
import Celebration from './fx/Celebration';
import CountUp from './fx/CountUp';
import Float from './fx/Float';
import GlowPulse from './fx/GlowPulse';
import { staggerIn, useCampaignMotion } from './fx/motion';
import PressableScale from './fx/PressableScale';
import { campaignColors, campaignGradients, campaignStyles as s, glow } from './theme';

export interface HeroScreenProps {
  view: CampaignView;
  unitPreference: UnitPreference;
  onChooseCompanion: (companion: CompanionKey | null) => void;
}

const COMPANION_COLOR: Record<CompanionKey, string> = {
  emberling: '#ff8a4a',
  skywhisp: '#7fb2ff',
  mossling: '#6fcf8a',
};

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <CountUp value={value} style={styles.statValue} />
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/**
 * FR-10.6/FR-10.7: the hero, their abilities and stats, the companion
 * taken into battle, and the Hall of Records — the user's own PRs, with
 * context, never compared with anyone else.
 */
export default function HeroScreen({ view, unitPreference, onChooseCompanion }: HeroScreenProps) {
  const { reduced } = useCampaignMotion();
  const info = heroClassInfo(view.state.heroClass);
  const stats = heroStats(view.hero.level, view.stages);
  const records = [...view.records].sort((a, b) => b.achievedAt.localeCompare(a.achievedAt)).slice(0, 20);

  // Celebrate a level gained while this screen is open (after a reload).
  const lastLevel = useRef(view.hero.level);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  useEffect(() => {
    if (view.hero.level > lastLevel.current) setLevelUp(view.hero.level);
    lastLevel.current = view.hero.level;
  }, [view.hero.level]);

  let order = 0;
  const next = () => staggerIn(order++, reduced);

  return (
    <View style={s.screen}>
      <LinearGradient colors={campaignGradients.sky} style={StyleSheet.absoluteFill} />
      <Animated.ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} testID="campaign-hero">
        <Animated.View entering={next()} style={{ alignItems: 'center', marginTop: 8 }}>
          <Float distance={3}>
            <GlowPulse active radius={48} spread={6}>
              <LinearGradient colors={campaignGradients.gold} style={[styles.portrait, glow(campaignColors.gold, 18, 0.55)]}>
                <Text style={styles.portraitText}>{info.name.charAt(0)}</Text>
              </LinearGradient>
            </GlowPulse>
          </Float>
          <Text style={[s.kicker, { marginTop: 14 }]}>{info.name}</Text>
          <Text style={[s.title, { fontSize: 28, textAlign: 'center' }]}>{view.state.heroName}</Text>
          <Text style={[s.muted, { textAlign: 'center' }]}>{info.fantasy}</Text>
        </Animated.View>

        <Animated.View entering={next()} style={s.glassPanel}>
          <CountUp value={view.hero.level} format={(n) => `Level ${n}`} style={s.displayHeading} testID="campaign-hero-level" />
          {view.hero.levelSpan > 0 ? (
            <>
              <AnimatedMeter value={view.hero.intoLevel} max={view.hero.levelSpan} height={10} shimmer />
              <Text style={s.muted}>{`${view.hero.intoLevel}/${view.hero.levelSpan} XP to the next level`}</Text>
            </>
          ) : null}
          <View style={styles.statRow} testID="campaign-hero-stats" accessibilityLabel={`Health ${stats.maxHp} · Attack ${stats.attack} · Defence ${stats.defense}`}>
            <Stat label="Health" value={stats.maxHp} />
            <Stat label="Attack" value={stats.attack} />
            <Stat label="Defence" value={stats.defense} />
          </View>
          <Text style={s.muted}>Restored buildings make your hero stronger: Emberforge sharpens attack, Titanhold hardens defence.</Text>
        </Animated.View>

        <Animated.View entering={next()} style={s.glassPanel}>
          <Text style={s.kicker}>Abilities</Text>
          {info.abilities.map((a, i) => (
            <View key={a.key} style={styles.ability}>
              <View style={[styles.abilityGem, { backgroundColor: [campaignColors.gold, campaignColors.shield, campaignColors.danger][i % 3] }]} />
              <View style={{ flex: 1 }}>
                <Text style={s.heading}>{a.name}</Text>
                <Text style={s.muted}>{a.description}</Text>
              </View>
            </View>
          ))}
        </Animated.View>

        <Animated.View entering={next()} style={s.glassPanel} testID="campaign-companions">
          <Text style={s.kicker}>Companions</Text>
          {COMPANIONS.map((c) => {
            const unlocked = view.companions.includes(c.key);
            const chosen = view.state.companion === c.key;
            const color = COMPANION_COLOR[c.key] ?? campaignColors.gold;
            return (
              <PressableScale
                key={c.key}
                testID={`campaign-companion-${c.key}`}
                disabled={!unlocked}
                haptic={unlocked ? 'tap' : null}
                onPress={() => onChooseCompanion(chosen ? null : c.key)}
                accessibilityRole="button"
                accessibilityState={{ disabled: !unlocked, selected: chosen }}
                style={[
                  styles.companion,
                  { borderColor: chosen ? campaignColors.gold : campaignColors.panelBorder, opacity: unlocked ? 1 : 0.55 },
                  chosen ? glow(campaignColors.gold, 10, 0.45) : null,
                ]}
              >
                <Float distance={unlocked ? 2 : 0} phase={c.key.length * 200}>
                  <View style={[styles.companionOrb, { backgroundColor: unlocked ? color : campaignColors.locked }, unlocked ? glow(color, 8, 0.8) : null]}>
                    <Text style={styles.companionOrbText}>{unlocked ? c.name.charAt(0) : '🔒'}</Text>
                  </View>
                </Float>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[s.heading, chosen ? { color: campaignColors.gold } : null]}>{`${c.name}${chosen ? ' · in your party' : ''}`}</Text>
                  <Text style={s.muted}>{unlocked ? `${c.personality} ${c.abilityName}: ${c.abilityDescription}` : `Locked — ${c.unlockHint}`}</Text>
                </View>
              </PressableScale>
            );
          })}
        </Animated.View>

        <Animated.View entering={next()} style={s.glassPanel} testID="campaign-hall-of-records">
          <Text style={s.kicker}>Hall of Records</Text>
          {records.length === 0 ? (
            <Text style={s.muted}>Your personal records will be displayed here as artifacts. They come from your normal training — never test a max to fill this hall.</Text>
          ) : (
            records.map((r, i) => (
              <Animated.View key={r.id} entering={staggerIn(i, reduced)} style={styles.record}>
                <Text style={styles.recordGem}>✦</Text>
                <Text style={[s.body, { marginTop: 0, flex: 1 }]} testID={`campaign-record-${r.id}`}>
                  {`${r.exerciseName}: ${r.repCount} × ${formatWeight(r.weightKg, unitPreference)}`}
                </Text>
              </Animated.View>
            ))
          )}
        </Animated.View>
      </Animated.ScrollView>
      {levelUp !== null ? <Celebration title={`Level ${levelUp}!`} subtitle="Your hero grows stronger" onDone={() => setLevelUp(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  portrait: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff3cf' },
  portraitText: { color: '#2a1d00', fontSize: 44, fontFamily: 'Cinzel_700Bold' },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(17,13,34,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(232,182,76,0.2)',
  },
  statValue: { color: campaignColors.gold, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: campaignColors.muted, fontSize: 11, marginTop: 2 },
  ability: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 10 },
  abilityGem: { width: 10, height: 10, borderRadius: 2, transform: [{ rotate: '45deg' }], marginTop: 5, marginRight: 10 },
  companion: { marginTop: 8, padding: 10, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(17,13,34,0.35)' },
  companionOrb: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  companionOrbText: { color: '#1b1430', fontWeight: '900', fontSize: 16 },
  record: { flexDirection: 'row', alignItems: 'center', marginTop: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(58,47,99,0.6)' },
  recordGem: { color: '#c59bff', marginRight: 8, fontSize: 14 },
});
