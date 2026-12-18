import {
  getCurrentNutritionTargets,
  getCurrentPlan,
  getFoodLogEntriesForDate,
  getPendingProgressionSuggestions,
  getPersonalRecordsForUser,
  getProfile,
  getWeightEntries,
  getWorkoutSessionHistory,
  updateProgressionSuggestionStatus,
  type GymSupabaseClient,
  type PendingProgressionSuggestion,
  type PersistedNutritionTargets,
  type PersistedPlan,
  type PersistedWorkoutSession,
  type PersonalRecordWithExerciseName,
} from 'api-client';
import {
  computeDailyTotals,
  countCompletedSince,
  determineNextPlannedSessionAfter,
  suggestMissedSessionOptions,
  WEEKDAY_SHORT,
  formatWeight,
  localDateString,
  startOfLocalWeek,
  weightChange,
  type UnitPreference,
  type WeightChange,
} from 'core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import EmptyState from '../../components/EmptyState';
import { staggerIn, useMotion } from '../../components/fx/motion';
import PressableScale from '../../components/fx/PressableScale';
import AppButton from '../../components/ui/AppButton';
import AppIcon, { type AppIconName } from '../../components/ui/AppIcon';
import { colors, ui } from '../../theme/theme';
import MissedSessionCard from '../plan/MissedSessionCard';
import ProgressionSuggestionCard from '../plan/ProgressionSuggestionCard';
import { loadWeekSchedule, type WeekScheduleData } from '../plan/weekScheduleData';
import { useCollapseAvatarWorldOnScroll } from '../avatar-world/pauseStore';

export interface DashboardScreenProps {
  client: GymSupabaseClient;
  userId: string;
  /** Change this (e.g. on screen focus) to reload everything; the screen itself has no navigation dependency. */
  refreshToken?: number;
  onStartSession?: (plannedSessionId: string, mergedPlannedSessionId?: string) => void;
  onStartFreeform?: () => void;
  onLogFood?: () => void;
  onLogWeight?: () => void;
  onViewWeight?: () => void;
  onViewHistory?: () => void;
  onBrowseMuscles?: () => void;
  onCreatePlan?: () => void;
  onSetTargets?: () => void;
  /** Opens the Plan tab (missed-session options). */
  onOpenPlan?: () => void;
  /** For tests: the current time. */
  now?: Date;
}

type SuggestionStatus = 'pending' | 'accepted' | 'declined' | 'overridden';

interface DashboardData {
  plan: PersistedPlan | null;
  sessions: PersistedWorkoutSession[];
  targets: PersistedNutritionTargets | null;
  totals: { calories: number; proteinG: number; carbsG: number; fatG: number };
  mostRecentPr: PersonalRecordWithExerciseName | null;
  weight: WeightChange | null;
  suggestions: (PendingProgressionSuggestion & { displayStatus: SuggestionStatus })[];
  unitPreference: UnitPreference;
  /** FR-2.5: this week on the user's chosen days; null until they pick weekdays. */
  week: WeekScheduleData | null;
}

const WEIGHT_CHANGE_DAYS = 7;
const MAX_SUGGESTION_CARDS = 3;

/** A secondary card's query: any failure (returned or thrown) just hides that card. */
async function orNull<T>(promise: Promise<{ data: T | null; error: string | null }>): Promise<T | null> {
  try {
    const result = await promise;
    return result.error ? null : result.data;
  } catch {
    return null;
  }
}

async function loadDashboard(client: GymSupabaseClient, userId: string, now: Date): Promise<DashboardData> {
  const [planRes, historyRes, targetsRes, foodRes, profileRes, records, weightEntries, suggestions] = await Promise.all([
    getCurrentPlan(client, userId),
    getWorkoutSessionHistory(client, userId),
    getCurrentNutritionTargets(client, userId),
    getFoodLogEntriesForDate(client, userId, localDateString(now)),
    getProfile(client, userId),
    orNull(getPersonalRecordsForUser(client, userId)),
    orNull(getWeightEntries(client, userId)),
    orNull(getPendingProgressionSuggestions(client, userId)),
  ]);

  const coreError = planRes.error ?? historyRes.error ?? targetsRes.error ?? foodRes.error;
  if (coreError) throw new Error(coreError);

  const mostRecentPr =
    records && records.length > 0
      ? records.reduce((a, b) => (Date.parse(a.achievedAt) > Date.parse(b.achievedAt) ? a : b))
      : null;

  let week: WeekScheduleData | null = null;
  if (planRes.data && profileRes.data) {
    try {
      week = await loadWeekSchedule({
        client,
        userId,
        plan: planRes.data,
        trainingWeekdays: profileRes.data.training_weekdays,
        trainingDaysPerWeek: profileRes.data.training_days_per_week,
        now,
      });
    } catch {
      week = null;
    }
  }

  return {
    plan: planRes.data ?? null,
    sessions: (historyRes.data ?? []).map((entry) => entry.session),
    targets: targetsRes.data ?? null,
    totals: computeDailyTotals(foodRes.data ?? []),
    mostRecentPr,
    weight: weightEntries ? weightChange(weightEntries, WEIGHT_CHANGE_DAYS) : null,
    suggestions: (suggestions ?? []).map((s) => ({ ...s, displayStatus: 'pending' as const })),
    unitPreference: profileRes.data?.unit_preference ?? 'metric',
    week,
  };
}

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatSignedWeight(deltaKg: number, unitPreference: UnitPreference): string {
  if (Math.abs(deltaKg) < 0.05) return `No change in ${WEIGHT_CHANGE_DAYS} days`;
  const sign = deltaKg > 0 ? '+' : '−';
  return `${sign}${formatWeight(Math.abs(deltaKg), unitPreference)} in ${WEIGHT_CHANGE_DAYS} days`;
}

function MacroRow({
  label,
  unit,
  eaten,
  target,
  testID,
  color,
}: {
  label: string;
  unit: string;
  eaten: number;
  target: number;
  testID: string;
  color?: string;
}) {
  const ratio = target > 0 ? eaten / target : 0;
  const over = ratio > 1;
  return (
    <View testID={testID} style={styles.macroRow}>
      <View style={styles.macroLabels}>
        <Text style={styles.macroLabel}>{label}</Text>
        <Text testID={`${testID}-value`} style={[styles.macroValue, over && styles.overText]}>
          {`${Math.round(eaten)}${unit} / ${target}${unit}`}
        </Text>
      </View>
      <View
        style={styles.barTrack}
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: target, now: Math.round(eaten) }}
      >
        <View testID={`${testID}-bar`} style={[styles.barFill, color ? { backgroundColor: color } : null, over && styles.barFillOver, { width: `${Math.min(ratio, 1) * 100}%` }]} />
      </View>
    </View>
  );
}

/**
 * UX-3/UX-6/UX-9: the home dashboard. At a glance: the next planned
 * session, this week's completed sessions, today's nutrition against the
 * current targets, body weight, pending progression suggestions to review,
 * the most recent PR, and quick-log actions. Empty states guide a user
 * with no plan or targets to set them up.
 *
 * Reloads whenever `refreshToken` changes (the navigator bumps it on
 * focus) and on pull-to-refresh. A failure in plan/targets/history/food
 * shows a retry card; a failure in the secondary cards only hides them.
 */
export default function DashboardScreen({
  client,
  userId,
  refreshToken,
  onStartSession,
  onStartFreeform,
  onLogFood,
  onLogWeight,
  onViewWeight,
  onViewHistory,
  onBrowseMuscles,
  onCreatePlan,
  onSetTargets,
  onOpenPlan,
  now: nowProp,
}: DashboardScreenProps) {
  const collapseWorldOnScroll = useCollapseAvatarWorldOnScroll();
  const { reduced } = useMotion();
  const [data, setData] = useState<DashboardData | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  // Drops results from a load that a newer load (refresh/focus) has superseded.
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const loadId = ++latestLoad.current;
    try {
      const next = await loadDashboard(client, userId, nowProp ?? new Date());
      if (loadId !== latestLoad.current) return;
      setData(next);
      setStatus('ready');
    } catch {
      if (loadId !== latestLoad.current) return;
      setStatus('error');
    } finally {
      if (loadId === latestLoad.current) setRefreshing(false);
    }
  }, [client, userId, nowProp]);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  function handleRetry() {
    setStatus('loading');
    load();
  }

  function handlePullToRefresh() {
    setRefreshing(true);
    load();
  }

  async function resolveSuggestion(
    suggestionId: string,
    update: { status: 'accepted' | 'declined' | 'overridden'; overriddenWeightKg?: number | null; overriddenReps?: number | null },
  ) {
    const result = await updateProgressionSuggestionStatus(client, userId, suggestionId, update);
    if (result.error) return;
    setData((prev) =>
      prev
        ? {
            ...prev,
            suggestions: prev.suggestions.map((s) => (s.id === suggestionId ? { ...s, displayStatus: update.status } : s)),
          }
        : prev,
    );
  }

  if (status === 'loading' && !data) {
    return (
      <View style={ui.centered}>
        <ActivityIndicator color={colors.accent} />
        <Text testID="dashboard-loading" style={ui.detail}>
          Loading...
        </Text>
      </View>
    );
  }

  if (status === 'error' && !data) {
    return (
      <View style={[ui.screen, styles.errorScreen]}>
        <View testID="dashboard-error" style={ui.card} accessibilityRole="alert">
          <Text style={ui.headline}>Couldn&apos;t load your dashboard</Text>
          <Text style={[ui.detail, styles.gapTop]}>Check your connection and try again.</Text>
          <AppButton testID="dashboard-retry" label="Retry" onPress={handleRetry} style={styles.gapTopLg} icon={<AppIcon name="retry" color={colors.accentInk} />} />
        </View>
      </View>
    );
  }

  if (!data) return null;

  const { plan, sessions, targets, totals, mostRecentPr, weight, suggestions, unitPreference, week } = data;
  const now = nowProp ?? new Date();

  // FR-2.5: with chosen weekdays, "next" comes from this week's schedule
  // (today's session, else the next one this week); without, it is the
  // session after the last completed one.
  const scheduled = week?.schedule ?? null;
  const nextEntry = scheduled?.next ?? null;
  const lastCompletedPlanned = sessions.find((s) => s.status === 'completed' && s.plannedSessionId);
  const nextSession = !plan
    ? null
    : scheduled
      ? (plan.sessions.find((s) => s.id === nextEntry?.session.id) ?? null)
      : determineNextPlannedSessionAfter(plan.sessions, lastCompletedPlanned?.plannedSessionId ?? null);
  const mergedIntoNext = nextEntry?.mergedFrom[0] ?? null;
  const nextDayNumber =
    plan && nextSession ? [...plan.sessions].sort((a, b) => a.dayOrder - b.dayOrder).indexOf(nextSession) + 1 : 0;
  const nextDetail = (() => {
    if (!plan || !nextSession) return '';
    const count = `${nextSession.exercises.length} ${nextSession.exercises.length === 1 ? 'exercise' : 'exercises'}`;
    if (!nextEntry) return `Day ${nextDayNumber} of ${plan.sessions.length} · ${count}`;
    const when =
      nextEntry.status === 'today'
        ? 'Today'
        : new Date(`${nextEntry.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' });
    return `${when} · ${count}${mergedIntoNext ? ` · plus ${mergedIntoNext.name}` : ''}`;
  })();

  const weekEntries = scheduled ? scheduled.days.flatMap((d) => d.entries) : [];
  // One session per chosen weekday (merged sessions still count; they're done with their target).
  const weekTotal = week ? Math.min(week.weekdays.length, plan?.sessions.length ?? 0) : (plan?.sessions.length ?? 0);
  const completedThisWeek = scheduled
    ? weekEntries.filter((e) => e.status === 'done').length
    : countCompletedSince(
        sessions.filter((s) => s.status === 'completed').map((s) => s.completedAt),
        startOfLocalWeek(now),
      );
  const firstMissed = scheduled?.missed[0] ?? null;
  const shownSuggestions = suggestions.slice(0, MAX_SUGGESTION_CARDS);
  const hiddenSuggestionCount = suggestions.length - shownSuggestions.length;
  const calorieRatio = targets && targets.dailyCalories > 0 ? totals.calories / targets.dailyCalories : 0;

  return (
    <ScrollView
      style={ui.screen}
      contentContainerStyle={[ui.content, styles.content]}
      testID="dashboard-screen"
      {...collapseWorldOnScroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handlePullToRefresh} tintColor={colors.accent} colors={[colors.accent]} />}
    >
      <Animated.View entering={staggerIn(0, reduced)} style={styles.greetingBlock}>
        <Text style={ui.eyebrow}>{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
        <Text testID="dashboard-greeting" style={ui.screenTitle}>
          {greeting(now)}
        </Text>
      </Animated.View>

      {status === 'error' ? (
        <View testID="dashboard-error" style={[ui.errorBox, ui.row, styles.inlineError]} accessibilityRole="alert">
          <Text style={[ui.errorText, styles.flex]}>Couldn&apos;t refresh. Showing your last loaded data.</Text>
          <Pressable testID="dashboard-retry" onPress={handleRetry} accessibilityRole="button" hitSlop={8}>
            <Text style={[ui.errorText, styles.bold]}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      <Animated.View entering={staggerIn(1, reduced)}>
        {plan && nextSession ? (
          <View testID="dashboard-next-session" style={styles.hero}>
            <LinearGradient
              colors={['#2a3a0c', '#151b0b', colors.bgRaised]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroTop}>
              <View style={styles.heroBadge}>
                <AppIcon name="bolt" color={colors.accent} size={14} />
                <Text style={styles.heroBadgeText}>Next session</Text>
              </View>
              <AppIcon name="dumbbell" color="rgba(198,255,61,0.5)" size={28} />
            </View>
            <Text testID="dashboard-next-session-name" style={styles.heroTitle}>
              {nextSession.name}
            </Text>
            <Text testID="dashboard-next-session-detail" style={styles.heroDetail}>
              {nextDetail}
            </Text>
            <AppButton
              testID="dashboard-start-session"
              label="Start session"
              haptic="impact"
              icon={<AppIcon name="play" color={colors.accentInk} size={16} />}
              onPress={() => (mergedIntoNext ? onStartSession?.(nextSession.id, mergedIntoNext.id) : onStartSession?.(nextSession.id))}
              style={styles.gapTopLg}
            />
          </View>
        ) : plan && scheduled ? (
          <View testID="dashboard-week-complete" style={styles.hero}>
            <LinearGradient colors={['#10261e', colors.bgRaised]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={styles.heroBadge}>
              <AppIcon name="check" color={colors.accent} size={14} />
              <Text style={styles.heroBadgeText}>Next session</Text>
            </View>
            <Text style={styles.heroTitle}>{firstMissed ? 'Nothing left on your schedule this week' : 'Week complete'}</Text>
            <Text style={styles.heroDetail}>
              {firstMissed ? 'You can still catch up on a missed session below.' : 'Rest up. Your next week starts on Monday.'}
            </Text>
          </View>
        ) : (
          <View style={ui.card}>
            <EmptyState
              testID="dashboard-empty-plan"
              icon="calendar"
              title="No workout plan yet"
              message="Create a plan to see your next session here."
              actionLabel="Create your plan"
              onAction={onCreatePlan}
            />
          </View>
        )}
      </Animated.View>

      {firstMissed && scheduled && week ? (
        <MissedSessionCard
          variant="compact"
          missed={firstMissed}
          options={suggestMissedSessionOptions({ schedule: scheduled, missed: firstMissed, today: week.today })}
          onSeeOptions={onOpenPlan}
        />
      ) : null}

      {plan && plan.sessions.length > 0 ? (
        <Animated.View entering={staggerIn(2, reduced)} testID="dashboard-week" style={ui.card}>
          <View style={styles.cardHeader}>
            <Text style={ui.eyebrow}>This week</Text>
            <AppIcon name="calendar" color={colors.muted} size={16} />
          </View>
          <Text testID="dashboard-week-count" style={styles.cardHeadline}>
            {`${completedThisWeek} of ${weekTotal} sessions`}
          </Text>
          {scheduled ? (
            // One dot per weekday: filled when done, outlined red when missed, faint on rest days.
            <View style={styles.weekDays}>
              {scheduled.days.map((day) => {
                const entry = day.entries[0];
                const dotStyle = !entry
                  ? styles.weekDayRest
                  : entry.status === 'done'
                    ? styles.weekDotDone
                    : entry.status === 'missed'
                      ? styles.weekDotMissed
                      : null;
                const isToday = day.date === week?.today;
                return (
                  <View key={day.date} style={styles.weekDayCol} testID={`dashboard-week-day-${day.date}`}>
                    <View style={[styles.weekDot, dotStyle, isToday && styles.weekDotToday]}>
                      {entry?.status === 'done' ? <AppIcon name="check" color={colors.accentInk} size={14} /> : null}
                    </View>
                    <Text style={[styles.weekDayLabel, isToday && styles.weekDayLabelToday]}>{WEEKDAY_SHORT[day.weekday].charAt(0)}</Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.weekDots}>
              {plan.sessions.map((s, index) => (
                <View key={s.id} style={[styles.weekBar, index < completedThisWeek && styles.weekBarDone]} />
              ))}
            </View>
          )}
        </Animated.View>
      ) : null}

      <Animated.View entering={staggerIn(3, reduced)}>
        {targets ? (
          <View testID="dashboard-nutrition" style={ui.card}>
            <View style={styles.cardHeader}>
              <Text style={ui.eyebrow}>Today&apos;s nutrition</Text>
              <AppIcon name="flame" color={colors.muted} size={16} />
            </View>
            <View style={styles.calorieRow}>
              <CalorieRing ratio={calorieRatio} />
              <View style={styles.flex}>
                <Text testID="dashboard-calories-remaining" style={styles.cardHeadline}>
                  {totals.calories <= targets.dailyCalories
                    ? `${Math.round(targets.dailyCalories - totals.calories)} kcal left`
                    : `${Math.round(totals.calories - targets.dailyCalories)} kcal over`}
                </Text>
                <MacroRow testID="dashboard-macro-calories" label="Calories" unit="" eaten={totals.calories} target={targets.dailyCalories} color={colors.accent} />
              </View>
            </View>
            <View style={styles.macroGrid}>
              <MacroRow testID="dashboard-macro-protein" label="Protein" unit="g" eaten={totals.proteinG} target={targets.proteinG} color="#60a5fa" />
              <MacroRow testID="dashboard-macro-carbs" label="Carbs" unit="g" eaten={totals.carbsG} target={targets.carbsG} color="#f59e0b" />
              <MacroRow testID="dashboard-macro-fat" label="Fat" unit="g" eaten={totals.fatG} target={targets.fatG} color="#f472b6" />
            </View>
          </View>
        ) : (
          <View style={ui.card}>
            <EmptyState
              testID="dashboard-empty-targets"
              icon="target"
              title="No nutrition targets yet"
              message="Set your daily targets to track calories and macros here."
              actionLabel="Set nutrition targets"
              onAction={onSetTargets}
            />
          </View>
        )}
      </Animated.View>

      <Animated.View entering={staggerIn(4, reduced)} style={styles.tileRow}>
        {weight ? (
          <PressableScale
            testID="dashboard-weight"
            style={[ui.card, styles.tile]}
            onPress={onViewWeight}
            accessibilityRole="button"
            accessibilityLabel="Body weight, view trend"
          >
            <View style={styles.cardHeader}>
              <Text style={ui.eyebrow}>Body weight</Text>
              <AppIcon name="trend" color={colors.muted} size={16} />
            </View>
            <Text testID="dashboard-weight-latest" style={styles.tileValue}>
              {formatWeight(weight.latestKg, unitPreference)}
            </Text>
            <Text testID="dashboard-weight-change" style={ui.detail}>
              {weight.deltaKg === null ? 'Log again over the week to see your trend' : formatSignedWeight(weight.deltaKg, unitPreference)}
            </Text>
          </PressableScale>
        ) : (
          <PressableScale testID="dashboard-weight-empty" style={[ui.card, styles.tile]} onPress={onLogWeight} accessibilityRole="button">
            <View style={styles.cardHeader}>
              <Text style={ui.eyebrow}>Body weight</Text>
              <AppIcon name="scale" color={colors.muted} size={16} />
            </View>
            <Text style={ui.detail}>Log your first weigh-in to start a trend.</Text>
          </PressableScale>
        )}

        {mostRecentPr ? (
          <View testID="dashboard-recent-pr" style={[ui.card, styles.tile, styles.prTile]}>
            <View style={styles.cardHeader}>
              <Text style={ui.eyebrow}>Recent achievement</Text>
              <AppIcon name="trophy" color={colors.warn} size={16} />
            </View>
            <Text testID="dashboard-recent-pr-detail" style={styles.prText}>
              {`${mostRecentPr.exerciseName}: ${mostRecentPr.repCount}-rep PR at ${formatWeight(mostRecentPr.weightKg, unitPreference)}`}
            </Text>
            <Text style={[ui.meta, styles.gapTop]}>
              {new Date(mostRecentPr.achievedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </Text>
          </View>
        ) : null}
      </Animated.View>

      {shownSuggestions.length > 0 ? (
        <View testID="dashboard-suggestions" style={styles.section}>
          <Text style={ui.sectionTitle}>Progression to review</Text>
          {shownSuggestions.map((s) => (
            <ProgressionSuggestionCard
              key={s.id}
              exerciseId={s.exerciseId}
              exerciseName={s.exerciseName}
              action={s.action}
              suggestedWeightKg={s.suggestedWeightKg}
              suggestedReps={s.suggestedReps}
              rationale={s.rationale}
              status={s.displayStatus}
              onAccept={() => resolveSuggestion(s.id, { status: 'accepted' })}
              onDecline={() => resolveSuggestion(s.id, { status: 'declined' })}
              onOverride={(overriddenWeightKg, overriddenReps) =>
                resolveSuggestion(s.id, { status: 'overridden', overriddenWeightKg, overriddenReps })
              }
            />
          ))}
          {hiddenSuggestionCount > 0 ? (
            <Text testID="dashboard-suggestions-more" style={ui.detail}>
              {`+${hiddenSuggestionCount} more after these`}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Text style={ui.sectionTitle}>Quick actions</Text>
      <View style={styles.quickActions}>
        <QuickAction testID="dashboard-quick-log-food" icon="food" label="Log food" onPress={onLogFood} />
        <QuickAction testID="dashboard-quick-log-weight" icon="scale" label="Log weight" onPress={onLogWeight} />
        <QuickAction testID="dashboard-quick-start-freeform" icon="dumbbell" label="Freeform workout" onPress={onStartFreeform} />
        <QuickAction testID="dashboard-quick-view-history" icon="history" label="History" onPress={onViewHistory} />
        <QuickAction testID="dashboard-quick-browse-muscles" icon="body" label="Browse muscles" onPress={onBrowseMuscles} />
      </View>
    </ScrollView>
  );
}

function QuickAction({ testID, icon, label, onPress }: { testID: string; icon: AppIconName; label: string; onPress?: () => void }) {
  return (
    <PressableScale testID={testID} style={styles.quickButton} onPress={onPress} accessibilityRole="button">
      <View style={styles.quickIcon}>
        <AppIcon name={icon} color={colors.accent} size={18} />
      </View>
      <Text style={styles.quickButtonText}>{label}</Text>
    </PressableScale>
  );
}

const RING = 64;
const RING_STROKE = 7;
const RING_R = (RING - RING_STROKE) / 2;
const RING_C = 2 * Math.PI * RING_R;

/** Today's calories as a ring that fills toward the target (amber once over). */
function CalorieRing({ ratio }: { ratio: number }) {
  const over = ratio > 1;
  const shown = Math.min(Math.max(ratio, 0), 1);
  return (
    <View style={styles.ringWrap}>
      <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`}>
        <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke="rgba(255,255,255,0.08)" strokeWidth={RING_STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={RING_R}
          stroke={over ? colors.warn : colors.accent}
          strokeWidth={RING_STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${RING_C} ${RING_C}`}
          strokeDashoffset={RING_C * (1 - shown)}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringText}>{`${Math.round(ratio * 100)}%`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The avatar world strip sits right above: start the content close under it.
  content: { paddingTop: 4, paddingBottom: 40 },
  flex: { flex: 1 },
  bold: { fontWeight: '800' },
  gapTop: { marginTop: 4 },
  gapTopLg: { marginTop: 16 },
  errorScreen: { padding: 16, justifyContent: 'center' },
  greetingBlock: { marginBottom: 18, gap: 4 },
  inlineError: { justifyContent: 'space-between', gap: 8 },
  hero: {
    borderRadius: 24,
    padding: 20,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(198,255,61,0.2)',
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: colors.accentDim,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  heroBadgeText: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  heroTitle: { color: colors.text, fontSize: 26, fontWeight: '900', marginTop: 14, letterSpacing: -0.3 },
  heroDetail: { color: colors.muted, fontSize: 14, marginTop: 6 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardHeadline: { color: colors.text, fontSize: 20, fontWeight: '800', marginBottom: 8 },
  weekDots: { flexDirection: 'row', gap: 6, marginTop: 4 },
  weekBar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)' },
  weekBarDone: { backgroundColor: colors.accent },
  weekDays: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  weekDayCol: { alignItems: 'center', gap: 6 },
  weekDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDotDone: { backgroundColor: colors.accent },
  weekDotMissed: { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.danger },
  weekDotToday: { borderWidth: 2, borderColor: colors.text },
  weekDayRest: { backgroundColor: 'rgba(255,255,255,0.03)' },
  weekDayLabel: { fontSize: 11, color: colors.faint, fontWeight: '700' },
  weekDayLabelToday: { color: colors.text },
  calorieRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringWrap: { width: RING, height: RING },
  ringCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  ringText: { color: colors.text, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  macroGrid: { marginTop: 8 },
  macroRow: { marginTop: 10 },
  macroLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  macroLabel: { fontSize: 13, color: colors.text, fontWeight: '700' },
  macroValue: { fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
  overText: { color: colors.warn },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  barFillOver: { backgroundColor: colors.warn },
  tileRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexBasis: 220, marginBottom: 14 },
  tileValue: { color: colors.text, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'], marginBottom: 4 },
  prTile: { borderColor: 'rgba(255,181,71,0.25)' },
  prText: { color: colors.text, fontSize: 15, fontWeight: '700', lineHeight: 21 },
  section: { marginBottom: 12 },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  quickButton: {
    width: '48.5%',
    minHeight: 64,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  quickIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  quickButtonText: { color: colors.text, fontWeight: '700', fontSize: 14, flexShrink: 1 },
});
