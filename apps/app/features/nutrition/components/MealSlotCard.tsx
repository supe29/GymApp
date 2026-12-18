import type { FoodLogEntryForDiary } from 'api-client';
import type { MealSlot } from 'core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import AppIcon, { type AppIconName } from '../../../components/ui/AppIcon';
import { colors } from '../../../theme/theme';
import { MACRO_COLORS } from './MacroBarsCard';

export const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};
const MEAL_SLOT_ICON: Record<MealSlot, AppIconName> = {
  breakfast: 'clock',
  lunch: 'food',
  dinner: 'flame',
  snack: 'bolt',
};

export function parseMetricPortion(
  description: string,
): { amount: number; unit: 'g' | 'ml' } | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(g|ml)\s*$/i.exec(description);
  if (!match) return null;
  return { amount: Number(match[1]), unit: match[2].toLowerCase() as 'g' | 'ml' };
}

export function formatPortion(quantity: number, description: string): string {
  const metric = parseMetricPortion(description);
  return metric
    ? `${Math.round(quantity * metric.amount)} ${metric.unit}`
    : `${quantity} × ${description}`;
}

export interface MealSlotCardProps {
  slot: MealSlot;
  entries: FoodLogEntryForDiary[];
  onAdd: (slot: MealSlot) => void;
  onDelete: (entryId: string) => void;
}

/**
 * UX-13: one card per meal slot, always shown even when empty, with the
 * slot's calorie subtotal and an add button that opens search for that slot.
 */
export default function MealSlotCard({ slot, entries, onAdd, onDelete }: MealSlotCardProps) {
  const kcal = Math.round(
    entries.reduce((sum, e) => sum + e.caloriesPerPortion * e.portionQuantity, 0),
  );
  return (
    <View testID={`diary-meal-group-${slot}`} style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <AppIcon name={MEAL_SLOT_ICON[slot]} color={colors.accent} size={16} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>{MEAL_SLOT_LABEL[slot]}</Text>
          <Text style={styles.subtitle}>
            {entries.length === 0
              ? 'Nothing logged yet'
              : `${entries.length} item${entries.length === 1 ? '' : 's'} · ${kcal} kcal`}
          </Text>
        </View>
        <Pressable
          testID={`diary-meal-slot-add-${slot}`}
          onPress={() => onAdd(slot)}
          style={styles.addButton}
          accessibilityRole="button"
          accessibilityLabel={`Add food to ${MEAL_SLOT_LABEL[slot]}`}
        >
          <AppIcon name="plus" color={colors.accentInk} size={18} />
        </Pressable>
      </View>

      {entries.map((entry) => (
        <View key={entry.id} testID={`diary-entry-${entry.id}`} style={styles.entryRow}>
          <View style={styles.entryMain}>
            <Text style={styles.entryName} numberOfLines={2}>
              {entry.foodName}
            </Text>
            <Text style={styles.entryMeta}>
              {formatPortion(entry.portionQuantity, entry.portionDescription)} ·{' '}
              {Math.round(entry.caloriesPerPortion * entry.portionQuantity)} kcal
            </Text>
            <View style={styles.macroChips}>
              <MacroChip
                label="P"
                grams={entry.proteinGPerPortion * entry.portionQuantity}
                color={MACRO_COLORS.protein}
              />
              <MacroChip
                label="C"
                grams={entry.carbsGPerPortion * entry.portionQuantity}
                color={MACRO_COLORS.carbs}
              />
              <MacroChip
                label="F"
                grams={entry.fatGPerPortion * entry.portionQuantity}
                color={MACRO_COLORS.fat}
              />
            </View>
          </View>
          <Pressable
            testID={`diary-entry-${entry.id}-delete`}
            onPress={() => onDelete(entry.id)}
            style={styles.deleteButton}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${entry.foodName} from this day's diary`}
            hitSlop={8}
          >
            <AppIcon name="trash" color={colors.danger} size={16} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function MacroChip({ label, grams, color }: { label: string; grams: number; color: string }) {
  return (
    <View style={styles.chip}>
      <View style={[styles.chipDot, { backgroundColor: color }]} />
      <Text style={styles.chipText}>
        {label} {Math.round(grams)}g
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1 },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 1 },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  entryMain: { flex: 1 },
  entryName: { fontSize: 15, fontWeight: '700', color: colors.text },
  entryMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  macroChips: { flexDirection: 'row', gap: 6, marginTop: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.cardStrong,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { color: colors.muted, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  deleteButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.dangerDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
