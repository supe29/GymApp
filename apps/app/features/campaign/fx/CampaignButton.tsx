import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';

import { campaignGradients, campaignStyles as s, glow as glowShadow } from '../theme';
import GlowPulse from './GlowPulse';
import type { CampaignHaptic } from './haptics';
import PressableScale from './PressableScale';

export interface CampaignButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  /** Breathing halo — "this is the thing to press". */
  glow?: boolean;
  haptic?: CampaignHaptic | null;
  testID?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  style?: StyleProp<ViewStyle>;
}

/**
 * The Campaign's gold call-to-action: a gradient plate that springs under the
 * finger. Secondary is a gold outline. Same press/disabled semantics as the
 * plain Pressable it replaces.
 */
export default function CampaignButton({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
  glow = false,
  haptic = 'tap',
  testID,
  accessibilityHint,
  accessibilityState,
  style,
}: CampaignButtonProps) {
  const primary = variant === 'primary';
  const button = (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState ?? { disabled }}
      style={[
        primary ? s.button : s.secondaryButton,
        { overflow: 'hidden' },
        primary ? { backgroundColor: 'transparent' } : null,
        primary && !disabled ? glowShadow('#e8b64c', 10, 0.45) : null,
        glow ? { marginTop: 0 } : null,
        glow ? null : style,
      ]}
    >
      {primary ? (
        <>
          <LinearGradient colors={disabled ? campaignGradients.goldDisabled : campaignGradients.gold} style={StyleSheet.absoluteFill} />
          {/* top sheen */}
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '45%', backgroundColor: 'rgba(255,255,255,0.18)' }} />
        </>
      ) : null}
      <Text style={primary ? s.buttonText : s.secondaryButtonText}>{label}</Text>
    </PressableScale>
  );
  if (!glow) return button;
  return (
    <GlowPulse active={!disabled} radius={10} style={[{ marginTop: 14 }, style]}>
      {button}
    </GlowPulse>
  );
}
