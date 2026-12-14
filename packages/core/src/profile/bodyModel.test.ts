import { resolveBodyModel } from './bodyModel';

describe('resolveBodyModel (FR-4.5)', () => {
  test.each([
    ['male', 'male'],
    ['female', 'female'],
    ['prefer_not_to_say', 'male'],
  ] as const)('with no choice, %s gets the %s body', (sex, body) => {
    expect(resolveBodyModel(sex, null)).toBe(body);
    expect(resolveBodyModel(sex, undefined)).toBe(body);
  });

  test.each(['male', 'female', 'prefer_not_to_say'] as const)(
    'an explicit choice wins for %s',
    (sex) => {
      expect(resolveBodyModel(sex, 'female')).toBe('female');
      expect(resolveBodyModel(sex, 'male')).toBe('male');
    },
  );
});
