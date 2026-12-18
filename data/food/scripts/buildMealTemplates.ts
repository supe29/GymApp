// Phase 17: turn the curated starter meal plans in
// /data/food/source/meal_templates.json into
// /supabase/seed/meal_templates_seed.sql (FR-7.6).
//
// Every planned food is a USDA SR Legacy item already seeded by
// importUsdaFoods.ts (public domain / CC0, see
// /docs/licensing/food-dataset-licenses.md), referenced by its fdc_id and
// re-keyed with the same UUID v5 namespace, so no new food rows or
// licences are involved. Grams in the JSON become portions of the
// food's "100g" portion.
//
// Run with: npm run content:build-meal-templates
//
// Idempotent: template and item ids are deterministic UUID v5s of the
// template key (and item position), and the generated SQL upserts, so
// re-running corrects curated plans in place (NFR-6).

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { v5 as uuidv5 } from 'uuid';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(__dirname, '../../..');

/** Must match importUsdaFoods.ts — food ids are uuidv5(`food:usda-sr-legacy:<fdcId>`, FOOD_NAMESPACE). */
const FOOD_NAMESPACE = '3b2f6c1e-9a4d-4f7b-8e21-5d0c7a9b4e63';
/** Fixed namespace for curated meal-template content. Never change it. */
const TEMPLATE_NAMESPACE = '8f0d2a55-61c4-4b8e-9d37-2e7a4c19b6f0';

const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const STYLES = ['lean', 'balanced', 'mass'] as const;
const CUISINES = ['indian_veg', 'indian_nonveg', 'western'] as const;

export interface CuratedTemplateSource {
  key: string;
  name: string;
  style: (typeof STYLES)[number];
  cuisine: (typeof CUISINES)[number];
  description: string;
  items: { mealSlot: (typeof MEAL_SLOTS)[number]; fdcId: string; grams: number }[];
}

interface UsdaFood {
  fdcId: string;
  name: string;
}

/** AC-36: names that mean meat, fish or egg; none may appear in an indian_veg plan. */
export const NON_VEG_PATTERN =
  /\b(chicken|beef|pork|lamb|mutton|turkey|fish|salmon|tilapia|cod|tuna|mackerel|shrimp|prawn|egg)\b/i;

function sqlString(value: string | null): string {
  return value == null ? 'null' : `'${value.replace(/'/g, "''")}'`;
}

export function validate(
  templates: CuratedTemplateSource[],
  usdaById: Map<string, UsdaFood>,
): void {
  const keys = new Set<string>();
  for (const t of templates) {
    if (keys.has(t.key)) throw new Error(`Duplicate template key ${t.key}`);
    keys.add(t.key);
    if (!STYLES.includes(t.style)) throw new Error(`${t.key}: bad style ${t.style}`);
    if (!CUISINES.includes(t.cuisine)) throw new Error(`${t.key}: bad cuisine ${t.cuisine}`);
    for (const slot of MEAL_SLOTS) {
      if (!t.items.some((i) => i.mealSlot === slot)) throw new Error(`${t.key}: no ${slot} items`);
    }
    for (const item of t.items) {
      const food = usdaById.get(item.fdcId);
      if (!food) throw new Error(`${t.key}: fdcId ${item.fdcId} is not in the vendored USDA data`);
      if (!(item.grams > 0)) throw new Error(`${t.key}: non-positive grams for ${food.name}`);
      if (t.cuisine === 'indian_veg' && NON_VEG_PATTERN.test(food.name)) {
        throw new Error(`${t.key}: non-vegetarian food "${food.name}" in a veg plan`);
      }
    }
  }
}

export function buildSql(templates: CuratedTemplateSource[]): string {
  const templateRows: string[] = [];
  const itemRows: string[] = [];
  const itemIds: string[] = [];
  for (const t of templates) {
    const templateId = uuidv5(`template:${t.key}`, TEMPLATE_NAMESPACE);
    templateRows.push(
      `  (${sqlString(templateId)}, 'curated', null, ${sqlString(t.name)}, ${sqlString(t.description)}, ${sqlString(t.style)}, ${sqlString(t.cuisine)})`,
    );
    t.items.forEach((item, index) => {
      const itemId = uuidv5(`template:${t.key}:item:${index}`, TEMPLATE_NAMESPACE);
      itemIds.push(itemId);
      const foodId = uuidv5(`food:usda-sr-legacy:${item.fdcId}`, FOOD_NAMESPACE);
      const portions = Math.round((item.grams / 100) * 100) / 100;
      itemRows.push(
        `  (${sqlString(itemId)}, ${sqlString(templateId)}, ${sqlString(foodId)}, '${item.mealSlot}', null, ${portions}, ${index})`,
      );
    });
  }

  return `-- GENERATED FILE — do not hand-edit.
-- Produced by data/food/scripts/buildMealTemplates.ts (npm run content:build-meal-templates)
-- from data/food/source/meal_templates.json: ${templates.length} curated starter meal plans (FR-7.6).
-- Requires food_items_seed.sql first (every item is a USDA SR Legacy food, CC0).
-- Safe to re-run: ids are deterministic and rows upsert; items removed from
-- a template in the JSON are deleted here.

begin;

insert into public.meal_templates (id, source, owner_user_id, name, description, style, cuisine)
values
${templateRows.join(',\n')}
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  style = excluded.style,
  cuisine = excluded.cuisine;

-- Only items no longer in the JSON are removed, so logged entries keep
-- their link to items that still exist (DR-8).
delete from public.meal_template_items
 where meal_template_id in (select id from public.meal_templates where source = 'curated')
   and id not in (
${itemIds.map((id) => `     ${sqlString(id)}`).join(',\n')}
   );

insert into public.meal_template_items (id, meal_template_id, food_item_id, meal_slot, day_of_week, base_portion_quantity, sort_order)
values
${itemRows.join(',\n')}
on conflict (id) do update set
  food_item_id = excluded.food_item_id,
  meal_slot = excluded.meal_slot,
  day_of_week = excluded.day_of_week,
  base_portion_quantity = excluded.base_portion_quantity,
  sort_order = excluded.sort_order;

commit;
`;
}

function main(): void {
  const templates = JSON.parse(
    readFileSync(path.join(DATA_DIR, 'source/meal_templates.json'), 'utf8'),
  ) as CuratedTemplateSource[];
  const usda = JSON.parse(
    readFileSync(path.join(DATA_DIR, 'source/usda_sr_legacy_macros.json'), 'utf8'),
  ) as UsdaFood[];
  validate(templates, new Map(usda.map((f) => [f.fdcId, f])));
  const outPath = path.join(REPO_ROOT, 'supabase/seed/meal_templates_seed.sql');
  writeFileSync(outPath, buildSql(templates));
  console.log(
    `Wrote ${templates.length} curated meal templates to ${path.relative(REPO_ROOT, outPath)}`,
  );
}

main();
