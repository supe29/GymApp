import type { MuscleGroupRow } from 'api-client';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/theme';

export interface MuscleListFallbackProps {
  muscleGroups: MuscleGroupRow[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}

/**
 * NFR-5: a non-visual fallback for users who cannot use the 3D model —
 * a plain list of muscle groups reaching the same muscle-to-exercise
 * browsing capability (AC-5) as tapping a region in the 3D view.
 */
export default function MuscleListFallback({
  muscleGroups,
  selectedKey,
  onSelect,
}: MuscleListFallbackProps) {
  return (
    <FlatList
      testID="muscle-list-fallback"
      data={muscleGroups}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) => {
        const selected = item.key === selectedKey;
        return (
          <Pressable
            testID={`muscle-list-item-${item.key}`}
            style={[styles.row, selected && styles.rowSelected]}
            onPress={() => onSelect(item.key)}
            accessibilityRole="button"
            accessibilityLabel={item.display_name}
          >
            <Text style={styles.label}>{item.display_name}</Text>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.muted}>No muscle groups available.</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  row: { paddingVertical: 14, paddingHorizontal: 16, marginHorizontal: 12, marginBottom: 8, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  rowSelected: { backgroundColor: 'rgba(224,68,47,0.12)', borderColor: 'rgba(224,68,47,0.5)' },
  label: { fontSize: 16, color: colors.text, fontWeight: '600', textTransform: 'capitalize' },
  empty: { padding: 24, alignItems: 'center' },
});
