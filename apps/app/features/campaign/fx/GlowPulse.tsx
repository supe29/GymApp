import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { campaignColors } from '../theme';
import { EASE_IN_OUT, useCampaignMotion } from './motion';

export interface GlowPulseProps {
  active: boolean;
  color?: string;
  /** Corner radius of the halo; match the child. */
  radius?: number;
  /** How far the halo extends past the child (px). */
  spread?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * A soft halo that breathes behind its child — "this is ready" without
 * words. With reduced motion it is a steady glow.
 */
export default function GlowPulse({ active, color = campaignColors.gold, radius = 12, spread = 6, style, children }: GlowPulseProps) {
  const { reduced } = useCampaignMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(t);
      t.value = active ? 0.6 : 0;
      return;
    }
    t.value = withRepeat(withTiming(1, { duration: 1300, easing: EASE_IN_OUT }), -1, true);
    return () => cancelAnimation(t);
  }, [active, reduced, t]);

  const halo = useAnimatedStyle(() => ({
    opacity: active ? interpolate(t.value, [0, 1], [0.25, 0.75]) : 0,
    transform: [{ scale: interpolate(t.value, [0, 1], [0.97, 1.04]) }],
  }));

  return (
    <View style={style}>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: -spread,
            left: -spread,
            right: -spread,
            bottom: -spread,
            borderRadius: radius + spread,
            backgroundColor: `${color}33`,
            borderWidth: 1.5,
            borderColor: color,
            shadowColor: color,
            shadowOpacity: 0.9,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 0 },
          },
          halo,
        ]}
      />
      {children}
    </View>
  );
}
