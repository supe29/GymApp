import { REST_SECONDS, formatRest, restBetweenSets, supersetRest } from './restRules';

describe('restBetweenSets (FR-5.4)', () => {
  test('compound lifts rest longer than isolation moves, for every goal', () => {
    for (const rest of Object.values(REST_SECONDS)) expect(rest.compound).toBeGreaterThan(rest.isolation);
  });

  test('strength rests longest; compounds get at least 2 min and isolations 1-2 min for every goal (FR-2.9)', () => {
    expect(restBetweenSets('strength', 'compound').seconds).toBe(180);
    expect(restBetweenSets('muscle_gain', 'compound').seconds).toBe(150);
    expect(restBetweenSets('general_fitness', 'isolation').seconds).toBe(75);
    expect(restBetweenSets('fat_loss', 'isolation').seconds).toBe(60);
    for (const rest of Object.values(REST_SECONDS)) {
      expect(rest.compound).toBeGreaterThanOrEqual(120);
      expect(rest.compound).toBeLessThanOrEqual(240);
      expect(rest.isolation).toBeGreaterThanOrEqual(60);
      expect(rest.isolation).toBeLessThanOrEqual(120);
    }
  });

  test('an unknown mechanic is treated as compound, and an unknown goal as general fitness', () => {
    expect(restBetweenSets('muscle_gain', null).seconds).toBe(150);
    expect(restBetweenSets('muscle_gain', 'something else').seconds).toBe(150);
    expect(restBetweenSets(null, 'isolation').seconds).toBe(75);
  });

  test('explains the rest in plain language', () => {
    const { reason } = restBetweenSets('strength', 'compound');
    expect(reason).toContain('several joints');
    expect(reason).toContain('For strength');
    expect(restBetweenSets('fat_loss', 'isolation').reason).toContain('one joint');
  });
});

describe('formatRest', () => {
  test('formats as m:ss, rounding part-seconds up', () => {
    expect(formatRest(90)).toBe('1:30');
    expect(formatRest(45)).toBe('0:45');
    expect(formatRest(180)).toBe('3:00');
    expect(formatRest(0.2)).toBe('0:01');
    expect(formatRest(-5)).toBe('0:00');
  });
});

describe('supersetRest (FR-2.10 / FR-5.6)', () => {
  test('is half the normal rest, so each muscle still gets its full rest across the pair', () => {
    expect(supersetRest('muscle_gain', 'compound').seconds).toBe(75);
    expect(supersetRest('strength', 'isolation').seconds).toBe(45);
    expect(2 * supersetRest('fat_loss', 'compound').seconds).toBeGreaterThanOrEqual(
      restBetweenSets('fat_loss', 'compound').seconds,
    );
    expect(supersetRest('muscle_gain', 'compound').reason).toContain('Superset');
  });
});
