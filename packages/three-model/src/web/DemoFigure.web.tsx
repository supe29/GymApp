// Web adapter of the exercise demo figure. Like BodyModel.web.tsx it only
// captures raw gestures and hosts the shared scene; the figure can be
// rotated but has no selectable regions.
//
// The figure sits inside scrolling screens (workout session, plan), so on a
// phone it must not swallow vertical swipes: `touch-action: pan-y` leaves
// vertical scrolling to the browser (which then cancels our pointer), and
// only sideways drags turn the figure. Drags write straight into a ref the
// scene reads every frame, so turning the figure re-renders nothing.
import { Canvas } from '@react-three/fiber';
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';

import type { DemoFigureProps } from '../BodyModelTypes';
import { dragDeltaToRotation } from '../gestureMath';
import { interactionReducer } from '../interactionContract';
import DemoScene from '../shared/DemoScene';
import { DEMO_REGION_IDS, demoInitialState } from '../shared/demoCamera';

/**
 * Highest device pixel ratio the demo renders at. Phones report 3, which
 * is 9x the pixels of 1x for a small figure where 1.5x already looks
 * sharp; capping it keeps several demos on one screen smooth.
 */
const DEMO_MAX_DPR = 1.5;

export default function DemoFigure({ clip, muscles, paused, holdPhase, variant, quality, active = true }: DemoFigureProps) {
  const stateRef = useRef(demoInitialState());
  const cameraRef = useRef(stateRef.current.camera);
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    dragOrigin.current = { x: event.clientX, y: event.clientY };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragOrigin.current) return;
    const dx = event.clientX - dragOrigin.current.x;
    // On touch, vertical movement belongs to page scrolling; only a mouse tilts the figure.
    const dy = event.pointerType === 'mouse' ? event.clientY - dragOrigin.current.y : 0;
    dragOrigin.current = { x: event.clientX, y: event.clientY };
    stateRef.current = interactionReducer(
      stateRef.current,
      { type: 'rotate', ...dragDeltaToRotation(dx, dy) },
      DEMO_REGION_IDS,
      Date.now(),
    );
    cameraRef.current = stateRef.current.camera;
  }

  function endDrag() {
    dragOrigin.current = null;
  }

  return (
    <div
      data-testid="demo-figure-web-container"
      style={{ width: '100%', height: '100%', position: 'relative', touchAction: 'pan-y' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
    >
      <Canvas
        camera={{ fov: 45, position: [0, 1, 3] }}
        dpr={[1, DEMO_MAX_DPR]}
        frameloop={active ? 'always' : 'never'}
        style={{ touchAction: 'pan-y' }}
      >
        <DemoScene
          cameraRef={cameraRef}
          clip={clip}
          muscles={muscles}
          paused={paused}
          holdPhase={holdPhase}
          variant={variant}
          quality={quality}
          environment
        />
      </Canvas>
    </div>
  );
}
