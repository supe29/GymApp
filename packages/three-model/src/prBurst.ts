// Pure particle math for the personal-record celebration burst
// (BodyModelHandle.celebrate, rendered by shared/PrBurstEffect.tsx).
// Seeded and time-driven, so both adapters place every particle
// identically at every moment (asserted in the parity suite). Purely
// decorative: it never reads or changes any training number (AI-1).

export const PR_BURST_PARTICLE_COUNT = 240;
export const PR_BURST_DURATION_SECONDS = 1.9;
/** Where the burst starts: chest height of the normalized body (feet 0, head 1.9). */
export const PR_BURST_ORIGIN: readonly [number, number, number] = [0, 1.25, 0];
const GRAVITY = -1.6;
/** Share of the burst's life before particles start fading out. */
const FADE_START = 0.55;

/** Lime (app accent), gold and white. */
export const PR_BURST_COLORS: readonly string[] = ['#c6ff3d', '#ffd166', '#ffffff'];

export interface BurstParticleSeed {
  /** Unit launch direction, biased upward. */
  direction: readonly [number, number, number];
  /** Launch speed in scene units per second. */
  speed: number;
  /** Index into PR_BURST_COLORS. */
  colorIndex: number;
}

/** mulberry32: tiny deterministic PRNG, so every run gets the same burst. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function prBurstSeeds(count: number = PR_BURST_PARTICLE_COUNT, seed = 29): BurstParticleSeed[] {
  const random = seededRandom(seed);
  const seeds: BurstParticleSeed[] = [];
  for (let i = 0; i < count; i++) {
    const azimuth = random() * Math.PI * 2;
    // Mostly upward: cos(polar) between 0.15 and 1.
    const up = 0.15 + random() * 0.85;
    const side = Math.sqrt(1 - up * up);
    seeds.push({
      direction: [Math.cos(azimuth) * side, up, Math.sin(azimuth) * side],
      speed: 0.9 + random() * 1.3,
      colorIndex: Math.floor(random() * PR_BURST_COLORS.length) % PR_BURST_COLORS.length,
    });
  }
  return seeds;
}

/** A particle's position `elapsedSeconds` after the burst starts (ballistic, from PR_BURST_ORIGIN). */
export function prBurstPosition(particle: BurstParticleSeed, elapsedSeconds: number): [number, number, number] {
  const t = Math.max(0, elapsedSeconds);
  const [dx, dy, dz] = particle.direction;
  const [ox, oy, oz] = PR_BURST_ORIGIN;
  return [
    ox + dx * particle.speed * t,
    oy + dy * particle.speed * t + 0.5 * GRAVITY * t * t,
    oz + dz * particle.speed * t,
  ];
}

/** Opacity of the whole burst: full, then fading to 0 at PR_BURST_DURATION_SECONDS. */
export function prBurstOpacity(elapsedSeconds: number): number {
  const life = elapsedSeconds / PR_BURST_DURATION_SECONDS;
  if (!Number.isFinite(life) || life < 0 || life >= 1) return 0;
  if (life <= FADE_START) return 1;
  return 1 - (life - FADE_START) / (1 - FADE_START);
}
