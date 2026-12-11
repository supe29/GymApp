import type { BattleState } from 'core';

export interface BattleFx {
  /** HP the boss lost this turn (0 if none). */
  bossDamage: number;
  /** HP the hero lost this turn (0 if none). */
  heroDamage: number;
  /** HP the hero regained this turn (0 if none). */
  heroHeal: number;
  shieldBroke: boolean;
  shieldRaised: boolean;
  /** The outcome changed this turn to won or lost. */
  finished: 'won' | 'lost' | null;
}

export const NO_FX: BattleFx = { bossDamage: 0, heroDamage: 0, heroHeal: 0, shieldBroke: false, shieldRaised: false, finished: null };

/**
 * What changed between two battle states, so every hit, flash and number on
 * screen is derived from the deterministic battle (packages/core) rather than
 * computed separately. A fresh battle (retry) yields no effects.
 */
export function diffBattle(prev: BattleState | null, next: BattleState): BattleFx {
  if (!prev || next.turn < prev.turn || prev === next) return NO_FX;
  const heroDelta = next.heroHp - prev.heroHp;
  return {
    bossDamage: Math.max(0, prev.bossHp - next.bossHp),
    heroDamage: Math.max(0, -heroDelta),
    heroHeal: Math.max(0, heroDelta),
    shieldBroke: prev.shieldTurns > 0 && next.shieldTurns === 0,
    shieldRaised: prev.shieldTurns === 0 && next.shieldTurns > 0,
    finished: prev.outcome === 'ongoing' && next.outcome !== 'ongoing' ? next.outcome : null,
  };
}
