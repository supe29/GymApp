import type { LedgerEntry } from './ledger';
import {
  awardsForFoodDays,
  awardsForRestDays,
  awardsForSession,
  ENERGY_PER_SESSION,
  isFoodDayOnTarget,
  mainRealms,
  MAX_PR_RELICS_PER_DAY,
  MAX_STONES_PER_REALM_PER_SESSION,
  prescriptionCompletion,
  realmWeightedSets,
  type SessionAwardInput,
  type SessionExerciseInput,
} from './resourceRules';

const bench: SessionExerciseInput = {
  exerciseId: 'bench',
  targetSets: 3,
  loggedSets: 3,
  primaryMuscleKeys: ['chest'],
  secondaryMuscleKeys: ['triceps', 'shoulders'],
};
const row: SessionExerciseInput = {
  exerciseId: 'row',
  targetSets: 3,
  loggedSets: 3,
  primaryMuscleKeys: ['middle_back'],
  secondaryMuscleKeys: ['biceps'],
};

function input(overrides: Partial<SessionAwardInput> = {}): SessionAwardInput {
  return {
    workoutSessionId: 'ws-1',
    awardDate: '2026-11-10',
    weekStart: '2026-11-09',
    plannedSessionId: 'ps-1',
    exercises: [bench, row],
    schedule: { isRestDay: false, scheduledForToday: true, wasMissed: false },
    newPrIds: [],
    ledger: [],
    ...overrides,
  };
}

function sessionAward(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    kind: 'award',
    resource: 'energy',
    amount: 30,
    sourceType: 'session',
    sourceRef: 'ws-0',
    awardDate: '2026-11-09',
    plannedSessionId: 'ps-0',
    weekStart: '2026-11-09',
    ...overrides,
  };
}

describe('prescriptionCompletion', () => {
  test('counts at most the prescribed sets per exercise (extra sets add nothing)', () => {
    expect(prescriptionCompletion([{ ...bench, loggedSets: 10 }, row])).toBe(1);
    expect(prescriptionCompletion([{ ...bench, loggedSets: 0 }, row])).toBe(0.5);
  });

  test('ignores exercises added during the session', () => {
    expect(prescriptionCompletion([bench, { ...row, targetSets: null, loggedSets: 5 }])).toBe(1);
  });
});

describe('realmWeightedSets (FR-10.9)', () => {
  test('maps muscles to realms with the FR-8.5 weighting', () => {
    expect(realmWeightedSets([bench, row])).toEqual({ emberforge: 6, skyreach: 4.5, titanhold: 0 });
  });

  test('credits abdominals to the realm with the most work', () => {
    const plank = { exerciseId: 'plank', targetSets: 2, loggedSets: 2, primaryMuscleKeys: ['abdominals'], secondaryMuscleKeys: [] };
    expect(realmWeightedSets([bench, plank]).emberforge).toBe(8);
  });

  test('mainRealms lists realms with at least a quarter of the work', () => {
    expect(mainRealms([bench, row])).toEqual(['emberforge', 'skyreach']);
    expect(mainRealms([bench])).toEqual(['emberforge']);
  });
});

describe('awardsForSession (FR-10.1/FR-10.2/SR-7/AC-23)', () => {
  test('a fully completed planned session earns Energy, XP and realm stones', () => {
    const result = awardsForSession(input());
    expect(result.reason).toBe('planned');
    const byResource = Object.fromEntries(result.awards.map((a) => [a.resource, a.amount]));
    expect(byResource).toEqual({ energy: ENERGY_PER_SESSION, hero_xp: 20, stone_emberforge: 6, stone_skyreach: 5 });
    expect(result.awards.every((a) => a.sourceRef === 'ws-1' && a.plannedSessionId === 'ps-1')).toBe(true);
  });

  test('a partly completed session earns proportionally', () => {
    const result = awardsForSession(input({ exercises: [bench, { ...row, loggedSets: 0 }] }));
    expect(result.awards.find((a) => a.resource === 'energy')?.amount).toBe(15);
    expect(result.awards.some((a) => a.resource === 'stone_skyreach')).toBe(false);
  });

  test('extra sets beyond the prescription earn nothing more', () => {
    const normal = awardsForSession(input());
    const extra = awardsForSession(input({ exercises: [{ ...bench, loggedSets: 12 }, { ...row, loggedSets: 9 }] }));
    expect(extra.awards).toEqual(normal.awards);
  });

  test('stones are capped per realm', () => {
    const huge = { ...bench, targetSets: 40, loggedSets: 40 };
    const result = awardsForSession(input({ exercises: [huge] }));
    expect(result.awards.find((a) => a.resource === 'stone_emberforge')?.amount).toBe(MAX_STONES_PER_REALM_PER_SESSION);
  });

  test('a second session the same day earns nothing', () => {
    const result = awardsForSession(
      input({ plannedSessionId: 'ps-2', ledger: [sessionAward({ awardDate: '2026-11-10' })] }),
    );
    expect(result.reason).toBe('already_awarded_today');
    expect(result.awards).toEqual([]);
  });

  test('repeating the same planned session in a week earns nothing', () => {
    const result = awardsForSession(
      input({ awardDate: '2026-11-12', ledger: [sessionAward({ plannedSessionId: 'ps-1', awardDate: '2026-11-10' })] }),
    );
    expect(result.reason).toBe('already_awarded_this_week');
  });

  test('a reversed award no longer blocks the session (it was deleted and redone)', () => {
    const award = sessionAward({ plannedSessionId: 'ps-1', awardDate: '2026-11-10' });
    const reversal: LedgerEntry = { ...award, kind: 'reversal', amount: -30 };
    expect(awardsForSession(input({ ledger: [award, reversal] })).reason).toBe('planned');
  });

  test('doing an upcoming session early on a rest day earns nothing', () => {
    const result = awardsForSession(input({ schedule: { isRestDay: true, scheduledForToday: false, wasMissed: false } }));
    expect(result.reason).toBe('rest_day');
  });

  test('catching up a missed session (FR-2.6) still counts, even on a rest day', () => {
    const result = awardsForSession(input({ schedule: { isRestDay: true, scheduledForToday: false, wasMissed: true } }));
    expect(result.reason).toBe('planned');
  });

  test('freeform sessions earn only PR relics, capped per day', () => {
    const result = awardsForSession(input({ plannedSessionId: null, newPrIds: ['pr-1', 'pr-2', 'pr-3'] }));
    expect(result.reason).toBe('freeform');
    expect(result.awards).toHaveLength(MAX_PR_RELICS_PER_DAY);
    expect(result.awards.every((a) => a.resource === 'relic' && a.sourceType === 'pr')).toBe(true);
  });

  test('a session with nothing logged earns nothing', () => {
    const result = awardsForSession(input({ exercises: [{ ...bench, loggedSets: 0 }] }));
    expect(result.reason).toBe('nothing_logged');
    expect(result.awards).toEqual([]);
  });
});

describe('awardsForRestDays', () => {
  test('rewards past rest days with nothing logged; never today', () => {
    const awards = awardsForRestDays({
      restDays: ['2026-11-10', '2026-11-11', '2026-11-12'],
      trainedDates: new Set(['2026-11-11']),
      today: '2026-11-12',
    });
    expect(awards.map((a) => `${a.sourceRef}:${a.resource}`)).toEqual(['2026-11-10:focus', '2026-11-10:hero_xp']);
  });
});

describe('food days (SR-7)', () => {
  test('on target within 10%, never below the SR-1 floor', () => {
    expect(isFoodDayOnTarget(2000, 2000, 1500)).toBe(true);
    expect(isFoodDayOnTarget(2250, 2000, 1500)).toBe(false);
    expect(isFoodDayOnTarget(1480, 1500, 1500)).toBe(false);
    expect(isFoodDayOnTarget(0, 2000, 1500)).toBe(false);
  });

  test('only finished days earn Focus', () => {
    const awards = awardsForFoodDays({
      days: [
        { date: '2026-11-10', calories: 2000 },
        { date: '2026-11-11', calories: 1200 },
        { date: '2026-11-12', calories: 2000 },
      ],
      targetCalories: 2000,
      calorieFloor: 1500,
      today: '2026-11-12',
    });
    expect(awards.map((a) => a.sourceRef)).toEqual(['2026-11-10']);
  });
});
