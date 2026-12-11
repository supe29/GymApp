import { RESOURCE_KEYS, RESOURCE_LABELS, type Balances, type Cost, type LedgerEntry, type ResourceKey } from 'core';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import CountUp from './fx/CountUp';
import { useCampaignMotion } from './fx/motion';
import { campaignColors } from './theme';

const SHOWN: ResourceKey[] = RESOURCE_KEYS.filter((k) => k !== 'hero_xp');

/** Balances can dip below 0 after a reversal (a deleted session); players see 0, never debt. */
export function shownBalance(balances: Balances, key: ResourceKey): number {
  return Math.max(0, balances[key]);
}

/** Each resource's gem colour on its chip. */
const GEM: Record<ResourceKey, string> = {
  energy: '#ffd05a',
  focus: '#7fe0c0',
  relic: '#c59bff',
  hero_xp: '#e8b64c',
  stone_emberforge: '#ff8a4a',
  stone_skyreach: '#7fb2ff',
  stone_titanhold: '#c9a878',
};

function ResourceChip({ resource, value }: { resource: ResourceKey; value: number }) {
  const { reduced } = useCampaignMotion();
  const flash = useSharedValue(0);
  const flashStyle = useAnimatedStyle(() => ({
    opacity: flash.value,
    transform: [{ scale: interpolate(flash.value, [0, 1], [1, 1.04]) }],
  }));
  const gem = GEM[resource] ?? campaignColors.gold;
  return (
    <View style={styles.item} testID={`campaign-resource-${resource}`}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { borderColor: gem }, flashStyle]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={[styles.gem, { backgroundColor: gem, shadowColor: gem }]} />
        <CountUp
          value={value}
          style={styles.value}
          onSettled={(dir) => {
            if (dir === 'up' && !reduced) flash.value = withSequence(withTiming(1, { duration: 140 }), withTiming(0, { duration: 700 }));
          }}
        />
      </View>
      <Text style={styles.label}>{RESOURCE_LABELS[resource]}</Text>
    </View>
  );
}

export default function ResourceBar({ balances }: { balances: Balances }) {
  return (
    <View style={styles.bar} testID="campaign-resources">
      {SHOWN.map((key) => (
        <ResourceChip key={key} resource={key} value={shownBalance(balances, key)} />
      ))}
    </View>
  );
}

/** "+30 Energy · +6 Ember Stone" */
export function describeAmounts(entries: readonly Pick<LedgerEntry, 'resource' | 'amount'>[] | Cost): string {
  const totals = new Map<ResourceKey, number>();
  if (Array.isArray(entries)) {
    for (const e of entries) totals.set(e.resource, (totals.get(e.resource) ?? 0) + e.amount);
  } else {
    for (const [k, v] of Object.entries(entries)) totals.set(k as ResourceKey, v ?? 0);
  }
  return [...totals]
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `${Array.isArray(entries) && v > 0 ? '+' : ''}${v} ${RESOURCE_LABELS[k]}`)
    .join(' · ');
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  item: {
    backgroundColor: 'rgba(36,28,64,0.78)',
    borderColor: 'rgba(232,182,76,0.22)',
    borderWidth: 1,
    borderRadius: 12,
    flexGrow: 1,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
    minWidth: 70,
  },
  value: { color: campaignColors.text, fontWeight: '800', fontSize: 16, fontVariant: ['tabular-nums'] },
  gem: { width: 8, height: 8, borderRadius: 2, transform: [{ rotate: '45deg' }], shadowOpacity: 0.9, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  flash: { borderRadius: 12, borderWidth: 1.5, backgroundColor: 'rgba(255,224,138,0.12)' },
  label: { color: campaignColors.muted, fontSize: 11 },
});
