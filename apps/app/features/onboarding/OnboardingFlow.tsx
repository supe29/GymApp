import type { GymSupabaseClient } from 'api-client';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import NutritionTargetsScreen from '../plan/NutritionTargetsScreen';
import WorkoutPlanScreen from '../plan/WorkoutPlanScreen';
import ProfileSetupFlow from '../profile/ProfileSetupFlow';
import { colors } from '../../theme/theme';

export interface OnboardingFlowProps {
  client?: GymSupabaseClient;
  userId: string;
  onComplete?: () => void;
}

type OnboardingStep = 'profile' | 'plan' | 'targets';

/**
 * Phase 11/UX-1: the end-to-end onboarding sequence (spec.md flow 2.1),
 * composing already-built screens verbatim — no screen is modified to make
 * this work. `ProfileSetupFlow` already includes the mandatory disclaimer
 * acknowledgment as its own final internal step before the profile is even
 * persisted (AC-14), so this flow never renders `DisclaimerScreen` itself.
 * One-time: gated by `AppNavigator.tsx`'s profile-existence check, never
 * re-entered — later edits go through `EditProfileScreen`/
 * `RegeneratePlanPrompt` (FR-1.3).
 */
export default function OnboardingFlow({ client, userId, onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState<OnboardingStep>('profile');

  if (step === 'profile') {
    return (
      <OnboardingFrame>
        <ProfileSetupFlow client={client} userId={userId} onComplete={() => setStep('plan')} />
      </OnboardingFrame>
    );
  }

  if (step === 'plan') {
    return (
      <OnboardingFrame>
        <WorkoutPlanScreen client={client} userId={userId} onPlanRegenerated={() => setStep('targets')} />
      </OnboardingFrame>
    );
  }

  return (
    <OnboardingFrame>
      <NutritionTargetsScreen client={client} userId={userId} onTargetsRegenerated={() => onComplete?.()} />
    </OnboardingFrame>
  );
}

/**
 * Onboarding renders outside every navigator, so nothing else gives it a
 * header or safe-area padding. Without this frame, the top of each step sat
 * under the iPhone notch/Dynamic Island and the keyboard covered the inputs.
 */
function OnboardingFrame({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
});
