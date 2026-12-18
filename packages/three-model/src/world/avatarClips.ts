// Phase 18 step (d), FR-11.1 / FR-11.3: the placeholder avatar's clips and
// cross-fades, as pure math so both renderers animate the same way and it is
// unit-tested. A clip is a function of time giving joint angles (a `Pose`);
// `avatar.glb` will replace these with Mixamo clips of the same names, played
// through an AnimationMixer with the same cross-fade length.
//
// The figure faces local +z, y up. Angles are radians about the joint's x axis
// (positive tips the limb backwards, negative swings it forward) except the
// `*Out` angles, which raise an arm sideways, away from the body.

import type { AvatarClip } from './worldTypes';

export const JOINTS = [
  'hipsDrop', // metres the hips sink below standing height
  'hipsBack', // metres the hips move back (-z), keeping the feet planted in a squat
  'spine', // forward lean of the torso
  'neck', // head nod (positive looks down)
  'lShoulder',
  'lShoulderOut',
  'lElbow',
  'rShoulder',
  'rShoulderOut',
  'rElbow',
  'lHip',
  'lKnee',
  'rHip',
  'rKnee',
] as const;
export type Joint = (typeof JOINTS)[number];
export type Pose = Record<Joint, number>;

/** Body proportions (metres) of the placeholder figure, about 1.75 m tall. */
export const BODY = {
  thigh: 0.45,
  shin: 0.43,
  /** Ankle to floor. */
  foot: 0.07,
  torso: 0.55,
  upperArm: 0.3,
  forearm: 0.27,
  headRadius: 0.12,
  shoulderHalfWidth: 0.2,
  hipHalfWidth: 0.1,
} as const;

/** Standing hip height above the floor. */
export const HIP_HEIGHT = BODY.thigh + BODY.shin + BODY.foot;

/** FR-11.3: how long a clip change blends from the old pose to the new clip. */
export const CLIP_FADE_SECONDS = 0.4;
/** A frame longer than this (after a pause) counts as this long, as for the camera. */
const MAX_DELTA = 0.1;

export const REST_POSE: Pose = Object.fromEntries(JOINTS.map((j) => [j, 0])) as Pose;

const TAU = Math.PI * 2;
/** 0 → 1 → 0 over one period, smooth at both ends. */
function cycle(t: number, period: number): number {
  return (1 - Math.cos((TAU * t) / period)) / 2;
}

/**
 * Leg angles for a squat of `depth` 0..1. The thigh swings forward, the shin
 * leans forward a little, and the hips drop and move back so the feet stay
 * planted under the figure.
 */
function squatLegs(
  depth: number,
): Pick<Pose, 'hipsDrop' | 'hipsBack' | 'lHip' | 'lKnee' | 'rHip' | 'rKnee'> {
  const thigh = 1.45 * depth; // thigh angle from vertical, forward
  const shin = 0.45 * depth; // shin angle from vertical, forward
  const hipHeight = BODY.thigh * Math.cos(thigh) + BODY.shin * Math.cos(shin) + BODY.foot;
  const ankleForward = BODY.thigh * Math.sin(thigh) - BODY.shin * Math.sin(shin);
  return {
    hipsDrop: HIP_HEIGHT - hipHeight,
    hipsBack: ankleForward,
    lHip: -thigh,
    rHip: -thigh,
    // The knee bends back by the difference, so the shin ends at `shin` forward.
    lKnee: thigh - shin,
    rKnee: thigh - shin,
  };
}

/** Joint angles of `clip` at `t` seconds into it. */
export function clipPose(clip: AvatarClip, t: number): Pose {
  switch (clip) {
    case 'Squat': {
      // One rep every 2.4 s; arms reach forward for balance at the bottom.
      const depth = cycle(t, 2.4);
      return {
        ...REST_POSE,
        ...squatLegs(depth),
        spine: 0.55 * depth,
        neck: -0.25 * depth,
        lShoulder: -0.25 - 1.15 * depth,
        rShoulder: -0.25 - 1.15 * depth,
        lShoulderOut: 0.08,
        rShoulderOut: 0.08,
        lElbow: -0.15,
        rElbow: -0.15,
      };
    }
    case 'Write': {
      // Left forearm holds a clipboard level; the right hand scribbles on it.
      const scribble = Math.sin(TAU * 2.2 * t);
      const line = Math.sin(TAU * 0.5 * t);
      return {
        ...REST_POSE,
        spine: 0.08,
        neck: 0.35,
        lShoulder: -0.35,
        lShoulderOut: 0.12,
        lElbow: -1.45,
        rShoulder: -0.45 + 0.05 * line,
        rShoulderOut: 0.18 + 0.05 * scribble,
        rElbow: -1.5 + 0.06 * scribble,
      };
    }
    case 'Eat': {
      // Left hand holds a bowl at the chest; the right brings a spoon to the
      // mouth every 3 s, pausing at the bowl in between.
      const bite = Math.pow(cycle(t, 3), 2);
      return {
        ...REST_POSE,
        spine: 0.06,
        neck: 0.25 - 0.2 * bite,
        lShoulder: -0.3,
        lShoulderOut: 0.15,
        lElbow: -1.35,
        rShoulder: -0.4 - 0.45 * bite,
        rShoulderOut: 0.15,
        rElbow: -1.25 - 1.0 * bite,
      };
    }
    case 'Idle':
    default: {
      // Breathing and a slow weight shift.
      const breath = Math.sin((TAU * t) / 4);
      const sway = Math.sin((TAU * t) / 7);
      return {
        ...REST_POSE,
        hipsDrop: 0.005 + 0.005 * sway,
        spine: 0.02 * breath,
        neck: 0.04 + 0.02 * sway,
        lShoulderOut: 0.1 + 0.02 * breath,
        rShoulderOut: 0.1 + 0.02 * breath,
        lElbow: -0.1,
        rElbow: -0.1,
      };
    }
  }
}

export function blendPoses(a: Pose, b: Pose, w: number): Pose {
  const k = Math.min(1, Math.max(0, w));
  const out = {} as Pose;
  for (const j of JOINTS) out[j] = a[j] + (b[j] - a[j]) * k;
  return out;
}

/** Smoothstep, so a cross-fade starts and ends gently. */
function smooth(x: number): number {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
}

/**
 * The avatar's animation state: the clip playing, its time, and (during a
 * cross-fade) the pose it is fading out of. The old pose is a snapshot, so a
 * clip change in the middle of a fade never jumps.
 */
export interface AvatarAnimState {
  clip: AvatarClip;
  time: number;
  fadeFrom: Pose | null;
  fade: number;
}

export function initialAnimState(clip: AvatarClip): AvatarAnimState {
  return { clip, time: 0, fadeFrom: null, fade: 1 };
}

/** The pose to show for a state. */
export function animPose(state: AvatarAnimState): Pose {
  const pose = clipPose(state.clip, state.time);
  return state.fadeFrom ? blendPoses(state.fadeFrom, pose, smooth(state.fade)) : pose;
}

/** Switches to `clip`, cross-fading from whatever is showing now. Same clip: no change. */
export function playClip(state: AvatarAnimState, clip: AvatarClip): AvatarAnimState {
  if (clip === state.clip) return state;
  return { clip, time: 0, fadeFrom: animPose(state), fade: 0 };
}

/** Advances the state by one frame. */
export function stepAnim(state: AvatarAnimState, deltaSeconds: number): AvatarAnimState {
  const delta = Math.min(Math.max(deltaSeconds, 0), MAX_DELTA);
  const fade = state.fadeFrom ? Math.min(1, state.fade + delta / CLIP_FADE_SECONDS) : 1;
  return {
    clip: state.clip,
    time: state.time + delta,
    fadeFrom: fade >= 1 ? null : state.fadeFrom,
    fade,
  };
}

/** The avatar's two shape keys, 0..1 each (FR-11.4): the same names as `avatar.glb`'s morph targets. */
export interface BodyMorphs {
  Fat: number;
  Muscular: number;
}

/** Until the app passes real values: the FR-11.4 starting point. */
export const DEFAULT_MORPHS: BodyMorphs = { Fat: 0.5, Muscular: 0 };

/** FR-11.4: a shape change blends in over about 1.5 s (a full 0 → 1 swing takes this long). */
export const MORPH_BLEND_SECONDS = 1.5;

function approach(current: number, target: number, maxStep: number): number {
  if (Math.abs(target - current) <= maxStep) return target;
  return current + Math.sign(target - current) * maxStep;
}

/** Moves the shown morphs towards the target ones by one frame. */
export function stepMorphs(
  current: BodyMorphs,
  target: BodyMorphs,
  deltaSeconds: number,
): BodyMorphs {
  const maxStep = Math.min(Math.max(deltaSeconds, 0), MAX_DELTA) / MORPH_BLEND_SECONDS;
  return {
    Fat: approach(current.Fat, target.Fat, maxStep),
    Muscular: approach(current.Muscular, target.Muscular, maxStep),
  };
}

/**
 * How the placeholder shows the shape keys, as scale factors (1 = the default
 * shape). Fat widens and deepens the torso and adds a belly (a wider waist);
 * below the default it slims the torso. Muscular spreads and thickens the
 * shoulders and thickens the arms and thighs.
 */
export function morphScales(m: BodyMorphs): {
  torsoWidth: number;
  torsoDepth: number;
  /** 0 = no belly; 1 = the full belly at Fat 1. */
  belly: number;
  shoulders: number;
  /** Thickness of the shoulder yoke across the top of the torso. */
  yoke: number;
  arms: number;
  legs: number;
} {
  const fat = m.Fat - DEFAULT_MORPHS.Fat; // -0.5 … 0.5
  const muscle = m.Muscular - DEFAULT_MORPHS.Muscular; // 0 … 1
  return {
    torsoWidth: 1 + 0.6 * fat + 0.12 * muscle,
    torsoDepth: 1 + 0.9 * fat + 0.1 * muscle,
    belly: Math.max(0, 2 * fat),
    shoulders: 1 + 0.6 * muscle,
    yoke: 1 + 0.9 * muscle,
    arms: 1 + 0.35 * fat + 0.8 * muscle,
    legs: 1 + 0.35 * fat + 0.5 * muscle,
  };
}
