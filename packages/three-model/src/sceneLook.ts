// Pure, renderer-independent numbers for how the anatomy scenes look:
// the light rig, material finish and highlight glow per quality tier.
// Kept out of shared/sceneStyle.ts (which needs three.js and expo-asset)
// so both adapters read identical values by construction and the values
// stay unit-testable in plain node, like pulseAnimation.ts and heatmap.ts.

/**
 * `high`: rim-lit "studio" look, emissive glow on highlighted muscles and a
 * soft contact shadow under the feet. `low`: the original flat look (two
 * directional lights, no glow, no shadow) for weak devices (NFR-2, ADR-3).
 */
export type QualityTier = 'high' | 'low';
export const QUALITY_TIERS: readonly QualityTier[] = ['high', 'low'];
export const DEFAULT_QUALITY_TIER: QualityTier = 'high';

export interface LightSpec {
  kind: 'hemisphere' | 'directional';
  color: string;
  /** Ground color, hemisphere lights only. */
  groundColor?: string;
  intensity: number;
  /** Directional lights only. */
  position?: readonly [number, number, number];
}

const LOW_RIG: readonly LightSpec[] = [
  { kind: 'hemisphere', color: '#ffffff', groundColor: '#7d838c', intensity: 1.6 },
  { kind: 'directional', color: '#ffffff', intensity: 1.6, position: [2, 4, 3] },
  { kind: 'directional', color: '#ffffff', intensity: 0.8, position: [-3, 2, -3] },
];

// Dimmer fill, a warm key and two cool rims from behind: the rims trace
// the silhouette, which is most of what reads as "premium" on a dark card.
const HIGH_RIG: readonly LightSpec[] = [
  { kind: 'hemisphere', color: '#e8eef7', groundColor: '#3a3f47', intensity: 1.1 },
  { kind: 'directional', color: '#fff1e0', intensity: 1.9, position: [2.2, 4, 3] },
  { kind: 'directional', color: '#9fc4ff', intensity: 1.4, position: [-3, 2.5, -3] },
  { kind: 'directional', color: '#d9ff8a', intensity: 0.9, position: [3, 1.5, -2.5] },
];

export function lightRig(tier: QualityTier): readonly LightSpec[] {
  return tier === 'high' ? HIGH_RIG : LOW_RIG;
}

export interface MaterialFinish {
  roughness: number;
  metalness: number;
}

/** Surface finish of muscle and bone meshes per tier. */
export function materialFinish(tier: QualityTier, isBone: boolean): MaterialFinish {
  if (tier === 'low') return { roughness: isBone ? 0.75 : 0.6, metalness: 0 };
  return isBone ? { roughness: 0.8, metalness: 0 } : { roughness: 0.42, metalness: 0.08 };
}

/** Emissive strength of a fully highlighted region (tint ±1) in the high tier. */
export const MAX_GLOW_INTENSITY = 0.55;

/**
 * Emissive intensity for a region at the given signed tint (see
 * shared/sceneStyle.ts applyTint). 0 in the low tier and for untinted
 * regions; grows with the square of the tint so faint hover/heatmap tints
 * barely glow while full highlights clearly do.
 */
export function glowIntensity(tint: number, tier: QualityTier): number {
  if (tier === 'low' || !Number.isFinite(tint)) return 0;
  const strength = Math.min(1, Math.abs(tint));
  return MAX_GLOW_INTENSITY * strength * strength;
}

/** Whether the soft contact shadow under the feet is drawn. */
export function showsContactShadow(tier: QualityTier): boolean {
  return tier === 'high';
}

/** Size (px per side) of the generated contact-shadow texture. */
export const CONTACT_SHADOW_TEXTURE_SIZE = 64;
/** Darkest alpha (0–255) at the centre of the contact shadow. */
export const CONTACT_SHADOW_MAX_ALPHA = 150;

/**
 * RGBA pixels (black, radial alpha falloff) of the contact shadow.
 * Generated as raw data instead of drawn on a 2D canvas because native
 * (expo-gl) has no DOM canvas; a DataTexture works on both renderers.
 */
export function contactShadowPixels(size: number = CONTACT_SHADOW_TEXTURE_SIZE): Uint8Array {
  const pixels = new Uint8Array(size * size * 4);
  const centre = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x - centre, y - centre) / centre;
      const falloff = Math.max(0, 1 - distance);
      // Smoothstep for a soft edge instead of a visible cone.
      const alpha = falloff * falloff * (3 - 2 * falloff);
      pixels[(y * size + x) * 4 + 3] = Math.round(alpha * CONTACT_SHADOW_MAX_ALPHA);
    }
  }
  return pixels;
}
