// Phase 18: the placeholder world's layout and the camera move between zones
// (World & camera sheet, rows 5–6). Pure, so both renderers draw the same world
// and the easing is unit-tested. When `world.glb` arrives, the camera reads the
// same `Cam_`/`Spot_` empties from it instead of from PLACEHOLDER_EMPTIES.

import { ZONE_IDS, type ZoneId } from './worldTypes';

export type Vec3 = [number, number, number];

/** FR-11.2: a zone change eases the camera over about 1 s. */
export const CAMERA_EASE_SECONDS = 1;
/** A frame longer than this (after a pause or the app waking) counts as this long. */
export const MAX_FRAME_DELTA_SECONDS = 0.1;
/**
 * The camera looks at this height above the avatar's spot: a little below the
 * avatar's middle, so the figure sits centred in the part of the strip above
 * its faded lower edge.
 */
export const LOOK_HEIGHT = 0.8;
/** Vertical field of view of the world camera, in degrees (both adapters). */
export const CAMERA_FOV = 45;
/**
 * How much height the strip shows at the avatar's spot: the avatar (about
 * 1.75 m) with room above its head, and the zone's hero object behind it.
 */
export const FRAMED_HEIGHT = 2.6;
/** The camera stands this much above the look point, looking slightly down. */
export const CAMERA_RISE = 0.4;
/** Side of the one square room that holds all four zones, in metres. */
export const ROOM_SIZE = 12;
export const WALL_HEIGHT = 3.2;
export const WALL_THICKNESS = 0.2;
/** Side of a zone's floor mat. */
export const ZONE_SIZE = 3.6;

/**
 * Zones are the four corners of one room (an apartment gym), in ring order, so
 * each zone is next to two others and diagonal to one (the one hidden, NFR-9).
 * The floor and walls are continuous, so a camera move never shows a void.
 */
export const ZONE_CENTERS: Record<ZoneId, Vec3> = {
  workout: [-3, 0, -3],
  planning: [3, 0, -3],
  nutrition: [3, 0, 3],
  progress: [-3, 0, 3],
};

/**
 * The zone's turn about the vertical axis, so its local -z (where its props
 * stand) points into the room's corner, away from the camera near the centre.
 */
export function zoneRotationY(zone: ZoneId): number {
  const [cx, , cz] = ZONE_CENTERS[zone];
  return Math.atan2(-cx, -cz);
}

/** The world's colours. The app passes its own background and accent (theme.ts). */
export interface WorldTheme {
  /** Scene clear colour and fog colour: the app's screen background, so the world fades into the UI. */
  background: string;
  /** The single accent light's colour (the app's lime). */
  accent: string;
}

export const DEFAULT_WORLD_THEME: WorldTheme = { background: '#0b0d10', accent: '#c6ff3d' };

/** Fog starts a little past the active zone's spot and swallows everything beyond the room. */
export const FOG_NEAR = 6;
export const FOG_FAR = 16;

/** Dark, near-neutral mat tones per zone on the shared floor: rubber, dark oak, slate, charcoal. */
export const ZONE_COLORS: Record<ZoneId, string> = {
  workout: '#1b1d21',
  planning: '#231f1b',
  nutrition: '#1f2326',
  progress: '#1e1d23',
};

export const ROOM_FLOOR_COLOR = '#1c1e22';
export const WALL_COLOR = '#2a2d33';

/** A simple block standing in for furniture until `world.glb` exists. */
export interface PlaceholderProp {
  size: Vec3;
  /** Offset from the zone centre. */
  offset: Vec3;
  color: string;
  /** Part of the zone's hero object: lighter, with a faint accent outline, so it reads on the dark. */
  hero?: boolean;
  /** Turn about the vertical axis, in the zone's frame. */
  rotationY?: number;
  /** Tilt within the prop's own front plane (applied before rotationY). */
  rotationZ?: number;
}

/** Opacity of the accent outline on hero objects: a hint of lime, not a glow. */
export const HERO_EDGE_OPACITY = 0.35;

/** Where the Progress mirror stands (zone frame): off to one side, angled at the podium. */
const MIRROR_CENTRE: Vec3 = [-1.6, 1.0, -1.1];
const MIRROR_TURN = 0.7;

/** A point `across` metres along the mirror's face and `out` metres in front of it, at height `y`. */
function onMirror(across: number, y: number, out: number): Vec3 {
  const [mx, , mz] = MIRROR_CENTRE;
  return [
    mx + across * Math.cos(MIRROR_TURN) + out * Math.sin(MIRROR_TURN),
    y,
    mz - across * Math.sin(MIRROR_TURN) + out * Math.cos(MIRROR_TURN),
  ];
}

/**
 * The mirror: a frame with the faint lime outline, dark glass a little in
 * front of it, and two pale diagonal streaks that read as a reflection —
 * instead of one blank slab.
 */
const MIRROR: PlaceholderProp[] = [
  {
    size: [0.9, 1.9, 0.05],
    offset: onMirror(0, 1.0, 0),
    color: '#3a4048',
    hero: true,
    rotationY: MIRROR_TURN,
  },
  {
    size: [0.8, 1.8, 0.02],
    offset: onMirror(0, 1.0, 0.035),
    color: '#161c22',
    rotationY: MIRROR_TURN,
  },
  {
    size: [0.07, 1.1, 0.005],
    offset: onMirror(-0.12, 1.15, 0.05),
    color: '#55616d',
    rotationY: MIRROR_TURN,
    rotationZ: -0.45,
  },
  {
    size: [0.03, 0.8, 0.005],
    offset: onMirror(0.08, 1.0, 0.05),
    color: '#46515c',
    rotationY: MIRROR_TURN,
    rotationZ: -0.45,
  },
];

/** Recognisable silhouettes: a squat rack, a desk, a kitchen counter, a podium. */
export const ZONE_PROPS: Record<ZoneId, PlaceholderProp[]> = {
  workout: [
    { size: [0.15, 2.2, 0.15], offset: [-1.1, 1.1, -1.6], color: '#717880', hero: true },
    { size: [0.15, 2.2, 0.15], offset: [1.1, 1.1, -1.6], color: '#717880', hero: true },
    { size: [2.6, 0.08, 0.08], offset: [0, 1.5, -1.6], color: '#9aa0a7', hero: true },
    { size: [0.1, 0.5, 0.5], offset: [-1.25, 1.5, -1.6], color: '#24272c' },
    { size: [0.1, 0.5, 0.5], offset: [1.25, 1.5, -1.6], color: '#24272c' },
  ],
  planning: [
    { size: [1.8, 0.08, 0.9], offset: [0, 0.78, -1.2], color: '#614e3b', hero: true },
    { size: [0.08, 0.78, 0.8], offset: [-0.8, 0.39, -1.2], color: '#3a2f25' },
    { size: [0.08, 0.78, 0.8], offset: [0.8, 0.39, -1.2], color: '#3a2f25' },
    { size: [0.45, 0.04, 0.32], offset: [0.2, 0.84, -1.1], color: '#9a968d' },
  ],
  nutrition: [
    { size: [2.4, 0.95, 0.7], offset: [0, 0.475, -1.5], color: '#4a4d51', hero: true },
    { size: [2.4, 0.06, 0.74], offset: [0, 0.98, -1.5], color: '#6c7177', hero: true },
    { size: [0.35, 0.12, 0.35], offset: [-0.5, 1.07, -1.45], color: '#7d7158' },
    { size: [0.3, 0.25, 0.3], offset: [0.6, 1.13, -1.45], color: '#6e4f47' },
  ],
  progress: [
    { size: [1.6, 0.3, 1.6], offset: [0, 0.15, 0], color: '#3a3a3f', hero: true },
    ...MIRROR,
  ],
};

/** The empties a world must contain: camera mark and avatar spot per zone, in world space. */
export interface ZoneEmpties {
  cam: Vec3;
  spot: Vec3;
}

/** Height of the floor's top surface, where the avatar stands. */
const FLOOR_TOP = 0;
/**
 * Where the avatar stands in each zone, in the zone's frame (x across, y up,
 * -z towards the corner): in front of the rack and desk, beside the end of
 * the kitchen counter (so the counter never hides the eating), and on top of
 * the podium.
 */
export const SPOT_OFFSETS: Record<ZoneId, Vec3> = {
  workout: [0, 0, 0],
  planning: [0, 0, 0],
  nutrition: [1.55, 0, -0.75],
  progress: [0, 0.3, 0],
};

/** A point in a zone's frame, in world space. */
export function zoneToWorld(zone: ZoneId, local: Vec3): Vec3 {
  const theta = zoneRotationY(zone);
  const [cx, cy, cz] = ZONE_CENTERS[zone];
  const [x, y, z] = local;
  return [
    cx + x * Math.cos(theta) + z * Math.sin(theta),
    cy + y,
    cz - x * Math.sin(theta) + z * Math.cos(theta),
  ];
}

/** Zones where the avatar slowly turns on the spot (radians per second). Off under reduced motion. */
export const TURNTABLE_SPEED: Partial<Record<ZoneId, number>> = { progress: (Math.PI * 2) / 24 };

/** The avatar fades in over this long after arriving at a zone's spot, instead of popping in. */
export const AVATAR_FADE_IN_SECONDS = 0.2;

/** The avatar's opacity `elapsed` seconds after it arrived. */
export function avatarFadeOpacity(elapsed: number): number {
  const x = Math.min(1, Math.max(0, elapsed / AVATAR_FADE_IN_SECONDS));
  return x * x * (3 - 2 * x);
}
/** The avatar turns this far off facing the camera, for a three-quarter view. */
export const AVATAR_TURN = 0.35;

/**
 * The avatar's facing at a placeholder spot (the `Spot_` empty's turn about y):
 * towards the zone's camera, a little off-axis.
 */
export function placeholderSpotYaw(zone: ZoneId): number {
  return zoneRotationY(zone) + AVATAR_TURN;
}
/**
 * How far from the look point the camera stands so the strip shows
 * FRAMED_HEIGHT there, at CAMERA_FOV.
 */
export function framingDistance(framedHeight = FRAMED_HEIGHT, fovDegrees = CAMERA_FOV): number {
  return framedHeight / (2 * Math.tan((fovDegrees * Math.PI) / 360));
}

/**
 * The camera stands in front of the spot, towards the middle of the room.
 * Every camera ends up near the centre, so a zone change is mostly a turn on
 * the spot: short paths, and the view always sweeps across walls.
 */
const CAMERA_DISTANCE = Math.sqrt(framingDistance() ** 2 - CAMERA_RISE ** 2);
const CAMERA_HEIGHT = LOOK_HEIGHT + CAMERA_RISE;

function placeholderEmpties(zone: ZoneId): ZoneEmpties {
  const [sx, sy, sz] = zoneToWorld(zone, SPOT_OFFSETS[zone]);
  const spotY = FLOOR_TOP + sy;
  // The camera stands along the zone's +z (towards the room centre) from the spot.
  const theta = zoneRotationY(zone);
  return {
    cam: [
      sx + Math.sin(theta) * CAMERA_DISTANCE,
      spotY + CAMERA_HEIGHT,
      sz + Math.cos(theta) * CAMERA_DISTANCE,
    ],
    spot: [sx, spotY, sz],
  };
}

/** The placeholder world's `Cam_`/`Spot_` positions (World & camera sheet, row 5). */
export const PLACEHOLDER_EMPTIES: Record<ZoneId, ZoneEmpties> = Object.fromEntries(
  ZONE_IDS.map((zone) => [zone, placeholderEmpties(zone)]),
) as Record<ZoneId, ZoneEmpties>;

/**
 * NFR-9: the active zone and the two next to it; the diagonal zone is hidden.
 * While the camera is still leaving a zone, that zone stays visible too.
 */
export function visibleZones(active: ZoneId, leaving: ZoneId | null = null): ZoneId[] {
  const i = ZONE_IDS.indexOf(active);
  const n = ZONE_IDS.length;
  const zones = [ZONE_IDS[(i + n - 1) % n], active, ZONE_IDS[(i + 1) % n]];
  return leaving && !zones.includes(leaving) ? [...zones, leaving] : zones;
}

/** A camera position and the point it looks at. */
export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

/** The pose for a zone, from its empties: at `Cam_`, looking at `Spot_` + LOOK_HEIGHT. */
export function cameraPoseFromEmpties(empties: ZoneEmpties): CameraPose {
  const [sx, sy, sz] = empties.spot;
  return { position: [...empties.cam], target: [sx, sy + LOOK_HEIGHT, sz] };
}

export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function lerpPose(from: CameraPose, to: CameraPose, t: number): CameraPose {
  return {
    position: lerp3(from.position, to.position, t),
    target: lerp3(from.target, to.target, t),
  };
}

/** An in-progress camera move. `progress` runs from 0 to 1. */
export interface CameraTransition {
  from: CameraPose;
  to: CameraPose;
  progress: number;
}

/**
 * Starts a move to `to`. With no current pose (the first frame), or under
 * reduced motion (UX-14), the camera cuts: the move is already finished.
 */
export function startCameraTransition(
  current: CameraPose | null,
  to: CameraPose,
  reducedMotion: boolean,
): CameraTransition {
  if (!current || reducedMotion) return { from: to, to, progress: 1 };
  return { from: current, to, progress: 0 };
}

/** Advances a move by one frame; returns the next transition and the pose to show. */
export function stepCameraTransition(
  transition: CameraTransition,
  deltaSeconds: number,
): { transition: CameraTransition; pose: CameraPose; done: boolean } {
  const delta = Math.min(Math.max(deltaSeconds, 0), MAX_FRAME_DELTA_SECONDS);
  const progress = Math.min(1, transition.progress + delta / CAMERA_EASE_SECONDS);
  const next = { ...transition, progress };
  return {
    transition: next,
    pose: lerpPose(transition.from, transition.to, easeInOutCubic(progress)),
    done: progress >= 1,
  };
}

/** How far behind the looked-at point (away from the camera) and above it the rim light sits. */
export const RIM_LIGHT_BEHIND = 2.2;
export const RIM_LIGHT_ABOVE = 1.4;

/** The accent rim light's position for a camera pose: behind and above what the camera looks at. */
export function rimLightPosition(pose: CameraPose): Vec3 {
  const [px, , pz] = pose.position;
  const [tx, ty, tz] = pose.target;
  const length = Math.hypot(tx - px, tz - pz) || 1;
  return [
    tx + ((tx - px) / length) * RIM_LIGHT_BEHIND,
    ty + RIM_LIGHT_ABOVE,
    tz + ((tz - pz) / length) * RIM_LIGHT_BEHIND,
  ];
}
