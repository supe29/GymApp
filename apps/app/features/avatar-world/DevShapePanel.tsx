// Phase 18, development builds only (__DEV__): two sliders that override the
// computed Fat and Muscular, to check the avatar's shape keys by eye. Not
// rendered at all in production builds.

import { useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { colors } from '../../theme/theme';

export interface ShapeOverride {
  Fat: number | null;
  Muscular: number | null;
}

let override: ShapeOverride = { Fat: null, Muscular: null };
const listeners = new Set<() => void>();

function setOverride(next: ShapeOverride) {
  override = next;
  for (const listener of listeners) listener();
}

/** The current dev override (both null when unused). */
export function useShapeOverride(): ShapeOverride {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => override,
    () => override,
  );
}

function Slider({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  testID: string;
}) {
  const width = useRef(1);
  const pick = (e: GestureResponderEvent) =>
    onChange(Math.min(1, Math.max(0, e.nativeEvent.locationX / width.current)));
  return (
    <View style={styles.sliderRow}>
      <Text style={styles.label}>
        {label} {value.toFixed(2)}
      </Text>
      <View
        testID={testID}
        style={styles.track}
        onLayout={(e) => {
          width.current = Math.max(1, e.nativeEvent.layout.width);
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
      >
        <View pointerEvents="none" style={[styles.fill, { width: `${value * 100}%` }]} />
      </View>
    </View>
  );
}

/** A small "shape" chip over the strip's corner; opens the two sliders. */
export default function DevShapePanel({
  computed,
}: {
  computed: { Fat: number; Muscular: number };
}) {
  const [open, setOpen] = useState(false);
  const current = useShapeOverride();
  const fat = current.Fat ?? computed.Fat;
  const muscular = current.Muscular ?? computed.Muscular;
  const overridden = current.Fat !== null || current.Muscular !== null;

  return (
    <View style={styles.root} pointerEvents="box-none">
      <Pressable
        testID="dev-shape-toggle"
        onPress={() => setOpen((v) => !v)}
        style={[styles.chip, overridden && styles.chipActive]}
        accessibilityRole="button"
        accessibilityLabel="Developer avatar shape sliders"
      >
        <Text style={[styles.chipText, overridden && styles.chipTextActive]}>DEV shape</Text>
      </Pressable>
      {open ? (
        <View style={styles.panel}>
          <Slider
            label="Fat"
            value={fat}
            testID="dev-shape-fat"
            onChange={(v) => setOverride({ ...override, Fat: v })}
          />
          <Slider
            label="Muscular"
            value={muscular}
            testID="dev-shape-muscular"
            onChange={(v) => setOverride({ ...override, Muscular: v })}
          />
          <Pressable
            testID="dev-shape-reset"
            onPress={() => setOverride({ Fat: null, Muscular: null })}
            accessibilityRole="button"
          >
            <Text style={styles.reset}>Use computed values</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'flex-end' },
  // Clearly visible over the dark world: it is a dev tool, not part of the design.
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(20,23,28,0.92)',
    borderWidth: 1,
    borderColor: colors.accent,
  },
  chipActive: { backgroundColor: colors.accent },
  chipText: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  chipTextActive: { color: colors.accentInk },
  panel: {
    marginTop: 6,
    width: 200,
    padding: 10,
    gap: 8,
    borderRadius: 10,
    backgroundColor: colors.bgRaised,
  },
  sliderRow: { gap: 4 },
  label: { color: colors.text, fontSize: 11, fontWeight: '600' },
  track: { height: 22, borderRadius: 6, backgroundColor: colors.bg, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.accent, opacity: 0.6 },
  reset: { color: colors.muted, fontSize: 11, textDecorationLine: 'underline' },
});
