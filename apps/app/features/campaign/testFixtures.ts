import {
  balancesFromLedger,
  buildingStagesFromLedger,
  chapterOneProgress,
  levelProgress,
  lifetimeEarned,
  unlockedCompanions,
  type LedgerEntry,
} from 'core';

import type { CampaignView } from './campaignData';

/** A ready Campaign view built from a ledger, for screen tests. */
export function makeView(ledger: LedgerEntry[] = [], overrides: Partial<CampaignView> = {}): CampaignView {
  const stages = buildingStagesFromLedger(ledger);
  return {
    state: {
      enabled: true,
      heroName: 'Aria',
      heroClass: 'knight',
      companion: null,
      startedAt: '2026-11-01T00:00:00Z',
      bossDefeatedAt: null,
    },
    ledger,
    balances: balancesFromLedger(ledger),
    stages,
    hero: levelProgress(lifetimeEarned(ledger, 'hero_xp')),
    trainingDaysPerWeek: 4,
    unitPreference: 'metric',
    daily: {
      kind: 'workout',
      title: 'Rekindle the Ember Forge',
      description: "Complete today's planned session, Push. Nothing extra is needed.",
      realms: ['emberforge'],
      done: false,
      plannedSessionId: 'ps-1',
      sessionName: 'Push',
    },
    weekly: { title: 'Follow the week’s plan', done: 1, total: 4, complete: false },
    chapter: chapterOneProgress({ ledger, stages, trainingDaysPerWeek: 4, acceptedProgressionCount: 0, bossDefeated: false }),
    companions: unlockedCompanions(stages),
    records: [],
    quiet: false,
    justCollected: [],
    today: '2026-11-14',
    ...overrides,
  };
}

export function award(resource: LedgerEntry['resource'], amount: number, sourceRef = 'ws-1'): LedgerEntry {
  return { kind: 'award', resource, amount, sourceType: 'session', sourceRef, awardDate: '2026-11-10', plannedSessionId: 'ps-1', weekStart: '2026-11-09' };
}
