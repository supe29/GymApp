import type { EquipmentItemRow } from 'api-client';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppIcon from '../../components/ui/AppIcon';
import { colors } from '../../theme/theme';

export interface EquipmentChecklistProps {
  items: EquipmentItemRow[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

const CATEGORY_LABELS: Record<EquipmentItemRow['category'], string> = {
  free_weights: 'Free weights',
  machines: 'Machines',
  bodyweight_other: 'Bodyweight / other',
};

/**
 * FR-1.2: a granular equipment checklist grouped by category, with one-tap
 * presets that pre-check the underlying items, and granular editing
 * available without extra navigation depth (UX-2).
 */
export default function EquipmentChecklist({ items, selectedIds, onChange }: EquipmentChecklistProps) {
  const byCategory = new Map<EquipmentItemRow['category'], EquipmentItemRow[]>();
  for (const item of items) {
    const list = byCategory.get(item.category) ?? [];
    list.push(item);
    byCategory.set(item.category, list);
  }

  function toggle(id: string) {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((existing) => existing !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  }

  function applyFullGymPreset() {
    onChange(items.map((item) => item.id));
  }

  function applyBodyweightOnlyPreset() {
    onChange(items.filter((item) => item.category === 'bodyweight_other').map((item) => item.id));
  }

  return (
    <View style={styles.container}>
      <View style={styles.presetRow}>
        <Pressable
          testID="equipment-preset-full-gym"
          style={styles.presetButton}
          onPress={applyFullGymPreset}
          accessibilityRole="button"
        >
          <Text style={styles.presetButtonText}>Full gym</Text>
        </Pressable>
        <Pressable
          testID="equipment-preset-bodyweight-only"
          style={styles.presetButton}
          onPress={applyBodyweightOnlyPreset}
          accessibilityRole="button"
        >
          <Text style={styles.presetButtonText}>Bodyweight only</Text>
        </Pressable>
      </View>

      <ScrollView>
        {Array.from(byCategory.entries()).map(([category, categoryItems]) => (
          <View key={category} style={styles.categorySection}>
            <Text style={styles.categoryTitle}>{CATEGORY_LABELS[category]}</Text>
            {categoryItems.map((item) => {
              const checked = selectedIds.includes(item.id);
              return (
                <Pressable
                  key={item.id}
                  testID={`equipment-item-${item.id}`}
                  style={styles.itemRow}
                  onPress={() => toggle(item.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={item.display_name}
                >
                  <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                    {checked ? <AppIcon name="check" color={colors.accentInk} size={14} /> : null}
                  </View>
                  <Text style={styles.itemLabel}>{item.display_name}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  presetButton: {
    borderWidth: 1,
    borderColor: 'rgba(198,255,61,0.35)',
    backgroundColor: colors.accentDim,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  presetButtonText: { fontWeight: '800', color: colors.accent },
  categorySection: { marginBottom: 14, padding: 14, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  categoryTitle: { fontSize: 11, fontWeight: '800', color: colors.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1.2 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: colors.accent, borderColor: colors.accent },
  itemLabel: { fontSize: 15, color: colors.text },
});
