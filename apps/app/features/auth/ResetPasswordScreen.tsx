import { updatePassword, type GymSupabaseClient } from 'api-client';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getSupabaseClient } from '../../lib/supabaseClient';
import { colors, placeholderColor } from '../../theme/theme';

export interface ResetPasswordScreenProps {
  client?: GymSupabaseClient;
  onPasswordUpdated?: () => void;
}

/**
 * FR-9.2, second half: sets a new password once the user has followed the
 * reset-email link from ForgotPasswordScreen (Supabase exchanges that link
 * for a recovery session before this screen is reachable).
 */
export default function ResetPasswordScreen({
  client = getSupabaseClient(),
  onPasswordUpdated,
}: ResetPasswordScreenProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    if (!password) {
      setError('Enter a new password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    const { error: updateError } = await updatePassword(client, password);
    setSubmitting(false);
    if (updateError) {
      setError(updateError);
      return;
    }
    onPasswordUpdated?.();
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Set a new password</Text>

      <TextInput placeholderTextColor={placeholderColor}
        testID="reset-password-new"
        style={styles.input}
        placeholder="New password"
        accessibilityLabel="New password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      <TextInput placeholderTextColor={placeholderColor}
        testID="reset-password-confirm"
        style={styles.input}
        placeholder="Confirm new password"
        accessibilityLabel="Confirm new password"
        secureTextEntry
        value={confirmPassword}
        onChangeText={setConfirmPassword}
      />

      {error ? (
        <Text testID="reset-password-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <Pressable
        testID="reset-password-submit"
        style={styles.button}
        disabled={submitting}
        onPress={handleSubmit}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Update password</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', backgroundColor: colors.bg, width: '100%', maxWidth: 480, alignSelf: 'center' },
  muted: { color: colors.muted, fontSize: 15, lineHeight: 21, marginBottom: 16 },
  title: { fontSize: 32, fontWeight: '900', marginBottom: 24, color: colors.text, letterSpacing: -0.5 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: 'rgba(0,0,0,0.3)',
    color: colors.text,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 12,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 16,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    marginTop: 4,
  },
  buttonText: { color: colors.accentInk, fontWeight: '800', fontSize: 16 },
  error: { color: colors.danger, marginBottom: 12, fontWeight: '600' },
  link: { color: colors.accent, fontWeight: '700', textAlign: 'center', marginTop: 10 },
});
