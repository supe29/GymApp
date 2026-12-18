/** @type {import('jest').Config} */
module.exports = {
  displayName: 'app',
  preset: 'jest-expo',
  rootDir: __dirname,
  // Reanimated 4.7+ / Worklets 0.13+ need their own resolver under Jest so
  // web-only modules are picked over the `.native` ones (which require a
  // native runtime and throw in JSReanimated).
  resolver: 'react-native-reanimated/jest/resolver',
  setupFiles: ['<rootDir>/jest.setup.cjs'],
};
