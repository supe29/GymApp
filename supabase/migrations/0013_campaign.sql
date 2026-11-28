-- FR-10 / DR-7 / SR-7 (resolves OQ-15/OQ-16, see docs/decisions/OQ-15-16-campaign.md):
-- the Campaign (Kingdom Reborn) game layer.
--
-- campaign_state  — one row per user who has opted in: hero, companion, boss result.
-- campaign_ledger — append-only resource ledger. Balances and building
--                   stages are always recomputed from it (DR-7); nothing
--                   stores a balance. Deleting a log is undone with a
--                   reversal row, never by editing or deleting an award.
--
-- The numbers (what an award or a stage is worth) come from
-- packages/core/src/campaign (AI-1). The database enforces the guardrails
-- that must hold even if a client misbehaves: each source pays each
-- resource at most once, a building stage is bought once and in order,
-- and a spend can never take a balance below zero.

-- ---------------------------------------------------------------------
-- campaign_state
-- ---------------------------------------------------------------------
create table public.campaign_state (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  enabled boolean not null default true,
  hero_name text not null check (char_length(btrim(hero_name)) between 1 and 24),
  hero_class text not null check (hero_class in ('knight', 'mage', 'ranger')),
  companion text check (companion in ('emberling', 'skywhisp', 'mossling')),
  started_at timestamptz not null default now(),
  boss_defeated_at timestamptz,
  updated_at timestamptz not null default now()
);

comment on table public.campaign_state is
  'FR-10: a user''s Campaign opt-in, hero and boss result. enabled = false hides the Campaign (UX-10).';

alter table public.campaign_state enable row level security;

grant select, insert on public.campaign_state to authenticated;
grant update (enabled, hero_name, hero_class, companion, boss_defeated_at, updated_at)
  on public.campaign_state to authenticated;

create policy campaign_state_select_own on public.campaign_state
  for select to authenticated
  using (user_id = auth.uid());

create policy campaign_state_insert_own on public.campaign_state
  for insert to authenticated
  with check (user_id = auth.uid());

create policy campaign_state_update_own on public.campaign_state
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- campaign_ledger
-- ---------------------------------------------------------------------
create table public.campaign_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kind text not null check (kind in ('award', 'reversal', 'spend')),
  resource text not null check (resource in (
    'energy', 'stone_emberforge', 'stone_skyreach', 'stone_titanhold', 'focus', 'relic', 'hero_xp'
  )),
  amount integer not null,
  source_type text not null check (source_type in ('session', 'rest_day', 'food_day', 'pr', 'battle', 'building')),
  -- The workout session id, YYYY-MM-DD day, PR id, boss key, or building key.
  -- Not a foreign key on purpose: a deleted session must leave its award
  -- behind so a reversal can cancel it (AC-24).
  source_ref text not null,
  award_date date not null,
  -- DR-5/DR-7: the plan and target versions active when it was earned.
  workout_plan_id uuid references public.workout_plans (id) on delete set null,
  planned_session_id uuid references public.planned_sessions (id) on delete set null,
  nutrition_target_id uuid references public.nutrition_targets (id) on delete set null,
  week_start date,
  building_key text check (building_key in (
    'ember_forge', 'armory', 'fire_watchtower',
    'floating_library', 'sky_bridge', 'beacon',
    'stronghold', 'arena', 'stoneworks',
    'spirit_garden', 'healing_shrine', 'crystal_springs'
  )),
  target_stage smallint check (target_stage between 1 and 3),
  created_at timestamptz not null default now(),
  check ((kind = 'award' and amount > 0) or (kind in ('reversal', 'spend') and amount < 0)),
  check (
    (kind = 'spend' and source_type = 'building' and building_key is not null and target_stage is not null)
    or (kind <> 'spend' and source_type <> 'building' and building_key is null and target_stage is null)
  )
);

comment on table public.campaign_ledger is
  'DR-7: append-only Campaign resource ledger (award / reversal / spend). Balances are sums; stages are max(target_stage).';

-- SR-7: the same source pays each resource at most once, and is reversed at most once.
create unique index campaign_ledger_award_once
  on public.campaign_ledger (user_id, source_type, source_ref, resource) where kind = 'award';
create unique index campaign_ledger_reversal_once
  on public.campaign_ledger (user_id, source_type, source_ref, resource) where kind = 'reversal';
-- FR-10.3: a building stage is bought once.
create unique index campaign_ledger_spend_once
  on public.campaign_ledger (user_id, building_key, target_stage, resource) where kind = 'spend';

create index campaign_ledger_user_idx on public.campaign_ledger (user_id, created_at);

alter table public.campaign_ledger enable row level security;

-- Owner-only, insert-only. No update or delete grant: the ledger is
-- append-only (DR-7). Spends go through campaign_spend() below so the
-- balance check and the insert happen atomically.
grant select, insert on public.campaign_ledger to authenticated;

create policy campaign_ledger_select_own on public.campaign_ledger
  for select to authenticated
  using (user_id = auth.uid());

create policy campaign_ledger_insert_own on public.campaign_ledger
  for insert to authenticated
  with check (user_id = auth.uid() and kind in ('award', 'reversal'));

-- ---------------------------------------------------------------------
-- campaign_spend: buy the next stage of a building.
-- p_costs is {"energy": 40, "stone_emberforge": 12, ...} as computed by
-- packages/core upgradeCost(). Runs as the table owner so it can insert
-- spend rows, but only ever for auth.uid().
-- ---------------------------------------------------------------------
create function public.campaign_spend(p_building_key text, p_target_stage integer, p_costs jsonb)
  returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_current integer;
  v_cost record;
  v_balance integer;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from campaign_state where user_id = v_user and enabled) then
    raise exception 'campaign is not enabled' using errcode = 'P0001';
  end if;
  if p_target_stage not between 1 and 3 then
    raise exception 'invalid stage' using errcode = '22023';
  end if;
  if p_costs is null or jsonb_typeof(p_costs) <> 'object' or p_costs = '{}'::jsonb then
    raise exception 'a stage must cost something' using errcode = '22023';
  end if;

  -- One spend at a time per user, so two taps can't both pass the balance check.
  perform pg_advisory_xact_lock(hashtext('campaign_spend:' || v_user::text));

  select coalesce(max(target_stage), 0) into v_current
    from campaign_ledger
   where user_id = v_user and kind = 'spend' and building_key = p_building_key;
  if p_target_stage <> v_current + 1 then
    raise exception 'stages are bought in order' using errcode = 'P0001';
  end if;

  for v_cost in select key, value from jsonb_each(p_costs) loop
    if jsonb_typeof(v_cost.value) <> 'number' or (v_cost.value)::text::integer <= 0 then
      raise exception 'invalid cost for %', v_cost.key using errcode = '22023';
    end if;
    select coalesce(sum(amount), 0) into v_balance
      from campaign_ledger
     where user_id = v_user and resource = v_cost.key;
    if v_balance < (v_cost.value)::text::integer then
      raise exception 'not enough %', v_cost.key using errcode = 'P0001';
    end if;
  end loop;

  insert into campaign_ledger (user_id, kind, resource, amount, source_type, source_ref, award_date, building_key, target_stage)
  select v_user, 'spend', key, -((value)::text::integer), 'building', p_building_key, current_date, p_building_key, p_target_stage
    from jsonb_each(p_costs);
end;
$$;

revoke all on function public.campaign_spend(text, integer, jsonb) from public;
grant execute on function public.campaign_spend(text, integer, jsonb) to authenticated;
