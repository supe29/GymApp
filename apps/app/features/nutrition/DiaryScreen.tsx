import {
  deleteFoodLogEntry,
  getActiveMealPlan,
  getCurrentNutritionTargets,
  getFoodLogEntriesForDate,
  logFoodEntries,
  logFoodEntry,
  lookupFoodByBarcode,
  saveDayAsMealTemplate,
  type ActiveMealPlan,
  type FoodLogEntryForDiary,
  type MealTemplateItemForDisplay,
  type GymSupabaseClient,
  type PersistedFoodItem,
  type PersistedNutritionTargets,
} from 'api-client';
import { computeDailyTotals, groupByMealSlot, localDateString, type MealSlot } from 'core';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import EmptyState from '../../components/EmptyState';
import { useCollapseAvatarWorldOnScroll } from '../avatar-world/pauseStore';
import AppIcon from '../../components/ui/AppIcon';
import { colors } from '../../theme/theme';
import BarcodeScanScreen from './BarcodeScanScreen';
import CalorieRingCard from './components/CalorieRingCard';
import DateStrip from './components/DateStrip';
import MacroBarsCard from './components/MacroBarsCard';
import MealSlotCard, { MEAL_SLOTS } from './components/MealSlotCard';
import TodayPlanCard, { plannedItemsForDate } from './components/TodayPlanCard';
import ConfirmPortionScreen from './ConfirmPortionScreen';
import CustomFoodForm from './CustomFoodForm';
import FoodSearchScreen from './FoodSearchScreen';
import ManualBarcodeEntry from './ManualBarcodeEntry';
import MealPlansScreen from './MealPlansScreen';
import { notifyAvatarDataChanged } from '../avatar-world/avatarSettings';

export interface DiaryScreenProps {
  client: GymSupabaseClient;
  userId: string;
}

type Mode = 'diary' | 'search' | 'custom' | 'scan' | 'manual-barcode' | 'confirm-portion' | 'meal-plans';

/**
 * FR-7.1/FR-7.2/FR-7.3/FR-7.4/UX-7/UX-8/UX-13/AC-9/AC-10: the food diary —
 * logs entries via search, barcode scan, or manual/custom entry, and shows
 * the day's calories as a ring and macros as bars against the user's
 * current nutrition targets, with a card per meal slot. Any day can be
 * opened from the date strip. Owns the search/scan/confirm flow inline.
 *
 * FR-7.5–FR-7.8: while the user follows a meal plan, a "Today's plan" card
 * logs planned meals with one tap; any logged day can be saved as a template.
 */
export default function DiaryScreen({ client, userId }: DiaryScreenProps) {
  const collapseWorldOnScroll = useCollapseAvatarWorldOnScroll();
  // Local calendar date, not UTC: an evening log must land on today, matching the dashboard.
  const [today] = useState(() => localDateString());
  const [date, setDate] = useState(today);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<FoodLogEntryForDiary[]>([]);
  const [currentTargets, setCurrentTargets] = useState<PersistedNutritionTargets | null>(null);

  const [mode, setMode] = useState<Mode>('diary');
  const [selectedFood, setSelectedFood] = useState<PersistedFoodItem | null>(null);
  /** Slot the add flow was started from; preselected on the confirm step. */
  const [pendingSlot, setPendingSlot] = useState<MealSlot>('breakfast');
  const [barcodeNotice, setBarcodeNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [activePlan, setActivePlan] = useState<ActiveMealPlan | null>(null);
  const [loggingSlot, setLoggingSlot] = useState<MealSlot | 'all' | null>(null);
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [entriesRes, targetsRes, planRes] = await Promise.all([
      getFoodLogEntriesForDate(client, userId, date),
      getCurrentNutritionTargets(client, userId),
      getActiveMealPlan(client, userId),
    ]);
    // A failed plan lookup only hides the plan card; the diary still works.
    setActivePlan(planRes.error ? null : planRes.data);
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

  function handleChangeDate(next: string) {
    setTemplateName(null);
    setNotice(null);
    setError(null);
    setDate(next);
  }

  function handleStartSearch(slot: MealSlot = 'breakfast') {
    setError(null);
    setPendingSlot(slot);
    setMode('search');
  }

  function handleStartScan() {
    setError(null);
    setBarcodeNotice(null);
    setPendingSlot('breakfast');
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
    setMode('confirm-portion');
  }

  function handleCancelFlow() {
    setSelectedFood(null);
    setBarcodeNotice(null);
    setError(null);
    setMode('diary');
  }

  async function handleConfirmLog(mealSlot: MealSlot, portionQuantity: number) {
    if (!selectedFood) return;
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

  async function handleLogPlanned(items: MealTemplateItemForDisplay[], slot: MealSlot | 'all') {
    if (items.length === 0) return;
    setLoggingSlot(slot);
    setError(null);
    const result = await logFoodEntries(
      client,
      userId,
      items.map((item) => ({
        foodItemId: item.foodItemId,
        mealSlot: item.mealSlot,
        portionQuantity: item.portionQuantity,
        logDate: date,
        mealTemplateItemId: item.id,
      })),
    );
    setLoggingSlot(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    notifyAvatarDataChanged();
    await load();
  }

  async function handleSaveTemplate() {
    if (templateName == null) return;
    setSaving(true);
    setError(null);
    const result = await saveDayAsMealTemplate(client, userId, date, templateName);
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setTemplateName(null);
    setNotice('Saved. Open Meal plans › My templates to follow it all week.');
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
        <Text testID="diary-loading" style={styles.muted}>
          Loading...
        </Text>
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
    return <ManualBarcodeEntry notice={barcodeNotice} onSubmit={handleBarcodeResolved} onCancel={handleCancelFlow} />;
  }

  if (mode === 'meal-plans') {
    return (
      <MealPlansScreen
        client={client}
        userId={userId}
        targets={currentTargets}
        activeTemplateId={activePlan?.template.id ?? null}
        today={today}
        onCancel={() => setMode('diary')}
        onDone={async () => {
          setMode('diary');
          setDate(today);
          await load();
        }}
      />
    );
  }

  if (mode === 'confirm-portion' && selectedFood) {
    return (
      <ConfirmPortionScreen
        food={selectedFood}
        initialSlot={pendingSlot}
        saving={saving}
        error={error}
        onConfirm={handleConfirmLog}
        onCancel={handleCancelFlow}
      />
    );
  }

  const totals = computeDailyTotals(entries);
  const mealGroups = groupByMealSlot(entries);
  const isToday = date === today;
  const plannedToday = activePlan ? plannedItemsForDate(activePlan, date) : [];
  const heading = isToday
    ? "Today's diary"
    : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="diary-screen"
        {...collapseWorldOnScroll}
      >
        <View style={styles.headerRow}>
          <Text style={styles.title} testID="diary-heading">
            {heading}
          </Text>
          {!isToday ? (
            <Pressable testID="diary-back-to-today" onPress={() => handleChangeDate(today)} accessibilityRole="button" style={styles.todayPill}>
              <Text style={styles.todayPillText}>Today</Text>
            </Pressable>
          ) : null}
          <Pressable
            testID="diary-meal-plans-button"
            onPress={() => {
              setError(null);
              setNotice(null);
              setMode('meal-plans');
            }}
            accessibilityRole="button"
            style={styles.plansButton}
          >
            <AppIcon name="calendar" color={colors.accentInk} size={16} />
            <Text style={styles.plansButtonText}>Meal plans</Text>
          </Pressable>
        </View>

        <DateStrip date={date} today={today} onChange={handleChangeDate} />

        {error ? (
          <Text testID="diary-error" style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}

        <View testID="diary-totals">
          <CalorieRingCard testID="diary-calorie-ring" eaten={totals.calories} target={currentTargets?.dailyCalories ?? null} />
          <MacroBarsCard
            testID="diary-macros"
            proteinG={totals.proteinG}
            carbsG={totals.carbsG}
            fatG={totals.fatG}
            targets={currentTargets ? { proteinG: currentTargets.proteinG, carbsG: currentTargets.carbsG, fatG: currentTargets.fatG } : null}
          />
        </View>

        {notice ? (
          <Text testID="diary-notice" style={styles.notice}>
            {notice}
          </Text>
        ) : null}

        {activePlan && plannedToday.length > 0 ? (
          <TodayPlanCard
            plan={activePlan}
            date={date}
            entries={entries}
            loggingSlot={loggingSlot}
            onLogItems={handleLogPlanned}
            onSwap={(slot) => handleStartSearch(slot)}
            onManage={() => setMode('meal-plans')}
          />
        ) : null}

        {entries.length === 0 && !activePlan ? (
          <EmptyState
            testID="diary-empty"
            title={isToday ? 'No food logged yet today' : 'No food logged on this day'}
            message="Search for a food to log your first entry, or tap + on a meal."
            actionLabel="Search food"
            onAction={() => handleStartSearch()}
          />
        ) : null}

        {MEAL_SLOTS.map((slot) => (
          <MealSlotCard key={slot} slot={slot} entries={mealGroups.get(slot) ?? []} onAdd={handleStartSearch} onDelete={handleDeleteEntry} />
        ))}

        {entries.length > 0 ? (
          templateName == null ? (
            <Pressable
              testID="diary-save-template-button"
              onPress={() => {
                setNotice(null);
                setTemplateName(isToday ? 'My week' : `My week (${heading})`);
              }}
              accessibilityRole="button"
              style={styles.saveTemplateLink}
            >
              <AppIcon name="history" color={colors.accent} size={16} />
              <Text style={styles.saveTemplateLinkText}>Save this day as a template</Text>
            </Pressable>
          ) : (
            <View style={styles.saveTemplateCard} testID="diary-save-template-form">
              <Text style={styles.saveTemplateLabel}>Template name</Text>
              <TextInput
                testID="diary-save-template-name"
                value={templateName}
                onChangeText={setTemplateName}
                maxLength={80}
                style={styles.input}
                placeholderTextColor={colors.faint}
                placeholder="e.g. High-protein week"
                accessibilityLabel="Template name"
              />
              <View style={styles.saveTemplateActions}>
                <Pressable testID="diary-save-template-cancel" onPress={() => setTemplateName(null)} accessibilityRole="button" style={styles.saveTemplateCancel}>
                  <Text style={styles.saveTemplateCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  testID="diary-save-template-confirm"
                  onPress={handleSaveTemplate}
                  disabled={saving}
                  accessibilityRole="button"
                  style={[styles.saveTemplateConfirm, saving && styles.disabled]}
                >
                  <Text style={styles.saveTemplateConfirmText}>{saving ? 'Saving…' : 'Save template'}</Text>
                </Pressable>
              </View>
            </View>
          )
        ) : null}
      </ScrollView>

      <View style={styles.actionBar}>
        <Pressable testID="diary-add-search-button" style={styles.actionButton} onPress={() => handleStartSearch()} accessibilityRole="button">
          <AppIcon name="search" color={colors.accent} size={18} />
          <Text style={styles.actionButtonText}>Search</Text>
        </Pressable>
        <Pressable testID="diary-add-scan-button" style={styles.actionButton} onPress={handleStartScan} accessibilityRole="button">
          <AppIcon name="barcode" color={colors.accent} size={18} />
          <Text style={styles.actionButtonText}>Scan</Text>
        </Pressable>
        <Pressable
          testID="diary-add-custom-button"
          style={styles.actionButton}
          onPress={() => {
            setError(null);
            setPendingSlot('breakfast');
            setMode('custom');
          }}
          accessibilityRole="button"
        >
          <AppIcon name="edit" color={colors.accent} size={18} />
          <Text style={styles.actionButtonText}>Custom</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, width: '100%', maxWidth: 720, alignSelf: 'center' },
  muted: { color: colors.muted, padding: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { flex: 1, fontSize: 28, fontWeight: '900', color: colors.text, letterSpacing: -0.4 },
  todayPill: { backgroundColor: colors.accentDim, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  todayPillText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
  error: { color: colors.danger, marginVertical: 8, fontWeight: '600' },
  notice: { color: colors.success, backgroundColor: colors.successDim, borderRadius: 12, padding: 12, marginBottom: 12, fontWeight: '600' },
  plansButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginLeft: 8,
  },
  plansButtonText: { color: colors.accentInk, fontWeight: '800', fontSize: 13 },
  saveTemplateLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  saveTemplateLinkText: { color: colors.accent, fontWeight: '700' },
  saveTemplateCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
    marginTop: 4,
    gap: 10,
  },
  saveTemplateLabel: { color: colors.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  input: {
    color: colors.text,
    backgroundColor: colors.cardStrong,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  saveTemplateActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  saveTemplateCancel: { paddingVertical: 10, paddingHorizontal: 14 },
  saveTemplateCancelText: { color: colors.muted, fontWeight: '700' },
  saveTemplateConfirm: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16 },
  saveTemplateConfirmText: { color: colors.accentInk, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  actionBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bgRaised,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionButtonText: { color: colors.text, fontWeight: '700', fontSize: 13 },
});
