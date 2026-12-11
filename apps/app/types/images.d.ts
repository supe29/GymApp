// Bundled image assets resolve to a React Native image source (Metro on
// native, Expo's asset loader on web). Declared here because expo-env.d.ts
// is generated locally and not checked in, so CI would not see Expo's own.
declare module '*.jpg' {
  const source: import('react-native').ImageSourcePropType;
  export default source;
}
declare module '*.png' {
  const source: import('react-native').ImageSourcePropType;
  export default source;
}
