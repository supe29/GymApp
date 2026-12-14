// Web adapter of the kingdom diorama (@react-three/fiber). Like
// BodyModel.web.tsx it only captures raw pointer drags (horizontal drag
// turns the kingdom) and hosts the shared ../KingdomScene in a <Canvas>.
// No wheel handling, so the page around it still scrolls.
import { Canvas } from '@react-three/fiber';
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

import { KINGDOM_DRAG_PIXELS_PER_TURN } from '../kingdomLayout';
import KingdomScene from '../KingdomScene';
import type { KingdomWorldProps } from '../kingdomTypes';

export default function KingdomWorld({ realms, maxStage, onSelectBuilding, reducedMotion = false, quality }: KingdomWorldProps) {
  const yawRef = useRef(0);
  const draggingRef = useRef(false);
  const lastX = useRef<number | null>(null);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    lastX.current = event.clientX;
    draggingRef.current = true;
  }
  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (lastX.current === null) return;
    yawRef.current -= (event.clientX - lastX.current) / KINGDOM_DRAG_PIXELS_PER_TURN;
    lastX.current = event.clientX;
  }
  function endDrag() {
    lastX.current = null;
    draggingRef.current = false;
  }

  return (
    <div
      data-testid="kingdom-world-web-container"
      style={{ width: '100%', height: '100%', position: 'relative', cursor: 'grab', touchAction: 'pan-y' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
    >
      <Canvas camera={{ fov: 40, position: [0, 5, 9] }} dpr={[1, 2]}>
        <KingdomScene
          realms={realms}
          maxStage={maxStage}
          onSelectBuilding={onSelectBuilding}
          reducedMotion={reducedMotion}
          quality={quality}
          yawRef={yawRef}
          draggingRef={draggingRef}
        />
      </Canvas>
    </div>
  );
}
