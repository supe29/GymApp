import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { campaignColors, campaignStyles as s } from '../theme';
import AmbientParticles from './AmbientParticles';
import { campaignHaptic } from './haptics';
import { useCampaignMotion } from './motion';

export interface CelebrationProps {
  title: string;
  subtitle?: string;
  /** Called when the moment has passed (≈1.8 s, or 2.4 s with reduced motion). */
  onDone?: () => void;
  testID?: string;
}

const RAYS = 12;

/**
 * The big moment — a building restored, a level gained, the boss beaten.
 * Light rays turn behind a title that pops in over a burst of sparks, with a
 * success haptic. Never blocks: it sits over the screen without taking
 * touches, then fades away by itself. Under reduced motion it is a calm
 * banner that fades out.
 */
export default function Celebration({ title, subtitle, onDone, testID = 'campaign-celebration' }: CelebrationProps) {
  const { reduced } = useCampaignMotion();
  const life = useSharedValue(0);
  const spin = useSharedValue(0);

  useEffect(() => {
    campaignHaptic('success');
    const total = reduced ? 2400 : 1800;
    life.value = withSequence(
      withTiming(1, { duration: reduced ? 200 : 320, easing: Easing.out(Easing.back(1.8)) }),
      withDelay(total - 700, withTiming(2, { duration: 380 })),
    );
    const done = setTimeout(() => onDone?.(), total);
    if (!reduced) spin.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.linear }), -1, false);
    return () => clearTimeout(done);
    // A celebration plays once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const backdrop = useAnimatedStyle(() => ({ opacity: interpolate(life.value, [0, 1, 2], [0, 1, 0]) }));
  const rays = useAnimatedStyle(() => ({
    opacity: interpolate(life.value, [0, 1, 2], [0, 0.85, 0]),
    transform: [{ rotate: `${spin.value * 360}deg` }, { scale: interpolate(life.value, [0, 1, 2], [0.3, 1, 1.25]) }],
  }));
  const badge = useAnimatedStyle(() => ({
    opacity: interpolate(life.value, [0, 0.4, 1, 1.6, 2], [0, 1, 1, 1, 0]),
    transform: reduced ? [] : [{ scale: interpolate(life.value, [0, 1, 2], [0.5, 1, 0.92]) }],
  }));

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={testID} accessibilityLiveRegion="polite">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12,8,28,0.55)' }, backdrop]} />
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        {!reduced ? (
          <Animated.View style={[{ position: 'absolute', width: 520, height: 520, alignItems: 'center', justifyContent: 'center' }, rays]}>
            {Array.from({ length: RAYS }, (_, i) => (
              <View
                key={i}
                style={{ position: 'absolute', width: 34, height: 520, transform: [{ rotate: `${(360 / RAYS) * i}deg` }], alignItems: 'center' }}
              >
                <LinearGradient
                  colors={['rgba(255,224,138,0)', 'rgba(255,224,138,0.32)', 'rgba(255,224,138,0)']}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 0.5 }}
                  style={{ width: '100%', height: '50%' }}
                />
              </View>
            ))}
          </Animated.View>
        ) : null}
        {!reduced ? <AmbientParticles preset="celebration" count={22} once /> : null}
        <Animated.View style={[{ alignItems: 'center', paddingHorizontal: 28, paddingVertical: 18, borderRadius: 18, overflow: 'hidden' }, badge]}>
          <LinearGradient colors={['#3d2d6e', '#241c40']} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { borderRadius: 18, borderWidth: 1.5, borderColor: campaignColors.gold }]} />
          <Text style={[s.display, { fontSize: 26, color: campaignColors.gold, textAlign: 'center' }]}>{title}</Text>
          {subtitle ? <Text style={[s.muted, { textAlign: 'center', color: campaignColors.text }]}>{subtitle}</Text> : null}
        </Animated.View>
      </View>
    </View>
  );
}
