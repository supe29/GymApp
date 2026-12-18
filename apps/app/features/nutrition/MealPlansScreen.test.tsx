import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as apiClient from 'api-client';
import { scaleFactorFor } from 'core';

import MealPlansScreen from './MealPlansScreen';

jest.mock('api-client', () => ({
  getProfile: jest.fn(),
  listCuratedMealTemplates: jest.fn(),
  listMyMealTemplates: jest.fn(),
  followMealPlan: jest.fn(),
  stopMealPlan: jest.fn(),
  archiveMealTemplate: jest.fn(),
}));

const mocked = apiClient as jest.Mocked<typeof apiClient>;
const fakeClient = {} as never;

const TARGETS = {
  id: 'target-1',
  dailyCalories: 2000,
  proteinG: 150,
  carbsG: 200,
  fatG: 60,
  targetVersion: 1,
  effectiveFrom: '2026-01-01T00:00:00Z',
};

function item(
  id: string,
  overrides: Partial<apiClient.MealTemplateItemForDisplay>,
): apiClient.MealTemplateItemForDisplay {
  return {
    id,
    foodItemId: `food-${id}`,
    mealSlot: 'lunch',
    dayOfWeek: null,
    portionQuantity: 1,
    portionDescription: '100g',
    caloriesPerPortion: 130,
    proteinGPerPortion: 2.7,
    carbsGPerPortion: 28.2,
    fatGPerPortion: 0.3,
    foodName: 'Rice, white, long-grain, regular, enriched, cooked',
    sortOrder: 0,
    ...overrides,
  };
}

const CURATED: apiClient.MealTemplateWithItems = {
  id: 'tpl-lean',
  source: 'curated',
  name: 'Lean Western',
  description: 'Cutting staples',
  style: 'lean',
  cuisine: 'western',
  createdAt: '',
  items: [
    item('oats', {
      mealSlot: 'breakfast',
      portionQuantity: 0.5,
      caloriesPerPortion: 379,
      foodName: 'Oats',
    }),
    item('chicken', {
      mealSlot: 'lunch',
      portionQuantity: 1.5,
      caloriesPerPortion: 165,
      foodName: 'Chicken, broilers or fryers, breast',
    }),
    item('rice', { mealSlot: 'lunch', portionQuantity: 1.5 }),
    item('salmon', {
      mealSlot: 'dinner',
      portionQuantity: 1.3,
      caloriesPerPortion: 206,
      foodName: 'Fish, salmon, Atlantic',
    }),
    item('yogurt', {
      mealSlot: 'snack',
      portionQuantity: 1.7,
      caloriesPerPortion: 59,
      foodName: 'Yogurt, Greek, plain, nonfat',
    }),
  ],
};

function renderScreen(overrides: Partial<React.ComponentProps<typeof MealPlansScreen>> = {}) {
  const onDone = jest.fn();
  const utils = render(
    <MealPlansScreen
      client={fakeClient}
      userId="user-1"
      targets={TARGETS}
      activeTemplateId={null}
      today="2026-12-14"
      onDone={onDone}
      onCancel={jest.fn()}
      {...overrides}
    />,
  );
  return { ...utils, onDone };
}

describe('MealPlansScreen (FR-7.5–FR-7.7)', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mocked.getProfile.mockResolvedValue({ data: { goal: 'fat_loss' } as never, error: null });
    mocked.listCuratedMealTemplates.mockResolvedValue({ data: [CURATED], error: null });
    mocked.listMyMealTemplates.mockResolvedValue({ data: [], error: null });
  });

  test('FR-7.6: preselects the plan style matching the profile goal, and filters by cuisine', async () => {
    const { getByTestId } = renderScreen();
    await waitFor(() =>
      expect(mocked.listCuratedMealTemplates).toHaveBeenCalledWith(fakeClient, {
        style: 'lean',
        cuisine: null,
      }),
    );
    expect(getByTestId('meal-plans-style-lean').props.accessibilityState).toEqual({
      selected: true,
    });

    fireEvent.press(getByTestId('meal-plans-cuisine-indian_veg'));
    await waitFor(() =>
      expect(mocked.listCuratedMealTemplates).toHaveBeenLastCalledWith(fakeClient, {
        style: 'lean',
        cuisine: 'indian_veg',
      }),
    );
  });

  test('AC-35: plan cards show calories already scaled to the target, with the not-advice note (OQ-18)', async () => {
    const { getByTestId } = renderScreen();
    await waitFor(() => expect(getByTestId('meal-plan-card-tpl-lean-kcal')).toBeTruthy());
    const kcal = getByTestId('meal-plan-card-tpl-lean-kcal').props.children[0] as number;
    expect(Math.abs(kcal - 2000) / 2000).toBeLessThanOrEqual(0.05);
    expect(getByTestId('meal-plans-disclaimer')).toBeTruthy();
  });

  test('FR-7.7: following a curated plan stores the core scale factor and the target it was computed from', async () => {
    mocked.followMealPlan.mockResolvedValue({ data: { id: 'plan-1' }, error: null });
    const { getByTestId, onDone } = renderScreen();
    await waitFor(() => expect(getByTestId('meal-plan-card-tpl-lean')).toBeTruthy());
    fireEvent.press(getByTestId('meal-plan-card-tpl-lean'));
    await waitFor(() => expect(getByTestId('meal-plan-detail')).toBeTruthy());
    fireEvent.press(getByTestId('meal-plan-follow'));

    await waitFor(() =>
      expect(mocked.followMealPlan).toHaveBeenCalledWith(fakeClient, 'user-1', {
        templateId: 'tpl-lean',
        scaleFactor: scaleFactorFor(CURATED.items, 2000),
        nutritionTargetId: 'target-1',
        startedOn: '2026-12-14',
      }),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  test("the user's own templates are followed as saved (factor 1), and an empty list explains how to make one", async () => {
    const { getByTestId, rerender } = renderScreen();
    fireEvent.press(getByTestId('meal-plans-tab-mine'));
    await waitFor(() => expect(getByTestId('meal-plans-mine-empty')).toBeTruthy());

    const mine: apiClient.MealTemplateWithItems = {
      ...CURATED,
      id: 'tpl-mine',
      source: 'user',
      name: 'My week',
      style: null,
      cuisine: null,
    };
    mocked.listMyMealTemplates.mockResolvedValue({ data: [mine], error: null });
    mocked.followMealPlan.mockResolvedValue({ data: { id: 'plan-2' }, error: null });
    rerender(
      <MealPlansScreen
        client={fakeClient}
        userId="user-2"
        targets={TARGETS}
        activeTemplateId={null}
        today="2026-12-14"
        onDone={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    fireEvent.press(getByTestId('meal-plans-tab-mine'));
    await waitFor(() => expect(getByTestId('meal-plan-card-tpl-mine')).toBeTruthy());
    fireEvent.press(getByTestId('meal-plan-card-tpl-mine'));
    fireEvent.press(getByTestId('meal-plan-follow'));
    await waitFor(() =>
      expect(mocked.followMealPlan).toHaveBeenCalledWith(
        fakeClient,
        'user-2',
        expect.objectContaining({ templateId: 'tpl-mine', scaleFactor: 1 }),
      ),
    );
  });

  test('the followed plan can be stopped', async () => {
    mocked.stopMealPlan.mockResolvedValue({ data: null, error: null });
    const { getByTestId, onDone } = renderScreen({ activeTemplateId: 'tpl-lean' });
    await waitFor(() => expect(getByTestId('meal-plans-stop')).toBeTruthy());
    fireEvent.press(getByTestId('meal-plans-stop'));
    await waitFor(() =>
      expect(mocked.stopMealPlan).toHaveBeenCalledWith(fakeClient, 'user-1', '2026-12-14'),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });
});
