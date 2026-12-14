import {
  KINGDOM_ISLAND_RING_RADIUS,
  RISE_DURATION_SECONDS,
  buildingParts,
  buildingsThatRose,
  kingdomCameraPosition,
  kingdomLayout,
  mixHex,
  riseScale,
  type KingdomRealmInput,
} from '../kingdom/kingdomLayout';

const MAX = 3;

function realms(stages: Record<string, number> = {}): KingdomRealmInput[] {
  return [
    ['emberforge', '#d9622b', ['ember_forge', 'armory', 'fire_watchtower']],
    ['skyreach', '#4a7fd6', ['floating_library', 'sky_bridge', 'beacon']],
    ['titanhold', '#8a6d4b', ['stronghold', 'arena', 'stoneworks']],
    ['everbloom', '#3f9b5a', ['spirit_garden', 'healing_shrine', 'crystal_springs']],
  ].map(([key, color, buildings]) => ({
    key: key as string,
    name: key as string,
    color: color as string,
    buildings: (buildings as string[]).map((b) => ({ key: b, name: b, stage: stages[b] ?? 0 })),
  }));
}

describe('kingdomLayout', () => {
  test('one island per realm on the ring, every building placed on its own island', () => {
    const layout = kingdomLayout(realms(), MAX);
    expect(layout.islands).toHaveLength(4);
    expect(layout.buildings).toHaveLength(12);
    for (const island of layout.islands) {
      expect(Math.hypot(island.position[0], island.position[2])).toBeCloseTo(KINGDOM_ISLAND_RING_RADIUS, 10);
      for (const b of layout.buildings.filter((x) => x.realmKey === island.realmKey)) {
        expect(Math.hypot(b.position[0] - island.position[0], b.position[2] - island.position[2])).toBeLessThan(island.radius);
      }
    }
    const keys = new Set(layout.buildings.map((b) => b.key));
    expect(keys.size).toBe(12);
  });

  test('a ruined kingdom has no trees, grey ground and a dim Heart Crystal', () => {
    const ruined = kingdomLayout(realms(), MAX);
    expect(ruined.overallRestoration).toBe(0);
    expect(ruined.islands.every((i) => i.trees.length === 0)).toBe(true);
    const restored = kingdomLayout(realms({ ember_forge: 3, armory: 3, fire_watchtower: 3 }), MAX);
    const ember = restored.islands.find((i) => i.realmKey === 'emberforge');
    expect(ember?.restoration).toBe(1);
    expect(ember?.topColor).toBe('#d9622b');
    expect(ember?.trees.length).toBeGreaterThan(0);
    const crystalGlow = (l: ReturnType<typeof kingdomLayout>) => l.keep.parts.find((p) => p.shape === 'crystal')?.glow ?? 0;
    expect(crystalGlow(restored)).toBeGreaterThan(crystalGlow(ruined));
  });

  test('stage changes the building: ruins, restored, grown, legendary crystal', () => {
    const ruins = buildingParts(0, 0, MAX, '#d9622b');
    expect(ruins.every((p) => p.color !== '#d9622b')).toBe(true);
    const restored = buildingParts(0, 1, MAX, '#d9622b');
    expect(restored.some((p) => p.color === '#d9622b')).toBe(true);
    expect(buildingParts(0, 2, MAX, '#d9622b').length).toBeGreaterThan(restored.length);
    expect(buildingParts(0, 3, MAX, '#d9622b').some((p) => p.shape === 'crystal' && (p.glow ?? 0) > 0)).toBe(true);
    expect(restored.some((p) => p.shape === 'crystal')).toBe(false);
    // Out-of-range stages are clamped rather than throwing.
    expect(buildingParts(1, 9, MAX, '#d9622b')).toEqual(buildingParts(1, 3, MAX, '#d9622b'));
    expect(buildingParts(2, Number.NaN, MAX, '#d9622b', 0)).toEqual(buildingParts(2, 0, MAX, '#d9622b', 0));
  });

  test('archetypes give each realm three different silhouettes', () => {
    const shapes = [0, 1, 2].map((a) => buildingParts(a, 1, MAX, '#4a7fd6').map((p) => p.shape).join());
    expect(new Set(shapes).size).toBe(3);
  });

  test('only buildings whose stage went up rise', () => {
    expect(buildingsThatRose(null, [{ key: 'a', name: 'a', stage: 1 }])).toEqual([]);
    expect(
      buildingsThatRose({ a: 1, b: 2 }, [
        { key: 'a', name: 'a', stage: 2 },
        { key: 'b', name: 'b', stage: 2 },
        { key: 'c', name: 'c', stage: 1 },
      ]),
    ).toEqual(['a', 'c']);
  });

  test('rise scale runs 0 -> overshoot -> 1', () => {
    expect(riseScale(0)).toBe(0);
    expect(riseScale(RISE_DURATION_SECONDS)).toBe(1);
    const samples = Array.from({ length: 20 }, (_, i) => riseScale((i / 20) * RISE_DURATION_SECONDS));
    expect(Math.max(...samples)).toBeGreaterThan(1);
  });

  test('camera orbits at a fixed distance and height', () => {
    const a = kingdomCameraPosition(0);
    const b = kingdomCameraPosition(0.37);
    expect(a[1]).toBe(b[1]);
    expect(Math.hypot(a[0], a[2])).toBeCloseTo(Math.hypot(b[0], b[2]), 10);
  });

  test('mixHex blends and clamps', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#000000', '#ffffff', 2)).toBe('#ffffff');
  });
});
