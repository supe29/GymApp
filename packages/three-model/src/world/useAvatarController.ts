// Phase 18 step (d): drives the avatar each frame — cross-fades between clips
// (FR-11.3) and blends the shape keys towards their targets (FR-11.4). The
// math is in avatarClips.ts; this only keeps the state and hands each frame's
// pose to the figure. `avatar.glb` will get the same hook signature, with an
// AnimationMixer behind it.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

import {
  animPose,
  initialAnimState,
  playClip,
  stepAnim,
  stepMorphs,
  type AvatarAnimState,
  type BodyMorphs,
  type Pose,
} from './avatarClips';
import type { AvatarClip } from './worldTypes';

export type ApplyAvatarFrame = (pose: Pose, morphs: BodyMorphs, clip: AvatarClip) => void;

export function useAvatarController(
  clip: AvatarClip,
  morphs: BodyMorphs,
  apply: ApplyAvatarFrame,
): void {
  const invalidate = useThree((s) => s.invalidate);
  const anim = useRef<AvatarAnimState>(initialAnimState(clip));
  const shown = useRef<BodyMorphs>(morphs);
  const target = useRef<BodyMorphs>(morphs);
  target.current = morphs;

  useEffect(() => {
    anim.current = playClip(anim.current, clip);
    // While paused (`demand`), draw at least the new clip's first frame.
    invalidate();
  }, [clip, invalidate]);

  // The first frame, before useFrame has run (and the only one while hidden).
  useEffect(() => {
    apply(animPose(anim.current), shown.current, anim.current.clip);
  }, [apply]);

  useFrame((_, delta) => {
    anim.current = stepAnim(anim.current, delta);
    shown.current = stepMorphs(shown.current, target.current, delta);
    apply(animPose(anim.current), shown.current, anim.current.clip);
  });
}
