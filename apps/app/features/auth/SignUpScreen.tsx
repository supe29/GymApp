import { signUpWithEmail, type GymSupabaseClient } from 'api-client';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getSupabaseClient } from '../../lib/supabaseClient';
import { performOAuthSignIn } from '../../lib/oauthFlow';
import { colors, placeholderColor } from '../../theme/theme';

export interface SignUpScreenProps {
  client?: GymSupabaseClient;
  onSignedUp?: () => void;
  onNavigateToSignIn?: () => void;
  onViewPrivacyPolicy?: () => void;
}

/** FR-9.1: create an account via email/password, Google, or Apple. */
export default function SignUpScreen({
  client = getSupabaseClient(),
  onSignedUp,
  onNavigateToSignIn,
  onViewPrivacyPolicy,
}: SignUpScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleEmailSignUp() {
    setError(null);
    if (!email || !password) {
      setError('Enter an email and password.');
      return;
    }
    setSubmitting(true);
    const result = await signUpWithEmail(client, email, password);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onSignedUp?.();
  }

  async function handleOAuth(provider: 'google' | 'apple') {
    setError(null);
    setSubmitting(true);
    const result = await performOAuthSignIn(client, provider);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.session) {
      onSignedUp?.();
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Create your account</Text>

      <TextInput placeholderTextColor={placeholderColor}
        testID="signup-email"
        style={styles.input}
        placeholder="Email"
        accessibilityLabel="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput placeholderTextColor={placeholderColor}
        testID="signup-password"
        style={styles.input}
        placeholder="Password"
        accessibilityLabel="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {error ? (
        <Text testID="signup-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <Pressable
        testID="signup-submit"
        style={styles.button}
        disabled={submitting}
        onPress={handleEmailSignUp}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Sign up</Text>
      </Pressable>

      <Pressable
        testID="signup-google"
        style={styles.button}
        disabled={submitting}
        onPress={() => handleOAuth('google')}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Continue with Google</Text>
      </Pressable>

      <Pressable
        testID="signup-apple"
        style={styles.button}
        disabled={submitting}
        onPress={() => handleOAuth('apple')}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>Continue with Apple</Text>
      </Pressable>

      <Pressable testID="signup-goto-signin" onPress={onNavigateToSignIn} accessibilityRole="link">
        <Text style={styles.link}>Already have an account? Sign in</Text>
      </Pressable>

      <Text style={styles.disclosure}>
        By creating an account, you agree to our{' '}
        <Text
          testID="signup-privacy-policy"
          style={styles.link}
          onPress={onViewPrivacyPolicy}
          accessibilityRole="link"
        >
          Privacy Policy
        </Text>
        .
      </Text>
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

  disclosure: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: 16, lineHeight: 17 },
});
