// Web adapter of the avatar world (@react-three/fiber), mirroring
// kingdom/web/KingdomWorld.web.tsx. It captures no input at all: the world sits
// behind the app's tabs and every touch belongs to the UI (UX-14).
import { Canvas } from '@react-three/fiber';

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
    <div
      data-testid={testID}
      aria-hidden
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <Canvas
        camera={{ fov: CAMERA_FOV, near: 0.1, far: FOG_FAR + 5 }}
        dpr={[1, 2]}
        shadows={false}
        frameloop={frameloopFor(renderMode)}
        style={{ pointerEvents: 'none' }}
      >
        <WorldScene
          zone={zone}
          reducedMotion={reducedMotion}
          backgroundColor={backgroundColor}
          accentColor={accentColor}
          bodyShape={bodyShape}
        />
      </Canvas>
    </div>
  );
}
