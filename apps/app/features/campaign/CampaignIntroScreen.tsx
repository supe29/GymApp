import { HERO_CLASSES, type HeroClass } from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { ART_RATIO, CAMPAIGN_ART } from './art';
import CampaignButton from './fx/CampaignButton';
import GlowPulse from './fx/GlowPulse';
import { staggerIn, useCampaignMotion } from './fx/motion';
import PressableScale from './fx/PressableScale';
import SceneBanner from './SceneBanner';
import { campaignColors, campaignGradients, campaignStyles as s, glow } from './theme';

const CLASS_COLOR: Record<HeroClass, string> = { knight: '#e8b64c', mage: '#b48cff', ranger: '#6fcf8a' };

const PROMISES = [
  'Only your plan earns rewards — extra sets or extra workouts never earn more.',
  'Rest days count. Missing days never takes anything away.',
  'Battles are won in the game, never by training harder.',
  'You can turn the Campaign off any time in Profile.',
];

export interface CampaignIntroScreenProps {
  /** Set when the user turned the Campaign off earlier: their hero is kept. */
  returning?: { heroName: string; heroClass: HeroClass } | null;
  onStart: (heroName: string, heroClass: HeroClass) => Promise<string | null>;
}

/**
 * FR-10.10: opt-in. The story hook, then a hero name and class. Nothing
 * here changes the user's plan, and the Campaign can be turned off any
 * time in Profile (UX-10).
 */
export default function CampaignIntroScreen({ returning, onStart }: CampaignIntroScreenProps) {
  const [name, setName] = useState(returning?.heroName ?? '');
  const [heroClass, setHeroClass] = useState<HeroClass>(returning?.heroClass ?? 'knight');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();
  const valid = trimmed.length >= 1 && trimmed.length <= 24;
  const { reduced } = useCampaignMotion();
  const [focused, setFocused] = useState(false);

  async function handleStart() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    const failure = await onStart(trimmed, heroClass);
    if (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <View style={s.screen}>
    <LinearGradient colors={campaignGradients.sky} style={StyleSheet.absoluteFill} />
    <Animated.ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} testID="campaign-intro">
      <SceneBanner
        particles="kingdom"
        particleCount={18}
        source={CAMPAIGN_ART.kingdom}
        aspectRatio={ART_RATIO.kingdom}
        kicker="Campaign"
        title="Kingdom Reborn"
        accessibilityLabel="The restored kingdom: a castle, a forge, a training arena and a crystal sanctuary"
        testID="campaign-banner-intro"
      />
      <Animated.Text entering={staggerIn(0, reduced)} style={[s.body, { fontSize: 15, lineHeight: 22 }]}>
        A corruption has shattered the Heart Crystal and left the kingdom in ruins. You are its Guardian.
      </Animated.Text>
      <Animated.Text entering={staggerIn(1, reduced)} style={s.body}>
        Your planned workouts rebuild the Emberforge, Skyreach and Titanhold. Your planned rest makes Everbloom grow. Spend what you
        earn to restore buildings, find companions and face the Stone Guardian.
      </Animated.Text>
      <SceneBanner
        particles="everbloom"
        particleCount={10}
        source={CAMPAIGN_ART.realmsMap}
        aspectRatio={ART_RATIO.realmsMap}
        style={{ marginTop: 12 }}
        accessibilityLabel="The four realms: Emberforge, Skyreach, Titanhold and Everbloom, joined by bridges around the Heart Crystal"
        testID="campaign-banner-realms"
      />
      <Animated.View entering={staggerIn(2, reduced)} style={s.glassPanel}>
        <Text style={s.displayHeading}>The Guardian’s promise</Text>
        {PROMISES.map((line, i) => (
          <Animated.View key={line} entering={staggerIn(3 + i, reduced)} style={{ flexDirection: 'row', marginTop: 6 }}>
            <Text style={{ color: campaignColors.gold, marginRight: 8 }}>✦</Text>
            <Text style={[s.muted, { marginTop: 0, flex: 1 }]}>{line}</Text>
          </Animated.View>
        ))}
      </Animated.View>

      <Animated.View entering={staggerIn(4, reduced)} style={s.glassPanel}>
        <Text style={s.displayHeading}>{returning ? 'Welcome back, Guardian' : 'Name your hero'}</Text>
        <TextInput
          testID="campaign-hero-name"
          value={name}
          onChangeText={setName}
          maxLength={24}
          placeholder="Hero name"
          placeholderTextColor={campaignColors.locked}
          accessibilityLabel="Hero name"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            {
              marginTop: 10,
              borderWidth: 1,
              borderColor: focused ? campaignColors.gold : campaignColors.panelBorder,
              borderRadius: 10,
              padding: 12,
              fontSize: 16,
              color: campaignColors.text,
              backgroundColor: 'rgba(17,13,34,0.55)',
            },
            focused ? glow(campaignColors.gold, 8, 0.4) : null,
          ]}
        />
        <Text style={[s.displayHeading, { marginTop: 16 }]}>Choose a class</Text>
        <Text style={s.muted}>Every class is equally strong; they just play differently.</Text>
        {HERO_CLASSES.map((c) => {
          const selected = c.key === heroClass;
          const color = CLASS_COLOR[c.key] ?? campaignColors.gold;
          return (
            <GlowPulse key={c.key} active={selected} color={color} radius={12} spread={3} style={{ marginTop: 10 }}>
              <PressableScale
                testID={`campaign-class-${c.key}`}
                onPress={() => setHeroClass(c.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={{
                  padding: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderColor: selected ? color : campaignColors.panelBorder,
                  backgroundColor: selected ? 'rgba(52,41,95,0.95)' : 'rgba(17,13,34,0.45)',
                }}
              >
                <LinearGradient colors={[color, `${color}66`]} style={[styles.classSigil, selected ? glow(color, 10, 0.8) : null]}>
                  <Text style={styles.classSigilText}>{c.name.charAt(0)}</Text>
                </LinearGradient>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[s.displayHeading, selected ? { color } : null]}>{c.name}</Text>
                  <Text style={s.muted}>{c.fantasy}</Text>
                  <Text style={[s.muted, { color: campaignColors.text, fontSize: 12 }]}>{c.abilities.map((a) => a.name).join(' · ')}</Text>
                </View>
              </PressableScale>
            </GlowPulse>
          );
        })}
        {error ? (
          <Text testID="campaign-intro-error" style={s.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <CampaignButton
          testID="campaign-start"
          onPress={handleStart}
          disabled={!valid || busy}
          glow={valid && !busy}
          haptic={valid ? 'success' : null}
          label={busy ? 'Opening the gates…' : returning ? 'Return to the kingdom' : 'Begin the Campaign'}
        />
      </Animated.View>
    </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  classSigil: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  classSigilText: { color: '#1b1430', fontSize: 20, fontFamily: 'Cinzel_700Bold' },
});
