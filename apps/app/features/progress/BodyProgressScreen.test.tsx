import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as apiClient from 'api-client';

import BodyProgressScreen from './BodyProgressScreen';

jest.mock('api-client', () => ({
  getWorkoutSessionsForDay: jest.fn(),
  getPlannedSessionById: jest.fn(),
  getCurrentPlan: jest.fn(),
  getProfile: jest.fn(),
  getMuscleKeysForExercises: jest.fn(),
  listMuscleGroups: jest.fn(),
  getWorkoutSessionHistory: jest.fn(),
  getScheduleAdjustments: jest.fn(),
}));

const mockedApiClient = apiClient as jest.Mocked<typeof apiClient>;
const fakeClient = {} as never;
// Wednesday 11 Nov 2026, 15:00 local.
const now = () => new Date(2026, 10, 11, 15, 0, 0);

function session(id: string, plannedSessionId: string | null, exerciseSets: Record<string, number>, startedAt = '2026-11-11T09:00:00.000Z') {
  return {
    session: {
      id,
      userId: 'user-1',
      plannedSessionId,
      workoutPlanId: plannedSessionId ? 'plan-1' : null,
      status: 'completed',
      startedAt,
      completedAt: '2026-11-11T10:00:00.000Z',
    },
    exerciseNames: {},
    setLogs: Object.entries(exerciseSets).flatMap(([exerciseId, n]) =>
      Array.from({ length: n }, (_, i) => ({
        id: `${id}-${exerciseId}-${i}`,
        workoutSessionId: id,
        exerciseId,
        setIndex: i + 1,
        weightKg: 50,
        reps: 10,
        rpe: null,
        loggedAt: '2026-11-11T09:10:00.000Z',
      })),
    ),
  } as never;
}

function prescribed(exerciseId: string, targetSets: number) {
  return {
    id: `pse-${exerciseId}`,
    exerciseId,
    exerciseName: exerciseId,
    orderIndex: 0,
    targetSets,
    targetRepsMin: 8,
    targetRepsMax: 12,
    targetWeightKg: null,
    intensityNote: null,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedApiClient.listMuscleGroups.mockResolvedValue({
    data: [
      { id: 'm1', key: 'chest', display_name: 'Chest' },
      { id: 'm2', key: 'triceps', display_name: 'Triceps' },
      { id: 'm3', key: 'biceps', display_name: 'Biceps' },
    ] as never,
    error: null,
  });
  mockedApiClient.getMuscleKeysForExercises.mockResolvedValue({
    data: new Map([
      ['bench', { primary: ['chest'], secondary: ['triceps'] }],
      ['pushdown', { primary: ['triceps'], secondary: [] }],
      ['curl', { primary: ['biceps'], secondary: [] }],
    ]),
    error: null,
  });
  mockedApiClient.getCurrentPlan.mockResolvedValue({ data: null, error: null });
  mockedApiClient.getProfile.mockResolvedValue({ data: null, error: null });
});

describe('BodyProgressScreen (FR-8.5/AC-20)', () => {
  test('AC-20: a partly done planned day shows per-muscle done/planned/left and the overall percent', async () => {
    mockedApiClient.getWorkoutSessionsForDay.mockResolvedValue({ data: [session('s1', 'push-day', { bench: 2 })], error: null });
    mockedApiClient.getPlannedSessionById.mockResolvedValue({
      data: { id: 'push-day', workoutPlanId: 'plan-1', dayOrder: 1, name: 'Push', exercises: [prescribed('bench', 4), prescribed('pushdown', 3)] },
      error: null,
    });

    const { getByTestId, getByText } = render(<BodyProgressScreen client={fakeClient} userId="user-1" now={now} />);

    // planned: chest 4, triceps 3 + 2 = 5 (total 9); done toward plan: chest 2 + triceps 1 = 3 -> 33%
    await waitFor(() => expect(getByTestId('body-progress-headline').props.children).toBe("33% of today's planned work done"));
    expect(getByTestId('body-progress-muscle-chest-detail').props.children).toBe('2 / 4 sets · 2 left');
    expect(getByTestId('body-progress-muscle-triceps-detail').props.children).toBe('1 / 5 sets · 4 left');
    expect(getByText('Plan: Push')).toBeTruthy();
    expect(getByTestId('mock-body-model').props.regionLabels).toEqual({ chest: 'Chest 50%', triceps: 'Triceps 20%' });

    const [, userId, startIso, endIso] = mockedApiClient.getWorkoutSessionsForDay.mock.calls[0];
    expect(userId).toBe('user-1');
    expect(new Date(startIso).getTime()).toBe(new Date(2026, 10, 11).getTime());
    expect(new Date(endIso).getTime()).toBe(new Date(2026, 10, 12).getTime());
  });

  test('flags work outside the plan as "Also worked"', async () => {
    mockedApiClient.getWorkoutSessionsForDay.mockResolvedValue({
      data: [session('s1', 'push-day', { pushdown: 3 }), session('s2', null, { curl: 2 })],
      error: null,
    });
    mockedApiClient.getPlannedSessionById.mockResolvedValue({
      data: { id: 'push-day', workoutPlanId: 'plan-1', dayOrder: 1, name: 'Push', exercises: [prescribed('pushdown', 3)] },
      error: null,
    });

    const { getByTestId, getByText } = render(<BodyProgressScreen client={fakeClient} userId="user-1" now={now} />);

    await waitFor(() => expect(getByTestId('body-progress-headline').props.children).toBe("100% of today's planned work done"));
    expect(getByText('Every target done')).toBeTruthy();
    expect(getByTestId('body-progress-extras')).toBeTruthy();
    expect(getByTestId('body-progress-muscle-biceps-detail').props.children).toBe('2 sets');
    expect(getByTestId('mock-body-model').props.regionLabels).toEqual({ triceps: 'Triceps ✓', biceps: 'Biceps 2 sets' });
  });

  test('a rest day with no plan shows only what was done, with no percent', async () => {
    mockedApiClient.getWorkoutSessionsForDay.mockResolvedValue({ data: [session('s1', null, { curl: 3 })], error: null });

    const { getByTestId, queryByTestId } = render(<BodyProgressScreen client={fakeClient} userId="user-1" now={now} />);

    await waitFor(() => expect(getByTestId('body-progress-headline').props.children).toBe('Rest day. Here is what you did.'));
    expect(queryByTestId('body-progress-targeted')).toBeNull();
    expect(getByTestId('body-progress-muscle-biceps-detail').props.children).toBe('3 sets');
  });

  test('steps back to an earlier day and cannot go past today', async () => {
    mockedApiClient.getWorkoutSessionsForDay.mockResolvedValue({ data: [], error: null });

    const { getByTestId } = render(<BodyProgressScreen client={fakeClient} userId="user-1" now={now} />);
    await waitFor(() => expect(getByTestId('body-progress-headline').props.children).toBe('Rest day. Nothing planned today.'));
    expect(getByTestId('body-progress-date').props.children).toBe('Today');

    fireEvent.press(getByTestId('body-progress-next-day'));
    expect(getByTestId('body-progress-date').props.children).toBe('Today');

    fireEvent.press(getByTestId('body-progress-prev-day'));
    await waitFor(() => expect(getByTestId('body-progress-date').props.children).toBe('Yesterday'));
    await waitFor(() => expect(mockedApiClient.getWorkoutSessionsForDay).toHaveBeenCalledTimes(2));
    const [, , startIso] = mockedApiClient.getWorkoutSessionsForDay.mock.calls[1];
    expect(new Date(startIso).getTime()).toBe(new Date(2026, 10, 10).getTime());
  });

  test('shows an error when the day cannot be loaded', async () => {
    mockedApiClient.getWorkoutSessionsForDay.mockResolvedValue({ data: null, error: 'Network down' });

    const { getByTestId } = render(<BodyProgressScreen client={fakeClient} userId="user-1" now={now} />);

    await waitFor(() => expect(getByTestId('body-progress-error').props.children).toBe('Network down'));
  });
});

describe('BodyProgressScreen week mode (FR-8.6/AC-31)', () => {
  const pushDay = {
    data: { id: 'push-day', workoutPlanId: 'plan-1', dayOrder: 1, name: 'Push', exercises: [prescribed('bench', 4), prescribed('pushdown', 3)] },
    error: null,
  };
  const monday = new Date(2026, 10, 9, 10).toISOString();
  const wednesday = new Date(2026, 10, 11, 10).toISOString();

  test('AC-31: sums each day target against the week logged work, with a per-day strip', async () => {
    mockedApiClient.getWorkoutSessionsForDay.mockImplementation(async (_c, _u, startIso) =>
      new Date(startIso).getTime() === new Date(2026, 10, 9).getTime()
        ? { data: [session('s1', 'push-day', { bench: 4 }, monday), session('s2', 'push-day', { bench: 2 }, wednesday)], error: null }
        : { data: [], error: null },
    );
    mockedApiClient.getPlannedSessionById.mockResolvedValue(pushDay as never);

    const { getByTestId } = render(<BodyProgressScreen client={fakeClient} userId="user-1" now={now} />);
    await waitFor(() => expect(getByTestId('body-progress-headline')).toBeTruthy());

    fireEvent.press(getByTestId('body-progress-mode-week'));
    expect(getByTestId('body-progress-date').props.children).toBe('This week');
    // planned: 2 x (chest 4, triceps 5) = 18; done: chest 6, triceps 3 = 9 -> 50%
    await waitFor(() => expect(getByTestId('body-progress-headline').props.children).toBe("50% of this week's planned work done"));
    expect(getByTestId('body-progress-muscle-chest-detail').props.children).toBe('6 / 8 sets · 2 left');
    expect(getByTestId('body-progress-week-day-2026-11-09-value').props.children).toBe('67%');
    expect(getByTestId('body-progress-week-day-2026-11-11-value').props.children).toBe('33%');
    expect(getByTestId('body-progress-week-day-2026-11-10-value').props.children).toBe('rest');

    const weekCall = mockedApiClient.getWorkoutSessionsForDay.mock.calls.at(-1)!;
    expect(new Date(weekCall[2]).getTime()).toBe(new Date(2026, 10, 9).getTime());
    expect(new Date(weekCall[3]).getTime()).toBe(new Date(2026, 10, 16).getTime());

    fireEvent.press(getByTestId('body-progress-week-day-2026-11-09'));
    await waitFor(() => expect(getByTestId('body-progress-date').props.children).not.toBe('This week'));
    expect(getByTestId('body-progress-mode-day').props.accessibilityState.selected).toBe(true);
    const dayCall = mockedApiClient.getWorkoutSessionsForDay.mock.calls.at(-1)!;
    expect(new Date(dayCall[2]).getTime()).toBe(new Date(2026, 10, 9).getTime());
  });

  test('steps back a week and cannot go past this week', async () => {
    mockedApiClient.getWorkoutSessionsForDay.mockResolvedValue({ data: [], error: null });

    const { getByTestId } = render(<BodyProgressScreen client={fakeClient} userId="user-1" now={now} />);
    fireEvent.press(getByTestId('body-progress-mode-week'));
    await waitFor(() => expect(getByTestId('body-progress-headline').props.children).toBe('Nothing planned this week.'));

    fireEvent.press(getByTestId('body-progress-next-week'));
    expect(getByTestId('body-progress-date').props.children).toBe('This week');

    fireEvent.press(getByTestId('body-progress-prev-week'));
    await waitFor(() => expect(getByTestId('body-progress-date').props.children).toBe('Last week'));
    await waitFor(() => expect(getByTestId('body-progress-headline').props.children).toBe('Nothing planned or logged this week.'));
    const [, , startIso] = mockedApiClient.getWorkoutSessionsForDay.mock.calls.at(-1)!;
    expect(new Date(startIso).getTime()).toBe(new Date(2026, 10, 2).getTime());

    fireEvent.press(getByTestId('body-progress-mode-day'));
    await waitFor(() => expect(getByTestId('body-progress-prev-day')).toBeTruthy());
    const [, , dayStart] = mockedApiClient.getWorkoutSessionsForDay.mock.calls.at(-1)!;
    expect(new Date(dayStart).getTime()).toBe(new Date(2026, 10, 2).getTime());
  });
});
