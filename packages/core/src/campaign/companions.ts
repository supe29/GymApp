// FR-10.7: companions, unlocked by fixed building milestones — never by
// random drops and never by extra training.

import { buildingsInRealm, type RealmKey } from './realms';
import { stageOf, type BuildingStages } from './ledger';

export type CompanionKey = 'emberling' | 'skywhisp' | 'mossling';

export interface Companion {
  key: CompanionKey;
  name: string;
  realm: RealmKey;
  personality: string;
  abilityName: string;
  abilityDescription: string;
  unlockHint: string;
}

export const COMPANIONS: readonly Companion[] = [
  {
    key: 'emberling',
    name: 'Emberling',
    realm: 'emberforge',
    personality: 'A mischievous baby fire dragon.',
    abilityName: 'Flame Breath',
    abilityDescription: 'Fire that slips past any shield.',
    unlockHint: 'Restore the Ember Forge.',
  },
  {
    key: 'skywhisp',
    name: 'Skywhisp',
    realm: 'skyreach',
    personality: 'A curious flying spirit.',
    abilityName: 'Tailwind',
    abilityDescription: 'Your next two attacks hit harder.',
    unlockHint: 'Restore any building in Skyreach.',
  },
  {
    key: 'mossling',
    name: 'Mossling',
    realm: 'titanhold',
    personality: 'A gentle stone-and-moss guardian.',
    abilityName: 'Stone Wall',
    abilityDescription: 'Blocks the next hit completely and heals a little.',
    unlockHint: 'Restore any building in Titanhold or Everbloom.',
  },
];

export function companionByKey(key: CompanionKey): Companion {
  return COMPANIONS.find((c) => c.key === key) as Companion;
}

export function isCompanionKey(value: string): value is CompanionKey {
  return COMPANIONS.some((c) => c.key === value);
}

function anyRestored(stages: BuildingStages, realms: RealmKey[]): boolean {
  return realms.some((realm) => buildingsInRealm(realm).some((b) => stageOf(stages, b.key) >= 1));
}

export function unlockedCompanions(stages: BuildingStages): CompanionKey[] {
  const unlocked: CompanionKey[] = [];
  if (stageOf(stages, 'ember_forge') >= 1) unlocked.push('emberling');
  if (anyRestored(stages, ['skyreach'])) unlocked.push('skywhisp');
  if (anyRestored(stages, ['titanhold', 'everbloom'])) unlocked.push('mossling');
  return unlocked;
}
