import { act, render, waitFor } from '@testing-library/react-native';
import * as apiClient from 'api-client';
import { Text } from 'react-native';

import { BodyVariantProvider, useBodyVariant, useRefreshBodyVariant } from './BodyVariantContext';

jest.mock('api-client', () => ({ getProfile: jest.fn() }));

const mockedApiClient = apiClient as jest.Mocked<typeof apiClient>;
const fakeClient = {} as never;

let refresh: () => void = () => {};
function Probe() {
  refresh = useRefreshBodyVariant();
  return <Text testID="variant">{useBodyVariant()}</Text>;
}

function profile(biological_sex: string, body_model: string | null) {
  return { data: { biological_sex, body_model } as never, error: null };
}

describe('BodyVariantContext (FR-4.5)', () => {
  afterEach(() => jest.clearAllMocks());

  test('outside a provider, the male body', () => {
    expect(render(<Probe />).getByTestId('variant').props.children).toBe('male');
  });

  test('follows biological sex when no body is chosen', async () => {
    mockedApiClient.getProfile.mockResolvedValue(profile('female', null));
    const { getByTestId } = render(
      <BodyVariantProvider client={fakeClient} userId="u">
        <Probe />
      </BodyVariantProvider>,
    );
    await waitFor(() => expect(getByTestId('variant').props.children).toBe('female'));
  });

  test('refresh picks up a changed choice', async () => {
    mockedApiClient.getProfile.mockResolvedValue(profile('female', null));
    const { getByTestId } = render(
      <BodyVariantProvider client={fakeClient} userId="u">
        <Probe />
      </BodyVariantProvider>,
    );
    await waitFor(() => expect(getByTestId('variant').props.children).toBe('female'));

    mockedApiClient.getProfile.mockResolvedValue(profile('female', 'male'));
    act(() => refresh());
    await waitFor(() => expect(getByTestId('variant').props.children).toBe('male'));
  });
});
