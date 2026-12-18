// Phase 17: meal templates and followed meal plans (FR-7.5–FR-7.8, DR-8).
// Flat queries plus client-side joins, the same convention as foodLog.ts
// (the hand-authored Database type has no Relationships). Scaling is done
// by packages/core's mealPlanScaler.ts; this module only stores the factor.

import type { MealPlanCuisine, MealPlanStyle, MealSlot, MealTemplateItemWithFood } from 'core';

import type { GymSupabaseClient } from './client';
import { getFoodLogEntriesForDate } from './foodLog';
import type { ApiResult } from './profile';
import type { Database } from './types/database';

type MealTemplateRow = Database['public']['Tables']['meal_templates']['Row'];
type MealTemplateItemRow = Database['public']['Tables']['meal_template_items']['Row'];
type UserMealPlanRow = Database['public']['Tables']['user_meal_plans']['Row'];

/** A planned food joined with its food item (a `MealTemplateItemWithFood` plus display fields). */
export interface MealTemplateItemForDisplay extends MealTemplateItemWithFood {
  foodName: string;
  sortOrder: number;
}

export interface MealTemplateWithItems {
  id: string;
  source: 'curated' | 'user';
  name: string;
  description: string | null;
  style: MealPlanStyle | null;
  cuisine: MealPlanCuisine | null;
  createdAt: string;
  items: MealTemplateItemForDisplay[];
}

export interface ActiveMealPlan {
  id: string;
  scaleFactor: number;
  startedOn: string;
  template: MealTemplateWithItems;
}

export interface MealTemplateFilter {
  style?: MealPlanStyle | null;
  cuisine?: MealPlanCuisine | null;
}

async function withItems(
  client: GymSupabaseClient,
  templates: MealTemplateRow[],
): Promise<ApiResult<MealTemplateWithItems[]>> {
  if (templates.length === 0) return { data: [], error: null };

  const itemsRes = await client
    .from('meal_template_items')
    .select('*')
    .in(
      'meal_template_id',
      templates.map((t) => t.id),
    );
  if (itemsRes.error) return { data: null, error: itemsRes.error.message };
  const itemRows = (itemsRes.data ?? []) as MealTemplateItemRow[];

  const foodIds = [...new Set(itemRows.map((i) => i.food_item_id))];
  const foodById = new Map<string, Database['public']['Tables']['food_items']['Row']>();
  if (foodIds.length > 0) {
    const foodsRes = await client.from('food_items').select('*').in('id', foodIds);
    if (foodsRes.error) return { data: null, error: foodsRes.error.message };
    for (const f of foodsRes.data ?? []) foodById.set(f.id, f);
  }

  const itemsByTemplate = new Map<string, MealTemplateItemForDisplay[]>();
  for (const row of itemRows) {
    const food = foodById.get(row.food_item_id);
    if (!food) continue;
    const list = itemsByTemplate.get(row.meal_template_id) ?? [];
    list.push({
      id: row.id,
      foodItemId: row.food_item_id,
      mealSlot: row.meal_slot,
      dayOfWeek: row.day_of_week,
      portionQuantity: Number(row.base_portion_quantity),
      portionDescription: food.portion_description,
      caloriesPerPortion: Number(food.calories_per_portion),
      proteinGPerPortion: Number(food.protein_g_per_portion),
      carbsGPerPortion: Number(food.carbs_g_per_portion),
      fatGPerPortion: Number(food.fat_g_per_portion),
      foodName: food.name,
      sortOrder: row.sort_order,
    });
    itemsByTemplate.set(row.meal_template_id, list);
  }

  return {
    data: templates.map((t) => ({
      id: t.id,
      source: t.source,
      name: t.name,
      description: t.description,
      style: t.style,
      cuisine: t.cuisine,
      createdAt: t.created_at,
      items: (itemsByTemplate.get(t.id) ?? []).sort((a, b) => a.sortOrder - b.sortOrder),
    })),
    error: null,
  };
}

/** FR-7.6: curated starter plans, optionally filtered by style and cuisine. */
export async function listCuratedMealTemplates(
  client: GymSupabaseClient,
  filter: MealTemplateFilter = {},
): Promise<ApiResult<MealTemplateWithItems[]>> {
  let query = client
    .from('meal_templates')
    .select('*')
    .eq('source', 'curated')
    .is('archived_at', null);
  if (filter.style) query = query.eq('style', filter.style);
  if (filter.cuisine) query = query.eq('cuisine', filter.cuisine);
  const res = await query.order('name');
  if (res.error) return { data: null, error: res.error.message };
  return withItems(client, (res.data ?? []) as MealTemplateRow[]);
}

/** FR-7.5: the user's own current templates (not archived or superseded), newest first. */
export async function listMyMealTemplates(
  client: GymSupabaseClient,
  userId: string,
): Promise<ApiResult<MealTemplateWithItems[]>> {
  const res = await client
    .from('meal_templates')
    .select('*')
    .eq('source', 'user')
    .eq('owner_user_id', userId)
    .is('archived_at', null)
    .is('superseded_at', null)
    .order('created_at', { ascending: false });
  if (res.error) return { data: null, error: res.error.message };
  return withItems(client, (res.data ?? []) as MealTemplateRow[]);
}

/** FR-7.7/FR-7.8: the plan the user currently follows, with its template, or `null`. */
export async function getActiveMealPlan(
  client: GymSupabaseClient,
  userId: string,
): Promise<ApiResult<ActiveMealPlan | null>> {
  const planRes = await client
    .from('user_meal_plans')
    .select('*')
    .eq('user_id', userId)
    .is('ended_on', null)
    .maybeSingle();
  if (planRes.error) return { data: null, error: planRes.error.message };
  const plan = planRes.data as UserMealPlanRow | null;
  if (!plan) return { data: null, error: null };

  const templateRes = await client
    .from('meal_templates')
    .select('*')
    .eq('id', plan.meal_template_id)
    .maybeSingle();
  if (templateRes.error) return { data: null, error: templateRes.error.message };
  if (!templateRes.data) return { data: null, error: null };
  const joined = await withItems(client, [templateRes.data as MealTemplateRow]);
  if (joined.error || !joined.data) return { data: null, error: joined.error };

  return {
    data: {
      id: plan.id,
      scaleFactor: Number(plan.scale_factor),
      startedOn: plan.started_on,
      template: joined.data[0],
    },
    error: null,
  };
}

export interface FollowMealPlanInput {
  templateId: string;
  /** From core's `scaleFactorFor` (curated plans) or 1 (the user's own templates). */
  scaleFactor: number;
  nutritionTargetId: string | null;
  startedOn: string;
}

/**
 * FR-7.7: start following a template. Any plan already followed is ended
 * first (a user follows at most one plan, enforced by a unique index).
 */
export async function followMealPlan(
  client: GymSupabaseClient,
  userId: string,
  input: FollowMealPlanInput,
): Promise<ApiResult<{ id: string }>> {
  const stopped = await stopMealPlan(client, userId, input.startedOn);
  if (stopped.error) return { data: null, error: stopped.error };

  const res = await client
    .from('user_meal_plans')
    .insert({
      user_id: userId,
      meal_template_id: input.templateId,
      nutrition_target_id: input.nutritionTargetId,
      scale_factor: input.scaleFactor,
      started_on: input.startedOn,
    })
    .select()
    .single();
  if (res.error || !res.data)
    return { data: null, error: res.error ? res.error.message : 'Failed to follow meal plan.' };
  return { data: { id: (res.data as UserMealPlanRow).id }, error: null };
}

/**
 * FR-7.8: stop following the current plan (logged days are unchanged).
 * A plan started after `endedOn` (only possible across time zones) ends
 * on its start day so the date check holds.
 */
export async function stopMealPlan(
  client: GymSupabaseClient,
  userId: string,
  endedOn: string,
): Promise<ApiResult<null>> {
  const openRes = await client
    .from('user_meal_plans')
    .select('*')
    .eq('user_id', userId)
    .is('ended_on', null)
    .maybeSingle();
  if (openRes.error) return { data: null, error: openRes.error.message };
  const open = openRes.data as UserMealPlanRow | null;
  if (!open) return { data: null, error: null };
  const end = open.started_on > endedOn ? open.started_on : endedOn;
  const res = await client
    .from('user_meal_plans')
    .update({ ended_on: end })
    .eq('id', open.id)
    .eq('user_id', userId);
  if (res.error) return { data: null, error: res.error.message };
  return { data: null, error: null };
}

/**
 * FR-7.5/AC-34: saves the foods logged on `logDate` as the user's own
 * template, repeated every day (`day_of_week` NULL), with the same portions.
 */
export async function saveDayAsMealTemplate(
  client: GymSupabaseClient,
  userId: string,
  logDate: string,
  name: string,
): Promise<ApiResult<{ id: string }>> {
  const trimmed = name.trim();
  if (!trimmed) return { data: null, error: 'Give the template a name.' };

  const entriesRes = await getFoodLogEntriesForDate(client, userId, logDate);
  if (entriesRes.error) return { data: null, error: entriesRes.error };
  const entries = entriesRes.data ?? [];
  if (entries.length === 0) return { data: null, error: 'Log some food on this day first.' };

  const templateRes = await client
    .from('meal_templates')
    .insert({ source: 'user', owner_user_id: userId, name: trimmed.slice(0, 80) })
    .select()
    .single();
  if (templateRes.error || !templateRes.data) {
    return {
      data: null,
      error: templateRes.error ? templateRes.error.message : 'Failed to save template.',
    };
  }
  const templateId = (templateRes.data as MealTemplateRow).id;

  const slotOrder: Record<MealSlot, number> = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 };
  const ordered = [...entries].sort(
    (a, b) => slotOrder[a.mealSlot] - slotOrder[b.mealSlot] || a.loggedAt.localeCompare(b.loggedAt),
  );
  const itemsRes = await client.from('meal_template_items').insert(
    ordered.map((e, index) => ({
      meal_template_id: templateId,
      food_item_id: e.foodItemId,
      meal_slot: e.mealSlot,
      base_portion_quantity: Math.round(e.portionQuantity * 100) / 100,
      sort_order: index,
    })),
  );
  if (itemsRes.error) {
    // Don't leave an empty template behind.
    await client.from('meal_templates').delete().eq('id', templateId).eq('owner_user_id', userId);
    return { data: null, error: itemsRes.error.message };
  }
  return { data: { id: templateId }, error: null };
}

/** FR-7.5/DR-8: removes a template from the user's list; logged entries keep their link. */
export async function archiveMealTemplate(
  client: GymSupabaseClient,
  userId: string,
  templateId: string,
): Promise<ApiResult<null>> {
  const res = await client
    .from('meal_templates')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', templateId)
    .eq('owner_user_id', userId);
  if (res.error) return { data: null, error: res.error.message };
  return { data: null, error: null };
}
