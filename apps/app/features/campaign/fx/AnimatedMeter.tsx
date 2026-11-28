import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { campaignColors } from '../theme';
import { SOFT_SPRING, useCampaignMotion } from './motion';

export interface AnimatedMeterProps {
  value: number;
  max: number;
  /** Fill colour; a lighter tint of it is used for the gradient highlight. */
  color?: string;
  height?: number;
  /** A pale trail that lingers where the value used to be (HP loss). */
  ghost?: boolean;
  /** A light sweep across the fill (full / ready). */
  shimmer?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const clamp = (r: number) => (Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : 0);

/**
 * A progress / health bar whose fill springs to its new value instead of
 * jumping. Purely visual: the value shown is always the one passed in.
 */
export default function AnimatedMeter({
  value,
  max,
  color = campaignColors.gold,
  height = 8,
  ghost = false,
  shimmer = false,
  testID,
  accessibilityLabel,
  style,
}: AnimatedMeterProps) {
  const { reduced } = useCampaignMotion();
  const ratio = clamp(max > 0 ? value / max : 0);
  const [trackW, setTrackW] = useState(0);
  const fill = useSharedValue(ratio);
  const trail = useSharedValue(ratio);
  const sweep = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      fill.value = ratio;
      trail.value = ratio;
      return;
    }
    fill.value = withSpring(ratio, SOFT_SPRING);
    trail.value = ratio < trail.value ? withDelay(380, withTiming(ratio, { duration: 520, easing: Easing.out(Easing.quad) })) : ratio;
  }, [ratio, reduced, fill, trail]);

  useEffect(() => {
    if (!shimmer || reduced) {
      cancelAnimation(sweep);
      sweep.value = 0;
      return;
    }
    sweep.value = withRepeat(withDelay(900, withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) })), -1, false);
    return () => cancelAnimation(sweep);
  }, [shimmer, reduced, sweep]);

  const fillStyle = useAnimatedStyle(() => ({ width: trackW * fill.value }));
  const trailStyle = useAnimatedStyle(() => ({ width: trackW * trail.value }));
  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -60 + sweep.value * (trackW + 60) }] }));

  const onLayout = (e: LayoutChangeEvent) => setTrackW(e.nativeEvent.layout.width);

  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={[{ height, borderRadius: height / 2, backgroundColor: 'rgba(58,47,99,0.9)', overflow: 'hidden', marginTop: 8 }, style]}
    >
      {ghost ? (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.45)', borderRadius: height / 2 }, trailStyle]} />
      ) : null}
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: height / 2, overflow: 'hidden' }, fillStyle]}>
        <LinearGradient
          colors={[lighten(color), color]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
      {shimmer && !reduced ? (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, width: 60 }, sweepStyle]}>
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ flex: 1 }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Mix a #rrggbb colour 35% toward white for the top of the gradient. */
export function lighten(hex: string, amount = 0.35): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (shift: number) => {
    const c = (n >> shift) & 255;
    return Math.round(c + (255 - c) * amount)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}
