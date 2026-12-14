// Pure scene description of the Campaign's 3D kingdom diorama
// (KingdomWorld): a central keep holding the Heart Crystal, ringed by one
// floating island per realm with that realm's buildings on it. Each
// building's look comes from its stage (0 ruined … 3 legendary), each
// island's colour and trees from how far its realm is restored.
//
// Display only: it reads stages the Campaign already derived from the
// ledger (core/campaign) and never computes or changes a Campaign number
// (Phase 14, AI-1/SR-7). Kept free of three.js and React so both renderer
// adapters build the identical scene from it (asserted in the parity
// suite) and it stays unit-testable in plain node. It doesn't import
// `core` either; the app maps its CampaignView onto KingdomRealmInput.

export type Vec3 = readonly [number, number, number];

export interface KingdomBuildingInput {
  key: string;
  name: string;
  /** 0 = ruined … maxStage = legendary. */
  stage: number;
}

export interface KingdomRealmInput {
  key: string;
  name: string;
  /** Realm colour (hex), as on its Campaign card. */
  color: string;
  buildings: readonly KingdomBuildingInput[];
}

export type PartShape = 'box' | 'cylinder' | 'cone' | 'pyramid' | 'crystal';

export interface KingdomPart {
  shape: PartShape;
  /** box: [width, height, depth]; cylinder/cone/pyramid: [radius, height, 0]; crystal: [radius, height, 0]. */
  size: Vec3;
  /** Centre of the part relative to the building's base. */
  offset: Vec3;
  /** Radians as [about y, about x, about z] (applied in that order); used for pyramids and toppled ruins. */
  rotation?: Vec3;
  color: string;
  /** 0–1 self-illumination (crystals, lit windows). */
  glow?: number;
}

export interface KingdomBuildingPlacement {
  key: string;
  name: string;
  realmKey: string;
  stage: number;
  /** Base centre in world space (y = island top). */
  position: Vec3;
  parts: KingdomPart[];
}

export interface KingdomIsland {
  realmKey: string;
  name: string;
  position: Vec3;
  radius: number;
  /** Grass/top colour: grey when ruined, the realm colour when fully restored. */
  topColor: string;
  /** 0–1 share of the realm's stages reached. */
  restoration: number;
  trees: Vec3[];
}

export interface KingdomLayout {
  keep: { position: Vec3; radius: number; parts: KingdomPart[] };
  islands: KingdomIsland[];
  buildings: KingdomBuildingPlacement[];
  /** 0–1 across every building; drives the Heart Crystal's glow. */
  overallRestoration: number;
}

export const KINGDOM_ISLAND_RING_RADIUS = 3.3;
export const KINGDOM_ISLAND_RADIUS = 1.45;
const KEEP_RADIUS = 1.15;
const BUILDING_SLOT_RADIUS = 0.72;
const MAX_TREES_PER_ISLAND = 5;

const RUIN_COLOR = '#5b5468';
const RUINED_GROUND = '#4b4560';
const STONE_COLOR = '#d8cfbd';
const STONE_DARK = '#a89f8e';
const GOLD = '#e8b64c';
const CRYSTAL = '#9fe8ff';
export const TREE_COLOR = '#3f9b5a';

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

/** Linear blend of two #rrggbb colours, returned as #rrggbb. */
export function mixHex(from: string, to: string, amount: number): string {
  const t = clamp01(amount);
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  let out = '#';
  for (let i = 0; i < 3; i++) {
    const value = Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * t);
    out += value.toString(16).padStart(2, '0');
  }
  return out;
}

function ruins(seed: number): KingdomPart[] {
  // A few toppled wall stubs; `seed` varies their angles per building.
  return [
    { shape: 'box', size: [0.34, 0.16, 0.1], offset: [-0.08, 0.08, 0.05], rotation: [seed * 0.7, 0.18, 0], color: RUIN_COLOR },
    { shape: 'box', size: [0.12, 0.26, 0.12], offset: [0.14, 0.13, -0.06], rotation: [seed * 1.3, -0.12, 0], color: RUIN_COLOR },
    { shape: 'box', size: [0.2, 0.08, 0.16], offset: [0.02, 0.04, 0.16], rotation: [seed, 0, 0.1], color: STONE_DARK },
  ];
}

function crown(height: number, legendary: boolean, roof: string): KingdomPart[] {
  return legendary
    ? [{ shape: 'crystal', size: [0.09, 0.26, 0], offset: [0, height + 0.18, 0], color: CRYSTAL, glow: 1 }]
    : [{ shape: 'cylinder', size: [0.015, 0.22, 0], offset: [0, height + 0.11, 0], color: roof }];
}

/** Restored building geometry. Archetype (0 tower, 1 hall, 2 spire) varies the silhouette within a realm. */
function restoredParts(archetype: number, stage: number, maxStage: number, roof: string): KingdomPart[] {
  const grown = stage >= 2;
  const legendary = stage >= maxStage;
  const windows = grown ? 0.6 : 0.25;
  if (archetype === 0) {
    const height = grown ? 0.78 : 0.5;
    return [
      { shape: 'cylinder', size: [0.2, height, 0], offset: [0, height / 2, 0], color: STONE_COLOR, glow: windows * 0.15 },
      { shape: 'cone', size: [0.27, 0.34, 0], offset: [0, height + 0.17, 0], color: roof },
      ...(grown ? [{ shape: 'cylinder' as const, size: [0.11, 0.42, 0] as Vec3, offset: [0.24, 0.21, 0.05] as Vec3, color: STONE_DARK }] : []),
      ...crown(height + 0.34, legendary, legendary ? GOLD : roof),
    ];
  }
  if (archetype === 1) {
    const width = grown ? 0.62 : 0.46;
    return [
      { shape: 'box', size: [width, 0.32, 0.38], offset: [0, 0.16, 0], color: STONE_COLOR, glow: windows * 0.15 },
      { shape: 'pyramid', size: [width * 0.78, 0.3, 0], offset: [0, 0.47, 0], rotation: [Math.PI / 4, 0, 0], color: roof },
      ...(grown ? [{ shape: 'box' as const, size: [0.08, 0.26, 0.08] as Vec3, offset: [width / 2 - 0.08, 0.6, 0.08] as Vec3, color: STONE_DARK }] : []),
      ...crown(0.62, legendary, legendary ? GOLD : roof),
    ];
  }
  const height = grown ? 0.95 : 0.62;
  return [
    { shape: 'box', size: [0.28, 0.24, 0.28], offset: [0, 0.12, 0], color: STONE_DARK },
    { shape: 'cone', size: [0.14, height, 0], offset: [0, 0.24 + height / 2, 0], color: roof, glow: grown ? 0.15 : 0 },
    ...(grown ? [{ shape: 'cone' as const, size: [0.07, 0.4, 0] as Vec3, offset: [0.19, 0.2, -0.06] as Vec3, color: roof }] : []),
    ...crown(0.24 + height, legendary, roof),
  ];
}

export function buildingParts(
  archetype: number,
  stage: number,
  maxStage: number,
  realmColor: string,
  seed = 0,
): KingdomPart[] {
  const s = Math.round(Math.min(maxStage, Math.max(0, Number.isFinite(stage) ? stage : 0)));
  if (s <= 0) return ruins(seed);
  return restoredParts(((archetype % 3) + 3) % 3, s, maxStage, realmColor);
}

function keepParts(overall: number): KingdomPart[] {
  const towers: KingdomPart[] = [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ].map(([x, z]) => ({ shape: 'cylinder', size: [0.13, 0.7, 0], offset: [x, 0.35, z], color: STONE_COLOR }));
  const roofs: KingdomPart[] = towers.map((t) => ({
    shape: 'cone',
    size: [0.17, 0.26, 0],
    offset: [t.offset[0], 0.83, t.offset[2]],
    color: '#6a4fb0',
  }));
  return [
    { shape: 'box', size: [0.84, 0.48, 0.84], offset: [0, 0.24, 0], color: STONE_COLOR },
    { shape: 'box', size: [0.44, 0.42, 0.44], offset: [0, 0.69, 0], color: STONE_DARK },
    ...towers,
    ...roofs,
    // The Heart Crystal: dim while the kingdom is in ruins, blazing once restored.
    { shape: 'crystal', size: [0.16, 0.46, 0], offset: [0, 1.25, 0], color: CRYSTAL, glow: 0.2 + 0.8 * clamp01(overall) },
  ];
}

/** Angle of realm `index` on the ring: the first two face the default camera. */
function realmAngle(index: number, count: number): number {
  return Math.PI / 2 + Math.PI / count + (index * 2 * Math.PI) / count;
}

export function kingdomLayout(realms: readonly KingdomRealmInput[], maxStage: number): KingdomLayout {
  const islands: KingdomIsland[] = [];
  const buildings: KingdomBuildingPlacement[] = [];
  let stagesDone = 0;
  let stagesTotal = 0;

  realms.forEach((realm, realmIndex) => {
    const angle = realmAngle(realmIndex, Math.max(1, realms.length));
    const centre: Vec3 = [
      Math.cos(angle) * KINGDOM_ISLAND_RING_RADIUS,
      0,
      Math.sin(angle) * KINGDOM_ISLAND_RING_RADIUS,
    ];
    const done = realm.buildings.reduce((sum, b) => sum + Math.min(maxStage, Math.max(0, b.stage || 0)), 0);
    const total = realm.buildings.length * maxStage;
    stagesDone += done;
    stagesTotal += total;
    const restoration = total > 0 ? done / total : 0;

    const count = realm.buildings.length;
    realm.buildings.forEach((building, i) => {
      // Slots spread around the island, the first facing the keep's side away from the centre.
      const slot = angle + (i * 2 * Math.PI) / Math.max(1, count);
      buildings.push({
        key: building.key,
        name: building.name,
        realmKey: realm.key,
        stage: building.stage,
        position: [centre[0] + Math.cos(slot) * BUILDING_SLOT_RADIUS, 0, centre[2] + Math.sin(slot) * BUILDING_SLOT_RADIUS],
        parts: buildingParts(i, building.stage, maxStage, realm.color, realmIndex + i * 0.37),
      });
    });

    const treeCount = Math.round(restoration * MAX_TREES_PER_ISLAND);
    const trees: Vec3[] = [];
    for (let t = 0; t < treeCount; t++) {
      // Between the building slots, near the rim.
      const treeAngle = angle + ((t + 0.5) * 2 * Math.PI) / MAX_TREES_PER_ISLAND + 0.31;
      const r = KINGDOM_ISLAND_RADIUS * (t % 2 === 0 ? 0.82 : 0.4);
      trees.push([centre[0] + Math.cos(treeAngle) * r, 0, centre[2] + Math.sin(treeAngle) * r]);
    }

    islands.push({
      realmKey: realm.key,
      name: realm.name,
      position: centre,
      radius: KINGDOM_ISLAND_RADIUS,
      topColor: mixHex(RUINED_GROUND, realm.color, 0.25 + 0.75 * restoration),
      restoration,
      trees,
    });
  });

  const overallRestoration = stagesTotal > 0 ? stagesDone / stagesTotal : 0;
  return {
    keep: { position: [0, 0, 0], radius: KEEP_RADIUS, parts: keepParts(overallRestoration) },
    islands,
    buildings,
    overallRestoration,
  };
}

// ---------------------------------------------------------------------
// Camera and motion (pure, shared by both adapters)
// ---------------------------------------------------------------------

/** Idle auto-turn, in turns per second (off under reduced motion). */
export const KINGDOM_AUTO_ROTATE_TURNS_PER_SECOND = 0.012;
export const KINGDOM_CAMERA_DISTANCE = 9.2;
export const KINGDOM_CAMERA_HEIGHT = 5.4;
/** Pixels of horizontal drag per full turn. */
export const KINGDOM_DRAG_PIXELS_PER_TURN = 900;
/** Pointer travel (px) beyond which a release ends a drag rather than tapping a building. */
export const KINGDOM_TAP_MAX_TRAVEL_PX = 8;

/** Camera position for a yaw in turns (0 = looking from +z at the keep). */
export function kingdomCameraPosition(yawTurns: number): Vec3 {
  const angle = yawTurns * Math.PI * 2;
  return [Math.sin(angle) * KINGDOM_CAMERA_DISTANCE, KINGDOM_CAMERA_HEIGHT, Math.cos(angle) * KINGDOM_CAMERA_DISTANCE];
}

export const RISE_DURATION_SECONDS = 0.75;

/**
 * 0→1 (with a slight overshoot) scale of a building rising after it is
 * restored or upgraded, `elapsedSeconds` after the rise began. 1 before
 * and after; easeOutBack.
 */
export function riseScale(elapsedSeconds: number): number {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds >= RISE_DURATION_SECONDS) return 1;
  if (elapsedSeconds <= 0) return 0;
  const t = elapsedSeconds / RISE_DURATION_SECONDS;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Keys of buildings whose stage went up between two renders (these play the rise). */
export function buildingsThatRose(
  previous: Readonly<Record<string, number>> | null,
  next: readonly KingdomBuildingInput[],
): string[] {
  if (!previous) return [];
  return next.filter((b) => b.stage > (previous[b.key] ?? 0)).map((b) => b.key);
}

/** Vertical bob (scene units) of a floating island or crystal; `phase` desynchronises them. */
export function floatOffset(elapsedSeconds: number, phase: number, amplitude = 0.06): number {
  return Math.sin(elapsedSeconds * 0.9 + phase) * amplitude;
}
