import { localDateString } from 'core';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import AppIcon from '../../../components/ui/AppIcon';
import { colors } from '../../../theme/theme';

export interface DateStripProps {
  /** Selected local date, `YYYY-MM-DD`. */
  date: string;
  onChange: (date: string) => void;
  /** Today's local date; injectable for tests. */
  today?: string;
}

/** Adds `days` to a local `YYYY-MM-DD` date (noon avoids DST edges). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDateString(d);
}

/** The Monday-to-Sunday week containing `date`. */
export function weekOf(date: string): string[] {
  const d = new Date(`${date}T12:00:00`);
  const mondayOffset = (d.getDay() + 6) % 7;
  const monday = addDays(date, -mondayOffset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** UX-13: a week of days to move the diary between past and future days. */
export default function DateStrip({ date, onChange, today = localDateString() }: DateStripProps) {
  const days = weekOf(date);
  return (
    <View style={styles.wrap} testID="diary-date-strip">
      <Pressable
        testID="diary-date-prev-week"
        onPress={() => onChange(addDays(date, -7))}
        accessibilityRole="button"
        accessibilityLabel="Previous week"
        style={styles.arrow}
      >
        <AppIcon name="chevron-left" color={colors.muted} size={18} />
      </Pressable>
      {days.map((day) => {
        const d = new Date(`${day}T12:00:00`);
        const selected = day === date;
        const isToday = day === today;
        return (
          <Pressable
            key={day}
            testID={`diary-date-${day}`}
            onPress={() => onChange(day)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={d.toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
            style={[styles.day, selected && styles.daySelected]}
          >
            <Text style={[styles.weekday, selected && styles.textSelected]}>
              {d.toLocaleDateString(undefined, { weekday: 'narrow' })}
            </Text>
            <Text style={[styles.dayNum, selected && styles.textSelected]}>{d.getDate()}</Text>
            <View
              style={[
                styles.todayDot,
                isToday && { backgroundColor: selected ? colors.accentInk : colors.accent },
              ]}
            />
          </Pressable>
        );
      })}
      <Pressable
        testID="diary-date-next-week"
        onPress={() => onChange(addDays(date, 7))}
        accessibilityRole="button"
        accessibilityLabel="Next week"
        style={styles.arrow}
      >
        <AppIcon name="chevron-right" color={colors.muted} size={18} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 14 },
  arrow: { padding: 4 },
  day: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  daySelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  weekday: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  dayNum: { color: colors.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  textSelected: { color: colors.accentInk },
  todayDot: { width: 4, height: 4, borderRadius: 2, marginTop: 3, backgroundColor: 'transparent' },
});
