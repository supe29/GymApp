// Phase 18: the avatar world's scene content, shared verbatim by the web and
// native adapters (like kingdom/KingdomScene.tsx). Draws the world and moves
// the camera to the active zone (FR-11.2). The scene clears to the app's
// background and fogs into it, so the world has no hard edge against the UI.
// Lighting is hemisphere + ambient fill and one soft accent rim light, no
// shadows (NFR-9); the real world will use baked lighting instead.

import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';

import { DEFAULT_MORPHS, type BodyMorphs } from './avatarClips';
import PlaceholderAvatar from './PlaceholderAvatar';
import PlaceholderWorld from './PlaceholderWorld';
import {
  cameraPoseFromEmpties,
  DEFAULT_WORLD_THEME,
  FOG_FAR,
  FOG_NEAR,
  PLACEHOLDER_EMPTIES,
  placeholderSpotYaw,
  rimLightPosition,
  startCameraTransition,
  stepCameraTransition,
  TURNTABLE_SPEED,
  visibleZones,
  type CameraPose,
  type CameraTransition,
  type Vec3,
} from './worldLayout';
import { camEmptyName, clipForZone, spotEmptyName, type ZoneId } from './worldTypes';

function worldPosition(scene: THREE.Object3D, name: string): Vec3 | null {
  const object = scene.getObjectByName(name);
  if (!object) return null;
  object.updateWorldMatrix(true, false);
  const v = object.getWorldPosition(new THREE.Vector3());
  return [v.x, v.y, v.z];
}

/**
 * FR-11.2: where the avatar stands in a zone and which way it faces, from the
 * zone's `Spot_` empty (its position and turn about y), falling back to the
 * placeholder layout before the empties exist.
 */
function spotPlacement(scene: THREE.Object3D, zone: ZoneId): { position: Vec3; yaw: number } {
  const spot = scene.getObjectByName(spotEmptyName(zone));
  if (!spot) return { position: PLACEHOLDER_EMPTIES[zone].spot, yaw: placeholderSpotYaw(zone) };
  spot.updateWorldMatrix(true, false);
  const p = spot.getWorldPosition(new THREE.Vector3());
  const q = spot.getWorldQuaternion(new THREE.Quaternion());
  return { position: [p.x, p.y, p.z], yaw: new THREE.Euler().setFromQuaternion(q, 'YXZ').y };
}

/** The avatar, teleported to the active zone's spot (V1) and playing its clip. */
function ZoneAvatar({
  zone,
  reducedMotion,
  morphs,
}: {
  zone: ZoneId;
  reducedMotion: boolean;
  morphs: BodyMorphs;
}) {
  const scene = useThree((s) => s.scene);
  const { position, yaw } = spotPlacement(scene, zone);
  return (
    <PlaceholderAvatar
      position={position}
      rotationY={yaw}
      clip={clipForZone(zone, reducedMotion)}
      morphs={morphs}
      arrivalKey={zone}
      spinSpeed={reducedMotion ? 0 : (TURNTABLE_SPEED[zone] ?? 0)}
    />
  );
}

/** The zone's pose from the empties in the scene, falling back to the placeholder layout. */
function zonePose(scene: THREE.Object3D, zone: ZoneId): CameraPose {
  const cam = worldPosition(scene, camEmptyName(zone));
  const spot = worldPosition(scene, spotEmptyName(zone));
  return cameraPoseFromEmpties(cam && spot ? { cam, spot } : PLACEHOLDER_EMPTIES[zone]);
}

function applyPose(
  camera: THREE.Camera,
  pose: CameraPose,
  rim: RefObject<THREE.PointLight | null>,
) {
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  rim.current?.position.set(...rimLightPosition(pose));
}

/** Eases the camera to the active zone; cuts on first show and under reduced motion. */
function CameraRig({
  zone,
  reducedMotion,
  rim,
  onSettled,
}: {
  zone: ZoneId;
  reducedMotion: boolean;
  /** Called when the camera has arrived at the zone. */
  onSettled: () => void;
  /** Kept behind the avatar's spot as the camera moves. */
  rim: RefObject<THREE.PointLight | null>;
}) {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const pose = useRef<CameraPose | null>(null);
  const transition = useRef<CameraTransition | null>(null);

  useEffect(() => {
    const next = startCameraTransition(pose.current, zonePose(scene, zone), reducedMotion);
    if (next.progress >= 1) {
      pose.current = next.to;
      transition.current = null;
      applyPose(camera, next.to, rim);
      onSettled();
    } else {
      transition.current = next;
    }
    // In `demand` mode (paused) this draws the frames the move needs, then stops.
    invalidate();
  }, [zone, reducedMotion, camera, scene, invalidate, rim, onSettled]);

  useFrame((_, delta) => {
    if (!transition.current) return;
    const step = stepCameraTransition(transition.current, delta);
    pose.current = step.pose;
    applyPose(camera, step.pose, rim);
    transition.current = step.done ? null : step.transition;
    if (step.done) onSettled();
    else invalidate();
  });

  return null;
}

export default function WorldScene({
  zone,
  reducedMotion = false,
  backgroundColor = DEFAULT_WORLD_THEME.background,
  accentColor = DEFAULT_WORLD_THEME.accent,
  bodyShape = DEFAULT_MORPHS,
}: {
  zone: ZoneId;
  reducedMotion?: boolean;
  backgroundColor?: string;
  accentColor?: string;
  bodyShape?: BodyMorphs;
}) {
  const rim = useRef<THREE.PointLight>(null);
  // The zone being left stays drawn until the camera arrives, so a move never
  // looks at a hidden zone (even a diagonal one).
  const [leaving, setLeaving] = useState<ZoneId | null>(null);
  const [shownZone, setShownZone] = useState(zone);
  if (shownZone !== zone) {
    setShownZone(zone);
    setLeaving(shownZone);
  }
  const onSettled = useCallback(() => setLeaving(null), []);
  return (
    <>
      <color attach="background" args={[backgroundColor]} />
      <fog attach="fog" args={[backgroundColor, FOG_NEAR, FOG_FAR]} />
      <hemisphereLight args={['#d6dde8', '#2a2d33', 2.2]} />
      <ambientLight intensity={0.6} />
      <pointLight ref={rim} color={accentColor} intensity={10} distance={7} decay={1.6} />
      <PlaceholderWorld visible={visibleZones(zone, leaving)} accent={accentColor} />
      <ZoneAvatar zone={zone} reducedMotion={reducedMotion} morphs={bodyShape} />
      <CameraRig zone={zone} reducedMotion={reducedMotion} rim={rim} onSettled={onSettled} />
    </>
  );
}
