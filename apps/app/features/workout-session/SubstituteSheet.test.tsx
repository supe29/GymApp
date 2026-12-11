import { fireEvent, render } from '@testing-library/react-native';
import type { ExerciseWithTags } from 'core';

import SubstituteSheet from './SubstituteSheet';

const exercise = (id: string, name: string, extra: Partial<ExerciseWithTags> = {}): ExerciseWithTags => ({
  id,
  name,
  instructions: null,
  difficulty: 'beginner',
  primaryMuscleKeys: ['chest'],
  secondaryMuscleKeys: ['triceps'],
  requiredEquipmentKeys: ['dumbbell'],
  ...extra,
});

const candidates = [
  exercise('ex-a', 'Dumbbell Bench Press'),
  exercise('ex-b', 'Pushups', { requiredEquipmentKeys: [] }),
  exercise('ex-c', 'Dumbbell Flyes'),
  exercise('ex-d', 'Cable Crossover', { requiredEquipmentKeys: ['cable_machine'] }),
];

function renderSheet(props: Partial<Parameters<typeof SubstituteSheet>[0]> = {}) {
  const onSelect = jest.fn();
  const onClose = jest.fn();
  const utils = render(
    <SubstituteSheet
      visible
      slotId="pse-1"
      exerciseName="Barbell Bench Press"
      candidates={candidates}
      onSelect={onSelect}
      onClose={onClose}
      {...props}
    />,
  );
  return { ...utils, onSelect, onClose };
}

describe('SubstituteSheet (FR-5.3)', () => {
  test('shows one card per alternative, with its muscles and equipment', () => {
    const { getByTestId, getByText, getAllByText } = renderSheet();
    expect(getByTestId('session-slot-pse-1-substitute-options')).toBeTruthy();
    expect(getByText('Replace Barbell Bench Press')).toBeTruthy();
    for (const c of candidates) expect(getByTestId(`session-slot-pse-1-substitute-card-${c.id}`)).toBeTruthy();
    expect(getAllByText('Chest').length).toBeGreaterThan(0);
    expect(getByText('No equipment')).toBeTruthy();
    expect(getByText('Cable Machine')).toBeTruthy();
    expect(getByTestId('session-slot-pse-1-substitute-counter').props.children).toBe('1 / 4');
  });

  test('only the card in view and its neighbour run a live demo; the rest are stills', () => {
    const { getByTestId, queryByTestId, getAllByTestId } = renderSheet();
    expect(getByTestId('session-slot-pse-1-substitute-demo-ex-a')).toBeTruthy();
    expect(getByTestId('session-slot-pse-1-substitute-demo-ex-b')).toBeTruthy();
    expect(queryByTestId('session-slot-pse-1-substitute-demo-ex-c')).toBeNull();
    expect(getByTestId('session-slot-pse-1-substitute-demo-ex-c-still')).toBeTruthy();
    expect(getAllByTestId('mock-demo-figure')).toHaveLength(2);
  });

  test('tapping a card further along brings it into view and starts its demo', () => {
    const { getByTestId, queryByTestId } = renderSheet();
    fireEvent.press(getByTestId('session-slot-pse-1-substitute-card-ex-c'));
    expect(getByTestId('session-slot-pse-1-substitute-counter').props.children).toBe('3 / 4');
    expect(getByTestId('session-slot-pse-1-substitute-demo-ex-c')).toBeTruthy();
    expect(getByTestId('session-slot-pse-1-substitute-demo-ex-d')).toBeTruthy();
    expect(queryByTestId('session-slot-pse-1-substitute-demo-ex-a')).toBeNull();
  });

  test('"Swap in" picks that exercise', () => {
    const { getByTestId, onSelect } = renderSheet();
    fireEvent.press(getByTestId('session-slot-pse-1-substitute-option-ex-b'));
    expect(onSelect).toHaveBeenCalledWith(candidates[1]);
  });

  test('closes from the close button and the backdrop', () => {
    const { getByTestId, onClose } = renderSheet();
    fireEvent.press(getByTestId('session-slot-pse-1-substitute-close'));
    // The sheet is the accessibility modal, so the backdrop is hidden from screen readers (they use Close).
    fireEvent.press(getByTestId('session-slot-pse-1-substitute-backdrop', { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test('says so when there are no alternatives', () => {
    const { getByTestId, queryByTestId } = renderSheet({ candidates: [] });
    expect(getByTestId('session-slot-pse-1-substitute-empty')).toBeTruthy();
    expect(queryByTestId('mock-demo-figure')).toBeNull();
  });

  test('renders nothing while hidden', () => {
    const { queryByTestId } = renderSheet({ visible: false });
    expect(queryByTestId('session-slot-pse-1-substitute-options')).toBeNull();
  });
});
