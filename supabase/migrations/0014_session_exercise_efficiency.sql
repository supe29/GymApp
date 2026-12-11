-- FR-2.9 / FR-2.10 (spec.md): training-efficiency fields on a prescribed
-- exercise, written by the plan generator
-- (packages/core/src/planning/rules/efficiencyRules.ts).
--   superset_group  exercises in one planned session sharing a number are
--                   done alternately (A1/A2); null = straight sets.
--   target_rir_*    reps in reserve to stop at (rule 5).
-- Nullable: planned_session_exercises is immutable per plan version (DR-5),
-- so rows written before this migration keep nulls and render as before.
-- No new grants or policies: the existing owner-only select/insert RLS
-- policies (0008) cover every column of the table.

alter table public.planned_session_exercises
  add column superset_group smallint check (superset_group is null or superset_group > 0),
  add column target_rir_min smallint check (target_rir_min is null or target_rir_min >= 0),
  add column target_rir_max smallint
    check (target_rir_max is null or (target_rir_min is not null and target_rir_max >= target_rir_min));

comment on column public.planned_session_exercises.superset_group is
  'FR-2.10: superset number within the planned session (null = straight sets).';
comment on column public.planned_session_exercises.target_rir_min is
  'FR-2.9: lower bound of target reps in reserve.';
comment on column public.planned_session_exercises.target_rir_max is
  'FR-2.9: upper bound of target reps in reserve.';
