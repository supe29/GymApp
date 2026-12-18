// Phase 18 (FR-11.5, AC-42, DR-9): the Profile switch for the avatar's
// weight-change visuals. Off: Fat is held at 0.5 and only Muscular changes.
// Turning it back on starts the avatar fresh from today's weight (a new
// baseline) and says so. Stored on this device only.

import type { GymSupabaseClient } from 'api-client';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { colors } from '../../theme/theme';
import {
  loadAvatarSettings,
  notifyAvatarDataChanged,
  saveWeightVisualsEnabled,
} from './avatarSettings';
import { resetAvatarBaseline } from './bodyShapeData';

export const FRESH_START_MESSAGE = "Your avatar starts fresh from today's weight";

export default function WeightVisualsToggle({
  client,
  userId,
}: {
  client: GymSupabaseClient;
  userId: string;
}) {
  // Renders at once with the default (on) and fills in the stored value when
  // AsyncStorage answers; the switch only waits, disabled, until then.
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadAvatarSettings(userId)
      .then((s) => {
        if (!cancelled) setEnabled(s.weightVisualsEnabled);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function handleChange(next: boolean) {
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      // Back on: a new baseline first, so the avatar never shows a jump from the old one.
      if (next) await resetAvatarBaseline(client, userId);
      await saveWeightVisualsEnabled(userId, next);
      setEnabled(next);
      if (next) setMessage(FRESH_START_MESSAGE);
      notifyAvatarDataChanged();
    } catch {
      setError("Couldn't change the avatar setting. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container} testID="weight-visuals-toggle">
      <View style={styles.row}>
        <View style={styles.textCol}>
          <Text style={styles.label}>Avatar weight changes</Text>
          <Text style={styles.hint}>
            Your avatar&apos;s build follows your logged weight and food. Turn this off to keep it
            steady; workouts still show.
          </Text>
        </View>
        <Switch
          testID="weight-visuals-switch"
          value={enabled}
          disabled={saving || !loaded}
          onValueChange={(value) => void handleChange(value)}
          accessibilityLabel="Avatar weight changes on or off"
          trackColor={{ true: colors.accent, false: colors.border }}
        />
      </View>
      {message ? (
        <Text
          testID="weight-visuals-message"
          style={styles.message}
          accessibilityLiveRegion="polite"
        >
          {message}
        </Text>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 20, padding: 12, borderRadius: 10, backgroundColor: colors.bgRaised },
  row: { flexDirection: 'row', alignItems: 'center' },
  textCol: { flex: 1, paddingRight: 12 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text },
  hint: { fontSize: 13, color: colors.muted, marginTop: 2 },
  message: { marginTop: 8, fontSize: 13, color: colors.accent, fontWeight: '600' },
  error: { marginTop: 8, fontSize: 13, color: colors.danger },
});
