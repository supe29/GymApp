import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import NumberStepper from '../../components/NumberStepper';
import { colors } from '../../theme/theme';

export type ProgressionAction = 'increase_weight' | 'increase_reps' | 'hold';
export type ProgressionSuggestionStatus = 'pending' | 'accepted' | 'declined' | 'overridden';

export interface ProgressionSuggestionCardProps {
  exerciseId: string;
  exerciseName: string;
  action: ProgressionAction;
  suggestedWeightKg: number | null;
  suggestedReps: number | null;
  rationale: string;
  status?: ProgressionSuggestionStatus;
  onAccept: () => void;
  onDecline: () => void;
  onOverride: (overriddenWeightKg: number | null, overriddenReps: number | null) => void;
}

const ACTION_LABEL: Record<ProgressionAction, string> = {
  increase_weight: 'Increase weight',
  increase_reps: 'Increase reps',
  hold: 'Hold',
};

const WEIGHT_STEP_KG = 2.5;
const REPS_STEP = 1;

/**
 * FR-6.2/FR-6.3: one progression suggestion, always showing its
 * plain-language rationale (FR-6.3), with accept/decline/manual-override
 * (FR-6.2). Pure presentational — the parent screen owns all
 * progression_suggestions persistence. Overriding is always available
 * regardless of the suggested action (SR-4 constrains what the engine
 * itself may suggest, not the user's own manual choice).
 */
export default function ProgressionSuggestionCard({
  exerciseId,
  exerciseName,
  action,
  suggestedWeightKg,
  suggestedReps,
  rationale,
  status = 'pending',
  onAccept,
  onDecline,
  onOverride,
}: ProgressionSuggestionCardProps) {
  const [showOverride, setShowOverride] = useState(false);
  const [overrideWeightKg, setOverrideWeightKg] = useState(suggestedWeightKg ?? 0);
  const [overrideReps, setOverrideReps] = useState(suggestedReps ?? 0);

  function handleConfirmOverride() {
    onOverride(overrideWeightKg, overrideReps);
    setShowOverride(false);
  }

  return (
    <View testID={`progression-card-${exerciseId}`} style={styles.container}>
      <Text style={styles.exerciseName}>{exerciseName}</Text>
      <Text testID={`progression-card-${exerciseId}-action`} style={styles.actionLabel}>
        {ACTION_LABEL[action]}
        {suggestedWeightKg !== null ? ` — ${suggestedWeightKg}kg` : ''}
        {suggestedReps !== null ? ` × ${suggestedReps} reps` : ''}
      </Text>
      <Text testID={`progression-card-${exerciseId}-rationale`} style={styles.rationale}>
        {rationale}
      </Text>

      {status === 'pending' ? (
        showOverride ? (
          <View>
            <View style={styles.stepperRow}>
              <Text style={styles.stepperLabel}>Weight (kg)</Text>
              <NumberStepper
                testID={`progression-card-${exerciseId}-override-weight`}
                label="override weight"
                value={overrideWeightKg}
                onChange={(v) => setOverrideWeightKg(v ?? 0)}
                step={WEIGHT_STEP_KG}
              />
            </View>
            <View style={styles.stepperRow}>
              <Text style={styles.stepperLabel}>Reps</Text>
              <NumberStepper
                testID={`progression-card-${exerciseId}-override-reps`}
                label="override reps"
                value={overrideReps}
                onChange={(v) => setOverrideReps(v == null ? 0 : Math.round(v))}
                step={REPS_STEP}
              />
            </View>
            <Pressable
              testID={`progression-card-${exerciseId}-override-confirm`}
              style={styles.button}
              onPress={handleConfirmOverride}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>Confirm override</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.actionsRow}>
            <Pressable testID={`progression-card-${exerciseId}-accept`} style={styles.button} onPress={onAccept} accessibilityRole="button">
              <Text style={styles.buttonText}>Accept</Text>
            </Pressable>
            <Pressable
              testID={`progression-card-${exerciseId}-decline`}
              style={[styles.button, styles.buttonSecondary]}
              onPress={onDecline}
              accessibilityRole="button"
            >
              <Text style={[styles.buttonText, styles.buttonSecondaryText]}>Decline</Text>
            </Pressable>
            <Pressable
              testID={`progression-card-${exerciseId}-override-toggle`}
              style={[styles.button, styles.buttonSecondary]}
              onPress={() => setShowOverride(true)}
              accessibilityRole="button"
            >
              <Text style={[styles.buttonText, styles.buttonSecondaryText]}>Override</Text>
            </Pressable>
          </View>
        )
      ) : (
        <Text testID={`progression-card-${exerciseId}-resolved`} style={styles.resolvedText}>
          {status === 'accepted' ? 'Accepted' : status === 'declined' ? 'Declined' : 'Overridden'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
  },
  exerciseName: { fontSize: 16, fontWeight: '800', color: colors.text },
  actionLabel: { fontSize: 14, fontWeight: '700', color: colors.accent, marginTop: 4 },
  rationale: { fontSize: 13, color: colors.muted, marginTop: 6, marginBottom: 10, lineHeight: 18 },
  actionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  button: { backgroundColor: colors.accent, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18, marginTop: 6 },
  buttonSecondary: { backgroundColor: colors.cardStrong, borderWidth: 1, borderColor: colors.borderStrong },
  buttonText: { color: colors.accentInk, fontWeight: '800', fontSize: 13 },
  buttonSecondaryText: { color: colors.text },
  stepperRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  stepperLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  resolvedText: { fontSize: 13, color: colors.success, fontWeight: '700' },
});
