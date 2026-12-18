import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors } from '../../../theme/theme';

export interface CalorieRingCardProps {
  eaten: number;
  /** `null` when the user has no targets yet: the ring stays empty and only "eaten" is shown. */
  target: number | null;
  testID?: string;
}

const SIZE = 132;
const STROKE = 12;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/**
 * UX-13: today's calories as a large ring (eaten vs. target) with what is
 * left in the centre. Turns amber once over target. The same numbers are
 * given as an accessibility label so screen readers get them (NFR-5).
 */
export default function CalorieRingCard({ eaten, target, testID }: CalorieRingCardProps) {
  const eatenRounded = Math.round(eaten);
  const ratio = target && target > 0 ? eaten / target : 0;
  const over = ratio > 1;
  const shown = Math.min(Math.max(ratio, 0), 1);
  const left = target != null ? target - eatenRounded : null;

  const label =
    target != null
      ? `${eatenRounded} of ${target} calories eaten, ${over ? `${-left!} over` : `${left} left`}`
      : `${eatenRounded} calories eaten`;

  return (
    <View style={styles.card} testID={testID} accessible accessibilityLabel={label}>
      <View style={styles.ringWrap}>
        <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={STROKE}
            fill="none"
          />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={over ? colors.warn : colors.accent}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${C} ${C}`}
            strokeDashoffset={C * (1 - shown)}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <View style={styles.center} pointerEvents="none">
          <Text
            style={[styles.bigNumber, over && { color: colors.warn }]}
            testID={testID ? `${testID}-left` : undefined}
          >
            {left != null ? Math.abs(left) : eatenRounded}
          </Text>
          <Text style={styles.centerLabel}>
            {left != null ? (over ? 'kcal over' : 'kcal left') : 'kcal'}
          </Text>
        </View>
      </View>
      <View style={styles.side}>
        <Stat label="Eaten" value={`${eatenRounded}`} />
        <Stat label="Target" value={target != null ? `${target}` : '—'} />
        <Stat label="Progress" value={target != null ? `${Math.round(ratio * 100)}%` : '—'} />
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 18,
    marginBottom: 12,
  },
  ringWrap: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  bigNumber: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  centerLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: -2 },
  side: { flex: 1, gap: 10 },
  stat: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  statLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  statValue: { color: colors.text, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
