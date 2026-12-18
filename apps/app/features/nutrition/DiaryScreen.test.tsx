import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as apiClient from 'api-client';

import DiaryScreen from './DiaryScreen';

jest.mock('api-client', () => ({
  getFoodLogEntriesForDate: jest.fn(),
  getCurrentNutritionTargets: jest.fn(),
  logFoodEntry: jest.fn(),
  logFoodEntries: jest.fn(),
  deleteFoodLogEntry: jest.fn(),
  lookupFoodByBarcode: jest.fn(),
  searchFoodItems: jest.fn(),
  getActiveMealPlan: jest.fn(),
  saveDayAsMealTemplate: jest.fn(),
  getProfile: jest.fn(),
  listCuratedMealTemplates: jest.fn(),
  listMyMealTemplates: jest.fn(),
  followMealPlan: jest.fn(),
  stopMealPlan: jest.fn(),
  archiveMealTemplate: jest.fn(),
}));

jest.mock('./BarcodeScanScreen', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ onBarcodeScanned, onManualEntry }: { onBarcodeScanned: (b: string) => void; onManualEntry: () => void }) => (
      <>
        <Pressable testID="mock-scan-found" onPress={() => onBarcodeScanned('012345678905')}>
          <Text>scan-found</Text>
        </Pressable>
        <Pressable testID="mock-scan-manual" onPress={onManualEntry}>
          <Text>scan-manual</Text>
        </Pressable>
      </>
    ),
  };
});

const mockedApiClient = apiClient as jest.Mocked<typeof apiClient>;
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

function entry(overrides: Partial<apiClient.FoodLogEntryForDiary> = {}): apiClient.FoodLogEntryForDiary {
  return {
    id: 'entry-1',
    mealSlot: 'breakfast',
    portionQuantity: 1,
    caloriesPerPortion: 105,
    proteinGPerPortion: 1.3,
    carbsGPerPortion: 27,
    fatGPerPortion: 0.4,
    foodItemId: 'food-1',
    foodName: 'Banana',
    portionDescription: '1 medium',
    logDate: '2026-10-28',
    loggedAt: '2026-10-28T08:00:00Z',
    ...overrides,
  };
}

describe('DiaryScreen (FR-7.1/FR-7.2/FR-7.3/FR-7.4/AC-9/AC-10)', () => {
  beforeEach(() => {
    mockedApiClient.getFoodLogEntriesForDate.mockReset();
    mockedApiClient.getCurrentNutritionTargets.mockReset();
    mockedApiClient.logFoodEntry.mockReset();
    mockedApiClient.deleteFoodLogEntry.mockReset();
    mockedApiClient.lookupFoodByBarcode.mockReset();
    mockedApiClient.searchFoodItems.mockReset();
    mockedApiClient.logFoodEntries.mockReset();
    mockedApiClient.saveDayAsMealTemplate.mockReset();
    mockedApiClient.getActiveMealPlan.mockReset();
    mockedApiClient.getActiveMealPlan.mockResolvedValue({ data: null, error: null });
  });

  test('AC-9: shows totals against the current target and existing entries grouped by meal', async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [entry()], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);

    await waitFor(() => expect(getByTestId('diary-totals')).toBeTruthy());
    expect(getByTestId('diary-entry-entry-1')).toBeTruthy();
    expect(getByTestId('diary-meal-group-breakfast')).toBeTruthy();
  });

  test('UX-9: the empty state\'s action opens food search', async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);

    await waitFor(() => expect(getByTestId('diary-empty-action')).toBeTruthy());
    fireEvent.press(getByTestId('diary-empty-action'));
    await waitFor(() => expect(getByTestId('food-search-screen')).toBeTruthy());
  });

  test('logs a food found via search and reflects it in totals', async () => {
    mockedApiClient.getFoodLogEntriesForDate
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [entry()], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
    mockedApiClient.searchFoodItems.mockResolvedValue({
      data: [
        {
          id: 'food-1',
          name: 'Banana',
          brand: null,
          barcode: null,
          portionDescription: '1 medium',
          caloriesPerPortion: 105,
          proteinGPerPortion: 1.3,
          carbsGPerPortion: 27,
          fatGPerPortion: 0.4,
          source: 'external',
          createdByUserId: null,
        },
      ],
      error: null,
    });
    mockedApiClient.logFoodEntry.mockResolvedValue({
      data: {
        id: 'entry-1',
        foodItemId: 'food-1',
        mealSlot: 'breakfast',
        portionQuantity: 1,
        logDate: '2026-10-28',
        loggedAt: '2026-10-28T08:00:00Z',
        nutritionTargetId: 'target-1',
      },
      error: null,
    });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
    await waitFor(() => expect(getByTestId('diary-empty')).toBeTruthy());

    fireEvent.press(getByTestId('diary-add-search-button'));
    await waitFor(() => expect(getByTestId('food-search-screen')).toBeTruthy());
    fireEvent.changeText(getByTestId('food-search-input'), 'ban');
    fireEvent.press(getByTestId('food-search-button'));
    await waitFor(() => expect(getByTestId('food-search-result-food-1')).toBeTruthy());
    fireEvent.press(getByTestId('food-search-result-food-1'));

    await waitFor(() => expect(getByTestId('diary-confirm-portion')).toBeTruthy());
    fireEvent.press(getByTestId('diary-confirm-log-button'));

    await waitFor(() =>
      expect(mockedApiClient.logFoodEntry).toHaveBeenCalledWith(fakeClient, 'user-1', {
        foodItemId: 'food-1',
        mealSlot: 'breakfast',
        portionQuantity: 1,
        logDate: expect.any(String),
      }),
    );
    await waitFor(() => expect(getByTestId('diary-entry-entry-1')).toBeTruthy());
  });

  test('a gram-based portion is entered as an amount in grams', async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
    mockedApiClient.searchFoodItems.mockResolvedValue({
      data: [
        {
          id: 'food-2',
          name: 'Chicken Breast, cooked',
          brand: null,
          barcode: null,
          portionDescription: '100g',
          caloriesPerPortion: 165,
          proteinGPerPortion: 31,
          carbsGPerPortion: 0,
          fatGPerPortion: 3.6,
          source: 'external',
          createdByUserId: null,
        },
      ],
      error: null,
    });
    mockedApiClient.logFoodEntry.mockResolvedValue({ data: null, error: 'stop here' });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
    await waitFor(() => expect(getByTestId('diary-empty')).toBeTruthy());
    fireEvent.press(getByTestId('diary-add-search-button'));
    await waitFor(() => expect(getByTestId('food-search-screen')).toBeTruthy());
    fireEvent.changeText(getByTestId('food-search-input'), 'chicken');
    fireEvent.press(getByTestId('food-search-button'));
    await waitFor(() => expect(getByTestId('food-search-result-food-2')).toBeTruthy());
    fireEvent.press(getByTestId('food-search-result-food-2'));
    await waitFor(() => expect(getByTestId('diary-confirm-portion')).toBeTruthy());

    expect(getByTestId('diary-amount-value').props.value).toBe('100');
    fireEvent.changeText(getByTestId('diary-amount-value'), '180');
    expect(getByTestId('diary-portion-total').props.children.join('')).toBe('297 kcal');
    fireEvent.press(getByTestId('diary-confirm-log-button'));

    await waitFor(() =>
      expect(mockedApiClient.logFoodEntry).toHaveBeenCalledWith(
        fakeClient,
        'user-1',
        expect.objectContaining({ foodItemId: 'food-2', portionQuantity: 1.8 }),
      ),
    );
  });

  test('AC-10: a barcode scan that finds nothing in the data source offers manual entry, never a dead end', async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
    mockedApiClient.lookupFoodByBarcode.mockResolvedValue({ data: null, error: null });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
    await waitFor(() => expect(getByTestId('diary-add-scan-button')).toBeTruthy());

    fireEvent.press(getByTestId('diary-add-scan-button'));
    fireEvent.press(getByTestId('mock-scan-found'));

    await waitFor(() => expect(getByTestId('manual-barcode-entry')).toBeTruthy());
    expect(getByTestId('manual-barcode-notice').props.children).toMatch(/no food found/i);
  });

  test('a successful barcode scan routes straight to the portion-confirm step', async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
    mockedApiClient.lookupFoodByBarcode.mockResolvedValue({
      data: {
        id: 'food-9',
        name: 'Protein Bar',
        brand: 'Acme',
        barcode: '012345678905',
        portionDescription: '1 bar',
        caloriesPerPortion: 220,
        proteinGPerPortion: 20,
        carbsGPerPortion: 22,
        fatGPerPortion: 8,
        source: 'external',
        createdByUserId: null,
      },
      error: null,
    });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
    await waitFor(() => expect(getByTestId('diary-add-scan-button')).toBeTruthy());

    fireEvent.press(getByTestId('diary-add-scan-button'));
    fireEvent.press(getByTestId('mock-scan-found'));

    await waitFor(() => expect(getByTestId('diary-confirm-portion')).toBeTruthy());
    expect(getByTestId('diary-confirm-log-button')).toBeTruthy();
  });

  test('deleting an entry calls deleteFoodLogEntry and refreshes the list', async () => {
    mockedApiClient.getFoodLogEntriesForDate
      .mockResolvedValueOnce({ data: [entry()], error: null })
      .mockResolvedValueOnce({ data: [], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
    mockedApiClient.deleteFoodLogEntry.mockResolvedValue({ data: null, error: null });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
    await waitFor(() => expect(getByTestId('diary-entry-entry-1-delete')).toBeTruthy());

    fireEvent.press(getByTestId('diary-entry-entry-1-delete'));

    await waitFor(() => expect(mockedApiClient.deleteFoodLogEntry).toHaveBeenCalledWith(fakeClient, 'user-1', 'entry-1'));
    await waitFor(() => expect(getByTestId('diary-empty')).toBeTruthy());
  });

  test('UX-13: shows a calorie ring with what is left, macro bars, and a card for every meal slot', async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [entry()], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);

    await waitFor(() => expect(getByTestId('diary-calorie-ring')).toBeTruthy());
    expect(getByTestId('diary-calorie-ring-left').props.children).toBe(1895);
    expect(getByTestId('diary-macros-protein').props.accessibilityLabel).toBe('Protein: 1 / 150g');
    for (const slot of ['breakfast', 'lunch', 'dinner', 'snack']) {
      expect(getByTestId(`diary-meal-group-${slot}`)).toBeTruthy();
    }
  });

  test("a meal card's + button opens search with that meal preselected", async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
    mockedApiClient.searchFoodItems.mockResolvedValue({
      data: [
        {
          id: 'food-1',
          name: 'Banana',
          brand: null,
          barcode: null,
          portionDescription: '1 medium',
          caloriesPerPortion: 105,
          proteinGPerPortion: 1.3,
          carbsGPerPortion: 27,
          fatGPerPortion: 0.4,
          source: 'external',
          createdByUserId: null,
        },
      ],
      error: null,
    });
    mockedApiClient.logFoodEntry.mockResolvedValue({ data: null, error: 'stop here' });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
    await waitFor(() => expect(getByTestId('diary-meal-slot-add-dinner')).toBeTruthy());
    fireEvent.press(getByTestId('diary-meal-slot-add-dinner'));
    fireEvent.changeText(getByTestId('food-search-input'), 'ban');
    fireEvent.press(getByTestId('food-search-button'));
    await waitFor(() => expect(getByTestId('food-search-result-food-1')).toBeTruthy());
    fireEvent.press(getByTestId('food-search-result-food-1'));

    await waitFor(() => expect(getByTestId('diary-meal-slot-dinner').props.accessibilityState).toEqual({ selected: true }));
    expect(getByTestId('diary-portion-macros')).toBeTruthy();
    fireEvent.press(getByTestId('diary-confirm-log-button'));
    await waitFor(() =>
      expect(mockedApiClient.logFoodEntry).toHaveBeenCalledWith(fakeClient, 'user-1', expect.objectContaining({ mealSlot: 'dinner' })),
    );
  });

  test('the date strip opens another day', async () => {
    mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [], error: null });
    mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });

    const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
    await waitFor(() => expect(getByTestId('diary-date-prev-week')).toBeTruthy());
    const today = mockedApiClient.getFoodLogEntriesForDate.mock.calls[0][2];
    fireEvent.press(getByTestId('diary-date-prev-week'));

    await waitFor(() => expect(getByTestId('diary-back-to-today')).toBeTruthy());
    const lastCall = mockedApiClient.getFoodLogEntriesForDate.mock.calls.at(-1)!;
    expect(lastCall[2]).not.toBe(today);
    expect(getByTestId('diary-empty-title').props.children).toMatch(/this day/i);
  });

  describe('meal plans (FR-7.5–FR-7.8)', () => {
    const PLAN: apiClient.ActiveMealPlan = {
      id: 'plan-1',
      scaleFactor: 1,
      startedOn: '2000-01-01',
      template: {
        id: 'tpl-1',
        source: 'curated',
        name: 'Lean Western',
        description: null,
        style: 'lean',
        cuisine: 'western',
        createdAt: '',
        items: [
          {
            id: 'item-oats',
            foodItemId: 'food-oats',
            mealSlot: 'breakfast',
            dayOfWeek: null,
            portionQuantity: 0.5,
            portionDescription: '100g',
            caloriesPerPortion: 379,
            proteinGPerPortion: 13.2,
            carbsGPerPortion: 67.7,
            fatGPerPortion: 6.5,
            foodName: 'Cereals, oats, regular and quick, not fortified, dry',
            sortOrder: 0,
          },
          {
            id: 'item-rice',
            foodItemId: 'food-rice',
            mealSlot: 'lunch',
            dayOfWeek: null,
            portionQuantity: 1.5,
            portionDescription: '100g',
            caloriesPerPortion: 130,
            proteinGPerPortion: 2.7,
            carbsGPerPortion: 28.2,
            fatGPerPortion: 0.3,
            foodName: 'Rice, white, long-grain, regular, enriched, cooked',
            sortOrder: 1,
          },
        ],
      },
    };

    test('AC-37: one tap logs the planned breakfast, linked to its plan item, and ticks the slot', async () => {
      mockedApiClient.getActiveMealPlan.mockResolvedValue({ data: PLAN, error: null });
      mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
      mockedApiClient.getFoodLogEntriesForDate
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValue({
          data: [
            entry({
              id: 'e-oats',
              foodItemId: 'food-oats',
              foodName: 'Oats',
              portionQuantity: 0.5,
              portionDescription: '100g',
              caloriesPerPortion: 379,
              mealTemplateItemId: 'item-oats',
            }),
          ],
          error: null,
        });
      mockedApiClient.logFoodEntries.mockResolvedValue({ data: [], error: null });

      const { getByTestId, queryByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
      await waitFor(() => expect(getByTestId('diary-today-plan')).toBeTruthy());
      expect(mockedApiClient.logFoodEntries).not.toHaveBeenCalled();
      expect(queryByTestId('diary-today-plan-breakfast-done')).toBeNull();

      fireEvent.press(getByTestId('diary-today-plan-breakfast-log'));

      await waitFor(() =>
        expect(mockedApiClient.logFoodEntries).toHaveBeenCalledWith(fakeClient, 'user-1', [
          { foodItemId: 'food-oats', mealSlot: 'breakfast', portionQuantity: 0.5, logDate: expect.any(String), mealTemplateItemId: 'item-oats' },
        ]),
      );
      await waitFor(() => expect(getByTestId('diary-today-plan-breakfast-done')).toBeTruthy());
      expect(queryByTestId('diary-today-plan-lunch-done')).toBeNull();
    });

    test('swap opens search for that slot', async () => {
      mockedApiClient.getActiveMealPlan.mockResolvedValue({ data: PLAN, error: null });
      mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
      mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [], error: null });

      const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
      await waitFor(() => expect(getByTestId('diary-today-plan-lunch-swap')).toBeTruthy());
      fireEvent.press(getByTestId('diary-today-plan-lunch-swap'));
      await waitFor(() => expect(getByTestId('food-search-screen')).toBeTruthy());
    });

    test('AC-34: a logged day can be saved as a template', async () => {
      mockedApiClient.getCurrentNutritionTargets.mockResolvedValue({ data: TARGETS, error: null });
      mockedApiClient.getFoodLogEntriesForDate.mockResolvedValue({ data: [entry()], error: null });
      mockedApiClient.saveDayAsMealTemplate.mockResolvedValue({ data: { id: 'tpl-mine' }, error: null });

      const { getByTestId } = render(<DiaryScreen client={fakeClient} userId="user-1" />);
      await waitFor(() => expect(getByTestId('diary-save-template-button')).toBeTruthy());
      fireEvent.press(getByTestId('diary-save-template-button'));
      fireEvent.changeText(getByTestId('diary-save-template-name'), 'Cut week');
      fireEvent.press(getByTestId('diary-save-template-confirm'));

      await waitFor(() =>
        expect(mockedApiClient.saveDayAsMealTemplate).toHaveBeenCalledWith(fakeClient, 'user-1', expect.any(String), 'Cut week'),
      );
      await waitFor(() => expect(getByTestId('diary-notice')).toBeTruthy());
    });
  });
});
