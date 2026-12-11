import {
  areAntagonists,
  canSuperset,
  isRedundant,
  loadsLowerBack,
  muscleOverlap,
  orderSession,
  pairAntagonists,
  preferEfficientCandidates,
  formatRir,
  supersetLabels,
  targetRir,
} from './efficiencyRules';

function ex(
  id: string,
  primary: string[],
  secondary: string[] = [],
  mechanic: 'compound' | 'isolation' | null = 'compound',
) {
  return {
    id,
    primaryMuscleKeys: primary,
    secondaryMuscleKeys: secondary,
    mechanic,
    coreFinisher: false,
  };
}

// Muscle tags as in the free-exercise-db source dataset.
const bench = ex('bench', ['chest'], ['shoulders', 'triceps']);
const dbBench = ex('db-bench', ['chest'], ['shoulders', 'triceps']);
const chinUp = ex('chin-up', ['lats'], ['biceps', 'middle_back']);
const pulldown = ex('pulldown', ['lats'], ['biceps', 'middle_back']);
const dips = ex('dips', ['triceps'], ['chest', 'shoulders']);
const deadlift = ex(
  'deadlift',
  ['lower_back'],
  ['glutes', 'hamstrings', 'lats', 'middle_back', 'quadriceps', 'traps'],
);
const bentRow = ex('bent-row', ['middle_back'], ['biceps', 'lats', 'shoulders']);
const squat = ex('squat', ['quadriceps'], ['calves', 'glutes', 'hamstrings', 'lower_back']);
const legExt = ex('leg-ext', ['quadriceps'], [], 'isolation');
const legCurl = ex('leg-curl', ['hamstrings'], [], 'isolation');
const curl = ex('curl', ['biceps'], ['forearms'], 'isolation');
const pushdown = ex('pushdown', ['triceps'], [], 'isolation');
const lateral = ex('lateral', ['shoulders'], [], 'isolation');

describe('muscleOverlap', () => {
  test('0 for unrelated, 1 for identical recruitment', () => {
    expect(muscleOverlap(bench, chinUp)).toBe(0);
    expect(muscleOverlap(bench, dbBench)).toBe(1);
    expect(muscleOverlap(bench, dips)).toBeGreaterThan(0.5);
  });
});

describe('rule 6: redundant exercises', () => {
  test('same mechanic and primaries is redundant; a different pattern is not', () => {
    expect(isRedundant(dbBench, [bench])).toBe(true);
    expect(isRedundant(dips, [bench])).toBe(false);
    expect(isRedundant(ex('fly', ['chest'], ['shoulders'], 'isolation'), [bench])).toBe(false);
  });
});

describe('golden rule: lower-back load', () => {
  test('compounds touching the lower back load it; isolations never', () => {
    expect(loadsLowerBack(deadlift)).toBe(true);
    expect(loadsLowerBack(squat)).toBe(true);
    expect(loadsLowerBack(bench)).toBe(false);
    expect(loadsLowerBack(ex('hyper', ['lower_back'], [], 'isolation'))).toBe(false);
  });

  test('preferEfficientCandidates drops a second lower-back compound and redundant picks, but never empties the list', () => {
    expect(preferEfficientCandidates([deadlift, bentRow], [squat])).toEqual({
      candidates: [bentRow],
      usedLowerBackFallback: false,
    });
    expect(preferEfficientCandidates([dbBench, dips], [bench])).toEqual({
      candidates: [dips],
      usedLowerBackFallback: false,
    });
    expect(preferEfficientCandidates([deadlift], [squat])).toEqual({
      candidates: [deadlift],
      usedLowerBackFallback: true,
    });
    expect(preferEfficientCandidates([], [squat])).toEqual({
      candidates: [],
      usedLowerBackFallback: false,
    });
    expect(preferEfficientCandidates([dbBench], [bench])).toEqual({
      candidates: [dbBench],
      usedLowerBackFallback: false,
    });
  });
});

describe('rules 1 and 3: order', () => {
  test('priority compounds, compounds, priority isolations, isolations, core finishers', () => {
    const items = [
      { id: 'iso', mechanic: 'isolation', muscleGroupTargeted: 'biceps', coreFinisher: false },
      { id: 'core', mechanic: 'compound', muscleGroupTargeted: 'abdominals', coreFinisher: true },
      { id: 'comp', mechanic: 'compound', muscleGroupTargeted: 'lats', coreFinisher: false },
      { id: 'prio-iso', mechanic: 'isolation', muscleGroupTargeted: 'chest', coreFinisher: false },
      { id: 'prio-comp', mechanic: 'compound', muscleGroupTargeted: 'chest', coreFinisher: false },
      { id: 'unknown', mechanic: null, muscleGroupTargeted: 'quadriceps', coreFinisher: false },
    ];
    const ordered = orderSession(items, new Set(['chest']));
    expect(ordered.map((o) => o.exercise.id)).toEqual([
      'prio-comp',
      'comp',
      'unknown',
      'prio-iso',
      'iso',
      'core',
    ]);
    expect(ordered.map((o) => o.tier)).toEqual([1, 2, 2, 3, 4, 5]);
  });
});

describe('rule 2: antagonist pairing (guide table)', () => {
  test.each([
    [bench, chinUp, true],
    [legExt, legCurl, true],
    [curl, pushdown, true],
    [chinUp, pulldown, false],
    [deadlift, bentRow, false],
    [bench, dips, false],
  ])('%#: canSuperset', (a, b, expected) => {
    expect(canSuperset(a, b)).toBe(expected);
  });

  test('pairs same-mechanic low-interference exercises, preferring antagonists, and moves the partner up', () => {
    const result = pairAntagonists([bench, squat, chinUp, curl, lateral, pushdown]);
    expect(result.map((r) => [r.exercise.id, r.supersetGroup])).toEqual([
      ['bench', 1],
      ['chin-up', 1],
      ['squat', null],
      ['curl', 2],
      ['pushdown', 2],
      ['lateral', null],
    ]);
    expect(result[0].antagonist).toBe(true);
    expect(areAntagonists(curl, pushdown)).toBe(true);
  });

  test('core finishers are never paired', () => {
    const core = { ...ex('crunch', ['abdominals'], [], 'isolation'), coreFinisher: true };
    const result = pairAntagonists([curl, core]);
    expect(result.every((r) => r.supersetGroup === null)).toBe(true);
  });

  test('is deterministic', () => {
    const input = [bench, squat, chinUp, legExt, legCurl, curl, pushdown];
    expect(pairAntagonists(input)).toEqual(pairAntagonists(input));
  });
});

describe('rule 5: reps in reserve', () => {
  test('1-2 on compounds, 0-1 on isolations; beginners one further from failure', () => {
    expect(targetRir('compound', 'intermediate')).toEqual({ min: 1, max: 2 });
    expect(targetRir('isolation', 'advanced')).toEqual({ min: 0, max: 1 });
    expect(targetRir(null, 'beginner')).toEqual({ min: 2, max: 3 });
    expect(targetRir('isolation', 'beginner')).toEqual({ min: 1, max: 2 });
  });
});

describe('supersetLabels / formatRir', () => {
  test('letters by order of appearance; lone group members are straight sets', () => {
    expect(
      supersetLabels([
        { supersetGroup: 3 },
        { supersetGroup: 3 },
        { supersetGroup: null },
        { supersetGroup: 1 },
        { supersetGroup: 1 },
        { supersetGroup: 2 },
        {},
      ]),
    ).toEqual(['A1', 'A2', null, 'B1', 'B2', null, null]);
  });

  test('formats RIR ranges', () => {
    expect(formatRir(1, 2)).toBe('1–2 RIR');
    expect(formatRir(1, 1)).toBe('1 RIR');
    expect(formatRir(null, 2)).toBeNull();
  });
});
