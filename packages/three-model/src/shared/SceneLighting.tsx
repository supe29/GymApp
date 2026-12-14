// Lights, optional environment reflections and the contact shadow shared by
// the body model and demo figure scenes. Values come from ../sceneLook.ts so
// both adapters render the same rig; only `environment` differs per platform
// (the web adapter enables it, native keeps lights only: PMREM's float
// render targets aren't dependable on every expo-gl device).

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import {
  CONTACT_SHADOW_TEXTURE_SIZE,
  contactShadowPixels,
  lightRig,
  showsContactShadow,
  type QualityTier,
} from '../sceneLook';

/** Strength of the environment reflections on the muscle materials. */
const ENVIRONMENT_INTENSITY = 0.35;

function EnvironmentReflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = generator.fromScene(room, 0.04);
    const previous = scene.environment;
    scene.environment = target.texture;
    scene.environmentIntensity = ENVIRONMENT_INTENSITY;
    return () => {
      scene.environment = previous;
      target.dispose();
      room.dispose();
      generator.dispose();
    };
  }, [gl, scene]);
  return null;
}

function ContactShadow({ radius }: { radius: number }) {
  const texture = useMemo(() => {
    const size = CONTACT_SHADOW_TEXTURE_SIZE;
    const data = new THREE.DataTexture(contactShadowPixels(size), size, size, THREE.RGBAFormat);
    data.magFilter = THREE.LinearFilter;
    data.minFilter = THREE.LinearFilter;
    data.needsUpdate = true;
    return data;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    // Just above y=0 (the feet) so it never z-fights a floor; not raycast-able.
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} raycast={() => null} renderOrder={-1}>
      <planeGeometry args={[radius * 2, radius * 2]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

export interface SceneLightingProps {
  quality: QualityTier;
  /** Image-based reflections (web only, see file header). */
  environment?: boolean;
  /** Contact shadow radius in scene units; 0 hides it. */
  shadowRadius?: number;
}

export default function SceneLighting({ quality, environment = false, shadowRadius = 0.55 }: SceneLightingProps) {
  return (
    <>
      {lightRig(quality).map((light, index) =>
        light.kind === 'hemisphere' ? (
          <hemisphereLight key={index} args={[light.color, light.groundColor ?? light.color, light.intensity]} />
        ) : (
          <directionalLight
            key={index}
            color={light.color}
            intensity={light.intensity}
            position={light.position as [number, number, number]}
          />
        ),
      )}
      {environment && quality === 'high' ? <EnvironmentReflections /> : null}
      {showsContactShadow(quality) && shadowRadius > 0 ? <ContactShadow radius={shadowRadius} /> : null}
    </>
  );
}
