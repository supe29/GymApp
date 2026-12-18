// Phase 18 (spec.md FR-11): the avatar world's contract, shared by the web
// and native adapters and by the app. Pure — no React, no three.js.

/** One zone per main tab that has a world view (FR-11.1). */
export const ZONE_IDS = ['workout', 'planning', 'nutrition', 'progress'] as const;
export type ZoneId = (typeof ZONE_IDS)[number];

/** Capitalised zone names, as used in the `world.glb` empties. */
export const ZONE_NAMES: Record<ZoneId, string> = {
  workout: 'Workout',
  planning: 'Planning',
  nutrition: 'Nutrition',
  progress: 'Progress',
};

/** The camera mark for a zone: `Cam_Workout`, … (World & camera sheet, row 2). */
export function camEmptyName(zone: ZoneId): string {
  return `Cam_${ZONE_NAMES[zone]}`;
}

/** Where the avatar stands in a zone: `Spot_Workout`, … */
export function spotEmptyName(zone: ZoneId): string {
  return `Spot_${ZONE_NAMES[zone]}`;
}

/** The avatar's clips, named as in `avatar.glb` (Tab behaviour sheet). */
export const AVATAR_CLIPS = ['Idle', 'Squat', 'Write', 'Eat'] as const;
export type AvatarClip = (typeof AVATAR_CLIPS)[number];

/** FR-11.1: what the avatar does in each zone. Reduced motion plays Idle everywhere (UX-14). */
export const ZONE_CLIPS: Record<ZoneId, AvatarClip> = {
  workout: 'Squat',
  planning: 'Write',
  nutrition: 'Eat',
  progress: 'Idle',
};

/** The clip for a zone, honouring reduced motion. */
export function clipForZone(zone: ZoneId, reducedMotion: boolean): AvatarClip {
  return reducedMotion ? 'Idle' : ZONE_CLIPS[zone];
}

/**
 * How the world renders right now (NFR-9):
 * - `live`: renders every frame;
 * - `paused`: draws only while the camera is still moving, then stops (another 3D view is open);
 * - `hidden`: not shown, and no frames are drawn at all.
 */
export type WorldRenderMode = 'live' | 'paused' | 'hidden';

/** The react-three-fiber frame loop for each render mode. */
export function frameloopFor(mode: WorldRenderMode): 'always' | 'demand' | 'never' {
  if (mode === 'live') return 'always';
  if (mode === 'paused') return 'demand';
  return 'never';
}

export interface AvatarWorldProps {
  /** The zone to show. Kept at the last zone while the world is hidden. */
  zone: ZoneId;
  renderMode: WorldRenderMode;
  /** UX-14: cut the camera to the zone instead of easing, and play Idle. */
  reducedMotion?: boolean;
  /** FR-11.4: the avatar's `Fat` and `Muscular` shape keys, 0..1. Default Fat 0.5, Muscular 0. */
  bodyShape?: { Fat: number; Muscular: number };
  /** The app's screen background: the scene's clear and fog colour. */
  backgroundColor?: string;
  /** The app's accent: the colour of the one rim light. */
  accentColor?: string;
  testID?: string;
}
