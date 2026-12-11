import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';

import type { HapticKind } from '../fx/haptics';
import PressableScale from '../fx/PressableScale';
import { colors, glow, gradients, ui as s } from '../../theme/theme';

export interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  /** 'sm' is a compact 40px button for in-card actions. */
  size?: 'md' | 'sm';
  disabled?: boolean;
  icon?: ReactNode;
  haptic?: HapticKind | null;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  style?: StyleProp<ViewStyle>;
}

/**
 * The app's call to action: a lime gradient plate that springs under the
 * finger (primary), or a glass outline (secondary).
 */
export default function AppButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  icon,
  haptic = 'tap',
  testID,
  accessibilityLabel,
  accessibilityState,
  style,
}: AppButtonProps) {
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
      style={[
        primary ? s.primaryButton : s.secondaryButton,
        variant === 'ghost' && styles.ghost,
        variant === 'danger' && styles.danger,
        size === 'sm' && styles.small,
        primary && !disabled ? glow() : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {primary ? (
        <>
          <LinearGradient colors={gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={styles.sheen} />
        </>
      ) : null}
      {icon}
      <Text
        style={[
          primary ? s.primaryButtonText : s.secondaryButtonText,
          variant === 'ghost' && { color: colors.accent },
          variant === 'danger' && { color: colors.danger },
          size === 'sm' && styles.smallText,
        ]}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  sheen: { position: 'absolute', top: 0, left: 0, right: 0, height: '45%', backgroundColor: 'rgba(255,255,255,0.18)' },
  disabled: { opacity: 0.55, backgroundColor: colors.cardStrong },
  ghost: { backgroundColor: 'transparent', borderColor: 'rgba(198,255,61,0.35)' },
  danger: { backgroundColor: colors.dangerDim, borderColor: 'rgba(255,92,92,0.35)' },
  small: { height: 40, borderRadius: 12, paddingHorizontal: 14 },
  smallText: { fontSize: 13 },
});
