import {
  applyProgressionOverlay,
  diffPlans,
  generatePlan,
  resolveDayPlans,
  toComparablePlan,
  validPlanPreferences,
  validWeekdays,
  type ComparablePlan,
  type GeneratedPlan,
  type PlanDiffSummary,
  type PlanGeneratorInput,
  type PlanPreferences,
} from 'core';

import type { GymSupabaseClient } from './client';
import { getExercisesWithTags } from './exercises';
import { getProfile, getUserEquipmentIds, listEquipmentItems, updateProfile, type ApiResult, type ProfileRow } from './profile';
import { getLatestEffectiveSuggestionsForExercises } from './progressionSuggestions';
import type { Database } from './types/database';

export type WorkoutPlanRow = Database['public']['Tables']['workout_plans']['Row'];
export type PlannedSessionRow = Database['public']['Tables']['planned_sessions']['Row'];
export type PlannedSessionExerciseRow = Database['public']['Tables']['planned_session_exercises']['Row'];

export interface PersistedPrescribedExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  orderIndex: number;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number | null;
  targetWeightKg: number | null;
  intensityNote: string | null;
  /**
   * FR-2.10: exercises in a session sharing a number are a superset (A1/A2).
   * Absent/null = straight sets (and for plans written before 0014).
   */
  supersetGroup?: number | null;
  /** FR-2.9: target reps in reserve; absent/null on plans written before 0014. */
  targetRirMin?: number | null;
  targetRirMax?: number | null;
}

export interface PersistedSession {
  id: string;
  dayOrder: number;
  name: string;
  exercises: PersistedPrescribedExercise[];
}

export interface PersistedPlan {
  id: string;
  splitType: WorkoutPlanRow['split_type'];
  planVersion: number;
  effectiveFrom: string;
  sessions: PersistedSession[];
}

/**
 * FR-6.1/FR-6.2: layers the latest accepted/overridden progression
 * suggestion for each exercise onto its static prescribed target.
 * planned_session_exercises is immutable (no UPDATE grant exists for
 * authenticated users), so this is the one place "next occurrence
 * reflects the suggestion" is implemented — getCurrentPlan and
 * getPlannedSessionById both call this before returning; no other
 * screen needs to know the overlay exists. See
 * /docs/decisions/OQ-3-progression-increment-rule.md.
 */
async function overlaySuggestions(
  client: GymSupabaseClient,
  userId: string,
  exercises: PersistedPrescribedExercise[],
): Promise<ApiResult<PersistedPrescribedExercise[]>> {
  const exerciseIds = [...new Set(exercises.map((e) => e.exerciseId))];
  const suggestionsRes = await getLatestEffectiveSuggestionsForExercises(client, userId, exerciseIds);
  if (suggestionsRes.error || !suggestionsRes.data) {
    return result<PersistedPrescribedExercise[]>(
      null,
      { message: suggestionsRes.error ?? 'Failed to fetch progression suggestions.' },
    );
  }
  return { data: applyProgressionOverlay(exercises, suggestionsRes.data), error: null };
}

export interface RegenerationPreview {
  candidatePlan: GeneratedPlan;
  diffSummary: PlanDiffSummary;
  currentPlan: PersistedPlan | null;
}

function result<T>(data: T | null, error: { message: string } | null): ApiResult<T> {
  return { data, error: error ? error.message : null };
}

function toPersistedPrescribedExercise(
  row: PlannedSessionExerciseRow,
  exerciseNameById: Map<string, string>,
): PersistedPrescribedExercise {
  return {
    id: row.id,
    exerciseId: row.exercise_id,
    exerciseName: exerciseNameById.get(row.exercise_id) ?? row.exercise_id,
    orderIndex: row.order_index,
    targetSets: row.target_sets,
    targetRepsMin: row.target_reps_min,
    targetRepsMax: row.target_reps_max,
    targetWeightKg: row.target_weight_kg,
    intensityNote: row.intensity_note,
    supersetGroup: row.superset_group ?? null,
    targetRirMin: row.target_rir_min ?? null,
    targetRirMax: row.target_rir_max ?? null,
  };
}

async function fetchExerciseNamesById(
  client: GymSupabaseClient,
  exerciseIds: string[],
): Promise<ApiResult<Map<string, string>>> {
  if (exerciseIds.length === 0) {
    return { data: new Map(), error: null };
  }
  const { data: nameRows, error: nameError } = await client
    .from('exercises')
    .select('id, name')
    .in('id', exerciseIds);
  if (nameError) {
    return result<Map<string, string>>(null, nameError);
  }
  return { data: new Map((nameRows ?? []).map((row) => [row.id, row.name])), error: null };
}

function toPersistedPlan(
  planRow: WorkoutPlanRow,
  sessionRows: PlannedSessionRow[],
  exerciseRows: PlannedSessionExerciseRow[],
  exerciseNameById: Map<string, string>,
): PersistedPlan {
  const exercisesBySessionId = new Map<string, PersistedPrescribedExercise[]>();
  for (const row of exerciseRows) {
    const list = exercisesBySessionId.get(row.planned_session_id) ?? [];
    list.push(toPersistedPrescribedExercise(row, exerciseNameById));
    exercisesBySessionId.set(row.planned_session_id, list);
  }

  const sessions: PersistedSession[] = sessionRows.map((s) => ({
    id: s.id,
    dayOrder: s.day_order,
    name: s.name,
    exercises: (exercisesBySessionId.get(s.id) ?? []).sort((a, b) => a.orderIndex - b.orderIndex),
  }));

  return {
    id: planRow.id,
    splitType: planRow.split_type,
    planVersion: planRow.plan_version,
    effectiveFrom: planRow.effective_from,
    sessions: sessions.sort((a, b) => a.dayOrder - b.dayOrder),
  };
}

/**
 * FR-2.4: the signed-in user's currently active (non-superseded) plan, or
 * null if none exists yet. Flat queries + JS-side joins, following
 * exercises.ts's getExercisesWithTags pattern (the hand-authored Database
 * type declares Relationships: never[] for every table).
 */
export async function getCurrentPlan(
  client: GymSupabaseClient,
  userId: string,
): Promise<ApiResult<PersistedPlan | null>> {
  const { data: planRow, error: planError } = await client
    .from('workout_plans')
    .select('*')
    .eq('user_id', userId)
    .is('superseded_at', null)
    .order('plan_version', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (planError) {
    return result(null, planError);
  }
  if (!planRow) {
    return { data: null, error: null };
  }

  const { data: sessionRows, error: sessionsError } = await client
    .from('planned_sessions')
    .select('*')
    .eq('workout_plan_id', planRow.id)
    .order('day_order');
  if (sessionsError) {
    return result(null, sessionsError);
  }

  const sessions = sessionRows ?? [];
  const sessionIds = sessions.map((s) => s.id);
  let exerciseRows: PlannedSessionExerciseRow[] = [];
  let exerciseNameById = new Map<string, string>();

  if (sessionIds.length > 0) {
    const { data: exRows, error: exError } = await client
      .from('planned_session_exercises')
      .select('*')
      .in('planned_session_id', sessionIds)
      .order('order_index');
    if (exError) {
      return result(null, exError);
    }
    exerciseRows = exRows ?? [];

    const namesRes = await fetchExerciseNamesById(client, [...new Set(exerciseRows.map((e) => e.exercise_id))]);
    if (namesRes.error || !namesRes.data) {
      return result(null, { message: namesRes.error ?? 'Failed to fetch exercise names.' });
    }
    exerciseNameById = namesRes.data;
  }

  const plan = toPersistedPlan(planRow, sessions, exerciseRows, exerciseNameById);
  const allExercises = plan.sessions.flatMap((s) => s.exercises);
  if (allExercises.length === 0) {
    return { data: plan, error: null };
  }
  const overlaidRes = await overlaySuggestions(client, userId, allExercises);
  if (overlaidRes.error || !overlaidRes.data) {
    return result<PersistedPlan>(null, { message: overlaidRes.error ?? 'Failed to overlay progression suggestions.' });
  }
  const overlaidByExercisePseId = new Map(overlaidRes.data.map((ex) => [ex.id, ex]));
  const overlaidSessions = plan.sessions.map((s) => ({
    ...s,
    exercises: s.exercises.map((ex) => overlaidByExercisePseId.get(ex.id) ?? ex),
  }));
  return { data: { ...plan, sessions: overlaidSessions }, error: null };
}

export interface PlannedSessionDetail {
  id: string;
  workoutPlanId: string;
  dayOrder: number;
  name: string;
  exercises: PersistedPrescribedExercise[];
}

/**
 * FR-5.2 (Phase 7): fetches one planned session's prescribed exercises,
 * for pre-filling a plan-attached workout session. Scoped to `userId` via
 * an explicit eq filter in addition to RLS, matching this file's existing
 * query style. Returns null data (not an error) if the session doesn't
 * exist or doesn't belong to this user.
 */
export async function getPlannedSessionById(
  client: GymSupabaseClient,
  userId: string,
  plannedSessionId: string,
): Promise<ApiResult<PlannedSessionDetail | null>> {
  const { data: sessionRow, error: sessionError } = await client
    .from('planned_sessions')
    .select('*')
    .eq('id', plannedSessionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (sessionError) {
    return result(null, sessionError);
  }
  if (!sessionRow) {
    return { data: null, error: null };
  }

  const { data: exerciseRows, error: exError } = await client
    .from('planned_session_exercises')
    .select('*')
    .eq('planned_session_id', plannedSessionId)
    .order('order_index');
  if (exError) {
    return result(null, exError);
  }

  const namesRes = await fetchExerciseNamesById(
    client,
    [...new Set((exerciseRows ?? []).map((e) => e.exercise_id))],
  );
  if (namesRes.error || !namesRes.data) {
    return result(null, { message: namesRes.error ?? 'Failed to fetch exercise names.' });
  }

  const exercises = (exerciseRows ?? [])
    .map((row) => toPersistedPrescribedExercise(row, namesRes.data as Map<string, string>))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  if (exercises.length === 0) {
    return {
      data: { id: sessionRow.id, workoutPlanId: sessionRow.workout_plan_id, dayOrder: sessionRow.day_order, name: sessionRow.name, exercises },
      error: null,
    };
  }

  const overlaidRes = await overlaySuggestions(client, userId, exercises);
  if (overlaidRes.error || !overlaidRes.data) {
    return result<PlannedSessionDetail>(null, { message: overlaidRes.error ?? 'Failed to overlay progression suggestions.' });
  }

  return {
    data: {
      id: sessionRow.id,
      workoutPlanId: sessionRow.workout_plan_id,
      dayOrder: sessionRow.day_order,
      name: sessionRow.name,
      exercises: overlaidRes.data,
    },
    error: null,
  };
}

/**
 * FR-2.1/DR-5: persists a freshly generated plan as a brand-new, insert-only
 * plan_version — never updates or deletes an existing workout_plans row.
 * plan_version is deliberately omitted on insert (the DB trigger assigns
 * it and auto-supersedes the prior version, see
 * 0009_plan_target_versioning.sql). Three sequential inserts
 * (workout_plans -> planned_sessions -> planned_session_exercises), each
 * checked for error before proceeding — NOT transactional, mirroring
 * setUserEquipment's documented non-atomic limitation: a failure after the
 * workout_plans insert leaves a version row with zero/partial sessions,
 * accepted as a rare-but-possible failure mode for this product's
 * single-user write pattern rather than retried or rolled back (no
 * client-side rollback is possible against an insert-only/immutable table
 * without service-role access).
 */
export async function createWorkoutPlan(
  client: GymSupabaseClient,
  userId: string,
  plan: GeneratedPlan,
): Promise<ApiResult<PersistedPlan>> {
  const { data: planRow, error: planError } = await client
    .from('workout_plans')
    .insert({ user_id: userId, split_type: plan.splitType })
    .select()
    .single();
  if (planError || !planRow) {
    return result<PersistedPlan>(null, planError ?? { message: 'Failed to create workout plan.' });
  }

  const { data: sessionRows, error: sessionsError } = await client
    .from('planned_sessions')
    .insert(
      plan.sessions.map((s) => ({
        workout_plan_id: planRow.id,
        user_id: userId,
        day_order: s.dayOrder,
        name: s.name,
      })),
    )
    .select();
  if (sessionsError || !sessionRows) {
    return result<PersistedPlan>(null, sessionsError ?? { message: 'Failed to create planned sessions.' });
  }

  const sessionIdByDayOrder = new Map(sessionRows.map((s) => [s.day_order, s.id]));
  const exerciseInserts = plan.sessions.flatMap((s) =>
    s.exercises.map((ex) => ({
      planned_session_id: sessionIdByDayOrder.get(s.dayOrder) as string,
      user_id: userId,
      exercise_id: ex.exerciseId,
      order_index: ex.orderIndex,
      target_sets: ex.targetSets,
      target_reps_min: ex.targetRepsMin,
      target_reps_max: ex.targetRepsMax,
      target_weight_kg: ex.targetWeightKg,
      intensity_note: ex.intensityNote,
      superset_group: ex.supersetGroup,
      target_rir_min: ex.targetRirMin,
      target_rir_max: ex.targetRirMax,
    })),
  );

  let exerciseRows: PlannedSessionExerciseRow[] = [];
  if (exerciseInserts.length > 0) {
    const { data: exRows, error: exError } = await client
      .from('planned_session_exercises')
      .insert(exerciseInserts)
      .select();
    if (exError || !exRows) {
      return result<PersistedPlan>(null, exError ?? { message: 'Failed to create planned session exercises.' });
    }
    exerciseRows = exRows;
  }

  const exerciseNameById = new Map(
    plan.sessions.flatMap((s) => s.exercises).map((ex) => [ex.exerciseId, ex.exerciseName]),
  );

  return {
    data: toPersistedPlan(planRow, sessionRows, exerciseRows, exerciseNameById),
    error: null,
  };
}

/**
 * FR-2.7: the day plans for a profile — the user's preference (or the
 * given unsaved candidate) resolved against their chosen weekdays. None
 * until weekdays are chosen, so generation falls back to the FR-2.1
 * templates exactly as before.
 */
function dayPlanInput(
  profile: ProfileRow,
  candidate?: PlanPreferences,
): Pick<PlanGeneratorInput, 'dayPlans' | 'dayPlanRule'> {
  const weekdays = validWeekdays(profile.training_weekdays, profile.training_days_per_week);
  if (!weekdays) return {};
  const preferences = candidate ?? validPlanPreferences(profile.plan_preferences, weekdays.length);
  const { dayPlans, rule } = resolveDayPlans({
    preferences,
    goal: profile.goal,
    fitnessLevel: profile.fitness_level,
    weekdays,
  });
  return { dayPlans, dayPlanRule: rule };
}

async function fetchPlanGeneratorInput(
  client: GymSupabaseClient,
  userId: string,
  candidatePreferences?: PlanPreferences,
): Promise<ApiResult<PlanGeneratorInput>> {
  const [profileRes, equipmentIdsRes, equipmentItemsRes, exercisesRes] = await Promise.all([
    getProfile(client, userId),
    getUserEquipmentIds(client, userId),
    listEquipmentItems(client),
    getExercisesWithTags(client),
  ]);

  const firstError = profileRes.error ?? equipmentIdsRes.error ?? equipmentItemsRes.error ?? exercisesRes.error;
  if (firstError) {
    return { data: null, error: firstError };
  }
  if (!profileRes.data) {
    return { data: null, error: 'No profile found for this user; complete onboarding first.' };
  }

  const equipmentKeyById = new Map((equipmentItemsRes.data ?? []).map((item) => [item.id, item.key]));
  const availableEquipmentKeys = (equipmentIdsRes.data ?? [])
    .map((id) => equipmentKeyById.get(id))
    .filter((key): key is string => Boolean(key));

  return {
    data: {
      goal: profileRes.data.goal,
      fitnessLevel: profileRes.data.fitness_level,
      trainingDaysPerWeek: profileRes.data.training_days_per_week,
      availableEquipmentKeys,
      exerciseLibrary: exercisesRes.data ?? [],
      ...dayPlanInput(profileRes.data, candidatePreferences),
    },
    error: null,
  };
}

/** AC-1: the user's first-ever plan — fetches profile/equipment/library, generates, and persists it. No diff needed (nothing preceded it). */
export async function generateInitialPlan(
  client: GymSupabaseClient,
  userId: string,
): Promise<ApiResult<PersistedPlan>> {
  const inputRes = await fetchPlanGeneratorInput(client, userId);
  if (inputRes.error || !inputRes.data) {
    return { data: null, error: inputRes.error ?? 'Failed to assemble plan generator input.' };
  }
  const plan = generatePlan(inputRes.data);
  return createWorkoutPlan(client, userId, plan);
}

function currentPlanToComparable(currentPlan: PersistedPlan | null, fallbackSplitType: GeneratedPlan['splitType']): ComparablePlan {
  if (!currentPlan) {
    return { splitType: fallbackSplitType, sessions: [] };
  }
  return {
    splitType: currentPlan.splitType,
    sessions: currentPlan.sessions.map((s) => ({
      dayOrder: s.dayOrder,
      name: s.name,
      exercises: s.exercises.map((ex) => ({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        targetSets: ex.targetSets,
        targetRepsMin: ex.targetRepsMin,
        targetRepsMax: ex.targetRepsMax ?? ex.targetRepsMin,
      })),
    })),
  };
}

/**
 * FR-2.4/Flow 2.7: builds the candidate next plan (pure, in-memory, zero
 * writes) from the user's CURRENT profile/equipment/library, and diffs it
 * against their current persisted plan. Shared by both the profile-edit
 * regeneration prompt (FR-1.4) and the on-demand regenerate action, so both
 * entry points compute the identical candidate the same way. Guaranteed
 * not to call insert/update/delete on any table.
 */
export async function buildRegenerationPreview(
  client: GymSupabaseClient,
  userId: string,
  options: {
    /** FR-2.7: an unsaved split/day preference to preview instead of the stored one. Still writes nothing. */
    preferences?: PlanPreferences;
  } = {},
): Promise<ApiResult<RegenerationPreview>> {
  const [inputRes, currentPlanRes] = await Promise.all([
    fetchPlanGeneratorInput(client, userId, options.preferences),
    getCurrentPlan(client, userId),
  ]);
  if (inputRes.error || !inputRes.data) {
    return { data: null, error: inputRes.error ?? 'Failed to assemble plan generator input.' };
  }
  if (currentPlanRes.error) {
    return { data: null, error: currentPlanRes.error };
  }

  const candidatePlan = generatePlan(inputRes.data);
  const currentPlan = currentPlanRes.data;
  const diffSummary = diffPlans(
    currentPlanToComparable(currentPlan, candidatePlan.splitType),
    toComparablePlan(candidatePlan),
  );

  return { data: { candidatePlan, diffSummary, currentPlan }, error: null };
}

/**
 * FR-2.7: accepts a previewed plan built from a new split/day preference:
 * saves the preference, then creates the plan as a new version (DR-5).
 * If creating the plan fails, the previous preference is restored so the
 * stored choice always matches the active plan.
 */
export async function acceptPlanWithPreferences(
  client: GymSupabaseClient,
  userId: string,
  preferences: PlanPreferences,
  candidatePlan: GeneratedPlan,
  previousPreferences: ProfileRow['plan_preferences'],
): Promise<ApiResult<PersistedPlan>> {
  const saved = await updateProfile(client, userId, { plan_preferences: preferences });
  if (saved.error) return { data: null, error: saved.error };
  const created = await createWorkoutPlan(client, userId, candidatePlan);
  if (created.error) {
    await updateProfile(client, userId, { plan_preferences: previousPreferences });
  }
  return created;
}
