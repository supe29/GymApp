// Phase 18: the world built in code until `world.glb` exists (World & camera
// sheet, row 5). One room — a continuous floor and four walls — with a zone in
// each corner, and the same named `Cam_`/`Spot_` empties the real world will
// have, so the camera code reads them the same way from either. Procedural
// geometry only: no asset licence.

import { useMemo } from 'react';
import * as THREE from 'three';

import {
  PLACEHOLDER_EMPTIES,
  ROOM_FLOOR_COLOR,
  ROOM_SIZE,
  WALL_COLOR,
  WALL_HEIGHT,
  WALL_THICKNESS,
  ZONE_CENTERS,
  ZONE_COLORS,
  ZONE_PROPS,
  zoneRotationY,
  ZONE_SIZE,
  type PlaceholderProp,
  type Vec3,
} from './worldLayout';
import { camEmptyName, spotEmptyName, ZONE_IDS, ZONE_NAMES, type ZoneId } from './worldTypes';

function Block({ prop }: { prop: PlaceholderProp }) {
  const color = useMemo(() => new THREE.Color(prop.color), [prop.color]);
  return (
    <mesh position={prop.offset}>
      <boxGeometry args={prop.size} />
      <meshLambertMaterial color={color} />
    </mesh>
  );
}

const HALF = ROOM_SIZE / 2;
/** Four walls closing the room: [position, size]. */
const WALLS: [Vec3, Vec3][] = [
  [
    [0, WALL_HEIGHT / 2, -HALF],
    [ROOM_SIZE, WALL_HEIGHT, WALL_THICKNESS],
  ],
  [
    [0, WALL_HEIGHT / 2, HALF],
    [ROOM_SIZE, WALL_HEIGHT, WALL_THICKNESS],
  ],
  [
    [-HALF, WALL_HEIGHT / 2, 0],
    [WALL_THICKNESS, WALL_HEIGHT, ROOM_SIZE],
  ],
  [
    [HALF, WALL_HEIGHT / 2, 0],
    [WALL_THICKNESS, WALL_HEIGHT, ROOM_SIZE],
  ],
];

export default function PlaceholderWorld({ visible }: { visible: readonly ZoneId[] }) {
  return (
    <group name="PlaceholderWorld">
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[ROOM_SIZE, 0.1, ROOM_SIZE]} />
        <meshLambertMaterial color={ROOM_FLOOR_COLOR} />
      </mesh>
      {WALLS.map(([position, size], i) => (
        <mesh key={i} position={position}>
          <boxGeometry args={size} />
          <meshLambertMaterial color={WALL_COLOR} />
        </mesh>
      ))}
      {ZONE_IDS.map((zone) => (
        <group
          key={zone}
          name={`Zone_${ZONE_NAMES[zone]}`}
          position={ZONE_CENTERS[zone]}
          rotation={[0, zoneRotationY(zone), 0]}
          visible={visible.includes(zone)}
        >
          {/* A thin mat on the shared floor marks the zone. */}
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[ZONE_SIZE, 0.02, ZONE_SIZE]} />
            <meshLambertMaterial color={ZONE_COLORS[zone]} />
          </mesh>
          {ZONE_PROPS[zone].map((prop, i) => (
            <Block key={i} prop={prop} />
          ))}
        </group>
      ))}
      {/* Empties sit at the root in world space, like Blender exports them. */}
      {ZONE_IDS.map((zone) => (
        <group key={`empties-${zone}`}>
          <object3D name={camEmptyName(zone)} position={PLACEHOLDER_EMPTIES[zone].cam} />
          <object3D name={spotEmptyName(zone)} position={PLACEHOLDER_EMPTIES[zone].spot} />
        </group>
      ))}
    </group>
  );
}
