// The exercise demo figure's scene, shared verbatim between the web and
// native adapters like BodyModelScene. body-demo.glb (see
// ../../scripts/buildDemoMesh.py) holds a rigged figure with one animation
// clip per movement pattern; it is only downloaded once this scene mounts,
// so the explorer's first load doesn't pay for it. With no clip the figure
// stands in its rest pose and the props are hidden. A clip shrinks away the
// props it doesn't use and keys the `frame` bone with what to keep in view.

import { useFrame, useLoader } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import type { BodyVariant, DemoFigureProps } from '../BodyModelTypes';
import { cameraStateToFraming, type CameraState } from '../interactionContract';
import { MUSCLE_REGION_IDS } from '../muscleRegions';
import { regionPulsePeakOpacity } from '../pulseAnimation';
import { TARGET_HEIGHT } from './meshNormalization';
import { DEFAULT_QUALITY_TIER, type QualityTier } from '../sceneLook';
import SceneLighting from './SceneLighting';
import { applyTint, exerciseTint, prepareMaterials, useAssetUri } from './sceneStyle';

// Static requires so the bundler ships both; only the shown one is downloaded.
const BODY_DEMO_ASSETS: Record<BodyVariant, number> = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  male: require('../../assets/body-demo.glb'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  female: require('../../assets/body-demo-female.glb'),
};

const PROP_COLOR = new THREE.Color('#4a4f57');

const CAMERA_FOV_DEGREES = 45;

/** Standing height of the rest pose in the asset's own units. */
function assetBodyHeight(root: THREE.Object3D): number {
  const bone = root.getObjectByName('bone') as THREE.Mesh | undefined;
  bone?.geometry.computeBoundingBox();
  const box = bone?.geometry.boundingBox;
  return box ? box.max.y - box.min.y : TARGET_HEIGHT;
}

type FrameBoneRef = MutableRefObject<THREE.Object3D | null>;
type DemoMeshProps = Pick<DemoFigureProps, 'clip' | 'muscles' | 'paused' | 'holdPhase'> & {
  uri: string;
  frameBone: FrameBoneRef;
  quality: QualityTier;
};

function DemoMeshLoader({ uri, clip, muscles, paused, holdPhase, frameBone, quality }: DemoMeshProps) {
  const gltf = useLoader(GLTFLoader, uri);

  // useLoader caches the parsed file per URI, so every figure on screen gets
  // the same gltf.scene. A three.js object can only sit in one scene, and the
  // mixer and tints mutate it, so each figure works on its own clone
  // (SkeletonUtils keeps the skinned meshes bound to the cloned bones).
  // Without this, a second figure steals the mesh from the first, which goes
  // blank, and both clips drive one skeleton.
  const scene = useMemo(() => cloneSkinned(gltf.scene), [gltf]);

  const { regionMaterials, mixer, props } = useMemo(() => {
    const materials = prepareMaterials(scene, quality);
    const propMeshes: THREE.Object3D[] = [];
    scene.traverse((object) => {
      // Skinned bounds follow the rest pose, not the animation.
      object.frustumCulled = false;
      if (object.name.startsWith('prop-')) {
        propMeshes.push(object);
        ((object as THREE.Mesh).material as THREE.MeshStandardMaterial).color.copy(PROP_COLOR);
      }
    });
    scene.scale.setScalar(TARGET_HEIGHT / assetBodyHeight(scene));
    return { regionMaterials: materials, mixer: new THREE.AnimationMixer(scene), props: propMeshes };
  }, [scene, quality]);

  useEffect(
    () => () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(scene);
      // prepareMaterials made fresh materials for this clone; geometry stays shared with the cache.
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) (mesh.material as THREE.Material).dispose();
      });
    },
    [mixer, scene],
  );

  const action = useMemo(() => {
    const animation = gltf.animations.find((candidate) => candidate.name === clip);
    return animation ? mixer.clipAction(animation) : null;
  }, [gltf, mixer, clip]);

  useEffect(() => {
    frameBone.current = scene.getObjectByName('frame') ?? null;
  }, [frameBone, scene]);

  useEffect(() => {
    props.forEach((prop) => {
      prop.visible = !!clip;
    });
    if (!action) {
      mixer.stopAllAction();
      return;
    }
    action.reset().play();
    return () => {
      action.stop();
    };
  }, [action, clip, mixer, props]);

  const peakByRegion = useMemo(
    () => MUSCLE_REGION_IDS.map((id) => regionPulsePeakOpacity(id, muscles)),
    [muscles],
  );

  useFrame((frameState, delta) => {
    if (action) {
      if (holdPhase !== null && holdPhase !== undefined) {
        action.time = holdPhase * action.getClip().duration;
        mixer.update(0);
      } else if (!paused) {
        mixer.update(delta);
      }
    }
    MUSCLE_REGION_IDS.forEach((_, i) => {
      const material = regionMaterials[i];
      if (material) applyTint(material, exerciseTint(frameState.clock.elapsedTime, peakByRegion[i]), quality);
    });
  });

  return <primitive object={scene} />;
}

function DemoMesh({ variant, ...props }: Omit<DemoMeshProps, 'uri'> & { variant: BodyVariant }) {
  const uri = useAssetUri(BODY_DEMO_ASSETS[variant]);
  if (!uri) return null;
  return (
    <Suspense fallback={null}>
      <DemoMeshLoader key={uri} uri={uri} {...props} />
    </Suspense>
  );
}

const framePosition = new THREE.Vector3();
const cameraOffset = new THREE.Spherical();

/**
 * How quickly the shown camera catches up with a drag, per second. The
 * adapters write each drag step straight into the camera ref without a
 * React render; easing towards it here hides uneven touch-event spacing,
 * so the figure turns smoothly on a phone instead of in steps.
 */
const CAMERA_EASE_PER_SECOND = 18;

/** Shortest signed step from `from` to `to` for yaw, which wraps at 1. */
function yawStep(from: number, to: number): number {
  return ((((to - from + 0.5) % 1) + 1) % 1) - 0.5;
}

function DemoCameraRig({ cameraRef, frameBone }: { cameraRef: MutableRefObject<CameraState>; frameBone: FrameBoneRef }) {
  const shown = useRef<CameraState | null>(null);
  useFrame(({ camera, size }, delta) => {
    if (!frameBone.current) return;
    const target = cameraRef.current;
    if (!shown.current) shown.current = { ...target };
    // Frame-rate independent easing; a long frame (tab switch) just snaps.
    const t = 1 - Math.exp(-CAMERA_EASE_PER_SECOND * Math.min(delta, 0.25));
    const current = shown.current;
    current.yaw += yawStep(current.yaw, target.yaw) * t;
    current.pitch += (target.pitch - current.pitch) * t;
    current.zoom += (target.zoom - current.zoom) * t;

    // Half width, height of the centre, half height (the asset's y comes out as -z here).
    frameBone.current.getWorldPosition(framePosition);
    const frameWidth = 2 * framePosition.x;
    const centerY = framePosition.y;
    const frameHeight = 2 * Math.abs(framePosition.z);
    const framing = cameraStateToFraming(current);
    const aspect = size.height > 0 ? size.width / size.height : 1;
    const visibleHeightPerDistance = 2 * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV_DEGREES / 2));
    const distance = Math.max(frameHeight, frameWidth / aspect) / visibleHeightPerDistance;
    cameraOffset.set(distance, framing.polarRadians, framing.azimuthRadians);
    camera.position.setFromSpherical(cameraOffset);
    camera.position.y += centerY;
    camera.lookAt(0, centerY, 0);
  });
  return null;
}

export interface DemoSceneProps
  extends Pick<DemoFigureProps, 'clip' | 'muscles' | 'paused' | 'holdPhase' | 'variant' | 'quality'> {
  /** Camera the user has dragged to; read every frame, so drags need no React render. */
  cameraRef: MutableRefObject<CameraState>;
  /** Image-based reflections; the web adapter turns this on (see SceneLighting). */
  environment?: boolean;
}

export default function DemoScene({
  cameraRef,
  variant = 'male',
  quality = DEFAULT_QUALITY_TIER,
  environment = false,
  ...meshProps
}: DemoSceneProps) {
  const frameBone = useRef<THREE.Object3D | null>(null);
  return (
    <>
      {/* No contact shadow: lying and seated clips put the body off the y=0 floor. */}
      <SceneLighting quality={quality} environment={environment} shadowRadius={0} />
      <DemoCameraRig cameraRef={cameraRef} frameBone={frameBone} />
      <DemoMesh {...meshProps} variant={variant} quality={quality} frameBone={frameBone} />
    </>
  );
}
