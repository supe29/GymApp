// FR-10.1/FR-10.2/SR-7/AC-23: what each logged fact earns. Every award is
// capped at the day's planned work — extra sets, extra sessions, early
// sessions on a rest day and freeform work earn nothing beyond PR Relics.

import { weightedSetsByMuscle } from '../progress/muscleCoverage';
import { activeAwards, type LedgerEntry, type NewAward } from './ledger';
import { FLOATING_MUSCLES, realmForMuscle, stoneFor, type StoneRealmKey } from './realms';

export const ENERGY_PER_SESSION = 30;
export const XP_PER_SESSION = 20;
export const XP_PER_REST_DAY = 10;
export const FOCUS_PER_REST_DAY = 10;
export const FOCUS_PER_FOOD_DAY = 5;
export const RELIC_PER_PR = 1;
export const MAX_PR_RELICS_PER_DAY = 2;
export const MAX_STONES_PER_REALM_PER_SESSION = 15;
/** A food day counts as on target within this share of the calorie target. */
export const FOOD_DAY_TOLERANCE = 0.1;

const STONE_REALMS: readonly StoneRealmKey[] = ['emberforge', 'skyreach', 'titanhold'];

export interface SessionExerciseInput {
  exerciseId: string;
  /** Prescribed sets; null for an exercise added during the session (earns nothing). */
  targetSets: number | null;
  loggedSets: number;
  primaryMuscleKeys: readonly string[];
  secondaryMuscleKeys: readonly string[];
}

/** Where the planned session sits in this week's schedule (FR-2.5/FR-2.6). */
export interface SessionScheduleContext {
  /** Today has no planned session on it (after moves). */
  isRestDay: boolean;
  /** The session is shown on today (its weekday, or moved here). */
  scheduledForToday: boolean;
  /** The session's day already passed this week (a catch-up). */
  wasMissed: boolean;
}

export interface SessionAwardInput {
  workoutSessionId: string;
  /** Local date the session was completed. */
  awardDate: string;
  /** Monday of that week. */
  weekStart: string;
  /** Null for a freeform session. */
  plannedSessionId: string | null;
  exercises: readonly SessionExerciseInput[];
  /** Null when the user has no weekday schedule; only the day/week caps then apply. */
  schedule: SessionScheduleContext | null;
  /** PR row ids created by this session. */
  newPrIds: readonly string[];
  ledger: readonly LedgerEntry[];
}

export type SessionAwardReason =
  | 'planned'
  | 'freeform'
  | 'already_awarded_this_week'
  | 'already_awarded_today'
  | 'rest_day'
  | 'nothing_logged';

export interface SessionAwardResult {
  awards: NewAward[];
  /** Share of the prescription completed, 0–1 (0 for freeform). */
  completion: number;
  reason: SessionAwardReason;
}

/** Share of prescribed sets done, counting at most the prescribed sets per exercise. */
export function prescriptionCompletion(exercises: readonly SessionExerciseInput[]): number {
  const prescribed = exercises.filter((e) => e.targetSets !== null && e.targetSets > 0);
  const total = prescribed.reduce((sum, e) => sum + (e.targetSets as number), 0);
  if (total === 0) return 0;
  const done = prescribed.reduce((sum, e) => sum + Math.min(Math.max(0, e.loggedSets), e.targetSets as number), 0);
  return done / total;
}

/**
 * FR-10.1/FR-10.9: weighted sets per realm from planned work only, each
 * exercise capped at its prescribed sets. Abdominals and neck go to the
 * realm that got the most work.
 */
export function realmWeightedSets(exercises: readonly SessionExerciseInput[]): Record<StoneRealmKey, number> {
  const weighted = weightedSetsByMuscle(
    exercises
      .filter((e) => e.targetSets !== null && e.targetSets > 0)
      .map((e) => ({
        sets: Math.min(Math.max(0, e.loggedSets), e.targetSets as number),
        primaryMuscleKeys: e.primaryMuscleKeys,
        secondaryMuscleKeys: e.secondaryMuscleKeys,
      })),
  );
  const totals: Record<StoneRealmKey, number> = { emberforge: 0, skyreach: 0, titanhold: 0 };
  let floating = 0;
  for (const [muscle, sets] of weighted) {
    const realm = realmForMuscle(muscle);
    if (realm) totals[realm] += sets;
    else if (FLOATING_MUSCLES.includes(muscle)) floating += sets;
  }
  if (floating > 0) {
    const top = [...STONE_REALMS].sort((a, b) => totals[b] - totals[a])[0];
    if (totals[top] > 0) totals[top] += floating;
  }
  return totals;
}

/** The realms a set of exercises mainly trains (at least a quarter of the work), biggest first. */
export function mainRealms(exercises: readonly SessionExerciseInput[]): StoneRealmKey[] {
  const totals = realmWeightedSets(exercises);
  const sum = STONE_REALMS.reduce((s, r) => s + totals[r], 0);
  if (sum === 0) return [];
  return [...STONE_REALMS].filter((r) => totals[r] / sum >= 0.25).sort((a, b) => totals[b] - totals[a]);
}

function prRelics(input: SessionAwardInput): NewAward[] {
  const relicsToday = activeAwards(input.ledger).filter(
    (e) => e.sourceType === 'pr' && e.awardDate === input.awardDate && e.resource === 'relic',
  ).length;
  const room = Math.max(0, MAX_PR_RELICS_PER_DAY - relicsToday);
  return input.newPrIds.slice(0, room).map((prId) => ({
    kind: 'award' as const,
    resource: 'relic' as const,
    amount: RELIC_PER_PR,
    sourceType: 'pr' as const,
    sourceRef: prId,
    awardDate: input.awardDate,
  }));
}

export function awardsForSession(input: SessionAwardInput): SessionAwardResult {
  const relics = prRelics(input);
  const result = (reason: SessionAwardReason, completion = 0): SessionAwardResult => ({ awards: relics, completion, reason });

  if (input.plannedSessionId === null) return result('freeform');

  const active = activeAwards(input.ledger).filter((e) => e.sourceType === 'session');
  if (active.some((e) => e.plannedSessionId === input.plannedSessionId && e.weekStart === input.weekStart)) {
    return result('already_awarded_this_week');
  }
  if (active.some((e) => e.awardDate === input.awardDate)) return result('already_awarded_today');
  const ctx = input.schedule;
  if (ctx && ctx.isRestDay && !ctx.scheduledForToday && !ctx.wasMissed) return result('rest_day');

  const completion = prescriptionCompletion(input.exercises);
  if (completion === 0) return result('nothing_logged');

  const base = {
    kind: 'award' as const,
    sourceType: 'session' as const,
    sourceRef: input.workoutSessionId,
    awardDate: input.awardDate,
    plannedSessionId: input.plannedSessionId,
    weekStart: input.weekStart,
  };
  const awards: NewAward[] = [
    { ...base, resource: 'energy', amount: Math.round(ENERGY_PER_SESSION * completion) },
    { ...base, resource: 'hero_xp', amount: Math.round(XP_PER_SESSION * completion) },
  ];
  const realms = realmWeightedSets(input.exercises);
  for (const realm of STONE_REALMS) {
    const stones = Math.min(MAX_STONES_PER_REALM_PER_SESSION, Math.round(realms[realm]));
    if (stones > 0) awards.push({ ...base, resource: stoneFor(realm), amount: stones });
  }
  return { awards: [...awards.filter((a) => a.amount > 0), ...relics], completion, reason: 'planned' };
}

/**
 * FR-10.1/SR-7: Focus and Hero XP for planned rest days that are over and
 * had no training logged. Today never counts until it is over, so a rest
 * day can't be claimed and then trained on.
 */
export function awardsForRestDays(input: {
  restDays: readonly string[];
  trainedDates: ReadonlySet<string>;
  today: string;
}): NewAward[] {
  const awards: NewAward[] = [];
  for (const day of input.restDays) {
    if (day >= input.today || input.trainedDates.has(day)) continue;
    const base = { kind: 'award' as const, sourceType: 'rest_day' as const, sourceRef: day, awardDate: day };
    awards.push({ ...base, resource: 'focus', amount: FOCUS_PER_REST_DAY });
    awards.push({ ...base, resource: 'hero_xp', amount: XP_PER_REST_DAY });
  }
  return awards;
}

/** FR-10.1/SR-7: a finished food day inside the calorie target — and never below the SR-1 floor. */
export function isFoodDayOnTarget(calories: number, targetCalories: number, calorieFloor: number): boolean {
  if (targetCalories <= 0 || calories <= 0) return false;
  const low = Math.max(calorieFloor, targetCalories * (1 - FOOD_DAY_TOLERANCE));
  const high = targetCalories * (1 + FOOD_DAY_TOLERANCE);
  return calories >= low && calories <= high;
}

export function awardsForFoodDays(input: {
  days: readonly { date: string; calories: number }[];
  targetCalories: number;
  calorieFloor: number;
  today: string;
}): NewAward[] {
  return input.days
    .filter((d) => d.date < input.today && isFoodDayOnTarget(d.calories, input.targetCalories, input.calorieFloor))
    .map((d) => ({
      kind: 'award' as const,
      resource: 'focus' as const,
      amount: FOCUS_PER_FOOD_DAY,
      sourceType: 'food_day' as const,
      sourceRef: d.date,
      awardDate: d.date,
    }));
}
