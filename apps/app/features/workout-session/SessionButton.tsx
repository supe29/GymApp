import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';

import type { HapticKind } from '../../components/fx/haptics';
import PressableScale from '../../components/fx/PressableScale';
import { sessionColors, sessionGlow, sessionGradients, sessionStyles as s } from './sessionTheme';

export interface SessionButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  icon?: ReactNode;
  haptic?: HapticKind | null;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  style?: StyleProp<ViewStyle>;
}

/**
 * The session's call to action: a lime gradient plate that springs under the
 * finger (primary), or a glass outline (secondary).
 */
export default function SessionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  icon,
  haptic = 'tap',
  testID,
  accessibilityLabel,
  accessibilityState,
  style,
}: SessionButtonProps) {
  const primary = variant === 'primary';
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState ?? { disabled }}
      style={[primary ? s.primaryButton : s.secondaryButton, primary && !disabled ? sessionGlow() : null, disabled ? styles.disabled : null, style]}
    >
      {primary ? (
        <>
          <LinearGradient colors={sessionGradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={styles.sheen} />
        </>
      ) : null}
      {icon}
      <Text style={primary ? s.primaryButtonText : s.secondaryButtonText}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sheen: { position: 'absolute', top: 0, left: 0, right: 0, height: '45%', backgroundColor: 'rgba(255,255,255,0.18)' },
  disabled: { opacity: 0.55, backgroundColor: sessionColors.cardStrong },
});
