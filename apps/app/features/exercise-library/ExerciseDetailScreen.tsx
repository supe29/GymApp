import type { ExerciseWithTags } from 'core';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/theme';

export interface ExerciseDetailScreenProps {
  exercise: ExerciseWithTags;
  /** Maps a muscle-group key to its display name; falls back to the raw key if not provided. */
  muscleDisplayNames?: Record<string, string>;
  /** Maps an equipment-item key to its display name; falls back to the raw key if not provided. */
  equipmentDisplayNames?: Record<string, string>;
}

/**
 * FR-4.3: viewing an exercise (from any part of the app) indicates which
 * muscle group(s) it targets, consistent with the 3D model's taxonomy —
 * this screen is the one place that rendering happens, reused wherever an
 * exercise's detail is shown.
 */
export default function ExerciseDetailScreen({
  exercise,
  muscleDisplayNames = {},
  equipmentDisplayNames = {},
}: ExerciseDetailScreenProps) {
  const label = (key: string, map: Record<string, string>) => map[key] ?? key;

  return (
    <ScrollView style={styles.container} testID="exercise-detail-screen">
      <Text style={styles.title}>{exercise.name}</Text>
      <Text testID="exercise-detail-difficulty" style={styles.difficulty}>
        {exercise.difficulty}
      </Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Primary muscles</Text>
        <Text testID="exercise-detail-primary-muscles" style={styles.muted}>
          {exercise.primaryMuscleKeys.length > 0
            ? exercise.primaryMuscleKeys.map((k) => label(k, muscleDisplayNames)).join(', ')
            : '—'}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Secondary muscles</Text>
        <Text testID="exercise-detail-secondary-muscles" style={styles.muted}>
          {exercise.secondaryMuscleKeys.length > 0
            ? exercise.secondaryMuscleKeys.map((k) => label(k, muscleDisplayNames)).join(', ')
            : '—'}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Equipment needed</Text>
        <Text testID="exercise-detail-equipment" style={styles.muted}>
          {exercise.requiredEquipmentKeys.length > 0
            ? exercise.requiredEquipmentKeys.map((k) => label(k, equipmentDisplayNames)).join(', ')
            : 'None (bodyweight)'}
        </Text>
      </View>

      {exercise.instructions ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Instructions</Text>
          <Text testID="exercise-detail-instructions" style={styles.muted}>{exercise.instructions}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.bg },
  muted: { color: colors.text, fontSize: 14, lineHeight: 21, textTransform: 'capitalize' },
  title: { fontSize: 26, fontWeight: '900', marginBottom: 8, color: colors.text },
  difficulty: {
    alignSelf: 'flex-start',
    color: colors.accent,
    backgroundColor: colors.accentDim,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    overflow: 'hidden',
    fontWeight: '700',
    fontSize: 12,
    marginBottom: 18,
    textTransform: 'capitalize',
  },
  section: { marginBottom: 12, padding: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { fontWeight: '800', marginBottom: 6, color: colors.muted, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1.2 },
});
