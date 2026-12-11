import { StyleSheet } from 'react-native';

/**
 * The app's look (every tab but the Campaign): dark athletic — near-black background, glassy
 * cards, one lime accent, big bold numbers. Readable at arm's length in a
 * gym. The Campaign keeps its own palette (features/campaign/theme.ts).
 */
export const colors = {
  bg: '#0b0d10',
  bgRaised: '#14171c',
  card: 'rgba(255,255,255,0.05)',
  cardStrong: 'rgba(255,255,255,0.08)',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.16)',
  text: '#f5f7fa',
  muted: '#8b93a1',
  faint: '#5b6270',
  accent: '#c6ff3d',
  accentDim: 'rgba(198,255,61,0.14)',
  accentInk: '#0b0d10',
  success: '#34d399',
  successDim: 'rgba(52,211,153,0.14)',
  danger: '#ff5c5c',
  dangerDim: 'rgba(255,92,92,0.14)',
  warn: '#ffb547',
  warnDim: 'rgba(255,181,71,0.12)',
  scrim: 'rgba(0,0,0,0.6)',
};

/** Gradient stops (top-left → bottom-right). */
export const gradients = {
  primary: ['#d9ff6e', '#c6ff3d', '#9fe01a'] as const,
  header: ['#171b22', '#0b0d10'] as const,
  rest: ['#1a2210', '#11150c'] as const,
  sheet: ['#1a1e25', '#101318'] as const,
};

/** A coloured glow for the main call to action (iOS/web shadow; Android elevation fallback). */
export function glow(color: string = colors.accent, radius = 16, opacity = 0.35) {
  return { shadowColor: color, shadowOpacity: opacity, shadowRadius: radius, shadowOffset: { width: 0, height: 4 }, elevation: 6 };
}

/** "lower_back" / "e-z-bar" → "Lower Back" / "E Z Bar": display text for muscle and equipment keys. */
export function formatKey(key: string): string {
  return key
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 120, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.cardStrong,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  chipText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  chipMuted: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
    backgroundColor: colors.cardStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pillText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  primaryButton: {
    borderRadius: 16,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 8,
  },
  primaryButtonText: { color: colors.accentInk, fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
  secondaryButton: {
    borderRadius: 16,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
  },
  secondaryButtonText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  eyebrow: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  bigNumber: { color: colors.text, fontWeight: '800', fontVariant: ['tabular-nums'] },
  screenTitle: { color: colors.text, fontSize: 28, fontWeight: '900', letterSpacing: -0.4 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 8, marginBottom: 10 },
  headline: { color: colors.text, fontSize: 20, fontWeight: '800' },
  body: { color: colors.text, fontSize: 14, lineHeight: 20 },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  meta: { color: colors.faint, fontSize: 12 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '700', marginBottom: 6 },
  link: { color: colors.accent, fontWeight: '700', fontSize: 14 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: 'rgba(0,0,0,0.3)',
    color: colors.text,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  errorBox: {
    backgroundColor: colors.dangerDim,
    borderColor: 'rgba(255,92,92,0.3)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  successText: { color: colors.success, fontSize: 13, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, gap: 12 },
});

/** Placeholder text colour for TextInput (not a style prop). */
export const placeholderColor = colors.faint;

/** React Navigation theme: dark headers, tab bar and screen backgrounds. */
export const navigationColors = {
  primary: colors.accent,
  background: colors.bg,
  card: colors.bgRaised,
  text: colors.text,
  border: colors.border,
  notification: colors.accent,
};
