import {
  deleteFoodLogEntry,
  getCurrentNutritionTargets,
  getFoodLogEntriesForDate,
  logFoodEntry,
  lookupFoodByBarcode,
  type FoodLogEntryForDiary,
  type GymSupabaseClient,
  type PersistedFoodItem,
  type PersistedNutritionTargets,
} from 'api-client';
import { computeDailyTotals, groupByMealSlot, localDateString, type MealSlot } from 'core';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import EmptyState from '../../components/EmptyState';
import { useCollapseAvatarWorldOnScroll } from '../avatar-world/pauseStore';
import NumberStepper from '../../components/NumberStepper';
import BarcodeScanScreen from './BarcodeScanScreen';
import CustomFoodForm from './CustomFoodForm';
import FoodSearchScreen from './FoodSearchScreen';
import ManualBarcodeEntry from './ManualBarcodeEntry';
import AppIcon from '../../components/ui/AppIcon';
import { colors } from '../../theme/theme';
import { notifyAvatarDataChanged } from '../avatar-world/avatarSettings';

export interface DiaryScreenProps {
  client: GymSupabaseClient;
  userId: string;
}

type Mode = 'diary' | 'search' | 'custom' | 'scan' | 'manual-barcode' | 'confirm-portion';

const MEAL_SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

/**
 * FR-7.1/FR-7.2/FR-7.3/FR-7.4/UX-7/UX-8/AC-9/AC-10: the food diary — logs
 * entries via search, barcode scan, or manual/custom entry, and shows
 * running daily totals against the user's current nutrition targets.
 * Owns the whole search/scan/confirm flow inline (no Phase 11 navigation
 * exists yet), the same pattern SessionScreen established in Phase 7/8.
 */
function parseMetricPortion(description: string): { amount: number; unit: 'g' | 'ml' } | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(g|ml)\s*$/i.exec(description);
  if (!match) return null;
  return { amount: Number(match[1]), unit: match[2].toLowerCase() as 'g' | 'ml' };
}

function formatPortion(quantity: number, description: string): string {
  const metric = parseMetricPortion(description);
  return metric ? `${Math.round(quantity * metric.amount)} ${metric.unit}` : `${quantity} × ${description}`;
}

export default function DiaryScreen({ client, userId }: DiaryScreenProps) {
  const collapseWorldOnScroll = useCollapseAvatarWorldOnScroll();
  // Local calendar date, not UTC: an evening log must land on today, matching the dashboard.
  const [date] = useState(() => localDateString());
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<FoodLogEntryForDiary[]>([]);
  const [currentTargets, setCurrentTargets] = useState<PersistedNutritionTargets | null>(null);

  const [mode, setMode] = useState<Mode>('diary');
  const [selectedFood, setSelectedFood] = useState<PersistedFoodItem | null>(null);
  const [mealSlot, setMealSlot] = useState<MealSlot>('breakfast');
  const [portionQuantity, setPortionQuantity] = useState<number | null>(1);
  const [barcodeNotice, setBarcodeNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [entriesRes, targetsRes] = await Promise.all([
      getFoodLogEntriesForDate(client, userId, date),
      getCurrentNutritionTargets(client, userId),
    ]);
    if (entriesRes.error) {
      setError(entriesRes.error);
    } else {
      setEntries(entriesRes.data ?? []);
    }
    if (targetsRes.error) {
      setError((prev) => prev ?? targetsRes.error);
    } else {
      setCurrentTargets(targetsRes.data);
    }
    setLoaded(true);
  }, [client, userId, date]);

  useEffect(() => {
    load();
  }, [load]);

  function handleStartSearch() {
    setError(null);
    setMode('search');
  }

  function handleStartScan() {
    setError(null);
    setBarcodeNotice(null);
    setMode('scan');
  }

  async function handleBarcodeResolved(barcode: string) {
    const result = await lookupFoodByBarcode(client, barcode);
    if (result.error) {
      setError(result.error);
      setMode('diary');
      return;
    }
    if (!result.data) {
      setBarcodeNotice(`No food found for barcode ${barcode}. Search or add it manually instead.`);
      setMode('manual-barcode');
      return;
    }
    handleSelectFood(result.data);
  }

  function handleSelectFood(food: PersistedFoodItem) {
    setSelectedFood(food);
    setMealSlot('breakfast');
    setPortionQuantity(1);
    setMode('confirm-portion');
  }

  function handleCancelFlow() {
    setSelectedFood(null);
    setBarcodeNotice(null);
    setMode('diary');
  }

  // Portions like "100g"/"250 ml" let the user enter the actual amount
  // eaten instead of a multiplier; anything else ("1 slice") stays in portions.
  const portionGrams = selectedFood ? parseMetricPortion(selectedFood.portionDescription) : null;

  async function handleConfirmLog() {
    if (!selectedFood || portionQuantity == null || portionQuantity <= 0) return;
    setSaving(true);
    setError(null);
    const result = await logFoodEntry(client, userId, {
      foodItemId: selectedFood.id,
      mealSlot,
      portionQuantity,
      logDate: date,
    });
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    notifyAvatarDataChanged();
    setSelectedFood(null);
    setMode('diary');
    await load();
  }

  async function handleDeleteEntry(entryId: string) {
    const result = await deleteFoodLogEntry(client, userId, entryId);
    if (result.error) {
      setError(result.error);
      return;
    }
    notifyAvatarDataChanged();
    await load();
  }

  if (!loaded) {
    return (
      <View style={styles.container}>
        <Text testID="diary-loading" style={styles.muted}>Loading...</Text>
      </View>
    );
  }

  if (mode === 'search') {
    return <FoodSearchScreen client={client} onSelectFood={handleSelectFood} onCancel={handleCancelFlow} />;
  }

  if (mode === 'custom') {
    return <CustomFoodForm client={client} userId={userId} onCreated={handleSelectFood} onCancel={handleCancelFlow} />;
  }

  if (mode === 'scan') {
    return (
      <BarcodeScanScreen
        onBarcodeScanned={handleBarcodeResolved}
        onManualEntry={() => {
          setBarcodeNotice(null);
          setMode('manual-barcode');
        }}
      />
    );
  }

  if (mode === 'manual-barcode') {
    return (
      <ManualBarcodeEntry
        notice={barcodeNotice}
        onSubmit={handleBarcodeResolved}
        onCancel={handleCancelFlow}
      />
    );
  }

  if (mode === 'confirm-portion' && selectedFood) {
    return (
      <View style={styles.container} testID="diary-confirm-portion">
        <Text style={styles.title}>{selectedFood.name}</Text>
        <Text style={styles.subtle}>{selectedFood.portionDescription}</Text>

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
                value={portionQuantity == null ? null : Math.round(portionQuantity * portionGrams.amount)}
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
          <Text testID="diary-portion-total" style={styles.subtle}>
            {Math.round(selectedFood.caloriesPerPortion * portionQuantity)} kcal
          </Text>
        ) : null}

        {error ? (
          <Text testID="diary-error" style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        <Pressable
          testID="diary-confirm-log-button"
          style={styles.logButton}
          disabled={saving}
          onPress={handleConfirmLog}
          accessibilityRole="button"
        >
          <Text style={styles.logButtonText}>{saving ? 'Logging…' : 'Log food'}</Text>
        </Pressable>
        <Pressable
          testID="diary-confirm-cancel"
          style={styles.cancelButton}
          onPress={handleCancelFlow}
          accessibilityRole="button"
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </Pressable>
      </View>
    );
  }

  const totals = computeDailyTotals(entries);
  const mealGroups = groupByMealSlot(entries);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      testID="diary-screen"
      {...collapseWorldOnScroll}
    >
      <Text style={styles.title}>Today&apos;s diary</Text>

      {error ? (
        <Text testID="diary-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <View testID="diary-totals" style={styles.totalsCard}>
        <Text style={styles.totalsRow}>
          Calories: {Math.round(totals.calories)}
          {currentTargets ? ` / ${currentTargets.dailyCalories}` : ''}
        </Text>
        <Text style={styles.totalsRow}>
          Protein: {Math.round(totals.proteinG)}g{currentTargets ? ` / ${currentTargets.proteinG}g` : ''}
        </Text>
        <Text style={styles.totalsRow}>
          Carbs: {Math.round(totals.carbsG)}g{currentTargets ? ` / ${currentTargets.carbsG}g` : ''}
        </Text>
        <Text style={styles.totalsRow}>
          Fat: {Math.round(totals.fatG)}g{currentTargets ? ` / ${currentTargets.fatG}g` : ''}
        </Text>
      </View>

      {MEAL_SLOTS.map((slot) => {
        const slotEntries = mealGroups.get(slot) ?? [];
        if (slotEntries.length === 0) return null;
        return (
          <View key={slot} testID={`diary-meal-group-${slot}`} style={styles.mealGroup}>
            <Text style={styles.mealGroupTitle}>{MEAL_SLOT_LABEL[slot]}</Text>
            {slotEntries.map((entry) => (
              <View key={entry.id} testID={`diary-entry-${entry.id}`} style={styles.entryRow}>
                <View style={styles.entryMain}>
                  <Text style={styles.entryName}>{entry.foodName}</Text>
                  <Text style={styles.entryMeta}>
                    {formatPortion(entry.portionQuantity, entry.portionDescription)} · {Math.round(entry.caloriesPerPortion * entry.portionQuantity)} kcal
                  </Text>
                </View>
                <Pressable
                  testID={`diary-entry-${entry.id}-delete`}
                  onPress={() => handleDeleteEntry(entry.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${entry.foodName} from today's diary`}
                >
                  <Text style={styles.deleteText}>Remove</Text>
                </Pressable>
              </View>
            ))}
          </View>
        );
      })}

      {entries.length === 0 ? (
        <EmptyState
          testID="diary-empty"
          title="No food logged yet today"
          message="Search for a food to log your first entry."
          actionLabel="Search food"
          onAction={handleStartSearch}
        />
      ) : null}

      <View style={styles.actionsRow}>
        <Pressable testID="diary-add-search-button" style={styles.actionButton} onPress={handleStartSearch} accessibilityRole="button">
          <AppIcon name="search" color={colors.accent} size={18} />
          <Text style={styles.actionButtonText}>Search</Text>
        </Pressable>
        <Pressable testID="diary-add-scan-button" style={styles.actionButton} onPress={handleStartScan} accessibilityRole="button">
          <AppIcon name="barcode" color={colors.accent} size={18} />
          <Text style={styles.actionButtonText}>Scan barcode</Text>
        </Pressable>
        <Pressable
          testID="diary-add-custom-button"
          style={styles.actionButton}
          onPress={() => {
            setError(null);
            setMode('custom');
          }}
          accessibilityRole="button"
        >
          <AppIcon name="edit" color={colors.accent} size={18} />
          <Text style={styles.actionButtonText}>Custom food</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.bg },
  content: { paddingBottom: 32, width: '100%', maxWidth: 720, alignSelf: 'center' },
  muted: { color: colors.muted },
  title: { fontSize: 28, fontWeight: '900', marginBottom: 14, color: colors.text, letterSpacing: -0.4 },
  subtle: { fontSize: 14, color: colors.muted, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: '800', marginTop: 16, marginBottom: 8, color: colors.muted, textTransform: 'uppercase', letterSpacing: 1 },
  error: { color: colors.danger, marginVertical: 8, fontWeight: '600' },
  totalsCard: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  totalsRow: {
    flexGrow: 1,
    flexBasis: '45%',
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
    overflow: 'hidden',
    fontVariant: ['tabular-nums'],
  },
  mealGroup: {
    marginBottom: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  mealGroupTitle: { fontSize: 12, fontWeight: '800', marginBottom: 4, color: colors.accent, textTransform: 'uppercase', letterSpacing: 1.2 },
  entryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  entryMain: { flex: 1 },
  entryName: { fontSize: 15, fontWeight: '700', color: colors.text },
  entryMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  deleteText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: colors.dangerDim,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 24 },
  actionButton: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
  },
  actionButtonText: { color: colors.text, fontWeight: '700', fontSize: 13, textAlign: 'center' },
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
  logButton: { backgroundColor: colors.accent, borderRadius: 16, height: 54, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  logButtonText: { color: colors.accentInk, fontWeight: '800', fontSize: 15 },
  cancelButton: { marginTop: 14, alignItems: 'center', paddingVertical: 8 },
  cancelButtonText: { color: colors.muted, fontWeight: '700' },
});
