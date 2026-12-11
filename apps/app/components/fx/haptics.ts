import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type HapticKind = 'tap' | 'impact' | 'success' | 'warning';

/**
 * Feedback you can feel — never sound (haptics-only decision).
 * A no-op on web; failures (no motor, OS setting off) are ignored.
 */
export function haptic(kind: HapticKind): void {
  if (Platform.OS === 'web') return;
  let pending: Promise<void> | undefined;
  switch (kind) {
    case 'tap':
      pending = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      break;
    case 'impact':
      pending = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      break;
    case 'success':
      pending = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      break;
    case 'warning':
      pending = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      break;
  }
  pending?.catch(() => {});
}
