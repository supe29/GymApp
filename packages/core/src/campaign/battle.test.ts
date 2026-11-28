import { applyAction, canUse, createBattle, suggestedAction, STONE_GUARDIAN, type BattleState } from './battle';
import type { CompanionKey } from './companions';
import { heroStats, type HeroClass } from './hero';

function play(state: BattleState, pick: (s: BattleState) => Parameters<typeof applyAction>[1]): BattleState {
  let s = state;
  while (s.outcome === 'ongoing') s = applyAction(s, pick(s));
  return s;
}

function battle(heroClass: HeroClass, level: number, companion: CompanionKey | null, seed: number) {
  return createBattle({ heroClass, hero: heroStats(level, { ember_forge: 1 }), companion, seed });
}

describe('Stone Guardian battle (FR-10.8/AC-26)', () => {
  test('is deterministic for a seed', () => {
    const a = play(battle('mage', 3, 'emberling', 42), suggestedAction);
    const b = play(battle('mage', 3, 'emberling', 42), suggestedAction);
    expect(a).toEqual(b);
  });

  test.each(['knight', 'mage', 'ranger'] as const)(
    'a %s who just unlocked the boss wins with sensible play in about 6–12 turns',
    (heroClass) => {
      for (let seed = 1; seed <= 30; seed += 1) {
        const end = play(battle(heroClass, 3, 'emberling', seed), suggestedAction);
        expect(end.outcome).toBe('won');
        expect(end.turn).toBeGreaterThanOrEqual(6);
        expect(end.turn).toBeLessThanOrEqual(12);
      }
    },
  );

  test('only attacking loses — the fight needs tactics, not stats', () => {
    expect(play(battle('knight', 3, 'emberling', 7), () => 'attack').outcome).toBe('lost');
  });

  test('a shield is broken by a special, exposing a weak point', () => {
    let s = battle('mage', 3, null, 1);
    s = applyAction(s, 'attack'); // boss strikes
    s = applyAction(s, 'attack'); // boss raises its shield
    expect(s.shieldTurns).toBeGreaterThan(0);
    const shielded = applyAction(s, 'attack');
    const broken = applyAction(s, 'special');
    expect(s.bossHp - shielded.bossHp).toBeLessThan(10);
    expect(broken.log.some((l) => l.includes('shatters'))).toBe(true);
  });

  test('cooldowns and missing companions block actions', () => {
    const s = applyAction(battle('ranger', 3, null, 1), 'special');
    expect(canUse(s, 'special')).toBe(false);
    expect(canUse(s, 'companion')).toBe(false);
    expect(applyAction(s, 'special')).toBe(s);
  });

  test('a finished battle ignores further actions', () => {
    const end = play(battle('knight', 1, null, 3), () => 'attack');
    expect(end.outcome).toBe('lost');
    expect(applyAction(end, 'attack')).toBe(end);
    expect(end.bossHp).toBeLessThanOrEqual(STONE_GUARDIAN.maxHp);
  });
});
