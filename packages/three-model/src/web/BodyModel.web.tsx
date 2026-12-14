// Phase 4 web adapter (@react-three/fiber, ADR-3). Deliberately thin: its
// only jobs are (a) capturing raw DOM pointer/wheel events and converting
// them to normalized deltas via ../gestureMath, and (b) rendering the
// shared ../shared/BodyModelScene inside a web <Canvas>. All state
// transitions go through ../interactionContract's interactionReducer —
// this file contains no camera or hit-testing math of its own.
import { Canvas } from '@react-three/fiber';
import {
  forwardRef,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';

import type { BodyModelHandle, BodyModelProps } from '../BodyModelTypes';
import { dragDeltaToRotation, wheelDeltaToZoom } from '../gestureMath';
import type { PlacedLabel } from '../regionLabels';
import BodyModelScene from '../shared/BodyModelScene';
import RegionLabelOverlay from '../shared/RegionLabelOverlay';
import { useBodyModelController } from '../shared/useBodyModelController';

const BodyModel = forwardRef<BodyModelHandle, BodyModelProps>(function BodyModel(
  { activeExerciseMuscles, regionIntensity, regionLabels, variant, quality, ...controllerProps },
  ref,
) {
  const { state, dispatch, introActive, introCameraRef, finishIntro, burstKey } = useBodyModelController(
    controllerProps,
    ref,
  );
  const [labels, setLabels] = useState<PlacedLabel[]>([]);
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    dragOrigin.current = { x: event.clientX, y: event.clientY };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragOrigin.current) return;
    const dx = event.clientX - dragOrigin.current.x;
    const dy = event.clientY - dragOrigin.current.y;
    dragOrigin.current = { x: event.clientX, y: event.clientY };
    dispatch({ type: 'rotate', ...dragDeltaToRotation(dx, dy) });
  }

  function endDrag() {
    dragOrigin.current = null;
  }

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    dispatch({ type: 'zoom', deltaZoom: wheelDeltaToZoom(event.deltaY) });
  }

  return (
    <div
      data-testid="body-model-web-container"
      // pan-y: a vertical swipe on a phone still scrolls the screen around the
      // model; sideways drags turn it without the browser fighting the gesture.
      style={{ width: '100%', height: '100%', position: 'relative', touchAction: 'pan-y' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
      onWheel={handleWheel}
    >
      <Canvas camera={{ fov: 45, position: [0, 1, 3] }}>
        <BodyModelScene
          state={state}
          onRegionTap={(regionId) => dispatch({ type: 'select', regionId })}
          activeExerciseMuscles={activeExerciseMuscles}
          regionIntensity={regionIntensity}
          regionLabels={regionLabels}
          onLabelLayout={setLabels}
          variant={variant}
          quality={quality}
          environment
          intro={{ active: introActive, cameraRef: introCameraRef, onFinished: finishIntro }}
          burstKey={burstKey}
        />
      </Canvas>
      {regionLabels ? <RegionLabelOverlay labels={labels} /> : null}
    </div>
  );
});

export default BodyModel;
