import { WEEKDAY_SHORT, type MissedOption, type ScheduleEntry, type Weekday } from 'core';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/theme';

export interface MissedSessionCardProps {
  missed: ScheduleEntry;
  options: MissedOption[];
  /** Full card: every option as a button. Compact (dashboard): the recommendation and a link. */
  variant?: 'full' | 'compact';
  busy?: boolean;
  onChoose?: (option: MissedOption) => void;
  onSeeOptions?: () => void;
}

function weekdayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = (((new Date(y, m - 1, d).getDay() + 6) % 7) + 1) as Weekday;
  return `${WEEKDAY_SHORT[weekday]} ${d}`;
}

/**
 * FR-2.6: a missed planned session, the recommended fix (the first,
 * best-ranked option from core's suggestMissedSessionOptions) and why,
 * and the alternatives. The user always chooses; nothing moves on its own.
 */
export default function MissedSessionCard({
  missed,
  options,
  variant = 'full',
  busy = false,
  onChoose,
  onSeeOptions,
}: MissedSessionCardProps) {
  const testID = `missed-session-${missed.session.id}`;
  const [recommended, ...others] = options;

  return (
    <View testID={testID} style={styles.card} accessibilityRole="alert">
      <Text style={styles.kicker}>{`Missed · ${weekdayLabel(missed.date)}`}</Text>
      <Text style={styles.title}>{missed.session.name}</Text>
      {recommended ? (
        <>
          <Text testID={`${testID}-recommendation`} style={styles.recommendation}>
            {`Suggested: ${recommended.label}`}
          </Text>
          <Text testID={`${testID}-reason`} style={styles.reason}>
            {recommended.reason}
          </Text>
        </>
      ) : null}

      {variant === 'full' ? (
        <View style={styles.buttons}>
          {options.map((option, index) => (
            <Pressable
              key={`${option.kind}-${index}`}
              testID={`${testID}-option-${option.kind}`}
              style={[styles.button, index === 0 ? styles.primary : styles.secondary, busy && styles.disabled]}
              disabled={busy}
              onPress={() => onChoose?.(option)}
              accessibilityRole="button"
              accessibilityHint={option.reason}
            >
              <Text style={[styles.buttonText, index !== 0 && styles.secondaryText]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Pressable testID={`${testID}-see-options`} onPress={onSeeOptions} accessibilityRole="button">
          <Text style={styles.link}>{others.length > 0 ? `See all ${options.length} options` : 'See options'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.warnDim,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,181,71,0.3)',
  },
  kicker: { fontSize: 11, fontWeight: '800', color: colors.warn, textTransform: 'uppercase', letterSpacing: 1.2 },
  title: { fontSize: 18, fontWeight: '800', marginTop: 4, color: colors.text },
  recommendation: { fontSize: 14, fontWeight: '700', marginTop: 10, color: colors.text },
  reason: { fontSize: 13, color: colors.muted, marginTop: 4, lineHeight: 18 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  button: { borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center' },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.cardStrong, borderWidth: 1, borderColor: colors.borderStrong },
  disabled: { opacity: 0.5 },
  buttonText: { color: colors.accentInk, fontWeight: '800', fontSize: 13 },
  secondaryText: { color: colors.text },
  link: { fontSize: 13, fontWeight: '800', color: colors.warn, marginTop: 10 },
});
