import AsyncStorage from '@react-native-async-storage/async-storage';
import * as apiClient from 'api-client';

import {
  loadAvatarSettings,
  saveAvatarBaseline,
  saveWeightVisualsEnabled,
  clearAvatarSettings,
} from './avatarSettings';
import { loadBodyShape, resetAvatarBaseline, tdeeFor } from './bodyShapeData';

jest.mock('api-client', () => ({
  getProfile: jest.fn(),
  getWeightEntries: jest.fn(),
  getFoodLogEntriesInRange: jest.fn(),
  getCompletedSessionsInRange: jest.fn(),
}));
const api = apiClient as jest.Mocked<typeof apiClient>;
const client = {} as never;

const PROFILE = {
  user_id: 'u1',
  age: 30,
  height_cm: 180,
  weight_kg: 80,
  biological_sex: 'male',
  training_days_per_week: 3,
};

/** Local noon, so local dates are unambiguous. */
const NOW = new Date(2026, 11, 18, 12);
const at = (day: number) => new Date(2026, 11, day, 9).toISOString();

function food(date: string, calories: number) {
  return {
    id: `${date}-${calories}`,
    mealSlot: 'lunch',
    portionQuantity: 1,
    caloriesPerPortion: calories,
    proteinGPerPortion: 0,
    carbsGPerPortion: 0,
    fatGPerPortion: 0,
    foodItemId: 'f',
    foodName: 'x',
    portionDescription: '1',
    logDate: date,
    loggedAt: date,
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  api.getProfile.mockResolvedValue({ data: PROFILE as never, error: null });
  api.getWeightEntries.mockResolvedValue({ data: [], error: null });
  api.getFoodLogEntriesInRange.mockResolvedValue({ data: [], error: null });
  api.getCompletedSessionsInRange.mockResolvedValue({ data: [], error: null });
});

describe('loadBodyShape (FR-11.4 with real data)', () => {
  it('starts at Fat 0.5 and stores a baseline from the profile weight the first time', async () => {
    expect(await loadBodyShape(client, 'u1', NOW)).toEqual({ fat: 0.5, muscular: 0 });
    expect((await loadAvatarSettings('u1')).baseline).toEqual({ weightKg: 80, date: '2026-12-18' });
  });

  it('nudges Fat by the calorie balance of logged full days since the baseline (TDEE as calories out)', async () => {
    await saveAvatarBaseline('u1', { weightKg: 80, date: '2026-12-10' });
    const tdee = tdeeFor(PROFILE as never, 80);
    api.getFoodLogEntriesInRange.mockResolvedValue({
      data: [food('2026-12-11', tdee + 770), food('2026-12-12', tdee + 770)] as never,
      error: null,
    });
    const shape = await loadBodyShape(client, 'u1', NOW);
    // +1,540 kcal = +0.2 kg → 0.5 + 0.2 / 16.
    expect(shape?.fat).toBeCloseTo(0.5125, 4);
    expect(api.getFoodLogEntriesInRange).toHaveBeenCalledWith(
      client,
      'u1',
      '2026-12-11',
      '2026-12-17',
    );
  });

  it('starts counting food after the latest weigh-in, which sets the weight', async () => {
    await saveAvatarBaseline('u1', { weightKg: 80, date: '2026-12-01' });
    api.getWeightEntries.mockResolvedValue({
      data: [{ id: 'w', weightKg: 84, measuredAt: at(15) }],
      error: null,
    });
    const shape = await loadBodyShape(client, 'u1', NOW);
    expect(shape?.fat).toBeCloseTo(0.75);
    expect(api.getFoodLogEntriesInRange).toHaveBeenCalledWith(
      client,
      'u1',
      '2026-12-16',
      '2026-12-17',
    );
  });

  it('adds Muscular for completed sessions in the last 30 days', async () => {
    api.getCompletedSessionsInRange.mockResolvedValue({
      data: [{ plannedSessionId: null, completedAt: at(18) }] as never,
      error: null,
    });
    expect((await loadBodyShape(client, 'u1', NOW))?.muscular).toBeCloseTo(0.1);
  });

  it('holds Fat at 0.5 with weight-change visuals off, and skips the food query', async () => {
    await saveAvatarBaseline('u1', { weightKg: 80, date: '2026-12-01' });
    await saveWeightVisualsEnabled('u1', false);
    api.getWeightEntries.mockResolvedValue({
      data: [{ id: 'w', weightKg: 90, measuredAt: at(15) }],
      error: null,
    });
    expect((await loadBodyShape(client, 'u1', NOW))?.fat).toBe(0.5);
    expect(api.getFoodLogEntriesInRange).not.toHaveBeenCalled();
  });

  it('leaves today out, unless the __DEV__ test mode asks to count it', async () => {
    await saveAvatarBaseline('u1', { weightKg: 80, date: '2026-12-17' });
    const tdee = tdeeFor(PROFILE as never, 80);
    api.getFoodLogEntriesInRange.mockResolvedValue({
      data: [food('2026-12-18', tdee + 770)] as never,
      error: null,
    });
    // Production: yesterday is the baseline day, so nothing is queried or counted.
    expect((await loadBodyShape(client, 'u1', NOW))?.fat).toBe(0.5);
    expect(api.getFoodLogEntriesInRange).not.toHaveBeenCalled();
    const shape = await loadBodyShape(client, 'u1', NOW, { includeToday: true });
    expect(api.getFoodLogEntriesInRange).toHaveBeenCalledWith(
      client,
      'u1',
      '2026-12-18',
      '2026-12-18',
    );
    expect(shape?.fat).toBeCloseTo(0.50625, 4);
  });

  it('returns null when the profile cannot be read', async () => {
    api.getProfile.mockResolvedValue({ data: null, error: 'nope' });
    expect(await loadBodyShape(client, 'u1', NOW)).toBeNull();
  });
});

describe('device-local settings (DR-9)', () => {
  it('resets the baseline to today’s weight (FR-11.5)', async () => {
    await saveAvatarBaseline('u1', { weightKg: 70, date: '2026-01-01' });
    api.getWeightEntries.mockResolvedValue({
      data: [{ id: 'w', weightKg: 77, measuredAt: at(17) }],
      error: null,
    });
    await resetAvatarBaseline(client, 'u1', NOW);
    expect((await loadAvatarSettings('u1')).baseline).toEqual({ weightKg: 77, date: '2026-12-18' });
  });

  it('is keyed by user and cleared with the account', async () => {
    await saveAvatarBaseline('u1', { weightKg: 70, date: '2026-01-01' });
    await saveWeightVisualsEnabled('u1', false);
    expect((await loadAvatarSettings('u2')).baseline).toBeNull();
    await clearAvatarSettings('u1');
    expect(await loadAvatarSettings('u1')).toEqual({ baseline: null, weightVisualsEnabled: true });
  });
});
