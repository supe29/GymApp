// FR-10.3/FR-10.9: the Campaign's world — four realms, their buildings and
// the muscle → realm mapping. Pure data plus tiny lookups; no numbers here
// depend on the user (costs live in upgradeCosts.ts).

export type RealmKey = 'emberforge' | 'skyreach' | 'titanhold' | 'everbloom';

/** The three realms that earn Muscle Stones (Everbloom runs on Focus). */
export type StoneRealmKey = Exclude<RealmKey, 'everbloom'>;

export type ResourceKey =
  | 'energy'
  | 'stone_emberforge'
  | 'stone_skyreach'
  | 'stone_titanhold'
  | 'focus'
  | 'relic'
  | 'hero_xp';

export const RESOURCE_KEYS: readonly ResourceKey[] = [
  'energy',
  'stone_emberforge',
  'stone_skyreach',
  'stone_titanhold',
  'focus',
  'relic',
  'hero_xp',
];

export const RESOURCE_LABELS: Record<ResourceKey, string> = {
  energy: 'Energy',
  stone_emberforge: 'Ember Stone',
  stone_skyreach: 'Sky Stone',
  stone_titanhold: 'Titan Stone',
  focus: 'Focus',
  relic: 'Relic',
  hero_xp: 'Hero XP',
};

export function stoneFor(realm: StoneRealmKey): ResourceKey {
  return `stone_${realm}` as ResourceKey;
}

export interface Realm {
  key: RealmKey;
  name: string;
  theme: string;
  /** Hex colour used for the realm's cards and art. */
  color: string;
}

export const REALMS: readonly Realm[] = [
  { key: 'emberforge', name: 'Emberforge', theme: 'Fed by push work: chest, shoulders and triceps.', color: '#d9622b' },
  { key: 'skyreach', name: 'Skyreach', theme: 'Fed by pull work: back, biceps and forearms.', color: '#4a7fd6' },
  { key: 'titanhold', name: 'Titanhold', theme: 'Fed by lower-body work: legs, glutes and lower back.', color: '#8a6d4b' },
  { key: 'everbloom', name: 'Everbloom', theme: 'Fed by planned rest and food days on target.', color: '#3f9b5a' },
];

export function realmByKey(key: RealmKey): Realm {
  return REALMS.find((r) => r.key === key) as Realm;
}

/** FR-10.9: muscle group keys (OQ-2 taxonomy) → realm. */
export const MUSCLE_REALM: Readonly<Record<string, StoneRealmKey>> = {
  chest: 'emberforge',
  shoulders: 'emberforge',
  triceps: 'emberforge',
  lats: 'skyreach',
  middle_back: 'skyreach',
  traps: 'skyreach',
  biceps: 'skyreach',
  forearms: 'skyreach',
  quadriceps: 'titanhold',
  hamstrings: 'titanhold',
  glutes: 'titanhold',
  calves: 'titanhold',
  adductors: 'titanhold',
  abductors: 'titanhold',
  lower_back: 'titanhold',
};

/** FR-10.9: muscles credited to whichever realm got the most work in the session. */
export const FLOATING_MUSCLES: readonly string[] = ['abdominals', 'neck'];

export function realmForMuscle(muscleKey: string): StoneRealmKey | null {
  return MUSCLE_REALM[muscleKey] ?? null;
}

export type BuildingStage = 0 | 1 | 2 | 3;

export const STAGE_NAMES: Record<BuildingStage, string> = {
  0: 'Ruined',
  1: 'Restored',
  2: 'Flourishing',
  3: 'Legendary',
};

export const MAX_STAGE: BuildingStage = 3;

export type BuildingKey =
  | 'ember_forge'
  | 'armory'
  | 'fire_watchtower'
  | 'floating_library'
  | 'sky_bridge'
  | 'beacon'
  | 'stronghold'
  | 'arena'
  | 'stoneworks'
  | 'spirit_garden'
  | 'healing_shrine'
  | 'crystal_springs';

export interface Building {
  key: BuildingKey;
  realm: RealmKey;
  name: string;
  lore: string;
  /** What the building looks like at each stage. */
  stages: Record<BuildingStage, string>;
  /** Relative cost weight inside its realm (the realm's first building is cheapest). */
  costWeight: number;
}

export const BUILDINGS: readonly Building[] = [
  {
    key: 'ember_forge',
    realm: 'emberforge',
    name: 'Ember Forge',
    lore: 'The forge that armed the first Guardians. Its fire went out when the Heart Crystal broke.',
    stages: {
      0: 'Cold anvils under a fallen roof.',
      1: 'The fire is lit again and smiths have returned.',
      2: 'A second hearth roars; new weapon designs line the walls.',
      3: 'The forge burns with crystal flame, visible across the kingdom.',
    },
    costWeight: 1,
  },
  {
    key: 'armory',
    realm: 'emberforge',
    name: 'Armory',
    lore: 'Racks of ceremonial armour, waiting for a Guardian worth fitting.',
    stages: {
      0: 'Empty racks and rusted locks.',
      1: 'Polished armour stands ready.',
      2: 'Banners and crests of every class hang above the racks.',
      3: 'Enchanted plate glows softly in the dark.',
    },
    costWeight: 1.25,
  },
  {
    key: 'fire_watchtower',
    realm: 'emberforge',
    name: 'Fire Watchtower',
    lore: 'Its beacon once warned of danger from the volcanic north.',
    stages: {
      0: 'A blackened stump of stone.',
      1: 'Scaffolding gone, the lamp relit.',
      2: 'Watchers keep a steady flame through the night.',
      3: 'A pillar of fire guards the eastern sky.',
    },
    costWeight: 1.5,
  },
  {
    key: 'floating_library',
    realm: 'skyreach',
    name: 'Floating Library',
    lore: 'Its books record every Guardian before you.',
    stages: {
      0: 'Pages drift loose in the wind.',
      1: 'Shelves are rebuilt and scholars return.',
      2: 'Reading rooms float on gentle clouds.',
      3: 'The library sings with arcane light.',
    },
    costWeight: 1,
  },
  {
    key: 'sky_bridge',
    realm: 'skyreach',
    name: 'Sky Bridge',
    lore: 'The bridge that linked Skyreach to the Heart Crystal.',
    stages: {
      0: 'Broken planks over an open sky.',
      1: 'A sturdy span crosses the gap.',
      2: 'Lanterns line the bridge; travellers cross daily.',
      3: 'A bridge of light hums between the clouds.',
    },
    costWeight: 1.25,
  },
  {
    key: 'beacon',
    realm: 'skyreach',
    name: 'Beacon',
    lore: 'A signal fire for the aerial allies of old.',
    stages: {
      0: 'A cold brazier on a lonely peak.',
      1: 'The beacon burns blue again.',
      2: 'Sky spirits circle the flame.',
      3: 'The beacon calls the winds themselves.',
    },
    costWeight: 1.5,
  },
  {
    key: 'stronghold',
    realm: 'titanhold',
    name: 'Stronghold',
    lore: 'Titanhold\'s keep, raised from the mountain\'s own stone.',
    stages: {
      0: 'Rubble where the gate once stood.',
      1: 'The walls stand and the gate swings true.',
      2: 'Towers rise and the garrison returns.',
      3: 'Runes in the walls glow with earth magic.',
    },
    costWeight: 1,
  },
  {
    key: 'arena',
    realm: 'titanhold',
    name: 'Arena',
    lore: 'Where the Stone Guardian once trained the kingdom\'s defenders.',
    stages: {
      0: 'Cracked stands overgrown with moss.',
      1: 'The sand is raked and the stands repaired.',
      2: 'Crowds return for friendly tournaments.',
      3: 'The arena floor shines like polished granite.',
    },
    costWeight: 1.25,
  },
  {
    key: 'stoneworks',
    realm: 'titanhold',
    name: 'Stoneworks',
    lore: 'Masons here carved the kingdom\'s foundations.',
    stages: {
      0: 'Abandoned quarry tools.',
      1: 'Chisels ring out once more.',
      2: 'Great statues take shape in the yard.',
      3: 'Living stone shapes itself at the masons\' word.',
    },
    costWeight: 1.5,
  },
  {
    key: 'spirit_garden',
    realm: 'everbloom',
    name: 'Spirit Garden',
    lore: 'Rest here is never wasted; the garden grows with every quiet day.',
    stages: {
      0: 'Dry beds and wilted vines.',
      1: 'Green shoots and a trickling stream.',
      2: 'Flowers bloom and spirits drift between them.',
      3: 'The garden glows with soft, endless spring.',
    },
    costWeight: 1,
  },
  {
    key: 'healing_shrine',
    realm: 'everbloom',
    name: 'Healing Shrine',
    lore: 'Guardians came here to recover between battles.',
    stages: {
      0: 'A shrine half-buried in leaves.',
      1: 'Candles burn at the cleared altar.',
      2: 'Healers tend a calm, warm hall.',
      3: 'Light pours from the shrine at dusk.',
    },
    costWeight: 1.25,
  },
  {
    key: 'crystal_springs',
    realm: 'everbloom',
    name: 'Crystal Springs',
    lore: 'Springs fed by the Heart Crystal itself.',
    stages: {
      0: 'A muddy, silent pool.',
      1: 'Clear water bubbles up again.',
      2: 'Crystals grow along the banks.',
      3: 'The springs shimmer with the Heart Crystal\'s light.',
    },
    costWeight: 1.5,
  },
];

export function buildingByKey(key: BuildingKey): Building {
  return BUILDINGS.find((b) => b.key === key) as Building;
}

export function buildingsInRealm(realm: RealmKey): Building[] {
  return BUILDINGS.filter((b) => b.realm === realm);
}

export function isBuildingKey(value: string): value is BuildingKey {
  return BUILDINGS.some((b) => b.key === value);
}
