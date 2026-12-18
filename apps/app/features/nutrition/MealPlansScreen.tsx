import {
  archiveMealTemplate,
  followMealPlan,
  getProfile,
  listCuratedMealTemplates,
  listMyMealTemplates,
  stopMealPlan,
  type GymSupabaseClient,
  type MealTemplateItemForDisplay,
  type MealTemplateWithItems,
  type PersistedNutritionTargets,
} from 'api-client';
import {
  computeTemplateTotals,
  goalToPlanStyle,
  itemsForDate,
  MEAL_PLAN_CUISINES,
  MEAL_PLAN_STYLES,
  scaleFactorFor,
  scaleTemplateToTargets,
  type MealPlanCuisine,
  type MealPlanStyle,
} from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import EmptyState from '../../components/EmptyState';
import AppIcon from '../../components/ui/AppIcon';
import { colors } from '../../theme/theme';
import { shortFoodName } from './components/foodDisplayName';
import { MACRO_COLORS } from './components/MacroBarsCard';
import { formatPortion, MEAL_SLOT_LABEL, MEAL_SLOTS } from './components/MealSlotCard';

export interface MealPlansScreenProps {
  client: GymSupabaseClient;
  userId: string;
  targets: PersistedNutritionTargets | null;
  /** Template the user follows now, if any. */
  activeTemplateId: string | null;
  /** Local date plans start on (today). */
  today: string;
  /** Called after following or stopping a plan, to return to the diary. */
  onDone: () => void;
  onCancel: () => void;
}

type Tab = 'starter' | 'mine';

export const STYLE_LABEL: Record<MealPlanStyle, string> = {
  lean: 'Lean',
  balanced: 'Balanced',
  mass: 'Mass',
};
export const STYLE_HINT: Record<MealPlanStyle, string> = {
  lean: 'Fat loss',
  balanced: 'Strength & fitness',
  mass: 'Muscle gain',
};
export const CUISINE_LABEL: Record<MealPlanCuisine, string> = {
  indian_veg: 'Indian veg',
  indian_nonveg: 'Indian non-veg',
  western: 'Western',
};
const STYLE_GRADIENT: Record<MealPlanStyle, readonly [string, string]> = {
  lean: ['#12303a', '#0f171c'],
  balanced: ['#1f2a12', '#12160d'],
  mass: ['#3a2412', '#1a120c'],
};

/**
 * FR-7.6/FR-7.7: shows a template as the user would follow it. Curated plans
 * are scaled to the user's calorie target; the user's own templates are
 * shown (and followed) as saved.
 */
export function previewItems(
  template: MealTemplateWithItems,
  targets: PersistedNutritionTargets | null,
  date: string,
): MealTemplateItemForDisplay[] {
  const dayItems = itemsForDate(template.items, date);
  if (template.source !== 'curated' || !targets) return dayItems;
  return scaleTemplateToTargets(dayItems, targets.dailyCalories)?.items ?? dayItems;
}

/**
 * FR-7.5–FR-7.7 (flow 2.8): browse curated starter plans by style and
 * cuisine (style preselected from the profile goal) or the user's own
 * templates, preview a day, and follow one. Portion scaling comes from
 * packages/core; this screen only shows and stores its result.
 */
export default function MealPlansScreen({
  client,
  userId,
  targets,
  activeTemplateId,
  today,
  onDone,
  onCancel,
}: MealPlansScreenProps) {
  const [tab, setTab] = useState<Tab>('starter');
  const [style, setStyle] = useState<MealPlanStyle | null>(null);
  const [cuisine, setCuisine] = useState<MealPlanCuisine | null>(null);
  const [styleReady, setStyleReady] = useState(false);
  const [curated, setCurated] = useState<MealTemplateWithItems[] | null>(null);
  const [mine, setMine] = useState<MealTemplateWithItems[] | null>(null);
  const [selected, setSelected] = useState<MealTemplateWithItems | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preselect the style matching the profile goal (FR-7.6); the user can clear it.
  useEffect(() => {
    let cancelled = false;
    getProfile(client, userId).then((res) => {
      if (cancelled) return;
      const goal = res.data?.goal;
      if (goal) setStyle(goalToPlanStyle(goal));
      setStyleReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [client, userId]);

  useEffect(() => {
    if (!styleReady) return;
    let cancelled = false;
    setCurated(null);
    listCuratedMealTemplates(client, { style, cuisine }).then((res) => {
      if (cancelled) return;
      if (res.error) setError(res.error);
      setCurated(res.data ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [client, style, cuisine, styleReady]);

  const loadMine = useCallback(async () => {
    const res = await listMyMealTemplates(client, userId);
    if (res.error) setError(res.error);
    setMine(res.data ?? []);
  }, [client, userId]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  async function handleFollow(template: MealTemplateWithItems) {
    setBusy(true);
    setError(null);
    const factor =
      template.source === 'curated' && targets
        ? (scaleFactorFor(itemsForDate(template.items, today), targets.dailyCalories) ?? 1)
        : 1;
    const res = await followMealPlan(client, userId, {
      templateId: template.id,
      scaleFactor: factor,
      nutritionTargetId: targets?.id ?? null,
      startedOn: today,
    });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    onDone();
  }

  async function handleStop() {
    setBusy(true);
    setError(null);
    const res = await stopMealPlan(client, userId, today);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    onDone();
  }

  async function handleArchive(templateId: string) {
    const res = await archiveMealTemplate(client, userId, templateId);
    if (res.error) {
      setError(res.error);
      return;
    }
    await loadMine();
  }

  if (selected) {
    return (
      <PlanDetail
        template={selected}
        targets={targets}
        today={today}
        isActive={selected.id === activeTemplateId}
        busy={busy}
        error={error}
        onFollow={() => handleFollow(selected)}
        onStop={handleStop}
        onBack={() => {
          setError(null);
          setSelected(null);
        }}
      />
    );
  }

  const list = tab === 'starter' ? curated : mine;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      testID="meal-plans-screen"
    >
      <View style={styles.topRow}>
        <Pressable
          testID="meal-plans-back"
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Back to diary"
          style={styles.back}
        >
          <AppIcon name="chevron-left" color={colors.text} size={20} />
        </Pressable>
        <Text style={styles.title}>Meal plans</Text>
      </View>
      <Text style={styles.lead}>
        Pick a plan and eat the same dishes all week. Log each meal with one tap from your diary.
      </Text>

      {activeTemplateId ? (
        <Pressable
          testID="meal-plans-stop"
          onPress={handleStop}
          disabled={busy}
          style={styles.stopRow}
          accessibilityRole="button"
        >
          <AppIcon name="close" color={colors.danger} size={16} />
          <Text style={styles.stopText}>Stop following my current plan</Text>
        </Pressable>
      ) : null}

      <View style={styles.tabs}>
        <TabButton
          testID="meal-plans-tab-starter"
          label="Starter plans"
          active={tab === 'starter'}
          onPress={() => setTab('starter')}
        />
        <TabButton
          testID="meal-plans-tab-mine"
          label="My templates"
          active={tab === 'mine'}
          onPress={() => setTab('mine')}
        />
      </View>

      {tab === 'starter' ? (
        <>
          <ChipRow>
            <Chip
              testID="meal-plans-style-all"
              label="All goals"
              active={style === null}
              onPress={() => setStyle(null)}
            />
            {MEAL_PLAN_STYLES.map((s) => (
              <Chip
                key={s}
                testID={`meal-plans-style-${s}`}
                label={`${STYLE_LABEL[s]} · ${STYLE_HINT[s]}`}
                active={style === s}
                onPress={() => setStyle(s)}
              />
            ))}
          </ChipRow>
          <ChipRow>
            <Chip
              testID="meal-plans-cuisine-all"
              label="All food"
              active={cuisine === null}
              onPress={() => setCuisine(null)}
            />
            {MEAL_PLAN_CUISINES.map((c) => (
              <Chip
                key={c}
                testID={`meal-plans-cuisine-${c}`}
                label={CUISINE_LABEL[c]}
                active={cuisine === c}
                onPress={() => setCuisine(c)}
              />
            ))}
          </ChipRow>
          <Text style={styles.disclaimer} testID="meal-plans-disclaimer">
            Starter plans are general examples built from standard foods and scaled to your calorie
            target. They are not medical or dietetic advice.
          </Text>
        </>
      ) : null}

      {error ? (
        <Text testID="meal-plans-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {list == null ? (
        <Text style={styles.muted} testID="meal-plans-loading">
          Loading…
        </Text>
      ) : list.length === 0 ? (
        tab === 'mine' ? (
          <EmptyState
            testID="meal-plans-mine-empty"
            icon="food"
            title="No templates yet"
            message={
              'Log a day you liked, then choose "Save day as template" in the diary to repeat it all week.'
            }
          />
        ) : (
          <Text style={styles.muted}>No starter plans match these filters.</Text>
        )
      ) : (
        list.map((template) => (
          <PlanCard
            key={template.id}
            template={template}
            targets={targets}
            today={today}
            isActive={template.id === activeTemplateId}
            onOpen={() => setSelected(template)}
            onArchive={template.source === 'user' ? () => handleArchive(template.id) : undefined}
          />
        ))
      )}
    </ScrollView>
  );
}

function PlanCard({
  template,
  targets,
  today,
  isActive,
  onOpen,
  onArchive,
}: {
  template: MealTemplateWithItems;
  targets: PersistedNutritionTargets | null;
  today: string;
  isActive: boolean;
  onOpen: () => void;
  onArchive?: () => void;
}) {
  const items = previewItems(template, targets, today);
  const totals = computeTemplateTotals(items);
  const gradient = template.style
    ? STYLE_GRADIENT[template.style]
    : (['#1b1f27', '#101318'] as const);
  return (
    <Pressable
      testID={`meal-plan-card-${template.id}`}
      onPress={onOpen}
      style={styles.planCard}
      accessibilityRole="button"
      accessibilityLabel={`${template.name}, ${Math.round(totals.calories)} kcal a day`}
    >
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.planHeader}
      >
        <View style={styles.badgeRow}>
          {template.style ? (
            <Badge label={STYLE_LABEL[template.style]} />
          ) : (
            <Badge label="My template" />
          )}
          {template.cuisine ? <Badge label={CUISINE_LABEL[template.cuisine]} /> : null}
          {isActive ? <Badge label="Following" accent /> : null}
        </View>
        <Text style={styles.planName}>{template.name}</Text>
        {template.description ? (
          <Text style={styles.planDescription}>{template.description}</Text>
        ) : null}
        <View style={styles.planStats}>
          <Text style={styles.planKcal} testID={`meal-plan-card-${template.id}-kcal`}>
            {Math.round(totals.calories)}
            <Text style={styles.planKcalUnit}> kcal/day</Text>
          </Text>
          <MacroSplit proteinG={totals.proteinG} carbsG={totals.carbsG} fatG={totals.fatG} />
        </View>
      </LinearGradient>
      <View style={styles.planSlots}>
        {MEAL_SLOTS.map((slot) => {
          const names = items
            .filter((i) => i.mealSlot === slot)
            .map((i) => shortFoodName(i.foodName));
          if (names.length === 0) return null;
          return (
            <Text key={slot} style={styles.planSlotText} numberOfLines={1}>
              <Text style={styles.planSlotLabel}>{MEAL_SLOT_LABEL[slot]}: </Text>
              {names.join(', ')}
            </Text>
          );
        })}
      </View>
      {onArchive ? (
        <Pressable
          testID={`meal-plan-card-${template.id}-archive`}
          onPress={onArchive}
          style={styles.archive}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${template.name}`}
        >
          <AppIcon name="trash" color={colors.muted} size={14} />
          <Text style={styles.archiveText}>Remove</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function PlanDetail({
  template,
  targets,
  today,
  isActive,
  busy,
  error,
  onFollow,
  onStop,
  onBack,
}: {
  template: MealTemplateWithItems;
  targets: PersistedNutritionTargets | null;
  today: string;
  isActive: boolean;
  busy: boolean;
  error: string | null;
  onFollow: () => void;
  onStop: () => void;
  onBack: () => void;
}) {
  const items = previewItems(template, targets, today);
  const totals = computeTemplateTotals(items);
  const scaled = template.source === 'curated' && targets != null;
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      testID="meal-plan-detail"
    >
      <View style={styles.topRow}>
        <Pressable
          testID="meal-plan-detail-back"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to meal plans"
          style={styles.back}
        >
          <AppIcon name="chevron-left" color={colors.text} size={20} />
        </Pressable>
        <Text style={styles.title} numberOfLines={2}>
          {template.name}
        </Text>
      </View>
      {template.description ? <Text style={styles.lead}>{template.description}</Text> : null}

      <View style={styles.detailSummary}>
        <Text style={styles.planKcal} testID="meal-plan-detail-kcal">
          {Math.round(totals.calories)}
          <Text style={styles.planKcalUnit}> kcal/day</Text>
        </Text>
        <MacroSplit proteinG={totals.proteinG} carbsG={totals.carbsG} fatG={totals.fatG} />
        <Text style={styles.muted}>
          {scaled
            ? `Portions scaled to your ${targets!.dailyCalories} kcal target.`
            : template.source === 'user'
              ? 'Portions as you saved them.'
              : 'Set up your nutrition targets to scale these portions to you.'}
        </Text>
      </View>

      {MEAL_SLOTS.map((slot) => {
        const slotItems = items.filter((i) => i.mealSlot === slot);
        if (slotItems.length === 0) return null;
        return (
          <View key={slot} style={styles.detailSlot}>
            <Text style={styles.detailSlotTitle}>
              {MEAL_SLOT_LABEL[slot]} · {Math.round(computeTemplateTotals(slotItems).calories)} kcal
            </Text>
            {slotItems.map((item) => (
              <View key={item.id} style={styles.detailItem}>
                <Text style={styles.detailItemName} numberOfLines={2}>
                  {item.foodName}
                </Text>
                <Text style={styles.detailItemPortion}>
                  {formatPortion(item.portionQuantity, item.portionDescription)}
                </Text>
              </View>
            ))}
          </View>
        );
      })}

      {error ? (
        <Text testID="meal-plans-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {isActive ? (
        <Pressable
          testID="meal-plan-stop"
          onPress={onStop}
          disabled={busy}
          style={styles.secondaryButton}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryButtonText}>
            {busy ? 'Stopping…' : 'Stop following this plan'}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          testID="meal-plan-follow"
          onPress={onFollow}
          disabled={busy}
          style={[styles.primaryButton, busy && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>
            {busy ? 'Starting…' : 'Follow this plan all week'}
          </Text>
        </Pressable>
      )}
      {template.source === 'curated' ? (
        <Text style={styles.disclaimer}>
          A general example, not medical or dietetic advice. Swap any food from your diary.
        </Text>
      ) : null}
    </ScrollView>
  );
}

function MacroSplit({
  proteinG,
  carbsG,
  fatG,
}: {
  proteinG: number;
  carbsG: number;
  fatG: number;
}) {
  const kcalP = proteinG * 4;
  const kcalC = carbsG * 4;
  const kcalF = fatG * 9;
  const sum = kcalP + kcalC + kcalF || 1;
  return (
    <View style={styles.macroSplit}>
      <View style={styles.macroBar}>
        <View style={{ flex: kcalP / sum, backgroundColor: MACRO_COLORS.protein }} />
        <View style={{ flex: kcalC / sum, backgroundColor: MACRO_COLORS.carbs }} />
        <View style={{ flex: kcalF / sum, backgroundColor: MACRO_COLORS.fat }} />
      </View>
      <Text style={styles.macroText}>
        P {Math.round(proteinG)}g · C {Math.round(carbsG)}g · F {Math.round(fatG)}g
      </Text>
    </View>
  );
}

function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
    >
      {children}
    </ScrollView>
  );
}

function Chip({
  label,
  active,
  onPress,
  testID,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function TabButton({
  label,
  active,
  onPress,
  testID,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={[styles.tab, active && styles.tabActive]}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Badge({ label, accent }: { label: string; accent?: boolean }) {
  return (
    <View style={[styles.badge, accent && styles.badgeAccent]}>
      <Text style={[styles.badgeText, accent && styles.badgeTextAccent]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 26, fontWeight: '900', color: colors.text, letterSpacing: -0.4 },
  lead: { color: colors.muted, fontSize: 14, marginBottom: 14, lineHeight: 20 },
  muted: { color: colors.muted, fontSize: 13, marginVertical: 8 },
  error: { color: colors.danger, marginVertical: 8, fontWeight: '600' },
  disclaimer: { color: colors.faint, fontSize: 11, lineHeight: 16, marginVertical: 10 },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.dangerDim,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  stopText: { color: colors.danger, fontWeight: '700' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 4,
    marginBottom: 12,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: colors.cardStrong },
  tabText: { color: colors.muted, fontWeight: '700' },
  tabTextActive: { color: colors.text },
  chipRow: { gap: 8, paddingVertical: 4, marginBottom: 4 },
  chip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: '700', fontSize: 12 },
  chipTextActive: { color: colors.accentInk },
  planCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    marginBottom: 14,
    overflow: 'hidden',
  },
  planHeader: { padding: 16, gap: 6 },
  badgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  badge: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  badgeAccent: { backgroundColor: colors.accent },
  badgeText: { color: colors.text, fontSize: 11, fontWeight: '800' },
  badgeTextAccent: { color: colors.accentInk },
  planName: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 2 },
  planDescription: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  planStats: { marginTop: 6, gap: 8 },
  planKcal: { color: colors.text, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  planKcalUnit: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  planSlots: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  planSlotText: { color: colors.muted, fontSize: 13 },
  planSlotLabel: { color: colors.text, fontWeight: '700' },
  archive: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  archiveText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  macroSplit: { gap: 6 },
  macroBar: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  macroText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  detailSummary: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
    gap: 8,
    marginBottom: 14,
  },
  detailSlot: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
  },
  detailSlotTitle: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 6,
  },
  detailItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
  },
  detailItemName: { flex: 1, color: colors.text, fontSize: 14 },
  detailItemPortion: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: 16,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  primaryButtonText: { color: colors.accentInk, fontWeight: '800', fontSize: 15 },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 16,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  secondaryButtonText: { color: colors.text, fontWeight: '800', fontSize: 15 },
  disabled: { opacity: 0.6 },
});
