import {
  acceptPlanWithPreferences,
  buildRegenerationPreview,
  createWorkoutPlan,
  generateInitialPlan,
  getCurrentPlan,
  getMuscleKeysForExercises,
  getProfile,
  listMuscleGroups,
  updateTrainingWeekdays,
  type GymSupabaseClient,
  type PersistedPlan,
  type PersistedSession,
  type ProfileRow,
  type RegenerationPreview,
} from 'api-client';
import {
  WEEKDAY_SHORT,
  defaultWeekdays,
  formatRir,
  suggestMissedSessionOptions,
  supersetLabels,
  validPlanPreferences,
  validWeekdays,
  type EntryStatus,
  type FitnessLevel,
  type Goal,
  type MissedOption,
  type MonthSchedule,
  type PlanPreferences,
  type ScheduleEntry,
  type Weekday,
} from 'core';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import ExerciseDemoPanel, { DemoModelCredit } from '../../components/ExerciseDemoPanel';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { useCollapseAvatarWorldOnScroll, usePauseAvatarWorld } from '../avatar-world/pauseStore';
import { useExerciseMuscles } from '../exercise-demo/useExerciseMuscles';
import DayFocusEditor from './DayFocusEditor';
import MissedSessionCard from './MissedSessionCard';
import MonthCalendar from './MonthCalendar';
import RegeneratePlanPrompt from './RegeneratePlanPrompt';
import WeekdayPicker from './WeekdayPicker';
import {
  applyMissedOption,
  loadMonthSchedule,
  loadWeekSchedule,
  undoChoice,
  weekOffsetFor,
  type WeekScheduleData,
} from './weekScheduleData';
import { colors } from '../../theme/theme';

export interface WorkoutPlanScreenProps {
  client?: GymSupabaseClient;
  userId: string;
  onPlanRegenerated?: () => void;
  /** Starts a planned session (and a missed one merged into it, if any). */
  onStartSession?: (plannedSessionId: string, mergedPlannedSessionId?: string) => void;
  /** For tests: the current time. */
  now?: Date;
}

async function safe<T>(call: () => Promise<{ data: T | null; error: string | null }>): Promise<T | null> {
  try {
    const result = await call();
    return result.error ? null : result.data;
  } catch {
    return null;
  }
}

const STATUS_LABEL: Record<EntryStatus, string> = {
  done: 'Done ✓',
  today: 'Today',
  upcoming: '',
  missed: 'Missed',
  skipped: 'Skipped',
  merged: 'Merged',
};

function dayLabel(date: string): { weekday: string; day: number; month: string } {
  const [y, m, d] = date.split('-').map(Number);
  const js = new Date(y, m - 1, d);
  const weekday = (((js.getDay() + 6) % 7) + 1) as Weekday;
  return { weekday: WEEKDAY_SHORT[weekday], day: d, month: js.toLocaleDateString(undefined, { month: 'short' }) };
}

function weekTitle(offset: number): string {
  if (offset === 0) return 'This week';
  if (offset === 1) return 'Next week';
  if (offset === -1) return 'Last week';
  return offset > 0 ? `In ${offset} weeks` : `${-offset} weeks ago`;
}

/**
 * FR-2.1–FR-2.6/AC-1/AC-2/AC-16/AC-17/NFR-7: the user's workout plan as a
 * week on their chosen training days (FR-2.5), with missed sessions
 * flagged and rule-based options to fix them (FR-2.6; resolves OQ-5, see
 * docs/decisions/OQ-5-session-rescheduling.md). Until weekdays are
 * picked, the plan shows as its day-ordered list with a day picker.
 * FR-2.8: a Week | Month switch; both page into past and future, and only
 * the current week is actionable.
 * Regeneration previews a diff before committing (FR-2.4), each exercise
 * keeps its "why" disclosure (NFR-7) and movement demo (one open at a
 * time; each figure is a GL canvas).
 */
export default function WorkoutPlanScreen({
  client = getSupabaseClient(),
  userId,
  onPlanRegenerated,
  onStartSession,
  now,
}: WorkoutPlanScreenProps) {
  const [loaded, setLoaded] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<PersistedPlan | null>(null);
  const [preview, setPreview] = useState<RegenerationPreview | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedExerciseIds, setExpandedExerciseIds] = useState<Set<string>>(new Set());
  // Keyed by prescribed-exercise row id: the same exercise can appear in several sessions.
  const [openDemoRowId, setOpenDemoRowId] = useState<string | null>(null);
  // NFR-9: only one 3D view renders at a time — pause the avatar world while a demo is open.
  usePauseAvatarWorld(openDemoRowId !== null);
  const collapseWorldOnScroll = useCollapseAvatarWorldOnScroll();
  const exerciseMuscles = useExerciseMuscles(client);

  const [profileDays, setProfileDays] = useState<{
    count: number;
    weekdays: number[] | null;
    goal: Goal;
    fitnessLevel: FitnessLevel;
    planPreferences: ProfileRow['plan_preferences'];
  } | null>(null);
  // FR-2.7: the day-focus editor, an unsaved preference being previewed, and the post-weekday-change offer.
  const [editingFocus, setEditingFocus] = useState(false);
  const [pendingPreferences, setPendingPreferences] = useState<PlanPreferences | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const [focusError, setFocusError] = useState<string | null>(null);
  const [daysChangedPrompt, setDaysChangedPrompt] = useState(false);
  const [editingDays, setEditingDays] = useState(false);
  const [savingDays, setSavingDays] = useState(false);
  const [daysError, setDaysError] = useState<string | null>(null);
  // FR-2.8: week or month view, each navigable into the past and future.
  const [view, setView] = useState<'week' | 'month'>('week');
  const [weekOffset, setWeekOffset] = useState(0);
  const [week, setWeek] = useState<WeekScheduleData | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);
  const [month, setMonth] = useState<MonthSchedule | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [muscleInfo, setMuscleInfo] = useState<{ byExercise: Record<string, string[]>; names: Record<string, string> }>({
    byExercise: {},
    names: {},
  });

  useEffect(() => {
    async function load() {
      const [planResult, profile] = await Promise.all([getCurrentPlan(client, userId), safe(() => getProfile(client, userId))]);
      if (planResult.error) {
        setError(planResult.error);
      } else {
        setCurrentPlan(planResult.data);
      }
      if (profile) {
        setProfileDays({
          count: profile.training_days_per_week,
          weekdays: profile.training_weekdays ?? null,
          goal: profile.goal,
          fitnessLevel: profile.fitness_level,
          planPreferences: profile.plan_preferences ?? null,
        });
      }
      setLoaded(true);
    }
    load();
  }, [client, userId]);

  // Muscles per exercise, for the merge option's "both work your …" reason.
  useEffect(() => {
    if (!currentPlan) return;
    const ids = currentPlan.sessions.flatMap((s) => s.exercises.map((ex) => ex.exerciseId));
    Promise.all([safe(() => getMuscleKeysForExercises(client, ids)), safe(() => listMuscleGroups(client))]).then(([keys, groups]) => {
      setMuscleInfo({
        byExercise: Object.fromEntries([...(keys?.entries() ?? [])].map(([id, k]) => [id, k.primary])),
        names: Object.fromEntries((groups ?? []).map((g) => [g.key, g.display_name])),
      });
    });
  }, [client, currentPlan]);

  const refreshWeek = useCallback(async () => {
    if (!currentPlan || !profileDays) {
      setWeek(null);
      return;
    }
    const data = await loadWeekSchedule({
      client,
      userId,
      plan: currentPlan,
      trainingWeekdays: profileDays.weekdays,
      trainingDaysPerWeek: profileDays.count,
      now,
      weekOffset,
    });
    setWeek(data);
  }, [client, userId, currentPlan, profileDays, now, weekOffset]);

  useEffect(() => {
    refreshWeek();
  }, [refreshWeek]);

  useEffect(() => {
    if (view !== 'month' || !currentPlan || !profileDays) return;
    let cancelled = false;
    loadMonthSchedule({
      client,
      userId,
      plan: currentPlan,
      trainingWeekdays: profileDays.weekdays,
      trainingDaysPerWeek: profileDays.count,
      now,
      monthOffset,
    }).then((data) => {
      if (!cancelled) setMonth(data);
    });
    return () => {
      cancelled = true;
    };
  }, [view, client, userId, currentPlan, profileDays, now, monthOffset]);

  function openWeekOf(date: string) {
    setWeekOffset(weekOffsetFor(now ?? new Date(), date));
    setView('week');
  }

  async function handleGenerateInitial() {
    setError(null);
    setGenerating(true);
    const result = await generateInitialPlan(client, userId);
    setGenerating(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setCurrentPlan(result.data);
    onPlanRegenerated?.();
  }

  async function handleRequestRegenerate() {
    setError(null);
    setPreviewLoading(true);
    const result = await buildRegenerationPreview(client, userId);
    setPreviewLoading(false);
    if (result.error || !result.data) {
      setError(result.error ?? 'Failed to build a regeneration preview.');
      return;
    }
    setPreview(result.data);
  }

  async function handleAcceptRegenerate() {
    if (!preview) return;
    setAccepting(true);
    // FR-2.7: a previewed split/day change also saves the preference, in step with the new plan version.
    const result = pendingPreferences
      ? await acceptPlanWithPreferences(client, userId, pendingPreferences, preview.candidatePlan, profileDays?.planPreferences ?? null)
      : await createWorkoutPlan(client, userId, preview.candidatePlan);
    setAccepting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (pendingPreferences) {
      const saved = pendingPreferences;
      setProfileDays((prev) => (prev ? { ...prev, planPreferences: saved } : prev));
      setPendingPreferences(null);
      setEditingFocus(false);
    }
    setCurrentPlan(result.data);
    setPreview(null);
    setDaysChangedPrompt(false);
    onPlanRegenerated?.();
  }

  function handleDeclineRegenerate() {
    // FR-2.4/AC-3-equivalent for the on-demand path: declining makes no
    // API call at all — the previewed candidate is simply discarded.
    setPreview(null);
    setPendingPreferences(null);
  }

  async function handlePreviewFocus(preferences: PlanPreferences) {
    setFocusBusy(true);
    setFocusError(null);
    const result = await buildRegenerationPreview(client, userId, { preferences });
    setFocusBusy(false);
    if (result.error || !result.data) {
      setFocusError(result.error ?? 'Could not build a preview.');
      return;
    }
    setPendingPreferences(preferences);
    setPreview(result.data);
  }

  async function handleSaveDays(weekdays: Weekday[]) {
    setSavingDays(true);
    setDaysError(null);
    const result = await updateTrainingWeekdays(client, userId, weekdays);
    setSavingDays(false);
    if (result.error || !result.data) {
      setDaysError(result.error ?? 'Could not save your days.');
      return;
    }
    const saved = result.data;
    setProfileDays((prev) =>
      prev
        ? { ...prev, count: saved.training_days_per_week, weekdays: saved.training_weekdays ?? weekdays }
        : {
            count: saved.training_days_per_week,
            weekdays: saved.training_weekdays ?? weekdays,
            goal: saved.goal,
            fitnessLevel: saved.fitness_level,
            planPreferences: saved.plan_preferences ?? null,
          },
    );
    setEditingDays(false);
    // FR-2.7: the recommended day focus depends on the weekdays, so offer to update the workouts.
    setDaysChangedPrompt(true);
  }

  async function handleChoose(missed: ScheduleEntry, option: MissedOption) {
    if (!week || !currentPlan) return;
    setChoosing(true);
    setError(null);
    const failure = await applyMissedOption({ client, userId, planId: currentPlan.id, weekStart: week.weekStart, missed, option });
    setChoosing(false);
    if (failure) setError(failure);
    await refreshWeek();
  }

  async function handleUndo(entry: ScheduleEntry) {
    if (!week) return;
    setChoosing(true);
    const failure = await undoChoice({ client, userId, data: week, entry });
    setChoosing(false);
    if (failure) setError(failure);
    await refreshWeek();
  }

  function toggleWhy(exerciseId: string) {
    setExpandedExerciseIds((prev) => {
      const next = new Set(prev);
      if (next.has(exerciseId)) {
        next.delete(exerciseId);
      } else {
        next.add(exerciseId);
      }
      return next;
    });
  }

  function toggleDemo(rowId: string, exerciseId: string) {
    if (openDemoRowId === rowId) {
      setOpenDemoRowId(null);
      return;
    }
    setOpenDemoRowId(rowId);
    exerciseMuscles.request(exerciseId);
  }

  if (!loaded) {
    return (
      <View style={styles.container}>
        <Text testID="plan-loading" style={styles.muted}>Loading...</Text>
      </View>
    );
  }

  if (preview) {
    return (
      <RegeneratePlanPrompt
        diffSummary={preview.diffSummary}
        onAccept={handleAcceptRegenerate}
        onDecline={handleDeclineRegenerate}
        accepting={accepting}
      />
    );
  }

  if (!currentPlan) {
    return (
      <View style={styles.container}>
        <Text testID="plan-empty-state" style={styles.title}>
          No workout plan yet
        </Text>
        {error ? (
          <Text testID="plan-error" style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Pressable
          testID="plan-generate-button"
          style={styles.button}
          disabled={generating}
          onPress={handleGenerateInitial}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{generating ? 'Generating…' : 'Generate my plan'}</Text>
        </Pressable>
      </View>
    );
  }

  const sessionById = new Map(currentPlan.sessions.map((s) => [s.id, s]));
  const dayCount = profileDays?.count ?? currentPlan.sessions.length;
  const chosenWeekdays = validWeekdays(profileDays?.weekdays, dayCount);
  const showPicker = profileDays !== null && (editingDays || !chosenWeekdays);

  function renderExercises(session: PersistedSession) {
    // FR-2.10: superset pairs read A1/A2, B1/B2 and share a bracket.
    const labels = supersetLabels(session.exercises);
    return session.exercises.map((ex, i) => {
      const label = labels[i];
      const startsSuperset = label !== null && label.endsWith('1');
      const partner = label === null ? null : session.exercises.find((o, j) => j !== i && labels[j] !== null && labels[j]?.[0] === label[0]);
      const rir = formatRir(ex.targetRirMin, ex.targetRirMax);
      return (
      <View
        key={ex.id}
        testID={`plan-exercise-${ex.exerciseId}`}
        style={[styles.exerciseRow, label !== null && styles.supersetRow]}
      >
        {startsSuperset && partner ? (
          <Text testID={`plan-superset-${label?.[0]}`} style={styles.supersetHeader}>
            {`Superset ${label?.[0]}: alternate sets with ${partner.exerciseName}`}
          </Text>
        ) : null}
        <Text style={styles.exerciseName}>
          {label !== null ? <Text style={styles.supersetTag}>{`${label}  `}</Text> : null}
          {ex.exerciseName}: {ex.targetSets}×{ex.targetRepsMin}
          {ex.targetRepsMax && ex.targetRepsMax !== ex.targetRepsMin ? `-${ex.targetRepsMax}` : ''}
          {rir ? <Text style={styles.rir}>{` · ${rir}`}</Text> : null}
        </Text>
        <View style={styles.rowLinks}>
          <Pressable
            testID={`plan-exercise-why-toggle-${ex.exerciseId}`}
            onPress={() => toggleWhy(ex.exerciseId)}
            accessibilityRole="button"
            accessibilityLabel={`Why was ${ex.exerciseName} prescribed?`}
            accessibilityState={{ expanded: expandedExerciseIds.has(ex.exerciseId) }}
          >
            <Text style={styles.whyLink}>Why?</Text>
          </Pressable>
          <Pressable
            testID={`plan-exercise-demo-toggle-${ex.exerciseId}`}
            onPress={() => toggleDemo(ex.id, ex.exerciseId)}
            accessibilityRole="button"
            accessibilityLabel={`${openDemoRowId === ex.id ? 'Hide' : 'Show'} how to do ${ex.exerciseName}`}
            accessibilityState={{ expanded: openDemoRowId === ex.id }}
          >
            <Text style={styles.whyLink}>{openDemoRowId === ex.id ? 'Hide demo' : 'Show demo'}</Text>
          </Pressable>
        </View>
        {expandedExerciseIds.has(ex.exerciseId) ? (
          <Text testID={`plan-exercise-why-${ex.exerciseId}`} style={styles.whyText}>
            {ex.intensityNote}
          </Text>
        ) : null}
        {openDemoRowId === ex.id ? (
          <ExerciseDemoPanel
            exerciseName={ex.exerciseName}
            muscles={exerciseMuscles.musclesFor(ex.exerciseId)}
            testID={`plan-exercise-demo-${ex.exerciseId}`}
          />
        ) : null}
      </View>
      );
    });
  }

  function renderEntry(entry: ScheduleEntry) {
    const session = sessionById.get(entry.session.id);
    if (!session) return null;
    const canStart = weekOffset === 0 && (entry.status === 'today' || (entry.status === 'upcoming' && entry === week?.schedule.next));
    const hasChoice = entry.status === 'skipped' || entry.movedFrom !== null;
    const merged = entry.mergedFrom.map((s) => sessionById.get(s.id)).filter((s): s is PersistedSession => !!s);
    return (
      <View key={entry.session.id} testID={`plan-session-${session.dayOrder}`} style={styles.session}>
        <View style={styles.sessionHeader}>
          <Text style={[styles.sessionTitle, entry.status === 'skipped' && styles.struck]}>{session.name}</Text>
          {STATUS_LABEL[entry.status] ? (
            <Text testID={`plan-session-${session.dayOrder}-status`} style={[styles.badge, styles[`badge_${entry.status}`]]}>
              {STATUS_LABEL[entry.status]}
            </Text>
          ) : null}
        </View>
        {entry.movedFrom ? (
          <Text style={styles.note}>{`Moved from ${dayLabel(entry.movedFrom).weekday}`}</Text>
        ) : null}
        {merged.length > 0 ? (
          <Text testID={`plan-session-${session.dayOrder}-merged`} style={styles.note}>
            {`Includes ${merged.map((s) => s.name).join(', ')} (missed). Do them together.`}
          </Text>
        ) : null}
        {entry.status !== 'skipped' ? renderExercises(session) : null}
        <View style={styles.entryActions}>
          {canStart && onStartSession ? (
            <Pressable
              testID={`plan-session-${session.dayOrder}-start`}
              style={styles.startButton}
              onPress={() => onStartSession(session.id, merged[0]?.id)}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>{entry.status === 'today' ? 'Start today’s session' : 'Start next session'}</Text>
            </Pressable>
          ) : null}
          {weekOffset === 0 && (hasChoice || merged.length > 0) ? (
            <Pressable
              testID={`plan-session-${session.dayOrder}-undo`}
              disabled={choosing}
              onPress={() => handleUndoFor(entry, merged)}
              accessibilityRole="button"
            >
              <Text style={styles.link}>Undo</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  function handleUndoFor(entry: ScheduleEntry, merged: PersistedSession[]) {
    // On a session that others were merged into, Undo removes the merge
    // choice, which belongs to the merged (missed) session.
    if (merged.length > 0) {
      const source = merged[0];
      void handleUndo({
        ...entry,
        session: { id: source.id, dayOrder: source.dayOrder, name: source.name, exerciseIds: [] },
        movedFrom: null,
      });
      return;
    }
    void handleUndo(entry);
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      testID="plan-screen"
      {...collapseWorldOnScroll}
    >
      <Text style={styles.title}>{currentPlan.splitType.replace('_', ' ')}</Text>
      <Text testID="plan-version-badge" style={styles.versionBadge}>
        v{currentPlan.planVersion}
      </Text>

      {error ? (
        <Text testID="plan-error" style={styles.error}>
          {error}
        </Text>
      ) : null}

      {showPicker ? (
        <WeekdayPicker
          count={dayCount}
          initial={chosenWeekdays ?? defaultWeekdays(dayCount)}
          saving={savingDays}
          error={daysError}
          onSave={handleSaveDays}
          onCancel={chosenWeekdays ? () => setEditingDays(false) : undefined}
        />
      ) : null}

      {daysChangedPrompt && !showPicker ? (
        <View testID="plan-days-changed-prompt" style={styles.prompt}>
          <Text style={styles.promptTitle}>Your training days changed</Text>
          <Text style={styles.promptText}>Update your workouts so each day&apos;s exercises suit the new days?</Text>
          <View style={styles.entryActions}>
            <Pressable testID="plan-days-changed-preview" style={styles.startButton} onPress={handleRequestRegenerate} accessibilityRole="button">
              <Text style={styles.buttonText}>{previewLoading ? 'Checking…' : 'Preview update'}</Text>
            </Pressable>
            <Pressable testID="plan-days-changed-dismiss" onPress={() => setDaysChangedPrompt(false)} accessibilityRole="button">
              <Text style={styles.link}>Not now</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {editingFocus && chosenWeekdays && profileDays ? (
        <DayFocusEditor
          weekdays={chosenWeekdays}
          goal={profileDays.goal}
          fitnessLevel={profileDays.fitnessLevel}
          current={validPlanPreferences(profileDays.planPreferences, chosenWeekdays.length)}
          busy={focusBusy}
          error={focusError}
          onPreview={handlePreviewFocus}
          onCancel={() => setEditingFocus(false)}
        />
      ) : null}

      {week && !editingDays ? (
        <>
          <View style={styles.viewBar}>
            <View style={styles.segment} accessibilityRole="tablist">
              {(['week', 'month'] as const).map((v) => (
                <Pressable
                  key={v}
                  testID={`plan-view-toggle-${v}`}
                  onPress={() => setView(v)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: view === v }}
                  style={[styles.segmentItem, view === v && styles.segmentItemActive]}
                >
                  <Text style={[styles.segmentText, view === v && styles.segmentTextActive]}>{v === 'week' ? 'Week' : 'Month'}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.weekLinks}>
              <Pressable testID="plan-edit-days" onPress={() => setEditingDays(true)} accessibilityRole="button">
                <Text style={styles.link}>Edit days</Text>
              </Pressable>
              <Pressable testID="plan-customise-days" onPress={() => setEditingFocus(true)} accessibilityRole="button">
                <Text style={styles.link}>Customise workouts</Text>
              </Pressable>
            </View>
          </View>

          {view === 'month' ? (
            month ? (
              <MonthCalendar
                schedule={month}
                today={week.today}
                isCurrent={monthOffset === 0}
                onPrev={() => setMonthOffset((o) => o - 1)}
                onNext={() => setMonthOffset((o) => o + 1)}
                onThisMonth={() => setMonthOffset(0)}
                onSelectDay={openWeekOf}
              />
            ) : (
              <Text testID="plan-month-loading" style={styles.muted}>Loading...</Text>
            )
          ) : (
          <>
          <View style={styles.weekHeader}>
            <View>
              <Text testID="plan-week-title" style={styles.weekTitle}>
                {weekTitle(weekOffset)}
              </Text>
              <Text style={styles.weekRange}>
                {`${dayLabel(week.schedule.days[0].date).weekday} ${dayLabel(week.schedule.days[0].date).day} – ${
                  dayLabel(week.schedule.days[6].date).weekday
                } ${dayLabel(week.schedule.days[6].date).day} ${dayLabel(week.schedule.days[6].date).month}`}
              </Text>
            </View>
            <View style={styles.weekNav}>
              {weekOffset !== 0 ? (
                <Pressable testID="plan-week-current" onPress={() => setWeekOffset(0)} accessibilityRole="button">
                  <Text style={[styles.link, styles.navLink]}>This week</Text>
                </Pressable>
              ) : null}
              <Pressable
                testID="plan-week-prev"
                onPress={() => setWeekOffset((o) => o - 1)}
                accessibilityRole="button"
                accessibilityLabel="Previous week"
                style={styles.arrow}
              >
                <Text style={styles.arrowText}>‹</Text>
              </Pressable>
              <Pressable
                testID="plan-week-next"
                onPress={() => setWeekOffset((o) => o + 1)}
                accessibilityRole="button"
                accessibilityLabel="Next week"
                style={styles.arrow}
              >
                <Text style={styles.arrowText}>›</Text>
              </Pressable>
            </View>
          </View>

          {weekOffset === 0
            ? week.schedule.missed.map((missed) => (
                <MissedSessionCard
                  key={missed.session.id}
                  missed={missed}
                  busy={choosing}
                  options={suggestMissedSessionOptions({
                    schedule: week.schedule,
                    missed,
                    today: week.today,
                    primaryMusclesByExercise: muscleInfo.byExercise,
                    muscleNames: muscleInfo.names,
                  })}
                  onChoose={(option) => handleChoose(missed, option)}
                />
              ))
            : null}

          {week.schedule.days.map((day) => {
            const label = dayLabel(day.date);
            const isToday = day.date === week.today;
            return (
              <View key={day.date} testID={`plan-day-${day.date}`} style={[styles.day, isToday && styles.dayToday]}>
                <View style={styles.dayLabel}>
                  <Text style={[styles.dayWeekday, isToday && styles.dayTodayText]}>{label.weekday}</Text>
                  <Text style={[styles.dayNumber, isToday && styles.dayTodayText]}>{label.day}</Text>
                </View>
                <View style={styles.dayBody}>
                  {day.entries.length === 0 ? <Text style={styles.rest}>Rest day</Text> : day.entries.map(renderEntry)}
                </View>
              </View>
            );
          })}
          </>
          )}
        </>
      ) : !showPicker || !profileDays ? (
        currentPlan.sessions.map((session) => (
          <View key={session.id} testID={`plan-session-${session.dayOrder}`} style={styles.session}>
            <Text style={styles.sessionTitle}>{session.name}</Text>
            {renderExercises(session)}
          </View>
        ))
      ) : (
        currentPlan.sessions.map((session) => (
          <View key={session.id} testID={`plan-session-${session.dayOrder}`} style={styles.session}>
            <Text style={styles.sessionTitle}>{`Day ${session.dayOrder} · ${session.name}`}</Text>
            {renderExercises(session)}
          </View>
        ))
      )}

      <Pressable
        testID="plan-regenerate-button"
        style={styles.button}
        disabled={previewLoading}
        onPress={handleRequestRegenerate}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{previewLoading ? 'Checking…' : 'Regenerate plan'}</Text>
      </Pressable>
      {openDemoRowId ? <DemoModelCredit /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.bg },
  content: { paddingBottom: 48, width: '100%', maxWidth: 720, alignSelf: 'center' },
  muted: { color: colors.muted },
  rowLinks: { flexDirection: 'row', gap: 16 },
  title: { fontSize: 28, fontWeight: '900', marginBottom: 6, textTransform: 'capitalize', color: colors.text, letterSpacing: -0.4 },
  versionBadge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    color: colors.accent,
    backgroundColor: colors.accentDim,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    overflow: 'hidden',
    marginBottom: 18,
  },
  weekHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12 },
  weekTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  weekRange: { fontSize: 13, color: colors.muted, marginTop: 2 },
  weekLinks: { alignItems: 'flex-end', gap: 8 },
  viewBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  segment: { flexDirection: 'row', backgroundColor: colors.cardStrong, borderRadius: 999, padding: 3, borderWidth: 1, borderColor: colors.border },
  segmentItem: { paddingVertical: 7, paddingHorizontal: 18, borderRadius: 999 },
  segmentItemActive: { backgroundColor: colors.accent },
  segmentText: { fontSize: 13, fontWeight: '800', color: colors.muted },
  segmentTextActive: { color: colors.accentInk },
  weekNav: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  navLink: { marginRight: 4 },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cardStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  arrowText: { fontSize: 20, fontWeight: '700', color: colors.text, lineHeight: 22 },
  link: { fontSize: 13, fontWeight: '800', color: colors.accent },
  day: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 10,
  },
  dayToday: { borderColor: 'rgba(198,255,61,0.45)', backgroundColor: 'rgba(198,255,61,0.06)' },
  dayLabel: { width: 52, alignItems: 'center' },
  dayWeekday: { fontSize: 11, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 1 },
  dayNumber: { fontSize: 22, fontWeight: '900', color: colors.text },
  dayTodayText: { color: colors.accent },
  dayBody: { flex: 1, paddingRight: 6 },
  rest: { fontSize: 14, color: colors.faint, paddingTop: 10 },
  session: { marginBottom: 12 },
  sessionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  sessionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 4, color: colors.text },
  struck: { textDecorationLine: 'line-through', color: colors.faint },
  note: { fontSize: 12, color: colors.muted, marginBottom: 4 },
  badge: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 4,
    color: colors.muted,
    backgroundColor: colors.cardStrong,
  },
  badge_done: { backgroundColor: colors.successDim, color: colors.success },
  badge_today: { backgroundColor: colors.accent, color: colors.accentInk },
  badge_upcoming: {},
  badge_missed: { backgroundColor: colors.dangerDim, color: colors.danger },
  badge_skipped: { backgroundColor: colors.cardStrong, color: colors.muted },
  badge_merged: { backgroundColor: colors.cardStrong, color: colors.muted },
  exerciseRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  exerciseName: { fontSize: 14, color: colors.text, fontWeight: '600' },
  supersetRow: { borderLeftWidth: 3, borderLeftColor: colors.accent, paddingLeft: 10 },
  supersetHeader: { fontSize: 11, fontWeight: '800', color: colors.accent, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 },
  supersetTag: { color: colors.accent, fontWeight: '900' },
  rir: { color: colors.muted, fontWeight: '600' },
  whyLink: { fontSize: 12, color: colors.accent, marginTop: 4, fontWeight: '700' },
  whyText: { fontSize: 12, color: colors.muted, marginTop: 6, lineHeight: 17 },
  entryActions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 10 },
  startButton: { backgroundColor: colors.accent, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 18 },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 16,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  buttonText: { color: colors.accentInk, fontWeight: '800', fontSize: 15 },
  error: { color: colors.danger, marginTop: 12, fontWeight: '600' },
  prompt: {
    backgroundColor: 'rgba(96,165,250,0.1)',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.3)',
  },
  promptTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  promptText: { fontSize: 13, color: colors.muted, marginTop: 4 },
});
