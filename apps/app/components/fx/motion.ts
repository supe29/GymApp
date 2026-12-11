import { Easing, FadeInDown, useReducedMotion, type WithSpringConfig } from 'react-native-reanimated';

/** Snappy, slightly bouncy — presses, pops and reveals. */
export const SPRING: WithSpringConfig = { damping: 14, stiffness: 190, mass: 0.8 };
/** Slow and smooth — meters filling and art settling. */
export const SOFT_SPRING: WithSpringConfig = { damping: 22, stiffness: 90, mass: 1 };
export const EASE_OUT = Easing.out(Easing.cubic);
export const EASE_IN_OUT = Easing.inOut(Easing.sin);

/**
 * The single switch for app motion (Campaign, workout session). When the OS asks for reduced motion
 * (NFR-5), ambient loops, shakes and bursts are skipped; state is never
 * delayed by an animation either way.
 */
export function useMotion(): { reduced: boolean } {
  return { reduced: useReducedMotion() };
}

/** Panels sliding in one after another; `undefined` (no animation) when motion is reduced. */
export function staggerIn(index: number, reduced: boolean) {
  if (reduced) return undefined;
  return FadeInDown.delay(Math.min(index, 10) * 60)
    .duration(420)
    .easing(EASE_OUT);
}

/** A tiny deterministic PRNG so particle layouts are stable between renders. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
