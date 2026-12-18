import { registerRootComponent } from 'expo';
import { LogBox } from 'react-native';

// Noise from libraries, not from our code: @react-three/fiber still creates a
// THREE.Clock for every Canvas (three r186 deprecated it), and expo-gl doesn't
// implement some WebGL options three.js sets. Neither affects rendering, and
// each one put a warning toast over the app in development.
LogBox.ignoreLogs([
  'THREE.Clock: This module has been deprecated',
  'THREE.WebGLRenderer: EXT_color_buffer_float extension not supported',
]);

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
