import { formatWeight, type UnitPreference } from 'core';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/theme';

export interface NewPersonalRecordCardProps {
  exerciseName: string;
  repCount: number;
  weightKg: number;
  estimatedOneRm: number;
  unitPreference: UnitPreference;
}

/** FR-8.2/AC-11: visibly flags a newly-derived PR, shown in the post-session review step. */
export default function NewPersonalRecordCard({
  exerciseName,
  repCount,
  weightKg,
  estimatedOneRm,
  unitPreference,
}: NewPersonalRecordCardProps) {
  return (
    <View
      style={styles.container}
      testID={`new-pr-card-${exerciseName}-${repCount}`}
      accessibilityRole="alert"
    >
      <Text style={styles.badge}>New Personal Record!</Text>
      <Text style={styles.title}>{exerciseName}</Text>
      <Text style={styles.detail}>
        {repCount}-rep PR: {formatWeight(weightKg, unitPreference)}
      </Text>
      <Text style={styles.subtle}>Estimated 1RM: {formatWeight(estimatedOneRm, unitPreference)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.warnDim,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,181,71,0.35)',
  },
  badge: { color: colors.warn, fontWeight: '800', fontSize: 11, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1.2 },
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  detail: { fontSize: 15, marginTop: 4, color: colors.text, fontWeight: '700' },
  subtle: { fontSize: 12, color: colors.muted, marginTop: 4 },
});
