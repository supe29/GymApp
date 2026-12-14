-- FR-4.5 (spec.md): which body the 3D muscle model and exercise demo figure
-- show. NULL (the default) means "match my profile": the app derives it
-- from biological_sex (female -> female body, otherwise male body, see
-- packages/core/src/profile/bodyModel.ts). Set when the user picks a body
-- in Edit Profile.
-- No new grants or policies: the owner-only select/insert/update RLS
-- policies on profiles (0008) cover every column of the table.

alter table public.profiles
  add column body_model text check (body_model is null or body_model in ('male', 'female'));

comment on column public.profiles.body_model is
  'FR-4.5: body shown by the 3D model and demo figure; NULL = derived from biological_sex.';
