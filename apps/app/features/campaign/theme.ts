import { StyleSheet } from 'react-native';

/** Kingdom Reborn's look: stylized high fantasy on a night-sky background. */
export const campaignColors = {
  background: '#17122b',
  panel: '#241c40',
  panelBorder: '#3a2f63',
  text: '#f4efff',
  muted: '#b7abd9',
  gold: '#e8b64c',
  goldDark: '#8a6a1f',
  good: '#6fcf8a',
  danger: '#ef7a6a',
  locked: '#6f6690',
  shield: '#7fc4ff',
};

/** Display face for titles (Cinzel, SIL OFL — docs/licensing/campaign-font-license.md); loaded by CampaignNavigator. */
export const CAMPAIGN_DISPLAY_FONT = 'Cinzel_700Bold';

/** Gradient stops (top → bottom / left → right) used across the Campaign. */
export const campaignGradients = {
  sky: ['#221a45', '#17122b', '#110d22'] as const,
  panel: ['rgba(52,41,95,0.92)', 'rgba(30,23,56,0.92)'] as const,
  gold: ['#ffd77a', '#e8b64c', '#c08a24'] as const,
  goldDisabled: ['#7d74a0', '#6f6690', '#5d557d'] as const,
  danger: ['#ff9b8a', '#ef7a6a'] as const,
  bannerFade: ['rgba(23,18,43,0)', 'rgba(23,18,43,0.35)', 'rgba(23,18,43,0.92)'] as const,
};

/** A coloured glow for highlighted elements (iOS/web shadow; Android elevation fallback). */
export function glow(color: string, radius = 14, opacity = 0.65) {
  return { shadowColor: color, shadowOpacity: opacity, shadowRadius: radius, shadowOffset: { width: 0, height: 0 }, elevation: 6 };
}

export const campaignStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: campaignColors.background },
  // Capped width keeps the paintings (1672 px wide at most) from being stretched past their real pixels on desktop.
  content: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  panel: {
    backgroundColor: campaignColors.panel,
    borderColor: campaignColors.panelBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
  },
  glassPanel: {
    backgroundColor: 'rgba(36,28,64,0.72)',
    borderColor: 'rgba(232,182,76,0.22)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginTop: 12,
    overflow: 'hidden',
  },
  display: { color: campaignColors.text, fontFamily: CAMPAIGN_DISPLAY_FONT, fontSize: 22, letterSpacing: 0.6 },
  kicker: { color: campaignColors.gold, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  title: { color: campaignColors.text, fontSize: 22, fontFamily: CAMPAIGN_DISPLAY_FONT, letterSpacing: 0.6, marginTop: 4 },
  heading: { color: campaignColors.text, fontSize: 16, fontWeight: '700' },
  displayHeading: { color: campaignColors.text, fontSize: 17, fontFamily: CAMPAIGN_DISPLAY_FONT, letterSpacing: 0.4 },
  body: { color: campaignColors.text, fontSize: 14, lineHeight: 20, marginTop: 6 },
  muted: { color: campaignColors.muted, fontSize: 13, lineHeight: 18, marginTop: 4 },
  button: { backgroundColor: campaignColors.gold, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 14 },
  buttonText: { color: '#2a1d00', fontWeight: '700', fontSize: 15 },
  buttonDisabled: { backgroundColor: campaignColors.locked },
  secondaryButton: {
    borderColor: campaignColors.gold,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryButtonText: { color: campaignColors.gold, fontWeight: '700' },
  error: { color: campaignColors.danger, marginTop: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: '#3a2f63', overflow: 'hidden', marginTop: 8 },
  fill: { height: 8, borderRadius: 4, backgroundColor: campaignColors.gold },
});
