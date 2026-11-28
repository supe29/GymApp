import * as apiClient from 'api-client';

import { awardCampaignForSession, loadCampaign } from './campaignData';

jest.mock('api-client', () => ({
  getAcceptedProgressionCount: jest.fn(),
  getCampaignLedger: jest.fn(),
  getCampaignState: jest.fn(),
  getCompletedSessionsInRange: jest.fn(),
  getCurrentNutritionTargets: jest.fn(),
  getCurrentPlan: jest.fn(),
  getExistingWorkoutSessionIds: jest.fn(),
  getFoodLogEntriesInRange: jest.fn(),
  getMuscleKeysForExercises: jest.fn(),
  getPersonalRecordsForUser: jest.fn(),
  getProfile: jest.fn(),
  getScheduleAdjustments: jest.fn(),
  insertLedgerEntries: jest.fn(),
}));

const api = apiClient as jest.Mocked<typeof apiClient>;
const client = {} as never;
const state = {
  enabled: true,
  heroName: 'Aria',
  heroClass: 'knight' as const,
  companion: null,
  startedAt: '2026-11-01T00:00:00Z',
  bossDefeatedAt: null,
};
const profile = {
  user_id: 'user-1',
  training_days_per_week: 2,
  training_weekdays: [1, 4],
  biological_sex: 'female',
  unit_preference: 'metric',
} as never;
const plan = {
  id: 'plan-1',
  splitType: 'full_body',
  planVersion: 1,
  effectiveFrom: '2026-10-01T00:00:00Z',
  sessions: [
    { id: 'ps-a', dayOrder: 1, name: 'Day A', exercises: [{ id: 'pse-1', exerciseId: 'bench', exerciseName: 'Bench', orderIndex: 1, targetSets: 3, targetRepsMin: 8, targetRepsMax: 12, targetWeightKg: null, intensityNote: null }] },
    { id: 'ps-b', dayOrder: 2, name: 'Day B', exercises: [{ id: 'pse-2', exerciseId: 'squat', exerciseName: 'Squat', orderIndex: 1, targetSets: 3, targetRepsMin: 8, targetRepsMax: 12, targetWeightKg: null, intensityNote: null }] },
  ],
} as never;

// Thursday 12 Nov 2026 (Mon 9 = Day A, Thu 12 = Day B).
const NOW = new Date(2026, 10, 12, 18, 0, 0);

beforeEach(() => {
  jest.resetAllMocks();
  api.getCampaignState.mockResolvedValue({ data: state, error: null });
  api.getCampaignLedger.mockResolvedValue({ data: [], error: null });
  api.getProfile.mockResolvedValue({ data: profile, error: null });
  api.getCurrentPlan.mockResolvedValue({ data: plan, error: null });
  api.getPersonalRecordsForUser.mockResolvedValue({ data: [], error: null });
  api.getAcceptedProgressionCount.mockResolvedValue({ data: 0, error: null });
  api.getExistingWorkoutSessionIds.mockResolvedValue({ data: new Set<string>(), error: null });
  api.getCompletedSessionsInRange.mockResolvedValue({ data: [], error: null });
  api.getScheduleAdjustments.mockResolvedValue({ data: [], error: null });
  api.getCurrentNutritionTargets.mockResolvedValue({ data: null, error: null });
  api.getFoodLogEntriesInRange.mockResolvedValue({ data: [], error: null });
  api.getMuscleKeysForExercises.mockResolvedValue({
    data: new Map([
      ['bench', { primary: ['chest'], secondary: ['triceps'] }],
      ['squat', { primary: ['quadriceps'], secondary: [] }],
    ]),
    error: null,
  });
  api.insertLedgerEntries.mockImplementation(async (_c, _u, entries) => ({ data: [...entries], error: null }));
});

describe('loadCampaign', () => {
  test('not started and disabled states', async () => {
    api.getCampaignState.mockResolvedValueOnce({ data: null, error: null });
    expect(await loadCampaign(client, 'user-1', NOW)).toEqual({ status: 'not_started' });
    api.getCampaignState.mockResolvedValueOnce({ data: { ...state, enabled: false }, error: null });
    expect((await loadCampaign(client, 'user-1', NOW)).status).toBe('disabled');
  });

  test('builds today’s quest from the plan and collects finished rest days', async () => {
    const result = await loadCampaign(client, 'user-1', NOW);
    if (result.status !== 'ready') throw new Error(result.status);
    const { view } = result;
    expect(view.daily).toMatchObject({ kind: 'workout', title: 'Reinforce Titanhold', plannedSessionId: 'ps-b' });
    expect(view.weekly.total).toBe(2);
    // Tue 10 and Wed 11 were rest days with nothing logged (Thu 12 is today, a training day).
    const restRefs = view.justCollected.filter((e) => e.sourceType === 'rest_day' && e.resource === 'focus').map((e) => e.sourceRef);
    expect(restRefs).toEqual(expect.arrayContaining(['2026-11-10', '2026-11-11']));
    expect(restRefs).not.toContain('2026-11-12');
    expect(view.balances.focus).toBeGreaterThan(0);
  });

  test('reverses awards whose session was deleted (AC-24)', async () => {
    api.getCampaignLedger.mockResolvedValue({
      data: [
        { kind: 'award', resource: 'energy', amount: 30, sourceType: 'session', sourceRef: 'ws-gone', awardDate: '2026-11-09', plannedSessionId: 'ps-a', weekStart: '2026-11-09' },
      ],
      error: null,
    });
    const result = await loadCampaign(client, 'user-1', NOW);
    if (result.status !== 'ready') throw new Error(result.status);
    const written = api.insertLedgerEntries.mock.calls[0][2];
    expect(written).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'reversal', sourceRef: 'ws-gone', amount: -30 })]));
    expect(result.view.balances.energy).toBe(0);
  });

  test('food days on target earn Focus; days below the SR-1 floor do not', async () => {
    api.getCurrentNutritionTargets.mockResolvedValue({ data: { id: 't-1', dailyCalories: 1300, proteinG: 100, carbsG: 120, fatG: 40, targetVersion: 1, effectiveFrom: '' }, error: null });
    const entry = (date: string, calories: number) => ({
      id: `f-${date}`, mealSlot: 'lunch' as const, portionQuantity: 1, caloriesPerPortion: calories, proteinGPerPortion: 0, carbsGPerPortion: 0, fatGPerPortion: 0,
      foodItemId: 'food', foodName: 'Food', portionDescription: '1', logDate: date, loggedAt: '',
    });
    api.getFoodLogEntriesInRange.mockResolvedValue({ data: [entry('2026-11-09', 1250), entry('2026-11-10', 1300)], error: null });
    const result = await loadCampaign(client, 'user-1', NOW);
    if (result.status !== 'ready') throw new Error(result.status);
    // Female SR-1 floor is 1200 kcal; both days are within 10% of 1300 and above the floor.
    expect(result.view.justCollected.filter((e) => e.sourceType === 'food_day').map((e) => e.sourceRef).sort()).toEqual(['2026-11-09', '2026-11-10']);
  });
});

describe('awardCampaignForSession (FR-10.5/AC-23)', () => {
  const exercises = [{ exerciseId: 'squat', targetSets: 3, loggedSets: 3, primaryMuscleKeys: ['quadriceps'], secondaryMuscleKeys: [] }];

  test('returns null when the Campaign is off, and never throws', async () => {
    api.getCampaignState.mockResolvedValueOnce({ data: { ...state, enabled: false }, error: null });
    expect(await awardCampaignForSession({ client, userId: 'user-1', workoutSessionId: 'ws-1', plannedSessionId: 'ps-b', exercises, newPrIds: [], now: NOW })).toBeNull();
    api.getCampaignState.mockRejectedValueOnce(new Error('boom'));
    expect(await awardCampaignForSession({ client, userId: 'user-1', workoutSessionId: 'ws-1', plannedSessionId: 'ps-b', exercises, newPrIds: [], now: NOW })).toBeNull();
  });

  test('writes today’s planned-session awards with the plan version', async () => {
    api.getCompletedSessionsInRange.mockResolvedValue({ data: [{ plannedSessionId: 'ps-b', completedAt: NOW.toISOString() }], error: null });
    const reward = await awardCampaignForSession({ client, userId: 'user-1', workoutSessionId: 'ws-1', plannedSessionId: 'ps-b', exercises, newPrIds: [], now: NOW });
    expect(reward?.reason).toBe('planned');
    expect(reward?.awards.map((a) => a.resource)).toEqual(['energy', 'hero_xp', 'stone_titanhold']);
    expect(api.insertLedgerEntries.mock.calls[0][3]).toEqual({ workoutPlanId: 'plan-1' });
    expect(reward?.weekly).toMatchObject({ done: 1, total: 2 });
  });

  test('doing the next session early on a rest day earns nothing', async () => {
    const wednesday = new Date(2026, 10, 11, 18, 0, 0);
    const reward = await awardCampaignForSession({ client, userId: 'user-1', workoutSessionId: 'ws-2', plannedSessionId: 'ps-b', exercises, newPrIds: [], now: wednesday });
    expect(reward?.reason).toBe('rest_day');
    expect(api.insertLedgerEntries).not.toHaveBeenCalled();
  });
});
