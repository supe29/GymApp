import { requestPasswordReset, type GymSupabaseClient } from 'api-client';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getAuthRedirectUrl } from '../../lib/authRedirect';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { colors, placeholderColor } from '../../theme/theme';

export interface ForgotPasswordScreenProps {
  client?: GymSupabaseClient;
  onNavigateToSignIn?: () => void;
}

/** FR-9.2: request a password-reset email. */
export default function ForgotPasswordScreen({
  client = getSupabaseClient(),
  onNavigateToSignIn,
}: ForgotPasswordScreenProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    if (!email) {
      setError('Enter your account email.');
      return;
    }
    setSubmitting(true);
    const { error: resetError } = await requestPasswordReset(
      client,
      email,
      getAuthRedirectUrl(),
    );
    setSubmitting(false);
    if (resetError) {
      setError(resetError);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <View style={styles.container}>
        <Text testID="forgot-password-sent" style={styles.title}>
          Check your email
        </Text>
        <Text style={styles.muted}>We sent a password reset link to {email}.</Text>
        <Pressable
          testID="forgot-password-goto-signin"
          onPress={onNavigateToSignIn}
          accessibilityRole="link"
        >
          <Text style={styles.link}>Back to sign in</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Reset your password</Text>

      <TextInput placeholderTextColor={placeholderColor}
        testID="forgot-password-email"
        style={styles.input}
        placeholder="Email"
        accessibilityLabel="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      {error ? (
        <Text testID="forgot-password-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <Pressable
        testID="forgot-password-submit"
        style={styles.button}
        disabled={submitting}
        onPress={handleSubmit}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Send reset link</Text>
      </Pressable>

      <Pressable testID="forgot-password-goto-signin" onPress={onNavigateToSignIn} accessibilityRole="link">
        <Text style={styles.link}>Back to sign in</Text>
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
