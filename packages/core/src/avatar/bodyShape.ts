// Phase 18: the avatar's body shape (spec.md FR-11.4, FR-11.5, SR-8).
// Pure and deterministic (AI-1): two values from 0 to 1, Fat and Muscular,
// derived only from logged weight, food and completed sessions. The avatar
// world only displays them; nothing here feeds back into any other number.
//
// Dates are local calendar dates as YYYY-MM-DD (see dates/localDate.ts), so
// "today" and "a full day" mean the user's own calendar day.

/** Fat when the feature is turned on (FR-11.4 baseline). */
export const FAT_BASELINE = 0.5;
/** Weight change from the baseline that takes Fat from 0.5 to 0 or 1. */
export const FAT_WEIGHT_RANGE_KG = 8;
/** Approximate energy in 1 kg of body mass (spec.md A-9). */
export const KCAL_PER_KG = 7700;
/** Sessions older than this no longer count towards Muscular. */
export const MUSCULAR_WINDOW_DAYS = 30;
/** What one session completed today adds to Muscular. */
export const MUSCULAR_PER_SESSION = 0.1;

/** Stored on the device when the feature is turned on (DR-9). */
export interface AvatarBaseline {
  weightKg: number;
  /** The day the feature was turned on (YYYY-MM-DD). */
  date: string;
}

export interface AvatarWeightEntry {
  date: string;
  weightKg: number;
}

/** One day that has at least one food log entry. Days with none are omitted. */
export interface DailyIntake {
  date: string;
  caloriesIn: number;
}

export interface FatInput {
  baseline: AvatarBaseline;
  /** All weight entries; any order. Same-day ties: the later one in the array wins. */
  weightEntries: AvatarWeightEntry[];
  /** Logged days only (FR-11.4: days with no food logged are skipped). */
  dailyIntake: DailyIntake[];
  /** Calories out per day: the FR-3.1 TDEE. */
  tdeeKcal: number;
  /** The SR-1 floor for the user (getCalorieFloor). */
  calorieFloorKcal: number;
  today: string;
  /**
   * Development testing only: also count today's food so far, even on the
   * day of a weigh-in or a fresh baseline. Production never sets it — today
   * isn't a full day yet (FR-11.4).
   */
  includeToday?: boolean;
}

export interface BodyShapeInput extends FatInput {
  /** Dates of completed sessions, one per session. */
  sessionDates: string[];
  /** FR-11.5 setting. While off, Fat is held at the baseline value. */
  weightVisualsEnabled: boolean;
}

export interface BodyShape {
  fat: number;
  muscular: number;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Whole days since 1970-01-01 for a YYYY-MM-DD date (UTC math, so no DST drift). */
function dayNumber(date: string): number {
  const match = DATE_RE.exec(date);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${date}".`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000;
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** FR-11.4 baseline: the latest weight entry, else the profile weight, dated today. */
export function createAvatarBaseline(
  weightEntries: AvatarWeightEntry[],
  profileWeightKg: number,
  today: string,
): AvatarBaseline {
  const latest = latestEntry(weightEntries);
  return { weightKg: latest ? latest.weightKg : profileWeightKg, date: today };
}

function latestEntry(entries: AvatarWeightEntry[], onOrAfter?: number): AvatarWeightEntry | null {
  let best: AvatarWeightEntry | null = null;
  let bestDay = -Infinity;
  for (const entry of entries) {
    const day = dayNumber(entry.date);
    if (onOrAfter !== undefined && day < onOrAfter) continue;
    if (day >= bestDay) {
      best = entry;
      bestDay = day;
    }
  }
  return best;
}

/** Fat for a weight: −FAT_WEIGHT_RANGE_KG → 0, baseline → 0.5, +FAT_WEIGHT_RANGE_KG → 1. */
export function fatFromWeight(weightKg: number, baselineWeightKg: number): number {
  return clamp01(FAT_BASELINE + (weightKg - baselineWeightKg) / (2 * FAT_WEIGHT_RANGE_KG));
}

/**
 * FR-11.4: the latest known weight (a weight entry on or after the baseline
 * date, else the baseline itself), plus the calorie balance of each full,
 * logged day after it. Today is never counted (it isn't over yet), and a
 * day eaten below the SR-1 floor counts as the floor (SR-8), so undereating
 * never shows as faster progress.
 */
export function estimateAvatarWeightKg(input: FatInput): number {
  const baselineDay = dayNumber(input.baseline.date);
  const todayDay = dayNumber(input.today);
  const anchor = latestEntry(input.weightEntries, baselineDay);
  const anchorWeight = anchor ? anchor.weightKg : input.baseline.weightKg;
  const anchorDay = anchor ? dayNumber(anchor.date) : baselineDay;

  let balanceKcal = 0;
  const counted = new Set<number>();
  for (const day of input.dailyIntake) {
    const d = dayNumber(day.date);
    const afterWindow = input.includeToday ? d > todayDay : d >= todayDay;
    // The dev test mode counts today even when today is the anchor (a weigh-in
    // or a fresh baseline today), so a change always shows straight away.
    const beforeWindow = d <= anchorDay && !(input.includeToday && d === todayDay);
    if (beforeWindow || afterWindow || counted.has(d)) continue;
    counted.add(d);
    balanceKcal += Math.max(day.caloriesIn, input.calorieFloorKcal) - input.tdeeKcal;
  }
  return anchorWeight + balanceKcal / KCAL_PER_KG;
}

/** FR-11.4 Fat, clamped to 0–1. */
export function computeFat(input: FatInput): number {
  return fatFromWeight(estimateAvatarWeightKg(input), input.baseline.weightKg);
}

/**
 * FR-11.4 Muscular: each completed session adds MUSCULAR_PER_SESSION, fading
 * linearly to 0 over MUSCULAR_WINDOW_DAYS. Clamped to 0–1.
 */
export function computeMuscular(sessionDates: string[], today: string): number {
  const todayDay = dayNumber(today);
  let total = 0;
  for (const date of sessionDates) {
    const age = todayDay - dayNumber(date);
    if (age < 0 || age >= MUSCULAR_WINDOW_DAYS) continue;
    total += MUSCULAR_PER_SESSION * (1 - age / MUSCULAR_WINDOW_DAYS);
  }
  return clamp01(total);
}

/** Both values, with the FR-11.5 setting applied (off: Fat held at FAT_BASELINE). */
export function computeBodyShape(input: BodyShapeInput): BodyShape {
  return {
    fat: input.weightVisualsEnabled ? computeFat(input) : FAT_BASELINE,
    muscular: computeMuscular(input.sessionDates, input.today),
  };
}
