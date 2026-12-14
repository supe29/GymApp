// The kingdom diorama's scene content, shared verbatim by the web and native
// adapters (like shared/BodyModelScene.tsx): everything it draws comes from
// the pure ./kingdomLayout.ts, so both renderers build the same scene.
// Low-poly, flat-shaded procedural geometry only — no external model files,
// so no new asset licence is involved (plan.md Phase 0.5).

import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import * as THREE from 'three';

import { DEFAULT_QUALITY_TIER, type QualityTier } from '../sceneLook';
import {
  KINGDOM_AUTO_ROTATE_TURNS_PER_SECOND,
  KINGDOM_TAP_MAX_TRAVEL_PX,
  TREE_COLOR,
  buildingsThatRose,
  floatOffset,
  kingdomCameraPosition,
  kingdomLayout,
  riseScale,
  type KingdomBuildingPlacement,
  type KingdomPart,
  type KingdomRealmInput,
  type Vec3,
} from './kingdomLayout';

/** Matches the Campaign's night-sky background (features/campaign/theme.ts). */
const SKY = '#17122b';
const ROCK = '#3a3350';
const STAR_COUNT = 260;
/** Delay between buildings when the whole kingdom rises on first show. */
const MOUNT_RISE_STAGGER_SECONDS = 0.07;

function PartMesh({ part }: { part: KingdomPart }) {
  const [a, b, c] = part.size;
  const [ry, rx, rz] = part.rotation ?? [0, 0, 0];
  const color = useMemo(() => new THREE.Color(part.color), [part.color]);
  let geometry;
  switch (part.shape) {
    case 'box':
      geometry = <boxGeometry args={[a, b, c]} />;
      break;
    case 'cylinder':
      geometry = <cylinderGeometry args={[a, a, b, 10]} />;
      break;
    case 'cone':
      geometry = <coneGeometry args={[a, b, 10]} />;
      break;
    case 'pyramid':
      geometry = <coneGeometry args={[a, b, 4]} />;
      break;
    case 'crystal':
      geometry = <octahedronGeometry args={[a, 0]} />;
      break;
  }
  const crystalStretch = part.shape === 'crystal' ? b / (2 * a) : 1;
  return (
    <mesh
      position={part.offset as [number, number, number]}
      rotation={new THREE.Euler(rx, ry, rz, 'YXZ')}
      scale={[1, crystalStretch, 1]}
      userData={{ crystal: part.shape === 'crystal' }}
    >
      {geometry}
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={part.glow ?? 0}
        flatShading
        roughness={part.shape === 'crystal' ? 0.15 : 0.85}
        metalness={part.shape === 'crystal' ? 0.2 : 0}
      />
    </mesh>
  );
}

function Tree({ position }: { position: Vec3 }) {
  return (
    <group position={position as [number, number, number]}>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.025, 0.03, 0.12, 5]} />
        <meshStandardMaterial color="#6b4a2f" flatShading />
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <coneGeometry args={[0.11, 0.32, 6]} />
        <meshStandardMaterial color={TREE_COLOR} flatShading />
      </mesh>
    </group>
  );
}

function Stars() {
  const geometry = useMemo(() => {
    const positions = new Float32Array(STAR_COUNT * 3);
    let seed = 11;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < STAR_COUNT; i++) {
      const azimuth = random() * Math.PI * 2;
      const elevation = 0.12 + random() * 1.3;
      const r = 26;
      positions.set(
        [Math.cos(azimuth) * Math.cos(elevation) * r, Math.sin(elevation) * r - 4, Math.sin(azimuth) * Math.cos(elevation) * r],
        i * 3,
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points geometry={geometry} raycast={() => null}>
      <pointsMaterial color="#f4efff" size={0.09} sizeAttenuation transparent opacity={0.8} fog={false} />
    </points>
  );
}

interface BuildingProps {
  building: KingdomBuildingPlacement;
  /** Building base relative to its island's centre. */
  local: Vec3;
  riseStartRef: MutableRefObject<Map<string, number>>;
  onTap?: (key: string) => void;
}

function Building({ building, local, riseStartRef, onTap }: BuildingProps) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const start = riseStartRef.current.get(building.key);
    const scale = start === undefined ? 1 : riseScale(clock.elapsedTime - start);
    group.current.scale.set(1, Math.max(0.001, scale), 1);
  });
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > KINGDOM_TAP_MAX_TRAVEL_PX) return;
    onTap?.(building.key);
  };
  return (
    <group ref={group} position={local as [number, number, number]} onClick={handleClick} name={`building-${building.key}`}>
      {building.parts.map((part, i) => (
        <PartMesh key={i} part={part} />
      ))}
      {/* An invisible, generous tap target: small parts are hard to hit on a phone. */}
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}

function Island({
  position,
  radius,
  topColor,
  phase,
  animate,
  children,
}: {
  position: Vec3;
  radius: number;
  topColor: string;
  phase: number;
  animate: boolean;
  children?: ReactNode;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.position.y = position[1] + (animate ? floatOffset(clock.elapsedTime, phase) : 0);
  });
  return (
    <group ref={group} position={position as [number, number, number]}>
      <mesh position={[0, -0.11, 0]}>
        <cylinderGeometry args={[radius, radius * 0.92, 0.22, 7]} />
        <meshStandardMaterial color={topColor} flatShading roughness={0.95} />
      </mesh>
      <mesh position={[0, -0.22 - 0.6, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[radius * 0.92, 1.2, 7]} />
        <meshStandardMaterial color={ROCK} flatShading roughness={1} />
      </mesh>
      {children}
    </group>
  );
}

export interface KingdomSceneProps {
  realms: readonly KingdomRealmInput[];
  maxStage: number;
  onSelectBuilding?: (key: string) => void;
  reducedMotion: boolean;
  quality?: QualityTier;
  /** Current yaw (turns), owned by the adapter so drags and the idle turn share it. */
  yawRef: MutableRefObject<number>;
  /** True while the user is dragging (pauses the idle turn). */
  draggingRef: MutableRefObject<boolean>;
}

export default function KingdomScene({
  realms,
  maxStage,
  onSelectBuilding,
  reducedMotion,
  quality = DEFAULT_QUALITY_TIER,
  yawRef,
  draggingRef,
}: KingdomSceneProps) {
  const layout = useMemo(() => kingdomLayout(realms, maxStage), [realms, maxStage]);
  const animate = !reducedMotion;

  // Rise animations: every building on first show (staggered), then only
  // the ones whose stage went up since the previous render.
  const riseStart = useRef(new Map<string, number>());
  const previousStages = useRef<Record<string, number> | null>(null);
  const pendingRise = useRef<{ keys: string[]; stagger: boolean } | null>(null);
  useEffect(() => {
    const flat = realms.flatMap((r) => r.buildings);
    if (animate) {
      const first = previousStages.current === null;
      const keys = first ? flat.map((b) => b.key) : buildingsThatRose(previousStages.current, flat);
      // Never overwrite a pending rise with an empty one (React StrictMode runs effects twice).
      if (keys.length > 0) pendingRise.current = { keys, stagger: first };
    }
    previousStages.current = Object.fromEntries(flat.map((b) => [b.key, b.stage]));
  }, [realms, animate]);

  const crystals = useRef<THREE.Object3D[]>([]);
  const sceneRoot = useRef<THREE.Group>(null);
  useEffect(() => {
    const found: THREE.Object3D[] = [];
    sceneRoot.current?.traverse((o) => {
      if (o.userData.crystal) found.push(o);
    });
    crystals.current = found;
  }, [layout]);

  useFrame(({ camera, clock }, delta) => {
    if (pendingRise.current) {
      const { keys, stagger } = pendingRise.current;
      keys.forEach((key, i) => riseStart.current.set(key, clock.elapsedTime + (stagger ? i * MOUNT_RISE_STAGGER_SECONDS : 0)));
      pendingRise.current = null;
    }
    if (animate && !draggingRef.current) yawRef.current += delta * KINGDOM_AUTO_ROTATE_TURNS_PER_SECOND;
    const [x, y, z] = kingdomCameraPosition(yawRef.current);
    camera.position.set(x, y, z);
    camera.lookAt(0, 0.1, 0);
    if (animate) {
      crystals.current.forEach((crystal, i) => {
        crystal.rotation.y = clock.elapsedTime * 0.8 + i;
      });
    }
  });

  const buildingsByRealm = useMemo(() => {
    const map = new Map<string, KingdomBuildingPlacement[]>();
    for (const b of layout.buildings) map.set(b.realmKey, [...(map.get(b.realmKey) ?? []), b]);
    return map;
  }, [layout]);

  return (
    <group ref={sceneRoot}>
      <fog attach="fog" args={[SKY, 11, 24]} />
      <hemisphereLight args={['#cfc4ff', '#2a2148', 1.2]} />
      <directionalLight position={[4, 8, 5]} intensity={1.6} color="#fff1d6" />
      <directionalLight position={[-6, 3, -4]} intensity={0.7} color="#7fc4ff" />
      {quality === 'high' ? <Stars /> : null}

      <Island position={layout.keep.position} radius={layout.keep.radius} topColor="#5d5490" phase={0} animate={animate}>
        {layout.keep.parts.map((part, i) => (
          <PartMesh key={i} part={part} />
        ))}
        {/* The Heart Crystal lights the keep as the kingdom heals. */}
        <pointLight position={[0, 1.3, 0]} color="#9fe8ff" intensity={0.5 + 3 * layout.overallRestoration} distance={4} />
      </Island>

      {layout.islands.map((island, i) => (
        <Island
          key={island.realmKey}
          position={island.position}
          radius={island.radius}
          topColor={island.topColor}
          phase={1.3 + i * 1.7}
          animate={animate}
        >
          {island.trees.map((tree, t) => (
            <Tree key={t} position={[tree[0] - island.position[0], 0, tree[2] - island.position[2]]} />
          ))}
          {(buildingsByRealm.get(island.realmKey) ?? []).map((building) => (
            <Building
              key={building.key}
              building={building}
              local={[building.position[0] - island.position[0], 0, building.position[2] - island.position[2]]}
              riseStartRef={riseStart}
              onTap={onSelectBuilding}
            />
          ))}
        </Island>
      ))}
    </group>
  );
}
