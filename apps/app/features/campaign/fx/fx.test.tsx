import { render } from '@testing-library/react-native';
import type { LedgerEntry } from 'core';
import * as Haptics from 'expo-haptics';
import { useReducedMotion } from 'react-native-reanimated';

import BuildingDetailScreen from '../BuildingDetailScreen';
import { award, makeView } from '../testFixtures';
import AmbientParticles from './AmbientParticles';
import Celebration from './Celebration';

const reducedMotion = useReducedMotion as jest.Mock;

afterEach(() => {
  reducedMotion.mockReturnValue(false);
  jest.clearAllMocks();
});

describe('reduced motion (NFR-5)', () => {
  test('ambient particles render only when motion is allowed', () => {
    const { queryByTestId, rerender } = render(<AmbientParticles preset="emberforge" />);
    expect(queryByTestId('campaign-particles-emberforge')).toBeTruthy();
    reducedMotion.mockReturnValue(true);
    rerender(<AmbientParticles preset="skyreach" />);
    expect(queryByTestId('campaign-particles-skyreach')).toBeNull();
  });

  test('a celebration still announces the moment, without its burst', () => {
    reducedMotion.mockReturnValue(true);
    const { getByText, queryByTestId } = render(<Celebration title="Victory!" />);
    expect(getByText('Victory!')).toBeTruthy();
    expect(queryByTestId('campaign-particles-celebration')).toBeNull();
  });
});

describe('upgrade feedback', () => {
  const spend = (resource: LedgerEntry['resource'], amount: number): LedgerEntry => ({
    kind: 'spend',
    resource,
    amount: -amount,
    sourceType: 'building',
    sourceRef: 'ember_forge',
    awardDate: '2026-11-11',
    buildingKey: 'ember_forge',
    targetStage: 1,
  });

  test('celebrates with one success haptic only once the saved stage arrives', () => {
    const before = [award('energy', 40), award('stone_emberforge', 12)];
    const { queryByTestId, rerender } = render(<BuildingDetailScreen view={makeView(before)} buildingKey="ember_forge" onUpgrade={jest.fn()} />);
    expect(queryByTestId('campaign-celebration')).toBeNull();
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();

    const after = [...before, spend('energy', 40), spend('stone_emberforge', 12)];
    rerender(<BuildingDetailScreen view={makeView(after)} buildingKey="ember_forge" onUpgrade={jest.fn()} />);
    expect(queryByTestId('campaign-celebration')).toBeTruthy();
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });
});
