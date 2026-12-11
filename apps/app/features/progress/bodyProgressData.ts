import {
  getCurrentPlan,
  getMuscleKeysForExercises,
  getPlannedSessionById,
  getProfile,
  getWorkoutSessionsForDay,
  listMuscleGroups,
  type GymSupabaseClient,
  type PersistedPlan,
  type PersistedPrescribedExercise,
  type WorkoutSessionHistoryEntry,
} from 'api-client';
import { buildDayMuscleCoverage, localDateString, startOfLocalWeek, type DayMuscleCoverage } from 'core';

import { loadWeekSchedule, type WeekScheduleData } from '../plan/weekScheduleData';

export interface DayCoverageData {
  date: string;
  coverage: DayMuscleCoverage;
  /** Names of the planned sessions the target came from (empty on a rest day). */
  plannedSessionNames: string[];
  /** How many sessions were logged that day. */
  loggedSessionCount: number;
}

export interface WeekDaySummary {
  date: string;
  /** That day's overall percent of planned work done, or null on a rest day. */
  overallPercent: number | null;
  loggedSessionCount: number;
}

export interface WeekCoverageData {
  /** Monday of the week (YYYY-MM-DD). */
  weekStart: string;
  coverage: DayMuscleCoverage;
  /** Monday to Sunday. */
  days: WeekDaySummary[];
  /** Names of the planned sessions the week's target came from, in day order. */
  plannedSessionNames: string[];
  loggedSessionCount: number;
}

interface PlannedTarget {
  id: string;
  name: string;
  exercises: PersistedPrescribedExercise[];
}

interface ScheduleContext {
  plan: PersistedPlan;
  week: WeekScheduleData | null;
}

type MuscleKeys = Map<string, { primary: string[]; secondary: string[] }>;

async function safe<T>(call: () => Promise<{ data: T | null; error: string | null }>): Promise<T | null> {
  try {
    const result = await call();
    return result.error ? null : result.data;
  } catch {
    return null;
  }
}

/** Local midnight of a YYYY-MM-DD date. */
export function parseLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The YYYY-MM-DD date `days` days from `date`. */
export function addLocalDays(date: string, days: number): string {
  const next = parseLocalDate(date);
  next.setDate(next.getDate() + days);
  return localDateString(next);
}

/** Monday (YYYY-MM-DD) of the week containing `date`. */
export function weekStartOf(date: string): string {
  return localDateString(startOfLocalWeek(parseLocalDate(date)));
}

/**
 * The current plan and its schedule for the week containing `anchorDate`,
 * built as if "now" were midday of that date (so its week and "today" are
 * that date). Null when there is no plan or profile.
 */
async function scheduleContext(client: GymSupabaseClient, userId: string, anchorDate: string): Promise<ScheduleContext | null> {
  const [plan, profile] = await Promise.all([safe(() => getCurrentPlan(client, userId)), safe(() => getProfile(client, userId))]);
  if (!plan || !profile) return null;
  const week = await loadWeekSchedule({
    client,
    userId,
    plan,
    trainingWeekdays: profile.training_weekdays,
    trainingDaysPerWeek: profile.training_days_per_week,
    now: new Date(parseLocalDate(anchorDate).getTime() + 12 * 3600 * 1000),
  });
  return { plan, week };
}

async function loadPlannedSessions(client: GymSupabaseClient, userId: string, ids: string[]): Promise<Map<string, PlannedTarget>> {
  const details = await Promise.all(ids.map((id) => safe(() => getPlannedSessionById(client, userId, id))));
  return new Map(
    details
      .filter((d): d is NonNullable<typeof d> => d !== null)
      .map((d) => [d.id, { id: d.id, name: d.name, exercises: d.exercises }]),
  );
}

/** The sessions the schedule puts on `date`, from an already-loaded week. */
function scheduledTargetsFor(ctx: ScheduleContext | null, date: string): PlannedTarget[] {
  if (!ctx) return [];
  const { plan, week } = ctx;
  if (localDateString(new Date(plan.effectiveFrom)) > date) return [];
  const day = week?.schedule.days.find((d) => d.date === date);
  if (!day) return [];

  const byId = new Map(plan.sessions.map((s) => [s.id, s]));
  const ids = day.entries
    // done = completed on another day (a same-day completion is a logged session); skipped = not planned any more.
    .filter((e) => e.status !== 'done' && e.status !== 'skipped')
    .flatMap((e) => [e.session.id, ...e.mergedFrom.map((m) => m.id)]);
  return [...new Set(ids)]
    .map((id) => byId.get(id))
    .filter((s): s is NonNullable<typeof s> => s !== undefined)
    .map((s) => ({ id: s.id, name: s.name, exercises: s.exercises }));
}

function loggedPlannedIdsOf(sessions: WorkoutSessionHistoryEntry[]): string[] {
  return [...new Set(sessions.map((s) => s.session.plannedSessionId).filter((id): id is string => id !== null))];
}

/**
 * A day's target: the plan-attached sessions logged that day, using the
 * plan version actually followed (DR-5); otherwise the current plan's
 * schedule for that date (FR-2.5, including moved and merged sessions),
 * provided the plan was already in effect then. Neither gives a rest day.
 */
function dayTargets(
  date: string,
  sessions: WorkoutSessionHistoryEntry[],
  logged: Map<string, PlannedTarget>,
  ctx: ScheduleContext | null,
): PlannedTarget[] {
  const ids = loggedPlannedIdsOf(sessions);
  if (ids.length > 0) return ids.map((id) => logged.get(id)).filter((t): t is PlannedTarget => t !== undefined);
  return scheduledTargetsFor(ctx, date);
}

function setsByExercise(sessions: WorkoutSessionHistoryEntry[]): Map<string, number> {
  const sets = new Map<string, number>();
  for (const entry of sessions) {
    for (const log of entry.setLogs) sets.set(log.exerciseId, (sets.get(log.exerciseId) ?? 0) + 1);
  }
  return sets;
}

/** Done vs planned per muscle (core, AI-1) for any span of sessions and targets. */
function coverageFrom(
  targets: PlannedTarget[],
  sessions: WorkoutSessionHistoryEntry[],
  muscleKeys: MuscleKeys | null,
  muscleNames: Record<string, string>,
): DayMuscleCoverage {
  const musclesOf = (exerciseId: string) => {
    const keys = muscleKeys?.get(exerciseId);
    return { primaryMuscleKeys: keys?.primary ?? [], secondaryMuscleKeys: keys?.secondary ?? [] };
  };
  return buildDayMuscleCoverage({
    planned: targets.flatMap((t) => t.exercises).map((ex) => ({ sets: ex.targetSets, ...musclesOf(ex.exerciseId) })),
    done: [...setsByExercise(sessions).entries()].map(([exerciseId, sets]) => ({ sets, ...musclesOf(exerciseId) })),
    muscleNames,
  });
}

async function loadMuscleLookup(
  client: GymSupabaseClient,
  sessions: WorkoutSessionHistoryEntry[],
  targets: PlannedTarget[],
): Promise<{ muscleKeys: MuscleKeys | null; muscleNames: Record<string, string> }> {
  const exerciseIds = [
    ...new Set([...setsByExercise(sessions).keys(), ...targets.flatMap((t) => t.exercises.map((ex) => ex.exerciseId))]),
  ];
  const [muscleKeys, muscleGroups] = await Promise.all([
    safe(() => getMuscleKeysForExercises(client, exerciseIds)),
    safe(() => listMuscleGroups(client)),
  ]);
  return { muscleKeys, muscleNames: Object.fromEntries((muscleGroups ?? []).map((m) => [m.key, m.display_name])) };
}

async function loadSessions(client: GymSupabaseClient, userId: string, from: string, to: string): Promise<WorkoutSessionHistoryEntry[]> {
  const res = await getWorkoutSessionsForDay(client, userId, parseLocalDate(from).toISOString(), parseLocalDate(to).toISOString());
  if (res.error) throw new Error(res.error);
  return res.data ?? [];
}

/** FR-8.5: one local day's done vs planned work per muscle. */
export async function loadDayCoverage(args: { client: GymSupabaseClient; userId: string; date: string }): Promise<DayCoverageData> {
  const { client, userId, date } = args;
  const sessions = await loadSessions(client, userId, date, addLocalDays(date, 1));

  const loggedIds = loggedPlannedIdsOf(sessions);
  const logged = await loadPlannedSessions(client, userId, loggedIds);
  // The schedule is only needed when nothing plan-attached was logged.
  const ctx = loggedIds.length > 0 ? null : await scheduleContext(client, userId, date);
  const targets = dayTargets(date, sessions, logged, ctx);

  const { muscleKeys, muscleNames } = await loadMuscleLookup(client, sessions, targets);
  return {
    date,
    coverage: coverageFrom(targets, sessions, muscleKeys, muscleNames),
    plannedSessionNames: targets.map((t) => t.name),
    loggedSessionCount: sessions.length,
  };
}

/**
 * FR-8.6: one Monday-to-Sunday week's done vs planned work per muscle.
 * The week's target is the sum of each day's FR-8.5 target, so days still
 * ahead in the current week count as planned; done is every set logged
 * that week. Also returns each day's overall percent for the day strip.
 */
export async function loadWeekCoverage(args: {
  client: GymSupabaseClient;
  userId: string;
  weekStart: string;
  today: string;
}): Promise<WeekCoverageData> {
  const { client, userId, weekStart, today } = args;
  const dates = Array.from({ length: 7 }, (_, i) => addLocalDays(weekStart, i));
  const sessions = await loadSessions(client, userId, weekStart, addLocalDays(weekStart, 7));

  const sessionsByDay = new Map<string, WorkoutSessionHistoryEntry[]>(dates.map((d) => [d, []]));
  for (const s of sessions) sessionsByDay.get(localDateString(new Date(s.session.startedAt)))?.push(s);

  // Anchor inside the week (today for the current week) so missed/done statuses match the Plan screen.
  const sunday = dates[6];
  const anchor = today < sunday ? (today < weekStart ? weekStart : today) : sunday;
  const [logged, ctx] = await Promise.all([
    loadPlannedSessions(client, userId, loggedPlannedIdsOf(sessions)),
    scheduleContext(client, userId, anchor),
  ]);

  const targetsByDay = dates.map((date) => dayTargets(date, sessionsByDay.get(date) ?? [], logged, ctx));
  const allTargets = targetsByDay.flat();
  const { muscleKeys, muscleNames } = await loadMuscleLookup(client, sessions, allTargets);

  return {
    weekStart,
    coverage: coverageFrom(allTargets, sessions, muscleKeys, muscleNames),
    days: dates.map((date, i) => {
      const daySessions = sessionsByDay.get(date) ?? [];
      return {
        date,
        overallPercent: coverageFrom(targetsByDay[i], daySessions, muscleKeys, muscleNames).overallPercent,
        loggedSessionCount: daySessions.length,
      };
    }),
    plannedSessionNames: allTargets.map((t) => t.name),
    loggedSessionCount: sessions.length,
  };
}
