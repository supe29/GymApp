import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { EASE_IN_OUT, useCampaignMotion } from './motion';

/**
 * Gently bobs its child up and down — buildings and emblems that breathe.
 * `phase` (ms) staggers neighbours so they don't move in lockstep.
 */
export default function Float({ children, distance = 2.5, phase = 0, style }: { children: ReactNode; distance?: number; phase?: number; style?: StyleProp<ViewStyle> }) {
  const { reduced } = useCampaignMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      cancelAnimation(t);
      t.value = 0;
      return;
    }
    t.value = withDelay(phase, withRepeat(withTiming(1, { duration: 2200, easing: EASE_IN_OUT }), -1, true));
    return () => cancelAnimation(t);
  }, [reduced, phase, t]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(t.value, [0, 1], [distance, -distance]) }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
