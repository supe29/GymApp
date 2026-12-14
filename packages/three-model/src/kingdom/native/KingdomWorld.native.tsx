// Native adapter of the kingdom diorama (expo-gl via
// @react-three/fiber/native), mirroring KingdomWorld.web.tsx. The pan
// responder only claims mostly-horizontal drags, so the Campaign's scroll
// view keeps vertical scrolling and taps reach the canvas's own events.
// UNVERIFIED like BodyModel.native.tsx until it has run on a device or
// emulator (see docs/deferred-production-checks.md).
import { Canvas } from '@react-three/fiber/native';
import { useRef } from 'react';
import { PanResponder, View } from 'react-native';

import { KINGDOM_DRAG_PIXELS_PER_TURN } from '../kingdomLayout';
import KingdomScene from '../KingdomScene';
import type { KingdomWorldProps } from '../kingdomTypes';

/** Horizontal travel (px) before a touch counts as turning the kingdom. */
const CLAIM_DRAG_PX = 8;

export default function KingdomWorld({ realms, maxStage, onSelectBuilding, reducedMotion = false, quality }: KingdomWorldProps) {
  const yawRef = useRef(0);
  const draggingRef = useRef(false);
  const lastDx = useRef(0);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > CLAIM_DRAG_PX && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        draggingRef.current = true;
        lastDx.current = 0;
      },
      onPanResponderMove: (_, g) => {
        yawRef.current -= (g.dx - lastDx.current) / KINGDOM_DRAG_PIXELS_PER_TURN;
        lastDx.current = g.dx;
      },
      onPanResponderRelease: () => {
        draggingRef.current = false;
      },
      onPanResponderTerminate: () => {
        draggingRef.current = false;
      },
    }),
  ).current;

  return (
    <View testID="kingdom-world-native-container" style={{ flex: 1 }} {...panResponder.panHandlers}>
      <Canvas camera={{ fov: 40, position: [0, 5, 9] }}>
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
    </View>
  );
}
