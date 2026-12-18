// Phase 18: the world built in code until `world.glb` exists (World & camera
// sheet, row 5). Four coloured zones in one room, with the same named
// `Cam_`/`Spot_` empties the real world will have, so the camera code reads
// them the same way from either. Procedural geometry only: no asset licence.

import { useMemo } from 'react';
import * as THREE from 'three';

import {
  PLACEHOLDER_EMPTIES,
  ROOM_FLOOR_COLOR,
  ZONE_CENTERS,
  ZONE_COLORS,
  ZONE_PROPS,
  ZONE_SIZE,
  type PlaceholderProp,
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

export default function PlaceholderWorld({ visible }: { visible: readonly ZoneId[] }) {
  return (
    <group name="PlaceholderWorld">
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[ZONE_SIZE * 2 + 4, 0.1, ZONE_SIZE * 2 + 4]} />
        <meshLambertMaterial color={ROOM_FLOOR_COLOR} />
      </mesh>
      {ZONE_IDS.map((zone) => (
        <group
          key={zone}
          name={`Zone_${ZONE_NAMES[zone]}`}
          position={ZONE_CENTERS[zone]}
          visible={visible.includes(zone)}
        >
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[ZONE_SIZE, 0.1, ZONE_SIZE]} />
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
