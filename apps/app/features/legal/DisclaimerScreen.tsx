import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/theme';

export interface DisclaimerScreenProps {
  onAcknowledge: () => void;
}

/**
 * SR-5: a clear, visible disclaimer that this is a fitness/wellness tool,
 * not a medical device, shown during onboarding (not buried in terms of
 * service) and gating onboarding completion (AC-14) until acknowledged.
 */
export default function DisclaimerScreen({ onAcknowledge }: DisclaimerScreenProps) {
  const [acknowledged, setAcknowledged] = useState(false);

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scroll}>
        <Text style={styles.title}>Before you start</Text>
        <Text style={styles.body}>
          This app is a fitness and wellness tool. It is not a medical device, and it does not
          provide medical advice, diagnosis, or treatment.
        </Text>
        <Text style={styles.body}>
          If you have a pre-existing health condition or injury, or are unsure whether exercise or
          a change in diet is safe for you, consult a qualified healthcare professional before
          starting this or any fitness program.
        </Text>
      </ScrollView>

      <Pressable
        testID="disclaimer-checkbox"
        style={styles.checkboxRow}
        onPress={() => setAcknowledged((prev) => !prev)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acknowledged }}
        accessibilityLabel="I understand this is not medical advice and I should consult a professional if needed."
      >
        <View style={[styles.checkbox, acknowledged && styles.checkboxChecked]} />
        <Text style={styles.checkboxLabel}>
          I understand this is not medical advice and I should consult a professional if needed.
        </Text>
      </Pressable>

      <Pressable
        testID="disclaimer-continue"
        style={[styles.button, !acknowledged && styles.buttonDisabled]}
        disabled={!acknowledged}
        onPress={onAcknowledge}
        accessibilityRole="button"
        accessibilityState={{ disabled: !acknowledged }}
      >
        <Text style={styles.buttonText}>Continue</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: colors.bg },
  muted: { color: colors.muted },
  scroll: { flex: 1, marginBottom: 16 },
  title: { fontSize: 26, fontWeight: '900', marginBottom: 14, color: colors.text },
  body: { fontSize: 15, lineHeight: 22, marginBottom: 12, color: colors.muted },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    marginRight: 12,
  },
  checkboxChecked: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkboxLabel: { flex: 1, fontSize: 14, color: colors.text },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 16,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { backgroundColor: colors.cardStrong },
  buttonText: { color: colors.accentInk, fontWeight: '800', fontSize: 16 },
});
