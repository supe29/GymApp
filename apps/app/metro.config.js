// Metro config for the Expo app in this npm-workspaces monorepo.
//
// Since Expo SDK 52, `expo/metro-config` detects workspaces automatically
// (watchFolders, nodeModulesPaths). The old manual setup, including
// `disableHierarchicalLookup = true`, overrode that and let Metro pick a
// different React Native copy depending on which node_modules it searched
// first. Leave resolution to Expo. Root `overrides` in /package.json keep a
// single copy of react-native/react/react-dom installed.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The 3D muscle model (packages/three-model) loads a vendored glTF binary
// asset. It is not in Expo's default assetExts, so GLTFLoader's require() of it
// would otherwise be treated as a JS module and fail to bundle.
config.resolver.assetExts = [...config.resolver.assetExts, 'glb', 'gltf'];

// three.js r186's CommonJS build (three.cjs) calls process.emitWarning() as
// soon as it loads. React Native's `process` shim has no emitWarning, so on
// iOS/Android the app crashed at startup with "[runtime not ready]: TypeError:
// undefined is not a function". `@react-three/fiber/native` loads three via
// require(), which picks three.cjs, while our code uses import (three.module.js),
// so the bundle also held two separate THREE copies. Point every bare `three`
// import at the ES module build: one copy, and no CJS-only warning code.
// three's "exports" map hides ./build/* and ./package.json, so resolve the
// package (Node gives build/three.cjs) and take its sibling ES module build.
const threeModuleEntry = path.join(
  path.dirname(require.resolve('three', { paths: [__dirname] })),
  'three.module.js',
);
const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') {
    return { type: 'sourceFile', filePath: threeModuleEntry };
  }
  return (upstreamResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
