import { useEffect } from 'react';
import { Text } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useCampaignMotion } from './motion';

export interface FloatingTextProps {
  text: string;
  color: string;
  /** Horizontal position inside the parent, 0–100 %. */
  left?: number;
  /** Vertical start inside the parent, 0–100 %. */
  top?: number;
  size?: number;
}

/**
 * A damage / heal number that pops, rises and fades. Re-mount it (change its
 * key) to play it again. Hidden from screen readers; the HP text says it.
 */
export default function FloatingText({ text, color, left = 50, top = 40, size = 28 }: FloatingTextProps) {
  const { reduced } = useCampaignMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: reduced ? 600 : 1100, easing: Easing.out(Easing.cubic) });
  }, [t, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.7, 1], [0, 1, 1, 0]),
    transform: reduced
      ? []
      : [{ translateY: interpolate(t.value, [0, 1], [0, -56]) }, { scale: interpolate(t.value, [0, 0.15, 0.3, 1], [0.4, 1.35, 1, 0.9]) }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[{ position: 'absolute', left: `${left}%`, top: `${top}%`, marginLeft: -60, width: 120, alignItems: 'center' }, style]}
    >
      <Text style={{ color, fontSize: size, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.85)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 }}>
        {text}
      </Text>
    </Animated.View>
  );
}
