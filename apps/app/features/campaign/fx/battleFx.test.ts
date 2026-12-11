import { applyAction, createBattle, heroStats, suggestedAction, type BattleState } from 'core';

import { diffBattle, NO_FX } from './battleFx';

const start = () => createBattle({ heroClass: 'knight', hero: heroStats(3, { ember_forge: 1 }), companion: null, seed: 5 });

describe('diffBattle', () => {
  test('no previous state, the same state, or a fresh retry produce no effects', () => {
    const b = start();
    expect(diffBattle(null, b)).toEqual(NO_FX);
    expect(diffBattle(b, b)).toEqual(NO_FX);
    const later = applyAction(b, 'attack');
    expect(diffBattle(later, start())).toEqual(NO_FX);
  });

  test('reports exactly the HP each side lost, straight from the battle states', () => {
    const before = start();
    const after = applyAction(before, 'attack');
    const fx = diffBattle(before, after);
    expect(fx.bossDamage).toBe(before.bossHp - after.bossHp);
    expect(fx.heroDamage).toBe(Math.max(0, before.heroHp - after.heroHp));
    expect(fx.heroHeal).toBe(Math.max(0, after.heroHp - before.heroHp));
  });

  test('flags shield changes and the finishing turn', () => {
    const shieldUp: BattleState = { ...start(), shieldTurns: 0 };
    expect(diffBattle(shieldUp, { ...shieldUp, turn: shieldUp.turn + 1, shieldTurns: 2 }).shieldRaised).toBe(true);
    expect(diffBattle({ ...shieldUp, shieldTurns: 2 }, { ...shieldUp, turn: shieldUp.turn + 1, shieldTurns: 0 }).shieldBroke).toBe(true);

    let sim = start();
    let last = sim;
    while (sim.outcome === 'ongoing') {
      last = sim;
      sim = applyAction(sim, suggestedAction(sim));
    }
    expect(diffBattle(last, sim).finished).toBe(sim.outcome);
  });
});
