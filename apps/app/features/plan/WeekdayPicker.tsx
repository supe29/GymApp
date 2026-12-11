import { WEEKDAY_SHORT, type Weekday } from 'core';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../../theme/theme';

const ALL_DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

export interface WeekdayPickerProps {
  /** How many days must be picked (the profile's training days per week). */
  count: number;
  initial: Weekday[];
  saving?: boolean;
  error?: string | null;
  onSave: (weekdays: Weekday[]) => void;
  onCancel?: () => void;
}

/** FR-2.5: pick exactly `count` weekdays to train on. */
export default function WeekdayPicker({ count, initial, saving = false, error = null, onSave, onCancel }: WeekdayPickerProps) {
  const [picked, setPicked] = useState<Set<Weekday>>(new Set(initial));
  const remaining = count - picked.size;

  function toggle(day: Weekday) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else if (next.size < count) next.add(day);
      return next;
    });
  }

  return (
    <View testID="plan-weekday-picker" style={styles.card}>
      <Text style={styles.title}>Which days do you train?</Text>
      <Text style={styles.help}>
        {`Your plan has ${count} ${count === 1 ? 'session' : 'sessions'} a week. Pick ${count}, ideally with rest days in between.`}
      </Text>
      <View style={styles.days}>
        {ALL_DAYS.map((day) => {
          const selected = picked.has(day);
          return (
            <Pressable
              key={day}
              testID={`plan-weekday-${day}`}
              style={[styles.day, selected && styles.daySelected]}
              onPress={() => toggle(day)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={WEEKDAY_SHORT[day]}
            >
              <Text style={[styles.dayText, selected && styles.dayTextSelected]}>{WEEKDAY_SHORT[day]}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.help}>
        {remaining > 0 ? `Pick ${remaining} more.` : remaining === 0 ? 'Looks good.' : ''}
      </Text>
      {error ? (
        <Text testID="plan-weekday-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          testID="plan-weekday-save"
          style={[styles.save, (remaining !== 0 || saving) && styles.disabled]}
          disabled={remaining !== 0 || saving}
          onPress={() => onSave([...picked].sort((a, b) => a - b))}
          accessibilityRole="button"
        >
          <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save days'}</Text>
        </Pressable>
        {onCancel ? (
          <Pressable testID="plan-weekday-cancel" onPress={onCancel} accessibilityRole="button">
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 16, marginBottom: 16 },
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  help: { fontSize: 13, color: colors.muted, marginTop: 4 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  day: {
    minWidth: 46,
    minHeight: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.cardStrong,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  daySelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayText: { fontWeight: '800', color: colors.text },
  dayTextSelected: { color: colors.accentInk },
  error: { color: colors.danger, marginTop: 8, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14 },
  save: { backgroundColor: colors.accent, borderRadius: 999, paddingVertical: 11, paddingHorizontal: 20 },
  disabled: { opacity: 0.4 },
  saveText: { color: colors.accentInk, fontWeight: '800' },
  cancel: { color: colors.muted, fontWeight: '700' },
});
