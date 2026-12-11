// Chapters, costs, hero, companions and quests (FR-10.3/10.4/10.6/10.7, AC-27).
import type { WeekSchedule } from '../planning/weekSchedule';
import { bossVictoryAwards, chapterOneProgress, fullWeeksOnPlan, sessionsRequired } from './chapters';
import { unlockedCompanions } from './companions';
import { HERO_CLASSES, heroStats, levelForXp, levelProgress, xpForLevel } from './hero';
import { balancesFromLedger, emptyBalances, type LedgerEntry } from './ledger';
import { dailyQuest, restDaysOf, weeklyQuest } from './quests';
import { BUILDINGS, MAX_STAGE, type BuildingStage } from './realms';
import { awardsForSession } from './resourceRules';
import { canAfford, shortfall, upgradeCost } from './upgradeCosts';

function sessionAwards(count: number, daysPerWeek: number): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    const week = Math.floor(i / daysPerWeek);
    const weekStart = `2026-1${week}-0${week + 1}`;
    const result = awardsForSession({
      workoutSessionId: `ws-${i}`,
      awardDate: `${weekStart}#${i}`,
      weekStart,
      plannedSessionId: `ps-${i % daysPerWeek}`,
      exercises: [
        { exerciseId: 'bench', targetSets: 3, loggedSets: 3, primaryMuscleKeys: ['chest'], secondaryMuscleKeys: ['triceps'] },
        { exerciseId: 'squat', targetSets: 3, loggedSets: 3, primaryMuscleKeys: ['quadriceps'], secondaryMuscleKeys: [] },
      ],
      schedule: null,
      newPrIds: [],
      ledger: entries,
    });
    entries.push(...result.awards);
  }
  return entries;
}

describe('upgrade costs (FR-10.3)', () => {
  test('every stage costs more than the last', () => {
    for (const b of BUILDINGS) {
      for (let stage = 2; stage <= MAX_STAGE; stage += 1) {
        const prev = upgradeCost(b.key, (stage - 1) as BuildingStage, 4);
        const cur = upgradeCost(b.key, stage as BuildingStage, 4);
        expect(cur.energy ?? 0).toBeGreaterThan(prev.energy ?? 0);
      }
    }
  });

  test('training costs scale with training days; relics do not scale', () => {
    expect(upgradeCost('ember_forge', 1, 4)).toEqual({ energy: 40, stone_emberforge: 12 });
    expect(upgradeCost('ember_forge', 1, 2)).toEqual({ energy: 20, stone_emberforge: 6 });
    expect(upgradeCost('ember_forge', 3, 2).relic).toBe(1);
    expect(upgradeCost('ember_forge', 0, 4)).toEqual({});
  });

  test('canAfford and shortfall', () => {
    const balances = { ...emptyBalances(), energy: 25, stone_emberforge: 10 };
    expect(canAfford(balances, { energy: 20, stone_emberforge: 6 })).toBe(true);
    expect(shortfall(balances, { energy: 40, stone_emberforge: 12 })).toEqual({ energy: 15, stone_emberforge: 2 });
  });
});

describe('chapter 1 (FR-10.4/AC-27)', () => {
  test('the session goal is three quarters of a 4-week block of the user’s plan', () => {
    expect(sessionsRequired(2)).toBe(6);
    expect(sessionsRequired(4)).toBe(12);
    expect(sessionsRequired(6)).toBe(18);
  });

  test.each([2, 3, 4, 6])('a %i-day plan meets the goal and affords the forge within one block', (days) => {
    const ledger = sessionAwards(sessionsRequired(days), days);
    const balances = balancesFromLedger(ledger);
    expect(canAfford(balances, upgradeCost('ember_forge', 1, days))).toBe(true);
    const progress = chapterOneProgress({
      ledger,
      stages: { ember_forge: 1 },
      trainingDaysPerWeek: days,
      acceptedProgressionCount: 0,
      bossDefeated: false,
    });
    expect(progress.sessionsDone).toBe(sessionsRequired(days));
    expect(progress.personalCheck).toBe(true); // full weeks on plan, no PR needed (SR-7)
    expect(progress.bossUnlocked).toBe(true);
  });

  test('the boss stays locked without the forge or the personal check', () => {
    const ledger = sessionAwards(12, 4).filter((e) => e.weekStart !== '2026-11-02');
    const base = { ledger, trainingDaysPerWeek: 4, acceptedProgressionCount: 0, bossDefeated: false };
    expect(chapterOneProgress({ ...base, stages: {} }).bossUnlocked).toBe(false);
    expect(fullWeeksOnPlan(ledger, 4)).toBe(2);
    expect(chapterOneProgress({ ...base, ledger: sessionAwards(4, 4), stages: { ember_forge: 1 } }).bossUnlocked).toBe(false);
  });

  test('an accepted progression step passes the personal check', () => {
    const progress = chapterOneProgress({
      ledger: sessionAwards(3, 4),
      stages: {},
      trainingDaysPerWeek: 4,
      acceptedProgressionCount: 1,
      bossDefeated: false,
    });
    expect(progress.personalCheck).toBe(true);
  });

  test('a boss victory pays one Relic and some XP', () => {
    expect(bossVictoryAwards('stone_guardian', '2026-12-01').map((a) => [a.resource, a.amount])).toEqual([
      ['relic', 1],
      ['hero_xp', 50],
    ]);
  });
});

describe('hero (FR-10.6)', () => {
  test('XP curve', () => {
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 50, 150, 300]);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(149)).toBe(2);
    expect(levelForXp(150)).toBe(3);
    expect(levelProgress(175)).toEqual({ level: 3, intoLevel: 25, levelSpan: 150 });
  });

  test('stats grow with level and buildings, never with anything else', () => {
    const base = heroStats(1, {});
    expect(heroStats(2, {}).attack).toBeGreaterThan(base.attack);
    expect(heroStats(1, { ember_forge: 1 }).attack).toBe(base.attack + 1);
    expect(heroStats(1, { stronghold: 2 }).defense).toBe(base.defense + 2);
  });

  test('every class has one attack, one defence and one special', () => {
    for (const c of HERO_CLASSES) expect(c.abilities.map((a) => a.role)).toEqual(['attack', 'defend', 'special']);
  });
});

describe('companions (FR-10.7)', () => {
  test('fixed building milestones unlock companions', () => {
    expect(unlockedCompanions({})).toEqual([]);
    expect(unlockedCompanions({ ember_forge: 1 })).toEqual(['emberling']);
    expect(unlockedCompanions({ armory: 1 })).toEqual([]);
    expect(unlockedCompanions({ beacon: 1, spirit_garden: 1 })).toEqual(['skywhisp', 'mossling']);
  });
});

describe('quests (FR-10.4)', () => {
  const session = (id: string) => ({ id, dayOrder: 1, name: `Day ${id}`, exerciseIds: [] });
  const entry = (id: string, date: string, status: 'done' | 'today' | 'upcoming' | 'skipped' | 'missed') => ({
    session: session(id),
    status,
    date,
    movedFrom: null,
    mergedInto: null,
    mergedFrom: [],
  });
  const schedule: WeekSchedule = {
    weekStart: '2026-11-09',
    days: [
      { date: '2026-11-09', weekday: 1, entries: [entry('a', '2026-11-09', 'done')] },
      { date: '2026-11-10', weekday: 2, entries: [] },
      { date: '2026-11-11', weekday: 3, entries: [entry('b', '2026-11-11', 'skipped')] },
      { date: '2026-11-12', weekday: 4, entries: [entry('c', '2026-11-12', 'today')] },
      { date: '2026-11-13', weekday: 5, entries: [] },
      { date: '2026-11-14', weekday: 6, entries: [] },
      { date: '2026-11-15', weekday: 7, entries: [] },
    ],
    missed: [],
    next: null,
  };

  test('a workout day is named after its realm', () => {
    const quest = dailyQuest({ schedule, today: '2026-11-12', realmsFor: () => ['titanhold'] });
    expect(quest).toMatchObject({ kind: 'workout', title: 'Reinforce Titanhold', plannedSessionId: 'c', done: false });
    expect(dailyQuest({ schedule, today: '2026-11-12', realmsFor: () => ['emberforge', 'skyreach'] }).title).toBe("Guardian's Training");
  });

  test('a rest day is the Spirit Garden; no plan asks to pick training days', () => {
    expect(dailyQuest({ schedule, today: '2026-11-10', realmsFor: () => [] }).kind).toBe('rest');
    expect(dailyQuest({ schedule: null, today: '2026-11-10', realmsFor: () => [] }).kind).toBe('no_plan');
  });

  test('weekly quest counts skipped sessions as on plan', () => {
    expect(weeklyQuest(schedule)).toMatchObject({ done: 2, total: 3, complete: false });
    expect(restDaysOf(schedule)).toEqual(['2026-11-10', '2026-11-13', '2026-11-14', '2026-11-15']);
  });
});
