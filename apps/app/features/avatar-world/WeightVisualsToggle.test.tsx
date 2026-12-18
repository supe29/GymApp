import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as apiClient from 'api-client';

import {
  loadAvatarSettings,
  saveAvatarBaseline,
  subscribeAvatarDataChanged,
} from './avatarSettings';
import WeightVisualsToggle, { FRESH_START_MESSAGE } from './WeightVisualsToggle';

jest.mock('api-client', () => ({
  getProfile: jest.fn(),
  getWeightEntries: jest.fn(),
}));
const api = apiClient as jest.Mocked<typeof apiClient>;

beforeEach(async () => {
  await AsyncStorage.clear();
  api.getProfile.mockResolvedValue({ data: { weight_kg: 81 } as never, error: null });
  api.getWeightEntries.mockResolvedValue({ data: [], error: null });
});

describe('WeightVisualsToggle (FR-11.5, AC-42)', () => {
  it('is on by default', async () => {
    render(<WeightVisualsToggle client={{} as never} userId="u1" />);
    expect((await screen.findByTestId('weight-visuals-switch')).props.value).toBe(true);
  });

  it('turns off without a message, and back on with a fresh baseline and the confirmation', async () => {
    await saveAvatarBaseline('u1', { weightKg: 70, date: '2026-01-01' });
    const changed = jest.fn();
    const off = subscribeAvatarDataChanged(changed);
    render(<WeightVisualsToggle client={{} as never} userId="u1" />);
    const toggle = await screen.findByTestId('weight-visuals-switch');

    await act(async () => fireEvent(toggle, 'valueChange', false));
    expect((await loadAvatarSettings('u1')).weightVisualsEnabled).toBe(false);
    expect(screen.queryByTestId('weight-visuals-message')).toBeNull();

    await act(async () =>
      fireEvent(screen.getByTestId('weight-visuals-switch'), 'valueChange', true),
    );
    await waitFor(() =>
      expect(screen.getByTestId('weight-visuals-message')).toHaveTextContent(FRESH_START_MESSAGE),
    );
    const settings = await loadAvatarSettings('u1');
    expect(settings.weightVisualsEnabled).toBe(true);
    expect(settings.baseline?.weightKg).toBe(81);
    expect(changed).toHaveBeenCalledTimes(2);
    off();
  });
});
