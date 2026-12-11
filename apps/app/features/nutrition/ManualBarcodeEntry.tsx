import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, placeholderColor } from '../../theme/theme';

export interface ManualBarcodeEntryProps {
  notice?: string | null;
  onSubmit: (barcode: string) => void;
  onCancel: () => void;
}

/** FR-7.4/AC-10: the required fallback when a scanned barcode isn't found, or scanning is unavailable/denied — never a dead end. */
export default function ManualBarcodeEntry({ notice, onSubmit, onCancel }: ManualBarcodeEntryProps) {
  const [barcode, setBarcode] = useState('');

  function handleSubmit() {
    if (!barcode.trim()) return;
    onSubmit(barcode.trim());
  }

  return (
    <View style={styles.container} testID="manual-barcode-entry">
      <Text style={styles.title}>Enter barcode manually</Text>
      {notice ? (
        <Text testID="manual-barcode-notice" style={styles.notice} accessibilityRole="alert">
          {notice}
        </Text>
      ) : null}
      <TextInput placeholderTextColor={placeholderColor}
        testID="manual-barcode-input"
        style={styles.input}
        value={barcode}
        onChangeText={setBarcode}
        placeholder="e.g. 012345678905"
        accessibilityLabel="Barcode digits"
        keyboardType="numeric"
        onSubmitEditing={handleSubmit}
      />
      <Pressable
        testID="manual-barcode-submit"
        style={styles.submitButton}
        disabled={!barcode.trim()}
        onPress={handleSubmit}
        accessibilityRole="button"
      >
        <Text style={styles.submitButtonText}>Look up</Text>
      </Pressable>
      <Pressable testID="manual-barcode-cancel" style={styles.cancelButton} onPress={onCancel} accessibilityRole="button">
        <Text style={styles.cancelButtonText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.bg },
  muted: { color: colors.muted },
  title: { fontSize: 24, fontWeight: '900', marginBottom: 14, color: colors.text },
  error: { color: colors.danger, marginBottom: 8, fontWeight: '600' },
  cancelButton: { marginTop: 14, alignItems: 'center', paddingVertical: 8 },
  cancelButtonText: { color: colors.muted, fontWeight: '700' },

  notice: { color: colors.warn, backgroundColor: colors.warnDim, borderWidth: 1, borderColor: 'rgba(255,181,71,0.3)', padding: 12, borderRadius: 14, marginBottom: 14, overflow: 'hidden' },
  input: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: 'rgba(0,0,0,0.3)', color: colors.text, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17, letterSpacing: 2, marginBottom: 14 },
  submitButton: { backgroundColor: colors.accent, borderRadius: 16, height: 54, alignItems: 'center', justifyContent: 'center' },
  submitButtonText: { color: colors.accentInk, fontWeight: '800', fontSize: 15 },
});
