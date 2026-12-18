import type { ActiveMealPlan, FoodLogEntryForDiary, MealTemplateItemForDisplay } from 'api-client';
import { computeTemplateTotals, itemsForDate, scaleDayItems, type MealSlot } from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import AppIcon from '../../../components/ui/AppIcon';
import { colors } from '../../../theme/theme';
import { shortFoodName } from './foodDisplayName';
import { formatPortion, MEAL_SLOT_LABEL, MEAL_SLOTS } from './MealSlotCard';

export interface TodayPlanCardProps {
  plan: ActiveMealPlan;
  date: string;
  /** The day's logged entries; a slot is ticked once each planned item has a linked entry. */
  entries: FoodLogEntryForDiary[];
  /** Slot currently being logged (shows "Logging…"), or 'all'. */
  loggingSlot: MealSlot | 'all' | null;
  onLogItems: (items: MealTemplateItemForDisplay[], slot: MealSlot | 'all') => void;
  onSwap: (slot: MealSlot) => void;
  onManage: () => void;
}

/** FR-7.8's planned items for a day, scaled by the factor stored on the followed plan. */
export function plannedItemsForDate(
  plan: ActiveMealPlan,
  date: string,
): MealTemplateItemForDisplay[] {
  if (date < plan.startedOn) return [];
  return scaleDayItems(itemsForDate(plan.template.items, date), plan.scaleFactor);
}

/**
 * UX-13/FR-7.8: the followed meal plan's dishes for the day, with one-tap
 * logging per slot (or all remaining), a tick on slots already logged, and
 * a swap that opens search for that slot. Nothing is logged without a tap.
 */
export default function TodayPlanCard({
  plan,
  date,
  entries,
  loggingSlot,
  onLogItems,
  onSwap,
  onManage,
}: TodayPlanCardProps) {
  const items = plannedItemsForDate(plan, date);
  const loggedItemIds = new Set(
    entries.map((e) => e.mealTemplateItemId).filter((id): id is string => !!id),
  );
  const remaining = items.filter((i) => !loggedItemIds.has(i.id));
  const kcal = Math.round(computeTemplateTotals(items).calories);

  return (
    <View style={styles.card} testID="diary-today-plan">
      <LinearGradient
        colors={['rgba(198,255,61,0.16)', 'rgba(198,255,61,0.02)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>Following</Text>
          <Text style={styles.title} numberOfLines={1}>
            {plan.template.name}
          </Text>
          <Text style={styles.subtitle}>
            {items.length > 0 ? `${kcal} kcal planned` : 'Starts on a later day'}
          </Text>
        </View>
        <Pressable
          testID="diary-today-plan-manage"
          onPress={onManage}
          style={styles.manage}
          accessibilityRole="button"
          accessibilityLabel="Change or stop meal plan"
        >
          <Text style={styles.manageText}>Change</Text>
        </Pressable>
      </LinearGradient>

      {MEAL_SLOTS.map((slot) => {
        const slotItems = items.filter((i) => i.mealSlot === slot);
        if (slotItems.length === 0) return null;
        const done = slotItems.every((i) => loggedItemIds.has(i.id));
        const toLog = slotItems.filter((i) => !loggedItemIds.has(i.id));
        const slotKcal = Math.round(computeTemplateTotals(slotItems).calories);
        const busy = loggingSlot === slot || loggingSlot === 'all';
        return (
          <View key={slot} style={styles.slot} testID={`diary-today-plan-${slot}`}>
            <View style={styles.slotHeader}>
              <Text style={styles.slotTitle}>
                {MEAL_SLOT_LABEL[slot]} <Text style={styles.slotKcal}>· {slotKcal} kcal</Text>
              </Text>
              {done ? (
                <View
                  style={styles.doneBadge}
                  testID={`diary-today-plan-${slot}-done`}
                  accessibilityLabel={`${MEAL_SLOT_LABEL[slot]} logged`}
                >
                  <AppIcon name="check" color={colors.accentInk} size={14} />
                  <Text style={styles.doneText}>Logged</Text>
                </View>
              ) : (
                <View style={styles.slotActions}>
                  <Pressable
                    testID={`diary-today-plan-${slot}-swap`}
                    onPress={() => onSwap(slot)}
                    style={styles.swapButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Log something else for ${MEAL_SLOT_LABEL[slot]}`}
                  >
                    <AppIcon name="swap" color={colors.muted} size={14} />
                  </Pressable>
                  <Pressable
                    testID={`diary-today-plan-${slot}-log`}
                    onPress={() => onLogItems(toLog, slot)}
                    disabled={loggingSlot != null}
                    style={[styles.logButton, loggingSlot != null && styles.disabled]}
                    accessibilityRole="button"
                    accessibilityLabel={`Log planned ${MEAL_SLOT_LABEL[slot]}`}
                  >
                    <Text style={styles.logText}>{busy ? 'Logging…' : 'Log'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
            {slotItems.map((item) => (
              <Text
                key={item.id}
                style={[styles.itemText, loggedItemIds.has(item.id) && styles.itemDone]}
                numberOfLines={1}
              >
                {shortFoodName(item.foodName)} ·{' '}
                {formatPortion(item.portionQuantity, item.portionDescription)}
              </Text>
            ))}
          </View>
        );
      })}

      {new Set(remaining.map((i) => i.mealSlot)).size >= 2 ? (
        <Pressable
          testID="diary-today-plan-log-all"
          onPress={() => onLogItems(remaining, 'all')}
          disabled={loggingSlot != null}
          style={[styles.logAll, loggingSlot != null && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.logAllText}>
            {loggingSlot === 'all' ? 'Logging…' : `Log all remaining (${remaining.length})`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(198,255,61,0.25)',
    borderRadius: 22,
    marginBottom: 16,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  headerText: { flex: 1 },
  eyebrow: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '900', marginTop: 2 },
  subtitle: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 2 },
  manage: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  manageText: { color: colors.text, fontWeight: '700', fontSize: 12 },
  slot: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: 3,
  },
  slotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  slotTitle: { color: colors.text, fontWeight: '800', fontSize: 14 },
  slotKcal: { color: colors.muted, fontWeight: '600' },
  slotActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swapButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.cardStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logButton: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  logText: { color: colors.accentInk, fontWeight: '800', fontSize: 13 },
  disabled: { opacity: 0.5 },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.success,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  doneText: { color: colors.accentInk, fontWeight: '800', fontSize: 12 },
  itemText: { color: colors.muted, fontSize: 13 },
  itemDone: { textDecorationLine: 'line-through', color: colors.faint },
  logAll: {
    margin: 12,
    marginTop: 4,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: colors.accentDim,
  },
  logAllText: { color: colors.accent, fontWeight: '800', fontSize: 14 },
});
