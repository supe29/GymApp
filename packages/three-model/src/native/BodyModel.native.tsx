// Phase 4 native adapter (expo-gl, via @react-three/fiber/native, ADR-3).
// Deliberately thin, mirroring BodyModel.web.tsx's structure exactly: its
// only jobs are (a) capturing raw touch events via React Native's built-in
// PanResponder and converting them to normalized deltas via
// ../gestureMath (the *same* shared functions the web adapter uses), and
// (b) rendering the shared ../shared/BodyModelScene inside a native
// <Canvas>. All state transitions go through
// ../interactionContract's interactionReducer.
//
// UNVERIFIED IN THIS ENVIRONMENT: there is no native iOS/Android runtime
// available here (see docs/deferred-production-checks.md), so unlike the
// web adapter and the shared contract/gesture-math modules, this file's
// actual touch-to-gesture wiring has not been executed or tested. Its
// conformance to the shared contract is a structural guarantee (it calls
// the exact same interactionReducer/gestureMath functions the web adapter
// does, not a reimplementation) rather than an empirically verified one.
import { Canvas } from '@react-three/fiber/native';
import { forwardRef, useRef, useState } from 'react';
import { PanResponder, View, type GestureResponderEvent } from 'react-native';

import type { BodyModelHandle, BodyModelProps } from '../BodyModelTypes';
import { dragDeltaToRotation, pinchDeltaToZoom } from '../gestureMath';
import type { PlacedLabel } from '../regionLabels';
import BodyModelScene from '../shared/BodyModelScene';
import RegionLabelOverlay from '../shared/RegionLabelOverlay';
import { useBodyModelController } from '../shared/useBodyModelController';

function touchDistance(touches: readonly { pageX: number; pageY: number }[]): number | null {
  if (touches.length < 2) return null;
  const [a, b] = touches;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

const BodyModel = forwardRef<BodyModelHandle, BodyModelProps>(function BodyModel(
  { activeExerciseMuscles, regionIntensity, regionLabels, variant, quality, ...controllerProps },
  ref,
) {
  const { state, dispatch, introActive, introCameraRef, finishIntro, burstKey } = useBodyModelController(
    controllerProps,
    ref,
  );
  const [labels, setLabels] = useState<PlacedLabel[]>([]);
  const lastTouch = useRef<{ x: number; y: number } | null>(null);
  const lastPinchDistance = useRef<number | null>(null);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (event: GestureResponderEvent) => {
        const touches = event.nativeEvent.touches;

        if (touches.length >= 2) {
          const distance = touchDistance(touches);
          if (distance !== null) {
            if (lastPinchDistance.current !== null) {
              dispatch({
                type: 'zoom',
                deltaZoom: pinchDeltaToZoom(distance - lastPinchDistance.current),
              });
            }
            lastPinchDistance.current = distance;
          }
          lastTouch.current = null;
          return;
        }

        lastPinchDistance.current = null;
        const touch = touches[0];
        if (!touch) return;
        if (lastTouch.current) {
          const dx = touch.pageX - lastTouch.current.x;
          const dy = touch.pageY - lastTouch.current.y;
          dispatch({ type: 'rotate', ...dragDeltaToRotation(dx, dy) });
        }
        lastTouch.current = { x: touch.pageX, y: touch.pageY };
      },
      onPanResponderRelease: () => {
        lastTouch.current = null;
        lastPinchDistance.current = null;
      },
      onPanResponderTerminate: () => {
        lastTouch.current = null;
        lastPinchDistance.current = null;
      },
    }),
  ).current;

  return (
    <View testID="body-model-native-container" style={{ flex: 1 }} {...panResponder.panHandlers}>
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
          intro={{ active: introActive, cameraRef: introCameraRef, onFinished: finishIntro }}
          burstKey={burstKey}
        />
      </Canvas>
      {regionLabels ? <RegionLabelOverlay labels={labels} /> : null}
    </View>
  );
});

export default BodyModel;
