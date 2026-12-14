// Renders the personal-record burst (../prBurst.ts) as one THREE.Points
// cloud with additive blending. Shared by both adapters. A new `burstKey`
// (incremented by BodyModelHandle.celebrate) restarts it; key 0 = never fired.

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { PR_BURST_COLORS, prBurstOpacity, prBurstPosition, prBurstSeeds } from '../prBurst';

export default function PrBurstEffect({ burstKey }: { burstKey: number }) {
  const seeds = useMemo(() => prBurstSeeds(), []);
  const { geometry, material, positions } = useMemo(() => {
    const positionArray = new Float32Array(seeds.length * 3);
    const colorArray = new Float32Array(seeds.length * 3);
    const palette = PR_BURST_COLORS.map((hex) => new THREE.Color(hex));
    seeds.forEach((seed, i) => palette[seed.colorIndex].toArray(colorArray, i * 3));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positionArray, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.035,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry: geo, material: mat, positions: positionArray };
  }, [seeds]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  const startedAt = useRef<number | null>(null);
  const pointsRef = useRef<THREE.Points>(null);
  useEffect(() => {
    startedAt.current = burstKey > 0 ? -1 : null; // -1: start on the next frame
  }, [burstKey]);

  useFrame(({ clock }) => {
    const points = pointsRef.current;
    if (!points) return;
    if (startedAt.current === null) {
      points.visible = false;
      return;
    }
    if (startedAt.current < 0) startedAt.current = clock.elapsedTime;
    const elapsed = clock.elapsedTime - startedAt.current;
    const opacity = prBurstOpacity(elapsed);
    if (opacity <= 0 && elapsed > 0) {
      startedAt.current = null;
      points.visible = false;
      return;
    }
    points.visible = true;
    material.opacity = opacity;
    seeds.forEach((seed, i) => {
      const [x, y, z] = prBurstPosition(seed, elapsed);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    });
    geometry.attributes.position.needsUpdate = true;
  });

  return (
    <points
      ref={pointsRef}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      visible={false}
      raycast={() => null}
    />
  );
}
