// Phase 18 (FR-11.4, FR-11.5, SR-8, DR-9): gathers the avatar's inputs from
// the existing logs — weigh-ins, the food log (calories in), the FR-3.1 TDEE
// (calories out) and completed sessions — and hands them to core's
// deterministic computeBodyShape (AI-1). No new tables: the baseline and the
// setting come from the device (avatarSettings.ts).

import {
  getCompletedSessionsInRange,
  getFoodLogEntriesInRange,
  getProfile,
  getWeightEntries,
  type GymSupabaseClient,
} from 'api-client';
import {
  addDays,
  calculateBmr,
  calculateTdee,
  computeBodyShape,
  computeDailyTotals,
  createAvatarBaseline,
  getCalorieFloor,
  localDateString,
  MUSCULAR_WINDOW_DAYS,
  type AvatarBaseline,
  type AvatarWeightEntry,
  type BodyShape,
  type DailyIntake,
} from 'core';

import { loadAvatarSettings, saveAvatarBaseline } from './avatarSettings';

/** Local midnight at the start of a YYYY-MM-DD date, as an ISO timestamp. */
function startOfDayIso(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toISOString();
}

/** The latest weight on or after `fromDate`'s day, by date. */
function latestDate(entries: AvatarWeightEntry[], fromDate: string): string | null {
  let best: string | null = null;
  for (const e of entries) if (e.date >= fromDate && (!best || e.date > best)) best = e.date;
  return best;
}

/** Sums each logged day's calories. Days with nothing logged are left out (FR-11.4). */
export function dailyIntakeFrom(
  entries: (Parameters<typeof computeDailyTotals>[0][number] & { logDate: string })[],
): DailyIntake[] {
  const byDate = new Map<string, typeof entries>();
  for (const e of entries) byDate.set(e.logDate, [...(byDate.get(e.logDate) ?? []), e]);
  return [...byDate].map(([date, dayEntries]) => ({
    date,
    caloriesIn: computeDailyTotals(dayEntries).calories,
  }));
}

/** FR-3.1 TDEE from the profile and the latest known weight. */
export function tdeeFor(
  profile: {
    age: number;
    height_cm: number;
    biological_sex: 'male' | 'female' | 'prefer_not_to_say';
    training_days_per_week: number;
  },
  weightKg: number,
): number {
  const bmr = calculateBmr({
    age: profile.age,
    heightCm: profile.height_cm,
    weightKg,
    biologicalSex: profile.biological_sex,
  });
  // The activity table covers 1–7 training days.
  return calculateTdee(bmr, Math.min(7, Math.max(1, Math.round(profile.training_days_per_week))));
}

/**
 * Loads the inputs and computes the shape. Creates and stores the baseline the
 * first time (FR-11.4). Returns null when the profile can't be read: the
 * avatar then keeps its default shape.
 */
export async function loadBodyShape(
  client: GymSupabaseClient,
  userId: string,
  now: Date = new Date(),
  /** Development testing only (DevShapePanel): count today's food so far too. */
  options: { includeToday?: boolean } = {},
): Promise<BodyShape | null> {
  const includeToday = __DEV__ && options.includeToday === true;
  const today = localDateString(now);
  const [settings, profileRes, weightRes, sessionsRes] = await Promise.all([
    loadAvatarSettings(userId),
    getProfile(client, userId),
    getWeightEntries(client, userId),
    getCompletedSessionsInRange(
      client,
      userId,
      startOfDayIso(addDays(today, -(MUSCULAR_WINDOW_DAYS - 1))),
      startOfDayIso(addDays(today, 1)),
    ),
  ]);
  const profile = profileRes.data;
  if (profileRes.error || !profile) return null;

  const weightEntries: AvatarWeightEntry[] = (weightRes.data ?? []).map((e) => ({
    date: localDateString(new Date(e.measuredAt)),
    weightKg: e.weightKg,
  }));

  let baseline: AvatarBaseline | null = settings.baseline;
  if (!baseline) {
    baseline = createAvatarBaseline(weightEntries, profile.weight_kg, today);
    await saveAvatarBaseline(userId, baseline);
  }

  // Only full days after the latest weigh-in (or the baseline) count, up to yesterday.
  const from = latestDate(weightEntries, baseline.date) ?? baseline.date;
  // The last day counted: yesterday (today isn't a full day yet), or today in the dev test mode.
  const lastDay = includeToday ? today : addDays(today, -1);
  let dailyIntake: DailyIntake[] = [];
  // The dev test mode also reads today when today is the anchor day itself.
  const firstDay = includeToday && from === today ? today : addDays(from, 1);
  if (settings.weightVisualsEnabled && firstDay <= lastDay) {
    const foodRes = await getFoodLogEntriesInRange(client, userId, firstDay, lastDay);
    dailyIntake = dailyIntakeFrom(foodRes.data ?? []);
  }

  const latestWeight = [...weightEntries].sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
  return computeBodyShape({
    baseline,
    weightEntries,
    dailyIntake,
    tdeeKcal: tdeeFor(profile, latestWeight?.weightKg ?? profile.weight_kg),
    calorieFloorKcal: getCalorieFloor(profile.biological_sex),
    today,
    includeToday,
    sessionDates: (sessionsRes.data ?? []).map((s) => localDateString(new Date(s.completedAt))),
    weightVisualsEnabled: settings.weightVisualsEnabled,
  });
}

/**
 * FR-11.5: turning weight-change visuals back on starts the avatar fresh from
 * today's weight (the latest weigh-in, else the profile weight): a new baseline,
 * so Fat is 0.5.
 */
export async function resetAvatarBaseline(
  client: GymSupabaseClient,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const [profileRes, weightRes] = await Promise.all([
    getProfile(client, userId),
    getWeightEntries(client, userId),
  ]);
  const weightEntries = (weightRes.data ?? []).map((e) => ({
    date: localDateString(new Date(e.measuredAt)),
    weightKg: e.weightKg,
  }));
  const profileWeight = profileRes.data?.weight_kg;
  const today = localDateString(now);
  if (weightEntries.length === 0 && profileWeight === undefined) return;
  await saveAvatarBaseline(userId, createAvatarBaseline(weightEntries, profileWeight ?? 0, today));
}
