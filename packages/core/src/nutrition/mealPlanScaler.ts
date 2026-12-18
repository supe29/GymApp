// Phase 17: meal plans (FR-7.5–FR-7.8). Pure and deterministic, like the
// rest of this package: no AI or backend involvement (AI-1–AI-4). The
// api-client fetches templates and their food items; this module only
// resolves which items apply on a date and scales portions to targets.

import type { Goal } from '../validation/profileValidation';
import { computeDailyTotals, type DailyNutritionTotals, type MealSlot } from './dailyTotals';

export type MealPlanStyle = 'lean' | 'balanced' | 'mass';
export type MealPlanCuisine = 'indian_veg' | 'indian_nonveg' | 'western';

export const MEAL_PLAN_STYLES: MealPlanStyle[] = ['lean', 'balanced', 'mass'];
export const MEAL_PLAN_CUISINES: MealPlanCuisine[] = ['indian_veg', 'indian_nonveg', 'western'];

/** One planned food in a template, joined with its food item's per-portion macros. */
export interface MealTemplateItemWithFood {
  id: string;
  foodItemId: string;
  mealSlot: MealSlot;
  /** ISO weekday 1 (Mon) – 7 (Sun), or `null` for every day. */
  dayOfWeek: number | null;
  /** Portions of the food item, e.g. 1.5 × "100g" = 150 g. */
  portionQuantity: number;
  portionDescription: string;
  caloriesPerPortion: number;
  proteinGPerPortion: number;
  carbsGPerPortion: number;
  fatGPerPortion: number;
}

/** FR-7.6: the starter-plan style matching a profile goal. */
export function goalToPlanStyle(goal: Goal): MealPlanStyle {
  switch (goal) {
    case 'fat_loss':
      return 'lean';
    case 'muscle_gain':
      return 'mass';
    default:
      return 'balanced';
  }
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a local `YYYY-MM-DD` date. */
export function isoWeekday(date: string): number {
  const day = new Date(`${date}T12:00:00`).getDay();
  return day === 0 ? 7 : day;
}

/**
 * FR-7.5/FR-7.8: the items planned for `date`. Items for that weekday
 * replace the every-day (`dayOfWeek = null`) items of the same meal slot;
 * slots with no weekday-specific items use the every-day items.
 */
export function itemsForDate<T extends Pick<MealTemplateItemWithFood, 'mealSlot' | 'dayOfWeek'>>(
  items: T[],
  date: string,
): T[] {
  const weekday = isoWeekday(date);
  const overriddenSlots = new Set(
    items.filter((i) => i.dayOfWeek === weekday).map((i) => i.mealSlot),
  );
  return items.filter((i) =>
    i.dayOfWeek === weekday ? true : i.dayOfWeek === null && !overriddenSlots.has(i.mealSlot),
  );
}

/** Daily totals of a template's every-day items (what one plan day adds up to). */
export function computeTemplateTotals(items: MealTemplateItemWithFood[]): DailyNutritionTotals {
  return computeDailyTotals(items);
}

/** FR-7.7: the scale factor is clamped so a plan is never shrunk or grown beyond recognition. */
export const MIN_SCALE_FACTOR = 0.4;
export const MAX_SCALE_FACTOR = 2.5;
/** FR-7.7/AC-35: scaled plans must land within ±5% of the calorie target. */
export const SCALE_TOLERANCE = 0.05;

const METRIC_PORTION = /^\s*(\d+(?:\.\d+)?)\s*(g|ml)\s*$/i;

/**
 * One rounding step, in portions: 5 g/ml for metric portions ("100g" →
 * 0.05), half a portion otherwise ("1 slice" → 0.5).
 */
export function portionStep(portionDescription: string): number {
  const match = METRIC_PORTION.exec(portionDescription);
  return match ? 5 / Number(match[1]) : 0.5;
}

function roundToStep(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}

/** Avoids float noise like 1.4500000000000002 in stored and displayed portions. */
function clean(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export interface ScaledTemplate<T extends MealTemplateItemWithFood> {
  factor: number;
  items: T[];
  totals: DailyNutritionTotals;
  /** (scaled kcal − target) / target; within ±SCALE_TOLERANCE unless the factor was clamped. */
  calorieError: number;
}

/**
 * FR-7.7: the uniform factor that brings a template's daily calories to
 * the target, clamped to [MIN_SCALE_FACTOR, MAX_SCALE_FACTOR] and rounded
 * to 2 decimals so it can be stored. `null` when the template has no calories.
 */
export function scaleFactorFor(
  items: MealTemplateItemWithFood[],
  targetCalories: number,
): number | null {
  const kcal = computeTemplateTotals(items).calories;
  if (kcal <= 0 || targetCalories <= 0) return null;
  const raw = targetCalories / kcal;
  return Math.round(Math.min(MAX_SCALE_FACTOR, Math.max(MIN_SCALE_FACTOR, raw)) * 100) / 100;
}

/**
 * FR-7.7: applies `factor` to every item, rounds each portion to its step,
 * then nudges single portions one step at a time (largest calorie effect
 * first) while that brings the day closer to `targetCalories`. Rounding
 * alone can drift several percent on a small target; the nudge pass keeps
 * the result within tolerance without changing the plan's foods.
 */
export function applyScaleFactor<T extends MealTemplateItemWithFood>(
  items: T[],
  factor: number,
  targetCalories: number,
): ScaledTemplate<T> {
  const steps = items.map((i) => portionStep(i.portionDescription));
  const quantities = items.map((item, idx) =>
    roundToStep(item.portionQuantity * factor, steps[idx]),
  );

  const kcalOf = (qs: number[]) =>
    qs.reduce((sum, q, idx) => sum + q * items[idx].caloriesPerPortion, 0);

  if (targetCalories > 0) {
    for (let guard = 0; guard < 200; guard += 1) {
      const current = kcalOf(quantities);
      const gap = targetCalories - current;
      let best = -1;
      let bestDelta = 0;
      let bestAbsGap = Math.abs(gap);
      items.forEach((item, idx) => {
        const delta = gap > 0 ? steps[idx] : -steps[idx];
        const next = quantities[idx] + delta;
        if (next < steps[idx] - 1e-9) return;
        const absGap = Math.abs(gap - delta * item.caloriesPerPortion);
        if (absGap < bestAbsGap - 1e-9) {
          bestAbsGap = absGap;
          best = idx;
          bestDelta = delta;
        }
      });
      if (best === -1 || Math.abs(gap) / targetCalories <= SCALE_TOLERANCE / 5) break;
      quantities[best] += bestDelta;
    }
  }

  const scaled = items.map((item, idx) => ({ ...item, portionQuantity: clean(quantities[idx]) }));
  const totals = computeTemplateTotals(scaled);
  return {
    factor,
    items: scaled,
    totals,
    calorieError: targetCalories > 0 ? (totals.calories - targetCalories) / targetCalories : 0,
  };
}

/**
 * FR-7.7/AC-35: scales a curated template's every-day items to the user's
 * calorie target. When the factor is clamped, portions are only rounded,
 * not nudged toward the (unreachable) target. `calorieError` is always
 * measured against `targetCalories`. Returns `null` for an empty or
 * zero-calorie template.
 */
export function scaleTemplateToTargets<T extends MealTemplateItemWithFood>(
  items: T[],
  targetCalories: number,
): ScaledTemplate<T> | null {
  const factor = scaleFactorFor(items, targetCalories);
  if (factor == null) return null;
  const kcal = computeTemplateTotals(items).calories;
  const raw = targetCalories / kcal;
  const clamped = raw < MIN_SCALE_FACTOR || raw > MAX_SCALE_FACTOR;
  const scaled = applyScaleFactor(items, factor, clamped ? kcal * factor : targetCalories);
  return { ...scaled, calorieError: (scaled.totals.calories - targetCalories) / targetCalories };
}

/**
 * FR-7.8: a followed plan's items for one day, scaled by the factor stored
 * when the user started following it (so later target changes don't
 * rewrite the plan, DR-8). Same rounding as when the plan was chosen.
 */
export function scaleDayItems<T extends MealTemplateItemWithFood>(
  dayItems: T[],
  factor: number,
): T[] {
  if (factor === 1) return dayItems;
  const kcal = computeTemplateTotals(dayItems).calories;
  return applyScaleFactor(dayItems, factor, kcal * factor).items;
}
