// FR-4.5 (spec.md): which body the 3D model and exercise demo figure show.
// `profiles.body_model` (migration 0015) is the user's explicit choice;
// NULL means "match my profile", derived from biological_sex. A user who
// prefers not to say gets the male body by default and can pick either.

import type { BiologicalSex } from '../validation/profileValidation';

export type BodyModel = 'male' | 'female';

export const BODY_MODELS: readonly BodyModel[] = ['male', 'female'];

export function resolveBodyModel(
  biologicalSex: BiologicalSex,
  preference: BodyModel | null | undefined,
): BodyModel {
  if (preference) return preference;
  return biologicalSex === 'female' ? 'female' : 'male';
}
