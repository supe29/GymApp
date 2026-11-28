import {
  activeAwards,
  balancesFromLedger,
  buildingStagesFromLedger,
  lifetimeEarned,
  reversalsForMissingSources,
  withoutDuplicateAwards,
  type LedgerEntry,
  type NewAward,
} from './ledger';

const award = (overrides: Partial<LedgerEntry>): LedgerEntry => ({
  kind: 'award',
  resource: 'energy',
  amount: 30,
  sourceType: 'session',
  sourceRef: 'ws-1',
  awardDate: '2026-11-10',
  ...overrides,
});

const spend = (overrides: Partial<LedgerEntry>): LedgerEntry => ({
  kind: 'spend',
  resource: 'energy',
  amount: -40,
  sourceType: 'building',
  sourceRef: 'ember_forge',
  awardDate: '2026-11-11',
  buildingKey: 'ember_forge',
  targetStage: 1,
  ...overrides,
});

describe('ledger (DR-7/AC-24)', () => {
  const ledger: LedgerEntry[] = [
    award({}),
    award({ resource: 'stone_emberforge', amount: 6 }),
    award({ sourceRef: 'ws-2', awardDate: '2026-11-12' }),
    spend({}),
    spend({ resource: 'stone_emberforge', amount: -6 }),
  ];

  test('balances are the sum of all entries', () => {
    const balances = balancesFromLedger(ledger);
    expect(balances.energy).toBe(20);
    expect(balances.stone_emberforge).toBe(0);
    expect(balances.focus).toBe(0);
  });

  test('building stages are the highest stage bought', () => {
    expect(buildingStagesFromLedger(ledger)).toEqual({ ember_forge: 1 });
    expect(buildingStagesFromLedger([...ledger, spend({ targetStage: 2 }), spend({ targetStage: 1 })])).toEqual({ ember_forge: 2 });
  });

  test('a deleted session is reversed; its stage stays', () => {
    const reversals = reversalsForMissingSources({ ledger, existingSessionIds: new Set(['ws-1']), existingPrIds: new Set() });
    expect(reversals).toEqual([{ ...award({ sourceRef: 'ws-2', awardDate: '2026-11-12' }), kind: 'reversal', amount: -30 }]);

    const after = [...ledger, ...reversals];
    expect(balancesFromLedger(after).energy).toBe(-10);
    expect(buildingStagesFromLedger(after)).toEqual({ ember_forge: 1 });
    // Reconciling again changes nothing.
    expect(reversalsForMissingSources({ ledger: after, existingSessionIds: new Set(['ws-1']), existingPrIds: new Set() })).toEqual([]);
  });

  test('deleted PRs are reversed too', () => {
    const pr = award({ resource: 'relic', amount: 1, sourceType: 'pr', sourceRef: 'pr-1' });
    expect(reversalsForMissingSources({ ledger: [pr], existingSessionIds: new Set(), existingPrIds: new Set() })).toHaveLength(1);
  });

  test('activeAwards drops reversed awards; lifetimeEarned ignores spends', () => {
    const reversed = [...ledger, { ...ledger[0], kind: 'reversal' as const, amount: -30 }];
    expect(activeAwards(reversed).map((e) => `${e.sourceRef}:${e.resource}`)).toEqual(['ws-1:stone_emberforge', 'ws-2:energy']);
    expect(lifetimeEarned(reversed, 'energy')).toBe(30);
  });

  test('withoutDuplicateAwards never pays the same source twice', () => {
    const again: NewAward[] = [
      { kind: 'award', resource: 'energy', amount: 30, sourceType: 'session', sourceRef: 'ws-1', awardDate: '2026-11-10' },
      { kind: 'award', resource: 'energy', amount: 30, sourceType: 'session', sourceRef: 'ws-3', awardDate: '2026-11-13' },
      { kind: 'award', resource: 'energy', amount: 30, sourceType: 'session', sourceRef: 'ws-3', awardDate: '2026-11-13' },
    ];
    expect(withoutDuplicateAwards(again, ledger).map((a) => a.sourceRef)).toEqual(['ws-3']);
  });
});
