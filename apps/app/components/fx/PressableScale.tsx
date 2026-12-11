import { Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptic as playHaptic, type HapticKind } from './haptics';
import { SPRING, useMotion } from './motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** How far it shrinks while held (0–1). */
  pressedScale?: number;
  /** Haptic on press; `null` for none. */
  haptic?: HapticKind | null;
}

/**
 * A Pressable that gives under the finger with a spring and a light tap —
 * Campaign and workout-session buttons use it. Props (testID, accessibility,
 * disabled) pass straight through.
 */
export default function PressableScale({ style, pressedScale = 0.96, haptic = 'tap', onPressIn, onPressOut, onPress, disabled, ...rest }: PressableScaleProps) {
  const { reduced } = useMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e: GestureResponderEvent) => {
        if (!reduced && !disabled) scale.value = withSpring(pressedScale, SPRING);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        scale.value = withSpring(1, SPRING);
        onPressOut?.(e);
      }}
      onPress={(e: GestureResponderEvent) => {
        if (haptic && !disabled) playHaptic(haptic);
        onPress?.(e);
      }}
      style={[style, animated]}
    />
  );
}
