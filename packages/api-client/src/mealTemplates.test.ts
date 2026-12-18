import { logFoodEntries } from './foodLog';
import {
  archiveMealTemplate,
  followMealPlan,
  getActiveMealPlan,
  listCuratedMealTemplates,
  saveDayAsMealTemplate,
  stopMealPlan,
} from './mealTemplates';
import { createMockClient, createQueryBuilderMock } from './testSupport/mockClient';

const TEMPLATE_ROW = {
  id: 'tpl-1',
  source: 'curated',
  owner_user_id: null,
  name: 'Lean Western',
  description: 'Cutting staples',
  style: 'lean',
  cuisine: 'western',
  version: 1,
  supersedes_template_id: null,
  superseded_at: null,
  archived_at: null,
  created_at: '2026-12-01T00:00:00Z',
};

const ITEM_ROWS = [
  {
    id: 'item-2',
    meal_template_id: 'tpl-1',
    food_item_id: 'food-rice',
    meal_slot: 'lunch',
    day_of_week: null,
    base_portion_quantity: '1.50',
    sort_order: 1,
    created_at: '',
  },
  {
    id: 'item-1',
    meal_template_id: 'tpl-1',
    food_item_id: 'food-oats',
    meal_slot: 'breakfast',
    day_of_week: null,
    base_portion_quantity: '0.50',
    sort_order: 0,
    created_at: '',
  },
];

const FOOD_ROWS = [
  {
    id: 'food-rice',
    name: 'Rice, cooked',
    portion_description: '100g',
    calories_per_portion: 130,
    protein_g_per_portion: 2.7,
    carbs_g_per_portion: 28.2,
    fat_g_per_portion: 0.3,
  },
  {
    id: 'food-oats',
    name: 'Oats',
    portion_description: '100g',
    calories_per_portion: 379,
    protein_g_per_portion: 13.2,
    carbs_g_per_portion: 67.7,
    fat_g_per_portion: 6.5,
  },
];

const TARGET_ROW = {
  id: 'target-1',
  user_id: 'user-1',
  daily_calories: 2000,
  protein_g: 150,
  carbs_g: 200,
  fat_g: 60,
  target_version: 1,
  effective_from: '2026-01-01T00:00:00Z',
  superseded_at: null,
  created_at: '2026-01-01T00:00:00Z',
};

describe('listCuratedMealTemplates (FR-7.6)', () => {
  test('filters by style and cuisine and joins items with their foods, in sort order', async () => {
    const { client, from } = createMockClient();
    const templatesBuilder = createQueryBuilderMock({ data: [TEMPLATE_ROW], error: null });
    from.mockImplementation((table: string) => {
      if (table === 'meal_templates') return templatesBuilder;
      if (table === 'meal_template_items')
        return createQueryBuilderMock({ data: ITEM_ROWS, error: null });
      if (table === 'food_items') return createQueryBuilderMock({ data: FOOD_ROWS, error: null });
      throw new Error(`unexpected table ${table}`);
    });

    const result = await listCuratedMealTemplates(client, { style: 'lean', cuisine: 'western' });

    expect(templatesBuilder.eq).toHaveBeenCalledWith('source', 'curated');
    expect(templatesBuilder.eq).toHaveBeenCalledWith('style', 'lean');
    expect(templatesBuilder.eq).toHaveBeenCalledWith('cuisine', 'western');
    expect(result.error).toBeNull();
    const template = result.data![0];
    expect(template.items.map((i) => i.id)).toEqual(['item-1', 'item-2']);
    expect(template.items[1]).toMatchObject({
      foodName: 'Rice, cooked',
      portionQuantity: 1.5,
      caloriesPerPortion: 130,
      mealSlot: 'lunch',
    });
  });

  test('returns an empty list without item queries when nothing matches', async () => {
    const { client, from } = createMockClient();
    from.mockImplementation((table: string) => {
      if (table === 'meal_templates') return createQueryBuilderMock({ data: [], error: null });
      throw new Error(`unexpected table ${table}`);
    });
    expect(await listCuratedMealTemplates(client)).toEqual({ data: [], error: null });
  });
});

describe('getActiveMealPlan (FR-7.8)', () => {
  test('returns null when no plan is followed', async () => {
    const { client, from } = createMockClient();
    from.mockImplementation(() => createQueryBuilderMock({ data: null, error: null }));
    expect(await getActiveMealPlan(client, 'user-1')).toEqual({ data: null, error: null });
  });

  test('returns the open plan with its scale factor and template', async () => {
    const { client, from } = createMockClient();
    from.mockImplementation((table: string) => {
      if (table === 'user_meal_plans') {
        return createQueryBuilderMock({
          data: {
            id: 'plan-1',
            user_id: 'user-1',
            meal_template_id: 'tpl-1',
            scale_factor: '1.20',
            started_on: '2026-12-14',
            ended_on: null,
          },
          error: null,
        });
      }
      if (table === 'meal_templates')
        return createQueryBuilderMock({ data: TEMPLATE_ROW, error: null });
      if (table === 'meal_template_items')
        return createQueryBuilderMock({ data: ITEM_ROWS, error: null });
      if (table === 'food_items') return createQueryBuilderMock({ data: FOOD_ROWS, error: null });
      throw new Error(`unexpected table ${table}`);
    });
    const result = await getActiveMealPlan(client, 'user-1');
    expect(result.data).toMatchObject({
      id: 'plan-1',
      scaleFactor: 1.2,
      startedOn: '2026-12-14',
      template: { id: 'tpl-1' },
    });
  });
});

describe('followMealPlan / stopMealPlan (FR-7.7)', () => {
  test('ends the open plan, then inserts the new one with its stored factor', async () => {
    const { client, from } = createMockClient();
    const open = {
      id: 'plan-old',
      user_id: 'user-1',
      meal_template_id: 'tpl-0',
      scale_factor: 1,
      started_on: '2026-12-01',
      ended_on: null,
    };
    const selectOpen = createQueryBuilderMock({ data: open, error: null });
    const updateOld = createQueryBuilderMock({ data: null, error: null });
    const insertNew = createQueryBuilderMock({ data: { id: 'plan-new' }, error: null });
    const builders = [selectOpen, updateOld, insertNew];
    from.mockImplementation(() => builders.shift());

    const result = await followMealPlan(client, 'user-1', {
      templateId: 'tpl-1',
      scaleFactor: 1.15,
      nutritionTargetId: 'target-1',
      startedOn: '2026-12-14',
    });

    expect(updateOld.update).toHaveBeenCalledWith({ ended_on: '2026-12-14' });
    expect(insertNew.insert).toHaveBeenCalledWith({
      user_id: 'user-1',
      meal_template_id: 'tpl-1',
      nutrition_target_id: 'target-1',
      scale_factor: 1.15,
      started_on: '2026-12-14',
    });
    expect(result).toEqual({ data: { id: 'plan-new' }, error: null });
  });

  test('stopping with no open plan is a no-op', async () => {
    const { client, from } = createMockClient();
    const select = createQueryBuilderMock({ data: null, error: null });
    from.mockImplementationOnce(() => select);
    expect(await stopMealPlan(client, 'user-1', '2026-12-14')).toEqual({ data: null, error: null });
    expect(from).toHaveBeenCalledTimes(1);
  });
});

describe('saveDayAsMealTemplate (FR-7.5/AC-34)', () => {
  test("copies the day's entries as every-day items, ordered by meal slot", async () => {
    const { client, from } = createMockClient();
    const templateInsert = createQueryBuilderMock({ data: { id: 'tpl-mine' }, error: null });
    const itemsInsert = createQueryBuilderMock({ data: null, error: null });
    from.mockImplementation((table: string) => {
      if (table === 'food_log_entries') {
        return createQueryBuilderMock({
          data: [
            {
              id: 'e2',
              food_item_id: 'food-rice',
              meal_slot: 'lunch',
              portion_quantity: 1.8,
              log_date: '2026-12-14',
              logged_at: '2026-12-14T12:00:00Z',
            },
            {
              id: 'e1',
              food_item_id: 'food-oats',
              meal_slot: 'breakfast',
              portion_quantity: 0.6,
              log_date: '2026-12-14',
              logged_at: '2026-12-14T08:00:00Z',
            },
          ],
          error: null,
        });
      }
      if (table === 'food_items') return createQueryBuilderMock({ data: FOOD_ROWS, error: null });
      if (table === 'meal_templates') return templateInsert;
      if (table === 'meal_template_items') return itemsInsert;
      throw new Error(`unexpected table ${table}`);
    });

    const result = await saveDayAsMealTemplate(client, 'user-1', '2026-12-14', '  My week  ');

    expect(templateInsert.insert).toHaveBeenCalledWith({
      source: 'user',
      owner_user_id: 'user-1',
      name: 'My week',
    });
    expect(itemsInsert.insert).toHaveBeenCalledWith([
      {
        meal_template_id: 'tpl-mine',
        food_item_id: 'food-oats',
        meal_slot: 'breakfast',
        base_portion_quantity: 0.6,
        sort_order: 0,
      },
      {
        meal_template_id: 'tpl-mine',
        food_item_id: 'food-rice',
        meal_slot: 'lunch',
        base_portion_quantity: 1.8,
        sort_order: 1,
      },
    ]);
    expect(result).toEqual({ data: { id: 'tpl-mine' }, error: null });
  });

  test('refuses an empty name or an empty day', async () => {
    const { client, from } = createMockClient();
    from.mockImplementation(() => createQueryBuilderMock({ data: [], error: null }));
    expect((await saveDayAsMealTemplate(client, 'user-1', '2026-12-14', ' ')).error).toMatch(
      /name/i,
    );
    expect((await saveDayAsMealTemplate(client, 'user-1', '2026-12-14', 'Mine')).error).toMatch(
      /log some food/i,
    );
  });
});

describe('archiveMealTemplate (DR-8)', () => {
  test('archives instead of deleting, scoped to the owner', async () => {
    const { client, from } = createMockClient();
    const builder = createQueryBuilderMock({ data: null, error: null });
    from.mockReturnValue(builder);
    await archiveMealTemplate(client, 'user-1', 'tpl-mine');
    expect(builder.update).toHaveBeenCalledWith({ archived_at: expect.any(String) });
    expect(builder.delete).not.toHaveBeenCalled();
    expect(builder.eq).toHaveBeenCalledWith('owner_user_id', 'user-1');
  });
});

describe('logFoodEntries (FR-7.8/AC-37)', () => {
  test('inserts every planned item in one call, linked to its template item and the current target', async () => {
    const { client, from } = createMockClient();
    const insert = createQueryBuilderMock({
      data: [
        {
          id: 'e1',
          food_item_id: 'food-oats',
          meal_slot: 'breakfast',
          portion_quantity: 0.6,
          log_date: '2026-12-14',
          logged_at: '',
          nutrition_target_id: 'target-1',
        },
      ],
      error: null,
    });
    from.mockImplementation((table: string) => {
      if (table === 'nutrition_targets')
        return createQueryBuilderMock({ data: TARGET_ROW, error: null });
      if (table === 'food_log_entries') return insert;
      throw new Error(`unexpected table ${table}`);
    });

    const result = await logFoodEntries(client, 'user-1', [
      {
        foodItemId: 'food-oats',
        mealSlot: 'breakfast',
        portionQuantity: 0.6,
        logDate: '2026-12-14',
        mealTemplateItemId: 'item-1',
      },
    ]);

    expect(insert.insert).toHaveBeenCalledWith([
      {
        user_id: 'user-1',
        food_item_id: 'food-oats',
        nutrition_target_id: 'target-1',
        meal_slot: 'breakfast',
        portion_quantity: 0.6,
        log_date: '2026-12-14',
        meal_template_item_id: 'item-1',
      },
    ]);
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(1);
  });

  test('logs nothing for an empty list', async () => {
    const { client, from } = createMockClient();
    expect(await logFoodEntries(client, 'user-1', [])).toEqual({ data: [], error: null });
    expect(from).not.toHaveBeenCalled();
  });
});
