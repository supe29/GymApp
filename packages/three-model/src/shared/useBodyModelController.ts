// State shared verbatim by BodyModel.web.tsx and BodyModel.native.tsx: the
// interactionReducer-driven state, the imperative handle, the summary intro
// orbit hand-over and the PR burst trigger. Keeping it in one hook (rather
// than duplicated in each adapter) is what keeps the adapters "deliberately
// thin" — they only capture raw gestures and host the <Canvas>.

import { useCallback, useImperativeHandle, useRef, useState, type ForwardedRef } from 'react';

import type { BodyModelHandle, BodyModelProps } from '../BodyModelTypes';
import {
  defaultInteractionState,
  interactionReducer,
  type CameraState,
  type InteractionAction,
  type InteractionState,
} from '../interactionContract';
import { MUSCLE_REGION_IDS } from '../muscleRegions';

type ControllerProps = Pick<
  BodyModelProps,
  'onSelectionChange' | 'onInteractionStateChange' | 'introOrbit' | 'onIntroFinished'
>;

export function useBodyModelController(
  { onSelectionChange, onInteractionStateChange, introOrbit, onIntroFinished }: ControllerProps,
  ref: ForwardedRef<BodyModelHandle>,
) {
  const [state, setState] = useState<InteractionState>(defaultInteractionState());
  // The latest state, read synchronously by dispatch so the parent
  // callbacks run outside React's setState updater (calling them inside it
  // updated the parent screen mid-render).
  const stateRef = useRef(state);

  const [introActive, setIntroActive] = useState(!!introOrbit);
  const introActiveRef = useRef(!!introOrbit);
  /** The intro camera the scene last drew, so a gesture can take over from exactly there. */
  const introCameraRef = useRef<CameraState | null>(null);
  const [burstKey, setBurstKey] = useState(0);

  const endIntro = useCallback(
    (prev: InteractionState): InteractionState => {
      if (!introActiveRef.current) return prev;
      introActiveRef.current = false;
      setIntroActive(false);
      onIntroFinished?.();
      const handOver = introCameraRef.current;
      return handOver
        ? interactionReducer(prev, { type: 'setCamera', camera: handOver }, MUSCLE_REGION_IDS, Date.now())
        : prev;
    },
    [onIntroFinished],
  );

  const dispatch = useCallback(
    (action: InteractionAction) => {
      // Any input during the intro orbit cancels it at the pose shown.
      const prev = endIntro(stateRef.current);
      const next = interactionReducer(prev, action, MUSCLE_REGION_IDS, Date.now());
      stateRef.current = next;
      setState(next);
      onInteractionStateChange?.(next);
      if (action.type === 'select' && next.selection.regionId !== prev.selection.regionId) {
        onSelectionChange?.(next.selection.regionId);
      }
    },
    [endIntro, onInteractionStateChange, onSelectionChange],
  );

  /** Called by the scene when the orbit has played to its end (it ends on the default camera). */
  const finishIntro = useCallback(() => {
    introCameraRef.current = null;
    const next = endIntro(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, [endIntro]);

  useImperativeHandle(
    ref,
    () => ({
      reset: () => dispatch({ type: 'reset' }),
      showSide: (side) => dispatch({ type: 'face', side }),
      celebrate: () => setBurstKey((key) => key + 1),
    }),
    [dispatch],
  );

  return { state, dispatch, introActive, introCameraRef, finishIntro, burstKey };
}
