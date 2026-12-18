import {
  computeBodyShape,
  computeFat,
  computeMuscular,
  createAvatarBaseline,
  estimateAvatarWeightKg,
  FAT_BASELINE,
  FAT_WEIGHT_RANGE_KG,
  fatFromWeight,
  KCAL_PER_KG,
  MUSCULAR_PER_SESSION,
  MUSCULAR_WINDOW_DAYS,
  type BodyShapeInput,
  type FatInput,
} from './bodyShape';

/** YYYY-MM-DD for `offset` days after 2026-12-01. */
function day(offset: number): string {
  const d = new Date(Date.UTC(2026, 11, 1 + offset));
  return d.toISOString().slice(0, 10);
}

const TDEE = 2500;
const FLOOR = 1500;

function fatInput(overrides: Partial<FatInput> = {}): FatInput {
  return {
    baseline: { weightKg: 80, date: day(0) },
    weightEntries: [],
    dailyIntake: [],
    tdeeKcal: TDEE,
    calorieFloorKcal: FLOOR,
    today: day(10),
    ...overrides,
  };
}

describe('constants', () => {
  it('match FR-11.4', () => {
    expect(FAT_BASELINE).toBe(0.5);
    expect(FAT_WEIGHT_RANGE_KG).toBe(8);
    expect(KCAL_PER_KG).toBe(7700);
    expect(MUSCULAR_WINDOW_DAYS).toBe(30);
    expect(MUSCULAR_PER_SESSION).toBe(0.1);
  });
});

describe('createAvatarBaseline', () => {
  it('uses the latest weight entry, dated today', () => {
    const baseline = createAvatarBaseline(
      [
        { date: day(-5), weightKg: 82 },
        { date: day(-1), weightKg: 81 },
        { date: day(-9), weightKg: 85 },
      ],
      90,
      day(0),
    );
    expect(baseline).toEqual({ weightKg: 81, date: day(0) });
  });

  it('falls back to the profile weight when there are no weigh-ins', () => {
    expect(createAvatarBaseline([], 77.5, day(0))).toEqual({ weightKg: 77.5, date: day(0) });
  });

  it('takes the later of two same-day entries (array order)', () => {
    const baseline = createAvatarBaseline(
      [
        { date: day(-1), weightKg: 81 },
        { date: day(-1), weightKg: 80.4 },
      ],
      90,
      day(0),
    );
    expect(baseline.weightKg).toBe(80.4);
  });
});

describe('fatFromWeight', () => {
  it('maps -8 kg → 0, baseline → 0.5, +8 kg → 1', () => {
    expect(fatFromWeight(72, 80)).toBe(0);
    expect(fatFromWeight(80, 80)).toBe(0.5);
    expect(fatFromWeight(88, 80)).toBe(1);
  });

  it('clamps beyond the range', () => {
    expect(fatFromWeight(60, 80)).toBe(0);
    expect(fatFromWeight(110, 80)).toBe(1);
  });
});

describe('computeFat: weigh-ins (AC-39)', () => {
  it('84 kg against an 80 kg baseline gives 0.75', () => {
    expect(computeFat(fatInput({ weightEntries: [{ date: day(3), weightKg: 84 }] }))).toBe(0.75);
  });

  it('88 kg or more gives 1, 72 kg or less gives 0', () => {
    for (const [kg, fat] of [
      [88, 1],
      [95, 1],
      [72, 0],
      [65, 0],
    ] as const) {
      expect(computeFat(fatInput({ weightEntries: [{ date: day(3), weightKg: kg }] }))).toBe(fat);
    }
  });

  it('is 0.5 on the day the feature is turned on', () => {
    expect(computeFat(fatInput({ today: day(0) }))).toBe(0.5);
  });

  it('ignores weigh-ins from before the baseline date', () => {
    const input = fatInput({ weightEntries: [{ date: day(-3), weightKg: 90 }] });
    expect(computeFat(input)).toBe(0.5);
  });

  it('counts a weigh-in made later on the baseline day', () => {
    const input = fatInput({ weightEntries: [{ date: day(0), weightKg: 82 }], today: day(0) });
    expect(computeFat(input)).toBeCloseTo(0.625, 10);
  });
});

describe('computeFat: calorie nudge between weigh-ins (AC-40)', () => {
  it('two days at 3,270 kcal and one unlogged day give 0.5125', () => {
    const input = fatInput({
      weightEntries: [{ date: day(0), weightKg: 80 }],
      dailyIntake: [
        { date: day(1), caloriesIn: 3270 },
        { date: day(2), caloriesIn: 3270 },
        // day(3): nothing logged → skipped, not counted as a full-TDEE deficit
      ],
      today: day(4),
    });
    expect(estimateAvatarWeightKg(input)).toBeCloseTo(80.2, 10);
    expect(computeFat(input)).toBeCloseTo(0.5125, 10);
  });

  it('a new 80 kg weigh-in returns Fat to 0.5 (the estimate is replaced)', () => {
    const input = fatInput({
      weightEntries: [
        { date: day(0), weightKg: 80 },
        { date: day(4), weightKg: 80 },
      ],
      dailyIntake: [
        { date: day(1), caloriesIn: 3270 },
        { date: day(2), caloriesIn: 3270 },
      ],
      today: day(5),
    });
    expect(computeFat(input)).toBe(0.5);
  });

  it('only counts logged days after the latest weigh-in', () => {
    const input = fatInput({
      weightEntries: [{ date: day(2), weightKg: 80 }],
      dailyIntake: [
        { date: day(1), caloriesIn: 9000 }, // before the weigh-in
        { date: day(2), caloriesIn: 9000 }, // the weigh-in day itself
        { date: day(3), caloriesIn: 3270 },
      ],
      today: day(4),
    });
    expect(estimateAvatarWeightKg(input)).toBeCloseTo(80 + 770 / KCAL_PER_KG, 10);
  });

  it('with no weigh-ins, nudges from the baseline (profile weight) date', () => {
    const baseline = createAvatarBaseline([], 80, day(0));
    const input = fatInput({
      baseline,
      dailyIntake: [
        { date: day(0), caloriesIn: 9000 }, // the baseline day itself: not after it
        { date: day(1), caloriesIn: 2500 + 7700 / 4 },
      ],
      today: day(2),
    });
    expect(estimateAvatarWeightKg(input)).toBeCloseTo(80.25, 10);
    expect(computeFat(input)).toBeCloseTo(0.5 + 0.25 / 16, 10);
  });

  it('excludes today, which is not over yet', () => {
    const input = fatInput({
      dailyIntake: [{ date: day(10), caloriesIn: 600 }],
      today: day(10),
    });
    expect(computeFat(input)).toBe(0.5);
  });

  it('ignores days after today', () => {
    const input = fatInput({ dailyIntake: [{ date: day(11), caloriesIn: 9000 }], today: day(10) });
    expect(computeFat(input)).toBe(0.5);
  });

  it('skips gaps in the food log instead of counting them as a deficit', () => {
    const logged = fatInput({
      dailyIntake: [
        { date: day(1), caloriesIn: 2500 },
        { date: day(5), caloriesIn: 2500 },
        { date: day(9), caloriesIn: 2500 },
      ],
    });
    expect(computeFat(logged)).toBe(0.5);
  });

  it('counts a duplicated day only once', () => {
    const input = fatInput({
      dailyIntake: [
        { date: day(1), caloriesIn: 3270 },
        { date: day(1), caloriesIn: 3270 },
      ],
    });
    expect(estimateAvatarWeightKg(input)).toBeCloseTo(80 + 770 / KCAL_PER_KG, 10);
  });

  it('clamps the estimate to 0..1', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ date: day(i + 1), caloriesIn: 10_000 }));
    expect(computeFat(fatInput({ dailyIntake: many }))).toBe(1);
  });
});

describe('computeFat: SR-1 floor rule (SR-8, AC-40)', () => {
  it('a day eaten below the floor counts as the floor', () => {
    const below = fatInput({ dailyIntake: [{ date: day(1), caloriesIn: 600 }] });
    const atFloor = fatInput({ dailyIntake: [{ date: day(1), caloriesIn: FLOOR }] });
    expect(estimateAvatarWeightKg(below)).toBeCloseTo(80 - (TDEE - FLOOR) / KCAL_PER_KG, 10);
    expect(computeFat(below)).toBe(computeFat(atFloor));
  });

  it('undereating never shows faster progress than eating at the floor', () => {
    const days = (kcal: number) =>
      Array.from({ length: 9 }, (_, i) => ({ date: day(i + 1), caloriesIn: kcal }));
    const starving = computeFat(fatInput({ dailyIntake: days(300) }));
    const floor = computeFat(fatInput({ dailyIntake: days(FLOOR) }));
    expect(starving).toBe(floor);
  });

  it('does not change days above the floor', () => {
    const input = fatInput({ dailyIntake: [{ date: day(1), caloriesIn: 1800 }] });
    expect(estimateAvatarWeightKg(input)).toBeCloseTo(80 - 700 / KCAL_PER_KG, 10);
  });
});

describe('computeMuscular (AC-41)', () => {
  it('one session today gives 0.1', () => {
    expect(computeMuscular([day(0)], day(0))).toBeCloseTo(0.1, 10);
  });

  it('fades to 0.05 after 15 days and 0 after 30', () => {
    expect(computeMuscular([day(0)], day(15))).toBeCloseTo(0.05, 10);
    expect(computeMuscular([day(0)], day(30))).toBe(0);
    expect(computeMuscular([day(0)], day(45))).toBe(0);
  });

  it('is 0 with no sessions', () => {
    expect(computeMuscular([], day(0))).toBe(0);
  });

  it('ignores sessions dated after today', () => {
    expect(computeMuscular([day(3)], day(0))).toBe(0);
  });

  /** Sessions on the given weekdays (0..6) every week, for 60 days up to `today`. */
  function schedule(weekdays: number[], phase: number): string[] {
    const dates: string[] = [];
    for (let i = 0; i < 60; i++) if (weekdays.includes((i + phase) % 7)) dates.push(day(i));
    return dates;
  }

  it('3x a week settles between 0.6 and 0.75, whatever the weekday phase', () => {
    for (let phase = 0; phase < 7; phase++) {
      const value = computeMuscular(schedule([0, 2, 4], phase), day(59));
      expect(value).toBeGreaterThanOrEqual(0.6);
      expect(value).toBeLessThanOrEqual(0.75);
    }
  });

  it('5x a week reaches 1 (clamped), whatever the weekday phase', () => {
    for (let phase = 0; phase < 7; phase++) {
      expect(computeMuscular(schedule([0, 1, 2, 3, 4], phase), day(59))).toBe(1);
    }
  });

  it('decays gradually once training stops', () => {
    const sessions = schedule([0, 2, 4], 0); // last session no later than day(59)
    const values = [59, 66, 73, 80, 89].map((t) => computeMuscular(sessions, day(t)));
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeLessThan(values[i - 1]);
    expect(values[values.length - 1]).toBe(0);
  });
});

describe('computeBodyShape (FR-11.5, AC-42)', () => {
  function shapeInput(overrides: Partial<BodyShapeInput> = {}): BodyShapeInput {
    return {
      ...fatInput({ weightEntries: [{ date: day(3), weightKg: 84 }] }),
      sessionDates: [day(10)],
      weightVisualsEnabled: true,
      ...overrides,
    };
  }

  it('returns both values when weight visuals are on', () => {
    const shape = computeBodyShape(shapeInput());
    expect(shape.fat).toBe(0.75);
    expect(shape.muscular).toBeCloseTo(0.1, 10);
  });

  it('holds Fat at 0.5 when weight visuals are off, whatever is logged; Muscular still changes', () => {
    const off = computeBodyShape(
      shapeInput({
        weightVisualsEnabled: false,
        weightEntries: [{ date: day(3), weightKg: 100 }],
        dailyIntake: [{ date: day(5), caloriesIn: 9000 }],
      }),
    );
    expect(off.fat).toBe(0.5);
    expect(off.muscular).toBeCloseTo(0.1, 10);
  });

  it('turning visuals back on resets the baseline to the current weight, so Fat is 0.5', () => {
    const entries = [{ date: day(3), weightKg: 84 }];
    const fresh = createAvatarBaseline(entries, 80, day(10));
    const shape = computeBodyShape(shapeInput({ baseline: fresh, weightEntries: entries }));
    expect(fresh).toEqual({ weightKg: 84, date: day(10) });
    expect(shape.fat).toBe(0.5);
  });
});

describe('date validation', () => {
  it('rejects a non YYYY-MM-DD date', () => {
    expect(() => computeMuscular(['2026-12-1'], day(0))).toThrow('YYYY-MM-DD');
  });
});

describe('includeToday (development testing only)', () => {
  const todayIntake = [{ date: day(10), caloriesIn: TDEE + 770 }];

  it('leaves today out by default: it is not a full day yet', () => {
    expect(estimateAvatarWeightKg(fatInput({ dailyIntake: todayIntake }))).toBe(80);
  });

  it('counts today’s food so far when asked', () => {
    expect(
      estimateAvatarWeightKg(fatInput({ dailyIntake: todayIntake, includeToday: true })),
    ).toBeCloseTo(80.1);
  });

  it('counts today even when the baseline or a weigh-in is today', () => {
    const freshToday = fatInput({
      baseline: { weightKg: 80, date: day(10) },
      dailyIntake: todayIntake,
      includeToday: true,
    });
    expect(estimateAvatarWeightKg(freshToday)).toBeCloseTo(80.1);
    expect(estimateAvatarWeightKg({ ...freshToday, includeToday: false })).toBe(80);
  });

  it('still never counts a day after today', () => {
    expect(
      estimateAvatarWeightKg(
        fatInput({ dailyIntake: [{ date: day(11), caloriesIn: 9000 }], includeToday: true }),
      ),
    ).toBe(80);
  });
});
