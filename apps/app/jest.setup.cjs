jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The real 3D renderers pull in ESM-only three.js modules jest can't parse.
// Screens that embed a demo figure or body model get this inert stand-in;
// a test file's own jest.mock('three-model', ...) still takes precedence.
jest.mock('three-model', () => {
  const react = require('react');
  const rn = require('react-native');
  return {
    DemoFigure: (props) =>
      react.createElement(rn.View, { testID: 'mock-demo-figure', clip: props.clip, paused: props.paused, muscles: props.muscles }),
    // Tests read realms/stages from the props and call onSelectBuilding directly.
    KingdomWorld: (props) =>
      react.createElement(rn.View, {
        testID: 'mock-kingdom-world',
        realms: props.realms,
        maxStage: props.maxStage,
        onSelectBuilding: props.onSelectBuilding,
      }),
    BodyModel: react.forwardRef((props, ref) => {
      react.useImperativeHandle(ref, () => ({ reset: () => {}, showSide: () => {}, celebrate: () => {} }));
      // introOrbit/onIntroFinished pass through so tests can play the intro's end.
      return react.createElement(rn.View, {
        testID: 'mock-body-model',
        regionLabels: props.regionLabels,
        regionIntensity: props.regionIntensity,
        introOrbit: props.introOrbit,
        onIntroFinished: props.onIntroFinished,
      });
    }),
  };
});

// Reanimated 4 / worklets need a native runtime; jest gets their official mocks
// (animations jump to their end values, layout animations are inert).
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
// The mock lacks useReducedMotion; tests can flip it with mockReturnValue(true).
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  return { ...mock, useReducedMotion: jest.fn(() => false) };
});

// Haptics are a native-only nicety; tests can assert on the calls.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy', Soft: 'soft', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
