// Native adapter of the exercise demo figure, mirroring DemoFigure.web.tsx.
// The pan responder only claims mostly-horizontal drags (like
// KingdomWorld.native.tsx), so a vertical swipe that starts on the figure
// still scrolls the session or plan screen. Drags write straight into a ref
// the scene reads every frame, so turning the figure re-renders nothing.
// UNVERIFIED like BodyModel.native.tsx until it has run on a device or
// emulator (see docs/deferred-production-checks.md).
import { Canvas } from '@react-three/fiber/native';
import { useRef } from 'react';
import { PanResponder, View } from 'react-native';

import type { DemoFigureProps } from '../BodyModelTypes';
import { dragDeltaToRotation } from '../gestureMath';
import { interactionReducer } from '../interactionContract';
import DemoScene from '../shared/DemoScene';
import { DEMO_REGION_IDS, demoInitialState } from '../shared/demoCamera';

/** Horizontal travel (px) before a touch counts as turning the figure. */
const CLAIM_DRAG_PX = 8;

export default function DemoFigure({ clip, muscles, paused, holdPhase, variant, quality, active = true }: DemoFigureProps) {
  const stateRef = useRef(demoInitialState());
  const cameraRef = useRef(stateRef.current.camera);
  const lastDx = useRef(0);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > CLAIM_DRAG_PX && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        lastDx.current = 0;
      },
      onPanResponderMove: (_, g) => {
        // Sideways only: vertical movement is the scroll view's.
        const dx = g.dx - lastDx.current;
        lastDx.current = g.dx;
        stateRef.current = interactionReducer(
          stateRef.current,
          { type: 'rotate', ...dragDeltaToRotation(dx, 0) },
          DEMO_REGION_IDS,
          Date.now(),
        );
        cameraRef.current = stateRef.current.camera;
      },
      // Keep the figure while turning it, so a slight vertical drift doesn't hand the drag to the scroll view.
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  return (
    <View testID="demo-figure-native-container" style={{ flex: 1 }} {...panResponder.panHandlers}>
      <Canvas camera={{ fov: 45, position: [0, 1, 3] }} frameloop={active ? 'always' : 'never'}>
        <DemoScene
          cameraRef={cameraRef}
          clip={clip}
          muscles={muscles}
          paused={paused}
          holdPhase={holdPhase}
          variant={variant}
          quality={quality}
        />
      </Canvas>
    </View>
  );
}
