// FR-10.6: the hero. Classes are play styles with equal power — every
// class has one attack, one defence and one special with the same budget.

import { buildingsInRealm, type RealmKey } from './realms';
import { stageOf, type BuildingStages } from './ledger';

export type HeroClass = 'knight' | 'mage' | 'ranger';

export type AbilityKey =
  | 'power_strike'
  | 'guard'
  | 'rally'
  | 'arcane_bolt'
  | 'barrier'
  | 'elemental_burst'
  | 'swift_shot'
  | 'evade'
  | 'mark_target';

export type AbilityRole = 'attack' | 'defend' | 'special';

export interface Ability {
  key: AbilityKey;
  name: string;
  role: AbilityRole;
  description: string;
}

export interface HeroClassInfo {
  key: HeroClass;
  name: string;
  fantasy: string;
  abilities: readonly [Ability, Ability, Ability];
}

export const HERO_CLASSES: readonly HeroClassInfo[] = [
  {
    key: 'knight',
    name: 'Knight',
    fantasy: 'A durable protector in plate armour.',
    abilities: [
      { key: 'power_strike', name: 'Power Strike', role: 'attack', description: 'A heavy sword blow.' },
      { key: 'guard', name: 'Guard', role: 'defend', description: 'Raise your shield to blunt the next hit.' },
      { key: 'rally', name: 'Rally', role: 'special', description: 'Break the enemy shield and recover some health.' },
    ],
  },
  {
    key: 'mage',
    name: 'Mage',
    fantasy: 'A caster who weaves crystal and flame.',
    abilities: [
      { key: 'arcane_bolt', name: 'Arcane Bolt', role: 'attack', description: 'A quick bolt of arcane force.' },
      { key: 'barrier', name: 'Barrier', role: 'defend', description: 'A shimmering ward against the next hit.' },
      { key: 'elemental_burst', name: 'Elemental Burst', role: 'special', description: 'Shatter the enemy shield with a burst of power.' },
    ],
  },
  {
    key: 'ranger',
    name: 'Ranger',
    fantasy: 'A precise archer who fights beside companions.',
    abilities: [
      { key: 'swift_shot', name: 'Swift Shot', role: 'attack', description: 'A fast, accurate arrow.' },
      { key: 'evade', name: 'Evade', role: 'defend', description: 'Dodge aside to soften the next hit.' },
      { key: 'mark_target', name: 'Mark Target', role: 'special', description: 'Break the enemy shield and mark a weak point.' },
    ],
  },
];

export function heroClassInfo(key: HeroClass): HeroClassInfo {
  return HERO_CLASSES.find((c) => c.key === key) as HeroClassInfo;
}

export function isHeroClass(value: string): value is HeroClass {
  return HERO_CLASSES.some((c) => c.key === value);
}

/** Cumulative Hero XP needed to reach `level` (level 1 needs 0; then 50, 150, 300, 500, …). */
export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 25 * (n - 1) * n;
}

export const MAX_HERO_LEVEL = 20;

export function levelForXp(xp: number): number {
  let level = 1;
  while (level < MAX_HERO_LEVEL && xp >= xpForLevel(level + 1)) level += 1;
  return level;
}

export interface LevelProgress {
  level: number;
  /** XP earned inside the current level. */
  intoLevel: number;
  /** XP the current level spans (0 at max level). */
  levelSpan: number;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelForXp(Math.max(0, xp));
  const base = xpForLevel(level);
  const span = level >= MAX_HERO_LEVEL ? 0 : xpForLevel(level + 1) - base;
  return { level, intoLevel: Math.max(0, xp) - base, levelSpan: span };
}

export interface HeroStats {
  maxHp: number;
  attack: number;
  defense: number;
}

function realmStages(stages: BuildingStages, realm: RealmKey): number {
  return buildingsInRealm(realm).reduce((sum, b) => sum + stageOf(stages, b.key), 0);
}

/**
 * FR-10.8: battle strength comes only from hero level and restored
 * buildings — never from a workout done on the spot. Emberforge sharpens
 * attack, Titanhold hardens defence, Skyreach and Everbloom add health.
 */
export function heroStats(level: number, stages: BuildingStages): HeroStats {
  const ember = realmStages(stages, 'emberforge');
  const titan = realmStages(stages, 'titanhold');
  const sky = realmStages(stages, 'skyreach');
  const bloom = realmStages(stages, 'everbloom');
  return {
    maxHp: 90 + 12 * level + 4 * (sky + bloom),
    attack: 12 + 2 * level + ember,
    defense: 2 + Math.floor(level / 2) + titan,
  };
}
