import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import AmbientParticles, { type ParticlePreset } from './fx/AmbientParticles';
import { EASE_IN_OUT, useCampaignMotion } from './fx/motion';
import { campaignColors, campaignGradients, campaignStyles as s } from './theme';

export interface SceneBannerProps {
  source: ImageSourcePropType;
  /** Width ÷ height of the image; the banner takes this shape so nothing is cut off. */
  aspectRatio: number;
  title?: string;
  kicker?: string;
  /** 0–1 extra darkening, e.g. for a realm still in ruins. */
  dim?: number;
  /** A coloured wash over the art (e.g. the boss's shield). It breathes gently. */
  tint?: string | null;
  /** Living-painting particles drawn over the art. */
  particles?: ParticlePreset;
  particleCount?: number;
  /** Slow pan-and-zoom on the painting (on by default; off under reduced motion). */
  kenBurns?: boolean;
  /** The parent scroll offset, for a parallax header. */
  scrollY?: SharedValue<number>;
  accessibilityLabel: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/**
 * A painted scene that feels alive: the painting drifts slowly, particles
 * float over it, and a gradient fade at the bottom keeps the title readable.
 * Everything decorative is skipped under reduced motion.
 */
export default function SceneBanner({
  source,
  aspectRatio,
  title,
  kicker,
  dim = 0,
  tint,
  particles,
  particleCount,
  kenBurns = true,
  scrollY,
  accessibilityLabel,
  testID,
  style,
  children,
}: SceneBannerProps) {
  const { reduced } = useCampaignMotion();
  const drift = useSharedValue(0);
  const breathe = useSharedValue(0);

  useEffect(() => {
    if (!kenBurns || reduced) {
      cancelAnimation(drift);
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(withTiming(1, { duration: 18000, easing: EASE_IN_OUT }), -1, true);
    return () => cancelAnimation(drift);
  }, [kenBurns, reduced, drift]);

  useEffect(() => {
    if (!tint || reduced) {
      cancelAnimation(breathe);
      breathe.value = 0;
      return;
    }
    breathe.value = withRepeat(withTiming(1, { duration: 1100, easing: EASE_IN_OUT }), -1, true);
    return () => cancelAnimation(breathe);
  }, [tint, reduced, breathe]);

  const imageStyle = useAnimatedStyle(() => {
    const pull = scrollY ? interpolate(scrollY.value, [-200, 0], [1.35, 1], Extrapolation.CLAMP) : 1;
    const parallax = scrollY ? interpolate(scrollY.value, [0, 400], [0, 120], Extrapolation.CLAMP) : 0;
    return {
      transform: [
        { translateY: parallax },
        { translateX: interpolate(drift.value, [0, 1], [-6, 6]) },
        { scale: pull * interpolate(drift.value, [0, 1], [1.04, 1.1]) },
      ],
    };
  });
  const tintStyle = useAnimatedStyle(() => ({ opacity: interpolate(breathe.value, [0, 1], [0.65, 1]) }));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[{ width: '100%', aspectRatio, borderRadius: 16, overflow: 'hidden', backgroundColor: campaignColors.panel, justifyContent: 'flex-end' }, style]}
    >
      <Animated.Image source={source} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }, imageStyle]} />
      {particles ? <AmbientParticles preset={particles} count={particleCount} /> : null}
      {dim > 0 ? (
        <View
          testID={testID ? `${testID}-dim` : undefined}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: campaignColors.background, opacity: dim }]}
        />
      ) : null}
      {tint ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tint }, tintStyle]} /> : null}
      {title || kicker ? (
        <>
          <LinearGradient pointerEvents="none" colors={campaignGradients.bannerFade} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '65%' }} />
          <View style={{ padding: 16 }}>
            {kicker ? <Text style={[s.kicker, textShadow]}>{kicker}</Text> : null}
            {title ? <Text style={[s.title, { fontSize: 24 }, textShadow]}>{title}</Text> : null}
          </View>
        </>
      ) : null}
      {/* inner rim light */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,230,170,0.18)' }]} />
      {children}
    </View>
  );
}

const textShadow = { textShadowColor: 'rgba(0,0,0,0.85)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 };
