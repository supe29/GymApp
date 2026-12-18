// Native adapter of the avatar world (expo-gl via @react-three/fiber/native),
// mirroring AvatarWorld.web.tsx. No pan responder: the world takes no touches
// (UX-14). UNVERIFIED like the other native adapters until it has run on a
// device or emulator (see docs/deferred-production-checks.md).
//
// NFR-9's pixel-ratio cap (at most 2) applies on web only: expo-gl always
// renders at the device's own pixel ratio, and R3F native has no `dpr` prop.
import { Canvas } from '@react-three/fiber/native';
import { View } from 'react-native';

import WorldScene from '../WorldScene';
import { CAMERA_FOV, FOG_FAR } from '../worldLayout';
import { frameloopFor, type AvatarWorldProps } from '../worldTypes';

export default function AvatarWorld({
  zone,
  renderMode,
  reducedMotion = false,
  backgroundColor,
  accentColor,
  bodyShape,
  testID,
}: AvatarWorldProps) {
  return (
    <View testID={testID} style={{ flex: 1 }} pointerEvents="none">
      <Canvas
        camera={{ fov: CAMERA_FOV, near: 0.1, far: FOG_FAR + 5 }}
        shadows={false}
        frameloop={frameloopFor(renderMode)}
      >
        <WorldScene
          zone={zone}
          reducedMotion={reducedMotion}
          backgroundColor={backgroundColor}
          accentColor={accentColor}
          bodyShape={bodyShape}
        />
      </Canvas>
    </View>
  );
}
