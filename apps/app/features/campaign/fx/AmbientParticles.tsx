import type { RealmKey } from 'core';
import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { seededRandom, useCampaignMotion } from './motion';

export type ParticlePreset = RealmKey | 'kingdom' | 'arena' | 'celebration';

interface PresetSpec {
  colors: string[];
  size: [number, number];
  /** How far a particle travels up (px, negative = down) over one cycle. */
  rise: [number, number];
  /** Sideways sway amplitude (px). */
  sway: number;
  duration: [number, number];
  /** Where particles start, as a 0–100 % band of the height. */
  band: [number, number];
  peakOpacity: number;
  /** Wide, soft shapes (clouds) instead of dots. */
  wisp?: boolean;
  /** Twinkle (scale pulse) instead of a smooth fade. */
  twinkle?: boolean;
}

const PRESETS: Record<ParticlePreset, PresetSpec> = {
  emberforge: { colors: ['#ffb347', '#ff7a2b', '#ffd27a'], size: [3, 5], rise: [60, 120], sway: 10, duration: [2600, 4200], band: [55, 100], peakOpacity: 0.95 },
  skyreach: { colors: ['#ffffff', '#e4ecff'], size: [26, 46], rise: [-6, 6], sway: 40, duration: [9000, 14000], band: [10, 70], peakOpacity: 0.35, wisp: true },
  titanhold: { colors: ['#f1dfb8', '#d8c39a'], size: [2, 3], rise: [20, 45], sway: 18, duration: [5000, 8000], band: [20, 100], peakOpacity: 0.7 },
  everbloom: { colors: ['#d9ff8f', '#9effd9', '#ffc6f2'], size: [3, 5], rise: [10, 35], sway: 22, duration: [3800, 6400], band: [25, 95], peakOpacity: 0.9, twinkle: true },
  kingdom: { colors: ['#bfefff', '#ffe9a8', '#ffffff'], size: [2, 4], rise: [8, 24], sway: 8, duration: [2800, 5200], band: [5, 85], peakOpacity: 0.95, twinkle: true },
  arena: { colors: ['#ff9a5a', '#ffcf7a', '#ff6b4a'], size: [2, 4], rise: [50, 110], sway: 14, duration: [2400, 3800], band: [50, 100], peakOpacity: 0.85 },
  celebration: { colors: ['#ffe08a', '#e8b64c', '#ffffff', '#9fe7ff'], size: [4, 7], rise: [90, 180], sway: 30, duration: [1300, 1900], band: [45, 85], peakOpacity: 1 },
};

const SEEDS: Record<ParticlePreset, number> = { emberforge: 11, skyreach: 23, titanhold: 37, everbloom: 41, kingdom: 53, arena: 67, celebration: 79 };

interface Particle {
  left: number;
  top: number;
  size: number;
  color: string;
  rise: number;
  sway: number;
  duration: number;
  delay: number;
}

function makeParticles(preset: ParticlePreset, count: number): Particle[] {
  const spec = PRESETS[preset];
  const rand = seededRandom(SEEDS[preset] * 977 + count);
  const between = ([a, b]: [number, number]) => a + (b - a) * rand();
  return Array.from({ length: count }, () => ({
    left: rand() * 100,
    top: between(spec.band),
    size: between(spec.size),
    color: spec.colors[Math.floor(rand() * spec.colors.length)],
    rise: between(spec.rise),
    sway: (rand() * 2 - 1) * spec.sway,
    duration: between(spec.duration),
    delay: rand() * spec.duration[1],
  }));
}

function Mote({ p, spec, once }: { p: Particle; spec: PresetSpec; once: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    const run = withTiming(1, { duration: p.duration, easing: Easing.linear });
    t.value = once ? withDelay(p.delay * 0.15, run) : withDelay(p.delay, withRepeat(run, -1, false));
    return () => cancelAnimation(t);
  }, [t, p.duration, p.delay, once]);
  return <MoteView t={t} p={p} spec={spec} />;
}

function MoteView({ t, p, spec }: { t: SharedValue<number>; p: Particle; spec: PresetSpec }) {
  const style = useAnimatedStyle(() => {
    const v = t.value;
    const fade = interpolate(v, [0, 0.2, 0.75, 1], [0, spec.peakOpacity, spec.peakOpacity * 0.7, 0]);
    const scale = spec.twinkle ? interpolate(v, [0, 0.3, 0.5, 0.7, 1], [0.4, 1.2, 0.7, 1.1, 0.4]) : interpolate(v, [0, 1], [1, 0.6]);
    return {
      opacity: fade,
      transform: [{ translateY: -p.rise * v }, { translateX: Math.sin(v * Math.PI * 2) * p.sway }, { scale }],
    };
  });
  const w = spec.wisp ? p.size * 2.4 : p.size;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: `${p.left}%`,
          top: `${p.top}%`,
          width: w,
          height: p.size,
          borderRadius: p.size,
          backgroundColor: p.color,
          // Soft glow around each mote (iOS/web; Android ignores coloured shadows).
          shadowColor: p.color,
          shadowOpacity: spec.wisp ? 0 : 0.9,
          shadowRadius: p.size * 1.5,
          shadowOffset: { width: 0, height: 0 },
        },
        style,
      ]}
    />
  );
}

export interface AmbientParticlesProps {
  preset: ParticlePreset;
  count?: number;
  /** Play one burst instead of looping (celebrations). */
  once?: boolean;
}

/**
 * Drifting embers, clouds, dust, fireflies or sparkles over a painting.
 * Transform/opacity only, UI-thread driven, never interactive, and nothing at
 * all when the OS asks for reduced motion.
 */
function AmbientParticles({ preset, count = 12, once = false }: AmbientParticlesProps) {
  const { reduced } = useCampaignMotion();
  const particles = useMemo(() => makeParticles(preset, count), [preset, count]);
  if (reduced) return null;
  const spec = PRESETS[preset];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} testID={`campaign-particles-${preset}`}>
      {particles.map((p, i) => (
        <Mote key={i} p={p} spec={spec} once={once} />
      ))}
    </View>
  );
}

export default memo(AmbientParticles);
