// Phase 18: the avatar world's scene content, shared verbatim by the web and
// native adapters (like kingdom/KingdomScene.tsx). Draws the world and moves
// the camera to the active zone (FR-11.2). Lighting is two cheap lights and
// no shadows (NFR-9); the real world will use baked lighting instead.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

import PlaceholderWorld from './PlaceholderWorld';
import {
  cameraPoseFromEmpties,
  PLACEHOLDER_EMPTIES,
  startCameraTransition,
  stepCameraTransition,
  visibleZones,
  type CameraPose,
  type CameraTransition,
  type Vec3,
} from './worldLayout';
import { camEmptyName, spotEmptyName, type ZoneId } from './worldTypes';

const BACKGROUND = '#12151b';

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

function applyPose(camera: THREE.Camera, pose: CameraPose) {
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
}

/** Eases the camera to the active zone; cuts on first show and under reduced motion. */
function CameraRig({ zone, reducedMotion }: { zone: ZoneId; reducedMotion: boolean }) {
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
      applyPose(camera, next.to);
    } else {
      transition.current = next;
    }
    // In `demand` mode (paused) this draws the frames the move needs, then stops.
    invalidate();
  }, [zone, reducedMotion, camera, scene, invalidate]);

  useFrame((_, delta) => {
    if (!transition.current) return;
    const step = stepCameraTransition(transition.current, delta);
    pose.current = step.pose;
    applyPose(camera, step.pose);
    transition.current = step.done ? null : step.transition;
    if (!step.done) invalidate();
  });

  return null;
}

export default function WorldScene({
  zone,
  reducedMotion = false,
}: {
  zone: ZoneId;
  reducedMotion?: boolean;
}) {
  return (
    <>
      <color attach="background" args={[BACKGROUND]} />
      <hemisphereLight args={['#dfe6f2', '#2a2e36', 1.4]} />
      <directionalLight position={[6, 10, 4]} intensity={1.2} />
      <PlaceholderWorld visible={visibleZones(zone)} />
      <CameraRig zone={zone} reducedMotion={reducedMotion} />
    </>
  );
}
