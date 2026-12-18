import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/theme';

export const MACRO_COLORS = {
  protein: '#5ab8ff',
  carbs: colors.accent,
  fat: colors.warn,
} as const;

export interface MacroBarsCardProps {
  proteinG: number;
  carbsG: number;
  fatG: number;
  targets: { proteinG: number; carbsG: number; fatG: number } | null;
  testID?: string;
}

/** UX-13: protein, carbs and fat as progress bars toward the day's targets. */
export default function MacroBarsCard({
  proteinG,
  carbsG,
  fatG,
  targets,
  testID,
}: MacroBarsCardProps) {
  return (
    <View style={styles.card} testID={testID}>
      <MacroBar
        testID={testID && `${testID}-protein`}
        label="Protein"
        value={proteinG}
        target={targets?.proteinG ?? null}
        color={MACRO_COLORS.protein}
      />
      <MacroBar
        testID={testID && `${testID}-carbs`}
        label="Carbs"
        value={carbsG}
        target={targets?.carbsG ?? null}
        color={MACRO_COLORS.carbs}
      />
      <MacroBar
        testID={testID && `${testID}-fat`}
        label="Fat"
        value={fatG}
        target={targets?.fatG ?? null}
        color={MACRO_COLORS.fat}
      />
    </View>
  );
}

function MacroBar({
  label,
  value,
  target,
  color,
  testID,
}: {
  label: string;
  value: number;
  target: number | null;
  color: string;
  testID?: string;
}) {
  const rounded = Math.round(value);
  const ratio = target && target > 0 ? value / target : 0;
  const shown = Math.min(Math.max(ratio, 0), 1);
  const text = target != null ? `${rounded} / ${Math.round(target)}g` : `${rounded}g`;
  return (
    <View
      style={styles.row}
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label}: ${text}`}
      accessibilityValue={
        target != null ? { min: 0, max: Math.round(target), now: rounded } : undefined
      }
    >
      <View style={styles.rowTop}>
        <View style={styles.labelWrap}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={styles.label}>{label}</Text>
        </View>
        <Text style={styles.value}>{text}</Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${shown * 100}%`, backgroundColor: ratio > 1.1 ? colors.warn : color },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    padding: 16,
    gap: 14,
    marginBottom: 16,
  },
  row: { gap: 6 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  labelWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { color: colors.text, fontWeight: '700', fontSize: 14 },
  value: { color: colors.muted, fontWeight: '700', fontSize: 13, fontVariant: ['tabular-nums'] },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 4 },
});
