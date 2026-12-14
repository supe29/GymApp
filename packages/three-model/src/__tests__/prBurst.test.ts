import {
  PR_BURST_COLORS,
  PR_BURST_DURATION_SECONDS,
  PR_BURST_ORIGIN,
  PR_BURST_PARTICLE_COUNT,
  prBurstOpacity,
  prBurstPosition,
  prBurstSeeds,
} from '../prBurst';

describe('prBurst', () => {
  test('seeds are deterministic, upward and use the palette', () => {
    const seeds = prBurstSeeds();
    expect(seeds).toHaveLength(PR_BURST_PARTICLE_COUNT);
    expect(prBurstSeeds()).toEqual(seeds);
    for (const seed of seeds) {
      expect(Math.hypot(...seed.direction)).toBeCloseTo(1, 10);
      expect(seed.direction[1]).toBeGreaterThan(0);
      expect(seed.colorIndex).toBeGreaterThanOrEqual(0);
      expect(seed.colorIndex).toBeLessThan(PR_BURST_COLORS.length);
    }
  });

  test('particles start at the origin and fly outward', () => {
    const [seed] = prBurstSeeds(1);
    expect(prBurstPosition(seed, 0)).toEqual([...PR_BURST_ORIGIN]);
    const later = prBurstPosition(seed, 0.3);
    const distance = Math.hypot(later[0] - PR_BURST_ORIGIN[0], later[1] - PR_BURST_ORIGIN[1], later[2] - PR_BURST_ORIGIN[2]);
    expect(distance).toBeGreaterThan(0);
  });

  test('opacity is full, then fades out by the end of the burst', () => {
    expect(prBurstOpacity(0)).toBe(1);
    expect(prBurstOpacity(PR_BURST_DURATION_SECONDS * 0.8)).toBeGreaterThan(0);
    expect(prBurstOpacity(PR_BURST_DURATION_SECONDS * 0.8)).toBeLessThan(1);
    expect(prBurstOpacity(PR_BURST_DURATION_SECONDS)).toBe(0);
    expect(prBurstOpacity(-1)).toBe(0);
  });
});
