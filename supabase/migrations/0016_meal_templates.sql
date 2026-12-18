-- Phase 17: meal plans (spec.md FR-7.5–FR-7.8, DR-8, FR-3.3 as amended
-- 2026-12-14).
--
-- meal_templates        a named list of planned foods: curated (shared,
--                       read-only, no owner) or a user's own (private).
-- meal_template_items   one planned food: food item, base portion, meal
--                       slot, optional ISO weekday (NULL = every day).
-- user_meal_plans       a template a user follows, with the scale factor
--                       computed by packages/core (mealPlanScaler.ts) when
--                       they started, so later target changes don't rewrite
--                       past plan days. One open (ended_on IS NULL) row per user.
-- food_log_entries.meal_template_item_id
--                       the planned item an entry was logged from (FR-7.8).
--
-- DR-8 versioning: a template is never edited in place. A new version is
-- a new row pointing at the one it replaces (supersedes_template_id) and
-- the old row gets superseded_at. Templates are archived, not deleted,
-- so logged entries keep their link. Everything user-owned cascades
-- from profiles, so account deletion removes it (DR-4).

create table public.meal_templates (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('curated', 'user')),
  owner_user_id uuid references public.profiles (user_id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text,
  style text check (style in ('lean', 'balanced', 'mass')),
  cuisine text check (cuisine in ('indian_veg', 'indian_nonveg', 'western')),
  version integer not null default 1 check (version >= 1),
  supersedes_template_id uuid references public.meal_templates (id),
  superseded_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (source = 'curated' and owner_user_id is null and style is not null and cuisine is not null)
    or (source = 'user' and owner_user_id is not null)
  )
);

create index meal_templates_owner_idx on public.meal_templates (owner_user_id) where owner_user_id is not null;

create table public.meal_template_items (
  id uuid primary key default gen_random_uuid(),
  meal_template_id uuid not null references public.meal_templates (id) on delete cascade,
  -- Cascade: deleting a user's custom food (or their account) removes it
  -- from their own templates. Curated templates only use external foods.
  food_item_id uuid not null references public.food_items (id) on delete cascade,
  meal_slot text not null check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  day_of_week smallint check (day_of_week between 1 and 7),
  base_portion_quantity numeric(6, 2) not null check (base_portion_quantity > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index meal_template_items_template_idx on public.meal_template_items (meal_template_id);

create table public.user_meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  meal_template_id uuid not null references public.meal_templates (id),
  -- The nutrition target the factor was computed against (DR-5 attribution).
  nutrition_target_id uuid references public.nutrition_targets (id) on delete set null,
  scale_factor numeric(4, 2) not null default 1 check (scale_factor between 0.4 and 2.5),
  started_on date not null,
  ended_on date,
  created_at timestamptz not null default now(),
  check (ended_on is null or ended_on >= started_on)
);

create unique index user_meal_plans_one_open_per_user on public.user_meal_plans (user_id) where ended_on is null;

alter table public.food_log_entries
  add column meal_template_item_id uuid references public.meal_template_items (id) on delete set null;

comment on table public.meal_templates is
  'FR-7.5/FR-7.6/DR-8: curated (shared, read-only) or user-owned (private) meal templates; versioned, archived not deleted.';
comment on table public.meal_template_items is
  'FR-7.5/FR-7.6: one planned food in a template; day_of_week NULL = every day, 1-7 = ISO weekday override.';
comment on table public.user_meal_plans is
  'FR-7.7: the template a user follows and its stored scale factor; at most one open row per user.';
comment on column public.food_log_entries.meal_template_item_id is
  'FR-7.8/DR-8: the planned item this entry was logged from, if any.';

alter table public.meal_templates enable row level security;
alter table public.meal_template_items enable row level security;
alter table public.user_meal_plans enable row level security;

-- ---------------------------------------------------------------------
-- meal_templates: curated rows readable by every authenticated user and
-- writable by none (seeded as the service role); user rows are private
-- to their owner, same pattern as food_items (0008).
-- ---------------------------------------------------------------------
grant select, insert, update, delete on public.meal_templates to authenticated;

create policy meal_templates_select_visible on public.meal_templates
  for select to authenticated
  using (source = 'curated' or owner_user_id = auth.uid());

create policy meal_templates_insert_own on public.meal_templates
  for insert to authenticated
  with check (source = 'user' and owner_user_id = auth.uid());

create policy meal_templates_update_own on public.meal_templates
  for update to authenticated
  using (source = 'user' and owner_user_id = auth.uid())
  with check (source = 'user' and owner_user_id = auth.uid());

create policy meal_templates_delete_own on public.meal_templates
  for delete to authenticated
  using (source = 'user' and owner_user_id = auth.uid());

-- ---------------------------------------------------------------------
-- meal_template_items: visibility and ownership follow the parent template;
-- a user may only plan foods they can see (external or their own custom).
-- ---------------------------------------------------------------------
grant select, insert, update, delete on public.meal_template_items to authenticated;

create policy meal_template_items_select_visible on public.meal_template_items
  for select to authenticated
  using (exists (
    select 1 from public.meal_templates t
     where t.id = meal_template_id and (t.source = 'curated' or t.owner_user_id = auth.uid())
  ));

create policy meal_template_items_insert_own on public.meal_template_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.meal_templates t
       where t.id = meal_template_id and t.source = 'user' and t.owner_user_id = auth.uid()
    )
    and exists (
      select 1 from public.food_items f
       where f.id = food_item_id and (f.source = 'external' or f.created_by_user_id = auth.uid())
    )
  );

create policy meal_template_items_update_own on public.meal_template_items
  for update to authenticated
  using (exists (
    select 1 from public.meal_templates t
     where t.id = meal_template_id and t.source = 'user' and t.owner_user_id = auth.uid()
  ))
  with check (
    exists (
      select 1 from public.meal_templates t
       where t.id = meal_template_id and t.source = 'user' and t.owner_user_id = auth.uid()
    )
    and exists (
      select 1 from public.food_items f
       where f.id = food_item_id and (f.source = 'external' or f.created_by_user_id = auth.uid())
    )
  );

create policy meal_template_items_delete_own on public.meal_template_items
  for delete to authenticated
  using (exists (
    select 1 from public.meal_templates t
     where t.id = meal_template_id and t.source = 'user' and t.owner_user_id = auth.uid()
  ));

-- ---------------------------------------------------------------------
-- user_meal_plans: owner-only. A user may only follow a template they can see.
-- ---------------------------------------------------------------------
grant select, insert, update, delete on public.user_meal_plans to authenticated;

create policy user_meal_plans_select_own on public.user_meal_plans
  for select to authenticated
  using (user_id = auth.uid());

create policy user_meal_plans_insert_own on public.user_meal_plans
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.meal_templates t
       where t.id = meal_template_id and (t.source = 'curated' or t.owner_user_id = auth.uid())
    )
  );

create policy user_meal_plans_update_own on public.user_meal_plans
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.meal_templates t
       where t.id = meal_template_id and (t.source = 'curated' or t.owner_user_id = auth.uid())
    )
  );

create policy user_meal_plans_delete_own on public.user_meal_plans
  for delete to authenticated
  using (user_id = auth.uid());
