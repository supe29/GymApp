import type { PersistedFoodItem } from 'api-client';
import type { MealSlot } from 'core';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import NumberStepper from '../../components/NumberStepper';
import { colors } from '../../theme/theme';
import { MACRO_COLORS } from './components/MacroBarsCard';
import { MEAL_SLOT_LABEL, MEAL_SLOTS, parseMetricPortion } from './components/MealSlotCard';

export interface ConfirmPortionScreenProps {
  food: PersistedFoodItem;
  initialSlot: MealSlot;
  initialQuantity?: number;
  saving: boolean;
  error: string | null;
  onConfirm: (slot: MealSlot, portionQuantity: number) => void;
  onCancel: () => void;
  confirmLabel?: string;
}

/**
 * FR-7.2: pick the meal slot and amount for a food before logging it. Shows
 * calories and a protein/carbs/fat preview for the amount chosen. Portions
 * like "100g"/"250 ml" are entered as the actual amount eaten; anything
 * else ("1 slice") stays in portions.
 */
export default function ConfirmPortionScreen({
  food,
  initialSlot,
  initialQuantity = 1,
  saving,
  error,
  onConfirm,
  onCancel,
  confirmLabel = 'Log food',
}: ConfirmPortionScreenProps) {
  const [mealSlot, setMealSlot] = useState<MealSlot>(initialSlot);
  const [portionQuantity, setPortionQuantity] = useState<number | null>(initialQuantity);
  const portionGrams = parseMetricPortion(food.portionDescription);

  return (
    <View style={styles.container} testID="diary-confirm-portion">
      <Text style={styles.title}>{food.name}</Text>
      <Text style={styles.subtle}>{food.portionDescription}</Text>

      <Text style={styles.label}>Meal</Text>
      <View style={styles.mealSlotRow}>
        {MEAL_SLOTS.map((slot) => (
          <Pressable
            key={slot}
            testID={`diary-meal-slot-${slot}`}
            style={[styles.mealSlotButton, mealSlot === slot && styles.mealSlotButtonActive]}
            onPress={() => setMealSlot(slot)}
            accessibilityRole="button"
            accessibilityState={{ selected: mealSlot === slot }}
          >
            <Text style={[styles.mealSlotText, mealSlot === slot && styles.mealSlotTextActive]}>
              {MEAL_SLOT_LABEL[slot]}
            </Text>
          </Pressable>
        ))}
      </View>

      {portionGrams ? (
        <>
          <Text style={styles.label}>Amount ({portionGrams.unit})</Text>
          <View style={styles.stepperRow}>
            <NumberStepper
              testID="diary-amount"
              label="amount"
              value={
                portionQuantity == null ? null : Math.round(portionQuantity * portionGrams.amount)
              }
              onChange={(v) => setPortionQuantity(v == null ? null : v / portionGrams.amount)}
              step={10}
              min={1}
              unit={portionGrams.unit}
            />
          </View>
        </>
      ) : (
        <>
          <Text style={styles.label}>Portions</Text>
          <View style={styles.stepperRow}>
            <NumberStepper
              testID="diary-portion"
              label="portions"
              value={portionQuantity}
              onChange={setPortionQuantity}
              step={0.5}
              min={0.1}
            />
          </View>
        </>
      )}

      {portionQuantity != null ? (
        <View style={styles.previewCard}>
          <Text testID="diary-portion-total" style={styles.previewKcal}>
            {Math.round(food.caloriesPerPortion * portionQuantity)} kcal
          </Text>
          <View style={styles.previewMacros} testID="diary-portion-macros">
            <MacroPreview
              label="Protein"
              grams={food.proteinGPerPortion * portionQuantity}
              color={MACRO_COLORS.protein}
            />
            <MacroPreview
              label="Carbs"
              grams={food.carbsGPerPortion * portionQuantity}
              color={MACRO_COLORS.carbs}
            />
            <MacroPreview
              label="Fat"
              grams={food.fatGPerPortion * portionQuantity}
              color={MACRO_COLORS.fat}
            />
          </View>
        </View>
      ) : null}

      {error ? (
        <Text testID="diary-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <Pressable
        testID="diary-confirm-log-button"
        style={[styles.logButton, saving && styles.logButtonDisabled]}
        disabled={saving}
        onPress={() => {
          if (portionQuantity != null && portionQuantity > 0) onConfirm(mealSlot, portionQuantity);
        }}
        accessibilityRole="button"
      >
        <Text style={styles.logButtonText}>{saving ? 'Logging…' : confirmLabel}</Text>
      </Pressable>
      <Pressable
        testID="diary-confirm-cancel"
        style={styles.cancelButton}
        onPress={onCancel}
        accessibilityRole="button"
      >
        <Text style={styles.cancelButtonText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

function MacroPreview({ label, grams, color }: { label: string; grams: number; color: string }) {
  return (
    <View style={styles.macro}>
      <View style={[styles.macroDot, { backgroundColor: color }]} />
      <Text style={styles.macroValue}>{Math.round(grams)}g</Text>
      <Text style={styles.macroLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: colors.bg,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    marginBottom: 4,
    color: colors.text,
    letterSpacing: -0.3,
  },
  subtle: { fontSize: 14, color: colors.muted, marginBottom: 8 },
  label: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 16,
    marginBottom: 8,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  error: { color: colors.danger, marginVertical: 8, fontWeight: '600' },
  mealSlotRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  mealSlotButton: {
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.cardStrong,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  mealSlotButtonActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  mealSlotText: { fontSize: 13, fontWeight: '700', color: colors.text },
  mealSlotTextActive: { color: colors.accentInk },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 12,
    alignSelf: 'flex-start',
  },
  previewCard: {
    marginTop: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  previewKcal: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  previewMacros: { flexDirection: 'row', justifyContent: 'space-between' },
  macro: { alignItems: 'center', flex: 1, gap: 2 },
  macroDot: { width: 8, height: 8, borderRadius: 4 },
  macroValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  macroLabel: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  logButton: {
    backgroundColor: colors.accent,
    borderRadius: 16,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  logButtonDisabled: { opacity: 0.6 },
  logButtonText: { color: colors.accentInk, fontWeight: '800', fontSize: 15 },
  cancelButton: { marginTop: 14, alignItems: 'center', paddingVertical: 8 },
  cancelButtonText: { color: colors.muted, fontWeight: '700' },
});
