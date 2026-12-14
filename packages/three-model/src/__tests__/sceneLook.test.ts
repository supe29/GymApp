import {
  CONTACT_SHADOW_MAX_ALPHA,
  MAX_GLOW_INTENSITY,
  contactShadowPixels,
  glowIntensity,
  lightRig,
  materialFinish,
  showsContactShadow,
} from '../sceneLook';

describe('sceneLook', () => {
  test('low tier keeps the original flat look', () => {
    expect(lightRig('low')).toHaveLength(3);
    expect(materialFinish('low', false)).toEqual({ roughness: 0.6, metalness: 0 });
    expect(materialFinish('low', true)).toEqual({ roughness: 0.75, metalness: 0 });
    expect(glowIntensity(1, 'low')).toBe(0);
    expect(showsContactShadow('low')).toBe(false);
  });

  test('high tier adds rim lights, glossier muscle and a contact shadow', () => {
    expect(lightRig('high').length).toBeGreaterThan(lightRig('low').length);
    expect(materialFinish('high', false).roughness).toBeLessThan(0.6);
    expect(showsContactShadow('high')).toBe(true);
  });

  test('glow grows with tint strength, is sign-independent and capped', () => {
    expect(glowIntensity(0, 'high')).toBe(0);
    expect(glowIntensity(0.35, 'high')).toBeLessThan(glowIntensity(0.9, 'high'));
    expect(glowIntensity(-0.9, 'high')).toBe(glowIntensity(0.9, 'high'));
    expect(glowIntensity(5, 'high')).toBe(MAX_GLOW_INTENSITY);
    expect(glowIntensity(Number.NaN, 'high')).toBe(0);
  });

  test('contact shadow is darkest at the centre and transparent at the corners', () => {
    const size = 16;
    const pixels = contactShadowPixels(size);
    expect(pixels).toHaveLength(size * size * 4);
    const alphaAt = (x: number, y: number) => pixels[(y * size + x) * 4 + 3];
    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(7, 7)).toBeGreaterThan(alphaAt(3, 7));
    expect(Math.max(...Array.from(pixels))).toBeLessThanOrEqual(CONTACT_SHADOW_MAX_ALPHA);
  });
});
