// Phase 18 step (d): the avatar built in code until `avatar.glb` passes
// licensing (OQ-19). A jointed capsule figure about 1.75 m tall with the same
// API as the real one will have — the clips Idle / Squat / Write / Eat and the
// `Fat` / `Muscular` shape keys (shown here as scale factors). Procedural
// geometry only: no asset licence. It faces local +z; WorldScene turns it to
// face the zone's camera.

import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';

import { BODY, HIP_HEIGHT, morphScales, type BodyMorphs, type Pose } from './avatarClips';
import { useAvatarController } from './useAvatarController';
import { avatarFadeOpacity, AVATAR_FADE_IN_SECONDS, type Vec3 } from './worldLayout';
import type { AvatarClip } from './worldTypes';

const SKIN = '#b4bbc5';
const SHORTS = '#3a3f47';
const CLIPBOARD = '#e6e0d2';
const BOWL = '#c08a58';

const LIMB_RADIUS = { upperArm: 0.05, forearm: 0.042, thigh: 0.075, shin: 0.058 } as const;

type G = THREE.Group | null;

/** A capsule hanging down from its joint, `length` long end to end. */
function Limb({
  length,
  radius,
  color = SKIN,
  meshRef,
}: {
  length: number;
  radius: number;
  color?: string;
  meshRef?: (m: THREE.Mesh | null) => void;
}) {
  return (
    <mesh ref={meshRef} position={[0, -length / 2, 0]}>
      <capsuleGeometry args={[radius, Math.max(0.01, length - 2 * radius), 4, 10]} />
      <meshLambertMaterial color={color} />
    </mesh>
  );
}

export default function PlaceholderAvatar({
  position,
  rotationY,
  clip,
  morphs,
  arrivalKey,
  spinSpeed = 0,
}: {
  position: Vec3;
  rotationY: number;
  clip: AvatarClip;
  morphs: BodyMorphs;
  /** Changes when the avatar arrives at a new spot: it fades in from there. */
  arrivalKey: string;
  /** Turntable speed on this spot, radians per second (0: stands still). */
  spinSpeed?: number;
}) {
  const root = useRef<THREE.Group>(null);
  const belly = useRef<THREE.Mesh>(null);
  const yoke = useRef<THREE.Mesh>(null);
  const invalidate = useThree((st) => st.invalidate);
  const arrival = useRef({ elapsed: 0, spin: 0 });
  const materials = useRef<THREE.Material[]>([]);

  // FR-11.2: on arriving at a spot, fade in rather than pop in, and start the turntable from the spot's facing.
  useEffect(() => {
    arrival.current = { elapsed: 0, spin: 0 };
    invalidate();
  }, [arrivalKey, invalidate]);

  useEffect(() => {
    const found: THREE.Material[] = [];
    root.current?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh)
        found.push(...(Array.isArray(mesh.material) ? mesh.material : [mesh.material]));
    });
    materials.current = found;
  }, []);

  useFrame((_, delta) => {
    const a = arrival.current;
    const fading = a.elapsed < AVATAR_FADE_IN_SECONDS;
    a.elapsed += Math.min(delta, 0.1);
    a.spin += spinSpeed * Math.min(delta, 0.1);
    const opacity = avatarFadeOpacity(a.elapsed);
    for (const m of materials.current) {
      const transparent = opacity < 1;
      if (m.transparent !== transparent) {
        m.transparent = transparent;
        m.needsUpdate = true;
      }
      m.opacity = opacity;
    }
    root.current?.rotation.set(0, rotationY + a.spin, 0);
    // While the world is paused (drawing on demand), keep drawing until the fade is done.
    if (fading) invalidate();
  });
  const hips = useRef<THREE.Group>(null);
  const spine = useRef<THREE.Group>(null);
  const neck = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Mesh>(null);
  const j = useRef<Record<string, G>>({});
  const armMeshes = useRef<THREE.Mesh[]>([]);
  const legMeshes = useRef<THREE.Mesh[]>([]);
  const clipboard = useRef<THREE.Mesh>(null);
  const bowl = useRef<THREE.Mesh>(null);

  const joint = (name: string) => (g: G) => {
    j.current[name] = g;
  };
  const collect = (list: RefObject<THREE.Mesh[]>, i: number) => (m: THREE.Mesh | null) => {
    if (m) list.current[i] = m;
  };

  const apply = useCallback((pose: Pose, m: BodyMorphs, current: AvatarClip) => {
    const s = morphScales(m);
    const J = j.current;
    hips.current?.position.set(0, HIP_HEIGHT - pose.hipsDrop, -pose.hipsBack);
    spine.current?.rotation.set(pose.spine, 0, 0);
    neck.current?.rotation.set(pose.neck, 0, 0);
    torso.current?.scale.set(s.torsoWidth, 1, s.torsoDepth);
    if (belly.current) {
      belly.current.visible = s.belly > 0.02;
      belly.current.scale.setScalar(Math.max(s.belly, 0.001));
    }
    // The yoke's length runs along its own y (turned onto x), so `shoulders` scales y.
    yoke.current?.scale.set(s.yoke, s.shoulders, s.yoke);
    J.lShoulder?.position.setX(BODY.shoulderHalfWidth * s.shoulders);
    J.rShoulder?.position.setX(-BODY.shoulderHalfWidth * s.shoulders);
    J.lShoulder?.rotation.set(pose.lShoulder, 0, pose.lShoulderOut);
    J.rShoulder?.rotation.set(pose.rShoulder, 0, -pose.rShoulderOut);
    J.lElbow?.rotation.set(pose.lElbow, 0, 0);
    J.rElbow?.rotation.set(pose.rElbow, 0, 0);
    J.lHip?.rotation.set(pose.lHip, 0, 0);
    J.rHip?.rotation.set(pose.rHip, 0, 0);
    J.lKnee?.rotation.set(pose.lKnee, 0, 0);
    J.rKnee?.rotation.set(pose.rKnee, 0, 0);
    for (const mesh of armMeshes.current) mesh?.scale.set(s.arms, 1, s.arms);
    for (const mesh of legMeshes.current) mesh?.scale.set(s.legs, 1, s.legs);
    if (clipboard.current) clipboard.current.visible = current === 'Write';
    if (bowl.current) bowl.current.visible = current === 'Eat';
  }, []);

  useAvatarController(clip, morphs, apply);

  const headY = BODY.torso + 0.04 + BODY.headRadius;
  const torsoRadius = 0.15;
  const handOffset = -BODY.forearm;

  // The held props sit at the left hand. In the forearm's frame, local +z is
  // up whenever the forearm points forward, so the clipboard lies on the
  // forearm and the bowl (its axis turned onto +z) stands upright on the hand.
  const bowlRotation = useMemo(() => new THREE.Euler(Math.PI / 2, 0, 0), []);

  return (
    <group ref={root} name="PlaceholderAvatar" position={position} rotation={[0, rotationY, 0]}>
      <group ref={hips} position={[0, HIP_HEIGHT, 0]}>
        {/* Pelvis */}
        <mesh position={[0, 0.02, 0]}>
          <boxGeometry args={[0.3, 0.16, 0.18]} />
          <meshLambertMaterial color={SHORTS} />
        </mesh>
        <group ref={spine}>
          <mesh ref={torso} position={[0, BODY.torso / 2, 0]}>
            <capsuleGeometry args={[torsoRadius, BODY.torso - 2 * torsoRadius, 4, 12]} />
            <meshLambertMaterial color={SKIN} />
          </mesh>
          {/* Fat: a belly at the front of the waist (hidden at the default shape). */}
          <mesh ref={belly} position={[0, 0.17, 0.07]} scale={0.001} visible={false}>
            <sphereGeometry args={[0.19, 16, 12]} />
            <meshLambertMaterial color={SKIN} />
          </mesh>
          {/* Muscular: the shoulder yoke spreads and thickens. */}
          <mesh ref={yoke} position={[0, BODY.torso - 0.08, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.07, 2 * BODY.shoulderHalfWidth - 0.1, 4, 10]} />
            <meshLambertMaterial color={SKIN} />
          </mesh>
          <group ref={neck} position={[0, BODY.torso, 0]}>
            <mesh position={[0, headY - BODY.torso, 0]}>
              <sphereGeometry args={[BODY.headRadius, 16, 12]} />
              <meshLambertMaterial color={SKIN} />
            </mesh>
          </group>
          {(['l', 'r'] as const).map((side, i) => (
            <group
              key={side}
              ref={joint(`${side}Shoulder`)}
              position={[(side === 'l' ? 1 : -1) * BODY.shoulderHalfWidth, BODY.torso - 0.07, 0]}
            >
              <Limb
                length={BODY.upperArm}
                radius={LIMB_RADIUS.upperArm}
                meshRef={collect(armMeshes, i * 2)}
              />
              <group ref={joint(`${side}Elbow`)} position={[0, -BODY.upperArm, 0]}>
                <Limb
                  length={BODY.forearm}
                  radius={LIMB_RADIUS.forearm}
                  meshRef={collect(armMeshes, i * 2 + 1)}
                />
                {side === 'l' ? (
                  <>
                    <mesh ref={clipboard} position={[-0.04, handOffset + 0.04, 0.05]}>
                      <boxGeometry args={[0.24, 0.32, 0.015]} />
                      <meshLambertMaterial color={CLIPBOARD} />
                    </mesh>
                    <mesh ref={bowl} position={[-0.02, handOffset, 0.07]} rotation={bowlRotation}>
                      <cylinderGeometry args={[0.09, 0.06, 0.07, 14]} />
                      <meshLambertMaterial color={BOWL} />
                    </mesh>
                  </>
                ) : null}
              </group>
            </group>
          ))}
        </group>
        {(['l', 'r'] as const).map((side, i) => (
          <group
            key={side}
            ref={joint(`${side}Hip`)}
            position={[(side === 'l' ? 1 : -1) * BODY.hipHalfWidth, 0, 0]}
          >
            <Limb
              length={BODY.thigh}
              radius={LIMB_RADIUS.thigh}
              color={SHORTS}
              meshRef={collect(legMeshes, i * 2)}
            />
            <group ref={joint(`${side}Knee`)} position={[0, -BODY.thigh, 0]}>
              <Limb
                length={BODY.shin}
                radius={LIMB_RADIUS.shin}
                meshRef={collect(legMeshes, i * 2 + 1)}
              />
              {/* Foot, pointing forward (+z) */}
              <mesh position={[0, -BODY.shin - BODY.foot / 2, 0.05]}>
                <boxGeometry args={[0.09, BODY.foot, 0.22]} />
                <meshLambertMaterial color={SHORTS} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
