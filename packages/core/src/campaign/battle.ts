// FR-10.8/AC-26: the Stone Guardian boss battle. A pure, seeded,
// turn-based engine — the same seed and actions always give the same
// fight, so the UI just renders state and tests can replay battles.
//
// Each turn the boss shows its next move (strike, raise its stone shield,
// or a heavy slam), the hero acts, then the boss acts. While the shield is
// up normal attacks barely scratch it; a special breaks it and exposes a
// weak point. Defending blunts the slam. Losing costs nothing.

import { companionByKey, type CompanionKey } from './companions';
import { heroClassInfo, type AbilityKey, type HeroClass, type HeroStats } from './hero';

export type BattleAction = 'attack' | 'defend' | 'special' | 'companion';
export type BossIntent = 'strike' | 'shield' | 'slam';
export type BattleOutcome = 'ongoing' | 'won' | 'lost';

export interface BossInfo {
  key: string;
  name: string;
  maxHp: number;
  attack: number;
}

export const STONE_GUARDIAN: BossInfo = { key: 'stone_guardian', name: 'Stone Guardian', maxHp: 160, attack: 15 };

/** The boss's repeating move pattern. */
export const BOSS_PATTERN: readonly BossIntent[] = ['strike', 'shield', 'strike', 'slam'];

export const SPECIAL_COOLDOWN = 3;
export const COMPANION_COOLDOWN = 4;
const SHIELD_TURNS = 2;
const SHIELDED_DAMAGE = 0.25;
const WEAK_POINT_MULTIPLIER = 1.5;
const SLAM_MULTIPLIER = 2.2;
const DEFEND_BLOCK = 0.6;
const MAX_TURNS = 40;

export interface BattleState {
  heroClass: HeroClass;
  companion: CompanionKey | null;
  hero: HeroStats;
  boss: BossInfo;
  heroHp: number;
  bossHp: number;
  turn: number;
  bossIntent: BossIntent;
  /** Hero turns the stone shield stays up for. */
  shieldTurns: number;
  weakPoint: boolean;
  /** Share of the next boss hit that is blocked (0–1). */
  guard: number;
  /** Damage multiplier on the hero's next `buffTurns` attacks. */
  buffMultiplier: number;
  buffTurns: number;
  specialCooldown: number;
  companionCooldown: number;
  rng: number;
  outcome: BattleOutcome;
  log: string[];
}

export function createBattle(args: {
  heroClass: HeroClass;
  hero: HeroStats;
  companion: CompanionKey | null;
  seed: number;
  boss?: BossInfo;
}): BattleState {
  const boss = args.boss ?? STONE_GUARDIAN;
  return {
    heroClass: args.heroClass,
    companion: args.companion,
    hero: args.hero,
    boss,
    heroHp: args.hero.maxHp,
    bossHp: boss.maxHp,
    turn: 1,
    bossIntent: BOSS_PATTERN[0],
    shieldTurns: 0,
    weakPoint: false,
    guard: 0,
    buffMultiplier: 1,
    buffTurns: 0,
    specialCooldown: 0,
    companionCooldown: 0,
    rng: args.seed >>> 0 || 1,
    outcome: 'ongoing',
    log: [`The ${boss.name} awakens.`],
  };
}

/** mulberry32: returns [value in 0..1, next state]. */
function nextRandom(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

export function canUse(state: BattleState, action: BattleAction): boolean {
  if (state.outcome !== 'ongoing') return false;
  if (action === 'special') return state.specialCooldown === 0;
  if (action === 'companion') return state.companion !== null && state.companionCooldown === 0;
  return true;
}

export function abilityFor(heroClass: HeroClass, action: Exclude<BattleAction, 'companion'>): AbilityKey {
  const role = action === 'attack' ? 'attack' : action === 'defend' ? 'defend' : 'special';
  return heroClassInfo(heroClass).abilities.find((a) => a.role === role)!.key;
}

function abilityName(heroClass: HeroClass, action: Exclude<BattleAction, 'companion'>): string {
  const key = abilityFor(heroClass, action);
  return heroClassInfo(heroClass).abilities.find((a) => a.key === key)!.name;
}

/** Applies one hero action and the boss's reply. Invalid actions return the state unchanged. */
export function applyAction(state: BattleState, action: BattleAction): BattleState {
  if (!canUse(state, action)) return state;
  const s: BattleState = { ...state, log: [...state.log] };
  let roll: number;
  [roll, s.rng] = nextRandom(s.rng);
  const variance = 0.9 + roll * 0.2;

  const hit = (multiplier: number, ignoresShield: boolean, consumesBuff = true): number => {
    let dmg = s.hero.attack * multiplier * variance;
    if (consumesBuff && s.buffTurns > 0) {
      dmg *= s.buffMultiplier;
      s.buffTurns -= 1;
    }
    if (s.weakPoint) {
      dmg *= WEAK_POINT_MULTIPLIER;
      s.weakPoint = false;
    } else if (s.shieldTurns > 0 && !ignoresShield) {
      dmg *= SHIELDED_DAMAGE;
    }
    const dealt = Math.max(1, Math.round(dmg));
    s.bossHp = Math.max(0, s.bossHp - dealt);
    return dealt;
  };
  const heal = (share: number) => {
    s.heroHp = Math.min(s.hero.maxHp, s.heroHp + Math.round(s.hero.maxHp * share));
  };
  const breakShield = () => {
    if (s.shieldTurns > 0) {
      s.shieldTurns = 0;
      s.weakPoint = true;
      s.log.push('The stone shield shatters — a weak point glows!');
    }
  };

  // --- Hero's turn ---
  if (action === 'attack') {
    const shielded = s.shieldTurns > 0 && !s.weakPoint;
    const dealt = hit(1, false);
    s.log.push(`${abilityName(s.heroClass, 'attack')} deals ${dealt}${shielded ? ' (the shield absorbs most of it)' : ''}.`);
  } else if (action === 'defend') {
    s.guard = DEFEND_BLOCK;
    heal(0.05);
    s.log.push(`${abilityName(s.heroClass, 'defend')}: you brace for the next blow.`);
  } else if (action === 'special') {
    s.specialCooldown = SPECIAL_COOLDOWN + 1;
    const name = abilityName(s.heroClass, 'special');
    if (s.heroClass === 'mage') {
      const dealt = hit(1.6, true);
      s.log.push(`${name} deals ${dealt}.`);
      breakShield();
    } else if (s.heroClass === 'knight') {
      const dealt = hit(1.3, true);
      heal(0.15);
      s.log.push(`${name} deals ${dealt} and steadies you.`);
      breakShield();
    } else {
      const dealt = hit(1.1, true);
      breakShield();
      s.buffMultiplier = 1.3;
      s.buffTurns = 2;
      s.log.push(`${name} deals ${dealt} and marks the target.`);
    }
  } else {
    s.companionCooldown = COMPANION_COOLDOWN + 1;
    const companion = companionByKey(s.companion as CompanionKey);
    if (companion.key === 'emberling') {
      const dealt = hit(1.3, true, false);
      s.log.push(`${companion.name} uses ${companion.abilityName} for ${dealt}.`);
    } else if (companion.key === 'skywhisp') {
      s.buffMultiplier = 1.5;
      s.buffTurns = 2;
      s.log.push(`${companion.name} calls a ${companion.abilityName}.`);
    } else {
      s.guard = 1;
      heal(0.1);
      s.log.push(`${companion.name} raises a ${companion.abilityName}.`);
    }
  }

  if (s.specialCooldown > 0) s.specialCooldown -= 1;
  if (s.companionCooldown > 0) s.companionCooldown -= 1;

  if (s.bossHp <= 0) {
    s.outcome = 'won';
    s.log.push(`The ${s.boss.name} crumbles, and the corruption lifts.`);
    return s;
  }

  // --- Boss's turn ---
  if (s.shieldTurns > 0) s.shieldTurns -= 1;
  const intent = s.bossIntent;
  if (intent === 'shield') {
    s.shieldTurns = SHIELD_TURNS;
    s.log.push(`The ${s.boss.name} raises a stone shield.`);
  } else {
    const raw = s.boss.attack * (intent === 'slam' ? SLAM_MULTIPLIER : 1) * variance;
    const taken = Math.max(1, Math.round(raw * (1 - s.guard)) - s.hero.defense);
    s.heroHp = Math.max(0, s.heroHp - Math.max(0, taken));
    s.log.push(`The ${s.boss.name} ${intent === 'slam' ? 'slams the ground' : 'strikes'} for ${Math.max(0, taken)}.`);
  }
  s.guard = 0;

  if (s.heroHp <= 0) {
    s.outcome = 'lost';
    s.log.push('You fall back to the castle. Nothing is lost — try again whenever you like.');
    return s;
  }

  s.turn += 1;
  s.bossIntent = BOSS_PATTERN[(s.turn - 1) % BOSS_PATTERN.length];
  if (s.turn > MAX_TURNS) {
    s.outcome = 'lost';
    s.log.push('The Guardian retreats into the mountain. Try again whenever you like.');
  }
  return s;
}

/** A simple sensible play policy, used by tests and as the UI's "suggested move". */
export function suggestedAction(state: BattleState): BattleAction {
  if (state.bossIntent === 'slam') {
    return canUse(state, 'companion') && state.companion === 'mossling' ? 'companion' : 'defend';
  }
  if (state.shieldTurns > 0 && canUse(state, 'special')) return 'special';
  if (canUse(state, 'companion') && state.companion !== 'mossling') return 'companion';
  if (canUse(state, 'special') && state.shieldTurns === 0 && state.bossIntent !== 'shield') return 'special';
  return 'attack';
}
