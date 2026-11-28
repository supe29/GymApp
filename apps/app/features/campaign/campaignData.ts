import {
  getAcceptedProgressionCount,
  getCampaignLedger,
  getCampaignState,
  getCompletedSessionsInRange,
  getCurrentNutritionTargets,
  getCurrentPlan,
  getExistingWorkoutSessionIds,
  getFoodLogEntriesInRange,
  getMuscleKeysForExercises,
  getPersonalRecordsForUser,
  getProfile,
  insertLedgerEntries,
  type CampaignStateRecord,
  type GymSupabaseClient,
  type PersistedPlan,
  type PersonalRecordWithExerciseName,
} from 'api-client';
import {
  activeAwards,
  addDays,
  awardsForFoodDays,
  awardsForRestDays,
  awardsForSession,
  balancesFromLedger,
  buildingStagesFromLedger,
  chapterOneProgress,
  computeDailyTotals,
  dailyQuest,
  getCalorieFloor,
  levelProgress,
  lifetimeEarned,
  localDateString,
  mainRealms,
  restDaysOf,
  reversalsForMissingSources,
  unlockedCompanions,
  weeklyQuest,
  withoutDuplicateAwards,
  type Balances,
  type BuildingStages,
  type ChapterOneProgress,
  type CompanionKey,
  type DailyQuest,
  type LedgerEntry,
  type LevelProgress,
  type NewAward,
  type SessionAwardReason,
  type SessionExerciseInput,
  type StoneRealmKey,
  type UnitPreference,
  type WeeklyQuest,
} from 'core';

import { loadWeekSchedule, weekStartFor, type WeekScheduleData } from '../plan/weekScheduleData';

async function safe<T>(call: () => Promise<{ data: T | null; error: string | null }>): Promise<T | null> {
  try {
    const result = await call();
    return result.error ? null : result.data;
  } catch {
    return null;
  }
}

/** Local midnight at the start of a YYYY-MM-DD date, as an ISO timestamp. */
function startOfDayIso(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toISOString();
}

/** Days without a session award before the kingdom looks quiet ("Welcome back, Guardian"). */
export const QUIET_AFTER_DAYS = 7;
/** How far back finished rest and food days are still collected. */
export const LOOKBACK_DAYS = 7;

export interface CampaignView {
  state: CampaignStateRecord;
  ledger: LedgerEntry[];
  balances: Balances;
  stages: BuildingStages;
  hero: LevelProgress;
  trainingDaysPerWeek: number;
  unitPreference: UnitPreference;
  daily: DailyQuest;
  weekly: WeeklyQuest;
  chapter: ChapterOneProgress;
  companions: CompanionKey[];
  records: PersonalRecordWithExerciseName[];
  /** No planned session rewarded for a while — show a friendly welcome back, never a penalty. */
  quiet: boolean;
  /** Rest-day and food-day rewards collected while loading. */
  justCollected: LedgerEntry[];
  today: string;
}

export type CampaignLoad =
  | { status: 'not_started' }
  | { status: 'disabled'; state: CampaignStateRecord }
  | { status: 'ready'; view: CampaignView }
  | { status: 'error'; message: string };

async function sessionRealmsFor(client: GymSupabaseClient, plan: PersistedPlan | null) {
  const realms = new Map<string, StoneRealmKey[]>();
  if (!plan) return realms;
  const muscles = await safe(() =>
    getMuscleKeysForExercises(client, plan.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId))),
  );
  for (const session of plan.sessions) {
    realms.set(
      session.id,
      mainRealms(
        session.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          targetSets: e.targetSets,
          loggedSets: e.targetSets,
          primaryMuscleKeys: muscles?.get(e.exerciseId)?.primary ?? [],
          secondaryMuscleKeys: muscles?.get(e.exerciseId)?.secondary ?? [],
        })),
      ),
    );
  }
  return realms;
}

/**
 * Everything the Campaign screens show, after syncing the ledger with the
 * logs (DR-7/AC-24): awards whose session or PR was deleted are reversed,
 * and finished rest days and on-target food days since opting in are
 * collected. Each sync step is best-effort; a failure only skips it.
 */
export async function loadCampaign(client: GymSupabaseClient, userId: string, now: Date = new Date()): Promise<CampaignLoad> {
  let state: CampaignStateRecord | null;
  try {
    const res = await getCampaignState(client, userId);
    if (res.error) return { status: 'error', message: res.error };
    state = res.data;
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : 'Could not load the Campaign.' };
  }
  if (!state) return { status: 'not_started' };
  if (!state.enabled) return { status: 'disabled', state };

  const today = localDateString(now);
  const startDate = localDateString(new Date(state.startedAt));
  const since = [startDate, addDays(today, -LOOKBACK_DAYS)].sort().pop() as string;

  const [ledgerRes, profile, plan, records, accepted] = await Promise.all([
    safe(() => getCampaignLedger(client, userId)),
    safe(() => getProfile(client, userId)),
    safe(() => getCurrentPlan(client, userId)),
    safe(() => getPersonalRecordsForUser(client, userId)),
    safe(() => getAcceptedProgressionCount(client, userId, state.startedAt)),
  ]);
  if (!ledgerRes) return { status: 'error', message: 'Could not load your kingdom.' };
  let ledger = ledgerRes;
  const trainingDaysPerWeek = profile?.training_days_per_week ?? 3;

  const weekArgs = plan && profile
    ? { client, userId, plan, trainingWeekdays: profile.training_weekdays, trainingDaysPerWeek, now }
    : null;
  const [thisWeek, lastWeek] = weekArgs
    ? await Promise.all([
        loadWeekSchedule(weekArgs).catch(() => null),
        loadWeekSchedule({ ...weekArgs, weekOffset: -1 }).catch(() => null),
      ])
    : [null, null];

  // --- Sync: reversals for deleted logs ---
  const pending: LedgerEntry[] = [];
  const sessionRefs = [...new Set(activeAwards(ledger).filter((e) => e.sourceType === 'session').map((e) => e.sourceRef))];
  const existingSessions = await safe(() => getExistingWorkoutSessionIds(client, userId, sessionRefs));
  if (existingSessions && records) {
    pending.push(
      ...reversalsForMissingSources({
        ledger,
        existingSessionIds: existingSessions,
        existingPrIds: new Set(records.map((r) => r.id)),
      }),
    );
  }

  // --- Sync: finished rest days with nothing logged ---
  const newAwards: NewAward[] = [];
  const restDays = [thisWeek, lastWeek]
    .filter((w): w is WeekScheduleData => w !== null)
    .flatMap((w) => restDaysOf(w.schedule))
    .filter((d) => d >= since);
  if (restDays.length > 0) {
    const completed = await safe(() => getCompletedSessionsInRange(client, userId, startOfDayIso(since), startOfDayIso(addDays(today, 1))));
    if (completed) {
      const trainedDates = new Set(completed.map((c) => localDateString(new Date(c.completedAt))));
      newAwards.push(...awardsForRestDays({ restDays, trainedDates, today }));
    }
  }

  // --- Sync: finished food days on target (never below the SR-1 floor) ---
  const targets = await safe(() => getCurrentNutritionTargets(client, userId));
  if (targets && profile && since < today) {
    const entries = await safe(() => getFoodLogEntriesInRange(client, userId, since, addDays(today, -1)));
    if (entries) {
      const byDate = new Map<string, typeof entries>();
      for (const e of entries) byDate.set(e.logDate, [...(byDate.get(e.logDate) ?? []), e]);
      newAwards.push(
        ...awardsForFoodDays({
          days: [...byDate].map(([date, dayEntries]) => ({ date, calories: computeDailyTotals(dayEntries).calories })),
          targetCalories: targets.dailyCalories,
          calorieFloor: getCalorieFloor(profile.biological_sex),
          today,
        }),
      );
    }
  }

  pending.push(...withoutDuplicateAwards(newAwards, ledger));
  let justCollected: LedgerEntry[] = [];
  if (pending.length > 0) {
    const written = await safe(() => insertLedgerEntries(client, userId, pending, { nutritionTargetId: targets?.id ?? null }));
    if (written) {
      ledger = [...ledger, ...written];
      justCollected = written.filter((e) => e.kind === 'award');
    }
  }

  const stages = buildingStagesFromLedger(ledger);
  const realms = await sessionRealmsFor(client, plan);
  const lastSessionAward = activeAwards(ledger)
    .filter((e) => e.sourceType === 'session')
    .map((e) => e.awardDate)
    .sort()
    .pop();
  const quietSince = lastSessionAward ?? startDate;

  return {
    status: 'ready',
    view: {
      state,
      ledger,
      balances: balancesFromLedger(ledger),
      stages,
      hero: levelProgress(lifetimeEarned(ledger, 'hero_xp')),
      trainingDaysPerWeek,
      unitPreference: profile?.unit_preference ?? 'metric',
      daily: dailyQuest({ schedule: thisWeek?.schedule ?? null, today, realmsFor: (id) => realms.get(id) ?? [] }),
      weekly: weeklyQuest(thisWeek?.schedule ?? null),
      chapter: chapterOneProgress({
        ledger,
        stages,
        trainingDaysPerWeek,
        acceptedProgressionCount: accepted ?? 0,
        bossDefeated: state.bossDefeatedAt !== null,
      }),
      companions: unlockedCompanions(stages),
      records: records ?? [],
      quiet: quietSince <= addDays(today, -QUIET_AFTER_DAYS),
      justCollected,
      today,
    },
  };
}

export interface CampaignSessionReward {
  awards: LedgerEntry[];
  reason: SessionAwardReason;
  completion: number;
  weekly: WeeklyQuest | null;
}

export interface CampaignSessionInput {
  client: GymSupabaseClient;
  userId: string;
  workoutSessionId: string;
  /** Null for freeform. */
  plannedSessionId: string | null;
  exercises: readonly SessionExerciseInput[];
  newPrIds: readonly string[];
  now?: Date;
}

/**
 * FR-10.1/FR-10.5/AC-23: after a session is saved, works out and writes
 * its Campaign rewards. Returns null when the Campaign is off or anything
 * fails — the session summary never waits on or breaks because of the game.
 */
export async function awardCampaignForSession(input: CampaignSessionInput): Promise<CampaignSessionReward | null> {
  try {
    const { client, userId } = input;
    const now = input.now ?? new Date();
    const state = await safe(() => getCampaignState(client, userId));
    if (!state?.enabled) return null;
    const ledger = await safe(() => getCampaignLedger(client, userId));
    if (!ledger) return null;

    const today = localDateString(now);
    let schedule: WeekScheduleData | null = null;
    let planId: string | null = null;
    if (input.plannedSessionId) {
      const [profile, plan] = await Promise.all([safe(() => getProfile(client, userId)), safe(() => getCurrentPlan(client, userId))]);
      planId = plan?.id ?? null;
      if (profile && plan) {
        schedule = await loadWeekSchedule({
          client,
          userId,
          plan,
          trainingWeekdays: profile.training_weekdays,
          trainingDaysPerWeek: profile.training_days_per_week,
          now,
        }).catch(() => null);
      }
    }
    const entries = schedule?.schedule.days.flatMap((d) => d.entries) ?? [];
    const entry = entries.find((e) => e.session.id === input.plannedSessionId || e.mergedFrom.some((m) => m.id === input.plannedSessionId));
    const todayDay = schedule?.schedule.days.find((d) => d.date === today);

    const result = awardsForSession({
      workoutSessionId: input.workoutSessionId,
      awardDate: today,
      weekStart: weekStartFor(now),
      plannedSessionId: input.plannedSessionId,
      exercises: input.exercises,
      schedule:
        schedule && entry
          ? {
              isRestDay: (todayDay?.entries.length ?? 0) === 0,
              scheduledForToday: entry.date === today,
              wasMissed: entry.date < today,
            }
          : null,
      newPrIds: input.newPrIds,
      ledger,
    });
    const toWrite = withoutDuplicateAwards(result.awards, ledger);
    const written = toWrite.length > 0 ? await safe(() => insertLedgerEntries(client, userId, toWrite, { workoutPlanId: planId })) : [];
    return {
      awards: written ?? [],
      reason: result.reason,
      completion: result.completion,
      weekly: schedule ? weeklyQuest(schedule.schedule) : null,
    };
  } catch {
    return null;
  }
}
