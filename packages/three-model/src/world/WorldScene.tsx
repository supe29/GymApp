// Phase 18: the avatar world's scene content, shared verbatim by the web and
// native adapters (like kingdom/KingdomScene.tsx). Draws the world and moves
// the camera to the active zone (FR-11.2). The scene clears to the app's
// background and fogs into it, so the world has no hard edge against the UI.
// Lighting is hemisphere + ambient fill and one soft accent rim light, no
// shadows (NFR-9); the real world will use baked lighting instead.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';

import PlaceholderWorld from './PlaceholderWorld';
import {
  cameraPoseFromEmpties,
  DEFAULT_WORLD_THEME,
  FOG_FAR,
  FOG_NEAR,
  PLACEHOLDER_EMPTIES,
  rimLightPosition,
  startCameraTransition,
  stepCameraTransition,
  visibleZones,
  type CameraPose,
  type CameraTransition,
  type Vec3,
} from './worldLayout';
import { camEmptyName, spotEmptyName, type ZoneId } from './worldTypes';

function worldPosition(scene: THREE.Object3D, name: string): Vec3 | null {
  const object = scene.getObjectByName(name);
  if (!object) return null;
  object.updateWorldMatrix(true, false);
  const v = object.getWorldPosition(new THREE.Vector3());
  return [v.x, v.y, v.z];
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
}: {
  zone: ZoneId;
  reducedMotion: boolean;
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
    } else {
      transition.current = next;
    }
    // In `demand` mode (paused) this draws the frames the move needs, then stops.
    invalidate();
  }, [zone, reducedMotion, camera, scene, invalidate, rim]);

  useFrame((_, delta) => {
    if (!transition.current) return;
    const step = stepCameraTransition(transition.current, delta);
    pose.current = step.pose;
    applyPose(camera, step.pose, rim);
    transition.current = step.done ? null : step.transition;
    if (!step.done) invalidate();
  });

  return null;
}

export default function WorldScene({
  zone,
  reducedMotion = false,
  backgroundColor = DEFAULT_WORLD_THEME.background,
  accentColor = DEFAULT_WORLD_THEME.accent,
}: {
  zone: ZoneId;
  reducedMotion?: boolean;
  backgroundColor?: string;
  accentColor?: string;
}) {
  const rim = useRef<THREE.PointLight>(null);
  return (
    <>
      <color attach="background" args={[backgroundColor]} />
      <fog attach="fog" args={[backgroundColor, FOG_NEAR, FOG_FAR]} />
      <hemisphereLight args={['#c4ccd8', backgroundColor, 1.1]} />
      <ambientLight intensity={0.25} />
      <pointLight ref={rim} color={accentColor} intensity={14} distance={7} decay={1.6} />
      <PlaceholderWorld visible={visibleZones(zone)} />
      <CameraRig zone={zone} reducedMotion={reducedMotion} rim={rim} />
    </>
  );
}
