import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  applyScaleFactor,
  computeTemplateTotals,
  goalToPlanStyle,
  isoWeekday,
  itemsForDate,
  MAX_SCALE_FACTOR,
  MIN_SCALE_FACTOR,
  portionStep,
  SCALE_TOLERANCE,
  scaleDayItems,
  scaleFactorFor,
  scaleTemplateToTargets,
  type MealTemplateItemWithFood,
} from './mealPlanScaler';

function item(overrides: Partial<MealTemplateItemWithFood> = {}): MealTemplateItemWithFood {
  return {
    id: 'i1',
    foodItemId: 'f1',
    mealSlot: 'lunch',
    dayOfWeek: null,
    portionQuantity: 1,
    portionDescription: '100g',
    caloriesPerPortion: 130,
    proteinGPerPortion: 2.7,
    carbsGPerPortion: 28.2,
    fatGPerPortion: 0.3,
    ...overrides,
  };
}

describe('goalToPlanStyle (FR-7.6)', () => {
  test('maps each profile goal to a plan style', () => {
    expect(goalToPlanStyle('fat_loss')).toBe('lean');
    expect(goalToPlanStyle('muscle_gain')).toBe('mass');
    expect(goalToPlanStyle('strength')).toBe('balanced');
    expect(goalToPlanStyle('general_fitness')).toBe('balanced');
  });
});

describe('itemsForDate (FR-7.5)', () => {
  test('every-day items apply on any date', () => {
    const items = [item({ id: 'a' }), item({ id: 'b', mealSlot: 'dinner' })];
    expect(itemsForDate(items, '2026-12-14').map((i) => i.id)).toEqual(['a', 'b']);
  });

  test('a weekday override replaces that slot only on that weekday', () => {
    const items = [
      item({ id: 'every-lunch' }),
      item({ id: 'every-dinner', mealSlot: 'dinner' }),
      item({ id: 'sunday-lunch', dayOfWeek: 7 }),
    ];
    // 2026-12-13 is a Sunday, 2026-12-14 a Monday.
    expect(isoWeekday('2026-12-13')).toBe(7);
    expect(itemsForDate(items, '2026-12-13').map((i) => i.id)).toEqual([
      'every-dinner',
      'sunday-lunch',
    ]);
    expect(itemsForDate(items, '2026-12-14').map((i) => i.id)).toEqual([
      'every-lunch',
      'every-dinner',
    ]);
  });
});

describe('portionStep', () => {
  test('5 g/ml for metric portions, half a portion otherwise', () => {
    expect(portionStep('100g')).toBeCloseTo(0.05);
    expect(portionStep('250 ml')).toBeCloseTo(0.02);
    expect(portionStep('1 slice')).toBe(0.5);
  });
});

describe('scaleFactorFor / scaleTemplateToTargets (FR-7.7)', () => {
  test('factor is target ÷ template kcal, rounded to 2 decimals', () => {
    expect(scaleFactorFor([item({ caloriesPerPortion: 1000 })], 1500)).toBe(1.5);
  });

  test('factor is clamped to the allowed range', () => {
    expect(scaleFactorFor([item({ caloriesPerPortion: 1000 })], 100)).toBe(MIN_SCALE_FACTOR);
    expect(scaleFactorFor([item({ caloriesPerPortion: 1000 })], 9000)).toBe(MAX_SCALE_FACTOR);
  });

  test('empty or zero-calorie templates cannot be scaled', () => {
    expect(scaleTemplateToTargets([], 2000)).toBeNull();
    expect(scaleTemplateToTargets([item({ caloriesPerPortion: 0 })], 2000)).toBeNull();
  });

  test('portions land on 5 g steps and never below one step', () => {
    const items = [
      item({ portionQuantity: 1.5 }),
      item({ id: 'oil', portionQuantity: 0.05, caloriesPerPortion: 884 }),
    ];
    const scaled = scaleTemplateToTargets(items, 300)!;
    for (const i of scaled.items) {
      expect(Math.round(i.portionQuantity * 100) % 5).toBe(0);
      expect(i.portionQuantity).toBeGreaterThanOrEqual(0.05);
    }
  });

  test('keeps the same foods, slots and order', () => {
    const items = [
      item({ id: 'a', mealSlot: 'breakfast' }),
      item({ id: 'b', mealSlot: 'snack', caloriesPerPortion: 580 }),
    ];
    const scaled = scaleTemplateToTargets(items, 1400)!;
    expect(scaled.items.map((i) => [i.id, i.mealSlot])).toEqual([
      ['a', 'breakfast'],
      ['b', 'snack'],
    ]);
  });

  test('is deterministic', () => {
    const items = [
      item({ portionQuantity: 2 }),
      item({ id: 'b', caloriesPerPortion: 165, portionQuantity: 1.5 }),
    ];
    expect(scaleTemplateToTargets(items, 1777)).toEqual(scaleTemplateToTargets(items, 1777));
  });

  test('scaleDayItems with factor 1 returns the items unchanged', () => {
    const items = [item()];
    expect(scaleDayItems(items, 1)).toBe(items);
  });

  test('scaleDayItems matches applyScaleFactor toward the scaled day total', () => {
    const items = [
      item({ portionQuantity: 2 }),
      item({ id: 'b', caloriesPerPortion: 589, portionQuantity: 0.3 }),
    ];
    const kcal = computeTemplateTotals(items).calories;
    expect(scaleDayItems(items, 1.3)).toEqual(applyScaleFactor(items, 1.3, kcal * 1.3).items);
  });
});

// AC-35, run against the real curated plans: every plan, scaled to any
// target from 1200 to 4000 kcal, lands within ±5%.
describe('AC-35: curated plans scale to within ±5% of the target', () => {
  const repoRoot = path.resolve(__dirname, '../../../..');
  const templates = JSON.parse(
    readFileSync(path.join(repoRoot, 'data/food/source/meal_templates.json'), 'utf8'),
  ) as {
    key: string;
    items: { mealSlot: MealTemplateItemWithFood['mealSlot']; fdcId: string; grams: number }[];
  }[];
  const usda = new Map(
    (
      JSON.parse(
        readFileSync(path.join(repoRoot, 'data/food/source/usda_sr_legacy_macros.json'), 'utf8'),
      ) as {
        fdcId: string;
        kcal: number;
        proteinG: number;
        carbsG: number;
        fatG: number;
      }[]
    ).map((f) => [f.fdcId, f]),
  );

  test('there are 9 curated plans', () => {
    expect(templates).toHaveLength(9);
  });

  for (const template of templates) {
    test(template.key, () => {
      const items = template.items.map((i, idx) => {
        const food = usda.get(i.fdcId)!;
        return item({
          id: `${template.key}-${idx}`,
          foodItemId: i.fdcId,
          mealSlot: i.mealSlot,
          portionQuantity: i.grams / 100,
          caloriesPerPortion: food.kcal,
          proteinGPerPortion: food.proteinG,
          carbsGPerPortion: food.carbsG,
          fatGPerPortion: food.fatG,
        });
      });
      for (let target = 1200; target <= 4000; target += 50) {
        const scaled = scaleTemplateToTargets(items, target)!;
        expect(Math.abs(scaled.calorieError)).toBeLessThanOrEqual(SCALE_TOLERANCE);
      }
    });
  }
});
