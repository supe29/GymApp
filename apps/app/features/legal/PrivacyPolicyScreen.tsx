import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/theme';

export interface PrivacyPolicyScreenProps {
  onClose?: () => void;
}

/**
 * PR-3: a privacy policy disclosing what data is collected, why, and how
 * it is used, reachable from the sign-up screen before/during account
 * creation. Read-only disclosure (no acknowledgment gate) — unlike
 * `DisclaimerScreen` (SR-5/AC-14), PR-3 requires only that this be
 * presented, not that the user affirmatively accept it.
 */
export default function PrivacyPolicyScreen({ onClose }: PrivacyPolicyScreenProps) {
  return (
    <View style={styles.container}>
      <ScrollView style={styles.scroll} testID="privacy-policy-scroll">
        <Text style={styles.title}>Privacy Policy</Text>

        <Text style={styles.heading}>What we collect</Text>
        <Text style={styles.body}>
          To build your workout and nutrition plans, we collect your age, height, weight,
          biological sex, fitness level, goal, and declared equipment. As you use the app, we
          store the workout and food logs, body-weight entries, and personal records you create.
        </Text>

        <Text style={styles.heading}>Why we collect it</Text>
        <Text style={styles.body}>
          This data is used only to generate and adjust your own workout plan, nutrition targets,
          and progress tracking. It is never used to produce anyone else&apos;s plan.
        </Text>

        <Text style={styles.heading}>Who can see it</Text>
        <Text style={styles.body}>
          Only you. Every table holding this data is restricted at the database level so no other
          account, including other app users, can read, modify, or delete it.
        </Text>

        <Text style={styles.heading}>Sharing with third parties</Text>
        <Text style={styles.body}>
          We do not sell or share your personal data with third parties for advertising or
          unrelated purposes. When a food or barcode lookup is sent to an external data source, it
          contains only the search text or barcode value itself &mdash; never your identity,
          profile, or account information.
        </Text>
        <Text style={styles.body}>
          After a workout, the app sends that session&apos;s training facts (exercises, sets, reps,
          weights, the muscles worked, and your goal and fitness level) to Anthropic&apos;s Claude AI
          service to write the explanation in your session summary. It never includes your name,
          email, age, or body measurements.
        </Text>

        <Text style={styles.heading}>Data in transit</Text>
        <Text style={styles.body}>
          All communication between the app and our servers is encrypted (HTTPS/TLS).
        </Text>

        <Text style={styles.heading}>Deleting your data</Text>
        <Text style={styles.body}>
          You can permanently delete your account and all associated data at any time from
          Settings. Deletion is permanent, not a deactivation, and removes every row tied to your
          account, including historical plan and target versions.
        </Text>
      </ScrollView>

      {onClose ? (
        <Text
          testID="privacy-policy-close"
          style={styles.closeLink}
          onPress={onClose}
          accessibilityRole="button"
        >
          Close
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: colors.bg },
  muted: { color: colors.muted },
  scroll: { flex: 1 },
  title: { fontSize: 26, fontWeight: '900', marginBottom: 16, color: colors.text },
  heading: { fontSize: 15, fontWeight: '800', marginTop: 16, marginBottom: 6, color: colors.text },
  body: { fontSize: 14, lineHeight: 21, color: colors.muted },
  closeLink: {
    textAlign: 'center',
    color: colors.accent,
    fontWeight: '800',
    paddingTop: 16,
    paddingBottom: 8,
  },
});
