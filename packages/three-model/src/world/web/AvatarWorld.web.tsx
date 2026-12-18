// Web adapter of the avatar world (@react-three/fiber), mirroring
// kingdom/web/KingdomWorld.web.tsx. It captures no input at all: the world sits
// behind the app's tabs and every touch belongs to the UI (UX-14).
import { Canvas } from '@react-three/fiber';

import WorldScene from '../WorldScene';
import { frameloopFor, type AvatarWorldProps } from '../worldTypes';

export default function AvatarWorld({
  zone,
  renderMode,
  reducedMotion = false,
  testID,
}: AvatarWorldProps) {
  return (
    <div
      data-testid={testID}
      aria-hidden
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <Canvas
        camera={{ fov: 45, near: 0.1, far: 80 }}
        dpr={[1, 2]}
        shadows={false}
        frameloop={frameloopFor(renderMode)}
        style={{ pointerEvents: 'none' }}
      >
        <WorldScene zone={zone} reducedMotion={reducedMotion} />
      </Canvas>
    </div>
  );
}
