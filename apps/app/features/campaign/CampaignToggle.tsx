import { getCampaignState, setCampaignEnabled, type CampaignStateRecord, type GymSupabaseClient } from 'api-client';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

export interface CampaignToggleProps {
  client: GymSupabaseClient;
  userId: string;
  onChange?: (enabled: boolean) => void;
}

/**
 * UX-10/AC-25: the Profile switch for the Campaign. Turning it off hides
 * the Campaign everywhere and keeps everything earned; turning it back on
 * picks up where the user left off.
 */
export default function CampaignToggle({ client, userId, onChange }: CampaignToggleProps) {
  const [state, setState] = useState<CampaignStateRecord | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Any failure just leaves the switch out; Profile must never break because of the game (UX-10).
    Promise.resolve()
      .then(() => getCampaignState(client, userId))
      .then((res) => {
        if (!cancelled) setState(res.error ? undefined : res.data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, userId]);

  if (state === undefined) return null;

  async function handleChange(enabled: boolean) {
    setError(null);
    const res = await setCampaignEnabled(client, userId, enabled);
    if (res.error || !res.data) {
      setError("Couldn't change the Campaign setting. Try again.");
      return;
    }
    setState(res.data);
    onChange?.(enabled);
  }

  return (
    <View style={styles.container} testID="campaign-toggle">
      <View style={styles.row}>
        <View style={styles.textCol}>
          <Text style={styles.label}>Campaign (Kingdom Reborn)</Text>
          <Text style={styles.hint}>
            {state === null
              ? 'Open the Campaign tab to start the optional game.'
              : 'An optional game that rewards following your plan. Turning it off keeps everything you earned.'}
          </Text>
        </View>
        {state !== null ? (
          <Switch
            testID="campaign-toggle-switch"
            value={state.enabled}
            onValueChange={(value) => void handleChange(value)}
            accessibilityLabel="Campaign on or off"
          />
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 20, padding: 12, borderRadius: 10, backgroundColor: '#f5f5f5' },
  row: { flexDirection: 'row', alignItems: 'center' },
  textCol: { flex: 1, paddingRight: 12 },
  label: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 12, color: '#555', marginTop: 2 },
  error: { color: '#b00020', marginTop: 6 },
});
